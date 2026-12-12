"""The page offers exactly the categories the service accepts: frontend/features/scraper/categories.ts keeps its own
copy of the list, one category to a line, so the two can't drift apart unnoticed."""

import re
from pathlib import Path

from app.scraper.site import ALL_BOOKS, CATEGORIES

PAGE_LIST = Path(__file__).resolve().parents[3] / "frontend" / "features" / "scraper" / "categories.ts"
ENTRY = re.compile(r'\{ slug: "([^"]+)", name: "([^"]+)", books: (\d+), pages: (\d+) \}')


def test_the_page_offers_the_same_categories():
    found = [(slug, name, int(books), int(pages)) for slug, name, books, pages in
             ENTRY.findall(PAGE_LIST.read_text(encoding="utf-8"))]
    assert found == [(c.slug, c.name, c.books, c.pages) for c in (ALL_BOOKS, *CATEGORIES)]
