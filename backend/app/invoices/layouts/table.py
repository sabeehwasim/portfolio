"""Reading a known supplier's invoice from word positions: labelled fields, the line table and the totals."""

import re
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from ..models import Invoice, Line
from ..numbers import parse_number, read_date_field
from ..pdf_text import PageText, PdfText, TextLine

PAGE_FOOTER = re.compile(r"^Page \d+ of \d+$")
# A line with words only in one of these columns continues the row above it (a wrapped description).
TEXT_COLUMNS = ("description", "route")


@dataclass(frozen=True)
class Column:
    key: str
    label: str
    align: Literal["left", "right"] = "left"


@dataclass
class TableRow:
    cells: dict[str, str]
    page: int


@dataclass(frozen=True)
class Layout:
    """One supplier's invoice design: its name, the table's columns and the labels it prints."""

    name: str
    currency: str
    columns: tuple[Column, ...]
    header: dict[str, str]
    totals: dict[str, str]
    stop: tuple[str, ...]
    default_tax: Decimal | None = None
    # How the layout writes decimals, which settles a lone `1.375`: "." for the US suppliers, "," for German ones.
    decimal_mark: str = "."

    @property
    def labels(self) -> list[str]:
        return [column.label for column in self.columns]


def _label_spans(line: TextLine, labels: list[str]) -> list[tuple[float, float]] | None:
    """Where each label sits, when the line holds all of them in order as consecutive words."""
    label_words = [label.split(" ") for label in labels]
    wanted = [word for words in label_words for word in words]
    texts = [word.text for word in line.words]
    for start in range(len(texts) - len(wanted) + 1):
        if texts[start:start + len(wanted)] == wanted:
            spans, index = [], start
            for words in label_words:
                spans.append((line.words[index].x0, line.words[index + len(words) - 1].x1))
                index += len(words)
            return spans
    return None


def _header_index(page: PageText, labels: list[str]) -> int | None:
    return next((i for i, line in enumerate(page.lines) if _label_spans(line, labels) is not None), None)


def find_header(page: PageText, labels: list[str]) -> TextLine | None:
    index = _header_index(page, labels)
    return None if index is None else page.lines[index]


def _starts_with(line: TextLine, labels: Iterable[str]) -> bool:
    return any(line.text == label or line.text.startswith(label + " ") for label in labels)


def _edges(columns: tuple[Column, ...], spans: list[tuple[float, float]], lines: list[TextLine]) -> list[float]:
    """The x position between each pair of neighbouring columns, from the labels and how each column aligns.

    Midpoints between labels won't do: a long description runs well past the midpoint between "Description"
    and a right-aligned "Qty".
    """
    edges = []
    for i in range(len(columns) - 1):
        left, right = columns[i], columns[i + 1]
        if right.align == "left":
            edges.append(spans[i + 1][0] - 2)
        elif left.align == "right":
            edges.append(spans[i][1] + 2)
        else:
            label_x0, label_x1 = spans[i + 1]
            under_label = [w.x0 for line in lines for w in line.words if abs(w.x1 - label_x1) <= 2]
            edges.append(min([label_x0, *under_label]) - 1)
    return edges


def read_table(pdf: PdfText, columns: tuple[Column, ...], stop_labels: tuple[str, ...]) -> list[TableRow]:
    """Rows from every page's table. A repeated header on a later page starts that page's rows."""
    labels = [column.label for column in columns]
    rows: list[TableRow] = []
    for page in pdf.pages:
        index = _header_index(page, labels)
        if index is None:
            continue
        spans = _label_spans(page.lines[index], labels)
        assert spans is not None
        lines: list[TextLine] = []
        for line in page.lines[index + 1:]:
            if _starts_with(line, stop_labels) or PAGE_FOOTER.match(line.text):
                break
            lines.append(line)
        edges = _edges(columns, spans, lines)
        for line in lines:
            cells: dict[str, list[str]] = {column.key: [] for column in columns}
            for word in line.words:
                centre = (word.x0 + word.x1) / 2
                column = next((i for i, edge in enumerate(edges) if centre < edge), len(columns) - 1)
                cells[columns[column].key].append(word.text)
            filled = [key for key, words in cells.items() if words]
            if cells.get("amount"):
                rows.append(TableRow({key: " ".join(words) for key, words in cells.items()}, page.number))
            elif rows and len(filled) == 1 and filled[0] in TEXT_COLUMNS:
                key = filled[0]
                rows[-1].cells[key] = f"{rows[-1].cells[key]} {' '.join(cells[key])}".strip()
    return rows


def labelled_values(lines: Iterable[TextLine], labels: dict[str, str]) -> dict[str, str]:
    """For each printed label, the words to its right on the first line that has it (label → field key)."""
    values: dict[str, str] = {}
    for line in lines:
        texts = [word.text for word in line.words]
        for label, key in labels.items():
            if key in values:
                continue
            wanted = label.split(" ")
            for start in range(len(texts) - len(wanted) + 1):
                if texts[start:start + len(wanted)] == wanted:
                    value = " ".join(texts[start + len(wanted):])
                    if value:
                        values[key] = value
                    break
    return values


def amount_in(value: str | None, decimal_mark: str | None = None) -> Decimal | None:
    """The amount at the end of a totals line: its last word, or its last two (`1.771,00 €`)."""
    if not value:
        return None
    words = value.split(" ")
    amount = parse_number(words[-1], decimal_mark)
    if amount is None and len(words) >= 2:
        amount = parse_number(" ".join(words[-2:]), decimal_mark)
    return amount


def _totals_lines(pdf: PdfText, stop_labels: tuple[str, ...]) -> list[TextLine]:
    for page in reversed(pdf.pages):
        for i, line in enumerate(page.lines):
            if _starts_with(line, stop_labels):
                return page.lines[i:]
    return []


def layout_matches(layout: Layout, pdf: PdfText) -> bool:
    """Page 1 carries the supplier's name and its table header."""
    first = pdf.pages[0]
    return layout.name in pdf.text(pages=1) and _header_index(first, layout.labels) is not None


RowReader = Callable[[int, dict[str, str], str], Line | None]


def read_layout(layout: Layout, pdf: PdfText, file: str, to_line: RowReader) -> Invoice:
    """Read a known layout's fields, lines and totals. The totals check comes after, in `check_invoice`."""
    first = pdf.pages[0]
    index = _header_index(first, layout.labels)
    fields = labelled_values(first.lines[:index] if index is not None else first.lines, layout.header)
    invoice = Invoice(file=file, supplier=layout.name, currency=layout.currency)
    invoice.number = fields["number"].split(" ")[0] if "number" in fields else None
    invoice.invoice_date_text = fields.get("invoice_date")
    invoice.invoice_date = read_date_field(invoice.invoice_date_text, invoice.notes)
    invoice.due_date = read_date_field(fields.get("due_date"), invoice.notes)

    for row in read_table(pdf, layout.columns, layout.stop):
        line = to_line(len(invoice.lines) + 1, row.cells, layout.decimal_mark)
        if line is None:
            printed = " ".join(text for text in row.cells.values() if text)
            invoice.notes.append(f"A table row couldn't be read: “{printed}”.")
        else:
            invoice.lines.append(line)

    totals = labelled_values(_totals_lines(pdf, layout.stop), layout.totals)
    invoice.subtotal = amount_in(totals.get("subtotal"), layout.decimal_mark)
    invoice.tax = amount_in(totals.get("tax"), layout.decimal_mark)
    if invoice.tax is None:
        invoice.tax = layout.default_tax
    invoice.fees = amount_in(totals.get("fees"), layout.decimal_mark)
    invoice.total = amount_in(totals.get("total"), layout.decimal_mark)
    return invoice


def product_line(number: int, cells: dict[str, str], decimal_mark: str = ".") -> Line | None:
    """A goods line: item code, description, quantity, unit price and amount."""
    amount = parse_number(cells.get("amount", ""), decimal_mark)
    if amount is None:
        return None
    return Line(
        number=number,
        description=cells.get("description", ""),
        amount=amount,
        item_code=cells.get("code") or None,
        quantity=parse_number(cells.get("quantity", ""), decimal_mark),
        unit_price=parse_number(cells.get("unit_price", ""), decimal_mark),
    )
