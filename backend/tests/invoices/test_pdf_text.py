import pdfplumber
import pytest
from pdfminer.pdfdocument import PDFPasswordIncorrect
from pdfplumber.utils.exceptions import PdfminerException

from app.invoices.pdf_text import REFUSALS, Unreadable, normalise_text, read_pdf
from tests.invoices.paths import FIXTURES, SAMPLES


def lines_of(name):
    return [line.text for line in read_pdf((SAMPLES / name).read_bytes()).pages[0].lines]


def test_lines_come_in_reading_order_with_words_left_to_right():
    lines = lines_of("northbeam-nb-24117.pdf")
    assert "Item # Description Qty Unit price Amount" in lines
    assert "MLR-1014 Kraft mailer, 10 x 14 in 500 0.38 190.00" in lines


def test_a_two_page_invoice_has_two_pages():
    assert len(read_pdf((SAMPLES / "harbor-pine-hp-88207.pdf").read_bytes()).pages) == 2


@pytest.mark.parametrize("name, code", [
    ("not-a-pdf.pdf", "not_pdf"), ("damaged.pdf", "damaged"), ("long.pdf", "too_many_pages"), ("scan.pdf", "scan"),
])
def test_files_it_cannot_read_are_refused_with_a_reason(name, code):
    with pytest.raises(Unreadable) as refused:
        read_pdf((FIXTURES / name).read_bytes())
    assert (refused.value.code, refused.value.message) == (code, REFUSALS[code])


def test_password_protected_pdfs_are_refused(monkeypatch):
    def locked(*args, **kwargs):
        raise PdfminerException(PDFPasswordIncorrect())

    monkeypatch.setattr(pdfplumber, "open", locked)
    with pytest.raises(Unreadable) as refused:
        read_pdf((SAMPLES / "northbeam-nb-24117.pdf").read_bytes())
    assert refused.value.code == "encrypted"


def test_slow_files_are_refused():
    ticks = iter([0.0, 6.0, 12.0, 18.0])
    with pytest.raises(Unreadable) as refused:
        read_pdf((SAMPLES / "harbor-pine-hp-88207.pdf").read_bytes(), clock=lambda: next(ticks))
    assert refused.value.code == "too_slow"


def test_text_is_normalised():
    assert normalise_text("ﬁve items here") == "five items here"


def test_text_drops_characters_no_file_can_hold():
    assert normalise_text("A\ud800B") == "AB"


def test_typographic_hyphens_and_minus_signs_become_plain_hyphens():
    assert normalise_text("2026‐118 2026‑118 1‒3 1–3 −21.60") == "2026-118 2026-118 1-3 1-3 -21.60"


def test_refusal_messages_are_the_spec_sentences():
    assert REFUSALS == {
        "not_pdf": "This file isn't a PDF.",
        "encrypted": "This PDF is password-protected, so it can't be read.",
        "damaged": "This PDF is damaged and can't be opened.",
        "too_many_pages": "This PDF has more than 10 pages. The demo reads up to 10.",
        "scan": "This PDF is a scanned image with no text. Reading scans needs OCR, which this demo doesn't do.",
        "too_slow": "This PDF took too long to read.",
    }


def test_a_file_that_never_finishes_reading_is_cut_off(monkeypatch):
    import time

    def endless(*args, **kwargs):
        while True:
            pass

    monkeypatch.setattr(pdfplumber, "open", endless)
    started = time.monotonic()
    with pytest.raises(Unreadable) as refused:
        read_pdf((SAMPLES / "northbeam-nb-24117.pdf").read_bytes(), seconds=0.3)
    assert refused.value.code == "too_slow"
    assert time.monotonic() - started < 2.5


def pdf_with_content(compressed: bytes, filters: bytes = b"/FlateDecode", params: bytes = b"") -> bytes:
    """A one-page PDF whose content stream is the given encoded data."""
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << >> >>",
        b"<< /Length %d /Filter %s%s >>\nstream\n" % (len(compressed), filters, params) + compressed + b"\nendstream",
    ]
    out = bytearray(b"%PDF-1.7\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    for offset in offsets:
        out += b"%010d 00000 n \n" % offset
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return bytes(out)


def test_streams_that_inflate_past_the_limit_are_refused(monkeypatch):
    import tracemalloc
    import zlib

    from app.invoices import pdf_text

    monkeypatch.setattr(pdf_text, "MAX_INFLATED_BYTES", 1_000_000)
    bomb = pdf_with_content(zlib.compress(b" " * 30_000_000, 9))
    tracemalloc.start()
    try:
        with pytest.raises(Unreadable) as refused:
            read_pdf(bomb)
        _, peak = tracemalloc.get_traced_memory()
    finally:
        tracemalloc.stop()
    assert refused.value.code == "damaged"
    assert peak < 10_000_000


def test_lzw_streams_count_against_the_same_limit():
    from app.invoices import pdf_text

    # The PDF reference's LZW example: these 9 bytes decode to 10.
    example = bytes([0x80, 0x0B, 0x60, 0x50, 0x22, 0x0C, 0x0C, 0x85, 0x01])
    with pdf_text.inflation_budget(10):
        assert pdf_text.pdftypes.lzwdecode(example) == b"-----A---B"
    with pdf_text.inflation_budget(9), pytest.raises(pdf_text.TooLarge):
        pdf_text.pdftypes.lzwdecode(example)


def test_stuck_readers_cannot_pile_up(monkeypatch):
    import threading
    import time

    from app.invoices import pdf_text

    opened = []

    def stuck(*args, **kwargs):
        opened.append(1)
        time.sleep(2.5)  # a C call: the deadline's exception can't land until it returns

    monkeypatch.setattr(pdfplumber, "open", stuck)
    monkeypatch.setattr(pdf_text, "READER_SLOTS", threading.BoundedSemaphore(1))
    data = (SAMPLES / "northbeam-nb-24117.pdf").read_bytes()
    for _ in range(2):
        with pytest.raises(Unreadable) as refused:
            read_pdf(data, seconds=0.2)
        assert refused.value.code == "too_slow"
    assert len(opened) == 1
    for thread in threading.enumerate():
        if thread.name == "invoice-pdf-reader":
            thread.join(4)


@pytest.mark.parametrize("filters, data", [
    (b"/RunLengthDecode", bytes([129, 0x20]) * 100_000 + bytes([128])),  # 12.8 MB from 200 KB
    (b"/ASCIIHexDecode", b"20" * 2_000_000 + b">"),
])
def test_every_filter_counts_against_the_inflate_limit(monkeypatch, filters, data):
    from app.invoices import pdf_text

    monkeypatch.setattr(pdf_text, "MAX_INFLATED_BYTES", 1_000_000)
    with pytest.raises(Unreadable) as refused:
        read_pdf(pdf_with_content(data, filters))
    assert refused.value.code == "damaged"


def test_fax_streams_that_could_inflate_past_the_limit_are_refused_before_decoding():
    import time

    # In group 4 fax coding an all-white row is one bit, so 1,000 bytes are 8,000 rows of 100,000 pixels.
    params = b" /DecodeParms << /K -1 /Columns 100000 >>"
    started = time.monotonic()
    with pytest.raises(Unreadable) as refused:
        read_pdf(pdf_with_content(b"\xff" * 1000, b"/CCITTFaxDecode", params))
    assert refused.value.code == "damaged"
    assert time.monotonic() - started < 1.5
