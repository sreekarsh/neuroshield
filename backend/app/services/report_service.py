"""PDF and CSV report generation from real database records."""
from __future__ import annotations

import csv
import io
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.entities import Investigation, Prediction, Report, ResponseAction, ShapExplanation, Threat

try:
    from fpdf import FPDF  # type: ignore
    from fpdf.enums import XPos, YPos  # type: ignore

    HAS_FPDF = True
except Exception:
    HAS_FPDF = False


def _ascii_safe(text: object) -> str:
    return str(text or "").encode("latin-1", "replace").decode("latin-1")


def build_report_payload(db: Session, threat_id: Optional[str] = None) -> Dict[str, Any]:
    if threat_id:
        threats = db.query(Threat).filter(Threat.id == threat_id).all()
    else:
        threats = db.query(Threat).order_by(Threat.created_at.desc()).limit(25).all()

    rows: List[Dict[str, Any]] = []
    for threat in threats:
        pred = db.query(Prediction).filter(Prediction.id == threat.prediction_id).first()
        inv = (
            db.query(Investigation)
            .filter(Investigation.threat_id == threat.id)
            .order_by(Investigation.created_at.desc())
            .first()
        )
        shap_exp = (
            db.query(ShapExplanation)
            .filter(ShapExplanation.prediction_id == threat.prediction_id)
            .first()
        )
        actions = db.query(ResponseAction).filter(ResponseAction.threat_id == threat.id).all()

        rows.append(
            {
                "threat": threat,
                "prediction": pred,
                "investigation": inv,
                "shap": shap_exp,
                "actions": actions,
            }
        )
    return {"items": rows, "count": len(rows)}


def generate_csv_bytes(db: Session, report: Report) -> bytes:
    payload = build_report_payload(db, report.threat_id)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Report ID",
            "Generated At",
            "Threat ID",
            "Source IP",
            "Destination IP",
            "Category",
            "Severity",
            "Risk Score",
            "Confidence",
            "Investigation Status",
            "Top SHAP Features",
            "Investigation Summary",
            "Response Statuses",
        ]
    )

    for item in payload["items"]:
        t: Threat = item["threat"]
        p: Optional[Prediction] = item["prediction"]
        inv: Optional[Investigation] = item["investigation"]
        shap_exp: Optional[ShapExplanation] = item["shap"]
        actions: List[ResponseAction] = item["actions"]

        shap_str = ""
        if shap_exp and shap_exp.top_features_json:
            shap_str = "; ".join(
                f"{f.get('feature')}:{f.get('shap_value')}" for f in shap_exp.top_features_json[:4]
            )
        act_str = "; ".join(f"{a.action_type}={a.status}" for a in actions) or "none"

        writer.writerow(
            [
                report.id,
                report.created_at.isoformat() if report.created_at else "",
                t.id,
                t.source_ip,
                t.destination_ip,
                t.threat_category,
                t.severity,
                t.risk_score,
                round(p.confidence_score, 4) if p else "",
                t.investigation_status,
                shap_str,
                (inv.summary if inv else "").replace("\n", " "),
                act_str,
            ]
        )

    return buf.getvalue().encode("utf-8")


def generate_pdf_bytes(db: Session, report: Report) -> bytes:
    payload = build_report_payload(db, report.threat_id)
    if not HAS_FPDF:
        # Pure-Python minimal valid PDF-1.4 fallback when fpdf2 is not installed
        lines = [
            f"NeuroShield Security Report | ID: {report.id}",
            f"Generated: {report.created_at.isoformat() if report.created_at else ''}",
            f"Threats included: {payload['count']}",
            "",
        ]
        for item in payload["items"]:
            t: Threat = item["threat"]
            inv: Optional[Investigation] = item["investigation"]
            lines.append(f"- {t.id[:8]} | {t.threat_category} | {t.severity} | Risk {t.risk_score} | {t.source_ip}")
            if inv and inv.summary:
                lines.append(f"  Summary: {_ascii_safe(inv.summary)[:100]}")

        def _pdf_escape(s: str) -> str:
            return _ascii_safe(s).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

        text_ops = ["BT", "/F1 11 Tf", "50 760 Td", "14 TL"]
        for idx, line in enumerate(lines[:45]):
            safe_line = _pdf_escape(line)
            if idx == 0:
                text_ops.append(f"({safe_line}) Tj")
            else:
                text_ops.append(f"T* ({safe_line}) Tj")
        text_ops.append("ET")
        stream_data = "\n".join(text_ops).encode("latin-1", errors="replace")

        objs = [
            b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
            b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
            f"4 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("latin-1") + stream_data + b"\nendstream\nendobj\n",
            b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        ]
        out = bytearray(b"%PDF-1.4\n")
        offsets = [0]
        for obj in objs:
            offsets.append(len(out))
            out.extend(obj)
        xref_pos = len(out)
        out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
        out.extend(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1"))
        return bytes(out)

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Header bar
    pdf.set_fill_color(11, 17, 32)
    pdf.rect(0, 0, 210, 32, "F")
    pdf.set_text_color(34, 211, 238)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_xy(12, 8)
    pdf.cell(
        0,
        8,
        "NeuroShield Threat & Investigation Report",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.set_text_color(148, 163, 184)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_x(12)
    pdf.cell(
        0,
        6,
        _ascii_safe(
            f"Report ID: {report.id}  |  Generated: {report.created_at.strftime('%Y-%m-%d %H:%M UTC') if report.created_at else ''}  |  Analyst: {report.created_by or 'system'}"
        ),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )

    pdf.set_y(38)
    pdf.set_x(pdf.l_margin)
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(
        0,
        8,
        f"Executive Summary ({payload['count']} Threat Record(s))",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.set_font("Helvetica", "", 10)
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(
        pdf.epw,
        5,
        _ascii_safe(
            report.summary_text
            or "This report summarizes machine learning predictions, SHAP feature attributions, seven-agent LangGraph investigation findings, and controlled response simulation statuses."
        ),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(4)

    for idx, item in enumerate(payload["items"], start=1):
        t: Threat = item["threat"]
        p: Optional[Prediction] = item["prediction"]
        inv: Optional[Investigation] = item["investigation"]
        shap_exp: Optional[ShapExplanation] = item["shap"]
        actions: List[ResponseAction] = item["actions"]

        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_fill_color(241, 245, 249)
        pdf.cell(
            pdf.epw,
            8,
            _ascii_safe(f"{idx}. {t.threat_category} [{t.severity}] - Risk {t.risk_score}/100 ({t.source_ip} -> {t.destination_ip})"),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
            fill=True,
        )
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "", 9)
        pdf.cell(
            pdf.epw,
            6,
            _ascii_safe(
                f"Threat ID: {t.id} | Investigation: {t.investigation_status} | Confidence: {round((p.confidence_score if p else 0) * 100, 1)}% | Latency: {p.detection_latency_ms if p else 0} ms"
            ),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

        if shap_exp and shap_exp.top_features_json:
            top_str = ", ".join(
                f"{f.get('label', f.get('feature'))}: {f.get('shap_value'):+.4f}"
                for f in shap_exp.top_features_json[:4]
            )
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(pdf.epw, 5, _ascii_safe(f"SHAP Attribution: {top_str}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        if inv and inv.summary:
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(pdf.epw, 5, _ascii_safe(f"Multi-Agent Summary: {inv.summary}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        if actions:
            act_str = "; ".join(f"{a.action_type} [{a.status}]" for a in actions)
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(pdf.epw, 5, _ascii_safe(f"Response Actions (Simulated): {act_str}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        pdf.ln(3)

    raw = pdf.output()
    return bytes(raw) if isinstance(raw, (bytes, bytearray)) else str(raw).encode("latin-1")
