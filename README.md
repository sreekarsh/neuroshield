# NeuroShield: Explainable Multi-Agent AI Framework for Cyber Threat Detection, Investigation & Response

**Tagline:** *Detect. Explain. Investigate. Respond.*

NeuroShield is a full-stack cybersecurity research platform combining compact machine-learning intrusion detection, on-demand **SHAP** explainability, a **7-agent LangGraph** investigation pipeline, controlled human-approved response simulations, and downloadable **PDF/CSV** reports — designed to run within **$0/month free-tier cloud limits** (Neon PostgreSQL + Render + Vercel/Render Static + Google Colab).

## Key Capabilities

- **ML Intrusion Detection**: Compares Logistic Regression, Random Forest, and XGBoost offline on CIC-IDS2017-aligned flow features; deploys a compact `88 KB` serialized `joblib` bundle for fast, low-memory inference.
- **SHAP Explainable AI**: Computes on-demand local feature attributions (`TreeExplainer`) per prediction alongside offline-cached global feature importance.
- **7-Agent LangGraph Investigation**:
  1. `DetectionAgent` — ML inference evidence
  2. `ExplainabilityAgent` — SHAP attribution drivers
  3. `InvestigationAgent` — Database flow correlation
  4. `RiskAssessmentAgent` — Calibrated `0–100` risk score & severity
  5. `ThreatIntelAgent` — Local MITRE ATT&CK technique mapping + uncertainty notes
  6. `ResponseAgent` — Safe, simulated mitigations gated by human approval
  7. `SupervisorAgent` — Synthesizes the consolidated incident brief (optional Gemini API with deterministic evidence fallback)
- **Live Network Monitoring (Dataset Replay)**: Simulated real-time monitoring via bounded REST replay of `backend/artifacts/demo_flows.csv` with Start, Pause, Resume, Stop, and speed controls.
- **Controlled Response Center**: Analyst Approve / Reject (with reason) / Simulate workflow with audit logging and explicit simulation-only safeguards.
- **Database-Backed Reports**: Generate and download formatted PDF (`fpdf2`) and CSV reports.

## Project Structure

```text
neuroshield/
├── frontend/                  # React + Vite + TypeScript + Tailwind + Recharts
│   ├── src/
│   │   ├── components/        # Brand logo, layout, dashboard widgets
│   │   ├── lib/               # API client & download helpers
│   │   └── pages/             # Landing, Login, Register, Dashboard, Detection, XAI, Investigation, Threats, Response, Reports, Metrics, Users, Settings
│   └── vercel.json            # SPA route rewrites
├── backend/                   # FastAPI + SQLAlchemy + LangGraph + SHAP
│   ├── app/
│   │   ├── api/               # REST API routes (/api/*)
│   │   ├── agents/            # 7-agent LangGraph pipeline & MITRE KB
│   │   ├── core/              # Config, Neon/SQLite DB engine, JWT/RBAC/rate limit
│   │   ├── ml/                # Feature schema, inference, on-demand SHAP
│   │   ├── models/            # 12 SQLAlchemy ORM tables
│   │   ├── schemas/           # Pydantic v2 validation schemas
│   │   └── services/          # PDF/CSV reports & initial DB seeding
│   ├── artifacts/             # Compact model_bundle.joblib, metrics_summary.json, demo_flows.csv
│   ├── tests/                 # Pytest API integration suite
│   ├── main.py                # FastAPI entrypoint
│   └── requirements.txt
├── training/
│   ├── notebooks/train_model.ipynb
│   └── train_model.py         # Offline CIC-IDS2017 training & evaluation script
├── docs/DEPLOYMENT.md
├── render.yaml
└── .env.example
```

## Quick Start (Local Development)

### 1. Offline ML Training (already pre-generated in `backend/artifacts/`)
```powershell
.\backend\venv\Scripts\python.exe training\train_model.py
```

### 2. Backend (FastAPI)
```powershell
cd backend
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
API docs: `http://localhost:8000/docs`

Demo accounts seeded automatically on first boot:
- **Admin**: `admin@neuroshield.org` / `Admin@12345`
- **Analyst**: `demo@neuroshield.test` / `password123`

### 3. Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 4. Run Tests & Checks
```powershell
# Backend API integration tests
.\backend\venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend typecheck & production build
cd frontend
npm run typecheck
npm run build
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Neon PostgreSQL, Render, and Vercel deployment steps.
