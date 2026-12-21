import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_reports_service_and_model_readiness() -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "PrivyShield API"
    assert body["regex_ready"] is True
    assert isinstance(body["nlp_ready"], bool)
    assert body["model_ready"] is body["nlp_ready"]
    assert {"pdf_inspection", "regex_detection", "pdf_redaction"}.issubset(
        body["available_features"]
    )
    assert isinstance(body["warnings"], list)


@pytest.mark.parametrize(
    "origin",
    ["http://localhost:5173", "http://127.0.0.1:5173"],
)
def test_health_allows_local_frontend_origins(origin: str) -> None:
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin


def test_health_rejects_other_origins() -> None:
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://example.com",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert "access-control-allow-origin" not in response.headers
