from starlette.testclient import TestClient

from tests.scraper.practice_site import FAILING_BOOK, TRAVEL, app


def test_the_served_copy_answers_like_the_shop():
    client = TestClient(app)
    page = client.get("/catalogue/category/books/travel_2/index.html")
    assert page.status_code == 200
    assert page.headers["content-type"] == "text/html"  # no charset, as on the shop
    assert "£" in page.content.decode("utf-8")
    assert client.get("/" + TRAVEL[0].path).status_code == 200
    assert client.get("/" + FAILING_BOOK).status_code == 500
    assert client.get("/catalogue/category/books/travel_2/page-1.html").status_code == 404
    assert client.get("/catalogue/category/books/mystery_3/page-3.html").status_code == 404
