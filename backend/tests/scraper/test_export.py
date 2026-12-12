import csv
import io
from datetime import date

from openpyxl import load_workbook

from app.scraper.export import COLUMNS, csv_bytes, file_name, workbook_bytes

SHOP = "https://books.toscrape.com/catalogue/"
BOOKS = [
    {"title": "It's Only the Himalayas", "url": SHOP + "its-only-the-himalayas_981/index.html", "price": 45.17,
     "rating": 2, "inStock": True, "stock": 19, "upc": "a22124811bfa8350", "category": "Travel"},
    {"title": "Café £ Ledger", "url": SHOP + "cafe-ledger_811/index.html", "price": 49.4, "rating": None,
     "inStock": None, "stock": None, "upc": None, "category": None},
]
RUN = {"site": "https://books.toscrape.com/", "category": "Travel", "categorySlug": "travel_2", "pages": 1,
       "details": True, "startedAt": "2026-12-12T15:48:00Z", "seconds": 3.2, "fromSite": 9, "fromCache": 2,
       "saved": 0}
RISKY = ["=1+1", "+1", "-2", "@SUM(A1)", "\tx", "\rx", '=HYPERLINK("https://evil.test","x")']


def _book(**overrides):
    return {**BOOKS[0], **overrides}


def _sheets(books=BOOKS, run=RUN):
    workbook = load_workbook(io.BytesIO(workbook_bytes(books, run)))
    return workbook["Books"], workbook["Run"]


def test_the_columns():
    assert COLUMNS == ["Title", "Category", "Price", "Rating", "In stock", "Stock", "Code", "Link"]


def test_books_sheet():
    books, _ = _sheets()
    assert [cell.value for cell in books[1]] == COLUMNS
    assert all(cell.font.bold for cell in books[1])
    assert books.freeze_panes == "A2"
    assert books.auto_filter.ref == "A1:H3"
    assert books["A2"].value == "It's Only the Himalayas" and books["A2"].hyperlink.target == BOOKS[0]["url"]
    assert (books["C2"].value, books["C2"].number_format) == (45.17, '"£"#,##0.00')
    assert (books["D2"].value, books["E2"].value, books["F2"].value) == (2, True, 19)
    assert (books["G2"].value, books["H2"].value, books["B2"].value) == ("a22124811bfa8350", BOOKS[0]["url"], "Travel")
    assert [books.cell(3, column).value for column in range(2, 8)] == [None, 49.4, None, None, None, None]
    assert books["A3"].value == "Café £ Ledger"
    assert books.column_dimensions["A"].width >= 40 and books.column_dimensions["H"].width >= 40


def test_run_sheet():
    _, run = _sheets()
    assert [(row[0].value, row[1].value) for row in run.iter_rows()] == [
        ("Site", "https://books.toscrape.com/"),
        ("Category", "Travel"),
        ("Pages", 1),
        ("Book pages", "Opened"),
        ("Started (UTC)", "2026-12-12 15:48"),
        ("Seconds", 3.2),
        ("Books", 2),
        ("From the shop", 9),
        ("From the cache", 2),
        ("From saved copies", 0),
    ]
    assert run["A1"].font.bold


def test_no_cell_is_a_formula():
    books, _ = _sheets([_book(title=title, category=title, upc=title) for title in RISKY])
    for row in books.iter_rows(min_row=2):
        for cell in (row[0], row[1], row[6]):
            assert cell.data_type == "s", cell.value
    # A carriage return is stored as the _x000D_ escape, which Excel shows as the character; openpyxl doesn't.
    assert [row[0].value for row in books.iter_rows(min_row=2)] == [t.replace("\r", "_x000D_") for t in RISKY]


def test_an_empty_run_still_has_its_header():
    books, run = _sheets([])
    assert books.max_row == 1 and books.auto_filter.ref == "A1:H1"
    assert dict((row[0].value, row[1].value) for row in run.iter_rows())["Books"] == 0


def test_csv_has_a_bom_and_plain_values():
    data = csv_bytes(BOOKS)
    assert data.startswith(b"\xef\xbb\xbf")
    rows = list(csv.reader(io.StringIO(data.decode("utf-8-sig"), newline="")))
    assert rows == [
        COLUMNS,
        ["It's Only the Himalayas", "Travel", "45.17", "2", "TRUE", "19", "a22124811bfa8350", BOOKS[0]["url"]],
        ["Café £ Ledger", "", "49.40", "", "", "", "", BOOKS[1]["url"]],
    ]


def test_csv_cells_that_could_run_as_formulas_are_prefixed():
    data = csv_bytes([_book(title=title, category=title, upc=title) for title in RISKY])
    rows = list(csv.reader(io.StringIO(data.decode("utf-8-sig"), newline="")))[1:]
    assert [row[0] for row in rows] == ["'" + title for title in RISKY]
    assert [row[1] for row in rows] == ["'" + title for title in RISKY]
    assert [row[6] for row in rows] == ["'" + title for title in RISKY]
    assert rows[0][2] == "45.17"  # numbers are never prefixed


def test_file_name():
    assert file_name("travel_2", date(2026, 12, 12), "xlsx") == "books-travel_2-2026-12-12.xlsx"
    assert file_name("all", date(2026, 1, 2), "csv") == "books-all-2026-01-02.csv"
