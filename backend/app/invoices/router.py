"""POST /api/py/invoices/convert: PDF invoices in, their rows and one Excel workbook out.

Uploads stay in memory for the length of the request. Nothing is stored, and neither file names nor
contents are logged: the log line carries counts only.
"""

from __future__ import annotations

import base64
import json
import logging
import os
from collections import Counter
from collections.abc import AsyncIterator
from datetime import UTC, date, datetime
from decimal import Decimal
from functools import lru_cache
from math import ceil
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from app.invoices.layouts import read_invoice
from app.invoices.limits import ACTION, CONVERSIONS_PER_HOUR, WINDOW_SECONDS
from app.invoices.models import Invoice, Line
from app.invoices.pdf_text import REFUSALS, Unreadable, read_pdf
from app.invoices.workbook import build_workbook
from app.limits import RateLimiter, client_ip, client_key, limiter_from_env

MAX_FILES = 10
MAX_TOTAL_BYTES = 4 * 1024 * 1024
MAX_BODY_BYTES = MAX_TOTAL_BYTES + 512 * 1024  # the files plus the form's own boundaries and headers
BUSINESS_TIMEZONE = ZoneInfo("America/New_York")
CENT = Decimal("0.01")

router = APIRouter(prefix="/invoices")
logger = logging.getLogger("app.invoices")
logger.setLevel(logging.INFO)
if not logger.handlers and not logging.getLogger().handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(_handler)


class _InMemoryParser(MultiPartParser):
    # Starlette spills a file part to a temporary file past this size. The body is capped below it, so
    # every upload stays in memory.
    spool_max_size = MAX_BODY_BYTES


@lru_cache(maxsize=1)
def get_limiter() -> RateLimiter:
    return limiter_from_env(os.environ)


def get_now() -> datetime:
    return datetime.now(UTC)


def _refusal(status: int, code: str, message: str, headers: dict[str, str] | None = None) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message}, headers=headers)


def _too_large() -> HTTPException:
    return _refusal(413, "too_large", "The files come to more than 4 MB. Choose fewer or smaller files.")


def _unexpected_field() -> HTTPException:
    return _refusal(400, "unexpected_field", "Send PDF files in the “files” field only.")


def rate_limited_message(retry_after_seconds: int) -> str:
    minutes = max(1, ceil(retry_after_seconds / 60))
    wait = "1 minute" if minutes == 1 else f"{minutes} minutes"
    return f"You've converted {CONVERSIONS_PER_HOUR} batches this hour. Try again in {wait}."


async def _capped(request: Request) -> AsyncIterator[bytes]:
    received = 0
    async for chunk in request.stream():
        received += len(chunk)
        if received > MAX_BODY_BYTES:
            raise _too_large()
        yield chunk


async def _uploads(request: Request) -> list[tuple[str, bytes]]:
    """The request's PDF files as (name, bytes), or the refusal that fits what was sent."""
    try:
        if int(request.headers.get("content-length", "0")) > MAX_BODY_BYTES:
            raise _too_large()
    except ValueError:
        pass
    media_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if media_type != "multipart/form-data":
        body = b"".join([chunk async for chunk in _capped(request)])
        raise _unexpected_field() if body else _refusal(400, "no_files", "Choose at least one PDF.")
    try:
        form = await _InMemoryParser(request.headers, _capped(request)).parse()
    except MultiPartException:
        raise _refusal(400, "bad_upload", "The upload couldn't be read. Try choosing the files again.") from None
    try:
        parts = form.multi_items()
        if any(name != "files" or not isinstance(value, UploadFile) for name, value in parts):
            raise _unexpected_field()
        files = [value for _, value in parts if isinstance(value, UploadFile)]
        if not files:
            raise _refusal(400, "no_files", "Choose at least one PDF.")
        if len(files) > MAX_FILES:
            raise _refusal(400, "too_many_files", "Choose up to 10 files at a time.")
        if sum(file.size or 0 for file in files) > MAX_TOTAL_BYTES:
            raise _too_large()
        return [(_base_name(file.filename), await file.read()) for file in files]
    finally:
        await form.close()


def _base_name(filename: str | None) -> str:
    # Some browsers have sent the whole path; only the name is the visitor's business here.
    return (filename or "").replace("\\", "/").rsplit("/", 1)[-1] or "untitled.pdf"


def _answer_row(invoice: Invoice) -> dict[str, Any]:
    """The invoice as the answer carries it. Raises if it can't: a figure too long to write, or a broken character."""
    row = _invoice_json(invoice)
    json.dumps(row, ensure_ascii=False).encode("utf-8")
    return row


def _convert_one(name: str, data: bytes) -> tuple[Invoice, dict[str, Any]]:
    """One file's invoice and answer row. Reading it and writing its row both happen here, so one bad file mustn't
    spoil the batch."""
    try:
        invoice = read_invoice(read_pdf(data), name)
        return invoice, _answer_row(invoice)
    except Unreadable as refusal:
        invoice = Invoice(file=name, status="not_read", notes=[refusal.message])
    except Exception as error:
        logger.warning("Invoices: a file failed to read (%s)", type(error).__name__)
        invoice = Invoice(file=name, status="not_read", notes=[REFUSALS["damaged"]])
    return invoice, _invoice_json(invoice)


def _convert(
    uploads: list[tuple[str, bytes]], today: date,
) -> tuple[list[Invoice], list[dict[str, Any]], tuple[str, bytes]]:
    converted = [_convert_one(name, data) for name, data in uploads]
    invoices = [invoice for invoice, _ in converted]
    return invoices, [row for _, row in converted], build_workbook(invoices, today=today)


@router.post("/convert")
async def convert(
    request: Request, limiter: RateLimiter = Depends(get_limiter), now: datetime = Depends(get_now),
) -> JSONResponse:
    secret = os.environ.get("SESSION_SECRET", "")
    if not secret:
        # Without it the network key would be an unsalted hash of the address; the site's other half refuses too.
        logger.error("Invoices: SESSION_SECRET isn't set, so conversions are refused.")
        raise _refusal(503, "not_set_up", "The converter isn't set up yet.")
    uploads = await _uploads(request)
    key = f"{ACTION}:{client_key(client_ip(request.headers), secret)}"
    result = await run_in_threadpool(
        limiter.hit, key, limit=CONVERSIONS_PER_HOUR, window_seconds=WINDOW_SECONDS, now=now)
    if not result.allowed:
        raise _refusal(429, "rate_limited", rate_limited_message(result.retry_after_seconds),
                       headers={"Retry-After": str(result.retry_after_seconds)})

    invoices, rows, (filename, workbook) = await run_in_threadpool(
        _convert, uploads, now.astimezone(BUSINESS_TIMEZONE).date())
    counts = Counter(invoice.status for invoice in invoices)
    logger.info(
        "Invoices: converted a batch of %d (%d read, %d to check, %d partly read, %d not read)",
        len(invoices), counts["read"], counts["check"], counts["partly_read"], counts["not_read"],
    )
    body = {
        "invoices": rows,
        "summary": {"read": counts["read"], "check": counts["check"],
                    "partlyRead": counts["partly_read"], "notRead": counts["not_read"]},
        "excel": {"filename": filename, "base64": base64.b64encode(workbook).decode("ascii")},
    }
    return JSONResponse(body, headers={"Cache-Control": "no-store"})


def _iso(value: date | None) -> str | None:
    return value.isoformat() if value else None


def _money(value: Decimal | None) -> str | None:
    """Two decimals, or more when the invoice printed more (a unit price of 0.3825 stays 0.3825)."""
    if value is None:
        return None
    exponent = value.normalize().as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        return format(value.normalize(), "f")
    return format(value.quantize(CENT), "f")


def _quantity(value: Decimal | None) -> str | None:
    return None if value is None else format(value.normalize(), "f")


def _line_json(line: Line) -> dict[str, Any]:
    return {
        "number": line.number, "date": _iso(line.date), "itemCode": line.item_code,
        "description": line.description, "quantity": _quantity(line.quantity), "unit": line.unit,
        "unitPrice": _money(line.unit_price), "amount": _money(line.amount),
    }


def _invoice_json(invoice: Invoice) -> dict[str, Any]:
    return {
        "file": invoice.file, "status": invoice.status, "supplier": invoice.supplier,
        "number": invoice.number, "invoiceDate": _iso(invoice.invoice_date), "dueDate": _iso(invoice.due_date),
        "currency": invoice.currency, "subtotal": _money(invoice.subtotal), "tax": _money(invoice.tax),
        "fees": _money(invoice.fees), "total": _money(invoice.total),
        "lines": [_line_json(line) for line in invoice.lines], "notes": list(invoice.notes),
    }
