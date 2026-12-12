"""The per-network limit on conversions: 20 batches an hour, counted in the site's own rate_limits table.

A port of frontend/lib/rate-limit.ts, so both halves of the site count the same way. The database only
ever holds a keyed hash of the visitor's network, never an address.
"""

from __future__ import annotations

import logging
import re
import threading
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from math import ceil
from typing import Protocol

import psycopg

ACTION = "invoices-convert"
CONVERSIONS_PER_HOUR = 20
WINDOW_SECONDS = 3600

logger = logging.getLogger("app.invoices")

# Set inside the upsert's own transaction (SET LOCAL), which a connection pooler running in transaction mode allows.
STATEMENT_TIMEOUT = "set local statement_timeout = 3000"
UPSERT = (
    "insert into site.rate_limits (key, window_start, count) values (%s, %s, 1) "
    "on conflict (key, window_start) do update set count = site.rate_limits.count + 1 returning count"
)


@dataclass
class RateLimitResult:
    allowed: bool
    remaining: int
    retry_after_seconds: int


class RateLimiter(Protocol):
    def hit(self, key: str, *, limit: int, window_seconds: int, now: datetime) -> RateLimitResult: ...


def _window_start(now: datetime, window_seconds: int) -> datetime:
    seconds = now.timestamp()
    return datetime.fromtimestamp(seconds - seconds % window_seconds, UTC)


def _result(count: int, *, limit: int, window_seconds: int, now: datetime) -> RateLimitResult:
    allowed = count <= limit
    ends = _window_start(now, window_seconds) + timedelta(seconds=window_seconds)
    return RateLimitResult(
        allowed=allowed,
        remaining=max(0, limit - count),
        retry_after_seconds=0 if allowed else ceil((ends - now).total_seconds()),
    )


class MemoryRateLimiter:
    """For local runs and tests: counts in this process only, forgetting windows once they end.

    Conversions run on a thread pool, so one lock covers each hit: without it, two at once could both read the same
    count, or one could add a key while another clears out old windows."""

    def __init__(self) -> None:
        # (key, window start) -> (count, window end)
        self._counts: dict[tuple[str, datetime], tuple[int, datetime]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, *, limit: int, window_seconds: int, now: datetime) -> RateLimitResult:
        with self._lock:
            for slot in [slot for slot, (_, ends) in self._counts.items() if ends <= now]:
                del self._counts[slot]
            start = _window_start(now, window_seconds)
            count = self._counts.get((key, start), (0, start))[0] + 1
            self._counts[(key, start)] = (count, start + timedelta(seconds=window_seconds))
        return _result(count, limit=limit, window_seconds=window_seconds, now=now)


class PostgresRateLimiter:
    """Counts in site.rate_limits with one upsert, so parallel requests can't both slip under the limit."""

    def __init__(self, database_url: str) -> None:
        self._url = database_url

    def hit(self, key: str, *, limit: int, window_seconds: int, now: datetime) -> RateLimitResult:
        try:
            with psycopg.connect(self._url, connect_timeout=5, autocommit=True) as conn, conn.transaction():
                conn.execute(STATEMENT_TIMEOUT)
                row = conn.execute(UPSERT, (key, _window_start(now, window_seconds))).fetchone()
        except psycopg.Error as error:
            # The class name only: a connection error's message carries the host and user.
            logger.warning("Invoices: the rate limit check failed (%s)", type(error).__name__)
            return RateLimitResult(allowed=True, remaining=limit, retry_after_seconds=0)
        return _result(row[0], limit=limit, window_seconds=window_seconds, now=now)


def limiter_from_env(env: Mapping[str, str]) -> RateLimiter:
    url = env.get("DATABASE_URL", "")
    if not url and env.get("VERCEL"):
        # Deployed without the database: the limit still holds, but per server instance rather than per network.
        logger.warning("Invoices: DATABASE_URL isn't set, so each server instance counts conversions on its own.")
    if not url or url.startswith("memory://"):
        return MemoryRateLimiter()
    return PostgresRateLimiter(url)


def client_ip(headers: Mapping[str, str]) -> str:
    """The caller's IP as Vercel reports it."""
    forwarded = (headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return (headers.get("x-real-ip") or "").strip() or "unknown"


def client_key(ip: str, secret: str) -> str:
    """A short keyed hash of the caller's network, so the database never stores the address itself."""
    return sha256(f"{secret}:{network_key(ip)}".encode()).hexdigest()[:32]


_MAPPED_IPV4 = re.compile(r"::ffff:([0-9]{1,3}(?:\.[0-9]{1,3}){3})", re.IGNORECASE)
_HEXTET = re.compile(r"[0-9a-fA-F]{1,4}")
_BYTE = re.compile(r"[0-9]{1,3}")


def network_key(ip: str) -> str:
    """An IPv4 address as it is, an IPv6 address as its /64; anything else unchanged."""
    address = ip.split("%")[0]
    if ":" not in address:
        return ip
    mapped = _MAPPED_IPV4.fullmatch(address)
    if mapped:
        return mapped.group(1)
    hextets = _ipv6_hextets(address)
    if hextets is None:
        return ip
    return ":".join(format(int(h, 16), "x") for h in hextets[:4]) + "::/64"


def _ipv6_hextets(address: str) -> list[str] | None:
    halves = address.split("::")
    if len(halves) > 2:
        return None
    head = halves[0].split(":") if halves[0] else []
    tail = (halves[1].split(":") if halves[1] else []) if len(halves) == 2 else []
    last = tail if len(halves) == 2 else head
    dotted = last[-1].split(".") if last else []
    if len(dotted) == 4:
        if not all(_BYTE.fullmatch(part) and int(part) <= 255 for part in dotted):
            return None
        b = [int(part) for part in dotted]
        last[-1:] = [format(b[0] << 8 | b[1], "x"), format(b[2] << 8 | b[3], "x")]
    missing = 8 - len(head) - len(tail)
    if (missing != 0) if len(halves) == 1 else (missing < 1):
        return None
    hextets = head + ["0"] * (missing if len(halves) == 2 else 0) + tail
    return hextets if all(_HEXTET.fullmatch(h) for h in hextets) else None
