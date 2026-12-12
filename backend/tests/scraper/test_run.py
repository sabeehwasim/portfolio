import asyncio
import re
import time
from datetime import UTC, datetime, timedelta

import pytest

from app.scraper.cache import MemoryPageCache, NoCache
from app.scraper.fetch import Fetched
from app.scraper.run import RunRequest, scrape
from app.scraper.site import ALL_BOOKS, find_category
from tests.scraper.practice_site import ALL, BASE, FAILING_BOOK, MYSTERY, TRAVEL, respond

pytestmark = pytest.mark.anyio

T0 = datetime(2026, 12, 12, 15, 0, tzinfo=UTC)
TRAVEL_CAT = find_category("travel_2")
MYSTERY_CAT = find_category("mystery_3")
TRAVEL_PATH = "catalogue/category/books/travel_2/index.html"


class PracticeFetcher:
    """The practice copy as a Fetcher: records each path, and can slow, fail or replace pages."""

    def __init__(self, delays=None, fail=(), pages=None, fail_all=False):
        self.delays, self.fail, self.pages, self.fail_all = delays or {}, set(fail), pages or {}, fail_all
        self.calls: list[str] = []
        self.in_flight = self.most_in_flight = self.cancelled = 0

    async def get(self, url: str) -> Fetched:
        path = url.removeprefix(BASE)
        self.calls.append(path)
        self.in_flight += 1
        self.most_in_flight = max(self.most_in_flight, self.in_flight)
        try:
            await asyncio.sleep(self.delays.get(path, 0))
        except asyncio.CancelledError:
            self.cancelled += 1
            raise
        finally:
            self.in_flight -= 1
        if self.fail_all or path in self.fail:
            return Fetched(url, 503, None)
        if path in self.pages:
            return Fetched(url, 200, self.pages[path])
        status, page = respond(path)
        return Fetched(url, status, page if status == 200 else None)


async def _run(request, fetcher=None, cache=None, *, now=T0, clock=None, **caps):
    fetcher = fetcher or PracticeFetcher()
    events = [event async for event in scrape(
        request, fetcher, cache if cache is not None else MemoryPageCache(), base=BASE,
        clock=clock or (lambda: 0.0), now=lambda: now, **caps)]
    return events, fetcher


def _of(events, kind):
    return [event for event in events if event["type"] == kind]


def _book(practice, **overrides):
    book = {"title": practice.title, "url": BASE + practice.path, "price": float(practice.price),
            "rating": practice.rating, "inStock": True, "stock": practice.stock, "upc": practice.upc,
            "category": practice.category}
    return {**book, **overrides}


async def test_events_in_order_for_a_category():
    events, fetcher = await _run(RunRequest(TRAVEL_CAT, 1, True))
    assert [event["type"] for event in events] == ["page"] + ["book"] * 11 + ["done"]
    assert events[0] == {"type": "page", "page": 1, "pages": 1, "path": "/" + TRAVEL_PATH, "status": 200,
                         "books": 11, "from": "site", "age": None, "loaded": True}
    books = _of(events, "book")
    assert [event["index"] for event in books] == list(range(1, 12))
    assert books[0] == {"type": "book", "index": 1, "book": _book(TRAVEL[0]), "from": "site",
                        "path": "/" + TRAVEL[0].path, "status": 200, "age": None, "loaded": True}
    assert events[-1] == {"type": "done", "books": 11, "seconds": 0.0, "fromSite": 11, "fromCache": 0, "saved": 0,
                          "stopped": False, "reason": "complete"}
    assert fetcher.calls == [TRAVEL_PATH] + [book.path for book in TRAVEL]


async def test_listing_order_is_kept_when_book_pages_finish_out_of_order():
    delays = {book.path: 0.02 * (11 - i) for i, book in enumerate(TRAVEL)}  # the first book is the slowest
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True), PracticeFetcher(delays))
    assert [event["book"]["title"] for event in _of(events, "book")] == [book.title for book in TRAVEL]


async def test_at_most_four_requests_at_a_time():
    delays = {book.path: 0.01 for book in MYSTERY}
    events, fetcher = await _run(RunRequest(MYSTERY_CAT, 2, True), PracticeFetcher(delays))
    assert len(_of(events, "book")) == 32
    assert fetcher.most_in_flight == 4


async def test_no_book_pages_without_details():
    events, fetcher = await _run(RunRequest(TRAVEL_CAT, 1, False))
    assert fetcher.calls == [TRAVEL_PATH]
    first = _of(events, "book")[0]
    assert first == {"type": "book", "index": 1, "book": _book(TRAVEL[0], stock=None, upc=None), "from": "site",
                     "path": None, "status": None, "age": None, "loaded": None}
    events, _ = await _run(RunRequest(ALL_BOOKS, 1, False))
    assert {event["book"]["category"] for event in _of(events, "book")} == {None}


async def test_all_books_takes_each_books_category_from_its_page():
    events, _ = await _run(RunRequest(ALL_BOOKS, 1, True))
    assert [event["book"]["category"] for event in _of(events, "book")][:8] == ["Poetry"] * 6 + ["Travel"] * 2


async def test_pages_follow_the_request_the_cap_and_the_listing():
    events, _ = await _run(RunRequest(ALL_BOOKS, 5, False))  # the copy's "All books" has 2 pages, the shop's 50
    assert [(page["page"], page["pages"]) for page in _of(events, "page")] == [(1, 2), (2, 2)]
    assert [event["book"]["title"] for event in _of(events, "book")] == [book.title for book in ALL]
    events, _ = await _run(RunRequest(MYSTERY_CAT, 2, False), max_pages=1)
    assert [(page["page"], page["pages"]) for page in _of(events, "page")] == [(1, 1)]
    assert events[-1]["reason"] == "complete"


async def test_the_book_cap():
    events, fetcher = await _run(RunRequest(ALL_BOOKS, 2, True), max_books=25)
    assert len(_of(events, "book")) == 25
    assert events[-1] | {"seconds": 0} == {"type": "done", "books": 25, "seconds": 0, "fromSite": 25, "fromCache": 0,
                                            "saved": 0, "stopped": True, "reason": "book_limit"}
    assert len([call for call in fetcher.calls if "/category/" not in call and "page-" not in call]) == 25


async def test_time_limit_ends_with_done_and_whole_rows():
    slow = {book.path: 2.0 for book in TRAVEL[2:]}
    started = time.monotonic()
    events, fetcher = await _run(RunRequest(TRAVEL_CAT, 1, True), PracticeFetcher(slow), clock=time.monotonic,
                                 time_limit=0.3)
    assert time.monotonic() - started < 1.5
    assert [event["type"] for event in events] == ["page", "book", "book", "done"]
    assert all(event["book"]["stock"] is not None for event in _of(events, "book"))
    assert events[-1]["reason"] == "time_limit" and events[-1]["stopped"] is True and events[-1]["books"] == 2
    assert fetcher.cancelled == 4 and fetcher.in_flight == 0  # the four in flight were cancelled, none left


async def test_a_fresh_cache_is_used_without_asking_the_shop():
    cache = MemoryPageCache()
    await _run(RunRequest(TRAVEL_CAT, 1, True), cache=cache)
    events, fetcher = await _run(RunRequest(TRAVEL_CAT, 1, True), cache=cache, now=T0 + timedelta(minutes=10))
    assert fetcher.calls == []
    assert events[0] == {"type": "page", "page": 1, "pages": 1, "path": "/" + TRAVEL_PATH, "status": 200, "books": 11,
                         "from": "cache", "age": 10, "loaded": True}
    assert {(event["from"], event["age"]) for event in _of(events, "book")} == {("cache", 10)}
    assert events[-1]["fromCache"] == 11 and events[-1]["fromSite"] == 0


async def test_a_page_older_than_an_hour_is_fetched_again():
    cache = MemoryPageCache()
    await _run(RunRequest(TRAVEL_CAT, 1, False), cache=cache)
    events, fetcher = await _run(RunRequest(TRAVEL_CAT, 1, False), cache=cache, now=T0 + timedelta(minutes=61))
    assert fetcher.calls == [TRAVEL_PATH] and events[0]["from"] == "site"


async def test_a_saved_copy_when_the_shop_fails():
    cache = MemoryPageCache()
    await _run(RunRequest(TRAVEL_CAT, 1, True), cache=cache)
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True), PracticeFetcher(fail_all=True), cache,
                           now=T0 + timedelta(hours=3))
    assert events[0] == {"type": "page", "page": 1, "pages": 1, "path": "/" + TRAVEL_PATH, "status": 503,
                         "books": 11, "from": "saved", "age": 180, "loaded": True}
    assert _of(events, "note")[0] == {
        "type": "note", "message": "The shop didn't answer for page 1, so a copy saved 3 hours ago was used."}
    assert {(event["from"], event["status"], event["age"]) for event in _of(events, "book")} == {("saved", 503, 180)}
    assert _of(events, "book")[0]["book"] == _book(TRAVEL[0])
    assert events[-1]["saved"] == 11 and events[-1]["reason"] == "complete"


async def test_a_copy_older_than_30_days_is_not_used():
    cache = MemoryPageCache()
    await _run(RunRequest(TRAVEL_CAT, 1, False), cache=cache)
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, False), PracticeFetcher(fail_all=True), cache,
                           now=T0 + timedelta(days=31))
    assert events[-1]["reason"] == "site_down"


async def test_the_shop_down_with_nothing_saved():
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True), PracticeFetcher(fail_all=True))
    assert events == [
        {"type": "page", "page": 1, "pages": 1, "path": "/" + TRAVEL_PATH, "status": 503, "books": 0, "from": "site",
         "age": None, "loaded": False},
        {"type": "note", "message": "The shop didn't answer for page 1, and there's no saved copy yet."},
        {"type": "done", "books": 0, "seconds": 0.0, "fromSite": 0, "fromCache": 0, "saved": 0, "stopped": True,
         "reason": "site_down"},
    ]


async def test_a_later_page_failing_is_left_out_with_a_note():
    fetcher = PracticeFetcher(fail={"catalogue/category/books/mystery_3/page-2.html"})
    events, _ = await _run(RunRequest(MYSTERY_CAT, 2, False), fetcher)
    assert len(_of(events, "book")) == 20
    assert _of(events, "note") == [{"type": "note", "message": "The shop didn't answer for page 2, and there's no "
                                                                "saved copy yet, so its books are missing."}]
    assert events[-1]["reason"] == "complete"


async def test_a_failing_book_page_keeps_the_listing_data():
    events, _ = await _run(RunRequest(MYSTERY_CAT, 2, True))
    failed = next(event for event in _of(events, "book") if event["path"] == "/" + FAILING_BOOK)
    assert failed["book"] == _book(MYSTERY[25], stock=None, upc=None)
    assert (failed["status"], failed["from"], failed["loaded"]) == (500, "site", False)
    assert _of(events, "note") == [{"type": "note", "message": f"The page for ‘{MYSTERY[25].title}’ didn't load, so "
                                                                "its stock and code are empty."}]
    assert events[-1]["books"] == 32


async def test_off_site_links_are_left_out():
    listing = respond(TRAVEL_PATH)[1].replace(f"../../../{TRAVEL[1].slug}/index.html", "https://elsewhere.test/x")
    fetcher = PracticeFetcher(pages={TRAVEL_PATH: listing})
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True), fetcher)
    assert len(_of(events, "book")) == 10
    assert not any("elsewhere" in call for call in fetcher.calls)
    assert _of(events, "note") == [{"type": "note", "message": "1 book linked away from the shop, so it was left out."}]


async def test_the_cache_is_written_as_pages_come_in():
    cache = MemoryPageCache()
    await _run(RunRequest(TRAVEL_CAT, 1, True), cache=cache)
    stored = cache.get_many([BASE + TRAVEL_PATH] + [BASE + book.path for book in TRAVEL])
    assert len(stored) == 12 and all(entry.fetched_at == T0 for entry in stored.values())
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True), cache=NoCache())
    assert events[-1]["fromSite"] == 11


async def test_closing_the_run_cancels_fetches_in_flight():
    slow = {book.path: 5.0 for book in TRAVEL[1:]}
    fetcher = PracticeFetcher(slow)
    run = scrape(RunRequest(TRAVEL_CAT, 1, True), fetcher, MemoryPageCache(), base=BASE, clock=lambda: 0.0,
                 now=lambda: T0)
    assert (await anext(run))["type"] == "page"
    assert (await anext(run))["type"] == "book"
    await asyncio.sleep(0.02)  # the freed slot's fetch starts: four in flight
    await run.aclose()
    calls = len(fetcher.calls)
    await asyncio.sleep(0.05)
    assert fetcher.cancelled == 4 and fetcher.in_flight == 0
    assert len(fetcher.calls) == calls  # nothing new started after the close


async def test_a_page_the_parser_cant_read_counts_as_not_loaded(monkeypatch):
    from app.scraper import run as run_module

    def broken(html):
        raise RecursionError("too deep")

    monkeypatch.setattr(run_module, "parse_book", broken)
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True))
    assert len(_of(events, "book")) == 11 and events[-1]["reason"] == "complete"
    assert {event["book"]["stock"] for event in _of(events, "book")} == {None}
    assert _of(events, "note") == [{"type": "note",
                                     "message": "11 book pages didn't load, so their stock and codes are empty."}]


# A page the shop's host might send instead of the shop: a maintenance or "site suspended" page, with a 200.
NOT_THE_SHOP = "<html><body><h1>Down for maintenance</h1><p>Back soon.</p></body></html>"


async def test_a_page_that_isnt_a_listing_uses_the_saved_copy_and_keeps_it():
    cache = MemoryPageCache()
    await _run(RunRequest(TRAVEL_CAT, 1, False), cache=cache, now=T0 - timedelta(hours=3))
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, False), PracticeFetcher(pages={TRAVEL_PATH: NOT_THE_SHOP}), cache)
    assert [(page["from"], page["status"], page["books"], page["loaded"]) for page in _of(events, "page")] == [
        ("saved", 200, 11, True)]
    assert len(_of(events, "book")) == 11 and events[-1]["reason"] == "complete"
    assert cache.get_many([BASE + TRAVEL_PATH])[BASE + TRAVEL_PATH].fetched_at == T0 - timedelta(hours=3)


async def test_a_page_that_isnt_a_listing_with_nothing_saved_is_the_shop_down():
    cache = MemoryPageCache()
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, False), PracticeFetcher(pages={TRAVEL_PATH: NOT_THE_SHOP}), cache)
    assert [(page["status"], page["books"], page["loaded"]) for page in _of(events, "page")] == [(200, 0, False)]
    assert events[-1]["reason"] == "site_down"
    assert cache.get_many([BASE + TRAVEL_PATH]) == {}


async def test_a_book_page_without_its_details_is_not_kept():
    cache = MemoryPageCache()
    fetcher = PracticeFetcher(pages={TRAVEL[0].path: NOT_THE_SHOP})
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True), fetcher, cache)
    first = _of(events, "book")[0]
    assert first["book"] == _book(TRAVEL[0], stock=None, upc=None)
    assert (first["status"], first["loaded"]) == (200, False)
    assert _of(events, "note") == [{"type": "note", "message": f"The page for ‘{TRAVEL[0].title}’ didn't load, so "
                                                                "its stock and code are empty."}]
    assert cache.get_many([BASE + TRAVEL[0].path]) == {}


async def test_book_events_say_whether_their_page_loaded():
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, True))
    assert {event["loaded"] for event in _of(events, "book")} == {True}
    events, _ = await _run(RunRequest(TRAVEL_CAT, 1, False))
    assert {event["loaded"] for event in _of(events, "book")} == {None}


async def test_a_listing_without_a_pager_keeps_the_requested_pages():
    first = "catalogue/category/books/mystery_3/index.html"
    without_pager = re.sub(r'<ul class="pager">.*?</ul>', "", respond(first)[1], flags=re.S)
    assert "pager" not in without_pager
    events, _ = await _run(RunRequest(MYSTERY_CAT, 2, False), PracticeFetcher(pages={first: without_pager}))
    assert [(page["page"], page["pages"]) for page in _of(events, "page")] == [(1, 2), (2, 2)]
    assert len(_of(events, "book")) == 32


async def test_book_pages_that_arrived_before_the_time_limit_are_kept():
    cache = MemoryPageCache()
    slow = {book.path: 2.0 for book in TRAVEL[2:]}
    await _run(RunRequest(TRAVEL_CAT, 1, True), PracticeFetcher(slow), cache, clock=time.monotonic, time_limit=0.3)
    kept = cache.get_many([BASE + book.path for book in TRAVEL])
    assert sorted(kept) == sorted(BASE + book.path for book in TRAVEL[:2])


async def test_closing_the_run_keeps_the_book_pages_that_arrived():
    cache = MemoryPageCache()
    slow = {book.path: 5.0 for book in TRAVEL[1:]}
    run = scrape(RunRequest(TRAVEL_CAT, 1, True), PracticeFetcher(slow), cache, base=BASE, clock=lambda: 0.0,
                 now=lambda: T0)
    assert (await anext(run))["type"] == "page"
    assert (await anext(run))["type"] == "book"
    await run.aclose()
    assert list(cache.get_many([BASE + book.path for book in TRAVEL])) == [BASE + TRAVEL[0].path]
