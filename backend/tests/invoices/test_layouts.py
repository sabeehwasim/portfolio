from datetime import date
from decimal import Decimal as D

from app.invoices.layouts import read_invoice
from app.invoices.pdf_text import read_pdf
from tests.invoices.paths import FIXTURES, SAMPLES


def convert(path):
    return read_invoice(read_pdf(path.read_bytes()), path.name)


def convert_sample(name):
    return convert(SAMPLES / name)


def test_northbeam_nb_24117():
    inv = convert_sample("northbeam-nb-24117.pdf")
    assert (inv.status, inv.supplier, inv.number, inv.invoice_date, inv.due_date, inv.currency) == (
        "read", "Northbeam Packaging Co.", "NB-24117", date(2026, 12, 1), date(2026, 12, 31), "USD")
    assert (inv.subtotal, inv.tax, inv.fees, inv.total) == (D("739.00"), D("48.96"), D("35.00"), D("822.96"))
    assert [(l.item_code, l.quantity, l.unit_price, l.amount) for l in inv.lines] == [
        ("MLR-1014", D("500"), D("0.38"), D("190.00")), ("BOX-0806", D("300"), D("0.72"), D("216.00")),
        ("TIS-2030", D("1000"), D("0.06"), D("60.00")), ("TPE-0248", D("24"), D("6.50"), D("156.00")),
        ("LBL-0406", D("12"), D("9.75"), D("117.00"))]
    assert inv.lines[0].description == "Kraft mailer, 10 x 14 in" and inv.notes == []
    assert inv.lines[4].description == "Shipping labels, 4 x 6 in, roll of 250"


def test_northbeam_nb_24168_has_a_credit_line():
    inv = convert_sample("northbeam-nb-24168.pdf")
    assert (inv.status, inv.number, inv.invoice_date, inv.due_date) == (
        "read", "NB-24168", date(2026, 12, 15), date(2027, 1, 14))
    assert (inv.subtotal, inv.tax, inv.fees, inv.total) == (D("611.40"), D("40.51"), D("35.00"), D("686.91"))
    credit = inv.lines[-1]
    assert (credit.item_code, credit.description, credit.quantity, credit.unit_price, credit.amount) == (
        "CRD-0001", "Credit: crushed boxes on NB-24117", D("1"), D("-21.60"), D("-21.60"))
    assert len(inv.lines) == 4 and inv.notes == []


def test_harbor_pine_hp_88207_runs_onto_page_two():
    inv = convert_sample("harbor-pine-hp-88207.pdf")
    assert (inv.status, inv.supplier, inv.number, inv.invoice_date, inv.due_date, inv.currency) == (
        "read", "Harbor & Pine Freight", "HP-88207", date(2026, 12, 1), date(2026, 12, 15), "USD")
    assert [l.number for l in inv.lines] == list(range(1, 41))
    first, last = inv.lines[0], inv.lines[-1]
    assert (first.date, first.item_code, first.description, first.quantity, first.unit, first.amount) == (
        date(2026, 11, 2), "PU-1102-A", "Brooklyn, NY to Maspeth, NY", D("6.0"), "kg", D("19.10"))
    assert (last.date, last.item_code, last.description, last.quantity, last.unit, last.amount) == (
        date(2026, 11, 30), "PU-1130-B", "Brooklyn, NY to Kearny, NJ", D("19.5"), "kg", D("39.60"))
    assert (inv.subtotal, inv.tax, inv.fees, inv.total) == (D("1309.95"), D("0.00"), D("157.19"), D("1467.14"))
    assert inv.notes == []


def test_harbor_pine_hp_88241_flags_the_planted_mistake():
    inv = convert_sample("harbor-pine-hp-88241.pdf")
    assert (inv.status, len(inv.lines)) == ("check", 8)
    assert (inv.subtotal, inv.tax, inv.fees, inv.total) == (D("261.60"), D("0.00"), D("31.39"), D("302.99"))
    assert inv.notes == ["Lines, tax and fees come to $292.99; the invoice says $302.99."]


def test_vogel_re_2026_0412_reads_wrapped_descriptions():
    inv = convert_sample("vogel-re-2026-0412.pdf")
    assert (inv.status, inv.supplier, inv.number, inv.invoice_date, inv.due_date, inv.currency) == (
        "read", "Papeterie Vogel GmbH", "RE-2026-0412", date(2026, 12, 1), date(2026, 12, 31), "EUR")
    assert [(l.item_code, l.quantity, l.unit_price, l.amount) for l in inv.lines] == [
        ("4711-A5-DOT", D("120"), D("4.85"), D("582.00")), ("4711-A5-LIN", D("120"), D("4.85"), D("582.00")),
        ("5220-WK27", D("80"), D("3.40"), D("272.00")), ("6100-STK", D("200"), D("0.95"), D("190.00"))]
    assert inv.lines[0].description == "Notebook A5, dotted, 96 sheets, linen cover, colour: sage"
    assert inv.lines[2].description == (
        "Weekly planner insert 2027, A5, 6-ring punched, recycled paper with soft-touch tab dividers")
    assert (inv.subtotal, inv.tax, inv.fees, inv.total) == (D("1626.00"), D("0.00"), D("145.00"), D("1771.00"))
    assert inv.notes == []


def test_vogel_re_2026_0437():
    inv = convert_sample("vogel-re-2026-0437.pdf")
    assert (inv.status, inv.invoice_date, inv.due_date) == ("read", date(2026, 12, 15), date(2027, 1, 14))
    assert (inv.lines[3].quantity, inv.lines[3].amount) == (D("1200"), D("5520.00"))
    assert inv.lines[1].description == (
        "Daily planner insert 2027, A5, 6-ring punched, one page per day with hourly schedule and notes column")
    assert (inv.subtotal, inv.fees, inv.total) == (D("6952.00"), D("190.00"), D("7142.00"))


def test_a_known_supplier_without_readable_lines_is_flagged():
    inv = convert(FIXTURES / "northbeam-no-table.pdf")
    assert (inv.status, inv.number, inv.lines) == ("check", "NB-24190", [])
    assert inv.notes == ["Looks like a Northbeam Packaging Co. invoice, but its lines couldn't be read."]


def test_other_suppliers_are_not_a_known_layout():
    inv = convert(FIXTURES / "other-labelled.pdf")
    assert (inv.supplier, inv.lines) == (None, [])
    assert inv.status == "partly_read"


def test_a_known_layout_reads_a_lone_three_decimal_quantity_its_own_way():
    from app.invoices.layouts.table import product_line

    us = product_line(1, {"amount": "$5.50", "quantity": "1.375", "unit_price": "$4.00"}, ".")
    de = product_line(1, {"amount": "5,50 €", "quantity": "1.000", "unit_price": "0,0055 €"}, ",")
    assert (us.quantity, de.quantity) == (D("1.375"), D("1000"))


def test_a_known_layout_keeps_the_invoice_date_as_printed():
    assert convert_sample("northbeam-nb-24117.pdf").invoice_date_text == "December 1, 2026"
    assert convert_sample("vogel-re-2026-0412.pdf").invoice_date_text == "01.12.2026"
