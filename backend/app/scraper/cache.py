"""Parsed pages, kept so runs within the hour don't ask the shop again, and so a run can go on when it doesn't answer.

Under an hour old, a page is "cached" and used as it is. Up to 30 days old, it is a "saved copy", used only when the
shop doesn't answer, and the run says so. The nightly job deletes rows older than 30 days (frontend
features/scraper/purge.ts). Only the real shop's pages go in the shared table; a local copy's stay in this process.

A run reads and writes a listing page's books in one query each, over one connection it closes at the end. A
database error means no cache for the rest of the run, never a failed run.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Protocol

import psycopg
from psycopg.types.json import Jsonb

from app.scraper.site import DEFAULT_SITE

PARSER_VERSION = 1  # raise when the parsers change what they read, so older rows are fetched again
FRESH = timedelta(hours=1)
SAVED = timedelta(days=30)

logger = logging.getLogger("app.scraper")

STATEMENT_TIMEOUT = "set local statement_timeout = 3000"
SELECT = "select url, data, fetched_at from site.scraper_pages where url = any(%s) and parser = %s"
UPSERT = (
    "insert into site.scraper_pages (url, fetched_at, parser, data) values (%s, %s, %s, %s) "
    "on conflict (url) do update set fetched_at = excluded.fetched_at, parser = excluded.parser, data = excluded.data"
)

Page = tuple[str, dict[str, Any], datetime]  # url, parsed data, when it was fetched


@dataclass(frozen=True)
class Cached:
    data: dict[str, Any]
    fetched_at: datetime


class PageCache(Protocol):
    def get_many(self, urls: Sequence[str]) -> dict[str, Cached]: ...
    def put_many(self, pages: Sequence[Page]) -> None: ...
    def close(self) -> None: ...


class NoCache:
    """For the command line: every page comes from the shop."""

    def get_many(self, urls: Sequence[str]) -> dict[str, Cached]:
        return {}

    def put_many(self, pages: Sequence[Page]) -> None:
        pass

    def close(self) -> None:
        pass


class MemoryPageCache:
    """For local runs, tests and a local copy of the shop: this process only. Its size is bounded by the shop's."""

    def __init__(self) -> None:
        self._pages: dict[str, Cached] = {}
        self._lock = threading.Lock()

    def get_many(self, urls: Sequence[str]) -> dict[str, Cached]:
        with self._lock:
            return {url: self._pages[url] for url in urls if url in self._pages}

    def put_many(self, pages: Sequence[Page]) -> None:
        with self._lock:
            for url, data, fetched_at in pages:
                self._pages[url] = Cached(data, fetched_at)

    def close(self) -> None:
        pass


class PostgresPageCache:
    """site.scraper_pages, for one run: one connection, opened on first use."""

    def __init__(self, database_url: str) -> None:
        self._url = database_url
        self._conn: psycopg.Connection | None = None
        self._broken = False

    def get_many(self, urls: Sequence[str]) -> dict[str, Cached]:
        if not urls:
            return {}
        rows = self._run(lambda conn: conn.execute(SELECT, (list(urls), PARSER_VERSION)).fetchall())
        return {url: Cached(data, fetched_at) for url, data, fetched_at in rows or []}

    def put_many(self, pages: Sequence[Page]) -> None:
        if pages:
            rows = [(url, fetched_at, PARSER_VERSION, Jsonb(data)) for url, data, fetched_at in pages]
            self._run(lambda conn: conn.cursor().executemany(UPSERT, rows))

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def _run(self, query):
        if self._broken:
            return None
        try:
            if self._conn is None:
                self._conn = psycopg.connect(self._url, connect_timeout=5, autocommit=True)
            with self._conn.transaction():
                self._conn.execute(STATEMENT_TIMEOUT)
                return query(self._conn)
        except psycopg.Error as error:
            # The class name only: a connection error's message carries the host and user.
            logger.warning("Scraper: the page cache failed (%s)", type(error).__name__)
            self._broken = True
            self.close()
            return None


_MEMORY = MemoryPageCache()


def cache_from_env(env: Mapping[str, str], site: str) -> PageCache:
    """The cache for one run: the shared table for the real shop, this process's memory otherwise."""
    url = env.get("DATABASE_URL", "")
    if not url or url.startswith("memory://") or site != DEFAULT_SITE:
        return _MEMORY
    return PostgresPageCache(url)
