"""A PDF's words with their positions, grouped into lines, or a plain reason why it can't be read."""

import ctypes
import re
import threading
import time
import unicodedata
import zlib
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from io import BytesIO

import pdfplumber
from pdfminer import pdftypes
from pdfminer.lzw import LZWDecoder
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
# Hyphen, non-breaking hyphen, figure dash, en dash and minus sign: in invoice numbers and amounts they mean `-`.
_HYPHENS = str.maketrans(dict.fromkeys("‐‑‒–−", "-"))

# A 4 MB upload can hold streams that inflate to gigabytes. Each file may decode this much in total, across
# every filter pdfminer applies (Flate, LZW, RunLength, ASCII85, hex and fax).
MAX_INFLATED_BYTES = 64 * 1024 * 1024
# Reading threads alive at once. One stuck in a long C call keeps its slot until the call returns, so stuck
# readers can't pile up: later files wait for a slot, then count as too slow.
READER_SLOTS = threading.BoundedSemaphore(4)


class TooLarge(Exception):
    """A stream inflated past the file's budget."""


_budget = threading.local()


@contextmanager
def inflation_budget(limit: int) -> Iterator[None]:
    """Cap how many bytes pdfminer may inflate in this thread while the block runs."""
    _budget.left = limit
    try:
        yield
    finally:
        del _budget.left


def _remaining() -> int | None:
    return getattr(_budget, "left", None)


def _spend(count: int) -> None:
    left = _remaining()
    if left is None:
        return
    if count > left:
        raise TooLarge()
    _budget.left = left - count


class _BoundedInflater:
    def __init__(self, inner: "zlib._Decompress"):
        self._inner = inner

    def decompress(self, data: bytes, max_length: int = 0) -> bytes:
        left = _remaining()
        if left is None:
            return self._inner.decompress(data, max_length)
        out = self._inner.decompress(data, left + 1)
        if len(out) > left or self._inner.unconsumed_tail:
            raise TooLarge()
        _spend(len(out))
        return out

    def __getattr__(self, name: str) -> object:
        return getattr(self._inner, name)


class _BoundedZlib:
    """`zlib` as pdfminer sees it: inflating stops at the file's budget."""

    error = zlib.error

    def decompressobj(self, *args: object, **kwargs: object) -> _BoundedInflater:
        return _BoundedInflater(zlib.decompressobj(*args, **kwargs))  # type: ignore[arg-type]

    def decompress(self, data: bytes, *args: object, **kwargs: object) -> bytes:
        inflater = self.decompressobj(*args[:1])
        out = inflater.decompress(data)
        if not inflater.eof:
            raise zlib.error("incomplete or truncated stream")
        return out

    def __getattr__(self, name: str) -> object:
        return getattr(zlib, name)


def _bounded_lzwdecode(data: bytes) -> bytes:
    out = bytearray()
    for chunk in LZWDecoder(BytesIO(data)).run():
        _spend(len(chunk))
        out += chunk
    return bytes(out)


def _bounded_rldecode(data: bytes) -> bytes:
    """RunLengthDecode (up to 128 times larger), charged run by run and in linear time."""
    out = bytearray()
    i = 0
    while i < len(data):
        length = data[i]
        if length == 128:
            break
        if length < 128:
            chunk = data[i + 1:i + 2 + length]
            i += 2 + length
        else:
            chunk = data[i + 1:i + 2] * (257 - length)
            i += 2
        _spend(len(chunk))
        out += chunk
    return bytes(out)


def _charged(decode: Callable[..., bytes]) -> Callable[..., bytes]:
    """A decoder that can only shrink its input, charged for what it returns."""
    def bounded(*args: object) -> bytes:
        out = decode(*args)
        _spend(len(out))
        return out
    return bounded


def _bounded_ccittfaxdecode(data: bytes, params: dict[str, object]) -> bytes:
    """Fax decoding, refused up front when the stream could inflate past the budget.

    pdfminer decodes rows until the data runs out, and an all-white row can take a single bit.
    """
    left = _remaining()
    if left is not None:
        columns = params.get("Columns", 1728)
        columns = columns if isinstance(columns, int) and columns > 0 else 1728
        if len(data) * 8 * ((columns + 7) // 8) > left:
            raise TooLarge()
    out = _ccittfaxdecode(data, params)
    _spend(len(out))
    return out


_ccittfaxdecode = pdftypes.ccittfaxdecode
pdftypes.zlib = _BoundedZlib()  # type: ignore[assignment]
pdftypes.lzwdecode = _bounded_lzwdecode
pdftypes.rldecode = _bounded_rldecode
pdftypes.ascii85decode = _charged(pdftypes.ascii85decode)
pdftypes.asciihexdecode = _charged(pdftypes.asciihexdecode)
pdftypes.ccittfaxdecode = _bounded_ccittfaxdecode  # type: ignore[assignment]


class _Deadline(BaseException):
    """Raised inside a reading thread that ran out of time. Not an Exception, so nothing on the way catches it."""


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
    """Ligatures, odd spaces and typographic hyphens or minus signs become plain letters, single spaces and `-`.

    Characters no file can hold (a lone surrogate, which a broken font map can produce) are dropped, so the answer and
    the workbook can always be written.
    """
    held = text.encode("utf-8", "ignore").decode("utf-8")
    return _WHITESPACE.sub(" ", unicodedata.normalize("NFKC", held).translate(_HYPHENS)).strip()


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


def _stop(thread: threading.Thread) -> None:
    """Raise `_Deadline` inside the thread at its next Python instruction (pdfminer is pure Python)."""
    if thread.ident is None:
        return
    ident = ctypes.c_ulong(thread.ident)
    changed = ctypes.pythonapi.PyThreadState_SetAsyncExc(ident, ctypes.py_object(_Deadline))
    if changed > 1:  # never expected: undo rather than interrupt another thread
        ctypes.pythonapi.PyThreadState_SetAsyncExc(ident, None)


def read_pdf(
    data: bytes,
    *,
    max_pages: int = 10,
    seconds: float = 5.0,
    clock: Callable[[], float] = time.monotonic,
) -> PdfText:
    """Read every page's words, or raise `Unreadable` with the reason.

    The reading runs in its own thread with a hard deadline, so one pathological page can't hold the request
    (and the plan's compute) for minutes.
    """
    if b"%PDF-" not in data[:1024]:
        raise Unreadable("not_pdf")
    slots = READER_SLOTS
    if not slots.acquire(timeout=seconds):
        raise Unreadable("too_slow")
    outcome: dict[str, object] = {}

    def work() -> None:
        try:
            with inflation_budget(MAX_INFLATED_BYTES):
                outcome["text"] = _read(data, max_pages=max_pages, seconds=seconds, clock=clock)
        except BaseException as error:  # handed back to the caller below
            outcome["error"] = error
        finally:
            slots.release()

    reader = threading.Thread(target=work, name="invoice-pdf-reader", daemon=True)
    try:
        reader.start()
    except BaseException:
        slots.release()
        raise
    reader.join(seconds)
    if reader.is_alive():
        _stop(reader)
        reader.join(1.0)
        raise Unreadable("too_slow")
    if "error" in outcome:
        raise outcome["error"]  # type: ignore[misc]
    return outcome["text"]  # type: ignore[return-value]


def _read(data: bytes, *, max_pages: int, seconds: float, clock: Callable[[], float]) -> PdfText:
    started = clock()
    try:
        with pdfplumber.open(BytesIO(data)) as pdf:
            if not pdf.pages:
                raise Unreadable("damaged")
            if len(pdf.pages) > max_pages:
                raise Unreadable("too_many_pages")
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
