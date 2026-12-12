from decimal import Decimal

from app.scraper.parse import Details, ListingBook, parse_book, parse_listing
from tests.scraper.practice_site import ALL, BASE, MYSTERY, TRAVEL, respond

TRAVEL_PATH = "catalogue/category/books/travel_2/index.html"
URL = BASE + "catalogue/page-1.html"


def _pod(inner: str, href: str = "a_1/index.html", title: str = "A Book") -> str:
    return f'<article class="product_pod"><h3><a href="{href}" title="{title}">{title}</a></h3>{inner}</article>'


def test_listing_fields():
    listing = parse_listing(respond(TRAVEL_PATH)[1], BASE + TRAVEL_PATH)
    assert len(listing.books) == 11
    assert listing.pages is None  # one page, so no pager
    book = TRAVEL[0]
    assert listing.books[0] == ListingBook(
        title=book.title, url=BASE + book.path, price=Decimal(book.price), rating=book.rating, in_stock=True)
    assert [b.title for b in listing.books] == [b.title for b in TRAVEL]


def test_a_long_title_comes_whole_from_the_link_title():
    listing = parse_listing(respond(TRAVEL_PATH)[1], BASE + TRAVEL_PATH)
    assert listing.books[5].title == "Walking the Coast Path from Land's End to the Lizard"


def test_pages_from_the_pager():
    first = parse_listing(respond("catalogue/category/books/mystery_3/index.html")[1],
                          BASE + "catalogue/category/books/mystery_3/index.html")
    second = parse_listing(respond("catalogue/category/books/mystery_3/page-2.html")[1],
                           BASE + "catalogue/category/books/mystery_3/page-2.html")
    assert (first.pages, len(first.books)) == (2, 20)
    assert (second.pages, len(second.books)) == (2, 12)
    assert second.books[0].url == BASE + MYSTERY[20].path


def test_links_resolve_from_the_all_books_pages():
    listing = parse_listing(respond("catalogue/page-2.html")[1], BASE + "catalogue/page-2.html")
    assert listing.pages == 2
    assert [b.url for b in listing.books] == [BASE + b.path for b in ALL[20:]]


def test_book_page():
    book = TRAVEL[0]
    assert parse_book(respond(book.path)[1]) == Details(
        title=book.title, upc=book.upc, stock=book.stock, category="Travel")


def test_quotes_accents_and_ampersands_come_through():
    titles = [parse_book(respond(book.path)[1]).title for book in (MYSTERY[6], MYSTERY[21], TRAVEL[3], TRAVEL[2])]
    assert titles == ['The "Perfect" Witness', "Midnight at the Museum Café", "Maps & Margins",
                      "The Night Train to Kraków"]


def test_listing_with_odd_books():
    page = "".join([
        _pod('<p class="star-rating Three"></p><p class="instock availability">In stock</p>', title="No Price"),
        _pod('<p class="star-rating Six"></p><p class="price_color">£10.00</p>'
             '<p class="instock availability">In stock</p>', "b_2/index.html", "Odd Rating"),
        _pod('<p class="star-rating One"></p><p class="price_color">£10.00</p>', "c_3/index.html", "No Stock Line"),
        _pod('<p class="star-rating Five"></p><p class="price_color">£1,012.50</p>'
             '<p class="availability">Out of stock</p>', "d_4/index.html", "The &quot;Best&quot; Café"),
        _pod('<p class="price_color">£ free</p>', "e_5/index.html", "  Many   Spaces \n Here "),
        '<article class="product_pod"><h3>No link at all</h3></article>',
    ])
    books = parse_listing(page, URL).books
    assert [b.title for b in books] == ["No Price", "Odd Rating", "No Stock Line", 'The "Best" Café',
                                        "Many Spaces Here"]
    assert [b.price for b in books] == [None, Decimal("10.00"), Decimal("10.00"), Decimal("1012.50"), None]
    assert [b.rating for b in books] == [3, None, 1, 5, None]
    assert [b.in_stock for b in books] == [True, True, None, False, None]
    assert books[0].url == BASE + "catalogue/a_1/index.html"


def test_a_mojibake_pound_still_reads():
    page = _pod('<p class="price_color">Â£45.17</p>')
    assert parse_listing(page, URL).books[0].price == Decimal("45.17")


def test_without_a_pager_the_page_count_is_unknown_and_an_empty_page_has_no_books():
    assert parse_listing("<html><body><p>Nothing here</p></body></html>", URL) == parse_listing("", URL)
    assert parse_listing("", URL).books == [] and parse_listing("", URL).pages is None


def test_a_book_page_with_pieces_missing():
    assert parse_book("<html><body><h1> Only  a title </h1></body></html>") == Details(
        title="Only a title", upc=None, stock=None, category=None)
    assert parse_book("<p>Not a book</p>") == Details(title=None, upc=None, stock=None, category=None)


def test_a_book_out_of_stock_has_none_left():
    page = '<div class="product_main"><h1>Gone</h1><p class="availability">Out of stock</p></div>'
    assert parse_book(page).stock == 0
