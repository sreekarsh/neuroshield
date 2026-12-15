export interface PageGuideSection {
  overview: string
  steps: string[]
  metrics: Array<{ label: string; description: string }>
  proTip: string
}

export interface PageGuideConfig {
  title: string
  route: string
  badge: string
  guide: PageGuideSection
}

export const PAGE_GUIDES: Record<string, PageGuideConfig> = {
  '/dashboard': {
    title: 'Security Operations Dashboard',
    route: '/dashboard',
    badge: 'Live SOC Command',
    guide: {
      overview:
        'Your real-time command center for monitoring network traffic, running CIC-IDS2017 dataset replay simulations, and watching the 7-stage Multi-Agent Investigation Pipeline triage threats autonomously.',
      steps: [
        'Load a CIC-IDS2017 CSV dataset (or use the default loaded dataset) and choose your replay speed (1x to 16x).',
        'Toggle "Auto-Contain High Risk (> 95)" if you want critical threats automatically contained, then click Start Simulation.',
        'Watch KPIs, the Normal vs. Malicious activity chart, Threat & Severity Breakdown, and the 7-agent pipeline update live, or click Save to Vault to archive the run.',
      ],
      metrics: [
        { label: 'Total Flows Analyzed', description: 'Cumulative network flows classified by XGBoost, split into normal vs. malicious.' },
        { label: 'Active Incidents', description: 'Unresolved malicious detections currently awaiting analyst triage or containment.' },
        { label: 'Avg Detection Latency', description: 'Mean per-flow ML inference time in milliseconds.' },
        { label: '7-Agent Pipeline', description: 'Live state transitions across Detection, Explainability, Investigation, RiskAssessment, ThreatIntel, Response, and Supervisor.' },
      ],
      proTip:
        'Drag & drop any CIC-IDS2017 CSV anywhere on the dashboard (or click × on the dataset pill to swap files). Shortcuts: Space = Pause/Resume, R = Refresh, C = Clear.',
    },
  },
  '/detection': {
    title: 'Threat Detection Engine',
    route: '/detection',
    badge: 'XGBoost Inference',
    guide: {
      overview:
        'Test individual network flows or upload bulk CSV datasets directly into the trained XGBoost intrusion detection model to inspect classification verdicts and risk scores.',
      steps: [
        'Choose Manual Flow Entry to test a single packet/flow, or pick a built-in preset (DoS Flood, SSH Brute Force, Normal HTTPS).',
        'Alternatively, switch to CSV Upload to batch-score hundreds of CIC-IDS2017 rows at once.',
        'Review the predicted attack category, confidence score, and risk level in Prediction History.',
      ],
      metrics: [
        { label: 'Risk Score (0–100)', description: 'Normalized threat severity computed from model confidence and attack class.' },
        { label: 'Confidence %', description: 'XGBoost softmax probability for the predicted traffic class.' },
        { label: 'Prediction History', description: 'Persisted database log of all manual and batch-scored flows.' },
      ],
      proTip:
        'Try the DoS Flood preset first to see how high SYN flag counts and short flow durations immediately trigger a Critical verdict.',
    },
  },
  '/threats': {
    title: 'Threat Center',
    route: '/threats',
    badge: 'Alert Triage',
    guide: {
      overview:
        'Centralized triage queue for all detected malicious flows, enriched with severity levels, attack categories, and MITRE ATT&CK technique mappings.',
      steps: [
        'Filter alerts by severity (Critical, High, Medium, Low) or search by Threat ID and IP.',
        'Inspect MITRE ATT&CK tactic and technique tags (e.g., T1498 Network DoS, T1046 Port Scan).',
        'Select threats to escalate to Investigation or trigger SOAR containment.',
      ],
      metrics: [
        { label: 'MITRE ATT&CK Tags', description: 'Standardized adversary tactics and techniques mapped automatically by ThreatIntel.' },
        { label: 'Severity Badge', description: 'Risk-tier classification driving SLA priority and auto-containment.' },
      ],
      proTip:
        'Sort by Critical first during an active incident so high-confidence DDoS and BruteForce alerts are contained before lateral movement.',
    },
  },
  '/investigation': {
    title: 'Incident Investigation',
    route: '/investigation',
    badge: '7-Agent Forensics',
    guide: {
      overview:
        'Deep-dive forensic workspace showing how NeuroShield’s 7 autonomous LangGraph agents collaborate to correlate evidence, assess risk, and recommend containment.',
      steps: [
        'Select an active threat from the incident selector at the top.',
        'Review the 7-agent execution timeline and reasoning trace from Detection through Supervisor.',
        'Examine correlated attacker telemetry and MITRE ATT&CK context before approving response.',
      ],
      metrics: [
        { label: 'Agent Execution Trace', description: 'Step-by-step reasoning and latency for each of the 7 SOC agents.' },
        { label: 'Correlated Evidence', description: 'Flow features, port targets, and historical attacker activity.' },
      ],
      proTip:
        'Use Investigation when a client asks "how did the AI reach this conclusion?"—every agent’s decision is logged transparently.',
    },
  },
  '/explainable-ai': {
    title: 'Explainable AI (SHAP)',
    route: '/explainable-ai',
    badge: 'Glass-Box ML',
    guide: {
      overview:
        'Translates XGBoost predictions into human-readable SHAP (SHapley Additive exPlanations) feature attributions so analysts never have to trust a black-box verdict.',
      steps: [
        'Select any flow from the Predictions list on the left (up to the latest 100 flows).',
        'Inspect the Local SHAP Feature Contribution chart to see which features pushed risk up (red) or down (green).',
        'Click Export SHAP PDF to save a printable forensic explanation.',
      ],
      metrics: [
        { label: 'Local SHAP Delta', description: 'Exact positive or negative contribution of each network feature to this specific prediction.' },
        { label: 'Global Feature Importance', description: 'Offline-cached mean(|SHAP|) ranking across the entire CIC-IDS2017 model.' },
      ],
      proTip:
        'If Destination Port or Fwd/Total Byte Ratio shows a large positive SHAP bar, it means that exact feature drove the malicious classification.',
    },
  },
  '/response': {
    title: 'SOAR Response & Containment',
    route: '/response',
    badge: 'Human-in-the-Loop',
    guide: {
      overview:
        'Automated and human-approved Security Orchestration, Automation, and Response (SOAR) workspace for executing firewall blocks and resolving incidents.',
      steps: [
        'Review pending containment actions generated by the Response agent or Auto-Contain.',
        'Inspect the generated firewall/mitigation command and target IP.',
        'Click Approve, Simulate, or Reject to update the incident lifecycle with analyst attribution.',
      ],
      metrics: [
        { label: 'Pending Actions', description: 'Playbooks awaiting human-in-the-loop (HITL) sign-off.' },
        { label: 'Containment Rate', description: 'Percentage of malicious incidents successfully mitigated.' },
      ],
      proTip:
        'Rejecting a false positive immediately updates the dashboard’s active/resolved counts and logs an audit trail.',
    },
  },
  '/reports': {
    title: 'Executive & Forensic Reports',
    route: '/reports',
    badge: 'Compliance Export',
    guide: {
      overview:
        'Generates structured executive summaries and forensic incident reports for stakeholders, audits, and compliance reviews.',
      steps: [
        'Select the reporting timeframe or target simulation run.',
        'Review the aggregated threat breakdown, containment summary, and MITRE coverage.',
        'Export the report to PDF for offline distribution.',
      ],
      metrics: [
        { label: 'Executive Risk Summary', description: 'High-level posture score and incident resolution metrics.' },
        { label: 'Audit Trail', description: 'Timestamped record of analyst and SOAR actions.' },
      ],
      proTip:
        'Run a full 500-row simulation, save it to the Vault, and export a report here for a complete end-to-end client deliverable.',
    },
  },
  '/metrics': {
    title: 'Model & System Metrics',
    route: '/metrics',
    badge: 'ML Observability',
    guide: {
      overview:
        'Monitors XGBoost model health, benchmark accuracy (F1, Precision, Recall), inference latency, and MITRE ATT&CK detection coverage.',
      steps: [
        'Review held-out CIC-IDS2017 benchmark scores at the top.',
        'Monitor live inference latency and prediction confidence distributions.',
        'Check the MITRE ATT&CK Coverage Matrix to see which techniques have been observed.',
      ],
      metrics: [
        { label: 'XGBoost F1-Score', description: 'Harmonic mean of precision and recall on held-out test traffic.' },
        { label: 'Inference Throughput', description: 'Flows classified per second without blocking the UI.' },
      ],
      proTip:
        'Keep an eye on Avg Detection Latency during 16x replay to verify the backend micro-batching stays under 10 ms.',
    },
  },
  '/vault': {
    title: 'Simulation Vault',
    route: '/vault',
    badge: 'Immutable Snapshots',
    guide: {
      overview:
        'Stores point-in-time snapshots of completed simulation runs with SHA-256 integrity hashes for reproducible demos and audit verification.',
      steps: [
        'Click "Save to Vault" on the Dashboard after completing a simulation.',
        'Browse saved snapshots here to compare total flows, malicious counts, and average latency.',
        'Verify the SHA-256 badge or export snapshot records.',
      ],
      metrics: [
        { label: 'SHA-256 Verified', description: 'Cryptographic hash ensuring the snapshot payload has not been tampered with.' },
        { label: 'Avg Latency (ms)', description: 'Persisted mean inference latency recorded during that simulation run.' },
      ],
      proTip:
        'Save a baseline "All Attacks" snapshot so you can always demonstrate historical results even after clearing the live Dashboard.',
    },
  },
  '/users': {
    title: 'User & Role Management',
    route: '/users',
    badge: 'RBAC Admin',
    guide: {
      overview:
        'Manage SOC analyst accounts, role-based access control (Admin vs. Analyst), and account status across your workspace.',
      steps: [
        'Review registered analysts, their roles, and last login timestamps.',
        'Promote or demote user roles as needed (Admin-only).',
        'Monitor active vs. invited accounts.',
      ],
      metrics: [
        { label: 'Role (Admin / User)', description: 'Controls access to administrative actions and user management.' },
        { label: 'Last Login', description: 'Most recent authenticated session timestamp.' },
      ],
      proTip:
        'Each user account has isolated preferences and Vault snapshots.',
    },
  },
  '/profile': {
    title: 'Analyst Profile',
    route: '/profile',
    badge: 'Identity',
    guide: {
      overview:
        'View your authenticated analyst identity, role permissions, and recent session details.',
      steps: [
        'Verify your display name, email, and assigned SOC role.',
        'Jump to Settings to update your avatar, bio, or password.',
      ],
      metrics: [
        { label: 'Account Status', description: 'Current standing of your SOC workspace credentials.' },
      ],
      proTip:
        'Changes to your display name or avatar in Settings immediately sync across the top bar and sidebar.',
    },
  },
  '/settings': {
    title: 'Workspace Settings',
    route: '/settings',
    badge: 'Preferences & Security',
    guide: {
      overview:
        'Configure your analyst profile, password & 2FA security, notification channels, dark-mode theme, and privacy/data export controls.',
      steps: [
        'Update your Account details or upload a custom avatar.',
        'Use Security to rotate your password or toggle MFA.',
        'Customize Notifications, Appearance, and Privacy—or export/delete your account data.',
      ],
      metrics: [
        { label: 'Database Synced', description: 'All preferences persist to your user record in the backend database.' },
        { label: 'JSON Data Export', description: 'Downloads your profile, preferences, and Vault snapshots.' },
      ],
      proTip:
        'Use Request Export under Privacy anytime you need a portable backup of your workspace preferences and Vault history.',
    },
  },
}
