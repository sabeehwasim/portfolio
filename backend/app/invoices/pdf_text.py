"""A PDF's words with their positions, grouped into lines, or a plain reason why it can't be read."""

import re
import time
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from io import BytesIO

import pdfplumber
from pdfminer.pdfdocument import PDFEncryptionError

REFUSALS: dict[str, str] = {
    "not_pdf": "This file isn't a PDF.",
    "encrypted": "This PDF is password-protected, so it can't be read.",
    "damaged": "This PDF is damaged and can't be opened.",
    "too_many_pages": "This PDF has more than 10 pages. The demo reads up to 10.",
    "scan": "This PDF is a scanned image with no text. Reading scans needs OCR, which this demo doesn't do.",
    "too_slow": "This PDF took too long to read.",
}

# Words whose tops are within this many points of a line's first word share that line.
LINE_TOLERANCE = 3.0
_WHITESPACE = re.compile(r"\s+")


class Unreadable(Exception):
    """A file the converter refuses, with the sentence the visitor sees."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code
        self.message = REFUSALS[code]


@dataclass
class Word:
    text: str
    x0: float
    x1: float
    top: float


@dataclass
class TextLine:
    words: list[Word]
    top: float

    @property
    def text(self) -> str:
        return " ".join(word.text for word in self.words)


@dataclass
class PageText:
    number: int
    width: float
    lines: list[TextLine]


@dataclass
class PdfText:
    pages: list[PageText]

    def text(self, pages: int | None = None) -> str:
        chosen = self.pages if pages is None else self.pages[:pages]
        return "\n".join(line.text for page in chosen for line in page.lines)


def normalise_text(text: str) -> str:
    """Ligatures and odd spaces become plain letters and single spaces."""
    return _WHITESPACE.sub(" ", unicodedata.normalize("NFKC", text)).strip()


def _encrypted(error: BaseException) -> bool:
    seen: set[int] = set()
    pending: list[BaseException] = [error]
    while pending:
        current = pending.pop()
        if id(current) in seen:
            continue
        seen.add(id(current))
        if isinstance(current, PDFEncryptionError):
            return True
        pending.extend(arg for arg in current.args if isinstance(arg, BaseException))
        pending.extend(e for e in (current.__cause__, current.__context__) if e is not None)
    return False


def _lines(words: list[Word]) -> list[TextLine]:
    lines: list[TextLine] = []
    for word in sorted(words, key=lambda w: (w.top, w.x0)):
        if lines and word.top - lines[-1].top <= LINE_TOLERANCE:
            lines[-1].words.append(word)
        else:
            lines.append(TextLine(words=[word], top=word.top))
    for line in lines:
        line.words.sort(key=lambda w: w.x0)
    return lines


def read_pdf(
    data: bytes,
    *,
    max_pages: int = 10,
    seconds: float = 5.0,
    clock: Callable[[], float] = time.monotonic,
) -> PdfText:
    """Read every page's words, or raise `Unreadable` with the reason."""
    if b"%PDF-" not in data[:1024]:
        raise Unreadable("not_pdf")
    try:
        with pdfplumber.open(BytesIO(data)) as pdf:
            if not pdf.pages:
                raise Unreadable("damaged")
            if len(pdf.pages) > max_pages:
                raise Unreadable("too_many_pages")
            started = clock()
            pages: list[PageText] = []
            for page in pdf.pages:
                words = [
                    Word(normalise_text(w["text"]), float(w["x0"]), float(w["x1"]), float(w["top"]))
                    for w in page.extract_words(x_tolerance=2, y_tolerance=3)
                ]
                pages.append(PageText(number=page.page_number, width=float(page.width), lines=_lines(
                    [word for word in words if word.text]
                )))
                if clock() - started > seconds:
                    raise Unreadable("too_slow")
    except Unreadable:
        raise
    except Exception as error:  # pdfminer raises many kinds of errors on broken files
        raise Unreadable("encrypted" if _encrypted(error) else "damaged") from None
    if not any(page.lines for page in pages):
        raise Unreadable("scan")
    return PdfText(pages=pages)
