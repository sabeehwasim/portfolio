"""POST /api/py/scraper/run streams a run as NDJSON; POST /api/py/scraper/export turns the table into a file.

Runs: 6 an hour per network, then 60 an hour across everyone (counted only when the network's own check passes).
Exports: 30 an hour per network. A request counts once its input is valid, so a 422 never counts; a run that is
stopped, fails or finds the shop down still counts, because it was started. The log carries counts only.
"""

from __future__ import annotations

import json
import logging
import os
import time
from collections.abc import AsyncIterator, Callable
from contextlib import aclosing
from datetime import UTC, datetime
from functools import lru_cache
from math import ceil
from typing import Annotated, Any, Literal

import httpx2
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, StrictStr
from starlette.concurrency import run_in_threadpool

from app.limits import RateLimiter, RateLimitResult, client_ip, client_key, limiter_from_env
from app.scraper.cache import PageCache, cache_from_env
from app.scraper.export import csv_bytes, file_name, workbook_bytes
from app.scraper.fetch import HttpFetcher, make_client
from app.scraper.run import RunRequest, scrape
from app.scraper.site import MAX_BOOKS, MAX_PAGES, find_category, on_site, site_url

RUN_ACTION = "scraper-run"
RUNS_PER_HOUR = 6
ALL_RUNS_PER_HOUR = 60
EXPORT_ACTION = "scraper-export"
EXPORTS_PER_HOUR = 30
WINDOW_SECONDS = 3600
MEDIA = {"xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
         "csv": "text/csv; charset=utf-8"}

router = APIRouter(prefix="/scraper")
logger = logging.getLogger("app.scraper")
logger.setLevel(logging.INFO)
if not logger.handlers and not logging.getLogger().handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(_handler)


class RunBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: StrictStr = Field(max_length=64)
    pages: StrictInt = Field(ge=1, le=MAX_PAGES)
    details: StrictBool


class ExportBook(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: StrictStr = Field(min_length=1, max_length=1000)
    url: StrictStr = Field(max_length=2000)
    price: float | None = Field(default=None, ge=0, le=1_000_000)
    rating: StrictInt | None = Field(default=None, ge=1, le=5)
    inStock: StrictBool | None = None
    stock: StrictInt | None = Field(default=None, ge=0, le=1_000_000)
    upc: StrictStr | None = Field(default=None, max_length=64)
    category: StrictStr | None = Field(default=None, max_length=100)


class ExportRun(BaseModel):
    model_config = ConfigDict(extra="forbid")
    site: StrictStr = Field(max_length=200)
    category: StrictStr = Field(max_length=100)
    categorySlug: StrictStr = Field(max_length=64)
    pages: StrictInt = Field(ge=0, le=MAX_PAGES)
    details: StrictBool
    startedAt: StrictStr = Field(max_length=40)
    seconds: float = Field(ge=0, le=3600)
    fromSite: StrictInt = Field(ge=0, le=MAX_BOOKS)
    fromCache: StrictInt = Field(ge=0, le=MAX_BOOKS)
    saved: StrictInt = Field(ge=0, le=MAX_BOOKS)


class ExportBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    run: ExportRun
    books: list[ExportBook] = Field(max_length=MAX_BOOKS)


@lru_cache(maxsize=1)
def get_limiter() -> RateLimiter:
    return limiter_from_env(os.environ)


def _utc_now() -> datetime:
    return datetime.now(UTC)


def get_now() -> Callable[[], datetime]:
    return _utc_now


def get_clock() -> Callable[[], float]:
    return time.monotonic


def get_site() -> str:
    return site_url(os.environ)


def get_transport() -> httpx2.AsyncBaseTransport | None:
    return None  # the network; tests use the practice copy


def get_cache(site: Annotated[str, Depends(get_site)]) -> PageCache:
    return cache_from_env(os.environ, site)


def _refusal(status: int, code: str, message: str, headers: dict[str, str] | None = None) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message}, headers=headers)


def _secret() -> str:
    secret = os.environ.get("SESSION_SECRET", "")
    if not secret:
        # Without it the network key would be an unsalted hash of the address; the site's other half refuses too.
        logger.error("Scraper: SESSION_SECRET isn't set, so runs are refused.")
        raise _refusal(503, "not_set_up", "The scraper isn't set up right now.")
    return secret


def _wait(result: RateLimitResult) -> str:
    minutes = max(1, ceil(result.retry_after_seconds / 60))
    return "1 minute" if minutes == 1 else f"{minutes} minutes"


def _limited(message: str, result: RateLimitResult) -> HTTPException:
    return _refusal(429, "rate_limited", message, headers={"Retry-After": str(result.retry_after_seconds)})


async def _hit(limiter: RateLimiter, key: str, limit: int, now: datetime) -> RateLimitResult:
    return await run_in_threadpool(limiter.hit, key, limit=limit, window_seconds=WINDOW_SECONDS, now=now)


@router.post("/run")
async def run(
    body: RunBody,
    request: Request,
    limiter: Annotated[RateLimiter, Depends(get_limiter)],
    now: Annotated[Callable[[], datetime], Depends(get_now)],
    clock: Annotated[Callable[[], float], Depends(get_clock)],
    site: Annotated[str, Depends(get_site)],
    transport: Annotated[httpx2.AsyncBaseTransport | None, Depends(get_transport)],
    cache: Annotated[PageCache, Depends(get_cache)],
) -> StreamingResponse:
    secret = _secret()
    category = find_category(body.category)
    if category is None or body.pages > min(MAX_PAGES, category.pages):
        raise _refusal(422, "invalid", "Choose a category and a number of pages from the lists.")
    network = client_key(client_ip(request.headers), secret)
    own = await _hit(limiter, f"{RUN_ACTION}:{network}", RUNS_PER_HOUR, now())
    if not own.allowed:
        raise _limited(f"You've run the scraper {RUNS_PER_HOUR} times this hour. Try again in {_wait(own)}.", own)
    everyone = await _hit(limiter, f"{RUN_ACTION}:all", ALL_RUNS_PER_HOUR, now())
    if not everyone.allowed:
        raise _limited(f"The scraper is busy this hour. Try again in {_wait(everyone)}.", everyone)
    return StreamingResponse(
        stream_run(RunRequest(category, body.pages, body.details), site, transport, cache, clock, now),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"},
    )


async def stream_run(
    request: RunRequest,
    site: str,
    transport: httpx2.AsyncBaseTransport | None,
    cache: PageCache,
    clock: Callable[[], float],
    now: Callable[[], datetime],
) -> AsyncIterator[bytes]:
    """The run as NDJSON lines. Closing this closes the run, which cancels its fetches; the server closes it when
    the visitor leaves only if it learns of it (uvicorn does; Vercel's Python functions don't, so there the run goes
    on to its caps).
    """
    client = make_client(transport)
    done: dict[str, Any] | None = None
    try:
        async with aclosing(scrape(request, HttpFetcher(client, site), cache, base=site, clock=clock,
                                   now=now)) as events:
            async for event in events:
                if event["type"] == "done":
                    done = event
                yield (json.dumps(event, ensure_ascii=False) + "\n").encode("utf-8")
    finally:
        cache.close()
        await client.aclose()
        logger.info(
            "Scraper: a run of %s (%d page%s, book pages %s): %s",
            request.category.slug, request.pages, "" if request.pages == 1 else "s",
            "opened" if request.details else "not opened",
            f"{done['books']} books, {done['reason']}" if done else "left before the end",
        )


@router.post("/export")
async def export(
    body: ExportBody,
    request: Request,
    limiter: Annotated[RateLimiter, Depends(get_limiter)],
    now: Annotated[Callable[[], datetime], Depends(get_now)],
    site: Annotated[str, Depends(get_site)],
    file: Annotated[Literal["xlsx", "csv"], Query(alias="format")],
) -> Response:
    secret = _secret()
    category = find_category(body.run.categorySlug)
    if category is None or body.run.site != site or not all(on_site(book.url, site) for book in body.books):
        raise _refusal(422, "invalid", "These rows didn't come from a run of the scraper.")
    network = client_key(client_ip(request.headers), secret)
    result = await _hit(limiter, f"{EXPORT_ACTION}:{network}", EXPORTS_PER_HOUR, now())
    if not result.allowed:
        raise _limited(f"You've downloaded {EXPORTS_PER_HOUR} files this hour. Try again in {_wait(result)}.",
                       result)
    books = [book.model_dump() for book in body.books]
    run_info = {**body.run.model_dump(), "category": category.name, "site": site}
    data = await run_in_threadpool(workbook_bytes, books, run_info) if file == "xlsx" else csv_bytes(books)
    name = file_name(category.slug, now().astimezone(UTC).date(), file)
    return Response(data, media_type=MEDIA[file],
                    headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})
