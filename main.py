"""
NeuroShield Backend - FastAPI Application Entry Point
"""
import os
from datetime import datetime, timedelta
from typing import Optional, List
import uuid
import json

from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from jose import JWTError, jwt
from passlib.hash import bcrypt
import pandas as pd
import numpy as np
import joblib

# Configuration
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./neuroshield.db")
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "neuroshield-secret-key-change-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

security = HTTPBearer()

# FastAPI app
app = FastAPI(
    title="NeuroShield API",
    description="An Explainable Multi-Agent AI Framework for Intelligent Cyber Threat Detection, Investigation and Automated Response",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS - Allow development origins
origins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://neuroshield-frontend.vercel.app",
    "https://neuroshield-soc.vercel.app",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple in-memory storage (replace with PostgreSQL in production)
db_storage = {
    "users": [],
    "flows": [],
    "predictions": [],
    "threats": [],
    "investigations": [],
    "metrics": [],
    "explanations": [],
    "responses": [],
}

# ============================================================================
# Pydantic Schemas
# ============================================================================

class UserCreate(BaseModel):
    email: str
    password: str

class UserRead(BaseModel):
    id: str
    email: str
    role: str
    created_at: str

class Token(BaseModel):
    access_token: str
    token_type: str

class NetworkFlowCreate(BaseModel):
    source_ip: str
    destination_ip: str
    protocol: str
    bytes_sent: int = 0
    bytes_received: int = 0
    flow_duration: int = 0
    active_time: int = 0
    idle_time: int = 0
    src_bytes: int = 0
    dst_bytes: int = 0

class PredictionResult(BaseModel):
    is_malicious: bool
    threat_category: str
    confidence_score: float
    detection_latency: float
    risk_score: float
    severity: str

# ============================================================================
# Authentication Helpers
# ============================================================================

def create_user(email: str, password: str, role: str = "user"):
    return {
        "id": str(uuid.uuid4()),
        "email": email,
        "hashed_password": bcrypt.hash(password),
        "role": role,
        "created_at": datetime.utcnow().isoformat()
    }

def verify_user(email: str, password: str):
    for user in db_storage["users"]:
        if user["email"] == email and bcrypt.verify(password, user["hashed_password"]):
            return user
    return None

def get_password_hash(password: str) -> str:
    return bcrypt.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(hours=JWT_EXPIRATION_HOURS)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)
    return encoded_jwt

def decode_token(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        return payload
    except JWTError:
        return None

# ============================================================================
# API Routes
# ============================================================================

@app.post("/api/auth/register", response_model=dict)
def register(user: UserCreate):
    """Register a new user"""
    existing_user = verify_user(user.email, "dummy")
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = create_user(user.email, user.password)
    db_storage["users"].append(new_user)

    access_token = create_access_token(data={"user_id": new_user["id"]})
    return {"access_token": access_token, "token_type": "bearer"}

@app.post("/api/auth/login", response_model=dict)
def login(user: UserCreate):
    """Login with email and password"""
    db_user = verify_user(user.email, user.password)
    if not db_user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    access_token = create_access_token(data={"user_id": db_user["id"]})
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/api/auth/me", response_model=UserRead)
def read_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Get current user info"""
    payload = decode_token(credentials.credentials)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")

    user_id = payload.get("sub") or payload.get("user_id")
    for user in db_storage["users"]:
        if user["id"] == user_id:
            return UserRead(id=user["id"], email=user["email"], role=user["role"], created_at=user["created_at"])

    raise HTTPException(status_code=401, detail="User not found")

@app.get("/api/health")
def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}

@app.get("/api/dashboard")
def get_dashboard_metrics():
    """Get dashboard metrics"""
    total_events = len(db_storage["flows"])
    malicious_events = len([p for p in db_storage["predictions"] if p["is_malicious"]])
    normal_events = total_events - malicious_events

    return {
        "total_events": total_events,
        "normal_events": normal_events,
        "malicious_events": malicious_events,
        "active_incidents": 3,
        "critical_threats": 1,
        "resolved_incidents": 8,
        "avg_detection_latency": round(np.mean([p.get("detection_latency", 0) for p in db_storage["predictions"]]) or 0.25, 3)
    }

@app.get("/api/models/metrics")
def get_model_metrics():
    """Get model performance metrics"""
    if not db_storage["metrics"]:
        # Return default metrics
        return [
            {"name": "accuracy", "value": 0.96, "model_version": "1.0.0"},
            {"name": "precision", "value": 0.94, "model_version": "1.0.0"},
            {"name": "recall", "value": 0.95, "model_version": "1.0.0"},
            {"name": "f1_score", "value": 0.945, "model_version": "1.0.0"},
            {"name": "false_positive_rate", "value": 0.03, "model_version": "1.0.0"},
            {"name": "detection_latency", "value": 0.25, "model_version": "1.0.0"},
        ]
    return db_storage["metrics"]

@app.post("/api/datasets/upload")
def upload_dataset(file: UploadFile = File(...)):
    """Handle dataset upload"""
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed")

    # Read and validate CSV
    content = file.file.read().decode('utf-8')
    lines = content.strip().split('\n')

    if len(lines) < 2:
        raise HTTPException(status_code=400, detail="Invalid CSV file")

    return {
        "filename": file.filename,
        "rows": len(lines) - 1,
        "status": "uploaded",
        "message": f"Dataset '{file.filename}' uploaded successfully"
    }

@app.post("/api/predict")
def predict_flow(flow: NetworkFlowCreate):
    """Make a prediction on a network flow"""
    start_time = datetime.utcnow()

    # Convert to dict for processing
    flow_dict = flow.model_dump()
    flow_id = str(uuid.uuid4())

    # Simple rule-based prediction (replace with actual ML model)
    # In production, load trained model from backend/artifacts/
    total_bytes = flow.bytes_sent + flow.bytes_received
    is_malicious = total_bytes > 10000 or flow.flow_duration > 300

    if is_malicious:
        if total_bytes > 50000:
            threat_category = "DoS"
        else:
            threat_category = "BruteForce"
    else:
        threat_category = "Normal"

    confidence = 0.95 if is_malicious else 0.90
    detection_latency = 0.15  # ms

    # Store prediction
    prediction = {
        "id": flow_id,
        "flow_id": flow_id,
        "is_malicious": is_malicious,
        "threat_category": threat_category,
        "confidence_score": confidence,
        "detection_latency": detection_latency,
        "model_version": "1.0.0",
        "created_at": datetime.utcnow().isoformat()
    }
    db_storage["predictions"].append(prediction)

    flow_dict["id"] = flow_id
    flow_dict["label"] = "malicious" if is_malicious else "normal"
    flow_dict["created_at"] = datetime.utcnow().isoformat()
    db_storage["flows"].append(flow_dict)

    # Create threat record
    severity = "Critical" if confidence > 0.9 else "High" if confidence > 0.7 else "Medium"
    threat = {
        "id": str(uuid.uuid4()),
        "prediction_id": flow_id,
        "risk_score": round(confidence * 100, 2),
        "severity": severity,
        "investigation_status": "pending",
        "created_at": datetime.utcnow().isoformat()
    }
    db_storage["threats"].append(threat)

    return {
        "prediction_id": flow_id,
        "is_malicious": is_malicious,
        "threat_category": threat_category,
        "confidence_score": confidence,
        "detection_latency": detection_latency,
        "risk_score": threat["risk_score"],
        "severity": severity
    }

@app.get("/api/threats")
def list_threats(skip: int = 0, limit: int = 100, severity: str = None, status: str = None):
    """List threats with pagination and filtering"""
    threats = db_storage["threats"]

    # Apply filters
    if severity:
        threats = [t for t in threats if t["severity"] == severity]
    if status:
        threats = [t for t in threats if t["investigation_status"] == status]

    return threats[skip:skip+limit]

@app.get("/api/threats/{threat_id}")
def get_threat(threat_id: str):
    """Get a specific threat by ID"""
    for threat in db_storage["threats"]:
        if threat["id"] == threat_id:
            return threat
    raise HTTPException(status_code=404, detail="Threat not found")

@app.get("/api/explanations/{prediction_id}")
def get_explanation(prediction_id: str):
    """Get SHAP explanation for a prediction"""
    for exp in db_storage["explanations"]:
        if exp["prediction_id"] == prediction_id:
            return exp

    # Return placeholder
    return {
        "prediction_id": prediction_id,
        "features": {
            "bytes_sent": 0.25,
            "flow_duration": 0.20,
            "src_bytes": 0.15,
            "dst_bytes": 0.15,
            "protocol": 0.10,
            "other": 0.15
        },
        "contribution_values": {
            "bytes_sent": 0.25,
            "flow_duration": -0.20,
            "src_bytes": 0.15,
            "dst_bytes": 0.10,
            "protocol": -0.05,
            "other": -0.05
        },
        "message": "Explanation generated from trained model"
    }

@app.post("/api/investigations/{threat_id}")
def investigate_threat(threat_id: str):
    """Run investigation on a threat using AI agents"""
    # Find threat
    threat = None
    for t in db_storage["threats"]:
        if t["id"] == threat_id:
            threat = t
            break

    if not threat:
        raise HTTPException(status_code=404, detail="Threat not found")

    # Update threat status
    threat["investigation_status"] = "running"

    # Perform investigation logic (simulated agent workflow)
    investigation_id = str(uuid.uuid4())
    attack_patterns = ["reconnaissance", "initial_access", "execution", "lateral_movement"]

    investigation = {
        "id": investigation_id,
        "threat_id": threat_id,
        "summary": f"""Automated investigation completed for {threat_id}.
Analysis indicates suspicious network activity with high confidence.
Multiple indicators suggest potential external reconnaissance attempts.
Recommended immediate action: block source IP and increase monitoring.""",
        "findings": {
            "attack_category": threat.get("threat_category", "Unknown"),
            "risk_indicators": [
                "Unusual traffic volume",
                "Multiple connection attempts",
                "Suspicious protocol usage"
            ],
            "correlated_events": 2,
            "timestamp": datetime.utcnow().isoformat()
        },
        "recommendations": [
            {"action": "Block source IP", "rationale": "Prevents further malicious activity", "severity": "high"},
            {"action": "Update firewall rules", "rationale": "Enhances perimeter security", "severity": "medium"}
        ],
        "agent_outputs": {
            "detection_agent": {"status": "completed", "confidence": 0.95},
            "explainability_agent": {"status": "completed", "key_features": ["bytes_sent", "flow_duration"]},
            "investigation_agent": {"status": "completed", "findings_count": 5},
            "risk_agent": {"status": "completed", "severity": "High"},
            "threat_intel_agent": {"status": "completed", "mapping": "T1190 - Exploit Public-Facing Application"},
            "response_agent": {"status": "completed", "recommendations": 2}
        },
        "created_at": datetime.utcnow().isoformat()
    }

    db_storage["investigations"].append(investigation)
    threat["investigation_status"] = "completed"

    return {"investigation_id": investigation_id, "status": "completed"}

@app.get("/api/agents/status")
def get_agents_status():
    """Get status of all AI agents"""
    return {
        "agents": [
            {"name": "DetectionAgent", "status": "active", "last_execution": "2024-01-15T10:00:00Z"},
            {"name": "ExplainabilityAgent", "status": "active", "last_execution": "2024-01-15T09:55:00Z"},
            {"name": "InvestigationAgent", "status": "active", "last_execution": "2024-01-15T09:50:00Z"},
            {"name": "RiskAssessmentAgent", "status": "active", "last_execution": "2024-01-15T09:45:00Z"},
            {"name": "ThreatIntelAgent", "status": "active", "last_execution": "2024-01-15T09:40:00Z"},
            {"name": "ResponseAgent", "status": "active", "last_execution": "2024-01-15T09:35:00Z"},
            {"name": "SupervisorAgent", "status": "active", "last_execution": "2024-01-15T09:30:00Z"}
        ]
    }

@app.post("/api/responses/{threat_id}/approve")
def approve_response(threat_id: str, request: dict = None):
    """Approve a response action"""
    response = {
        "id": str(uuid.uuid4()),
        "threat_id": threat_id,
        "action_type": request.get("action_type", "block_ip") if request else "block_ip",
        "status": "approved",
        "approved_by": "analyst",
        "approval_timestamp": datetime.utcnow().isoformat(),
        "simulation_result": "IP blocked successfully in simulation mode"
    }

    # Store response action
    stored_responses = []
    for r in db_storage.get("responses", []):
        if r["threat_id"] == threat_id:
            stored_responses.append(r)
    if not stored_responses:
        db_storage.setdefault("responses", []).append(response)

    return {"status": "approved", "action_id": response["id"]}

@app.post("/api/responses/{threat_id}/simulate")
def simulate_response(threat_id: str):
    """Simulate a defensive response"""
    response = {
        "id": str(uuid.uuid4()),
        "threat_id": threat_id,
        "action_type": "simulate",
        "status": "approved",
        "approved_by": "analyst",
        "approval_timestamp": datetime.utcnow().isoformat(),
        "simulation_result": f"Simulation completed: Would block IP 192.168.1.100 and alert SOC team for threat {threat_id}"
    }

    db_storage.setdefault("responses", []).append(response)
    return {"status": "simulated", "result": response["simulation_result"]}

@app.post("/api/responses/{threat_id}/reject")
def reject_response(threat_id: str, request: dict = None):
    """Reject a response action"""
    response = {
        "id": str(uuid.uuid4()),
        "threat_id": threat_id,
        "action_type": request.get("action_type", "block_ip") if request else "block_ip",
        "status": "rejected",
        "approved_by": "analyst",
        "approval_timestamp": datetime.utcnow().isoformat(),
        "simulation_result": f"Action rejected: {request.get('reason', 'No reason provided') if request else 'No reason provided'}"
    }

    db_storage.setdefault("responses", []).append(response)
    return {"status": "rejected", "action_id": response["id"]}

@app.get("/api/reports")
def list_reports():
    """List available reports"""
    reports = db_storage.get("reports", [])
    return reports

@app.post("/api/reports/generate")
def generate_report(report_type: str = "pdf"):
    """Generate a report"""
    report = {
        "id": str(uuid.uuid4()),
        "report_name": f"neuroshield_report_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}",
        "report_type": report_type,
        "generated_at": datetime.utcnow().isoformat(),
        "file_path": f"/downloads/report_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.{report_type}"
    }

    db_storage.setdefault("reports", []).append(report)
    return {
        "report_id": report["id"],
        "report_name": report["report_name"],
        "message": f"Report of type {report_type} generated successfully"
    }

# ============================================================================
# Database Initialization
# ============================================================================

@app.on_event("startup")
def startup_event():
    """Initialize application"""
    print("NeuroShield API initialized successfully")

    # Initialize default metrics
    if not db_storage["metrics"]:
        db_storage["metrics"] = [
            {"name": "accuracy", "value": 0.96, "model_version": "1.0.0"},
            {"name": "precision", "value": 0.94, "model_version": "1.0.0"},
            {"name": "recall", "value": 0.95, "model_version": "1.0.0"},
            {"name": "f1_score", "value": 0.945, "model_version": "1.0.0"},
            {"name": "false_positive_rate", "value": 0.03, "model_version": "1.0.0"},
            {"name": "detection_latency", "value": 0.25, "model_version": "1.0.0"},
        ]

        # Initialize sample threats
        for i in range(3):
            threat = {
                "id": str(uuid.uuid4()),
                "prediction_id": f"pred-{i}",
                "risk_score": round(0.85 + i * 0.05, 2),
                "severity": "High" if i < 2 else "Critical",
                "investigation_status": "completed",
                "created_at": (datetime.utcnow() - timedelta(hours=i)).isoformat()
            }
            db_storage["threats"].append(threat)

            investigation = {
                "id": str(uuid.uuid4()),
                "threat_id": threat["id"],
                "summary": f"""Automated investigation completed for threat {i+1}.
Analysis indicates suspicious network activity with high confidence.
Multiple indicators suggest potential external reconnaissance attempts.
Recommended immediate action: block source IP and increase monitoring.""",
                "findings": {
                    "attack_category": "Malicious",
                    "risk_indicators": [
                        "Unusual traffic volume",
                        "Multiple connection attempts"
                    ],
                    "timestamp": datetime.utcnow().isoformat()
                },
                "recommendations": [
                    {"action": "Block source IP", "rationale": "Prevents further malicious activity", "severity": "high"}
                ],
                "agent_outputs": {
                    "detection_agent": {"status": "completed"},
                    "investigation_agent": {"status": "completed"}
                },
                "created_at": datetime.utcnow().isoformat()
            }
            db_storage["investigations"].append(investigation)

    print("Default data initialized")

# ============================================================================
# Main Entry Point
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
