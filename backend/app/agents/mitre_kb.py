"""Local MITRE ATT&CK knowledge base for supported intrusion categories."""
from __future__ import annotations

from typing import Any, Dict

MITRE_ATTACK_KB: Dict[str, Dict[str, Any]] = {
    "DoS": {
        "technique_id": "T1498",
        "technique_name": "Network Denial of Service",
        "tactic": "Impact",
        "sub_techniques": ["T1498.001 (Direct Network Flood)", "T1499 (Endpoint Denial of Service)"],
        "indicators": ["High packet/byte rate", "Elevated SYN flags", "Asymmetric response bytes"],
        "reference": "https://attack.mitre.org/techniques/T1498/",
        "confidence": "Moderate-High",
        "uncertainty": "Flow telemetry alone cannot distinguish intentional stress testing from volumetric DoS without host service logs.",
    },
    "DDoS": {
        "technique_id": "T1498.001",
        "technique_name": "Direct Network Flood (Distributed)",
        "tactic": "Impact",
        "sub_techniques": ["T1498.002 (Reflection Amplification)"],
        "indicators": ["Extreme packet velocity", "SYN flood signature", "Short-lived burst flows"],
        "reference": "https://attack.mitre.org/techniques/T1498/001/",
        "confidence": "High",
        "uncertainty": "Distributed attribution requires correlating multiple upstream source subnets.",
    },
    "BruteForce": {
        "technique_id": "T1110",
        "technique_name": "Brute Force",
        "tactic": "Credential Access",
        "sub_techniques": ["T1110.001 (Password Guessing)", "T1110.003 (Password Spraying)"],
        "indicators": ["Repeated connections to SSH/RDP/FTP ports (22, 3389, 21)", "Compact symmetric payloads"],
        "reference": "https://attack.mitre.org/techniques/T1110/",
        "confidence": "Moderate-High",
        "uncertainty": "Authentication success/failure cannot be confirmed from NetFlow without auth daemon logs.",
    },
    "PortScan": {
        "technique_id": "T1046",
        "technique_name": "Network Service Discovery",
        "tactic": "Discovery",
        "sub_techniques": [],
        "indicators": ["Tiny SYN-only flows", "Short flow duration", "Minimal response bytes"],
        "reference": "https://attack.mitre.org/techniques/T1046/",
        "confidence": "Moderate",
        "uncertainty": "Authorized vulnerability scanners exhibit identical flow patterns unless allowlisted.",
    },
    "WebAttack": {
        "technique_id": "T1190",
        "technique_name": "Exploit Public-Facing Application",
        "tactic": "Initial Access",
        "sub_techniques": ["T1059 (Command and Scripting Interpreter)"],
        "indicators": ["Elevated HTTP/HTTPS request/response sizes", "Ports 80/443/8443"],
        "reference": "https://attack.mitre.org/techniques/T1190/",
        "confidence": "Moderate",
        "uncertainty": "Confirm payload-level SQLi/XSS vectors using WAF or reverse-proxy logs.",
    },
    "Botnet": {
        "technique_id": "T1071",
        "technique_name": "Application Layer Protocol (C2 Beaconing)",
        "tactic": "Command and Control",
        "sub_techniques": ["T1071.001 (Web Protocols)", "T1071.004 (DNS)"],
        "indicators": ["Long-lived flow duration", "Periodic idle/active intervals"],
        "reference": "https://attack.mitre.org/techniques/T1071/",
        "confidence": "Moderate",
        "uncertainty": "Long-lived sessions may also represent legitimate persistent telemetry or WebSocket streams.",
    },
    "Normal": {
        "technique_id": "NONE",
        "technique_name": "Baseline Benign Traffic",
        "tactic": "None",
        "sub_techniques": [],
        "indicators": ["Flow metrics within normal statistical bounds"],
        "reference": "https://attack.mitre.org/",
        "confidence": "High",
        "uncertainty": "Low-and-slow anomalies remain possible if features mimic baseline traffic.",
    },
}


def lookup_mitre_mapping(category: str) -> Dict[str, Any]:
    return MITRE_ATTACK_KB.get(category, MITRE_ATTACK_KB["DoS"])
