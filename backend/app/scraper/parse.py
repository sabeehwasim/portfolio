"""Reads the shop's listing and book pages into clean values, leaving out what a page doesn't have.

Beautiful Soup with Python's own html.parser: pure Python, and what clients recognise.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from urllib.parse import urljoin

from bs4 import BeautifulSoup, Tag

_RATINGS = {"One": 1, "Two": 2, "Three": 3, "Four": 4, "Five": 5}
_PRICE = re.compile(r"(\d[\d,]*\.\d{2})")
_PAGES = re.compile(r"\bof\s+(\d+)")
_AVAILABLE = re.compile(r"(\d+)\s+available")


@dataclass(frozen=True)
class ListingBook:
    title: str
    url: str
    price: Decimal | None
    rating: int | None
    in_stock: bool | None


@dataclass(frozen=True)
class Listing:
    books: list[ListingBook]
    pages: int | None  # None without a pager


@dataclass(frozen=True)
class Details:
    title: str | None
    upc: str | None
    stock: int | None
    category: str | None


def parse_listing(html: str, page_url: str) -> Listing:
    """The books on a listing page, in order, and how many pages the listing has (None without a pager)."""
    soup = BeautifulSoup(html, "html.parser")
    books = [book for pod in soup.select("article.product_pod") if (book := _listing_book(pod, page_url))]
    pager = soup.select_one("ul.pager li.current")
    pages = _PAGES.search(_text(pager)) if pager else None
    return Listing(books=books, pages=max(1, int(pages.group(1))) if pages else None)


def parse_book(html: str) -> Details:
    """A book page's own details: its full title, code (UPC), stock count and category."""
    soup = BeautifulSoup(html, "html.parser")
    heading = soup.select_one(".product_main h1") or soup.find("h1")
    crumbs = soup.select("ul.breadcrumb li")
    return Details(
        title=_text(heading) or None,
        upc=_table_value(soup, "UPC"),
        stock=_stock(soup),
        category=_text(crumbs[2]) or None if len(crumbs) >= 4 else None,
    )


def _listing_book(pod: Tag, page_url: str) -> ListingBook | None:
    link = pod.select_one("h3 a[href]")
    if link is None:
        return None
    title = " ".join(str(link.get("title") or link.get_text()).split())
    if not title:
        return None
    return ListingBook(
        title=title,
        url=urljoin(page_url, str(link["href"])),
        price=_price(pod.select_one("p.price_color")),
        rating=_rating(pod.select_one("p.star-rating")),
        in_stock=_in_stock(pod.select_one("p.availability")),
    )


def _text(element: Tag | None) -> str:
    return " ".join(element.get_text().split()) if element is not None else ""


def _price(element: Tag | None) -> Decimal | None:
    match = _PRICE.search(_text(element))
    return Decimal(match.group(1).replace(",", "")) if match else None


def _rating(element: Tag | None) -> int | None:
    if element is None:
        return None
    return next((_RATINGS[name] for name in element.get("class") or [] if name in _RATINGS), None)


def _in_stock(element: Tag | None) -> bool | None:
    text = _text(element).lower()
    if "out of stock" in text or "unavailable" in text:
        return False
    return True if "in stock" in text else None


def _stock(soup: BeautifulSoup) -> int | None:
    text = _text(soup.select_one(".product_main p.availability") or soup.select_one("p.availability"))
    text = text or (_table_value(soup, "Availability") or "")
    if match := _AVAILABLE.search(text):
        return int(match.group(1))
    return 0 if "out of stock" in text.lower() else None


def _table_value(soup: BeautifulSoup, name: str) -> str | None:
    for row in soup.select("table tr"):
        if _text(row.find("th")) == name:
            return _text(row.find("td")) or None
    return None
