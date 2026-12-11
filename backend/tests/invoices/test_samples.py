import pdfplumber
import pytest

from tests.invoices.paths import FIXTURES, SAMPLES

SAMPLE_PAGES = {
    "northbeam-nb-24117.pdf": 1,
    "northbeam-nb-24168.pdf": 1,
    "harbor-pine-hp-88207.pdf": 2,
    "harbor-pine-hp-88241.pdf": 1,
    "vogel-re-2026-0412.pdf": 1,
    "vogel-re-2026-0437.pdf": 1,
}


@pytest.mark.parametrize("name, pages", SAMPLE_PAGES.items())
def test_samples_are_text_pdfs_with_the_designed_page_counts(name, pages):
    with pdfplumber.open(SAMPLES / name) as pdf:
        assert len(pdf.pages) == pages
        assert pdf.pages[0].extract_words()


def test_fixtures_exist_with_their_traits():
    with pdfplumber.open(FIXTURES / "long.pdf") as pdf:
        assert len(pdf.pages) == 11
    with pdfplumber.open(FIXTURES / "scan.pdf") as pdf:
        assert pdf.pages[0].extract_words() == [] and pdf.pages[0].images
    assert (FIXTURES / "damaged.pdf").read_bytes().startswith(b"%PDF-1.7")
    assert not (FIXTURES / "not-a-pdf.pdf").read_bytes().startswith(b"%PDF")
