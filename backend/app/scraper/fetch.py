"""Fetches the shop's pages politely: a plain user agent, an 8-second timeout and one retry, and only on the shop.

Pages are read as UTF-8 whatever the headers say. The shop sends no charset, and a client that guesses Latin-1
turns "£" into "Â£".
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Protocol

import httpx2

from app.scraper.site import CONCURRENCY, on_site

USER_AGENT = "PortfolioScraperDemo/1.0"
TIMEOUT_SECONDS = 8.0


@dataclass(frozen=True)
class Fetched:
    url: str
    status: int  # 0 when nothing answered
    text: str | None  # None unless the page came back


class Fetcher(Protocol):
    async def get(self, url: str) -> Fetched: ...


def make_client(transport: httpx2.AsyncBaseTransport | None = None) -> httpx2.AsyncClient:
    return httpx2.AsyncClient(
        transport=transport,
        timeout=TIMEOUT_SECONDS,
        headers={"user-agent": USER_AGENT},
        follow_redirects=False,
        limits=httpx2.Limits(max_connections=CONCURRENCY),
        trust_env=False,
    )


class HttpFetcher:
    def __init__(self, client: httpx2.AsyncClient, base: str, *, retry_delay: float = 0.5) -> None:
        self._client = client
        self._base = base
        self._retry_delay = retry_delay

    async def get(self, url: str) -> Fetched:
        if not on_site(url, self._base):
            raise ValueError("The scraper only visits the practice shop.")
        for attempt in (1, 2):
            try:
                response = await self._client.get(url)
            except httpx2.InvalidURL:  # a link the HTTP client won't send, such as one with a tab in it
                return Fetched(url, 0, None)
            except httpx2.RequestError:  # timeouts, connection errors and answers that can't be decoded
                if attempt == 2:
                    return Fetched(url, 0, None)
            else:
                if response.status_code < 500 or attempt == 2:
                    ok = 200 <= response.status_code < 300
                    return Fetched(url, response.status_code, response.content.decode("utf-8", "replace") if ok else None)
            await asyncio.sleep(self._retry_delay)
        raise AssertionError("unreachable")
