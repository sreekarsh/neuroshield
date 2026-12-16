"""Application configuration loaded from environment variables."""
from __future__ import annotations

import os
from pathlib import Path
from typing import List
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")
load_dotenv(ROOT_DIR / ".env")


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(raw: str | None) -> List[str]:
    defaults = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "https://neuroshield-frontend.vercel.app",
        "https://neuroshield-soc.vercel.app",
    ]
    if not raw:
        return defaults
    parsed = [item.strip() for item in raw.split(",") if item.strip()]
    return parsed or defaults


class Settings:
    """Central settings for NeuroShield backend (free-tier tuned)."""

    APP_NAME: str = "NeuroShield API"
    APP_VERSION: str = "1.0.0"

    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BACKEND_DIR / 'neuroshield.db').as_posix()}",
    )

    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY",
        "neuroshield-dev-secret-change-in-production",
    )
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_HOURS: int = int(os.getenv("JWT_EXPIRATION_HOURS", "24"))

    ALLOW_REGISTRATION: bool = _parse_bool(os.getenv("ALLOW_REGISTRATION"), default=True)
    DEMO_MODE: bool = _parse_bool(os.getenv("DEMO_MODE"), default=True)
    GOOGLE_CLIENT_ID: str | None = os.getenv("GOOGLE_CLIENT_ID") or None
    GEMINI_API_KEY: str | None = os.getenv("GEMINI_API_KEY") or None
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
    AI_TIMEOUT_SECONDS: float = float(os.getenv("AI_TIMEOUT_SECONDS", "12.0"))

    CORS_ORIGINS: List[str] = _parse_origins(os.getenv("CORS_ORIGINS"))

    # Free-tier resource bounds (Render 512 MB RAM target)
    MAX_UPLOAD_BYTES: int = int(os.getenv("MAX_UPLOAD_MB", "250")) * 1024 * 1024
    CSV_CHUNK_SIZE: int = int(os.getenv("CSV_CHUNK_SIZE", "250"))
    MAX_BATCH_SIZE: int = int(os.getenv("MAX_BATCH_SIZE", "200"))
    MAX_CONCURRENT_INVESTIGATIONS: int = int(os.getenv("MAX_CONCURRENT_INVESTIGATIONS", "2"))
    RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "120"))

    ARTIFACTS_DIR: Path = BACKEND_DIR / "artifacts"
    MODEL_BUNDLE_PATH: Path = ARTIFACTS_DIR / "model_bundle.joblib"
    METRICS_SUMMARY_PATH: Path = ARTIFACTS_DIR / "metrics_summary.json"
    DEMO_DATASET_PATH: Path = ARTIFACTS_DIR / "demo_flows.csv"


settings = Settings()
