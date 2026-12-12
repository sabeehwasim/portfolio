"""A scraper run as a stream of events: each listing page in order, each book as it is collected, then a summary.

Book pages are fetched four at a time but given out in listing order. A run stops after its pages, its book cap or
its time limit, whichever comes first, and always ends with a `done` event. Closing the stream cancels every fetch
still in flight. A server closes it when the visitor goes only if it learns of it: uvicorn does, but Vercel doesn't tell
a Python function that its client has left, so there a run the visitor stopped still finishes, within its caps.

Events (one JSON object a line on the wire):
- page: {page, pages, path, status, books, from, age}
- book: {index, book, from, path, status, age}; path, status and age are null without book pages
- note: {message}
- done: {books, seconds, fromSite, fromCache, saved, stopped, reason}
`from` is "site", "cache" or "saved"; `age` is the data's age in whole minutes when it wasn't fetched just now.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal, TypedDict, TypeVar

from app.scraper.cache import FRESH, SAVED, Cached, PageCache
from app.scraper.fetch import Fetched, Fetcher
from app.scraper.parse import parse_book, parse_listing
from app.scraper.site import (
    ALL_BOOKS, CONCURRENCY, MAX_BOOKS, MAX_PAGES, TIME_LIMIT_SECONDS, Category, listing_path, on_site,
)

Source = Literal["site", "cache", "saved"]
Reason = Literal["complete", "book_limit", "time_limit", "site_down"]
T = TypeVar("T")


@dataclass(frozen=True)
class RunRequest:
    category: Category
    pages: int
    details: bool


class Book(TypedDict):
    title: str
    url: str
    price: float | None
    rating: int | None
    inStock: bool | None
    stock: int | None
    upc: str | None
    category: str | None


@dataclass(frozen=True)
class _Got:
    """A page as the run got it. `data` is None when the shop didn't answer and nothing usable was saved."""
    data: dict[str, Any] | None
    source: Source
    status: int
    age: int | None
    fresh: bool = False  # fetched from the shop just now, so worth saving


class _TimeUp(Exception):
    pass


async def scrape(
    request: RunRequest,
    fetcher: Fetcher,
    cache: PageCache,
    *,
    base: str,
    clock: Callable[[], float],
    now: Callable[[], datetime],
    max_pages: int | None = MAX_PAGES,
    max_books: int | None = MAX_BOOKS,
    time_limit: float | None = TIME_LIMIT_SECONDS,
    concurrency: int = CONCURRENCY,
) -> AsyncIterator[dict[str, Any]]:
    started = clock()
    deadline = None if time_limit is None else started + time_limit
    slots = asyncio.Semaphore(concurrency)
    running: set[asyncio.Future[Any]] = set()  # every fetch not yet handed out, cancelled together at the end
    counts: dict[Source, int] = {"site": 0, "cache": 0, "saved": 0}
    sent = 0
    reason: Reason = "complete"
    arriving: list[tuple[str, asyncio.Task[_Got], datetime]] = []  # the current page's book pages, until saved
    pages = min(n for n in (request.pages, max_pages, request.category.pages) if n is not None)

    async def in_time(work: Awaitable[T]) -> T:
        """The work's result, or _TimeUp once the run's time is over. Nothing is cancelled here: the finally
        block cancels every outstanding fetch at once, so a slot freed by one can't start another."""
        task = asyncio.ensure_future(work)
        running.add(task)
        if deadline is None:
            result = await task
        else:
            left = deadline - clock()
            if left > 0:
                await asyncio.wait({task}, timeout=left)
            if not task.done():
                raise _TimeUp
            result = task.result()
        running.discard(task)
        return result

    async def limited(url: str) -> Fetched:
        async with slots:
            return await fetcher.get(url)

    def path_of(url: str) -> str:
        return "/" + url.removeprefix(base)

    try:
        page = 1
        while page <= pages:
            url = base + listing_path(request.category, page)
            cached = (await asyncio.to_thread(cache.get_many, [url])).get(url)
            got = await in_time(_get(url, cached, now(), fetcher.get, lambda html, u=url: _listing_data(html, u)))
            if got.fresh:
                await asyncio.to_thread(cache.put_many, [(url, got.data, now())])
            if got.data is None:
                yield _page_event(page, pages, path_of(url), got, 0)
                if page == 1:
                    yield _note("The shop didn't answer for page 1, and there's no saved copy yet.")
                    reason = "site_down"
                    break
                yield _note(f"The shop didn't answer for page {page}, and there's no saved copy yet, so its books "
                            "are missing.")
                page += 1
                continue
            if page == 1 and got.data["pages"] is not None:
                pages = min(pages, got.data["pages"])
            listed = [book for book in got.data["books"] if on_site(book["url"], base)]
            yield _page_event(page, pages, path_of(url), got, len(listed))
            if got.source == "saved":
                yield _note(f"The shop didn't answer for page {page}, so a copy saved {_ago(got.age)} was used.")
            if away := len(got.data["books"]) - len(listed):
                yield _note(f"1 book linked away from the shop, so it was left out." if away == 1 else
                            f"{away} books linked away from the shop, so they were left out.")
            room = len(listed) if max_books is None else max_books - sent
            take = listed[:room]
            if not request.details:
                for book in take:
                    sent += 1
                    counts[got.source] += 1
                    yield {"type": "book", "index": sent, "book": _book(book, None, request.category),
                           "from": got.source, "path": None, "status": None, "age": None, "loaded": None}
            else:
                cached_books = await asyncio.to_thread(cache.get_many, [book["url"] for book in take])
                when = now()
                tasks = [asyncio.create_task(_get(book["url"], cached_books.get(book["url"]), when, limited,
                                                  _details_data)) for book in take]
                running.update(tasks)
                arriving = [(book["url"], task, when) for book, task in zip(take, tasks)]
                missing: list[str] = []
                for book, task in zip(take, tasks):
                    detail = await in_time(task)
                    source = detail.source if detail.data is not None else got.source
                    if detail.data is None:
                        missing.append(book["title"])
                    sent += 1
                    counts[source] += 1
                    yield {"type": "book", "index": sent, "book": _book(book, detail.data, request.category),
                           "from": source, "path": path_of(book["url"]), "status": detail.status,
                           "age": detail.age if detail.data is not None else None,
                           "loaded": detail.data is not None}
                await _keep(cache, arriving)
                arriving = []
                if missing:
                    yield _note(f"The page for ‘{missing[0]}’ didn't load, so its stock and code are empty."
                                if len(missing) == 1 else
                                f"{len(missing)} book pages didn't load, so their stock and codes are empty.")
            if max_books is not None and sent >= max_books and (len(listed) > len(take) or page < pages):
                reason = "book_limit"
                break
            page += 1
    except _TimeUp:
        reason = "time_limit"
    finally:
        # Book pages that arrived before a time limit or a Stop are kept too, so a rerun doesn't ask for them again.
        if arriving:
            await _keep(cache, arriving)
        for task in running:
            task.cancel()
        if running:
            await asyncio.gather(*running, return_exceptions=True)
    yield {"type": "done", "books": sent, "seconds": round(clock() - started, 1), "fromSite": counts["site"],
           "fromCache": counts["cache"], "saved": counts["saved"], "stopped": reason != "complete", "reason": reason}


async def _get(url: str, cached: Cached | None, when: datetime, get: Callable[[str], Awaitable[Fetched]],
               read: Callable[[str], dict[str, Any]]) -> _Got:
    """A page from the cache while it's fresh, else from the shop, else a saved copy up to 30 days old."""
    age = None if cached is None else when - cached.fetched_at
    if cached is not None and age < FRESH:
        return _Got(cached.data, "cache", 200, _minutes(age))
    fetched = await get(url)
    if fetched.text is not None:
        try:
            return _Got(read(fetched.text), "site", fetched.status, None, fresh=True)
        except Exception:  # a page the parser can't read is one that didn't load; the run goes on
            pass
    if cached is not None and age <= SAVED:
        return _Got(cached.data, "saved", fetched.status, _minutes(age))
    return _Got(None, "site", fetched.status, None)


async def _keep(cache: PageCache, pages: list[tuple[str, asyncio.Task[_Got], datetime]]) -> None:
    """Saves the book pages that came from the shop just now, among those that have arrived."""
    new = [(url, task.result().data, when) for url, task, when in pages
           if task.done() and not task.cancelled() and task.exception() is None and task.result().fresh]
    if new:
        await asyncio.to_thread(cache.put_many, new)


def _listing_data(html: str, url: str) -> dict[str, Any]:
    """A listing page's data. A page with no books isn't a listing (a maintenance or holding page, say), so it
    counts as one that didn't load: it isn't cached, and a saved copy is used instead if there is one."""
    listing = parse_listing(html, url)
    if not listing.books:
        raise ValueError("no books on the page")
    return {"pages": listing.pages, "books": [
        {"title": book.title, "url": book.url, "price": None if book.price is None else str(book.price),
         "rating": book.rating, "inStock": book.in_stock} for book in listing.books]}


def _details_data(html: str) -> dict[str, Any]:
    """A book page's data. A page with neither a code nor a stock count isn't a book page, so it didn't load."""
    details = parse_book(html)
    if details.upc is None and details.stock is None:
        raise ValueError("no book details on the page")
    return {"title": details.title, "upc": details.upc, "stock": details.stock, "category": details.category}


def _book(listed: dict[str, Any], details: dict[str, Any] | None, category: Category) -> Book:
    return {
        "title": (details or {}).get("title") or listed["title"],
        "url": listed["url"],
        "price": None if listed["price"] is None else float(listed["price"]),
        "rating": listed["rating"],
        "inStock": listed["inStock"],
        "stock": None if details is None else details["stock"],
        "upc": None if details is None else details["upc"],
        "category": (details or {}).get("category") if category.slug == ALL_BOOKS.slug else category.name,
    }


def _page_event(page: int, pages: int, path: str, got: _Got, books: int) -> dict[str, Any]:
    return {"type": "page", "page": page, "pages": pages, "path": path, "status": got.status, "books": books,
            "from": got.source, "age": got.age, "loaded": got.data is not None}


def _note(message: str) -> dict[str, Any]:
    return {"type": "note", "message": message}


def _minutes(age) -> int:
    return int(age.total_seconds() // 60)


def _ago(minutes: int | None) -> str:
    minutes = minutes or 0
    if minutes < 60:
        return f"{minutes} minute{'' if minutes == 1 else 's'} ago"
    hours = minutes // 60
    if hours < 48:
        return f"{hours} hour{'' if hours == 1 else 's'} ago"
    return f"{hours // 24} days ago"
