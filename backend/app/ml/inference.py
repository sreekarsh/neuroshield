"""Real ML inference engine using compact serialized joblib artifacts."""
from __future__ import annotations

import json
import time
from typing import Any, Dict, List, Optional

import joblib
import numpy as np

from app.core.config import settings
from app.ml.features import flows_to_dataframe


class ModelArtifactMissingError(RuntimeError):
    """Raised when trained model artifacts have not been generated yet."""


class InferenceService:
    """Lazy-loading singleton for compact ML inference within Render free-tier memory."""

    def __init__(self) -> None:
        self._bundle: Optional[Dict[str, Any]] = None
        self._metrics_summary: Optional[Dict[str, Any]] = None

    def is_ready(self) -> bool:
        return settings.MODEL_BUNDLE_PATH.exists()

    def load_bundle(self) -> Dict[str, Any]:
        if self._bundle is None:
            if not settings.MODEL_BUNDLE_PATH.exists():
                raise ModelArtifactMissingError(
                    "Trained model artifact not found at backend/artifacts/model_bundle.joblib. "
                    "Run `python training/train_model.py` to generate model artifacts."
                )
            self._bundle = joblib.load(settings.MODEL_BUNDLE_PATH)
        return self._bundle

    def get_metrics_summary(self) -> Dict[str, Any]:
        if self._metrics_summary is None:
            if not settings.METRICS_SUMMARY_PATH.exists():
                return {}
            self._metrics_summary = json.loads(
                settings.METRICS_SUMMARY_PATH.read_text(encoding="utf-8")
            )
        return self._metrics_summary

    @staticmethod
    def _derive_severity(is_malicious: bool, risk_score: float) -> str:
        if not is_malicious:
            return "Low"
        if risk_score >= 85:
            return "Critical"
        if risk_score >= 65:
            return "High"
        if risk_score >= 40:
            return "Medium"
        return "Low"

    def predict_batch(self, flows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        bundle = self.load_bundle()
        model = bundle["model"]
        classes: List[str] = bundle["classes"]
        normal_idx: int = int(bundle.get("normal_index", 0))
        model_version: str = str(bundle.get("model_version", "1.0.0"))
        scaler = bundle.get("scaler")
        needs_scaling: bool = bool(bundle.get("needs_scaling", False))

        df = flows_to_dataframe(flows)
        X_in = scaler.transform(df.values) if (needs_scaling and scaler is not None) else df.values

        start = time.perf_counter()
        probs = model.predict_proba(X_in)
        total_ms = (time.perf_counter() - start) * 1000.0
        per_item_ms = round(total_ms / max(len(flows), 1), 3)

        results: List[Dict[str, Any]] = []
        for idx, prob_row in enumerate(probs):
            pred_idx = int(np.argmax(prob_row))
            category = classes[pred_idx]
            is_malicious = pred_idx != normal_idx
            confidence = float(prob_row[pred_idx])
            malicious_prob = float(1.0 - prob_row[normal_idx]) if 0 <= normal_idx < len(prob_row) else confidence

            # Calibrated risk score from malicious probability + category weight
            category_boost = {"DoS": 1.0, "DDoS": 1.05, "Botnet": 1.0, "BruteForce": 0.92, "WebAttack": 0.94, "PortScan": 0.80}.get(
                category, 0.85
            )
            raw_risk = malicious_prob * 100.0 * category_boost if is_malicious else malicious_prob * 40.0
            risk_score = round(float(np.clip(raw_risk, 1.0, 99.5)), 2)
            severity = self._derive_severity(is_malicious, risk_score)

            results.append(
                {
                    "is_malicious": is_malicious,
                    "threat_category": category,
                    "confidence_score": round(confidence, 4),
                    "malicious_probability": round(malicious_prob, 4),
                    "risk_score": risk_score,
                    "severity": severity,
                    "detection_latency_ms": per_item_ms,
                    "model_version": model_version,
                    "features": df.iloc[idx].to_dict(),
                }
            )
        return results

    def predict_single(self, flow: Dict[str, Any]) -> Dict[str, Any]:
        return self.predict_batch([flow])[0]


inference_service = InferenceService()
