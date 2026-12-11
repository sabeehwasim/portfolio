from datetime import date, datetime
from io import BytesIO

import openpyxl
import pytest

from app.invoices.layouts import read_invoice
from app.invoices.models import Invoice
from app.invoices.pdf_text import REFUSALS, read_pdf
from app.invoices.workbook import build_workbook
from tests.invoices.paths import FIXTURES, SAMPLES

SAMPLE_NAMES = [
    "northbeam-nb-24117.pdf", "northbeam-nb-24168.pdf", "harbor-pine-hp-88207.pdf",
    "harbor-pine-hp-88241.pdf", "vogel-re-2026-0412.pdf", "vogel-re-2026-0437.pdf",
]
TODAY = date(2026, 12, 12)
INVOICE_HEADERS = ["File", "Supplier", "Invoice no.", "Invoice date", "Due date", "Currency", "Subtotal", "Tax",
                   "Fees", "Total", "Lines", "Status", "Notes"]
LINE_HEADERS = ["Supplier", "Invoice no.", "Invoice date", "Line", "Date", "Item code", "Description", "Quantity",
                "Unit", "Unit price", "Amount", "Currency"]


def samples():
    return [read_invoice(read_pdf((SAMPLES / name).read_bytes()), name) for name in SAMPLE_NAMES]


@pytest.fixture(scope="module")
def batch():
    invoices = samples()
    invoices.append(read_invoice(read_pdf((FIXTURES / "other-labelled.pdf").read_bytes()), "other-labelled.pdf"))
    invoices.append(Invoice("scan.pdf", "not_read", notes=[REFUSALS["scan"]]))
    return invoices


def open_book(invoices, data_only=False):
    _, data = build_workbook(invoices, today=TODAY)
    return openpyxl.load_workbook(BytesIO(data), data_only=data_only)


def rows(sheet):
    return [[cell.value for cell in row] for row in sheet.iter_rows(min_row=2)]


def test_the_file_is_named_for_the_day(batch):
    assert build_workbook(batch, today=TODAY)[0] == "dotwell-invoices-2026-12-12.xlsx"


def test_sheets_and_headers(batch):
    book = open_book(batch)
    assert book.sheetnames == ["Invoices", "Line items", "Totals"]
    assert [cell.value for cell in book["Invoices"][1]] == INVOICE_HEADERS
    assert [cell.value for cell in book["Line items"][1]] == LINE_HEADERS
    assert [cell.value for cell in book["Totals"][1]] == ["Currency", "Invoices", "Total"]


def test_invoice_rows(batch):
    by_file = {row[0]: row for row in rows(open_book(batch)["Invoices"])}
    assert by_file["northbeam-nb-24117.pdf"] == [
        "northbeam-nb-24117.pdf", "Northbeam Packaging Co.", "NB-24117", datetime(2026, 12, 1),
        datetime(2026, 12, 31), "USD", 739, 48.96, 35, 822.96, 5, "Read", None]
    assert by_file["harbor-pine-hp-88241.pdf"][11:] == [
        "Check", "Lines, tax and fees come to $292.99; the invoice says $302.99."]
    labelled = by_file["other-labelled.pdf"]
    assert (labelled[1], labelled[2], labelled[9], labelled[10], labelled[11]) == (
        None, "BPS-1093", 1140, None, "Partly read")
    assert by_file["scan.pdf"][11:] == ["Not read", REFUSALS["scan"]]


def test_line_items(batch):
    items = rows(open_book(batch)["Line items"])
    assert len(items) == 65
    assert items[0] == ["Northbeam Packaging Co.", "NB-24117", datetime(2026, 12, 1), 1, None, "MLR-1014",
                        "Kraft mailer, 10 x 14 in", 500, None, 0.38, 190, "USD"]
    freight = next(row for row in items if row[0] == "Harbor & Pine Freight")
    assert freight == ["Harbor & Pine Freight", "HP-88207", datetime(2026, 12, 1), 1, datetime(2026, 11, 2),
                       "PU-1102-A", "Brooklyn, NY to Maspeth, NY", 6, "kg", None, 19.1, "USD"]


def test_formats_and_layout(batch):
    book = open_book(batch)
    invoices, items = book["Invoices"], book["Line items"]
    assert invoices["G2"].number_format == "#,##0.00"
    assert invoices["D2"].number_format == "d mmm yyyy"
    assert items["H2"].number_format == "#,##0"  # a whole quantity: no trailing decimal point
    freight = next(row for row in items.iter_rows(min_row=2) if row[0].value == "Harbor & Pine Freight")
    assert freight[7].number_format == "#,##0.0##"  # 6.0 kg
    assert all(sheet.freeze_panes == "A2" for sheet in book.worksheets)
    assert [list(sheet.tables) for sheet in book.worksheets] == [["Invoices"], ["LineItems"], ["Totals"]]
    by_file = {row[0].value: row for row in invoices.iter_rows(min_row=2)}
    assert {cell.fill.fgColor.rgb for cell in by_file["harbor-pine-hp-88241.pdf"]} == {"FFFFF4D6"}
    assert {cell.fill.fgColor.rgb for cell in by_file["scan.pdf"]} == {"FFF2F4F7"}
    assert by_file["northbeam-nb-24117.pdf"][0].fill.fill_type is None
    assert invoices["M2"].alignment.wrap_text and items["G2"].alignment.wrap_text
    # Excel stores a 60-character width with its padding (60.71), and shows it as 60.
    assert max(dimension.width for dimension in invoices.column_dimensions.values()) < 61


def test_totals_are_per_currency_with_live_formulas():
    invoices = samples()
    totals = open_book(invoices)["Totals"]
    assert totals["B2"].value.startswith("=COUNTIFS(") and totals["C2"].value.startswith("=SUMIFS(")
    cached = open_book(invoices, data_only=True)["Totals"]
    assert rows(cached) == [["EUR", 2, 8913], ["USD", 4, 3280]]


def test_a_batch_with_nothing_read_still_makes_a_valid_workbook():
    book = open_book([Invoice("scan.pdf", "not_read", notes=[REFUSALS["scan"]])])
    assert rows(book["Line items"]) == [[None] * 12]
    assert rows(book["Totals"]) == [[None, None, None]]
