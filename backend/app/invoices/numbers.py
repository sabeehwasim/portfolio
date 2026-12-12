"""Money, dates and currencies as invoices print them, US and European."""

import re
import unicodedata
from collections import Counter
from collections.abc import Iterable
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

_CURRENCY_MARKS = re.compile(r"[$€£]|\b(?:USD|EUR|GBP)\b", re.IGNORECASE)
_SPACES = re.compile(r"\s+")
_DIGITS = re.compile(r"\d[\d.,]*")

SYMBOLS = {"USD": "$", "EUR": "€", "GBP": "£"}
# No invoice amount runs to a quadrillion; a longer run of digits is something else, and a spreadsheet can't hold it.
MAX_WHOLE_DIGITS = 15
_CODE_OF_MARK = {"$": "USD", "€": "EUR", "£": "GBP", "USD": "USD", "EUR": "EUR", "GBP": "GBP"}

_MONTHS = {
    name: number
    for number, names in enumerate(
        [
            ("jan", "january"), ("feb", "february"), ("mar", "march"), ("apr", "april"),
            ("may",), ("jun", "june"), ("jul", "july"), ("aug", "august"),
            ("sep", "sept", "september"), ("oct", "october"), ("nov", "november"), ("dec", "december"),
        ],
        start=1,
    )
    for name in names
}
_ISO = re.compile(r"(\d{4})-(\d{1,2})-(\d{1,2})")
_DAY_MONTH_YEAR = re.compile(r"(\d{1,2}) ([A-Za-z]+)\.? (\d{4})")
_MONTH_DAY_YEAR = re.compile(r"([A-Za-z]+)\.? (\d{1,2}),? (\d{4})")
_DOTTED = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4})")
_SLASHED = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{4})")
# A figure with exactly two decimals after its last mark, standing alone: that mark is how the document writes
# decimals. Thousands before it may be grouped with the other mark, or not grouped at all (1234.50). A figure inside a
# date or a longer number, followed by a mark (the short date 03.04.) or naming a time of day (10.30 Uhr, 9.45 am)
# isn't an amount, so it doesn't count.
_DECIMAL_EVIDENCE = re.compile(
    r"(?<![\d.,])(?:\d{1,3}(?:[.,]\d{3})+|\d+)([.,])\d{2}(?![\d.,])(?!\s?(?:Uhr|h|am|pm|a\.m\.|p\.m\.)(?!\w))",
    re.IGNORECASE,
)
_SHORT_MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def _clean(text: str) -> str:
    return _SPACES.sub(" ", unicodedata.normalize("NFKC", text)).strip()


def _grouped(groups: list[str]) -> bool:
    return all(len(group) == 3 for group in groups[1:]) and all(groups)


def parse_number(text: str, decimal_mark: str | None = None) -> Decimal | None:
    """Read an amount or quantity such as `$1,234.56`, `1.234,56 €` or `(21.60)`.

    A lone mark before exactly three digits (`1.375`, `1,375`) groups thousands, unless `decimal_mark` says the
    document writes its decimals with that mark."""
    value = _CURRENCY_MARKS.sub("", _clean(text)).replace(" ", "")
    negative = False
    if value.startswith("(") and value.endswith(")"):
        negative, value = True, value[1:-1]
    if value[:1] in ("-", "−"):
        negative, value = True, value[1:]
    if not _DIGITS.fullmatch(value):
        return None

    dots, commas = value.count("."), value.count(",")
    if dots and commas:
        decimal_mark = "." if value.rfind(".") > value.rfind(",") else ","
        group_mark = "," if decimal_mark == "." else "."
        if value.count(decimal_mark) != 1:
            return None
        whole, fraction = value.split(decimal_mark)
        if not fraction or not _grouped(whole.split(group_mark)):
            return None
        digits = whole.replace(group_mark, "") + "." + fraction
    elif dots or commas:
        mark = "." if dots else ","
        parts = value.split(mark)
        if len(parts) > 2:
            if not _grouped(parts):
                return None
            digits = "".join(parts)
        else:
            whole, tail = parts
            if not whole or not tail:
                return None
            if len(tail) == 3 and 1 <= len(whole) <= 3 and whole != "0" and mark != decimal_mark:
                digits = whole + tail
            else:
                digits = whole + "." + tail
    else:
        digits = value
    if len(digits.split(".")[0].lstrip("0")) > MAX_WHOLE_DIGITS:
        return None
    number = Decimal(digits)
    return -number if negative else number


def _valid(year: int, month: int, day: int) -> date | None:
    try:
        return date(year, month, day)
    except ValueError:
        return None


def parse_date(text: str) -> date | None:
    """Read a date such as `2026-12-01`, `1 Dec 2026`, `December 1, 2026`, `01.12.2026` or `12/01/2026`."""
    value = _clean(text)
    if match := _ISO.fullmatch(value):
        return _valid(int(match[1]), int(match[2]), int(match[3]))
    if match := _DAY_MONTH_YEAR.fullmatch(value):
        month = _MONTHS.get(match[2].lower())
        return _valid(int(match[3]), month, int(match[1])) if month else None
    if match := _MONTH_DAY_YEAR.fullmatch(value):
        month = _MONTHS.get(match[1].lower())
        return _valid(int(match[3]), month, int(match[2])) if month else None
    if match := _DOTTED.fullmatch(value):
        return _valid(int(match[3]), int(match[2]), int(match[1]))
    if match := _SLASHED.fullmatch(value):
        first, second = int(match[1]), int(match[2])
        if first > 12:
            return _valid(int(match[3]), second, first)
        return _valid(int(match[3]), first, second)
    return None


def decimal_mark_of(texts: Iterable[str]) -> str | None:
    """The decimal mark most of a document's two-decimal figures use: `.` for `1,234.50`, `,` for `1.234,50`. None
    when none say, or they split evenly."""
    votes = Counter(match[1] for text in texts for match in _DECIMAL_EVIDENCE.finditer(_clean(text)))
    if votes["."] == votes[","]:
        return None
    return "." if votes["."] > votes[","] else ","


def ambiguous_slashed(text: str) -> date | None:
    """The day-first reading of a slashed date that reads either way round (`03/04/2026`), or None when there's only
    one reading."""
    match = _SLASHED.fullmatch(_clean(text))
    if not match:
        return None
    first, second = int(match[1]), int(match[2])
    if first > 12 or second > 12 or first == second:
        return None
    return _valid(int(match[3]), second, first)


def short_date(value: date) -> str:
    """`4 Mar 2026`, as the converter shows dates."""
    return f"{value.day} {_SHORT_MONTHS[value.month - 1]} {value.year}"


def currency_of(text: str) -> str | None:
    """The currency a symbol or code in the text names, if any."""
    match = _CURRENCY_MARKS.search(unicodedata.normalize("NFKC", text))
    return _CODE_OF_MARK[match[0].upper()] if match else None


def format_money(value: Decimal, currency: str | None) -> str:
    """`$1,184.20`, `-$21.60`, `€7,142.00`; an unknown code goes after the number."""
    amount = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    sign = "-" if amount < 0 else ""
    number = f"{abs(amount):,.2f}"
    if currency is None:
        return f"{sign}{number}"
    symbol = SYMBOLS.get(currency)
    if symbol:
        return f"{sign}{symbol}{number}"
    return f"{sign}{number} {currency}"


def read_date_field(text: str | None, notes: list[str]) -> date | None:
    """Parse a labelled date; a date that's printed but can't be read gets a note quoting it."""
    if text is None or not text.strip():
        return None
    parsed = parse_date(text)
    if parsed is None:
        notes.append(f"The date “{_clean(text)}” couldn't be read.")
    return parsed
