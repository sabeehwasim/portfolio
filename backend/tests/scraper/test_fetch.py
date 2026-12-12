import httpx2
import pytest

from app.scraper.fetch import TIMEOUT_SECONDS, USER_AGENT, Fetched, HttpFetcher, make_client

pytestmark = pytest.mark.anyio

BASE = "http://127.0.0.1:8200/"
URL = BASE + "catalogue/page-1.html"


def _fetcher(*answers):
    """A fetcher whose transport gives each answer in turn: a status, (status, body, headers) or an exception."""
    calls: list[httpx2.Request] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        calls.append(request)
        answer = answers[min(len(calls), len(answers)) - 1]
        if isinstance(answer, type) and issubclass(answer, Exception):
            raise answer("no answer", request=request)
        status, body, headers = answer if isinstance(answer, tuple) else (answer, b"<p>ok</p>", {})
        return httpx2.Response(status, content=body, headers=headers)

    return HttpFetcher(make_client(httpx2.MockTransport(handle)), BASE, retry_delay=0), calls


async def test_decodes_utf8_whatever_the_headers_say():
    fetcher, _ = _fetcher((200, "£45.17".encode(), {"content-type": "text/html; charset=iso-8859-1"}))
    assert await fetcher.get(URL) == Fetched(URL, 200, "£45.17")


async def test_a_page_without_a_charset_is_utf8_too():
    fetcher, _ = _fetcher((200, "£45.17".encode(), {"content-type": "text/html"}))
    assert (await fetcher.get(URL)).text == "£45.17"


async def test_retries_once_then_gives_up():
    fetcher, calls = _fetcher(httpx2.ConnectError, httpx2.ConnectError)
    assert await fetcher.get(URL) == Fetched(URL, 0, None)
    assert len(calls) == 2


async def test_a_timeout_is_retried():
    fetcher, calls = _fetcher(httpx2.ReadTimeout, 200)
    assert (await fetcher.get(URL)).status == 200
    assert len(calls) == 2


async def test_a_5xx_is_retried_once():
    fetcher, calls = _fetcher(503, 200)
    assert (await fetcher.get(URL)).status == 200
    assert len(calls) == 2
    fetcher, calls = _fetcher(503, 502)
    assert await fetcher.get(URL) == Fetched(URL, 502, None)
    assert len(calls) == 2


@pytest.mark.parametrize("status", [404, 403, 301])
async def test_other_answers_are_not_retried_or_followed(status):
    fetcher, calls = _fetcher((status, b"", {"location": "https://example.com/"}))
    assert await fetcher.get(URL) == Fetched(URL, status, None)
    assert len(calls) == 1


async def test_sends_the_plain_user_agent():
    fetcher, calls = _fetcher(200)
    await fetcher.get(URL)
    assert calls[0].headers["user-agent"] == USER_AGENT == "PortfolioScraperDemo/1.0"
    assert "referer" not in calls[0].headers and "cookie" not in calls[0].headers


@pytest.mark.parametrize("url", ["https://example.com/", "https://books.toscrape.com/", "http://127.0.0.1:8201/x"])
async def test_refuses_another_host(url):
    fetcher, calls = _fetcher(200)
    with pytest.raises(ValueError):
        await fetcher.get(url)
    assert calls == []


def test_the_client_waits_eight_seconds_and_follows_no_redirects():
    client = make_client()
    assert TIMEOUT_SECONDS == 8.0
    assert client.timeout == httpx2.Timeout(8.0)
    assert client.follow_redirects is False


async def test_an_answer_that_cant_be_decoded_is_retried_then_given_up():
    fetcher, calls = _fetcher(httpx2.DecodingError, httpx2.DecodingError)
    assert await fetcher.get(URL) == Fetched(URL, 0, None)
    assert len(calls) == 2


async def test_a_url_the_client_refuses_is_a_page_that_didnt_load():
    fetcher, calls = _fetcher(200)
    url = BASE + "catalogue/a\tb/index.html"  # a tab in a link: the HTTP client won't send it
    assert await fetcher.get(url) == Fetched(url, 0, None)
    assert calls == []
