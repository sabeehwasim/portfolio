"""Harbor & Pine Freight (Brooklyn, NY): one row per pick-up, with a fuel surcharge and no sales tax."""

from decimal import Decimal

from ..models import Invoice, Line
from ..numbers import parse_date, parse_number
from ..pdf_text import PdfText
from .table import Column, Layout, layout_matches, read_layout

LAYOUT = Layout(
    name="Harbor & Pine Freight",
    currency="USD",
    columns=(
        Column("date", "Date"),
        Column("code", "Reference"),
        Column("route", "Route"),
        Column("weight", "Weight (kg)", "right"),
        Column("amount", "Charge", "right"),
    ),
    header={"Invoice No.": "number", "Date": "invoice_date", "Payment due": "due_date"},
    totals={"Subtotal": "subtotal", "Fuel surcharge": "fees", "Total": "total"},
    stop=("Subtotal",),
    default_tax=Decimal("0.00"),
)
NAME = LAYOUT.name


def _shipment(number: int, cells: dict[str, str], decimal_mark: str = ".") -> Line | None:
    amount = parse_number(cells.get("amount", ""), decimal_mark)
    if amount is None:
        return None
    return Line(
        number=number,
        description=cells.get("route", ""),
        amount=amount,
        item_code=cells.get("code") or None,
        quantity=parse_number(cells.get("weight", ""), decimal_mark),
        unit="kg",
        date=parse_date(cells.get("date", "")),
    )


def matches(pdf: PdfText) -> bool:
    return layout_matches(LAYOUT, pdf)


def read(pdf: PdfText, file: str) -> Invoice:
    return read_layout(LAYOUT, pdf, file, _shipment)
