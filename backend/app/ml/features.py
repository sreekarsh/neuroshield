"""Shared feature schema and leakage-free feature engineering for CIC-IDS2017 and NeuroShield flows."""
from __future__ import annotations

from typing import Any, Dict, List
import numpy as np
import pandas as pd

FEATURE_COLUMNS: List[str] = [
    "destination_port",
    "protocol_num",
    "bytes_sent",
    "bytes_received",
    "flow_duration",
    "active_time",
    "idle_time",
    "packet_count",
    "syn_flag_count",
    "bytes_per_sec",
    "packets_per_sec",
    "byte_ratio",
]

FEATURE_LABELS: Dict[str, str] = {
    "destination_port": "Destination Port",
    "protocol_num": "Protocol Code",
    "bytes_sent": "Bytes Sent (Fwd)",
    "bytes_received": "Bytes Received (Bwd)",
    "flow_duration": "Flow Duration (s)",
    "active_time": "Active Time (s)",
    "idle_time": "Idle Time (s)",
    "packet_count": "Total Packets",
    "syn_flag_count": "SYN Flag Count",
    "bytes_per_sec": "Flow Bytes / sec",
    "packets_per_sec": "Flow Packets / sec",
    "byte_ratio": "Fwd / Total Byte Ratio",
}

PROTOCOL_MAP: Dict[str, int] = {
    "TCP": 6,
    "UDP": 17,
    "ICMP": 1,
    "HTTP": 6,
    "HTTPS": 6,
    "SSH": 6,
    "DNS": 17,
}

ATTACK_CATEGORIES: List[str] = [
    "Normal",
    "DoS",
    "DDoS",
    "BruteForce",
    "PortScan",
    "WebAttack",
    "Botnet",
]


def encode_protocol(protocol: Any) -> int:
    if isinstance(protocol, (int, float)) and not np.isnan(protocol):
        return int(protocol)
    key = str(protocol or "TCP").strip().upper()
    return PROTOCOL_MAP.get(key, 6)


def normalize_cic_label(raw_label: Any) -> str:
    """Map raw CIC-IDS2017 label strings into supported NeuroShield intrusion categories."""
    text = str(raw_label or "BENIGN").strip().lower()
    if text in {"benign", "normal", "0"}:
        return "Normal"
    if "ddos" in text:
        return "DDoS"
    if "dos" in text or "heartbleed" in text:
        return "DoS"
    if "patator" in text or "brute" in text or "ssh" in text or "ftp" in text:
        return "BruteForce"
    if "portscan" in text or "scan" in text or "recon" in text:
        return "PortScan"
    if "web" in text or "xss" in text or "sql" in text:
        return "WebAttack"
    if "bot" in text or "infiltration" in text:
        return "Botnet"
    return "DoS"


def extract_features_dict(flow: Dict[str, Any]) -> Dict[str, float]:
    """Convert a single raw flow dictionary into the canonical 12 numeric features."""
    bytes_sent = float(flow.get("bytes_sent") if flow.get("bytes_sent") is not None else (flow.get("src_bytes") or 0))
    bytes_received = float(flow.get("bytes_received") if flow.get("bytes_received") is not None else (flow.get("dst_bytes") or 0))
    flow_duration = max(0.0, float(flow.get("flow_duration") or 0.0))
    active_time = max(0.0, float(flow.get("active_time") or 0.0))
    idle_time = max(0.0, float(flow.get("idle_time") or 0.0))
    packet_count = max(1.0, float(flow.get("packet_count") or 10.0))
    syn_flag_count = max(0.0, float(flow.get("syn_flag_count") or 0.0))
    destination_port = float(flow.get("destination_port") or 443.0)
    protocol_num = float(encode_protocol(flow.get("protocol", "TCP")))

    duration_safe = max(flow_duration, 0.05)
    total_bytes = max(0.0, bytes_sent + bytes_received)
    bytes_per_sec = float(flow.get("bytes_per_sec")) if flow.get("bytes_per_sec") is not None else total_bytes / duration_safe
    packets_per_sec = float(flow.get("packets_per_sec")) if flow.get("packets_per_sec") is not None else packet_count / duration_safe
    byte_ratio = bytes_sent / total_bytes if total_bytes > 0 else 0.5

    return {
        "destination_port": destination_port,
        "protocol_num": protocol_num,
        "bytes_sent": max(0.0, bytes_sent),
        "bytes_received": max(0.0, bytes_received),
        "flow_duration": flow_duration,
        "active_time": active_time,
        "idle_time": idle_time,
        "packet_count": packet_count,
        "syn_flag_count": syn_flag_count,
        "bytes_per_sec": max(0.0, bytes_per_sec),
        "packets_per_sec": max(0.0, packets_per_sec),
        "byte_ratio": float(np.clip(byte_ratio, 0.0, 1.0)),
    }


def flows_to_dataframe(flows: List[Dict[str, Any]]) -> pd.DataFrame:
    """Build an ordered DataFrame of canonical features from a list of flow dicts."""
    rows = [extract_features_dict(f) for f in flows]
    df = pd.DataFrame(rows, columns=FEATURE_COLUMNS)
    return df.replace([np.inf, -np.inf], np.nan).fillna(0.0)


def map_cicids_dataframe(raw_df: pd.DataFrame) -> pd.DataFrame:
    """Normalize a CIC-IDS2017 CSV DataFrame into canonical features + `label` column."""
    df = raw_df.copy()
    df.columns = [str(c).strip() for c in df.columns]

    def _col(names: List[str], default: float = 0.0) -> pd.Series:
        for name in names:
            if name in df.columns:
                return pd.to_numeric(df[name], errors="coerce").fillna(default)
        return pd.Series(default, index=df.index, dtype=float)

    dest_port = _col(["Destination Port", "destination_port"], 443.0)
    if "Protocol" in df.columns:
        proto = df["Protocol"].apply(encode_protocol).astype(float)
    elif "protocol" in df.columns:
        proto = df["protocol"].apply(encode_protocol).astype(float)
    else:
        proto = pd.Series(6.0, index=df.index)

    bytes_sent = _col(["Total Length of Fwd Packets", "bytes_sent", "src_bytes"], 0.0)
    bytes_recv = _col(["Total Length of Bwd Packets", "bytes_received", "dst_bytes"], 0.0)
    # CIC-IDS2017 Flow Duration is in microseconds; normalize to seconds if large
    raw_dur = _col(["Flow Duration", "flow_duration"], 1.0)
    flow_duration = np.where(raw_dur > 10_000, raw_dur / 1_000_000.0, raw_dur)
    flow_duration = pd.Series(np.maximum(flow_duration, 0.0), index=df.index)

    active_time = _col(["Active Mean", "active_time"], 0.0)
    active_time = pd.Series(np.where(active_time > 10_000, active_time / 1_000_000.0, active_time), index=df.index)

    idle_time = _col(["Idle Mean", "idle_time"], 0.0)
    idle_time = pd.Series(np.where(idle_time > 10_000, idle_time / 1_000_000.0, idle_time), index=df.index)

    fwd_pkts = _col(["Total Fwd Packets", "packet_count"], 5.0)
    bwd_pkts = _col(["Total Backward Packets"], 0.0)
    packet_count = np.maximum(1.0, fwd_pkts + bwd_pkts)
    syn_flag = _col(["SYN Flag Count", "syn_flag_count"], 0.0)

    duration_safe = np.maximum(flow_duration, 0.05)
    total_bytes = np.maximum(0.0, bytes_sent + bytes_recv)
    bytes_per_sec = _col(["Flow Bytes/s", "bytes_per_sec"], np.nan)
    bytes_per_sec = bytes_per_sec.fillna(total_bytes / duration_safe)

    packets_per_sec = _col(["Flow Packets/s", "packets_per_sec"], np.nan)
    packets_per_sec = packets_per_sec.fillna(packet_count / duration_safe)

    byte_ratio = np.where(total_bytes > 0, bytes_sent / total_bytes, 0.5)

    out = pd.DataFrame(
        {
            "destination_port": dest_port,
            "protocol_num": proto,
            "bytes_sent": np.maximum(0.0, bytes_sent),
            "bytes_received": np.maximum(0.0, bytes_recv),
            "flow_duration": flow_duration,
            "active_time": np.maximum(0.0, active_time),
            "idle_time": np.maximum(0.0, idle_time),
            "packet_count": packet_count,
            "syn_flag_count": np.maximum(0.0, syn_flag),
            "bytes_per_sec": np.maximum(0.0, bytes_per_sec),
            "packets_per_sec": np.maximum(0.0, packets_per_sec),
            "byte_ratio": np.clip(byte_ratio, 0.0, 1.0),
        },
        index=df.index,
    )
    out = out.replace([np.inf, -np.inf], np.nan).dropna()

    label_col = next((c for c in ["Label", "label", "threat_category"] if c in df.columns), None)
    if label_col:
        out["label"] = df.loc[out.index, label_col].apply(normalize_cic_label)
    return out
