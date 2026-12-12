import pytest
from openpyxl import load_workbook

from app.scraper.__main__ import main, pick_category
from app.scraper.site import ALL_BOOKS, find_category
from tests.scraper.practice_site import TRAVEL, transport


def test_writes_a_workbook(tmp_path, capsys):
    out = tmp_path / "travel.xlsx"
    assert main(["--category", "travel_2", "--out", str(out)], transport=transport()) == 0
    books = load_workbook(out)["Books"]
    assert books.max_row == 12 and books["A2"].value == TRAVEL[0].title and books["F2"].value == TRAVEL[0].stock
    printed = capsys.readouterr().out.splitlines()
    assert printed[0] == "Page 1 of 1: 11 books"
    assert printed[-1].startswith("11 books in ") and printed[-1].endswith(f"Saved to {out}.")


def test_csv_by_extension_and_no_book_pages(tmp_path):
    out = tmp_path / "travel.csv"
    assert main(["--category", "travel", "--no-details", "--out", str(out)], transport=transport()) == 0
    data = out.read_bytes()
    assert data.startswith(b"\xef\xbb\xbf")
    second = data.decode("utf-8-sig").splitlines()[1].split(",")
    assert second[0] == TRAVEL[0].title and second[5] == "" and second[6] == ""  # no stock or code without them


def test_no_page_cap_beyond_the_categorys_own(tmp_path, capsys):
    out = tmp_path / "all.xlsx"
    assert main(["--category", "all", "--pages", "9", "--no-details", "--out", str(out)], transport=transport()) == 0
    assert load_workbook(out)["Books"].max_row == 41  # the practice copy's "All books" has 2 pages of 20
    assert capsys.readouterr().out.splitlines()[:2] == ["Page 1 of 2: 20 books", "Page 2 of 2: 20 books"]


@pytest.mark.parametrize("value", ["travel_2", "travel", "Travel", " TRAVEL "])
def test_a_category_by_its_slug_short_name_or_name(value):
    assert pick_category(value) == find_category("travel_2")


def test_all_and_unknown_categories():
    assert pick_category("all") is ALL_BOOKS and pick_category("All books") is ALL_BOOKS
    assert pick_category("trav") is None and pick_category("erotica") is None


def test_a_bad_category_exits_non_zero(tmp_path, capsys):
    assert main(["--category", "nope", "--out", str(tmp_path / "x.xlsx")], transport=transport()) == 2
    assert "Unknown category" in capsys.readouterr().err
    assert not (tmp_path / "x.xlsx").exists()


def test_an_unknown_file_type_exits_non_zero(tmp_path, capsys):
    assert main(["--category", "travel", "--out", str(tmp_path / "x.pdf")], transport=transport()) == 2
    assert "Save as .xlsx or .csv" in capsys.readouterr().err


def test_the_shop_down_writes_nothing(tmp_path, capsys):
    import httpx2

    def down(request):
        return httpx2.Response(503)

    out = tmp_path / "x.xlsx"
    assert main(["--category", "travel", "--out", str(out)], transport=httpx2.MockTransport(down)) == 1
    assert not out.exists()
    assert "The shop didn't answer" in capsys.readouterr().err


def test_lists_categories(capsys):
    assert main(["--list-categories"]) == 0
    printed = capsys.readouterr().out.splitlines()
    assert len(printed) == 48
    assert printed[0] == "all  All books (1,000 books)"
    assert "travel_2  Travel (11 books)" in printed
