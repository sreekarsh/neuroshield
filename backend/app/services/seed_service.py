"""Startup database initialization and seed helper using real ML artifacts."""
from __future__ import annotations

import pandas as pd
from sqlalchemy.orm import Session

from app.agents.pipeline import run_threat_investigation
from app.core.config import settings
from app.core.security import hash_password, utcnow
from app.ml.inference import ModelArtifactMissingError, inference_service
from app.models.entities import (
    AuditLog,
    ModelMetric,
    NetworkFlow,
    Prediction,
    Threat,
    User,
)


def seed_initial_data(db: Session) -> None:
    """Seed initial admin/demo users, offline model metrics, and sample analyzed flows if DB is empty."""
    # Ensure baseline demo & admin accounts exist for client demonstrations
    if db.query(User).count() == 0:
        db.add_all(
            [
                User(
                    email="admin@neuroshield.org",
                    name="Dr. Elena Vance",
                    hashed_password=hash_password("Admin@12345"),
                    role="admin",
                    status="Active",
                    last_login_at=utcnow(),
                ),
                User(
                    email="demo@neuroshield.test",
                    name="SOC Analyst Demo",
                    hashed_password=hash_password("password123"),
                    role="user",
                    status="Active",
                    last_login_at=utcnow(),
                ),
            ]
        )
        db.flush()

    # Sync ModelMetric rows from offline metrics_summary.json if present
    summary = inference_service.get_metrics_summary()
    if summary and db.query(ModelMetric).count() == 0:
        selected_name = summary.get("model_name", "XGBoost")
        model_version = summary.get("model_version", "1.0.0")
        for comp in summary.get("model_comparison", []):
            mname = comp["model_name"]
            is_sel = mname == selected_name
            for key in ("accuracy", "precision", "recall", "f1_score", "false_positive_rate", "detection_latency_ms"):
                db.add(
                    ModelMetric(
                        model_name=mname,
                        model_version=model_version,
                        metric_name=key,
                        metric_value=float(comp.get(key, 0.0)),
                        is_selected=is_sel,
                        metadata_json={"confusion_matrix": comp.get("confusion_matrix")} if key == "accuracy" else None,
                    )
                )
        db.flush()

    # Seed a small initial set of real ML predictions + investigations from demo_flows.csv
    if db.query(NetworkFlow).count() == 0 and inference_service.is_ready() and settings.DEMO_DATASET_PATH.exists():
        try:
            df = pd.read_csv(settings.DEMO_DATASET_PATH, nrows=12)
            records = df.to_dict(orient="records")
            preds = inference_service.predict_batch(records)

            investigated_count = 0
            for raw_flow, pred in zip(records, preds):
                flow = NetworkFlow(
                    source_ip=str(raw_flow.get("source_ip", "10.0.0.10")),
                    destination_ip=str(raw_flow.get("destination_ip", "10.0.4.18")),
                    destination_port=int(raw_flow.get("destination_port", 443)),
                    protocol=str(raw_flow.get("protocol", "TCP")),
                    bytes_sent=int(raw_flow.get("bytes_sent", 0)),
                    bytes_received=int(raw_flow.get("bytes_received", 0)),
                    flow_duration=float(raw_flow.get("flow_duration", 1.0)),
                    active_time=float(raw_flow.get("active_time", 0.5)),
                    idle_time=float(raw_flow.get("idle_time", 0.5)),
                    packet_count=int(raw_flow.get("packet_count", 10)),
                    syn_flag_count=int(raw_flow.get("syn_flag_count", 0)),
                    source="seed",
                    features_json=pred["features"],
                )
                db.add(flow)
                db.flush()

                pred_row = Prediction(
                    flow_id=flow.id,
                    is_malicious=pred["is_malicious"],
                    threat_category=pred["threat_category"],
                    confidence_score=pred["confidence_score"],
                    risk_score=pred["risk_score"],
                    severity=pred["severity"],
                    detection_latency_ms=pred["detection_latency_ms"],
                    model_version=pred["model_version"],
                )
                db.add(pred_row)
                db.flush()

                if pred["is_malicious"]:
                    threat = Threat(
                        prediction_id=pred_row.id,
                        threat_category=pred["threat_category"],
                        source_ip=flow.source_ip,
                        destination_ip=flow.destination_ip,
                        risk_score=pred["risk_score"],
                        severity=pred["severity"],
                        investigation_status="pending",
                        status="Monitoring",
                    )
                    db.add(threat)
                    db.flush()
                    if investigated_count < 2:
                        run_threat_investigation(db, threat)
                        investigated_count += 1

            db.add(
                AuditLog(
                    actor_email="system",
                    action="system.seed",
                    resource_type="database",
                    details_json={"seeded_flows": len(records)},
                )
            )
        except ModelArtifactMissingError:
            pass

    db.commit()
