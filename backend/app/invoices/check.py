"""The totals check: an invoice counts as read only when every number on it adds up."""

from decimal import ROUND_HALF_UP, Decimal

from .models import Invoice
from .numbers import SYMBOLS, format_money

CENT = Decimal("0.01")


def _plain(value: Decimal) -> str:
    return format(value.normalize(), "f")


def _price(value: Decimal, currency: str | None) -> str:
    """A unit price as printed: two decimals, or more when it has them ($0.375)."""
    exponent = value.as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        sign = "-" if value < 0 else ""
        symbol = SYMBOLS.get(currency or "", "")
        return f"{sign}{symbol}{abs(value):,}"
    return format_money(value, currency)


def check_invoice(invoice: Invoice) -> Invoice:
    """Set the status to "read" or "check", adding a note for each number that doesn't add up."""
    def money(value: Decimal) -> str:
        return format_money(value, invoice.currency)

    if not invoice.lines:
        invoice.notes.append(f"Looks like a {invoice.supplier} invoice, but its lines couldn't be read.")
        invoice.status = "check"
        return invoice

    # A known layout always prints these; one that can't be found means the page isn't what it seems.
    if invoice.number is None:
        invoice.notes.append("Couldn't find the invoice number.")
    # A date that's printed but can't be read already has its own note.
    if invoice.invoice_date is None and not (invoice.invoice_date_text or "").strip():
        invoice.notes.append("Couldn't find the invoice date.")
    if invoice.subtotal is None:
        invoice.notes.append("Couldn't find the subtotal.")

    for line in invoice.lines:
        if line.quantity is None or line.unit_price is None:
            continue
        product = (line.quantity * line.unit_price).quantize(CENT, rounding=ROUND_HALF_UP)
        if product != line.amount:
            invoice.notes.append(
                f"Line {line.number}: {_plain(line.quantity)} × {_price(line.unit_price, invoice.currency)} "
                f"is {money(product)}, not {money(line.amount)}."
            )

    lines_total = sum((line.amount for line in invoice.lines), Decimal("0"))
    if invoice.subtotal is not None and lines_total != invoice.subtotal:
        invoice.notes.append(
            f"The lines add up to {money(lines_total)}; the invoice's subtotal is {money(invoice.subtotal)}."
        )
    if invoice.total is None:
        invoice.notes.append("Couldn't find the invoice's total.")
    else:
        computed = lines_total + (invoice.tax or Decimal("0")) + (invoice.fees or Decimal("0"))
        if computed != invoice.total:
            invoice.notes.append(f"Lines, tax and fees come to {money(computed)}; the invoice says {money(invoice.total)}.")

    invoice.status = "check" if invoice.notes else "read"
    return invoice
