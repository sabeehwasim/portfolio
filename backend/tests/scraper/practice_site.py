"""A small copy of Books to Scrape for tests: invented books in the shop's own markup, at the shop's own paths.

Pytest reaches it through transport(). The browser tests serve `app` on port 8200
(`uv run --extra dev uvicorn tests.scraper.practice_site:app --port 8200`) and point the scraper at it with
SCRAPER_SITE. It has "All books" (2 pages), Travel (travel_2, 1 page) and Mystery (mystery_3, 2 pages), one book
page that is slow to answer and one that fails.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
import unicodedata
from dataclasses import dataclass
from html import escape

import httpx2
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import Response
from starlette.routing import Route

BASE = "http://127.0.0.1:8200/"
SLOW_SECONDS = 3.0
_RATINGS = ("One", "Two", "Three", "Four", "Five")


@dataclass(frozen=True)
class PracticeBook:
    number: int
    title: str
    category: str
    category_slug: str

    @property
    def slug(self) -> str:
        plain = unicodedata.normalize("NFKD", self.title).encode("ascii", "ignore").decode().lower()
        plain = re.sub(r"['\"]", "", plain)
        return re.sub(r"[^a-z0-9]+", "-", plain).strip("-") + f"_{self.number}"

    @property
    def path(self) -> str:
        return f"catalogue/{self.slug}/index.html"

    @property
    def price(self) -> str:
        cents = 1000 + (self.number * 7919) % 5000
        return f"{cents // 100}.{cents % 100:02d}"

    @property
    def rating(self) -> int:
        return 1 + self.number % 5

    @property
    def stock(self) -> int:
        return 1 + (self.number * 13) % 22

    @property
    def upc(self) -> str:
        return hashlib.sha256(self.title.encode()).hexdigest()[:16]


def _books(first: int, category: str, slug: str, titles: list[str]) -> list[PracticeBook]:
    return [PracticeBook(first + i, title, category, slug) for i, title in enumerate(titles)]


TRAVEL = _books(101, "Travel", "travel_2", [
    "Rivers of the Long Valley", "A Week in Lisbon's Hills", "The Night Train to Kraków", "Maps & Margins",
    "Salt Roads", "Walking the Coast Path from Land's End to the Lizard", "Under the Northern Lights",
    "The Island Ferry", "Quiet Harbours", "Desert Notebook", "Letters from the Pass",
])
MYSTERY = _books(201, "Mystery", "mystery_3", [
    "The Locked Greenhouse", "A Case of Missing Ink", "The Clockmaker's Alibi", "Murder at Fenwick Hall",
    "The Seventh Key", "Fog over Marlow", 'The "Perfect" Witness', "Death in the Reading Room", "The Copper Button",
    "Silence at Number Nine", "The Vanishing Curator", "A Ledger of Lies", "The Last Lighthouse Keeper",
    "Footprints in Frost", "The Twelfth Guest", "Shadows on Mill Lane", "The Orchid Inquiry", "Ashes at Dawn",
    "The Stationmaster's Secret", "A Quiet Poison", "The Paper Swan", "Midnight at the Museum Café",
    "The Borrowed Name", "Lanterns in the Marsh", "The Blue Envelope", "Echoes of Elm Street",
    "The Cartographer's Daughter", "Rain on the Wharf", "The Silver Thimble", "One Too Many Keys",
    "The Winter Inquest", "Dust & Diamonds",
])
POETRY = _books(301, "Poetry", "poetry_23", [  # listed only under "All books"
    "Small Hours", "Songs for a Grey Morning", "Salt and Starlight", "The Orchard Poems", "Weathering",
    "Lines from a Kitchen Table",
])
ALL = POETRY + TRAVEL + MYSTERY[:23]  # 40 books: two pages of 20

SLOW_BOOK = POETRY[4].path  # fifth on "All books" page 1: the browser tests press Stop while it waits
FAILING_BOOK = MYSTERY[25].path  # on Mystery page 2: answers 500

_BY_PATH = {book.path: book for book in TRAVEL + MYSTERY + POETRY}


def respond(path: str) -> tuple[int, str]:
    """A path under the shop's root (no leading slash) as the shop would answer it: (status, page)."""
    if path in ("", "index.html"):
        return 200, _listing("All products", ALL[:20], 1, 2, "catalogue/", "All products")
    if path == FAILING_BOOK:
        return 500, "<html><body><h1>Server Error (500)</h1></body></html>"
    if path in _BY_PATH:
        return 200, _book_page(_BY_PATH[path])
    if match := re.fullmatch(r"catalogue/page-([12])\.html", path):
        page = int(match.group(1))
        return 200, _listing("All products", ALL[(page - 1) * 20:page * 20], page, 2, "", "All products")
    for books, name, slug in ((TRAVEL, "Travel", "travel_2"), (MYSTERY, "Mystery", "mystery_3")):
        pages = -(-len(books) // 20)
        if match := re.fullmatch(rf"catalogue/category/books/{slug}/(index|page-(\d+))\.html", path):
            page = int(match.group(2) or 1)
            if match.group(2) and page == 1 or not 1 <= page <= pages:  # the shop has no page-1.html for these
                break
            return 200, _listing(name, books[(page - 1) * 20:page * 20], page, pages, "../../../", name, len(books))
    return 404, "<html><body><h1>Not Found</h1></body></html>"


def _listing(title: str, books: list[PracticeBook], page: int, pages: int, prefix: str, crumb: str,
             total: int | None = None) -> str:
    items = "\n".join(_product_pod(book, prefix) for book in books)
    pager = ""
    if pages > 1:
        previous = f'<li class="previous"><a href="page-{page - 1}.html">previous</a></li>' if page > 1 else ""
        following = f'<li class="next"><a href="page-{page + 1}.html">next</a></li>' if page < pages else ""
        pager = f'<div><ul class="pager">{previous}<li class="current">\n    Page {page} of {pages}\n    </li>{following}</ul></div>'
    return f"""<!DOCTYPE html>
<html lang="en-us" class="no-js">
<head>
<title>
    {escape(title)} | Books to Scrape - Sandbox
</title>
<meta http-equiv="content-type" content="text/html; charset=UTF-8" />
</head>
<body id="default" class="default">
<div class="container-fluid page"><div class="page_inner">
<ul class="breadcrumb">
    <li><a href="{prefix}../index.html">Home</a></li>
    <li class="active">{escape(crumb)}</li>
</ul>
<div class="page-header action"><h1>{escape(title)}</h1></div>
<form method="get" class="form-horizontal"><strong>{total or len(books)}</strong> results.</form>
<section>
<div class="alert alert-warning" role="alert"><strong>Warning!</strong> This is a demo website for web scraping purposes.</div>
<div>
<ol class="row">
{items}
</ol>
{pager}
</div>
</section>
</div></div>
</body>
</html>
"""


def _product_pod(book: PracticeBook, prefix: str) -> str:
    href = f"{prefix}{book.slug}/index.html"
    shown = book.title if len(book.title) <= 40 else book.title[:37] + "..."  # the shop cuts long link text
    stars = "\n".join('<i class="icon-star"></i>' for _ in range(5))
    return f"""<li class="col-xs-6 col-sm-4 col-md-3 col-lg-3">
<article class="product_pod">
    <div class="image_container"><a href="{href}"><img src="../media/cache/{book.upc[:2]}/x.jpg" alt="{escape(book.title)}" class="thumbnail"></a></div>
    <p class="star-rating {_RATINGS[book.rating - 1]}">
{stars}
    </p>
    <h3><a href="{href}" title="{escape(book.title)}">{escape(shown)}</a></h3>
    <div class="product_price">
        <p class="price_color">£{book.price}</p>
        <p class="instock availability">
            <i class="icon-ok"></i>
                In stock
        </p>
        <form><button type="submit" class="btn btn-primary btn-block">Add to basket</button></form>
    </div>
</article>
</li>"""


def _book_page(book: PracticeBook) -> str:
    return f"""<!DOCTYPE html>
<html lang="en-us" class="no-js">
<head><title>{escape(book.title)} | Books to Scrape - Sandbox</title>
<meta http-equiv="content-type" content="text/html; charset=UTF-8" /></head>
<body id="default" class="default">
<div class="container-fluid page"><div class="page_inner">
<ul class="breadcrumb">
    <li><a href="../../index.html">Home</a></li>
    <li><a href="../category/books_1/index.html">Books</a></li>
    <li><a href="../category/books/{book.category_slug}/index.html">{escape(book.category)}</a></li>
    <li class="active">{escape(book.title)}</li>
</ul>
<article class="product_page">
<div class="row">
    <div class="col-sm-6 product_main">
        <h1>{escape(book.title)}</h1>
        <p class="price_color">£{book.price}</p>
        <p class="instock availability">
            <i class="icon-ok"></i>
                In stock ({book.stock} available)
        </p>
        <p class="star-rating {_RATINGS[book.rating - 1]}"><i class="icon-star"></i></p>
    </div>
</div>
<div id="product_description" class="sub-header"><h2>Product Description</h2></div>
<p>An invented book for testing the scraper.</p>
<div class="sub-header"><h2>Product Information</h2></div>
<table class="table table-striped">
    <tr><th>UPC</th><td>{book.upc}</td></tr>
    <tr><th>Product Type</th><td>Books</td></tr>
    <tr><th>Price (excl. tax)</th><td>£{book.price}</td></tr>
    <tr><th>Price (incl. tax)</th><td>£{book.price}</td></tr>
    <tr><th>Tax</th><td>£0.00</td></tr>
    <tr><th>Availability</th><td>In stock ({book.stock} available)</td></tr>
    <tr><th>Number of reviews</th><td>0</td></tr>
</table>
</article>
</div></div>
</body>
</html>
"""


def _http_response(path: str) -> tuple[int, bytes]:
    status, page = respond(path)
    return status, page.encode("utf-8")


async def _serve(request: Request) -> Response:
    path = request.path_params.get("path", "")
    if path == SLOW_BOOK:
        await asyncio.sleep(SLOW_SECONDS)
    status, body = _http_response(path)
    # Like the shop: no charset in the header, so a client that trusts the header alone reads "£" as "Â£".
    return Response(body, status_code=status, headers={"content-type": "text/html"})


app = Starlette(routes=[Route("/", _serve), Route("/{path:path}", _serve)])


def transport() -> httpx2.MockTransport:
    """The copy without the network or the slow page's wait, for pytest."""
    def handle(request: httpx2.Request) -> httpx2.Response:
        status, body = _http_response(request.url.path.lstrip("/"))
        return httpx2.Response(status, content=body, headers={"content-type": "text/html"})
    return httpx2.MockTransport(handle)
