import pytest

from app.scraper.site import (
    ALL_BOOKS, CATEGORIES, DEFAULT_SITE, Category, find_category, listing_path, on_site, site_url,
)

TRAVEL = Category("travel_2", "Travel", 11, 1)
MYSTERY = Category("mystery_3", "Mystery", 32, 2)


def test_the_category_list():
    assert len(CATEGORIES) == 47
    assert len({category.slug for category in CATEGORIES}) == 47
    assert CATEGORIES[0] == TRAVEL
    assert find_category("travel_2") == TRAVEL
    assert find_category("crime_51") == Category("crime_51", "Crime", 1, 1)


def test_page_counts_follow_twenty_books_a_page():
    for category in CATEGORIES:
        assert category.pages == -(-category.books // 20), category.slug


@pytest.mark.parametrize("slug", ["default_15", "add-a-comment_18", "erotica_50", "Travel", "travel", "", "../x"])
def test_placeholders_erotica_and_anything_else_are_left_out(slug):
    assert find_category(slug) is None


def test_all_books():
    assert ALL_BOOKS == Category("all", "All books", 1000, 50)
    assert find_category("all") is ALL_BOOKS


def test_listing_paths():
    assert listing_path(ALL_BOOKS, 1) == "catalogue/page-1.html"
    assert listing_path(ALL_BOOKS, 2) == "catalogue/page-2.html"
    assert listing_path(TRAVEL, 1) == "catalogue/category/books/travel_2/index.html"
    assert listing_path(MYSTERY, 2) == "catalogue/category/books/mystery_3/page-2.html"


def test_the_shop_by_default():
    assert DEFAULT_SITE == "https://books.toscrape.com/"
    assert site_url({}) == DEFAULT_SITE
    assert site_url({"SCRAPER_SITE": ""}) == DEFAULT_SITE


@pytest.mark.parametrize("value, site", [
    ("http://127.0.0.1:8200/", "http://127.0.0.1:8200/"),
    ("http://127.0.0.1:8200", "http://127.0.0.1:8200/"),
    ("http://localhost:8200", "http://localhost:8200/"),
    ("http://[::1]:8200/", "http://[::1]:8200/"),
    ("http://127.0.0.2:8200/", "http://127.0.0.2:8200/"),
])
def test_a_loopback_override_is_used(value, site):
    assert site_url({"SCRAPER_SITE": value}) == site


@pytest.mark.parametrize("value", [
    "https://example.com/",
    "http://10.0.0.5/",
    "http://192.168.1.10:8200/",
    "ftp://127.0.0.1/",
    "http://127.0.0.1.example.com/",
    "http://localhost.example.com/",
    "http://user@127.0.0.1:8200/",
    "127.0.0.1:8200",
    "not a url",
])
def test_any_other_override_is_ignored(value):
    assert site_url({"SCRAPER_SITE": value}) == DEFAULT_SITE


@pytest.mark.parametrize("url, expected", [
    ("https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html", True),
    ("https://books.toscrape.com/", True),
    ("https://books.toscrape.com.evil.test/catalogue/x", False),
    ("http://books.toscrape.com/catalogue/x", False),
    ("https://books.toscrape.com:8443/catalogue/x", False),
    ("https://user@books.toscrape.com/catalogue/x", False),
    ("javascript:alert(1)", False),
    ("/catalogue/x", False),
    ("", False),
])
def test_on_the_shop(url, expected):
    assert on_site(url, DEFAULT_SITE) is expected


def test_on_a_local_copy():
    base = "http://127.0.0.1:8200/"
    assert on_site("http://127.0.0.1:8200/catalogue/x_1/index.html", base)
    assert not on_site("http://127.0.0.1:8201/catalogue/x_1/index.html", base)
    assert not on_site("https://books.toscrape.com/catalogue/x_1/index.html", base)
