import asyncio
import io
import json
import logging
from datetime import UTC, datetime

import httpx2
import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook

from app.limits import MemoryRateLimiter
from app.main import app
from app.scraper import router as scraper
from app.scraper.cache import MemoryPageCache
from app.scraper.run import RunRequest
from app.scraper.site import find_category
from tests.scraper.practice_site import BASE, TRAVEL, respond, transport

RUN = "/api/py/scraper/run"
EXPORT = "/api/py/scraper/export"
NOW = datetime(2026, 12, 12, 15, 48, tzinfo=UTC)
TRAVEL_RUN = {"category": "travel_2", "pages": 1, "details": True}
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("SESSION_SECRET", "test-only-secret")
    limiter = MemoryRateLimiter()
    app.dependency_overrides[scraper.get_limiter] = lambda: limiter
    app.dependency_overrides[scraper.get_now] = lambda: (lambda: NOW)
    app.dependency_overrides[scraper.get_clock] = lambda: (lambda: 0.0)
    app.dependency_overrides[scraper.get_site] = lambda: BASE
    app.dependency_overrides[scraper.get_transport] = transport
    app.dependency_overrides[scraper.get_cache] = MemoryPageCache
    yield TestClient(app)
    app.dependency_overrides.clear()


def network(n):
    return {"x-forwarded-for": f"203.0.113.{n}"}


def lines(response):
    return [json.loads(line) for line in response.text.splitlines()]


def a_run(client, body=None, headers=None):
    return client.post(RUN, json=body or {"category": "travel_2", "pages": 1, "details": False}, headers=headers)


def an_export(client, *, file="csv", headers=None, events=None, **changes):
    events = events or lines(a_run(client, TRAVEL_RUN, headers=network(99)))
    done = events[-1]
    body = {
        "run": {"site": BASE, "category": "Travel", "categorySlug": "travel_2", "pages": 1, "details": True,
                "startedAt": "2026-12-12T15:48:00Z", "seconds": done["seconds"], "fromSite": done["fromSite"],
                "fromCache": done["fromCache"], "saved": done["saved"]},
        "books": [event["book"] for event in events if event["type"] == "book"],
    }
    for key, value in changes.items():
        body[key] = value(body[key]) if callable(value) else value
    return client.post(EXPORT, params={"format": file}, json=body, headers=headers)


def test_a_run_streams_ndjson(client):
    response = a_run(client, TRAVEL_RUN)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/x-ndjson")
    assert response.headers["cache-control"] == "no-store, no-transform"
    assert response.headers["x-accel-buffering"] == "no"
    events = lines(response)
    assert events[0]["type"] == "page" and events[-1]["type"] == "done" and events[-1]["books"] == 11
    assert "Kraków" in response.text  # UTF-8 on the wire, not \u escapes


@pytest.mark.parametrize("body", [
    {"category": "nope", "pages": 1, "details": True},
    {"category": "travel_2", "pages": 2, "details": True},
    {"category": "all", "pages": 6, "details": True},
    {"category": "all", "pages": 0, "details": True},
    {"category": "all", "pages": "2", "details": True},
    {"category": "all", "pages": 1, "details": "yes"},
    {"category": "x" * 100, "pages": 1, "details": True},
    {"category": "travel_2", "pages": 1},
    {},
])
def test_bad_input_is_422_and_never_counts(client, body):
    for _ in range(7):
        assert client.post(RUN, json=body, headers=network(1)).status_code == 422
    assert all(a_run(client, headers=network(1)).status_code == 200 for _ in range(6))


def test_the_seventh_run_in_an_hour_is_429(client):
    assert all(a_run(client, headers=network(1)).status_code == 200 for _ in range(6))
    response = a_run(client, headers=network(1))
    assert response.status_code == 429
    assert response.json()["detail"] == {
        "code": "rate_limited", "message": "You've run the scraper 6 times this hour. Try again in 12 minutes."}
    assert response.headers["retry-after"] == "720"
    assert a_run(client, headers=network(2)).status_code == 200


def test_the_busy_cap_counts_only_runs_a_network_was_allowed(client):
    statuses = [a_run(client, headers=network(1)).status_code for _ in range(8)]
    assert statuses == [200] * 6 + [429] * 2
    for n in range(2, 11):
        assert all(a_run(client, headers=network(n)).status_code == 200 for _ in range(6))
    response = a_run(client, headers=network(11))  # the 61st run anyone was allowed this hour
    assert response.status_code == 429
    assert response.json()["detail"]["message"] == "The scraper is busy this hour. Try again in 12 minutes."


def test_without_a_secret_runs_and_exports_are_refused(client, monkeypatch, caplog):
    monkeypatch.delenv("SESSION_SECRET")
    with caplog.at_level(logging.ERROR, logger="app.scraper"):
        response = a_run(client)
    assert response.status_code == 503
    assert response.json()["detail"] == {"code": "not_set_up", "message": "The scraper isn't set up right now."}
    assert [r.getMessage() for r in caplog.records] == ["Scraper: SESSION_SECRET isn't set, so runs are refused."]
    assert client.post(EXPORT, params={"format": "csv"}, json={}).status_code in (422, 503)


def test_export_xlsx(client):
    response = an_export(client, file="xlsx")
    assert response.status_code == 200
    assert response.headers["content-type"] == XLSX
    assert response.headers["content-disposition"] == 'attachment; filename="books-travel_2-2026-12-12.xlsx"'
    assert response.headers["cache-control"] == "no-store"
    books = load_workbook(io.BytesIO(response.content))["Books"]
    assert books.max_row == 12 and books["A2"].value == TRAVEL[0].title


def test_export_csv(client):
    response = an_export(client, file="csv")
    assert response.status_code == 200
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    assert response.headers["content-disposition"] == 'attachment; filename="books-travel_2-2026-12-12.csv"'
    assert response.content.startswith(b"\xef\xbb\xbf") and len(response.content.decode("utf-8-sig").splitlines()) == 12


def test_the_run_sheet_names_the_category_itself(client):
    response = an_export(client, file="xlsx", run=lambda run: {**run, "category": "=Something else"})
    summary = load_workbook(io.BytesIO(response.content))["Run"]
    assert summary["B2"].value == "Travel"


@pytest.mark.parametrize("changes", [
    {"books": lambda books: [{**books[0], "url": "https://elsewhere.test/x"}] + books[1:]},
    {"books": lambda books: [{**books[0], "url": "https://books.toscrape.com/catalogue/x/index.html"}]},
    {"books": lambda books: [{**books[0], "title": "x" * 1001}]},
    {"books": lambda books: [{**books[0], "rating": 6}]},
    {"books": lambda books: books * 10},
    {"run": lambda run: {**run, "categorySlug": "nope"}},
    {"run": lambda run: {**run, "site": "https://books.toscrape.com/"}},
])
def test_export_refuses_what_a_run_couldnt_have_made(client, changes):
    assert an_export(client, **changes).status_code == 422


def test_export_refuses_other_formats(client):
    assert an_export(client, file="pdf").status_code == 422


def test_the_31st_export_in_an_hour_is_429(client):
    events = lines(a_run(client, TRAVEL_RUN, headers=network(99)))
    assert all(an_export(client, headers=network(1), events=events).status_code == 200 for _ in range(30))
    response = an_export(client, headers=network(1), events=events)
    assert response.status_code == 429
    assert response.json()["detail"] == {
        "code": "rate_limited", "message": "You've downloaded 30 files this hour. Try again in 12 minutes."}
    assert response.headers["retry-after"] == "720"


@pytest.mark.anyio
async def test_leaving_mid_run_cancels_the_fetches_and_closes_the_client():
    cancelled, closed = [], []

    async def handle(request):
        path = request.url.path.lstrip("/")
        if path != TRAVEL[0].path and path in {book.path for book in TRAVEL}:
            try:
                await asyncio.sleep(10)
            except asyncio.CancelledError:
                cancelled.append(path)
                raise
        status, page = respond(path)
        return httpx2.Response(status, content=page.encode(), headers={"content-type": "text/html"})

    class Transport(httpx2.MockTransport):
        async def aclose(self):
            closed.append(True)

    stream = scraper.stream_run(RunRequest(find_category("travel_2"), 1, True), BASE, Transport(handle),
                                MemoryPageCache(), lambda: 0.0, lambda: NOW)
    assert json.loads(await anext(stream))["type"] == "page"
    assert json.loads(await anext(stream))["type"] == "book"
    await asyncio.sleep(0.02)
    await stream.aclose()
    assert len(cancelled) == 4 and closed == [True]
