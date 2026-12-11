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
