import base64
import logging
import tempfile
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.invoices import router as invoices
from app.invoices.limits import MemoryRateLimiter
from app.main import app
from tests.invoices.paths import FIXTURES, SAMPLES

URL = "/api/py/invoices/convert"
NOW = datetime(2026, 12, 12, 15, 48, tzinfo=UTC)
SAMPLE_NAMES = [
    "northbeam-nb-24117.pdf", "northbeam-nb-24168.pdf", "harbor-pine-hp-88207.pdf",
    "harbor-pine-hp-88241.pdf", "vogel-re-2026-0412.pdf", "vogel-re-2026-0437.pdf",
]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("SESSION_SECRET", "test-only-secret")
    limiter = MemoryRateLimiter()
    app.dependency_overrides[invoices.get_limiter] = lambda: limiter
    app.dependency_overrides[invoices.get_now] = lambda: NOW
    yield TestClient(app)
    app.dependency_overrides.clear()


def upload(path, name=None):
    return ("files", (name or path.name, path.read_bytes(), "application/pdf"))


def error(response):
    return response.status_code, response.json()["detail"]


def test_converts_the_samples_into_rows_and_a_workbook(client):
    response = client.post(URL, files=[upload(SAMPLES / name) for name in SAMPLE_NAMES])
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    body = response.json()
    assert body["summary"] == {"read": 5, "check": 1, "partlyRead": 0, "notRead": 0}
    assert [invoice["file"] for invoice in body["invoices"]] == SAMPLE_NAMES
    first = body["invoices"][0]
    assert (first["status"], first["supplier"], first["number"], first["invoiceDate"], first["dueDate"]) == (
        "read", "Northbeam Packaging Co.", "NB-24117", "2026-12-01", "2026-12-31")
    assert (first["currency"], first["subtotal"], first["tax"], first["fees"], first["total"]) == (
        "USD", "739.00", "48.96", "35.00", "822.96")
    assert first["lines"][0] == {"number": 1, "date": None, "itemCode": "MLR-1014",
                                 "description": "Kraft mailer, 10 x 14 in", "quantity": "500", "unit": None,
                                 "unitPrice": "0.38", "amount": "190.00"}
    freight = body["invoices"][2]["lines"][0]
    assert (freight["date"], freight["quantity"], freight["unit"], freight["unitPrice"]) == (
        "2026-11-02", "6", "kg", None)
    flagged = body["invoices"][3]
    assert (flagged["status"], flagged["notes"]) == (
        "check", ["Lines, tax and fees come to $292.99; the invoice says $302.99."])
    assert body["excel"]["filename"] == "dotwell-invoices-2026-12-12.xlsx"
    assert base64.b64decode(body["excel"]["base64"])[:2] == b"PK"


def test_one_bad_file_does_not_spoil_the_batch(client):
    response = client.post(URL, files=[upload(FIXTURES / "damaged.pdf"), upload(SAMPLES / "northbeam-nb-24117.pdf")])
    invoices_back = response.json()["invoices"]
    assert [(i["status"], i["notes"]) for i in invoices_back] == [
        ("not_read", ["This PDF is damaged and can't be opened."]), ("read", [])]


def test_unexpected_reader_errors_become_damaged(client, monkeypatch):
    real = invoices.read_invoice

    def flaky(pdf, file):
        if file == "northbeam-nb-24168.pdf":
            raise RuntimeError("an error nobody planned for")
        return real(pdf, file)

    monkeypatch.setattr(invoices, "read_invoice", flaky)
    response = client.post(URL, files=[upload(SAMPLES / name) for name in SAMPLE_NAMES[:2]])
    assert response.status_code == 200
    assert [(i["status"], i["notes"]) for i in response.json()["invoices"]] == [
        ("read", []), ("not_read", ["This PDF is damaged and can't be opened."])]


def test_an_invoice_the_answer_cannot_carry_is_damaged_and_the_rest_convert(client, monkeypatch):
    real = invoices.read_invoice

    def odd(pdf, file):
        invoice = real(pdf, file)
        if file == "northbeam-nb-24168.pdf":
            invoice.total = Decimal("9" * 40 + ".00")
        if file == "harbor-pine-hp-88207.pdf":
            invoice.notes.append("A note with a broken character \ud800")
        return invoice

    monkeypatch.setattr(invoices, "read_invoice", odd)
    response = client.post(URL, files=[upload(SAMPLES / name) for name in SAMPLE_NAMES[:3]])
    assert response.status_code == 200
    damaged = ["This PDF is damaged and can't be opened."]
    assert [(i["status"], i["notes"]) for i in response.json()["invoices"]] == [
        ("read", []), ("not_read", damaged), ("not_read", damaged)]
    assert base64.b64decode(response.json()["excel"]["base64"])[:2] == b"PK"


def test_refuses_no_files(client):
    assert error(client.post(URL)) == (400, {"code": "no_files", "message": "Choose at least one PDF."})


def test_refuses_other_fields(client):
    response = client.post(URL, files=[upload(SAMPLES / "northbeam-nb-24117.pdf")], data={"note": "hello"})
    assert error(response) == (400, {"code": "unexpected_field", "message": "Send PDF files in the “files” field only."})


BAD_UPLOAD = {"code": "bad_upload", "message": "The upload couldn't be read. Try choosing the files again."}


@pytest.mark.parametrize("content_type", ["multipart/form-data; boundary=abc", "multipart/form-data"])
def test_refuses_a_broken_upload(client, content_type):
    response = client.post(URL, content=b"not a form at all", headers={"content-type": content_type})
    assert error(response) == (400, BAD_UPLOAD)


def test_refuses_a_body_that_is_not_a_form(client):
    assert error(client.post(URL, json={"files": []})) == (
        400, {"code": "unexpected_field", "message": "Send PDF files in the \u201cfiles\u201d field only."})


def test_refuses_an_oversized_body_sent_without_a_length(client):
    def body():
        yield (b'--x\r\nContent-Disposition: form-data; name="files"; filename="a.pdf"\r\n'
               b"Content-Type: application/pdf\r\n\r\n%PDF-")
        for _ in range(6):
            yield b"0" * 1_000_000

    response = client.post(URL, content=body(), headers={"content-type": "multipart/form-data; boundary=x"})
    assert "content-length" not in response.request.headers
    assert error(response) == (
        413, {"code": "too_large", "message": "The files come to more than 4 MB. Choose fewer or smaller files."})


def test_refuses_eleven_files(client):
    files = [upload(FIXTURES / "not-a-pdf.pdf")] * 11
    assert error(client.post(URL, files=files)) == (
        400, {"code": "too_many_files", "message": "Choose up to 10 files at a time."})


@pytest.mark.parametrize("sizes", [(2_200_000, 2_200_000), (5_000_000,)])
def test_refuses_more_than_4_mb(client, sizes):
    files = [("files", (f"{i}.pdf", b"%PDF-" + b"0" * size, "application/pdf")) for i, size in enumerate(sizes)]
    assert error(client.post(URL, files=files)) == (
        413, {"code": "too_large", "message": "The files come to more than 4 MB. Choose fewer or smaller files."})


def test_rate_limited_after_20_conversions(client):
    files = [upload(FIXTURES / "not-a-pdf.pdf")]
    for _ in range(20):
        assert client.post(URL, files=files).status_code == 200
    response = client.post(URL, files=files)
    assert error(response) == (429, {"code": "rate_limited",
                                     "message": "You've converted 20 batches this hour. Try again in 12 minutes."})
    assert response.headers["retry-after"] == "720"


@pytest.mark.parametrize("seconds, wait", [(720, "12 minutes"), (61, "2 minutes"), (60, "1 minute"), (1, "1 minute")])
def test_the_wait_is_in_whole_minutes(seconds, wait):
    assert invoices.rate_limited_message(seconds) == f"You've converted 20 batches this hour. Try again in {wait}."


def test_limits_are_per_network(client):
    files = [upload(FIXTURES / "not-a-pdf.pdf")]
    for _ in range(20):
        client.post(URL, files=files, headers={"x-forwarded-for": "203.0.113.1"})
    assert client.post(URL, files=files, headers={"x-forwarded-for": "203.0.113.1"}).status_code == 429
    assert client.post(URL, files=files, headers={"x-forwarded-for": "198.51.100.2"}).status_code == 200


def test_refused_requests_do_not_count(client):
    for _ in range(25):
        client.post(URL)
    assert client.post(URL, files=[upload(FIXTURES / "not-a-pdf.pdf")]).status_code == 200


def test_file_names_never_reach_the_logs(client, caplog):
    caplog.set_level(logging.DEBUG)
    client.post(URL, files=[upload(SAMPLES / "northbeam-nb-24117.pdf", "acme-private-invoice.pdf")])
    assert "Invoices: converted a batch of 1 (1 read, 0 to check, 0 partly read, 0 not read)" in caplog.text
    assert "acme-private" not in caplog.text


def test_uploads_stay_in_memory(client, monkeypatch):
    def no_disk(*args, **kwargs):
        raise AssertionError("an upload was written to a temporary file")

    monkeypatch.setattr(tempfile, "TemporaryFile", no_disk)
    big = ("files", ("big.pdf", b"%PDF-" + b"0" * 3_000_000, "application/pdf"))
    response = client.post(URL, files=[big])
    assert response.status_code == 200
    assert response.json()["invoices"][0]["status"] == "not_read"


def test_only_post_is_accepted(client):
    assert client.get(URL).status_code == 405


def test_without_a_session_secret_the_converter_refuses(client, monkeypatch, caplog):
    monkeypatch.delenv("SESSION_SECRET")
    with caplog.at_level(logging.ERROR, logger="app.invoices"):
        response = client.post(URL, files=[upload(SAMPLES / "northbeam-nb-24117.pdf")])
    assert error(response) == (503, {"code": "not_set_up", "message": "The converter isn't set up yet."})
    assert [r.getMessage() for r in caplog.records] == ["Invoices: SESSION_SECRET isn't set, so conversions are refused."]
