# NeuroShield - Running the Application

## Quick Start (Development Mode)

The application requires both backend and frontend servers to run concurrently.

### 1. Start the Backend Server

```bash
# Navigate to project root (same directory as main.py)
cd /Users/admin/Desktop/projects/neuroshield

# Start FastAPI server
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

The backend will be available at `http://localhost:8000`

### 2. Start the Frontend Server

```bash
# Open a new terminal
cd /Users/admin/Desktop/projects/neuroshield/frontend

# Start Vite dev server
npm run dev
```

The frontend will be available at `http://localhost:5173`

## Configuration

- **Frontend proxy**: The Vite config proxies `/api/*` requests to `http://localhost:8000`
- **Backend**: FastAPI running on port 8000
- **Frontend**: React + Vite on port 5173

## Troubleshooting

### Connection Refused / ECONNREFUSED

This error means the backend is not running. Make sure:
1. The backend server is started (step 1 above)
2. You're seeing "NeuroShield API initialized successfully" in the backend logs
3. You can access `http://localhost:8000/api/health` directly in a browser

### Port Already in Use

If port 8000 is already in use:
- Kill the existing process: `lsof -ti:8000 | pkill`
- Or change the port in both `vite.config.ts` and the uvicorn command

### Dependencies Missing

Install Python dependencies:
```bash
pip install -r requirements.txt
```

Install frontend dependencies:
```bash
cd frontend && npm install
```