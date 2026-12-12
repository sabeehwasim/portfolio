"""Option B: any other supplier's invoice still gives up its number, date and total, found by their labels."""

import re
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from ..models import Invoice
from ..numbers import ambiguous_slashed, currency_of, decimal_mark_of, parse_date, parse_number, short_date
from ..pdf_text import PdfText, normalise_text

LINES_NOTE = "Reading the lines needs rules for this supplier's layout."
NOTHING_FOUND = "Couldn't find an invoice number, date or total."

_NUMBER = re.compile(
    r"\binvoice\s*(?:no\b\.?|number\b|num\b\.?|#)\s*:?\s*(?P<value>[A-Za-z0-9][A-Za-z0-9\-/.]*)", re.IGNORECASE
)

# Highest priority first. A plain "Date" isn't a due, order, delivery or other date, and a plain "Total" isn't a
# subtotal, a line total, a tax or net total, a total paid or a total of something other than money.
_DATE_LABELS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\binvoice date\b", r"\bdate of issue\b", r"\bissue date\b",
        r"(?<!due )(?<!order )(?<!delivery )(?<!ship )(?<!shipping )(?<!dispatch )(?<!despatch )(?<!payment )"
        r"(?<!supply )(?<!service )(?<!start )(?<!end )\bdate\b"
        r"(?! of (?:order|delivery|dispatch|despatch|shipment|supply|payment|service)\b)",
    )
]
_TOTAL_LABELS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\btotal due\b", r"\bamount due\b", r"\bbalance due\b", r"\bgrand total\b", r"\binvoice total\b",
        r"(?<!sub )(?<!sub-)(?<!line )(?<!tax )(?<!vat )(?<!gst )(?<!net )\btotal\b"
        r"(?! ?(?:tax|vat|gst|excl|net\b|paid|weight|hours?\b|hrs\b|qty|quantity|items?\b|units?\b|pages?\b"
        r"|discounts?\b|savings?\b|before))",
    )
]
# A line of column headings: a "Total" there heads the lines' column, so a figure below it is a line's, not the
# invoice's.
_COLUMN_HEADINGS = re.compile(
    r"\b(?:qty|quantity|price|rate|units?|description|items?|hours|hrs)\b", re.IGNORECASE
)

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
# A sign may come before the currency mark (`-$21.60`, `($21.60)`). A mark after a number is only its own when no
# other number follows straight on: in `12/01/2026 $55.00` the `$` belongs to 55.00, not to 2026.
_AMOUNT = re.compile(
    rf"(?P<sign>[(\-−](?={_MARK}))?(?P<pre>{_MARK})? ?(?P<num>{_NUMBER_TEXT})(?!\d)"
    rf"(?: ?(?P<post>{_MARK})(?! ?[\d(\-−]))?",
    re.IGNORECASE,
)
_TWO_DECIMALS = re.compile(r"[.,]\d{2}\)?$")
_NUMERIC_DATE = re.compile(r"\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./]\d{1,2}[./]\d{2,4}")
_ASIDE = re.compile(r"\(([^()]*)\)")
_CODE = re.compile(r"\b(?:USD|EUR|GBP)\b", re.IGNORECASE)
_WORD = re.compile(r"[A-Za-z]{2,}")


@dataclass
class HeadlineFields:
    number: str | None
    invoice_date: date | None
    total: Decimal | None
    currency: str | None
    unreadable_date: str | None
    date_text: str | None = None


@dataclass
class _Amount:
    value: Decimal
    currency: str | None
    start: int
    end: int


def _has_words(text: str) -> bool:
    return _WORD.search(_CODE.sub("", text)) is not None


def _prepared(text: str) -> str:
    """Asides and dates blanked out: `(includes $80.00 tax)` and `31.12.2026` aren't amounts. `($21.60)` and `(USD)`
    stay."""
    text = _ASIDE.sub(lambda aside: " " if _has_words(aside[1]) else aside[0], text)
    return _DATE_TOKEN.sub(lambda token: " " if _NUMERIC_DATE.fullmatch(token[0]) or parse_date(token[0]) else token[0],
                           text)


def _amounts(text: str, decimal_mark: str | None = None) -> list[_Amount]:
    """Amounts in the text: numbers with a currency beside them or exactly two decimals, so counts don't count."""
    found = []
    for match in _AMOUNT.finditer(text):
        marked = match["pre"] or match["post"]
        if not marked and not _TWO_DECIMALS.search(match["num"]):
            continue
        value = parse_number((match["sign"] or "") + match["num"], decimal_mark)
        if value is not None:
            currency = currency_of(marked) if marked else currency_of(text)
            found.append(_Amount(value, currency, match.start(), match.end()))
    return found


def _first_run(text: str, decimal_mark: str | None = None) -> list[_Amount]:
    """The figures right after a label, up to the next word: `Total due $55.00 Paid $0.00` stops at "Paid", while a
    totals row such as `Total 4 65.00 260.00` keeps all of its figures."""
    run: list[_Amount] = []
    for amount in _amounts(text, decimal_mark):
        if run and _has_words(text[run[-1].end:amount.start]):
            break
        run.append(amount)
    return run


def _number(lines: list[str]) -> str | None:
    for line in lines:
        for match in _NUMBER.finditer(line):
            value = match["value"].rstrip(".-/")
            if any(ch.isdigit() for ch in value):
                return value
    return None


def _date(lines: list[str]) -> tuple[date | None, str | None, str | None]:
    """The invoice date, the text of one that's labelled but can't be read, and the date's text either way."""
    for label in _DATE_LABELS:
        for index, line in enumerate(lines):
            for match in label.finditer(line):
                rest = line[match.end():].strip(" :")
                token = _DATE_TOKEN.search(rest)
                if token is None and not any(ch.isdigit() for ch in rest) and index + 1 < len(lines):
                    token = _DATE_TOKEN.match(lines[index + 1])
                if token is not None:
                    parsed = parse_date(token[0])
                    return (parsed, None, token[0]) if parsed else (None, token[0], token[0])
                if any(ch.isdigit() for ch in rest):
                    return None, rest, rest
    return None, None, None


def _total(lines: list[str], decimal_mark: str | None = None) -> tuple[Decimal | None, str | None]:
    """The highest-priority labelled total; among equal labels, the last one printed.

    A label with no figure after it takes the line below when that line has exactly one figure, and never when the
    label heads a column of the lines table. Several figures below can't be told apart without their positions, so
    they give no total rather than a guess.
    """
    for label in _TOTAL_LABELS:
        chosen: _Amount | None = None
        for index, line in enumerate(lines):
            for match in label.finditer(line):
                after = _first_run(_prepared(line[match.end():]), decimal_mark)
                if after:
                    chosen = after[-1]
                elif index + 1 < len(lines) and not _COLUMN_HEADINGS.search(line):
                    below = _amounts(_prepared(lines[index + 1]), decimal_mark)
                    if len(below) == 1:
                        chosen = below[0]
        if chosen is not None:
            return chosen.value, chosen.currency
    return None, None


def headline_fields(lines: list[str]) -> HeadlineFields:
    clean = [normalise_text(line) for line in lines]
    invoice_date, unreadable, date_text = _date(clean)
    total, currency = _total(clean, decimal_mark_of(clean))
    return HeadlineFields(_number(clean), invoice_date, total, currency, unreadable, date_text)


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
    # Slashed dates are read month first (spec §5). Beside dollars that's the usual order; anywhere else, say so.
    other = ambiguous_slashed(fields.date_text) if fields.invoice_date and fields.date_text else None
    if other and fields.currency != "USD":
        invoice.notes.append(
            f"The date “{fields.date_text}” was read month first, as {short_date(fields.invoice_date)}; "
            f"it could also be {short_date(other)}."
        )
    return invoice
