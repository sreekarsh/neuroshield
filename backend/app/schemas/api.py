"""Pydantic request and response schemas with input validation."""
from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    name: Optional[str] = Field(default=None, max_length=120)


class UserLogin(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class GoogleLoginRequest(BaseModel):
    idToken: Optional[str] = Field(default=None, max_length=4096)
    accessToken: Optional[str] = Field(default=None, max_length=4096)
    demo_mode: bool = False


class UserRead(BaseModel):
    id: str
    email: str
    name: str
    avatar_url: Optional[str] = None
    role: str
    status: str
    last_login_at: Optional[str] = None
    created_at: str


class UserRoleUpdate(BaseModel):
    role: str = Field(..., pattern="^(admin|user)$")
    status: Optional[str] = Field(default=None, pattern="^(Active|Suspended)$")


class NetworkFlowCreate(BaseModel):
    source_ip: str = Field(..., min_length=3, max_length=64)
    destination_ip: str = Field(..., min_length=3, max_length=64)
    destination_port: int = Field(default=443, ge=0, le=65535)
    protocol: str = Field(default="TCP", min_length=1, max_length=24)
    bytes_sent: int = Field(default=0, ge=0, le=10_000_000_000)
    bytes_received: int = Field(default=0, ge=0, le=10_000_000_000)
    flow_duration: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    active_time: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    idle_time: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    packet_count: int = Field(default=10, ge=1, le=10_000_000)
    syn_flag_count: int = Field(default=0, ge=0, le=1_000_000)
    src_bytes: Optional[int] = Field(default=None, ge=0, le=10_000_000_000)
    dst_bytes: Optional[int] = Field(default=None, ge=0, le=10_000_000_000)
    source: str = Field(default="manual", max_length=32)


class BatchPredictRequest(BaseModel):
    flows: List[NetworkFlowCreate] = Field(..., min_length=1, max_length=200)


class ResponseActionRequest(BaseModel):
    action_type: str = Field(
        default="ip_restriction",
        pattern="^(ip_restriction|rate_limiting|endpoint_isolation|escalate_incident|security_notification|analyst_review|block_ip)$",
    )
    reason: Optional[str] = Field(default=None, max_length=500)


class ReportGenerateRequest(BaseModel):
    report_type: str = Field(default="pdf", pattern="^(pdf|csv)$")
    threat_id: Optional[str] = Field(default=None, max_length=64)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    avatar_url: Optional[str] = Field(default=None, max_length=250_000)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class ApiKeyCreateRequest(BaseModel):
    label: str = Field(..., min_length=2, max_length=80)
