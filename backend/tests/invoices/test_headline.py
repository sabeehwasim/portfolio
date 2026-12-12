from datetime import date
from decimal import Decimal as D

import pytest

from app.invoices.layouts import read_invoice
from app.invoices.layouts.headline import headline_fields, read
from app.invoices.pdf_text import PageText, PdfText, TextLine, Word, read_pdf
from tests.invoices.paths import FIXTURES

LINES_NOTE = "Reading the lines needs rules for this supplier's layout."


@pytest.mark.parametrize("lines, total", [
    (["Subtotal $10.00", "Total tax $1.00", "Total $11.00"], D("11.00")),
    (["Total $11.00", "Amount due $12.00"], D("12.00")),
    (["Total $5.00", "Total $6.00"], D("6.00")),
    (["Sub total $9.00", "Total excl. VAT $9.00", "Total VAT $1.89", "Total $10.89"], D("10.89")),
])
def test_the_highest_total_label_wins_and_the_last_of_equals(lines, total):
    assert headline_fields(lines).total == total


def test_a_total_on_the_next_line():
    fields = headline_fields(["Grand total", "EUR 2.491,68"])
    assert (fields.total, fields.currency) == (D("2491.68"), "EUR")


def test_a_total_with_a_narrow_no_break_space():
    fields = headline_fields(["Total due 1\u202f234,56 €"])
    assert (fields.total, fields.currency) == (D("1234.56"), "EUR")


def test_a_line_total_column_is_not_the_invoice_total():
    assert headline_fields(["Service Hours Rate Line total", "Proof rounds 4 65.00 260.00"]).total is None


def test_a_bare_count_is_not_an_amount():
    assert headline_fields(["Total 16 pages"]).total is None


@pytest.mark.parametrize("line, total, currency", [
    ("Total due -$21.60", D("-21.60"), "USD"),
    ("Total due −$21.60", D("-21.60"), "USD"),
    ("Total due ($21.60)", D("-21.60"), "USD"),
    ("Total due -€21,60", D("-21.60"), "EUR"),
])
def test_a_negative_total_keeps_its_sign(line, total, currency):
    fields = headline_fields([line])
    assert (fields.total, fields.currency) == (total, currency)


def test_a_total_in_a_row_of_values_under_its_label():
    fields = headline_fields(["Invoice Number Invoice Date Total Due", "INV-100 12/01/2026 $55.00"])
    assert (fields.total, fields.currency) == (D("55.00"), "USD")


def test_a_total_column_in_the_lines_table_is_not_the_invoice_total():
    assert headline_fields(["Description Qty Price Total", "Widget 2 $5.00 $10.00", "Sum $10.00"]).total is None


@pytest.mark.parametrize("lines, total", [
    (["Total $120.00", "Tax total $20.00"], D("120.00")),
    (["Total $120.00", "VAT total $20.00"], D("120.00")),
    (["Total $120.00", "Net total $100.00"], D("120.00")),
    (["Total $108.00", "Total paid $0.00"], D("108.00")),
    (["Sub-total $100.00", "Tax $8.00", "Amount payable $108.00"], None),
    (["Total weight 12.50 kg", "Amount to pay: $90.00"], None),
    (["Total due: $1,080.00 (includes $80.00 tax)"], D("1080.00")),
    (["Total (incl. $8.00 tax) $108.00"], D("108.00")),
    (["Total due $55.00 Paid $0.00"], D("55.00")),
    (["Total incl. VAT €108,00"], D("108.00")),
    (["Total 4 65.00 260.00"], D("260.00")),
    (["Amount due by 31.12.2026", "€500,00"], D("500.00")),
])
def test_only_the_invoice_total_is_taken_as_the_total(lines, total):
    assert headline_fields(lines).total == total


def test_the_invoice_date_is_not_the_due_date():
    assert headline_fields(["Due date: 2026-12-31", "Date: 2026-12-01"]).invoice_date == date(2026, 12, 1)


@pytest.mark.parametrize("lines, invoice_date", [
    (["Order date: 2026-11-01", "Date: 2026-11-05"], date(2026, 11, 5)),
    (["Delivery date: 2026-11-07"], None),
    (["Ship date: 2026-11-07", "Payment date: 2026-12-07"], None),
])
def test_other_dates_are_not_the_invoice_date(lines, invoice_date):
    assert headline_fields(lines).invoice_date == invoice_date


def test_an_invoice_number_with_a_typographic_hyphen():
    assert headline_fields(["Invoice No: 2026‑118"]).number == "2026-118"


def test_a_date_that_cannot_be_read_is_quoted():
    fields = headline_fields(["Invoice date: 31/31/2026"])
    assert (fields.invoice_date, fields.unreadable_date) == (None, "31/31/2026")


@pytest.mark.parametrize("line, number", [
    ("Invoice #: INV-77", "INV-77"), ("INVOICE NO. 2026/118", "2026/118"),
    ("Invoice Number: BPS-1093", "BPS-1093"), ("Invoice Notes: see below", None), ("Invoice # Date", None),
])
def test_invoice_numbers(line, number):
    assert headline_fields([line]).number == number


def convert(name):
    path = FIXTURES / name
    return read_invoice(read_pdf(path.read_bytes()), path.name)


@pytest.mark.parametrize("name, number, invoice_date, total, currency", [
    ("other-labelled.pdf", "BPS-1093", date(2026, 11, 18), D("1140.00"), "USD"),
    ("other-uk.pdf", "4471", date(2026, 11, 13), D("90.00"), "GBP"),
    ("other-eu.pdf", "2026/118", date(2026, 11, 28), D("2491.68"), "EUR"),
])
def test_other_suppliers_give_up_their_number_date_and_total(name, number, invoice_date, total, currency):
    inv = convert(name)
    assert (inv.status, inv.supplier, inv.lines) == ("partly_read", None, [])
    assert (inv.number, inv.invoice_date, inv.total, inv.currency) == (number, invoice_date, total, currency)
    assert inv.notes == [f"Read the invoice number, date and total. {LINES_NOTE}"]


def test_partly_read_names_what_is_missing():
    inv = convert("other-total-only.pdf")
    assert (inv.status, inv.number, inv.invoice_date, inv.total, inv.currency) == (
        "partly_read", None, None, D("300.00"), "USD")
    assert inv.notes == [f"Read the total. Couldn't find the invoice number or date. {LINES_NOTE}"]


def test_a_pdf_with_no_invoice_details_is_not_read():
    inv = convert("letter.pdf")
    assert (inv.status, inv.notes) == ("not_read", ["Couldn't find an invoice number, date or total."])


def pdf_of(*lines):
    text_lines = [TextLine([Word(w, 0, 0, i * 12.0) for w in line.split(" ")], i * 12.0) for i, line in enumerate(lines)]
    return PdfText([PageText(1, 612.0, text_lines)])


def test_an_unreadable_date_is_quoted_rather_than_called_missing():
    inv = read(pdf_of("Invoice No. 55", "Invoice date: 31/31/2026", "Total $10.00"), "x.pdf")
    assert inv.status == "partly_read"
    assert inv.notes == [f"Read the invoice number and total. {LINES_NOTE}", "The date “31/31/2026” couldn't be read."]


def test_only_the_first_two_pages_are_searched():
    pages = [PageText(n, 612.0, [TextLine([Word("Page", 0, 0, 0.0)], 0.0)]) for n in (1, 2)]
    pages.append(PageText(3, 612.0, [TextLine([Word("Total", 0, 0, 0.0), Word("$5.00", 0, 0, 0.0)], 0.0)]))
    assert read(PdfText(pages), "x.pdf").status == "not_read"


@pytest.mark.parametrize("lines, total", [
    (["Subtotal: $12.50", "Total: $1.375"], D("1.375")),
    (["Zwischensumme: 12,50 €", "Total: €1.375"], D("1375")),
    (["Total: $1.375"], D("1375")),
    (["Lieferdatum 03.04.", "Anlieferung 10.30 Uhr", "Total: 1.375 €"], D("1375")),
])
def test_a_lone_three_decimal_total_follows_the_invoice_decimal_style(lines, total):
    assert headline_fields(lines).total == total


@pytest.mark.parametrize("date_line, total_line, noted", [
    ("Invoice date: 03/04/2026", "Total £10.00", True),
    ("Invoice date: 03/04/2026", "Total €10,00", True),
    ("Invoice date: 03/04/2026", "Total 10.00", True),
    ("Invoice date: 03/04/2026", "Total $10.00", False),
    ("Invoice date: 13/04/2026", "Total £10.00", False),
])
def test_an_ambiguous_slashed_date_gets_a_note_unless_the_invoice_is_in_dollars(date_line, total_line, noted):
    inv = read(pdf_of("Invoice No. 55", date_line, total_line), "x.pdf")
    note = "The date “03/04/2026” was read month first, as 4 Mar 2026; it could also be 3 Apr 2026."
    assert (note in inv.notes) == noted
    assert inv.invoice_date == (date(2026, 3, 4) if "03/04" in date_line else date(2026, 4, 13))
