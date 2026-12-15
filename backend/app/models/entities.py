"""SQLAlchemy database models for all 12 NeuroShield tables."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=_uuid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False, default="SOC Analyst")
    avatar_url = Column(Text, nullable=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="user", index=True)  # admin | user
    status = Column(String(32), nullable=False, default="Active")  # Active | Suspended | Invited
    preferences_json = Column(JSON, nullable=True)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    audit_logs = relationship("AuditLog", back_populates="user")


class NetworkFlow(Base):
    __tablename__ = "network_flows"

    id = Column(String(36), primary_key=True, default=_uuid)
    source_ip = Column(String(64), nullable=False, index=True)
    destination_ip = Column(String(64), nullable=False, index=True)
    destination_port = Column(Integer, nullable=False, default=443)
    protocol = Column(String(24), nullable=False, default="TCP", index=True)
    bytes_sent = Column(Integer, nullable=False, default=0)
    bytes_received = Column(Integer, nullable=False, default=0)
    flow_duration = Column(Float, nullable=False, default=0.0)
    active_time = Column(Float, nullable=False, default=0.0)
    idle_time = Column(Float, nullable=False, default=0.0)
    packet_count = Column(Integer, nullable=False, default=1)
    syn_flag_count = Column(Integer, nullable=False, default=0)
    source = Column(String(32), nullable=False, default="manual")  # manual | csv | replay
    features_json = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    predictions = relationship("Prediction", back_populates="flow", cascade="all, delete-orphan")


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(String(36), primary_key=True, default=_uuid)
    flow_id = Column(String(36), ForeignKey("network_flows.id", ondelete="CASCADE"), nullable=False, index=True)
    is_malicious = Column(Boolean, nullable=False, default=False, index=True)
    threat_category = Column(String(64), nullable=False, default="Normal", index=True)
    confidence_score = Column(Float, nullable=False, default=0.0)
    risk_score = Column(Float, nullable=False, default=0.0)
    severity = Column(String(24), nullable=False, default="Low", index=True)
    detection_latency_ms = Column(Float, nullable=False, default=0.0)
    model_version = Column(String(64), nullable=False, default="untrained")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    flow = relationship("NetworkFlow", back_populates="predictions")
    threat = relationship("Threat", back_populates="prediction", uselist=False, cascade="all, delete-orphan")
    shap_explanation = relationship("ShapExplanation", back_populates="prediction", uselist=False, cascade="all, delete-orphan")


class Threat(Base):
    __tablename__ = "threats"

    id = Column(String(36), primary_key=True, default=_uuid)
    prediction_id = Column(String(36), ForeignKey("predictions.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    threat_category = Column(String(64), nullable=False, index=True)
    source_ip = Column(String(64), nullable=False, index=True)
    destination_ip = Column(String(64), nullable=False)
    risk_score = Column(Float, nullable=False, default=0.0)
    severity = Column(String(24), nullable=False, default="Medium", index=True)
    investigation_status = Column(String(32), nullable=False, default="pending", index=True)
    status = Column(String(32), nullable=False, default="Monitoring")  # Monitoring | Investigating | Blocked | Resolved
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    prediction = relationship("Prediction", back_populates="threat")
    incident = relationship("Incident", back_populates="threat", uselist=False, cascade="all, delete-orphan")
    investigations = relationship("Investigation", back_populates="threat", cascade="all, delete-orphan")
    response_actions = relationship("ResponseAction", back_populates="threat", cascade="all, delete-orphan")
    reports = relationship("Report", back_populates="threat")


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String(36), primary_key=True, default=_uuid)
    threat_id = Column(String(36), ForeignKey("threats.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    title = Column(String(255), nullable=False)
    severity = Column(String(24), nullable=False, default="Medium", index=True)
    risk_score = Column(Float, nullable=False, default=0.0)
    status = Column(String(32), nullable=False, default="open", index=True)  # open | investigating | contained | resolved
    mitre_technique = Column(String(120), nullable=True)
    summary = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)

    threat = relationship("Threat", back_populates="incident")


class Investigation(Base):
    __tablename__ = "investigations"

    id = Column(String(36), primary_key=True, default=_uuid)
    threat_id = Column(String(36), ForeignKey("threats.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(32), nullable=False, default="pending", index=True)  # pending | running | completed | failed
    summary = Column(Text, nullable=False, default="")
    llm_provider = Column(String(64), nullable=False, default="deterministic-fallback")
    findings_json = Column(JSON, nullable=False, default=dict)
    recommendations_json = Column(JSON, nullable=False, default=list)
    timeline_json = Column(JSON, nullable=False, default=list)
    total_latency_ms = Column(Float, nullable=False, default=0.0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    threat = relationship("Threat", back_populates="investigations")
    agent_results = relationship("AgentResult", back_populates="investigation", cascade="all, delete-orphan")


class AgentResult(Base):
    __tablename__ = "agent_results"

    id = Column(String(36), primary_key=True, default=_uuid)
    investigation_id = Column(String(36), ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False, index=True)
    agent_name = Column(String(64), nullable=False, index=True)
    step_order = Column(Integer, nullable=False, default=0)
    status = Column(String(24), nullable=False, default="pending")  # pending | running | completed | failed
    execution_ms = Column(Float, nullable=False, default=0.0)
    output_json = Column(JSON, nullable=False, default=dict)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    investigation = relationship("Investigation", back_populates="agent_results")


class ShapExplanation(Base):
    __tablename__ = "shap_explanations"

    id = Column(String(36), primary_key=True, default=_uuid)
    prediction_id = Column(String(36), ForeignKey("predictions.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    base_value = Column(Float, nullable=False, default=0.0)
    predicted_score = Column(Float, nullable=False, default=0.0)
    feature_values_json = Column(JSON, nullable=False, default=dict)
    shap_values_json = Column(JSON, nullable=False, default=dict)
    top_features_json = Column(JSON, nullable=False, default=list)
    explainer_type = Column(String(64), nullable=False, default="TreeExplainer")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    prediction = relationship("Prediction", back_populates="shap_explanation")


class ResponseAction(Base):
    __tablename__ = "response_actions"

    id = Column(String(36), primary_key=True, default=_uuid)
    threat_id = Column(String(36), ForeignKey("threats.id", ondelete="CASCADE"), nullable=False, index=True)
    action_type = Column(String(64), nullable=False)  # ip_restriction | rate_limiting | endpoint_isolation | escalate_incident | security_notification | analyst_review
    rationale = Column(Text, nullable=False, default="")
    status = Column(String(24), nullable=False, default="pending", index=True)  # pending | approved | rejected | simulated
    approved_by = Column(String(255), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    simulation_result = Column(Text, nullable=True)
    is_simulated = Column(Boolean, nullable=False, default=True)
    approval_timestamp = Column(DateTime(timezone=True), nullable=True)
    simulated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    threat = relationship("Threat", back_populates="response_actions")


class ModelMetric(Base):
    __tablename__ = "model_metrics"

    id = Column(String(36), primary_key=True, default=_uuid)
    model_name = Column(String(64), nullable=False, index=True)
    model_version = Column(String(64), nullable=False, default="1.0.0")
    metric_name = Column(String(64), nullable=False, index=True)
    metric_value = Column(Float, nullable=False)
    is_selected = Column(Boolean, nullable=False, default=False)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class Report(Base):
    __tablename__ = "reports"

    id = Column(String(36), primary_key=True, default=_uuid)
    threat_id = Column(String(36), ForeignKey("threats.id", ondelete="SET NULL"), nullable=True, index=True)
    report_name = Column(String(255), nullable=False)
    report_type = Column(String(16), nullable=False, default="pdf")  # pdf | csv
    summary_text = Column(Text, nullable=True)
    created_by = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    threat = relationship("Threat", back_populates="reports")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    actor_email = Column(String(255), nullable=False, default="system")
    action = Column(String(96), nullable=False, index=True)
    resource_type = Column(String(64), nullable=False, default="system")
    resource_id = Column(String(64), nullable=True)
    details_json = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, index=True)

    user = relationship("User", back_populates="audit_logs")


class ApiKey(Base):
    __tablename__ = "api_keys"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(120), nullable=False)
    key_prefix = Column(String(24), nullable=False)
    key_hash = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    last_used_at = Column(DateTime(timezone=True), nullable=True)


Index("ix_threats_sev_status", Threat.severity, Threat.investigation_status)
Index("ix_predictions_created_mal", Prediction.created_at, Prediction.is_malicious)
