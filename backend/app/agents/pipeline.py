"""Seven-agent LangGraph investigation pipeline with deterministic fallback."""
from __future__ import annotations

import concurrent.futures
import threading
import time
from typing import Any, Dict, List, Optional, TypedDict

from sqlalchemy.orm import Session

from app.agents.mitre_kb import lookup_mitre_mapping
from app.core.config import settings
from app.core.security import sanitize_untrusted_text, utcnow
from app.ml.explainer import shap_service
from app.models.entities import (
    AgentResult,
    Incident,
    Investigation,
    NetworkFlow,
    Prediction,
    ResponseAction,
    ShapExplanation,
    Threat,
)

try:
    from langgraph.graph import END, StateGraph  # type: ignore

    HAS_LANGGRAPH = True
except Exception:
    HAS_LANGGRAPH = False

_investigation_semaphore = threading.BoundedSemaphore(settings.MAX_CONCURRENT_INVESTIGATIONS)


class InvestigationState(TypedDict, total=False):
    threat_id: str
    flow_record: Dict[str, Any]
    prediction_record: Dict[str, Any]
    correlated_count: int
    correlated_ips: List[str]
    detection_output: Dict[str, Any]
    explainability_output: Dict[str, Any]
    investigation_output: Dict[str, Any]
    risk_output: Dict[str, Any]
    threat_intel_output: Dict[str, Any]
    response_output: Dict[str, Any]
    supervisor_summary: str
    llm_provider: str
    agent_traces: List[Dict[str, Any]]
    timeline: List[Dict[str, Any]]


def _run_step(state: InvestigationState, agent_name: str, step_order: int, fn) -> InvestigationState:
    t0 = time.perf_counter()
    traces = list(state.get("agent_traces", []))
    timeline = list(state.get("timeline", []))
    try:
        output = fn(state)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        traces.append(
            {
                "agent_name": agent_name,
                "step_order": step_order,
                "status": "completed",
                "execution_ms": elapsed_ms,
                "output": output,
                "error": None,
            }
        )
        timeline.append(
            {
                "timestamp": utcnow().isoformat(),
                "agent": agent_name,
                "status": "completed",
                "detail": f"{agent_name} completed in {elapsed_ms} ms",
            }
        )
        return {**state, "agent_traces": traces, "timeline": timeline}
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        traces.append(
            {
                "agent_name": agent_name,
                "step_order": step_order,
                "status": "failed",
                "execution_ms": elapsed_ms,
                "output": {},
                "error": str(exc),
            }
        )
        timeline.append(
            {
                "timestamp": utcnow().isoformat(),
                "agent": agent_name,
                "status": "failed",
                "detail": f"{agent_name} failed: {exc}",
            }
        )
        return {**state, "agent_traces": traces, "timeline": timeline}


def _detection_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        pred = s["prediction_record"]
        flow = s["flow_record"]
        out = {
            "is_malicious": pred["is_malicious"],
            "threat_category": pred["threat_category"],
            "confidence_score": pred["confidence_score"],
            "model_version": pred["model_version"],
            "detection_latency_ms": pred["detection_latency_ms"],
            "source_ip": flow["source_ip"],
            "destination_ip": flow["destination_ip"],
            "destination_port": flow["destination_port"],
            "protocol": flow["protocol"],
        }
        s["detection_output"] = out
        return out

    return _run_step(state, "DetectionAgent", 1, _work)


def _explainability_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        flow = s["flow_record"]
        pred = s["prediction_record"]
        exp = shap_service.explain_flow(flow, target_category=pred["threat_category"])
        top_drivers = exp["top_features"][:5]
        out = {
            "explainer_type": exp["explainer_type"],
            "explained_class": exp["explained_class"],
            "base_value": exp["base_value"],
            "predicted_score": exp["predicted_score"],
            "top_features": top_drivers,
            "full_explanation": exp,
        }
        s["explainability_output"] = out
        return {k: v for k, v in out.items() if k != "full_explanation"}

    return _run_step(state, "ExplainabilityAgent", 2, _work)


def _investigation_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        flow = s["flow_record"]
        pred = s["prediction_record"]
        exp = s.get("explainability_output", {})
        top_feats = [f["label"] for f in exp.get("top_features", [])[:3]]
        correlated_count = int(s.get("correlated_count", 1))
        total_bytes = int(flow.get("bytes_sent", 0)) + int(flow.get("bytes_received", 0))

        indicators: List[str] = []
        if total_bytes > 20000:
            indicators.append(f"High cumulative flow volume ({total_bytes:,} bytes)")
        if int(flow.get("syn_flag_count", 0)) >= 20:
            indicators.append(f"Elevated SYN flag activity ({flow['syn_flag_count']} SYN packets)")
        if float(flow.get("flow_duration", 0)) > 30:
            indicators.append(f"Extended session duration ({flow['flow_duration']:.2f}s)")
        if correlated_count > 1:
            indicators.append(f"{correlated_count} correlated flows observed from/for {flow['source_ip']}")
        if top_feats:
            indicators.append(f"Top SHAP attribution drivers: {', '.join(top_feats)}")
        if not indicators:
            indicators.append(f"Flow classified as {pred['threat_category']} with score {pred['confidence_score']:.2f}")

        out = {
            "attack_category": pred["threat_category"],
            "correlated_events": correlated_count,
            "correlated_peers": s.get("correlated_ips", [])[:5],
            "risk_indicators": indicators,
            "flow_evidence": {
                "source_ip": flow["source_ip"],
                "destination_ip": flow["destination_ip"],
                "destination_port": flow["destination_port"],
                "protocol": flow["protocol"],
                "bytes_sent": flow["bytes_sent"],
                "bytes_received": flow["bytes_received"],
                "packet_count": flow["packet_count"],
                "syn_flag_count": flow["syn_flag_count"],
            },
        }
        s["investigation_output"] = out
        return out

    return _run_step(state, "InvestigationAgent", 3, _work)


def _risk_assessment_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        pred = s["prediction_record"]
        flow = s["flow_record"]
        correlated = int(s.get("correlated_count", 1))

        base_risk = float(pred.get("risk_score", 50.0))
        correlation_bonus = min(10.0, max(0, correlated - 1) * 2.5)
        syn_bonus = 5.0 if int(flow.get("syn_flag_count", 0)) >= 40 else 0.0
        final_score = round(min(99.5, base_risk + correlation_bonus + syn_bonus), 2)

        if not pred["is_malicious"]:
            severity = "Low"
            final_score = min(final_score, 35.0)
        elif final_score >= 85:
            severity = "Critical"
        elif final_score >= 65:
            severity = "High"
        elif final_score >= 40:
            severity = "Medium"
        else:
            severity = "Low"

        reasons = [
            f"Base ML model risk score of {base_risk:.1f}/100 for {pred['threat_category']} ({pred['confidence_score']*100:.1f}% confidence).",
        ]
        if correlation_bonus > 0:
            reasons.append(f"+{correlation_bonus:.1f} adjustment due to {correlated} correlated flows.")
        if syn_bonus > 0:
            reasons.append(f"+{syn_bonus:.1f} adjustment for high SYN flag density ({flow['syn_flag_count']}).")

        out = {
            "risk_score": final_score,
            "severity": severity,
            "reasons": reasons,
        }
        s["risk_output"] = out
        return out

    return _run_step(state, "RiskAssessmentAgent", 4, _work)


def _threat_intel_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        category = s["prediction_record"]["threat_category"]
        mapping = lookup_mitre_mapping(category)
        out = {
            "category": category,
            "technique_id": mapping["technique_id"],
            "technique_name": mapping["technique_name"],
            "tactic": mapping["tactic"],
            "sub_techniques": mapping["sub_techniques"],
            "confidence": mapping["confidence"],
            "reference": mapping["reference"],
            "uncertainty": mapping["uncertainty"],
        }
        s["threat_intel_output"] = out
        return out

    return _run_step(state, "ThreatIntelAgent", 5, _work)


def _response_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        category = s["prediction_record"]["threat_category"]
        severity = s["risk_output"]["severity"]
        src_ip = s["flow_record"]["source_ip"]

        recs: List[Dict[str, str]] = []
        if category in {"DoS", "DDoS"}:
            recs.append(
                {
                    "action_type": "rate_limiting",
                    "title": f"Simulate traffic rate limiting for {src_ip}",
                    "rationale": "Throttles volumetric burst traffic while minimizing disruption to benign peers.",
                    "priority": "high",
                }
            )
            recs.append(
                {
                    "action_type": "ip_restriction",
                    "title": f"Simulate perimeter IP restriction on {src_ip}",
                    "rationale": "Blocks sustained flood source after analyst verification.",
                    "priority": "critical" if severity == "Critical" else "high",
                }
            )
        elif category in {"BruteForce", "WebAttack"}:
            recs.append(
                {
                    "action_type": "ip_restriction",
                    "title": f"Simulate temporary IP restriction for {src_ip}",
                    "rationale": "Halts automated credential or exploit probing pending host log review.",
                    "priority": "high",
                }
            )
            recs.append(
                {
                    "action_type": "analyst_review",
                    "title": "Mark incident for authentication/WAF log review",
                    "rationale": "Confirms whether any login or exploit payload succeeded.",
                    "priority": "medium",
                }
            )
        elif category == "Botnet":
            recs.append(
                {
                    "action_type": "endpoint_isolation",
                    "title": f"Simulate endpoint isolation for {src_ip}",
                    "rationale": "Contains suspected C2 beaconing host pending malware triage.",
                    "priority": "critical",
                }
            )
        else:
            recs.append(
                {
                    "action_type": "analyst_review",
                    "title": f"Mark {category} alert for analyst verification",
                    "rationale": "Validates baseline telemetry or allowlisted scanner activity.",
                    "priority": "medium",
                }
            )

        if severity in {"Critical", "High"}:
            recs.append(
                {
                    "action_type": "escalate_incident",
                    "title": "Escalate incident & dispatch security notification",
                    "rationale": "Ensures Tier-2 SOC visibility for high-severity classification.",
                    "priority": "high",
                }
            )

        out = {
            "requires_human_approval": True,
            "simulation_only": True,
            "recommendations": recs,
        }
        s["response_output"] = out
        return out

    return _run_step(state, "ResponseAgent", 6, _work)


def _generate_gemini_summary(prompt_text: str) -> Optional[str]:
    """Optionally call Google Gemini with strict timeout; return None on failure."""
    if not settings.GEMINI_API_KEY:
        return None
    try:
        import google.generativeai as genai  # type: ignore

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel(settings.GEMINI_MODEL)

        def _call():
            resp = model.generate_content(prompt_text)
            return getattr(resp, "text", None)

        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(_call)
            text = future.result(timeout=settings.AI_TIMEOUT_SECONDS)
            return text.strip() if text else None
    except Exception:
        return None


def _supervisor_node(state: InvestigationState) -> InvestigationState:
    def _work(s: InvestigationState) -> Dict[str, Any]:
        det = s["detection_output"]
        inv = s["investigation_output"]
        risk = s["risk_output"]
        intel = s["threat_intel_output"]
        resp = s["response_output"]
        top_feats = s["explainability_output"].get("top_features", [])
        feat_str = ", ".join(f"{f['label']} ({f['shap_value']:+.3f})" for f in top_feats[:3]) or "N/A"

        safe_src = sanitize_untrusted_text(det["source_ip"], 64)
        safe_dst = sanitize_untrusted_text(det["destination_ip"], 64)
        safe_cat = sanitize_untrusted_text(det["threat_category"], 48)

        deterministic_summary = (
            f"NeuroShield classified flow {safe_src} -> {safe_dst} ({det['protocol']}/{det['destination_port']}) "
            f"as {safe_cat} with {det['confidence_score']*100:.1f}% model confidence (Risk {risk['risk_score']}/100, "
            f"Severity: {risk['severity']}). Key SHAP drivers: {feat_str}. "
            f"Correlated {inv['correlated_events']} related event(s). "
            f"MITRE ATT&CK mapping: {intel['technique_id']} — {intel['technique_name']} ({intel['tactic']}). "
            f"Recommended human-approved simulation: {resp['recommendations'][0]['title']}."
        )

        llm_prompt = (
            "You are a concise SOC incident analyst. Summarize this structured evidence in 3-4 neutral sentences. "
            "Do not invent metrics or IPs not listed.\n"
            f"Category: {safe_cat}, Confidence: {det['confidence_score']:.2f}, Risk: {risk['risk_score']}/100 ({risk['severity']}).\n"
            f"Flow: {safe_src} -> {safe_dst}:{det['destination_port']} ({det['protocol']}), Correlated flows: {inv['correlated_events']}.\n"
            f"Top SHAP features: {feat_str}.\n"
            f"MITRE: {intel['technique_id']} ({intel['technique_name']}).\n"
            f"Primary recommendation: {resp['recommendations'][0]['title']} (simulation pending approval)."
        )

        gemini_text = _generate_gemini_summary(llm_prompt)
        summary = gemini_text or deterministic_summary
        provider = f"gemini:{settings.GEMINI_MODEL}" if gemini_text else "deterministic-evidence-fallback"

        s["supervisor_summary"] = summary
        s["llm_provider"] = provider
        return {"summary": summary, "llm_provider": provider}

    return _run_step(state, "SupervisorAgent", 7, _work)


def _build_compiled_graph():
    if not HAS_LANGGRAPH:
        return None
    graph = StateGraph(InvestigationState)
    graph.add_node("detection", _detection_node)
    graph.add_node("explainability", _explainability_node)
    graph.add_node("investigation", _investigation_node)
    graph.add_node("risk", _risk_assessment_node)
    graph.add_node("threat_intel", _threat_intel_node)
    graph.add_node("response", _response_node)
    graph.add_node("supervisor", _supervisor_node)

    graph.set_entry_point("detection")
    graph.add_edge("detection", "explainability")
    graph.add_edge("explainability", "investigation")
    graph.add_edge("investigation", "risk")
    graph.add_edge("risk", "threat_intel")
    graph.add_edge("threat_intel", "response")
    graph.add_edge("response", "supervisor")
    graph.add_edge("supervisor", END)
    return graph.compile()


_COMPILED_GRAPH = _build_compiled_graph()


def run_threat_investigation(db: Session, threat: Threat) -> Investigation:
    """Execute the 7-agent LangGraph investigation for a Threat and persist all results."""
    acquired = _investigation_semaphore.acquire(timeout=15.0)
    if not acquired:
        raise RuntimeError("Investigation concurrency limit reached. Please retry in a moment.")

    try:
        prediction: Optional[Prediction] = (
            db.query(Prediction).filter(Prediction.id == threat.prediction_id).first()
        )
        if not prediction:
            raise ValueError("Associated prediction record missing")

        flow: Optional[NetworkFlow] = (
            db.query(NetworkFlow).filter(NetworkFlow.id == prediction.flow_id).first()
        )
        if not flow:
            raise ValueError("Associated network flow record missing")

        threat.investigation_status = "running"
        threat.status = "Investigating"
        db.commit()

        # Correlate recent flows sharing source IP or category
        related_flows = (
            db.query(NetworkFlow)
            .filter(NetworkFlow.source_ip == flow.source_ip)
            .order_by(NetworkFlow.created_at.desc())
            .limit(25)
            .all()
        )
        correlated_peers = sorted({rf.destination_ip for rf in related_flows})

        initial_state: InvestigationState = {
            "threat_id": threat.id,
            "flow_record": {
                "id": flow.id,
                "source_ip": flow.source_ip,
                "destination_ip": flow.destination_ip,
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
            "prediction_record": {
                "id": prediction.id,
                "is_malicious": prediction.is_malicious,
                "threat_category": prediction.threat_category,
                "confidence_score": prediction.confidence_score,
                "risk_score": prediction.risk_score,
                "severity": prediction.severity,
                "detection_latency_ms": prediction.detection_latency_ms,
                "model_version": prediction.model_version,
            },
            "correlated_count": max(1, len(related_flows)),
            "correlated_ips": correlated_peers,
            "agent_traces": [],
            "timeline": [
                {
                    "timestamp": utcnow().isoformat(),
                    "agent": "Orchestrator",
                    "status": "started",
                    "detail": "Initialized 7-agent LangGraph investigation pipeline",
                }
            ],
        }

        if _COMPILED_GRAPH is not None:
            final_state = _COMPILED_GRAPH.invoke(initial_state)
        else:
            s = _detection_node(initial_state)
            s = _explainability_node(s)
            s = _investigation_node(s)
            s = _risk_assessment_node(s)
            s = _threat_intel_node(s)
            s = _response_node(s)
            final_state = _supervisor_node(s)

        traces = final_state.get("agent_traces", [])
        any_failed = any(t["status"] == "failed" for t in traces)
        total_ms = round(sum(float(t.get("execution_ms", 0.0)) for t in traces), 2)

        # Persist ShapExplanation if not yet stored for this prediction
        full_exp = final_state.get("explainability_output", {}).get("full_explanation")
        if full_exp:
            existing_exp = (
                db.query(ShapExplanation)
                .filter(ShapExplanation.prediction_id == prediction.id)
                .first()
            )
            if not existing_exp:
                db.add(
                    ShapExplanation(
                        prediction_id=prediction.id,
                        base_value=full_exp["base_value"],
                        predicted_score=full_exp["predicted_score"],
                        feature_values_json=full_exp["feature_values"],
                        shap_values_json=full_exp["shap_values"],
                        top_features_json=full_exp["top_features"],
                        explainer_type=full_exp["explainer_type"],
                    )
                )

        risk_out = final_state.get("risk_output", {})
        intel_out = final_state.get("threat_intel_output", {})
        resp_out = final_state.get("response_output", {})
        inv_out = final_state.get("investigation_output", {})

        investigation = Investigation(
            threat_id=threat.id,
            status="failed" if any_failed else "completed",
            summary=final_state.get("supervisor_summary", ""),
            llm_provider=final_state.get("llm_provider", "deterministic-evidence-fallback"),
            findings_json={
                "detection": final_state.get("detection_output", {}),
                "investigation": inv_out,
                "risk_assessment": risk_out,
                "threat_intel": intel_out,
                "shap_top_features": final_state.get("explainability_output", {}).get("top_features", []),
            },
            recommendations_json=resp_out.get("recommendations", []),
            timeline_json=final_state.get("timeline", []),
            total_latency_ms=total_ms,
        )
        db.add(investigation)
        db.flush()

        for trace in traces:
            db.add(
                AgentResult(
                    investigation_id=investigation.id,
                    agent_name=trace["agent_name"],
                    step_order=trace["step_order"],
                    status=trace["status"],
                    execution_ms=trace["execution_ms"],
                    output_json=trace["output"],
                    error_message=trace.get("error"),
                )
            )

        # Seed pending ResponseAction recommendations if none exist yet for this threat
        existing_actions = (
            db.query(ResponseAction).filter(ResponseAction.threat_id == threat.id).count()
        )
        if existing_actions == 0:
            for rec in resp_out.get("recommendations", []):
                db.add(
                    ResponseAction(
                        threat_id=threat.id,
                        action_type=rec["action_type"],
                        rationale=rec["rationale"],
                        status="pending",
                        is_simulated=True,
                    )
                )

        # Update Threat & Incident records
        if risk_out:
            threat.risk_score = risk_out.get("risk_score", threat.risk_score)
            threat.severity = risk_out.get("severity", threat.severity)
        threat.investigation_status = "failed" if any_failed else "completed"

        incident = db.query(Incident).filter(Incident.threat_id == threat.id).first()
        mitre_label = f"{intel_out.get('technique_id', '')} - {intel_out.get('technique_name', '')}".strip(" -")
        if incident:
            incident.severity = threat.severity
            incident.risk_score = threat.risk_score
            incident.mitre_technique = mitre_label
            incident.summary = investigation.summary
            incident.status = "investigating"
        else:
            db.add(
                Incident(
                    threat_id=threat.id,
                    title=f"{threat.threat_category} from {threat.source_ip}",
                    severity=threat.severity,
                    risk_score=threat.risk_score,
                    status="investigating",
                    mitre_technique=mitre_label,
                    summary=investigation.summary,
                )
            )

        db.commit()
        db.refresh(investigation)
        return investigation
    finally:
        _investigation_semaphore.release()
