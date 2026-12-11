"""Pick the rules for an invoice: a known supplier's layout, or nothing (until the label rules exist)."""

from ..check import check_invoice
from ..models import Invoice
from ..pdf_text import PdfText
from . import harbor_pine, northbeam, vogel

KNOWN_LAYOUTS = (northbeam, harbor_pine, vogel)


def read_invoice(pdf: PdfText, file: str) -> Invoice:
    for layout in KNOWN_LAYOUTS:
        if layout.matches(pdf):
            return check_invoice(layout.read(pdf, file))
    return Invoice(file=file, status="not_read", notes=["Couldn't find an invoice number, date or total."])
