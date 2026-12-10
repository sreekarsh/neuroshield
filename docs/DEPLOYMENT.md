# NeuroShield Free-Tier Deployment & Operations Guide

NeuroShield is engineered to run at **$0/month** across Neon PostgreSQL, Render, Vercel (if eligible under Hobby terms), and Google Colab.

## 1. Database Setup (Neon PostgreSQL Free Tier)
1. Create a free Neon project and copy the connection string (including `?sslmode=require`).
2. Set `DATABASE_URL` in Render's environment variables to that Neon URI.
3. On startup, FastAPI automatically creates all 12 SQLAlchemy tables (`users`, `network_flows`, `predictions`, `threats`, `incidents`, `investigations`, `agent_results`, `shap_explanations`, `response_actions`, `model_metrics`, `reports`, `audit_logs`) and seeds baseline metrics + sample analyzed flows.
4. Engine pooling is capped (`pool_size=5, max_overflow=5, pool_pre_ping=True`) to stay within free-tier connection limits.

## 2. Offline ML Training (Google Colab)
1. Open `training/notebooks/train_model.ipynb` in Google Colab (or run `python training/train_model.py` locally).
2. Optionally mount CIC-IDS2017 CSVs and pass `--data-dir /path/to/MachineLearningCSV`.
3. Commit the generated compact artifacts (`backend/artifacts/model_bundle.joblib`, `metrics_summary.json`, `demo_flows.csv`). Do **not** run large model training on Render's free tier.

## 3. Backend Deployment (Render Free Web Service)
- Blueprint: `render.yaml` (`rootDir: backend`)
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1`
- Health Check Path: `/api/health`
- Required Env Vars: `DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS`
- Optional Env Vars: `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `ALLOW_REGISTRATION=false` (to lock registration for private client demos)

## 4. Frontend Deployment (Render Static Site or Vercel)
- Root Directory: `frontend`
- Build Command: `npm ci && npm run build`
- Output Directory: `dist`
- SPA Rewrite: configured in `render.yaml` and `frontend/vercel.json`.
- Env Var: `VITE_API_URL=https://your-render-backend.onrender.com`
- Cold Starts: The UI shows a backend status pill in the header and a cold-start banner with a manual Retry button without sending artificial keep-alive pings.
