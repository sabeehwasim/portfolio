from datetime import date
from decimal import Decimal as D

import pytest

from app.invoices.check import check_invoice
from app.invoices.models import Invoice, Line


def invoice(lines, subtotal, total, tax=None, fees=None):
    return Invoice(
        file="a.pdf", supplier="Northbeam Packaging Co.", currency="USD", number="NB-24117",
        invoice_date=date(2026, 12, 1), subtotal=subtotal, tax=tax, fees=fees, total=total, lines=lines,
    )


def test_a_consistent_invoice_is_read():
    checked = check_invoice(invoice([Line(1, "A", D("10.00"), quantity=D("2"), unit_price=D("5.00"))],
                                    D("10.00"), D("11.00"), tax=D("1.00")))
    assert (checked.status, checked.notes) == ("read", [])


def test_line_arithmetic_is_checked():
    lines = [Line(1, "A", D("10.00")), Line(2, "B", D("13.00"), quantity=D("3"), unit_price=D("4.00"))]
    checked = check_invoice(invoice(lines, D("23.00"), D("23.00")))
    assert checked.status == "check"
    assert checked.notes == ["Line 2: 3 × $4.00 is $12.00, not $13.00."]


def test_line_products_are_compared_in_cents():
    checked = check_invoice(invoice([Line(1, "A", D("1.01"), quantity=D("3"), unit_price=D("0.335"))],
                                    D("1.01"), D("1.01")))
    assert (checked.status, checked.notes) == ("read", [])


def test_subtotal_is_checked():
    checked = check_invoice(invoice([Line(1, "A", D("10.00"))], D("11.00"), D("10.00")))
    assert checked.status == "check"
    assert checked.notes == ["The lines add up to $10.00; the invoice's subtotal is $11.00."]


def test_total_is_checked():
    checked = check_invoice(invoice([Line(1, "A", D("261.60"))], D("261.60"), D("302.99"), fees=D("31.39")))
    assert checked.status == "check"
    assert checked.notes == ["Lines, tax and fees come to $292.99; the invoice says $302.99."]


def test_missing_total_is_flagged():
    checked = check_invoice(invoice([Line(1, "A", D("10.00"))], D("10.00"), None))
    assert (checked.status, checked.notes) == ("check", ["Couldn't find the invoice's total."])


def test_no_lines_is_flagged():
    checked = check_invoice(invoice([], None, D("10.00")))
    assert checked.status == "check"
    assert checked.notes == ["Looks like a Northbeam Packaging Co. invoice, but its lines couldn't be read."]


def test_missing_tax_and_fees_count_as_zero():
    checked = check_invoice(invoice([Line(1, "A", D("10.00"))], D("10.00"), D("10.00")))
    assert (checked.status, checked.notes) == ("read", [])


def test_notes_already_made_while_reading_still_flag_the_invoice():
    unread = invoice([Line(1, "A", D("10.00"))], D("10.00"), D("10.00"))
    unread.notes.append("The date “31/31/2026” couldn't be read.")
    assert check_invoice(unread).status == "check"


@pytest.mark.parametrize("missing, note", [
    ("number", "Couldn't find the invoice number."),
    ("invoice_date", "Couldn't find the invoice date."),
    ("subtotal", "Couldn't find the subtotal."),
])
def test_a_known_invoice_missing_its_number_date_or_subtotal_is_checked(missing, note):
    incomplete = invoice([Line(1, "A", D("10.00"))], D("10.00"), D("10.00"))
    setattr(incomplete, missing, None)
    checked = check_invoice(incomplete)
    assert (checked.status, checked.notes) == ("check", [note])


def test_an_unreadable_date_is_not_also_called_missing():
    unreadable = invoice([Line(1, "A", D("10.00"))], D("10.00"), D("10.00"))
    unreadable.invoice_date, unreadable.invoice_date_text = None, "31/31/2026"
    unreadable.notes.append("The date “31/31/2026” couldn't be read.")
    assert check_invoice(unreadable).notes == ["The date “31/31/2026” couldn't be read."]


def test_an_unreadable_due_date_does_not_hide_a_missing_invoice_date():
    undated = invoice([Line(1, "A", D("10.00"))], D("10.00"), D("10.00"))
    undated.invoice_date, undated.invoice_date_text = None, None
    undated.notes.append("The date “31/31/2026” couldn't be read.")  # the due date's note
    assert check_invoice(undated).notes == ["The date “31/31/2026” couldn't be read.", "Couldn't find the invoice date."]
