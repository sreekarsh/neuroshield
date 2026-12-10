"""On-demand local SHAP explanation service and cached global SHAP loader."""
from __future__ import annotations

from typing import Any, Dict, List, Optional
import numpy as np
import shap

from app.ml.features import FEATURE_COLUMNS, FEATURE_LABELS, flows_to_dataframe
from app.ml.inference import inference_service


class ShapExplanationService:
    """Computes genuine SHAP feature attributions on demand to save Render RAM/CPU."""

    def __init__(self) -> None:
        self._explainer: Optional[Any] = None

    def _get_explainer(self):
        bundle = inference_service.load_bundle()
        if self._explainer is None:
            model = bundle["model"]
            model_name = str(bundle.get("model_name", ""))
            if "Logistic" in model_name:
                background = bundle.get("background_sample")
                self._explainer = shap.LinearExplainer(model, background)
            else:
                self._explainer = shap.TreeExplainer(model)
        return self._explainer, bundle

    def explain_flow(self, flow: Dict[str, Any], target_category: Optional[str] = None) -> Dict[str, Any]:
        explainer, bundle = self._get_explainer()
        classes: List[str] = bundle["classes"]
        normal_idx: int = int(bundle.get("normal_index", 0))
        scaler = bundle.get("scaler")
        needs_scaling: bool = bool(bundle.get("needs_scaling", False))

        df = flows_to_dataframe([flow])
        X_in = scaler.transform(df.values) if (needs_scaling and scaler is not None) else df.values
        model = bundle["model"]
        probs = model.predict_proba(X_in)[0]

        if target_category and target_category in classes:
            class_idx = classes.index(target_category)
        else:
            pred_idx = int(np.argmax(probs))
            if pred_idx == normal_idx and len(classes) > 1:
                # Explain the highest-probability attack class if flow is predicted normal
                attack_probs = [(i, p) for i, p in enumerate(probs) if i != normal_idx]
                class_idx = max(attack_probs, key=lambda x: x[1])[0]
            else:
                class_idx = pred_idx

        shap_values = explainer.shap_values(X_in)
        expected = getattr(explainer, "expected_value", 0.0)

        if isinstance(shap_values, list):
            sv_row = np.asarray(shap_values[class_idx])[0]
            base_val = float(np.asarray(expected).ravel()[class_idx])
        else:
            arr = np.asarray(shap_values)
            if arr.ndim == 3:
                sv_row = arr[0, :, class_idx]
                exp_arr = np.asarray(expected).ravel()
                base_val = float(exp_arr[class_idx] if class_idx < len(exp_arr) else exp_arr[0])
            elif arr.ndim == 2:
                sv_row = arr[0]
                base_val = float(np.asarray(expected).ravel()[0])
            else:
                sv_row = arr
                base_val = float(expected)

        feature_vals = df.iloc[0].to_dict()
        shap_dict: Dict[str, float] = {}
        ranked: List[Dict[str, Any]] = []

        for fname, val, sval in zip(FEATURE_COLUMNS, df.iloc[0].values, sv_row):
            s_float = round(float(sval), 5)
            shap_dict[fname] = s_float
            ranked.append(
                {
                    "feature": fname,
                    "label": FEATURE_LABELS.get(fname, fname),
                    "feature_value": round(float(val), 4),
                    "shap_value": s_float,
                    "direction": "increases_risk" if s_float >= 0 else "reduces_risk",
                }
            )

        ranked.sort(key=lambda item: abs(item["shap_value"]), reverse=True)
        predicted_score = round(float(probs[class_idx]), 4)

        return {
            "explainer_type": type(explainer).__name__,
            "explained_class": classes[class_idx],
            "base_value": round(base_val, 5),
            "predicted_score": predicted_score,
            "feature_values": {k: round(float(v), 4) for k, v in feature_vals.items()},
            "shap_values": shap_dict,
            "top_features": ranked,
        }

    def get_global_summary(self) -> List[Dict[str, Any]]:
        summary = inference_service.get_metrics_summary()
        return list(summary.get("global_shap", []))


shap_service = ShapExplanationService()
