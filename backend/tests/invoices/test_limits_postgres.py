"""The SQL limiter against a real Postgres. CI provides one; locally this skips without TEST_DATABASE_URL."""

import os
from datetime import UTC, datetime

import psycopg
import pytest

from app.invoices.limits import PostgresRateLimiter

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="needs TEST_DATABASE_URL")
KEY = "invoices-convert:postgres-test"


def test_counts_in_the_sites_shared_table():
    with psycopg.connect(URL, autocommit=True) as conn:  # the table as frontend/db/migrations/0000 creates it
        conn.execute("create schema if not exists site")
        conn.execute(
            "create table if not exists site.rate_limits (key text not null, window_start timestamptz not null, "
            "count integer default 0 not null, constraint rate_limits_key_window_start_pk "
            "primary key (key, window_start))"
        )
        conn.execute("delete from site.rate_limits where key = %s", (KEY,))
    limiter = PostgresRateLimiter(URL)
    now = datetime(2026, 12, 12, 10, 48, tzinfo=UTC)
    results = [limiter.hit(KEY, limit=2, window_seconds=3600, now=now) for _ in range(3)]
    assert [result.allowed for result in results] == [True, True, False]
    assert results[2].retry_after_seconds == 720
    with psycopg.connect(URL) as conn:
        row = conn.execute("select window_start, count from site.rate_limits where key = %s", (KEY,)).fetchone()
    assert row == (datetime(2026, 12, 12, 10, tzinfo=UTC), 3)
