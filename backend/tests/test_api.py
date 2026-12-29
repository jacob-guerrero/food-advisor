import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient

from app import main
from app.label import Label, Values

JPEG = b"\xff\xd8\xff" + b"0" * 10
client = TestClient(main.app)


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setenv("ACCESS_CODE", "prueba")
    empty = Values(**dict.fromkeys(Values.model_fields))
    monkeypatch.setattr(main, "read_label", lambda _: Label(name="Pan", values=empty))
    main.recent.clear()


def post(body=JPEG, code="prueba"):
    return client.post("/api/v1/label", content=body, headers={"X-Access-Code": code})


def test_reads_a_label():
    assert post().json()["name"] == "Pan"


def test_rejects_bad_requests():
    assert post(code="otro").status_code == 401
    assert post(body=b"hola").status_code == 415
    assert post(body=JPEG + b"0" * main.MAX_BYTES).status_code == 413


def test_off_without_access_code(monkeypatch):
    monkeypatch.delenv("ACCESS_CODE")
    assert client.get("/api/health").json()["labelReading"] is False
    assert post().status_code == 503


def test_rate_limit():
    for _ in range(main.MAX_PER_HOUR):
        assert post().status_code == 200
    assert post().status_code == 429


def test_ai_failure_is_a_clean_error(monkeypatch):
    def fail(_):
        raise anthropic.APIConnectionError(request=httpx.Request("POST", "http://test"))

    monkeypatch.setattr(main, "read_label", fail)
    assert post().status_code == 502
