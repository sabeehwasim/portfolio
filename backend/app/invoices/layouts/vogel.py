"""Papeterie Vogel GmbH (Leipzig): notebooks and planner inserts, billed in euros with European formats."""

from ..models import Invoice
from ..pdf_text import PdfText
from .table import Column, Layout, layout_matches, product_line, read_layout

LAYOUT = Layout(
    name="Papeterie Vogel GmbH",
    currency="EUR",
    columns=(
        Column("position", "Pos."),
        Column("code", "Art.-Nr."),
        Column("description", "Description"),
        Column("quantity", "Qty", "right"),
        Column("unit_price", "Unit price", "right"),
        Column("amount", "Amount", "right"),
    ),
    header={"Invoice No.": "number", "Invoice date": "invoice_date", "Due date": "due_date"},
    totals={"Net amount": "subtotal", "VAT": "tax", "Shipping": "fees", "Total amount": "total"},
    stop=("Net amount",),
    decimal_mark=",",
)
NAME = LAYOUT.name


def matches(pdf: PdfText) -> bool:
    return layout_matches(LAYOUT, pdf)


def read(pdf: PdfText, file: str) -> Invoice:
    return read_layout(LAYOUT, pdf, file, product_line)
