from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_answers_under_the_api_prefix():
    response = client.get("/api/py/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_routes_outside_the_prefix_do_not_exist():
    assert client.get("/health").status_code == 404


def test_interactive_docs_are_turned_off():
    assert client.get("/api/py/docs").status_code == 404
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
