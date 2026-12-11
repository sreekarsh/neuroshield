"""Integration tests for NeuroShield FastAPI backend."""
from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_DB_PATH = BACKEND_DIR / "test_neuroshield.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("ALLOW_REGISTRATION", "true")

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import pytest
from fastapi.testclient import TestClient

from app.core.database import engine  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


def _auth_header(client: TestClient) -> dict:
    res = client.post(
        "/api/auth/login",
        json={"email": "demo@neuroshield.test", "password": "password123"},
    )
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_metrics(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "healthy"
    assert body["model_ready"] is True

    m = client.get("/api/models/metrics")
    assert m.status_code == 200
    assert "selected_metrics" in m.json()


def test_register_duplicate_and_me(client: TestClient):
    r = client.post(
        "/api/auth/register",
        json={"email": "pytest.analyst@neuroshield.org", "password": "Password123!"},
    )
    assert r.status_code == 200
    token = r.json()["access_token"]

    dup = client.post(
        "/api/auth/register",
        json={"email": "pytest.analyst@neuroshield.org", "password": "AnotherPassword123!"},
    )
    assert dup.status_code == 400

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "pytest.analyst@neuroshield.org"


def test_predict_explain_investigate_respond_report_flow(client: TestClient):
    headers = _auth_header(client)

    # 1. Real ML prediction on DoS-like flow
    pred_res = client.post(
        "/api/predict",
        headers=headers,
        json={
            "source_ip": "185.220.101.99",
            "destination_ip": "10.0.4.18",
            "destination_port": 80,
            "protocol": "TCP",
            "bytes_sent": 65000,
            "bytes_received": 900,
            "flow_duration": 42.0,
            "active_time": 38.0,
            "idle_time": 4.0,
            "packet_count": 780,
            "syn_flag_count": 190,
        },
    )
    assert pred_res.status_code == 200, pred_res.text
    pred = pred_res.json()
    assert pred["is_malicious"] is True
    assert pred["threat_id"] is not None

    # 2. On-demand SHAP explanation
    exp_res = client.get(f"/api/explanations/{pred['prediction_id']}", headers=headers)
    assert exp_res.status_code == 200, exp_res.text
    exp = exp_res.json()
    assert len(exp["top_features"]) > 0

    # 3. Run 7-agent LangGraph investigation
    inv_post = client.post(f"/api/investigations/{pred['threat_id']}", headers=headers)
    assert inv_post.status_code == 200, inv_post.text
    inv_id = inv_post.json()["investigation_id"]

    inv_get = client.get(f"/api/investigations/{inv_id}", headers=headers)
    assert inv_get.status_code == 200, inv_get.text
    inv_data = inv_get.json()
    assert len(inv_data["agents"]) == 7
    assert inv_data["status"] == "completed"

    # 4. Human approval required before simulation
    sim_blocked = client.post(f"/api/responses/{pred['threat_id']}/simulate", headers=headers)
    assert sim_blocked.status_code == 400

    app_res = client.post(f"/api/responses/{pred['threat_id']}/approve", headers=headers)
    assert app_res.status_code == 200
    action_id = app_res.json()["action_id"]

    sim_ok = client.post(f"/api/responses/{action_id}/simulate", headers=headers)
    assert sim_ok.status_code == 200
    assert "SIMULATION ONLY" in sim_ok.json()["result"]

    # 5. Generate and download PDF + CSV reports
    rep_res = client.post(
        "/api/reports/generate",
        headers=headers,
        json={"report_type": "pdf", "threat_id": pred["threat_id"]},
    )
    assert rep_res.status_code == 200
    dl = client.get(rep_res.json()["download_url"], headers=headers)
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF")

    csv_res = client.post(
        "/api/reports/generate",
        headers=headers,
        json={"report_type": "csv", "threat_id": pred["threat_id"]},
    )
    assert csv_res.status_code == 200
    csv_dl = client.get(csv_res.json()["download_url"], headers=headers)
    assert csv_dl.status_code == 200
    assert b"Threat ID" in csv_dl.content


def test_profile_and_api_keys(client: TestClient):
    headers = _auth_header(client)

    upd = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"name": "Lead SOC Analyst", "avatar_url": "https://example.com/avatar.png"},
    )
    assert upd.status_code == 200
    assert upd.json()["name"] == "Lead SOC Analyst"
    assert upd.json()["avatar_url"] == "https://example.com/avatar.png"

    key_res = client.post("/api/profile/api-keys", headers=headers, json={"label": "Pytest Key"})
    assert key_res.status_code == 200
    key_id = key_res.json()["id"]
    assert key_res.json()["secret_key"].startswith("ns_live_")

    listed = client.get("/api/profile/api-keys", headers=headers)
    assert listed.status_code == 200
    assert any(k["id"] == key_id for k in listed.json())

    revoked = client.delete(f"/api/profile/api-keys/{key_id}", headers=headers)
    assert revoked.status_code == 200
    assert revoked.json()["revoked"] is True
