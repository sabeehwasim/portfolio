"""One formatted Excel workbook per batch: the invoices, their line items, and live totals per currency."""

from datetime import date
from decimal import Decimal
from io import BytesIO
from typing import Any

import xlsxwriter
from xlsxwriter.format import Format
from xlsxwriter.worksheet import Worksheet

from .models import STATUS_WORDS, Invoice

MONEY = "#,##0.00"
UNIT_PRICE = "#,##0.00##"
DATE = "d mmm yyyy"
WHOLE = "#,##0"
DECIMAL = "#,##0.0##"
FILLS = {"check": "#FFF4D6", "not_read": "#F2F4F7"}
MAX_WIDTH = 60
TABLE_STYLE = "Table Style Light 9"

INVOICE_HEADERS = ["File", "Supplier", "Invoice no.", "Invoice date", "Due date", "Currency", "Subtotal", "Tax",
                   "Fees", "Total", "Lines", "Status", "Notes"]
LINE_HEADERS = ["Supplier", "Invoice no.", "Invoice date", "Line", "Date", "Item code", "Description", "Quantity",
                "Unit", "Unit price", "Amount", "Currency"]
TOTAL_HEADERS = ["Currency", "Invoices", "Total"]


class _Sheet:
    """Writes cells with cached formats and remembers each column's widest value."""

    def __init__(self, book: xlsxwriter.Workbook, sheet: Worksheet, headers: list[str], wrap: set[int]):
        self.book, self.sheet, self.wrap = book, sheet, wrap
        self.widths = [len(header) for header in headers]
        self._formats: dict[tuple[str | None, str | None, bool], Format] = {}

    def format(self, number: str | None, fill: str | None, wrap: bool) -> Format:
        key = (number, fill, wrap)
        if key not in self._formats:
            props: dict[str, Any] = {"valign": "top"}
            if number:
                props["num_format"] = number
            if fill:
                props.update(bg_color=fill, pattern=1)
            if wrap:
                props["text_wrap"] = True
            self._formats[key] = self.book.add_format(props)
        return self._formats[key]

    def put(self, row: int, col: int, value: object, number: str | None = None, fill: str | None = None) -> None:
        """Write one cell. Text from a PDF is always written as text, never as a formula."""
        fmt = self.format(number, fill, col in self.wrap)
        if value is None:
            self.sheet.write_blank(row, col, None, fmt)
            return
        if isinstance(value, date):
            self.sheet.write_datetime(row, col, value, fmt)
            shown = 11
        elif isinstance(value, (Decimal, int)):
            self.sheet.write_number(row, col, float(value) if isinstance(value, Decimal) else value, fmt)
            shown = len(f"{value:,.2f}")
        else:
            text = str(value)
            self.sheet.write_string(row, col, text, fmt)
            shown = len(text)
        self.widths[col] = max(self.widths[col], shown)

    def finish(self, name: str, headers: list[str], rows: int) -> None:
        if rows == 0:  # a table needs a data row: leave one empty
            for col in range(len(headers)):
                self.put(1, col, None)
            rows = 1
        self.sheet.add_table(0, 0, rows, len(headers) - 1, {
            "name": name, "style": TABLE_STYLE, "columns": [{"header": header} for header in headers],
        })
        self.sheet.freeze_panes(1, 0)
        for col, width in enumerate(self.widths):
            self.sheet.set_column(col, col, min(width + 3, MAX_WIDTH))


def _quantity_format(value: Decimal | None) -> str:
    """Whole quantities without a decimal point; others with the decimals they were printed with (6.0 kg)."""
    if value is None:
        return WHOLE
    exponent = value.as_tuple().exponent
    return DECIMAL if isinstance(exponent, int) and exponent < 0 else WHOLE


def build_workbook(invoices: list[Invoice], *, today: date) -> tuple[str, bytes]:
    """The batch as `dotwell-invoices-YYYY-MM-DD.xlsx`, built in memory."""
    buffer = BytesIO()
    book = xlsxwriter.Workbook(buffer, {"in_memory": True})
    book.set_properties({"title": "Dotwell invoices"})

    invoice_sheet = _Sheet(book, book.add_worksheet("Invoices"), INVOICE_HEADERS, wrap={12})
    for row, invoice in enumerate(invoices, start=1):
        fill = FILLS.get(invoice.status)
        values = [
            (invoice.file, None), (invoice.supplier, None), (invoice.number, None),
            (invoice.invoice_date, DATE), (invoice.due_date, DATE), (invoice.currency, None),
            (invoice.subtotal, MONEY), (invoice.tax, MONEY), (invoice.fees, MONEY), (invoice.total, MONEY),
            (len(invoice.lines) or None, WHOLE), (STATUS_WORDS[invoice.status], None),
            (" ".join(invoice.notes) or None, None),
        ]
        for col, (value, number) in enumerate(values):
            invoice_sheet.put(row, col, value, number, fill)
    invoice_sheet.finish("Invoices", INVOICE_HEADERS, len(invoices))

    line_sheet = _Sheet(book, book.add_worksheet("Line items"), LINE_HEADERS, wrap={6})
    row = 0
    for invoice in invoices:
        if invoice.status not in ("read", "check"):
            continue
        for line in invoice.lines:
            row += 1
            values = [
                (invoice.supplier, None), (invoice.number, None), (invoice.invoice_date, DATE),
                (line.number, WHOLE), (line.date, DATE), (line.item_code, None), (line.description, None),
                (line.quantity, _quantity_format(line.quantity)), (line.unit, None),
                (line.unit_price, UNIT_PRICE), (line.amount, MONEY), (invoice.currency, None),
            ]
            for col, (value, number) in enumerate(values):
                line_sheet.put(row, col, value, number)
    line_sheet.finish("LineItems", LINE_HEADERS, row)

    totals_sheet = _Sheet(book, book.add_worksheet("Totals"), TOTAL_HEADERS, wrap=set())
    last = len(invoices) + 1
    currencies = sorted({invoice.currency for invoice in invoices if invoice.currency})
    for row, code in enumerate(currencies, start=1):
        count = sum(1 for invoice in invoices if invoice.currency == code)
        total = sum((i.total for i in invoices if i.currency == code and i.total is not None), Decimal("0"))
        totals_sheet.put(row, 0, code)
        totals_sheet.sheet.write_formula(
            row, 1, f"=COUNTIFS(Invoices!$F$2:$F${last},A{row + 1})", totals_sheet.format(WHOLE, None, False), count)
        totals_sheet.sheet.write_formula(
            row, 2, f"=SUMIFS(Invoices!$J$2:$J${last},Invoices!$F$2:$F${last},A{row + 1})",
            totals_sheet.format(MONEY, None, False), float(total))
        totals_sheet.widths[2] = max(totals_sheet.widths[2], len(f"{total:,.2f}"))
    totals_sheet.finish("Totals", TOTAL_HEADERS, len(currencies))

    book.close()
    return f"dotwell-invoices-{today.isoformat()}.xlsx", buffer.getvalue()
