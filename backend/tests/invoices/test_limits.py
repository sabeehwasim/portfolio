import logging
from datetime import UTC, datetime, timedelta
from hashlib import sha256

import pytest

from app.invoices import limits
from app.invoices.limits import (
    UPSERT, MemoryRateLimiter, PostgresRateLimiter, client_ip, client_key, limiter_from_env, network_key,
)

AT = datetime(2026, 12, 12, 10, 48, tzinfo=UTC)


@pytest.mark.parametrize("ip, key", [  # the same cases as frontend/tests/unit/rate-limit.test.ts
    ("203.0.113.7", "203.0.113.7"),
    ("2001:db8:abcd:12:1:2:3:4", "2001:db8:abcd:12::/64"),
    ("2001:DB8:ABCD:0012::99", "2001:db8:abcd:12::/64"),
    ("2001:db8:abcd:13::1", "2001:db8:abcd:13::/64"),
    ("::ffff:203.0.113.7", "203.0.113.7"),
    ("fe80::1%eth0", "fe80:0:0:0::/64"),
    ("unknown", "unknown"),
    ("::²55.1.1.1", "::²55.1.1.1"),  # a digit outside ASCII isn't an address
])
def test_network_key_matches_the_typescript_limiter(ip, key):
    assert network_key(ip) == key


def test_client_key_hashes_the_network_with_the_secret():
    assert client_key("203.0.113.9", "s") == sha256(b"s:203.0.113.9").hexdigest()[:32]
    assert client_key("2001:db8::1", "s") == client_key("2001:db8::2", "s")
    assert client_key("203.0.113.9", "s") != client_key("203.0.113.9", "t")


@pytest.mark.parametrize("headers, ip", [
    ({"x-forwarded-for": "203.0.113.9, 10.0.0.1"}, "203.0.113.9"),
    ({"x-real-ip": " 198.51.100.4 "}, "198.51.100.4"),
    ({"x-forwarded-for": " ", "x-real-ip": "198.51.100.4"}, "198.51.100.4"),
    ({}, "unknown"),
])
def test_client_ip(headers, ip):
    assert client_ip(headers) == ip


def test_the_memory_limiter_allows_twenty_then_waits_for_the_next_window():
    limiter = MemoryRateLimiter()
    results = [limiter.hit("k", limit=20, window_seconds=3600, now=AT) for _ in range(21)]
    assert all(result.allowed for result in results[:20]) and results[19].remaining == 0
    assert (results[20].allowed, results[20].retry_after_seconds) == (False, 720)
    assert limiter.hit("k", limit=20, window_seconds=3600, now=datetime(2026, 12, 12, 11, tzinfo=UTC)).allowed
    assert limiter.hit("another", limit=20, window_seconds=3600, now=AT).allowed


@pytest.mark.parametrize("env, kind", [
    ({}, MemoryRateLimiter), ({"DATABASE_URL": "memory://"}, MemoryRateLimiter),
    ({"DATABASE_URL": "postgresql://user@db.example/site"}, PostgresRateLimiter),
])
def test_limiter_from_env(env, kind):
    assert isinstance(limiter_from_env(env), kind)


def test_a_database_failure_lets_the_conversion_through(caplog):
    limiter = PostgresRateLimiter("postgresql://nobody@127.0.0.1:9/x")
    assert limiter.hit("invoices-convert:abc", limit=20, window_seconds=3600, now=AT).allowed
    assert "Invoices: the rate limit check failed (OperationalError)" in caplog.text
    assert "127.0.0.1" not in caplog.text and "nobody" not in caplog.text


def test_a_deployed_service_without_a_database_warns_once(caplog):
    with caplog.at_level(logging.WARNING, logger="app.invoices"):
        limiter = limiter_from_env({"VERCEL": "1"})
    assert isinstance(limiter, MemoryRateLimiter)
    assert [r.getMessage() for r in caplog.records] == [
        "Invoices: DATABASE_URL isn't set, so each server instance counts conversions on its own."]


def test_a_local_run_without_a_database_says_nothing(caplog):
    with caplog.at_level(logging.WARNING, logger="app.invoices"):
        limiter_from_env({})
    assert caplog.records == []


def test_the_memory_limiter_forgets_finished_windows():
    limiter = MemoryRateLimiter()
    later = AT + timedelta(hours=2)
    limiter.hit("a", limit=20, window_seconds=3600, now=AT)
    limiter.hit("b", limit=20, window_seconds=3600, now=later)
    assert [key for key, _ in limiter._counts] == ["b"]


def test_the_limiter_query_has_a_statement_timeout(monkeypatch):
    statements = []

    class Connection:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def transaction(self):
            return self

        def execute(self, sql, params=None):
            statements.append(sql)
            return self

        def fetchone(self):
            return (1,)

    monkeypatch.setattr(limits.psycopg, "connect", lambda *args, **kwargs: Connection())
    PostgresRateLimiter("postgresql://user@db.example/site").hit("k", limit=20, window_seconds=3600, now=AT)
    assert statements == ["set local statement_timeout = 3000", UPSERT]


class _Interleaving(dict):
    """A count table that lets a second visitor's hit run while the first is part-way through its own."""

    def __init__(self, during):
        super().__init__()
        self._during, self._fired = during, False

    def _once(self):
        if not self._fired:
            self._fired = True
            self._during()

    def items(self):
        rows = iter(super().items())
        for row in rows:
            self._once()
            yield row

    def get(self, key, default=None):
        value = super().get(key, default)
        self._once()
        return value


def _second_hit_during_the_first(limiter, second_key):
    """Starts another thread's hit while the first is mid-way, and lets it finish if nothing holds it back."""
    import threading

    errors, results = [], []

    def other():
        try:
            results.append(limiter.hit(second_key, limit=5, window_seconds=3600, now=AT))
        except Exception as error:  # noqa: BLE001 - the test reports whatever the second hit raised
            errors.append(error)

    thread = threading.Thread(target=other)

    def during():
        thread.start()
        thread.join(timeout=0.3)

    return during, thread, errors, results


def test_a_hit_while_another_prunes_the_table_does_not_fail():
    limiter = MemoryRateLimiter()
    limiter.hit("a", limit=5, window_seconds=3600, now=AT)
    during, thread, errors, _ = _second_hit_during_the_first(limiter, "b")
    seeded = dict(limiter._counts)
    limiter._counts = _Interleaving(during)
    limiter._counts.update(seeded)

    limiter.hit("a", limit=5, window_seconds=3600, now=AT)
    thread.join()
    assert errors == []


def test_two_hits_at_once_on_one_key_are_both_counted():
    limiter = MemoryRateLimiter()
    during, thread, errors, results = _second_hit_during_the_first(limiter, "a")
    limiter._counts = _Interleaving(during)

    first = limiter.hit("a", limit=5, window_seconds=3600, now=AT)
    thread.join()
    assert errors == []
    assert sorted([first.remaining, results[0].remaining]) == [3, 4]
