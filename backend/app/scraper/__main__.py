"""The scraper from the command line: the web page's parsers, fetcher and file writers, with no cache, no book or
time cap, and no page cap beyond the category's own.

    cd backend && uv run python -m app.scraper --category travel --pages 1 --out travel.xlsx

Also --no-details (faster, without each book's stock count and code), .csv by the file's extension, and
--list-categories.
"""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx2

from app.scraper.cache import NoCache
from app.scraper.export import RunInfo, csv_bytes, workbook_bytes
from app.scraper.fetch import HttpFetcher, make_client
from app.scraper.run import RunRequest, scrape
from app.scraper.site import ALL_BOOKS, CATEGORIES, Category, site_url


def pick_category(value: str) -> Category | None:
    """A category by its slug (travel_2), its slug without the number (travel) or its name (Travel)."""
    wanted = value.strip().lower()
    for category in (ALL_BOOKS, *CATEGORIES):
        if wanted in (category.slug, category.slug.rsplit("_", 1)[0], category.name.lower()):
            return category
    return None


def main(argv: list[str] | None = None, transport: httpx2.AsyncBaseTransport | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.scraper",
                                     description="Collect books from Books to Scrape into Excel or CSV.")
    parser.add_argument("--category", help="a category's name or slug, such as travel, or all")
    parser.add_argument("--pages", type=int, default=1, help="how many listing pages, 20 books each (default 1)")
    parser.add_argument("--no-details", action="store_true",
                        help="skip each book's own page: faster, but no stock count or code")
    parser.add_argument("--out", help="the file to write, ending .xlsx or .csv")
    parser.add_argument("--list-categories", action="store_true", help="list the categories and stop")
    args = parser.parse_args(argv)

    if args.list_categories:
        for category in (ALL_BOOKS, *CATEGORIES):
            print(f"{category.slug}  {category.name} ({category.books:,} books)")
        return 0
    if not args.category or not args.out:
        print("Give --category and --out, or --list-categories.", file=sys.stderr)
        return 2
    category = pick_category(args.category)
    if category is None:
        print(f"Unknown category: {args.category}. See --list-categories.", file=sys.stderr)
        return 2
    out = Path(args.out)
    kind = out.suffix.lower().lstrip(".")
    if kind not in ("xlsx", "csv"):
        print("Save as .xlsx or .csv.", file=sys.stderr)
        return 2
    if args.pages < 1:
        print("--pages must be 1 or more.", file=sys.stderr)
        return 2
    return asyncio.run(_collect(category, args.pages, not args.no_details, out, kind, transport))


async def _collect(category: Category, pages: int, details: bool, out: Path, kind: str,
                   transport: httpx2.AsyncBaseTransport | None) -> int:
    site = site_url(os.environ)
    started = datetime.now(UTC)
    books: list[dict[str, Any]] = []
    done: dict[str, Any] = {}
    listed = 0
    async with make_client(transport) as client:
        events = scrape(RunRequest(category, pages, details), HttpFetcher(client, site), NoCache(), base=site,
                        clock=time.monotonic, now=lambda: datetime.now(UTC), max_pages=None, max_books=None,
                        time_limit=None)
        async for event in events:
            if event["type"] == "page":
                listed += 1
                print(f"Page {event['page']} of {event['pages']}: {event['books']} books")
            elif event["type"] == "book":
                books.append(event["book"])
            elif event["type"] == "note":
                print(event["message"], file=sys.stderr)
            else:
                done = event
    if done.get("reason") == "site_down":
        return 1
    run: RunInfo = {"site": site, "category": category.name, "categorySlug": category.slug, "pages": listed,
                    "details": details, "startedAt": started.isoformat(), "seconds": done["seconds"],
                    "fromSite": done["fromSite"], "fromCache": done["fromCache"], "saved": done["saved"]}
    out.write_bytes(workbook_bytes(books, run) if kind == "xlsx" else csv_bytes(books))
    print(f"{len(books)} books in {done['seconds']:.1f} s. Saved to {out}.")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):  # a Windows console can't show every title's characters
        sys.stdout.reconfigure(errors="replace")
        sys.stderr.reconfigure(errors="replace")
    sys.exit(main())
