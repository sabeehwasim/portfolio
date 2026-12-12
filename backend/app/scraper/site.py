"""The one shop the scraper may visit, its categories, and the caps on a run.

Books to Scrape is a practice bookshop made for learning to scrape. Visitors pick from this list; they can never
give an address. SCRAPER_SITE may point the scraper at a copy of the shop, but only on this machine (tests use one).
"""

from __future__ import annotations

import ipaddress
from collections.abc import Mapping
from dataclasses import dataclass
from urllib.parse import urlsplit, urlunsplit

DEFAULT_SITE = "https://books.toscrape.com/"
MAX_PAGES = 5
MAX_BOOKS = 100
TIME_LIMIT_SECONDS = 40.0
CONCURRENCY = 4


@dataclass(frozen=True)
class Category:
    slug: str
    name: str
    books: int
    pages: int


ALL_BOOKS = Category("all", "All books", 1000, 50)

# Read from the shop on 12 Dec 2026, in the shop's own order. Left out: "Default" and "Add a comment" (the shop's
# placeholders, which would read as a bug here) and "Erotica" (not for a portfolio).
CATEGORIES: tuple[Category, ...] = (
    Category("travel_2", "Travel", 11, 1),
    Category("mystery_3", "Mystery", 32, 2),
    Category("historical-fiction_4", "Historical Fiction", 26, 2),
    Category("sequential-art_5", "Sequential Art", 75, 4),
    Category("classics_6", "Classics", 19, 1),
    Category("philosophy_7", "Philosophy", 11, 1),
    Category("romance_8", "Romance", 35, 2),
    Category("womens-fiction_9", "Womens Fiction", 17, 1),
    Category("fiction_10", "Fiction", 65, 4),
    Category("childrens_11", "Childrens", 29, 2),
    Category("religion_12", "Religion", 7, 1),
    Category("nonfiction_13", "Nonfiction", 110, 6),
    Category("music_14", "Music", 13, 1),
    Category("science-fiction_16", "Science Fiction", 16, 1),
    Category("sports-and-games_17", "Sports and Games", 5, 1),
    Category("fantasy_19", "Fantasy", 48, 3),
    Category("new-adult_20", "New Adult", 6, 1),
    Category("young-adult_21", "Young Adult", 54, 3),
    Category("science_22", "Science", 14, 1),
    Category("poetry_23", "Poetry", 19, 1),
    Category("paranormal_24", "Paranormal", 1, 1),
    Category("art_25", "Art", 8, 1),
    Category("psychology_26", "Psychology", 7, 1),
    Category("autobiography_27", "Autobiography", 9, 1),
    Category("parenting_28", "Parenting", 1, 1),
    Category("adult-fiction_29", "Adult Fiction", 1, 1),
    Category("humor_30", "Humor", 10, 1),
    Category("horror_31", "Horror", 17, 1),
    Category("history_32", "History", 18, 1),
    Category("food-and-drink_33", "Food and Drink", 30, 2),
    Category("christian-fiction_34", "Christian Fiction", 6, 1),
    Category("business_35", "Business", 12, 1),
    Category("biography_36", "Biography", 5, 1),
    Category("thriller_37", "Thriller", 11, 1),
    Category("contemporary_38", "Contemporary", 3, 1),
    Category("spirituality_39", "Spirituality", 6, 1),
    Category("academic_40", "Academic", 1, 1),
    Category("self-help_41", "Self Help", 5, 1),
    Category("historical_42", "Historical", 2, 1),
    Category("christian_43", "Christian", 3, 1),
    Category("suspense_44", "Suspense", 1, 1),
    Category("short-stories_45", "Short Stories", 1, 1),
    Category("novels_46", "Novels", 1, 1),
    Category("health_47", "Health", 4, 1),
    Category("politics_48", "Politics", 3, 1),
    Category("cultural_49", "Cultural", 1, 1),
    Category("crime_51", "Crime", 1, 1),
)

_BY_SLUG = {category.slug: category for category in (ALL_BOOKS, *CATEGORIES)}


def find_category(slug: str) -> Category | None:
    return _BY_SLUG.get(slug)


def listing_path(category: Category, page: int) -> str:
    """A listing page's path under the shop's root."""
    if category.slug == ALL_BOOKS.slug:
        return f"catalogue/page-{page}.html"
    return f"catalogue/category/books/{category.slug}/{'index.html' if page == 1 else f'page-{page}.html'}"


def site_url(env: Mapping[str, str]) -> str:
    """The shop's root, ending in a slash: the real shop, or a copy on this machine named by SCRAPER_SITE."""
    value = (env.get("SCRAPER_SITE") or "").strip()
    if not value:
        return DEFAULT_SITE
    parts = urlsplit(value)
    if parts.scheme not in ("http", "https") or parts.username or parts.password or not _loopback(parts.hostname):
        return DEFAULT_SITE
    path = parts.path if parts.path.endswith("/") else parts.path + "/"
    return urlunsplit((parts.scheme, parts.netloc, path, "", ""))


def on_site(url: str, base: str) -> bool:
    """Whether an address is on the shop: same scheme, host and port, under its root, with no user name."""
    try:
        target, home = urlsplit(url), urlsplit(base)
        same_place = (target.scheme, target.hostname, target.port) == (home.scheme, home.hostname, home.port)
    except ValueError:  # a port out of range, or a malformed IPv6 host
        return False
    return (
        same_place
        and target.scheme in ("http", "https")
        and target.username is None
        and target.password is None
        and target.path.startswith(home.path)
    )


def _loopback(host: str | None) -> bool:
    if not host:
        return False
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False
