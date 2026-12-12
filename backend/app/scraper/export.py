"""The table as files: an Excel workbook (a "Books" sheet and a "Run" sheet) and a CSV that Excel opens cleanly.

Every Excel cell is written as a string, number, true/false or link, never as a formula. CSV text that a
spreadsheet could take for a formula is prefixed with an apostrophe, and the file starts with a byte order mark so
Excel reads "£" as one character.
"""

from __future__ import annotations

import csv
import io
from collections.abc import Sequence
from datetime import UTC, date, datetime
from typing import Any, TypedDict

import xlsxwriter

COLUMNS = ["Title", "Category", "Price", "Rating", "In stock", "Stock", "Code", "Link"]
WIDTHS = [48, 18, 10, 8, 10, 8, 20, 70]
MONEY = '"£"#,##0.00'
_RISKY_STARTS = ("=", "+", "-", "@", "\t", "\r")


class RunInfo(TypedDict):
    site: str
    category: str
    categorySlug: str
    pages: int
    details: bool
    startedAt: str
    seconds: float
    fromSite: int
    fromCache: int
    saved: int


def file_name(slug: str, day: date, ext: str) -> str:
    return f"books-{slug}-{day.isoformat()}.{ext}"


def workbook_bytes(books: Sequence[dict[str, Any]], run: RunInfo) -> bytes:
    buffer = io.BytesIO()
    book = xlsxwriter.Workbook(buffer, {
        "in_memory": True, "strings_to_formulas": False, "strings_to_urls": False, "strings_to_numbers": False,
    })
    book.set_properties({"title": f"Books to Scrape: {run['category']}"})
    bold = book.add_format({"bold": True})
    money = book.add_format({"num_format": MONEY})
    link = book.add_format({"font_color": "#1F4E79", "underline": 1})

    sheet = book.add_worksheet("Books")
    for column, (header, width) in enumerate(zip(COLUMNS, WIDTHS)):
        sheet.write_string(0, column, header, bold)
        sheet.set_column(column, column, width)
    for row, item in enumerate(books, start=1):
        if sheet.write_url(row, 0, item["url"], link, string=item["title"]) < 0:  # a link Excel can't hold
            sheet.write_string(row, 0, item["title"])
        _text(sheet, row, 1, item.get("category"))
        _number(sheet, row, 2, item.get("price"), money)
        _number(sheet, row, 3, item.get("rating"))
        if item.get("inStock") is None:
            sheet.write_blank(row, 4, None)
        else:
            sheet.write_boolean(row, 4, bool(item["inStock"]))
        _number(sheet, row, 5, item.get("stock"))
        _text(sheet, row, 6, item.get("upc"))
        sheet.write_string(row, 7, item["url"])
    sheet.freeze_panes(1, 0)
    sheet.autofilter(0, 0, len(books), len(COLUMNS) - 1)

    summary = book.add_worksheet("Run")
    summary.set_column(0, 0, 20)
    summary.set_column(1, 1, 40)
    for row, (label, value) in enumerate([
        ("Site", run["site"]),
        ("Category", run["category"]),
        ("Pages", run["pages"]),
        ("Book pages", "Opened" if run["details"] else "Not opened"),
        ("Started (UTC)", _when(run["startedAt"])),
        ("Seconds", run["seconds"]),
        ("Books", len(books)),
        ("From the shop", run["fromSite"]),
        ("From the cache", run["fromCache"]),
        ("From saved copies", run["saved"]),
    ]):
        summary.write_string(row, 0, label, bold)
        if isinstance(value, str):
            summary.write_string(row, 1, value)
        else:
            summary.write_number(row, 1, value)
    book.close()
    return buffer.getvalue()


def csv_bytes(books: Sequence[dict[str, Any]]) -> bytes:
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(COLUMNS)
    for item in books:
        writer.writerow([
            _safe(item["title"]),
            _safe(item.get("category") or ""),
            "" if item.get("price") is None else f"{item['price']:.2f}",
            "" if item.get("rating") is None else str(item["rating"]),
            "" if item.get("inStock") is None else ("TRUE" if item["inStock"] else "FALSE"),
            "" if item.get("stock") is None else str(item["stock"]),
            _safe(item.get("upc") or ""),
            _safe(item["url"]),
        ])
    return ("﻿" + out.getvalue()).encode("utf-8")


def _safe(text: str) -> str:
    return "'" + text if text.startswith(_RISKY_STARTS) else text


def _text(sheet, row: int, column: int, value: str | None) -> None:
    if value is None:
        sheet.write_blank(row, column, None)
    else:
        sheet.write_string(row, column, value)


def _number(sheet, row: int, column: int, value: float | int | None, cell_format=None) -> None:
    if value is None:
        sheet.write_blank(row, column, None, cell_format)
    else:
        sheet.write_number(row, column, value, cell_format)


def _when(started_at: str) -> str:
    try:
        return datetime.fromisoformat(started_at).astimezone(UTC).strftime("%Y-%m-%d %H:%M")
    except ValueError:
        return started_at
