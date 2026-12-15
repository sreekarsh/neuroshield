"""Complete REST API router for NeuroShield."""
from __future__ import annotations

import io
import uuid
from datetime import timedelta
from typing import Any, Dict, List, Optional

import pandas as pd
from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.agents.pipeline import run_threat_investigation
from app.core.config import settings
from app.core.database import IS_SQLITE, get_db
from app.core.security import (
    create_access_token,
    enforce_rate_limit,
    get_current_user,
    hash_password,
    require_admin,
    sanitize_untrusted_text,
    utcnow,
    verify_password,
)
from app.ml.explainer import shap_service
from app.ml.features import map_cicids_dataframe
from app.ml.inference import ModelArtifactMissingError, inference_service
from app.models.entities import (
    AgentResult,
    ApiKey,
    AuditLog,
    Incident,
    Investigation,
    ModelMetric,
    NetworkFlow,
    Prediction,
    Report,
    ResponseAction,
    ShapExplanation,
    Threat,
    User,
)
from app.schemas.api import (
    ApiKeyCreateRequest,
    BatchPredictRequest,
    GoogleLoginRequest,
    NetworkFlowCreate,
    PasswordChangeRequest,
    ProfileUpdateRequest,
    ReportGenerateRequest,
    ResponseActionRequest,
    UserCreate,
    UserLogin,
    UserRead,
    UserRoleUpdate,
)
from app.services.report_service import generate_csv_bytes, generate_pdf_bytes

router = APIRouter(prefix="/api", dependencies=[Depends(enforce_rate_limit)])


def _audit(
    db: Session,
    actor_email: str,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    user_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    db.add(
        AuditLog(
            user_id=user_id,
            actor_email=actor_email,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details_json=details,
        )
    )


def _persist_flow_prediction(
    db: Session,
    flow_payload: Dict[str, Any],
    pred_result: Dict[str, Any],
    source: str = "manual",
) -> Dict[str, Any]:
    src_ip = sanitize_untrusted_text(flow_payload.get("source_ip", "0.0.0.0"), 64)
    dst_ip = sanitize_untrusted_text(flow_payload.get("destination_ip", "0.0.0.0"), 64)
    protocol = sanitize_untrusted_text(flow_payload.get("protocol", "TCP"), 24).upper() or "TCP"

    bytes_sent = int(flow_payload.get("bytes_sent") if flow_payload.get("bytes_sent") is not None else (flow_payload.get("src_bytes") or 0))
    bytes_recv = int(flow_payload.get("bytes_received") if flow_payload.get("bytes_received") is not None else (flow_payload.get("dst_bytes") or 0))

    flow = NetworkFlow(
        source_ip=src_ip,
        destination_ip=dst_ip,
        destination_port=int(flow_payload.get("destination_port") or 443),
        protocol=protocol,
        bytes_sent=max(0, bytes_sent),
        bytes_received=max(0, bytes_recv),
        flow_duration=max(0.0, float(flow_payload.get("flow_duration") or 0.0)),
        active_time=max(0.0, float(flow_payload.get("active_time") or 0.0)),
        idle_time=max(0.0, float(flow_payload.get("idle_time") or 0.0)),
        packet_count=max(1, int(flow_payload.get("packet_count") or 10)),
        syn_flag_count=max(0, int(flow_payload.get("syn_flag_count") or 0)),
        source=source,
        features_json=pred_result["features"],
    )
    db.add(flow)
    db.flush()

    pred_row = Prediction(
        flow_id=flow.id,
        is_malicious=pred_result["is_malicious"],
        threat_category=pred_result["threat_category"],
        confidence_score=pred_result["confidence_score"],
        risk_score=pred_result["risk_score"],
        severity=pred_result["severity"],
        detection_latency_ms=pred_result["detection_latency_ms"],
        model_version=pred_result["model_version"],
    )
    db.add(pred_row)
    db.flush()

    threat_id: Optional[str] = None
    if pred_result["is_malicious"]:
        threat = Threat(
            prediction_id=pred_row.id,
            threat_category=pred_result["threat_category"],
            source_ip=src_ip,
            destination_ip=dst_ip,
            risk_score=pred_result["risk_score"],
            severity=pred_result["severity"],
            investigation_status="pending",
            status="Monitoring",
        )
        db.add(threat)
        db.flush()
        threat_id = threat.id

    return {
        "prediction_id": pred_row.id,
        "flow_id": flow.id,
        "threat_id": threat_id,
        "source_ip": src_ip,
        "destination_ip": dst_ip,
        "protocol": protocol,
        "is_malicious": pred_result["is_malicious"],
        "threat_category": pred_result["threat_category"],
        "confidence_score": pred_result["confidence_score"],
        "detection_latency": pred_result["detection_latency_ms"],
        "detection_latency_ms": pred_result["detection_latency_ms"],
        "risk_score": pred_result["risk_score"],
        "severity": pred_result["severity"],
        "model_version": pred_result["model_version"],
        "created_at": pred_row.created_at.isoformat() if pred_row.created_at else utcnow().isoformat(),
    }


# ============================================================================
# Health & Configuration
# ============================================================================

@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(func.now())
    except Exception:
        db_ok = False
    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "error",
        "database_backend": "SQLite" if IS_SQLITE else "PostgreSQL",
        "model_ready": inference_service.is_ready(),
        "registration_enabled": settings.ALLOW_REGISTRATION,
        "timestamp": utcnow().isoformat(),
    }


# ============================================================================
# Authentication & Users
# ============================================================================

@router.post("/auth/register", response_model=dict)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    if not settings.ALLOW_REGISTRATION:
        raise HTTPException(status_code=403, detail="Registration is disabled for this demonstration environment")

    email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    is_first = db.query(User).count() == 0
    role = "admin" if is_first else "user"
    user = User(
        email=email,
        name=(payload.name or email.split("@")[0]).strip()[:120],
        hashed_password=hash_password(payload.password),
        role=role,
        status="Active",
        last_login_at=utcnow(),
    )
    db.add(user)
    db.flush()
    _audit(db, email, "auth.register", "user", user.id, user.id, {"role": role})
    db.commit()

    token = create_access_token(data={"sub": user.id, "user_id": user.id, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user_email": user.email,
        "role": user.role,
    }


@router.post("/auth/login", response_model=dict)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if user.status != "Active":
        raise HTTPException(status_code=403, detail="Account is suspended")

    user.last_login_at = utcnow()
    _audit(db, user.email, "auth.login", "user", user.id, user.id)
    db.commit()

    token = create_access_token(data={"sub": user.id, "user_id": user.id, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user_email": user.email,
        "role": user.role,
    }


@router.post("/auth/google/login", response_model=dict)
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    if payload.idToken:
        try:
            from google.auth.transport import requests as google_requests
            from google.oauth2 import id_token

            idinfo = id_token.verify_oauth2_token(
                payload.idToken,
                google_requests.Request(),
                settings.GOOGLE_CLIENT_ID,
            )
            email = str(idinfo.get("email", "")).strip().lower()
            if not email or not idinfo.get("email_verified", False):
                raise HTTPException(status_code=401, detail="Google account email is not verified")
            name = str(idinfo.get("name") or email.split("@")[0])[:120]
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=401, detail="Invalid Google token")
    elif payload.accessToken:
        try:
            import json as _json
            import urllib.request as _urllib_req

            req = _urllib_req.Request(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {payload.accessToken}"},
            )
            with _urllib_req.urlopen(req, timeout=10) as resp:
                userinfo = _json.loads(resp.read().decode("utf-8"))
            email = str(userinfo.get("email", "")).strip().lower()
            if not email or not userinfo.get("email_verified", False):
                raise HTTPException(status_code=401, detail="Google account email is not verified")
            name = str(userinfo.get("name") or email.split("@")[0])[:120]
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=401, detail="Invalid Google token")
    elif payload.demo_mode and settings.DEMO_MODE:
        email = "demo@neuroshield.test"
        name = "SOC Analyst Demo"
    else:
        raise HTTPException(status_code=400, detail="Google ID token is required")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            name=name,
            hashed_password=hash_password(uuid.uuid4().hex),
            role="user",
            status="Active",
            last_login_at=utcnow(),
        )
        db.add(user)
        db.flush()
    else:
        user.last_login_at = utcnow()

    _audit(db, user.email, "auth.google_login", "user", user.id, user.id)
    db.commit()

    token = create_access_token(data={"sub": user.id, "user_id": user.id, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user_email": user.email,
        "role": user.role,
    }


@router.get("/auth/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)):
    return UserRead(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        avatar_url=current_user.avatar_url,
        role=current_user.role,
        status=current_user.status,
        last_login_at=current_user.last_login_at.isoformat() if current_user.last_login_at else None,
        created_at=current_user.created_at.isoformat(),
    )


@router.patch("/auth/me", response_model=UserRead)
def update_current_user_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        current_user.name = sanitize_untrusted_text(payload.name, 120)
    if "avatar_url" in payload.model_fields_set:
        raw_avatar = (payload.avatar_url or "").strip()
        if not raw_avatar:
            current_user.avatar_url = None
        elif raw_avatar.startswith(("data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,", "data:image/svg+xml;", "https://")):
            current_user.avatar_url = raw_avatar
        else:
            raise HTTPException(status_code=400, detail="Unsupported avatar image format")

    _audit(db, current_user.email, "profile.update", "user", current_user.id, current_user.id)
    db.commit()
    db.refresh(current_user)
    return UserRead(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        avatar_url=current_user.avatar_url,
        role=current_user.role,
        status=current_user.status,
        last_login_at=current_user.last_login_at.isoformat() if current_user.last_login_at else None,
        created_at=current_user.created_at.isoformat(),
    )


@router.get("/users/me/settings")
def get_user_settings(current_user: User = Depends(get_current_user)):
    return {"preferences": dict(current_user.preferences_json or {})}


@router.put("/users/me/settings")
def update_user_settings(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    incoming = payload.get("preferences") if isinstance(payload.get("preferences"), dict) else payload
    if not isinstance(incoming, dict):
        raise HTTPException(status_code=400, detail="Invalid preferences payload")
    merged = dict(current_user.preferences_json or {})
    merged.update(incoming)
    current_user.preferences_json = merged
    _audit(db, current_user.email, "settings.update", "user", current_user.id, current_user.id)
    db.commit()
    db.refresh(current_user)
    return {"preferences": dict(current_user.preferences_json or {})}


@router.get("/users/me/export")
def export_user_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vault_rows = (
        db.query(SimulationVault)
        .filter(SimulationVault.user_id == current_user.id)
        .order_by(SimulationVault.created_at.desc())
        .all()
    )
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": {
            "id": current_user.id,
            "email": current_user.email,
            "name": current_user.name,
            "role": current_user.role,
            "status": current_user.status,
            "created_at": current_user.created_at.isoformat(),
        },
        "preferences": dict(current_user.preferences_json or {}),
        "vault_snapshots": [
            {
                "id": v.id,
                "name": v.name,
                "total_flows": v.total_flows,
                "malicious_flows": v.malicious_flows,
                "avg_latency_ms": v.avg_latency_ms,
                "sha256_hash": v.sha256_hash,
                "created_at": v.created_at.isoformat(),
            }
            for v in vault_rows
        ],
    }


@router.delete("/users/me")
def delete_current_user(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    password = str(payload.get("password") or "")
    if not password or not verify_password(password, current_user.hashed_password):
        raise HTTPException(status_code=403, detail="Invalid password confirmation")
    _audit(db, current_user.email, "account.delete", "user", current_user.id, current_user.id)
    db.delete(current_user)
    db.commit()
    return {"status": "deleted"}


@router.post("/auth/change-password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = hash_password(payload.new_password)
    _audit(db, current_user.email, "auth.password_change", "user", current_user.id, current_user.id)
    db.commit()
    return {"message": "Password updated successfully"}


@router.get("/profile/api-keys")
def list_api_keys(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    keys = (
        db.query(ApiKey)
        .filter(ApiKey.user_id == current_user.id)
        .order_by(ApiKey.created_at.desc())
        .all()
    )
    return [
        {
            "id": k.id,
            "label": k.label,
            "masked": f"{k.key_prefix}••••••••",
            "created_at": k.created_at.isoformat() if k.created_at else "",
            "last_used_at": k.last_used_at.isoformat() if k.last_used_at else None,
        }
        for k in keys
    ]


@router.post("/profile/api-keys")
def create_api_key(
    payload: ApiKeyCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import hashlib
    import secrets

    raw_secret = f"ns_live_{secrets.token_hex(16)}"
    prefix = raw_secret[:12]
    key_hash = hashlib.sha256(raw_secret.encode("utf-8")).hexdigest()

    row = ApiKey(
        user_id=current_user.id,
        label=sanitize_untrusted_text(payload.label, 80),
        key_prefix=prefix,
        key_hash=key_hash,
    )
    db.add(row)
    db.flush()
    _audit(db, current_user.email, "api_key.create", "api_key", row.id, current_user.id, {"label": row.label})
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "label": row.label,
        "masked": f"{row.key_prefix}••••••••",
        "secret_key": raw_secret,
        "created_at": row.created_at.isoformat() if row.created_at else "",
    }


@router.delete("/profile/api-keys/{key_id}")
def revoke_api_key(
    key_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="API key not found")
    db.delete(row)
    _audit(db, current_user.email, "api_key.revoke", "api_key", key_id, current_user.id)
    db.commit()
    return {"revoked": True, "id": key_id}


@router.get("/users")
def list_users(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "name": u.name,
            "avatar_url": u.avatar_url,
            "role": u.role,
            "status": u.status,
            "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.patch("/users/{user_id}")
def update_user_role(
    user_id: str,
    payload: UserRoleUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.role = payload.role
    if payload.status:
        target.status = payload.status
    _audit(
        db,
        admin_user.email,
        "user.role_update",
        "user",
        target.id,
        admin_user.id,
        {"role": target.role, "status": target.status},
    )
    db.commit()
    return {"id": target.id, "role": target.role, "status": target.status}


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": l.id,
            "actor_email": l.actor_email,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "details": l.details_json,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


# ============================================================================
# Dashboard & Metrics
# ============================================================================

@router.get("/dashboard")
def get_dashboard_metrics(
    range_key: str = Query(default="24h", pattern="^(24h|7d|30d)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    total_events = db.query(Prediction).count()
    malicious_events = db.query(Prediction).filter(Prediction.is_malicious.is_(True)).count()
    normal_events = total_events - malicious_events

    active_incidents = (
        db.query(Threat)
        .filter(Threat.status.in_(["Monitoring", "Investigating"]))
        .count()
    )
    critical_threats = db.query(Threat).filter(Threat.severity == "Critical").count()
    resolved_incidents = (
        db.query(Threat)
        .filter(Threat.status.in_(["Blocked", "Resolved"]))
        .count()
    )

    avg_latency_raw = db.query(func.avg(Prediction.detection_latency_ms)).scalar()
    avg_latency = round(float(avg_latency_raw), 3) if avg_latency_raw is not None else 0.0

    # Threat category breakdown
    cat_rows = (
        db.query(Threat.threat_category, func.count(Threat.id))
        .group_by(Threat.threat_category)
        .all()
    )
    threat_distribution = [{"name": cat, "count": cnt} for cat, cnt in cat_rows]

    # Severity breakdown
    sev_rows = (
        db.query(Threat.severity, func.count(Threat.id))
        .group_by(Threat.severity)
        .all()
    )
    severity_distribution = [{"name": sev, "count": cnt} for sev, cnt in sev_rows]

    # Activity series grouped over recent predictions
    recent_preds = (
        db.query(Prediction)
        .order_by(Prediction.created_at.asc())
        .limit(200)
        .all()
    )
    buckets: Dict[str, Dict[str, Any]] = {}
    for p in recent_preds:
        label = p.created_at.strftime("%H:%M") if p.created_at else "Now"
        if label not in buckets:
            buckets[label] = {"label": label, "normal": 0, "malicious": 0}
        if p.is_malicious:
            buckets[label]["malicious"] += 1
        else:
            buckets[label]["normal"] += 1

    recent_threats = (
        db.query(Threat, Prediction)
        .join(Prediction, Threat.prediction_id == Prediction.id)
        .order_by(Threat.created_at.desc())
        .limit(15)
        .all()
    )

    summary = inference_service.get_metrics_summary()
    sel = summary.get("selected_metrics", {})

    return {
        "range": range_key,
        "total_events": total_events,
        "normal_events": normal_events,
        "malicious_events": malicious_events,
        "active_incidents": active_incidents,
        "critical_threats": critical_threats,
        "resolved_incidents": resolved_incidents,
        "avg_detection_latency": avg_latency,
        "model_performance": {
            "model_name": summary.get("model_name", "Not trained"),
            "model_version": summary.get("model_version", "N/A"),
            "accuracy": sel.get("accuracy"),
            "f1_score": sel.get("f1_score"),
            "false_positive_rate": sel.get("false_positive_rate"),
        },
        "threat_distribution": threat_distribution,
        "severity_distribution": severity_distribution,
        "activity_series": list(buckets.values()),
        "recent_threats": [
            {
                "id": t.id,
                "prediction_id": t.prediction_id,
                "source_ip": t.source_ip,
                "destination_ip": t.destination_ip,
                "threat_category": t.threat_category,
                "severity": t.severity,
                "risk_score": t.risk_score,
                "confidence_score": round(p.confidence_score, 4),
                "investigation_status": t.investigation_status,
                "status": t.status,
                "created_at": t.created_at.isoformat() if t.created_at else "",
            }
            for t, p in recent_threats
        ],
    }


@router.get("/models/metrics")
def get_model_metrics(db: Session = Depends(get_db)):
    summary = inference_service.get_metrics_summary()
    if summary:
        return summary

    rows = db.query(ModelMetric).all()
    return {
        "model_name": "Unavailable",
        "model_version": "N/A",
        "selected_metrics": {r.metric_name: r.metric_value for r in rows if r.is_selected},
        "model_comparison": [],
        "global_shap": [],
        "framework_comparison": [],
    }


# ============================================================================
# Detection, CSV Upload, Replay & Prediction
# ============================================================================

@router.post("/datasets/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    analyze: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed")

    raw_bytes = await file.read()
    if len(raw_bytes) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"CSV exceeds {settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB free-tier upload limit",
        )

    try:
        text = raw_bytes.decode("utf-8", errors="replace")
        # Read in chunks to bound peak RAM on Render 512MB tier
        preview_rows: List[Dict[str, Any]] = []
        mapped_frames: List[pd.DataFrame] = []
        raw_frames: List[pd.DataFrame] = []
        total_rows = 0

        for chunk in pd.read_csv(io.StringIO(text), chunksize=settings.CSV_CHUNK_SIZE):
            total_rows += len(chunk)
            if not preview_rows:
                preview_rows = chunk.head(8).fillna("").to_dict(orient="records")
            if len(raw_frames) * settings.CSV_CHUNK_SIZE < settings.MAX_BATCH_SIZE:
                raw_frames.append(chunk)
                mapped_frames.append(map_cicids_dataframe(chunk))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid CSV format: {exc}")

    if total_rows == 0:
        raise HTTPException(status_code=400, detail="CSV file contains no data rows")

    predictions_out: List[Dict[str, Any]] = []
    if analyze:
        if not inference_service.is_ready():
            raise HTTPException(
                status_code=503,
                detail="Trained ML model artifact not found. Run `python training/train_model.py` first.",
            )
        combined_raw = pd.concat(raw_frames, ignore_index=True).head(settings.MAX_BATCH_SIZE)
        raw_records = combined_raw.fillna(0).to_dict(orient="records")
        pred_results = inference_service.predict_batch(raw_records)
        for raw_rec, pred_res in zip(raw_records, pred_results):
            predictions_out.append(_persist_flow_prediction(db, raw_rec, pred_res, source="csv"))

    _audit(
        db,
        current_user.email,
        "dataset.upload",
        "dataset",
        sanitize_untrusted_text(file.filename, 80),
        current_user.id,
        {"rows": total_rows, "analyzed": len(predictions_out)},
    )
    db.commit()

    return {
        "filename": sanitize_untrusted_text(file.filename, 120),
        "rows": total_rows,
        "analyzed_count": len(predictions_out),
        "batch_limit": settings.MAX_BATCH_SIZE,
        "status": "analyzed" if analyze else "validated",
        "preview": preview_rows,
        "predictions": predictions_out,
    }


@router.post("/datasets/replay")
def replay_dataset_step(
    offset: int = Query(default=0, ge=0),
    count: int = Query(default=3, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Simulated real-time monitoring via bounded dataset replay."""
    if not settings.DEMO_DATASET_PATH.exists():
        raise HTTPException(status_code=404, detail="Demo replay dataset missing in backend/artifacts/demo_flows.csv")

    try:
        df = pd.read_csv(settings.DEMO_DATASET_PATH)
        total = len(df)
        if total == 0:
            raise HTTPException(status_code=404, detail="Replay dataset is empty")
        indices = [(offset + i) % total for i in range(count)]
        batch_df = df.iloc[indices]
        raw_records = batch_df.fillna(0).to_dict(orient="records")
        pred_results = inference_service.predict_batch(raw_records)
    except ModelArtifactMissingError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    events = [_persist_flow_prediction(db, r, p, source="replay") for r, p in zip(raw_records, pred_results)]
    db.commit()

    return {
        "simulation_mode": "Dataset Replay",
        "next_offset": (offset + count) % total,
        "dataset_size": total,
        "events": events,
    }


@router.post("/predict")
def predict_flow(
    flow: NetworkFlowCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        flow_dict = flow.model_dump()
        pred_result = inference_service.predict_single(flow_dict)
    except ModelArtifactMissingError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    result = _persist_flow_prediction(db, flow_dict, pred_result, source=flow.source or "manual")
    _audit(db, current_user.email, "ml.predict", "prediction", result["prediction_id"], current_user.id)
    db.commit()
    return result


@router.post("/predict/batch")
def predict_batch(
    payload: BatchPredictRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        flow_dicts = [f.model_dump() for f in payload.flows]
        pred_results = inference_service.predict_batch(flow_dicts)
    except ModelArtifactMissingError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    results = [_persist_flow_prediction(db, f, p, source="batch") for f, p in zip(flow_dicts, pred_results)]
    _audit(
        db,
        current_user.email,
        "ml.predict_batch",
        "prediction",
        None,
        current_user.id,
        {"count": len(results)},
    )
    db.commit()
    return {"count": len(results), "predictions": results}


@router.get("/predictions")
def list_predictions(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Prediction, NetworkFlow, Threat)
        .join(NetworkFlow, Prediction.flow_id == NetworkFlow.id)
        .outerjoin(Threat, Threat.prediction_id == Prediction.id)
        .order_by(Prediction.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "prediction_id": p.id,
            "flow_id": f.id,
            "threat_id": t.id if t else None,
            "source_ip": f.source_ip,
            "destination_ip": f.destination_ip,
            "destination_port": f.destination_port,
            "protocol": f.protocol,
            "is_malicious": p.is_malicious,
            "threat_category": p.threat_category,
            "confidence_score": p.confidence_score,
            "risk_score": p.risk_score,
            "severity": p.severity,
            "detection_latency_ms": p.detection_latency_ms,
            "model_version": p.model_version,
            "created_at": p.created_at.isoformat() if p.created_at else "",
        }
        for p, f, t in rows
    ]


# ============================================================================
# Threats & Explanations
# ============================================================================

@router.get("/threats")
def list_threats(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    severity: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    days: Optional[int] = Query(default=None, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Threat, Prediction, NetworkFlow).join(
        Prediction, Threat.prediction_id == Prediction.id
    ).join(NetworkFlow, Prediction.flow_id == NetworkFlow.id)

    if severity and severity.lower() != "all":
        query = query.filter(Threat.severity == severity)
    if category and category.lower() != "all":
        query = query.filter(Threat.threat_category == category)
    if status and status.lower() != "all":
        query = query.filter(
            (Threat.investigation_status == status) | (Threat.status == status)
        )
    if days is not None:
        cutoff = utcnow() - timedelta(days=days)
        query = query.filter(Threat.created_at >= cutoff)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (Threat.source_ip.ilike(term))
            | (Threat.destination_ip.ilike(term))
            | (Threat.threat_category.ilike(term))
            | (Threat.id.ilike(term))
        )

    total = query.count()
    items = (
        query.order_by(Threat.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [
            {
                "id": t.id,
                "prediction_id": t.prediction_id,
                "threat_category": t.threat_category,
                "source_ip": t.source_ip,
                "destination_ip": t.destination_ip,
                "destination_port": f.destination_port,
                "protocol": f.protocol,
                "risk_score": t.risk_score,
                "confidence_score": p.confidence_score,
                "severity": t.severity,
                "investigation_status": t.investigation_status,
                "status": t.status,
                "created_at": t.created_at.isoformat() if t.created_at else "",
            }
            for t, p, f in items
        ],
    }


@router.get("/threats/{threat_id}")
def get_threat(
    threat_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    threat = db.query(Threat).filter(Threat.id == threat_id).first()
    if not threat:
        raise HTTPException(status_code=404, detail="Threat not found")

    pred = db.query(Prediction).filter(Prediction.id == threat.prediction_id).first()
    flow = db.query(NetworkFlow).filter(NetworkFlow.id == pred.flow_id).first() if pred else None
    inv = (
        db.query(Investigation)
        .filter(Investigation.threat_id == threat.id)
        .order_by(Investigation.created_at.desc())
        .first()
    )
    actions = db.query(ResponseAction).filter(ResponseAction.threat_id == threat.id).all()

    return {
        "id": threat.id,
        "prediction_id": threat.prediction_id,
        "threat_category": threat.threat_category,
        "source_ip": threat.source_ip,
        "destination_ip": threat.destination_ip,
        "risk_score": threat.risk_score,
        "severity": threat.severity,
        "investigation_status": threat.investigation_status,
        "status": threat.status,
        "created_at": threat.created_at.isoformat() if threat.created_at else "",
        "prediction": {
            "confidence_score": pred.confidence_score,
            "detection_latency_ms": pred.detection_latency_ms,
            "model_version": pred.model_version,
            "is_malicious": pred.is_malicious,
        } if pred else None,
        "flow": {
            "source_ip": flow.source_ip,
            "destination_ip": flow.destination_ip,
            "destination_port": flow.destination_port,
            "protocol": flow.protocol,
            "bytes_sent": flow.bytes_sent,
            "bytes_received": flow.bytes_received,
            "flow_duration": flow.flow_duration,
            "packet_count": flow.packet_count,
            "syn_flag_count": flow.syn_flag_count,
        } if flow else None,
        "latest_investigation_id": inv.id if inv else None,
        "response_actions": [
            {
                "id": a.id,
                "action_type": a.action_type,
                "status": a.status,
                "rationale": a.rationale,
                "simulation_result": a.simulation_result,
            }
            for a in actions
        ],
    }


@router.get("/explanations/global")
def get_global_explanation(current_user: User = Depends(get_current_user)):
    return {
        "global_shap": shap_service.get_global_summary(),
        "source": "offline-computed",
    }


@router.get("/explanations/{target_id}")
def get_explanation(
    target_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Compute or retrieve on-demand SHAP explanation by prediction_id or threat_id."""
    pred = db.query(Prediction).filter(Prediction.id == target_id).first()
    if not pred:
        threat = db.query(Threat).filter(Threat.id == target_id).first()
        if threat:
            pred = db.query(Prediction).filter(Prediction.id == threat.prediction_id).first()
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction or threat not found")

    existing = db.query(ShapExplanation).filter(ShapExplanation.prediction_id == pred.id).first()
    if existing:
        return {
            "prediction_id": pred.id,
            "threat_category": pred.threat_category,
            "confidence_score": pred.confidence_score,
            "explainer_type": existing.explainer_type,
            "base_value": existing.base_value,
            "predicted_score": existing.predicted_score,
            "feature_values": existing.feature_values_json,
            "shap_values": existing.shap_values_json,
            "top_features": existing.top_features_json,
            "cached": True,
        }

    flow = db.query(NetworkFlow).filter(NetworkFlow.id == pred.flow_id).first()
    if not flow:
        raise HTTPException(status_code=404, detail="Flow data missing for prediction")

    try:
        exp = shap_service.explain_flow(
            {
                "destination_port": flow.destination_port,
                "protocol": flow.protocol,
                "bytes_sent": flow.bytes_sent,
                "bytes_received": flow.bytes_received,
                "flow_duration": flow.flow_duration,
                "active_time": flow.active_time,
                "idle_time": flow.idle_time,
                "packet_count": flow.packet_count,
                "syn_flag_count": flow.syn_flag_count,
            },
            target_category=pred.threat_category,
        )
    except ModelArtifactMissingError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    row = ShapExplanation(
        prediction_id=pred.id,
        base_value=exp["base_value"],
        predicted_score=exp["predicted_score"],
        feature_values_json=exp["feature_values"],
        shap_values_json=exp["shap_values"],
        top_features_json=exp["top_features"],
        explainer_type=exp["explainer_type"],
    )
    db.add(row)
    db.commit()

    return {
        "prediction_id": pred.id,
        "threat_category": pred.threat_category,
        "confidence_score": pred.confidence_score,
        "cached": False,
        **exp,
    }


# ============================================================================
# Multi-Agent Investigation & Agent Status
# ============================================================================

@router.post("/investigations/{threat_id}")
def trigger_investigation(
    threat_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    threat = db.query(Threat).filter(Threat.id == threat_id).first()
    if not threat:
        raise HTTPException(status_code=404, detail="Threat not found")

    try:
        investigation = run_threat_investigation(db, threat)
    except RuntimeError as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except ModelArtifactMissingError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    _audit(db, current_user.email, "investigation.run", "investigation", investigation.id, current_user.id)
    db.commit()

    return {
        "investigation_id": investigation.id,
        "threat_id": threat.id,
        "status": investigation.status,
        "llm_provider": investigation.llm_provider,
        "total_latency_ms": investigation.total_latency_ms,
    }


@router.get("/investigations/{lookup_id}")
def get_investigation(
    lookup_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inv = db.query(Investigation).filter(Investigation.id == lookup_id).first()
    if not inv:
        inv = (
            db.query(Investigation)
            .filter(Investigation.threat_id == lookup_id)
            .order_by(Investigation.created_at.desc())
            .first()
        )
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found for this ID")

    agents = (
        db.query(AgentResult)
        .filter(AgentResult.investigation_id == inv.id)
        .order_by(AgentResult.step_order.asc())
        .all()
    )
    threat = db.query(Threat).filter(Threat.id == inv.threat_id).first()

    return {
        "id": inv.id,
        "threat_id": inv.threat_id,
        "status": inv.status,
        "summary": inv.summary,
        "llm_provider": inv.llm_provider,
        "findings": inv.findings_json,
        "recommendations": inv.recommendations_json,
        "timeline": inv.timeline_json,
        "total_latency_ms": inv.total_latency_ms,
        "created_at": inv.created_at.isoformat() if inv.created_at else "",
        "threat": {
            "id": threat.id,
            "threat_category": threat.threat_category,
            "source_ip": threat.source_ip,
            "destination_ip": threat.destination_ip,
            "severity": threat.severity,
            "risk_score": threat.risk_score,
        } if threat else None,
        "agents": [
            {
                "name": a.agent_name,
                "step_order": a.step_order,
                "status": a.status,
                "execution_ms": a.execution_ms,
                "output": a.output_json,
                "error": a.error_message,
            }
            for a in agents
        ],
    }


@router.get("/agents/status")
def get_agents_status(db: Session = Depends(get_db)):
    agent_names = [
        "DetectionAgent",
        "ExplainabilityAgent",
        "InvestigationAgent",
        "RiskAssessmentAgent",
        "ThreatIntelAgent",
        "ResponseAgent",
        "SupervisorAgent",
    ]
    latest_rows: List[Dict[str, Any]] = []
    for name in agent_names:
        last = (
            db.query(AgentResult)
            .filter(AgentResult.agent_name == name)
            .order_by(AgentResult.created_at.desc())
            .first()
        )
        latest_rows.append(
            {
                "name": name,
                "status": last.status if last else "idle",
                "execution_ms": last.execution_ms if last else 0.0,
                "last_execution": last.created_at.isoformat() if last and last.created_at else None,
            }
        )
    return {"agents": latest_rows}


# ============================================================================
# Response Center (Controlled Simulation with Human Approval)
# ============================================================================

@router.get("/responses")
def list_responses(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(ResponseAction, Threat).outerjoin(Threat, ResponseAction.threat_id == Threat.id)
    if status_filter and status_filter.lower() != "all":
        query = query.filter(ResponseAction.status == status_filter.lower())
    rows = query.order_by(ResponseAction.created_at.desc()).limit(100).all()

    return [
        {
            "id": a.id,
            "threat_id": a.threat_id,
            "threat_category": t.threat_category if t else "Unknown",
            "source_ip": t.source_ip if t else "",
            "severity": t.severity if t else "Medium",
            "action_type": a.action_type,
            "rationale": a.rationale,
            "status": a.status,
            "approved_by": a.approved_by,
            "rejection_reason": a.rejection_reason,
            "simulation_result": a.simulation_result,
            "is_simulated": a.is_simulated,
            "approval_timestamp": a.approval_timestamp.isoformat() if a.approval_timestamp else None,
            "simulated_at": a.simulated_at.isoformat() if a.simulated_at else None,
            "created_at": a.created_at.isoformat() if a.created_at else "",
        }
        for a, t in rows
    ]


def _resolve_or_create_action(
    db: Session,
    target_id: str,
    action_type: str,
) -> ResponseAction:
    action = db.query(ResponseAction).filter(ResponseAction.id == target_id).first()
    if action:
        return action
    action = (
        db.query(ResponseAction)
        .filter(ResponseAction.threat_id == target_id, ResponseAction.status == "pending")
        .first()
    )
    if action:
        return action
    threat = db.query(Threat).filter(Threat.id == target_id).first()
    if not threat:
        raise HTTPException(status_code=404, detail="Response action or threat not found")
    action = ResponseAction(
        threat_id=threat.id,
        action_type=action_type,
        rationale="Created from SOC Response Center workflow",
        status="pending",
        is_simulated=True,
    )
    db.add(action)
    db.flush()
    return action


@router.post("/responses/{target_id}/approve")
def approve_response(
    target_id: str,
    payload: Optional[ResponseActionRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    action_type = payload.action_type if payload else "ip_restriction"
    action = _resolve_or_create_action(db, target_id, action_type)
    action.status = "approved"
    action.approved_by = current_user.email
    action.approval_timestamp = utcnow()
    _audit(db, current_user.email, "response.approve", "response_action", action.id, current_user.id)
    db.commit()
    return {"status": "approved", "action_id": action.id, "threat_id": action.threat_id}


@router.post("/responses/{target_id}/reject")
def reject_response(
    target_id: str,
    payload: Optional[ResponseActionRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    action_type = payload.action_type if payload else "ip_restriction"
    reason = sanitize_untrusted_text(payload.reason if payload and payload.reason else "Rejected by analyst", 300)
    action = _resolve_or_create_action(db, target_id, action_type)
    action.status = "rejected"
    action.approved_by = current_user.email
    action.rejection_reason = reason
    action.approval_timestamp = utcnow()
    action.simulation_result = f"Rejected by {current_user.email}: {reason}"
    _audit(db, current_user.email, "response.reject", "response_action", action.id, current_user.id, {"reason": reason})
    db.commit()
    return {"status": "rejected", "action_id": action.id, "threat_id": action.threat_id}


@router.post("/responses/{target_id}/simulate")
def simulate_response(
    target_id: str,
    payload: Optional[ResponseActionRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    action = db.query(ResponseAction).filter(ResponseAction.id == target_id).first()
    if not action:
        action = (
            db.query(ResponseAction)
            .filter(ResponseAction.threat_id == target_id, ResponseAction.status == "approved")
            .first()
        )
    if not action:
        raise HTTPException(
            status_code=400,
            detail="Human approval is required before simulating a defensive response.",
        )
    if action.status != "approved":
        raise HTTPException(
            status_code=400,
            detail=f"Action must be approved before simulation (current status: {action.status}).",
        )

    threat = db.query(Threat).filter(Threat.id == action.threat_id).first()
    src_ip = threat.source_ip if threat else "target-host"
    action_label = (payload.action_type if payload else action.action_type).replace("_", " ")

    action.status = "simulated"
    action.simulated_at = utcnow()
    action.simulation_result = (
        f"[SIMULATION ONLY — NO REAL SYSTEM CHANGE] Executed '{action_label}' policy against {src_ip} "
        f"authorized by {current_user.email}."
    )

    if threat:
        threat.status = "Blocked" if action.action_type in {"ip_restriction", "endpoint_isolation", "block_ip"} else "Resolved"
        incident = db.query(Incident).filter(Incident.threat_id == threat.id).first()
        if incident:
            incident.status = "contained"

    _audit(db, current_user.email, "response.simulate", "response_action", action.id, current_user.id)
    db.commit()
    return {
        "status": "simulated",
        "action_id": action.id,
        "result": action.simulation_result,
    }


# ============================================================================
# Reports (PDF & CSV)
# ============================================================================

@router.get("/reports")
def list_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(Report).order_by(Report.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "threat_id": r.threat_id,
            "report_name": r.report_name,
            "report_type": r.report_type,
            "generated_at": r.created_at.isoformat() if r.created_at else "",
            "created_by": r.created_by,
            "download_url": f"/api/reports/{r.id}/download",
        }
        for r in rows
    ]


@router.post("/reports/generate")
def generate_report(
    report_type: Optional[str] = Query(default=None),
    threat_id: Optional[str] = Query(default=None),
    payload: Optional[ReportGenerateRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rtype = (payload.report_type if payload else report_type or "pdf").lower()
    if rtype not in {"pdf", "csv"}:
        raise HTTPException(status_code=400, detail="report_type must be 'pdf' or 'csv'")
    target_threat_id = payload.threat_id if payload and payload.threat_id else threat_id

    stamp = utcnow().strftime("%Y%m%d_%H%M%S")
    report = Report(
        threat_id=target_threat_id,
        report_name=f"neuroshield_report_{stamp}.{rtype}",
        report_type=rtype,
        created_by=current_user.email,
        summary_text="Database-backed NeuroShield threat, SHAP, and 7-agent investigation report.",
    )
    db.add(report)
    db.flush()
    _audit(db, current_user.email, "report.generate", "report", report.id, current_user.id, {"type": rtype})
    db.commit()
    db.refresh(report)

    return {
        "report_id": report.id,
        "report_name": report.report_name,
        "report_type": report.report_type,
        "download_url": f"/api/reports/{report.id}/download",
        "message": f"Report generated ({rtype.upper()})",
    }


@router.get("/reports/{report_id}/download")
def download_report(
    report_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    if report.report_type == "csv":
        content = generate_csv_bytes(db, report)
        media_type = "text/csv; charset=utf-8"
    else:
        content = generate_pdf_bytes(db, report)
        media_type = "application/pdf"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{report.report_name}"'},
    )


@router.post("/dashboard/clear")
def clear_dashboard_telemetry(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Clear persisted simulation/telemetry records while preserving users and model metrics."""
    for model in (
        AgentResult,
        ResponseAction,
        Investigation,
        ShapExplanation,
        Incident,
        Threat,
        Prediction,
        NetworkFlow,
    ):
        db.query(model).delete()
    db.commit()
    return {"status": "cleared"}


@router.post("/support/contact")
def send_support_email(payload: dict, background_tasks: BackgroundTasks):
    """Send Contact Support message to admin Gmail via SMTP in the background."""
    import os
    import smtplib
    from email.message import EmailMessage

    sender_email = str(payload.get("email", "")).strip()
    message_body = str(payload.get("message", "")).strip()
    if not sender_email or not message_body:
        raise HTTPException(status_code=400, detail="Email and message are required")

    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_APP_PASSWORD", "").strip()
    admin_email = os.getenv("SUPPORT_ADMIN_EMAIL", "demoouser.987@gmail.com").strip()

    if not smtp_user or not smtp_pass:
        raise HTTPException(
            status_code=503,
            detail="SMTP_USER and SMTP_APP_PASSWORD must be configured in .env to send emails.",
        )

    def _send():
        msg = EmailMessage()
        msg["Subject"] = f"[NeuroShield Support] Message from {sender_email}"
        msg["From"] = smtp_user
        msg["To"] = admin_email
        msg["Reply-To"] = sender_email
        msg.set_content(f"From: {sender_email}\n\nMessage:\n{message_body}")
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15) as server:
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)

    background_tasks.add_task(_send)
    return {"status": "sent", "to": admin_email}


_RESET_CODES: Dict[str, tuple[str, float]] = {}


@router.post("/auth/forgot-password")
def forgot_password(payload: dict, db: Session = Depends(get_db)):
    """Send a 6-digit password reset code via Gmail SMTP."""
    import os
    import random
    import smtplib
    import time
    from email.message import EmailMessage

    email = str(payload.get("email", "")).strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        return {"status": "ok", "message": "If an account exists, a reset code was sent."}

    code = f"{random.randint(100000, 999999)}"
    _RESET_CODES[email] = (code, time.time() + 600)

    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_APP_PASSWORD", "").strip()
    if smtp_user and smtp_pass:
        msg = EmailMessage()
        msg["Subject"] = "NeuroShield — Password Reset Code"
        msg["From"] = smtp_user
        msg["To"] = email
        msg.set_content(f"Your NeuroShield password reset code is: {code}\n\nThis code expires in 10 minutes.")
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15) as server:
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)

    return {"status": "ok", "message": "If an account exists, a reset code was sent."}


@router.post("/auth/reset-password")
def reset_password(payload: dict, db: Session = Depends(get_db)):
    """Verify 6-digit reset code and update password."""
    import time

    email = str(payload.get("email", "")).strip().lower()
    code = str(payload.get("code", "")).strip()
    new_password = str(payload.get("new_password", ""))

    if len(new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    entry = _RESET_CODES.get(email)
    if not entry or entry[0] != code or time.time() > entry[1]:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Account not found")

    user.hashed_password = hash_password(new_password)
    db.commit()
    _RESET_CODES.pop(email, None)
    return {"status": "reset", "message": "Password updated. You can now sign in."}
