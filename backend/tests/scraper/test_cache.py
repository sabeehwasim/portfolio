import logging
import os
from datetime import UTC, datetime, timedelta

import psycopg
import pytest

from app.scraper import cache as cache_module
from app.scraper.cache import (
    FRESH, PARSER_VERSION, SAVED, SELECT, UPSERT, Cached, MemoryPageCache, NoCache, PostgresPageCache,
    cache_from_env,
)
from app.scraper.site import DEFAULT_SITE

URL = "https://books.toscrape.com/catalogue/page-1.html"
OTHER = "https://books.toscrape.com/catalogue/page-2.html"
AT = datetime(2026, 12, 12, 15, 48, tzinfo=UTC)
TIMEOUT = "set local statement_timeout = 3000"


def test_the_windows():
    assert (FRESH, SAVED, PARSER_VERSION) == (timedelta(hours=1), timedelta(days=30), 1)


def test_memory_cache_keeps_the_newest():
    cache = MemoryPageCache()
    cache.put_many([(URL, {"pages": 1}, AT)])
    cache.put_many([(URL, {"pages": 2}, AT + timedelta(minutes=5)), (OTHER, {"pages": 3}, AT)])
    assert cache.get_many([URL, OTHER, URL + "?x"]) == {
        URL: Cached({"pages": 2}, AT + timedelta(minutes=5)), OTHER: Cached({"pages": 3}, AT)}
    assert cache.get_many([]) == {}


def test_no_cache_remembers_nothing():
    cache = NoCache()
    cache.put_many([(URL, {"pages": 1}, AT)])
    assert cache.get_many([URL]) == {}
    cache.close()


@pytest.mark.parametrize("env, site, kind", [
    ({}, DEFAULT_SITE, MemoryPageCache),
    ({"DATABASE_URL": "memory://"}, DEFAULT_SITE, MemoryPageCache),
    ({"DATABASE_URL": "postgresql://user@db.example/site"}, "http://127.0.0.1:8200/", MemoryPageCache),
    ({"DATABASE_URL": "postgresql://user@db.example/site"}, DEFAULT_SITE, PostgresPageCache),
])
def test_cache_from_env(env, site, kind):
    assert isinstance(cache_from_env(env, site), kind)


def test_the_memory_cache_is_shared_by_the_whole_process():
    assert cache_from_env({}, DEFAULT_SITE) is cache_from_env({"DATABASE_URL": "memory://"}, "http://127.0.0.1:8200/")


def test_a_database_error_is_no_cache_and_is_not_tried_again(caplog, monkeypatch):
    attempts = []
    real_connect = psycopg.connect
    monkeypatch.setattr(cache_module.psycopg, "connect", lambda *a, **k: attempts.append(1) or real_connect(*a, **k))
    cache = PostgresPageCache("postgresql://nobody@127.0.0.1:9/none")
    with caplog.at_level(logging.WARNING, logger="app.scraper"):
        assert cache.get_many([URL]) == {}
        cache.put_many([(URL, {"pages": 1}, AT)])
        assert cache.get_many([OTHER]) == {}
    cache.close()
    assert len(attempts) == 1  # one failed connection, then no cache for the rest of the run
    assert [r.getMessage() for r in caplog.records] == ["Scraper: the page cache failed (OperationalError)"]
    assert "127.0.0.1" not in caplog.text and "nobody" not in caplog.text


class _Connection:
    def __init__(self, statements, fail_on=None):
        self.statements, self.fail_on, self.closed = statements, fail_on, False

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def transaction(self):
        return self

    def cursor(self):
        return self

    def execute(self, sql, params=None):
        if sql == self.fail_on:
            raise psycopg.errors.QueryCanceled("canceling statement due to statement timeout")
        self.statements.append((sql, params))
        return self

    def executemany(self, sql, rows):
        self.statements.append((sql, list(rows)))

    def fetchall(self):
        return [(URL, {"pages": 1}, AT)]

    def close(self):
        self.closed = True


def test_one_connection_per_run_and_a_statement_timeout_on_each_query(monkeypatch):
    statements, connections = [], []

    def connect(*args, **kwargs):
        connections.append(_Connection(statements))
        return connections[-1]

    monkeypatch.setattr(cache_module.psycopg, "connect", connect)
    cache = PostgresPageCache("postgresql://user@db.example/site")
    assert cache.get_many([URL, OTHER]) == {URL: Cached({"pages": 1}, AT)}
    cache.put_many([(URL, {"pages": 1}, AT)])
    assert cache.get_many([]) == {}  # nothing to ask: no query
    cache.close()
    assert len(connections) == 1 and connections[0].closed
    assert [sql for sql, _ in statements] == [TIMEOUT, SELECT, TIMEOUT, UPSERT]
    assert statements[1][1] == ([URL, OTHER], PARSER_VERSION)
    (row,) = statements[3][1]
    assert row[:3] == (URL, AT, PARSER_VERSION) and row[3].obj == {"pages": 1}


def test_a_failing_query_ends_the_cache_for_the_run(monkeypatch, caplog):
    statements = []
    connection = _Connection(statements, fail_on=SELECT)
    monkeypatch.setattr(cache_module.psycopg, "connect", lambda *a, **k: connection)
    cache = PostgresPageCache("postgresql://user@db.example/site")
    with caplog.at_level(logging.WARNING, logger="app.scraper"):
        assert cache.get_many([URL]) == {}
        cache.put_many([(URL, {"pages": 1}, AT)])
    assert connection.closed
    assert [sql for sql, _ in statements] == [TIMEOUT]
    assert [r.getMessage() for r in caplog.records] == ["Scraper: the page cache failed (QueryCanceled)"]


TEST_URL = os.environ.get("TEST_DATABASE_URL")


@pytest.mark.skipif(not TEST_URL, reason="needs TEST_DATABASE_URL")
def test_round_trip_in_postgres():
    with psycopg.connect(TEST_URL, autocommit=True) as conn:  # the table as frontend/db/migrations creates it
        conn.execute("create schema if not exists site")
        conn.execute(
            "create table if not exists site.scraper_pages (url text primary key not null, "
            "fetched_at timestamptz not null, parser integer not null, data jsonb not null)"
        )
        conn.execute("delete from site.scraper_pages where url in (%s, %s)", (URL, OTHER))
    cache = PostgresPageCache(TEST_URL)
    cache.put_many([(URL, {"pages": 1, "books": [{"title": "Café", "price": "45.17"}]}, AT)])
    cache.put_many([(URL, {"pages": 2, "books": []}, AT + timedelta(minutes=1)), (OTHER, {"pages": 3}, AT)])
    assert cache.get_many([URL, OTHER]) == {
        URL: Cached({"pages": 2, "books": []}, AT + timedelta(minutes=1)), OTHER: Cached({"pages": 3}, AT)}
    cache.close()
    with psycopg.connect(TEST_URL, autocommit=True) as conn:
        conn.execute("update site.scraper_pages set parser = parser + 1 where url = %s", (URL,))
    again = PostgresPageCache(TEST_URL)
    assert again.get_many([URL, OTHER]) == {OTHER: Cached({"pages": 3}, AT)}  # URL was read by another parser
    again.close()
