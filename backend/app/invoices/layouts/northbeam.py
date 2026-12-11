"""Northbeam Packaging Co. (Newark, NJ): mailers, boxes, tissue and tape, billed in US dollars."""

from ..models import Invoice
from ..pdf_text import PdfText
from .table import Column, Layout, layout_matches, product_line, read_layout

LAYOUT = Layout(
    name="Northbeam Packaging Co.",
    currency="USD",
    columns=(
        Column("code", "Item #"),
        Column("description", "Description"),
        Column("quantity", "Qty", "right"),
        Column("unit_price", "Unit price", "right"),
        Column("amount", "Amount", "right"),
    ),
    header={"Invoice #": "number", "Invoice date": "invoice_date", "Due date": "due_date"},
    totals={"Subtotal": "subtotal", "Sales tax": "tax", "Shipping": "fees", "Total due": "total"},
    stop=("Subtotal",),
)
NAME = LAYOUT.name


def matches(pdf: PdfText) -> bool:
    return layout_matches(LAYOUT, pdf)


def read(pdf: PdfText, file: str) -> Invoice:
    return read_layout(LAYOUT, pdf, file, product_line)
