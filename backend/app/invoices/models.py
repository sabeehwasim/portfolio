"""What a converted invoice looks like, whichever way it was read."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Literal

Status = Literal["read", "check", "partly_read", "not_read"]

STATUS_WORDS: dict[str, str] = {
    "read": "Read",
    "check": "Check",
    "partly_read": "Partly read",
    "not_read": "Not read",
}


@dataclass
class Line:
    number: int
    description: str
    amount: Decimal
    item_code: str | None = None
    quantity: Decimal | None = None
    unit: str | None = None
    unit_price: Decimal | None = None
    date: date | None = None


@dataclass
class Invoice:
    file: str
    status: Status = "not_read"
    supplier: str | None = None
    number: str | None = None
    invoice_date: date | None = None
    # The invoice date as printed, so the check can tell a date that's missing from one that couldn't be read.
    invoice_date_text: str | None = None
    due_date: date | None = None
    currency: str | None = None
    subtotal: Decimal | None = None
    tax: Decimal | None = None
    fees: Decimal | None = None
    total: Decimal | None = None
    lines: list[Line] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
