
from fastapi.testclient import TestClient
import api

client = TestClient(api.app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "online"


def test_create_detection(monkeypatch, tmp_path):
    monkeypatch.setattr(
        api, "DETECTIONS_FILE",
        tmp_path / "detections.json"
    )

    data = {
        "animal": "elephant",
        "zone": "Zone A",
        "confidence": 0.98,
        "risk": 85,
        "cropRisk": 85,
        "lifeRisk": 70
    }

    response = client.post("/detections", json=data)

    assert response.status_code == 200
    assert response.json()["message"] == "Detection saved"


def test_get_detections(monkeypatch, tmp_path):
    monkeypatch.setattr(
        api, "DETECTIONS_FILE",
        tmp_path / "detections.json"
    )

    data = {
        "animal": "deer",
        "zone": "Zone B",
        "confidence": 0.95,
        "risk": 65,
        "cropRisk": 65,
        "lifeRisk": 15
    }

    client.post("/detections", json=data)

    response = client.get("/detections")

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["animal"] == "deer"
