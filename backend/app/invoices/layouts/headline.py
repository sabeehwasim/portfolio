"""Option B: any other supplier's invoice still gives up its number, date and total, found by their labels."""

import re
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from ..models import Invoice
from ..numbers import currency_of, parse_date, parse_number
from ..pdf_text import PdfText, normalise_text

LINES_NOTE = "Reading the lines needs rules for this supplier's layout."
NOTHING_FOUND = "Couldn't find an invoice number, date or total."

_NUMBER = re.compile(
    r"\binvoice\s*(?:no\b\.?|number\b|num\b\.?|#)\s*:?\s*(?P<value>[A-Za-z0-9][A-Za-z0-9\-/.]*)", re.IGNORECASE
)

# Highest priority first. A plain "Date" isn't a due date, and a plain "Total" isn't a subtotal, a line total
# or a tax total.
_DATE_LABELS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (r"\binvoice date\b", r"\bdate of issue\b", r"\bissue date\b", r"(?<!due )\bdate\b")
]
_TOTAL_LABELS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\btotal due\b", r"\bamount due\b", r"\bbalance due\b", r"\bgrand total\b", r"\binvoice total\b",
        r"(?<!sub )(?<!line )\btotal\b(?! ?(?:tax|vat|excl))",
    )
]

_DATE_TOKEN = re.compile(
    r"\d{4}-\d{1,2}-\d{1,2}"
    r"|\d{1,2}[./]\d{1,2}[./]\d{2,4}"
    r"|\d{1,2} [A-Za-z]{3,9}\.? \d{4}"
    r"|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}"
)

_MARK = r"(?:[$€£]|\b(?:USD|EUR|GBP)\b)"
# A space before a 3-digit group still joins the number: pdfplumber splits words at no-break spaces.
_NUMBER_TEXT = (
    r"[(\-−]?"
    r"(?:\d{1,3}(?:(?:,\d{3})+|(?:\.\d{3})+|(?: \d{3})+)(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)"
    r"\)?"
)
_AMOUNT = re.compile(rf"(?P<pre>{_MARK})? ?(?P<num>{_NUMBER_TEXT})(?!\d) ?(?P<post>{_MARK})?", re.IGNORECASE)
_TWO_DECIMALS = re.compile(r"[.,]\d{2}\)?$")


@dataclass
class HeadlineFields:
    number: str | None
    invoice_date: date | None
    total: Decimal | None
    currency: str | None
    unreadable_date: str | None


def _amounts(text: str) -> list[tuple[Decimal, str | None]]:
    """Amounts in the text: numbers with a currency beside them or exactly two decimals, so counts don't count."""
    found = []
    for match in _AMOUNT.finditer(text):
        marked = match["pre"] or match["post"]
        if not marked and not _TWO_DECIMALS.search(match["num"]):
            continue
        value = parse_number(match["num"])
        if value is not None:
            found.append((value, currency_of(marked) if marked else currency_of(text)))
    return found


def _number(lines: list[str]) -> str | None:
    for line in lines:
        for match in _NUMBER.finditer(line):
            value = match["value"].rstrip(".-/")
            if any(ch.isdigit() for ch in value):
                return value
    return None


def _date(lines: list[str]) -> tuple[date | None, str | None]:
    """The invoice date, or the text of one that's labelled but can't be read."""
    for label in _DATE_LABELS:
        for index, line in enumerate(lines):
            for match in label.finditer(line):
                rest = line[match.end():].strip(" :")
                token = _DATE_TOKEN.search(rest)
                if token is None and not any(ch.isdigit() for ch in rest) and index + 1 < len(lines):
                    token = _DATE_TOKEN.match(lines[index + 1])
                if token is not None:
                    parsed = parse_date(token[0])
                    return (parsed, None) if parsed else (None, token[0])
                if any(ch.isdigit() for ch in rest):
                    return None, rest
    return None, None


def _total(lines: list[str]) -> tuple[Decimal | None, str | None]:
    """The highest-priority labelled total; among equal labels, the last one printed."""
    for label in _TOTAL_LABELS:
        chosen: tuple[Decimal, str | None] | None = None
        for index, line in enumerate(lines):
            for match in label.finditer(line):
                after = _amounts(line[match.end():])
                if after:
                    chosen = after[-1]
                elif index + 1 < len(lines) and (below := _amounts(lines[index + 1])):
                    chosen = below[0]
        if chosen is not None:
            return chosen
    return None, None


def headline_fields(lines: list[str]) -> HeadlineFields:
    clean = [normalise_text(line) for line in lines]
    invoice_date, unreadable = _date(clean)
    total, currency = _total(clean)
    return HeadlineFields(_number(clean), invoice_date, total, currency, unreadable)


def _joined(names: list[str], word: str) -> str:
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} {word} {names[-1]}"


def read(pdf: PdfText, file: str) -> Invoice:
    """Partly read: the number, date and total from the first two pages, with notes naming what's missing."""
    lines = [line.text for page in pdf.pages[:2] for line in page.lines]
    fields = headline_fields(lines)
    invoice = Invoice(
        file=file, number=fields.number, invoice_date=fields.invoice_date, total=fields.total,
        currency=fields.currency,
    )
    present = {"invoice number": fields.number is not None, "date": fields.invoice_date is not None,
               "total": fields.total is not None}
    found = [name for name, here in present.items() if here]
    missing = [name for name, here in present.items() if not here and not (name == "date" and fields.unreadable_date)]
    if not found:
        invoice.status = "not_read"
        invoice.notes.append(NOTHING_FOUND)
    else:
        invoice.status = "partly_read"
        note = f"Read the {_joined(found, 'and')}."
        if missing:
            note += f" Couldn't find the {_joined(missing, 'or')}."
        invoice.notes.append(f"{note} {LINES_NOTE}")
    if fields.unreadable_date:
        invoice.notes.append(f"The date “{fields.unreadable_date}” couldn't be read.")
    return invoice
