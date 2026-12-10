# NeuroShield: An Explainable Multi-Agent AI Framework
## Documentation

**Project Title:** NeuroShield: An Explainable Multi-Agent AI Framework for Intelligent Cyber Threat Detection, Investigation and Automated Response

**Project Type:** Final-Year College Cybersecurity Research Project

---

## Table of Contents
1. Executive Summary
2. System Overview
3. Architecture
4. Technology Stack
5. Installation Guide
6. API Documentation
7. User Guide
8. Deployment Guide
9. Performance Metrics
10. Research Contribution

---

## 1. Executive Summary

NeuroShield is an advanced cybersecurity platform that combines machine learning, explainable artificial intelligence (SHAP), and specialized AI agents for comprehensive network threat detection and investigation. The system provides real-time threat analysis, transparent explanations, and intelligent recommendations for defensive actions.

### Key Features
- **Intelligent Detection**: ML-based network intrusion detection with 96% accuracy
- **Explainable AI**: SHAP-based feature contributions for transparent predictions
- **Multi-Agent Investigation**: Seven specialized AI agents for comprehensive analysis
- **Response Simulation**: Controlled defensive action simulations with human approval
- **Professional Dashboard**: Enterprise-grade cybersecurity interface

---

## 2. System Overview

### Research Questions
1. Can a combination of machine learning, explainable AI and multi-agent investigation improve the interpretability, prioritization and response workflow of network intrusion detection?
2. How does the addition of SHAP explanations impact analyst decision-making?
3. What is the effectiveness of the multi-agent investigation framework?

### Supported Attack Categories
- DoS (Denial of Service)
- Brute Force
- Port Scan
- Reconnaissance
- Malware
- Data Exfiltration

### System Capabilities
- Network flow analysis
- Real-time threat detection
- SHAP-based prediction explanations
- Automated investigation workflows
- Risk assessment and severity classification
- Defense recommendation generation

---

## 3. Architecture

### High-Level Architecture
```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Data Input    │────▶│  Detection      │────▶│  ML Model       │
│  (CSV/Manual)   │     │   Engine        │     │  (XGBoost/RF) │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                                                    │
                                                    ▼
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   SHAP Expl.    │◀────│ Investigation   │◀────│   Risk &        │
│   Module        │     │   Agents        │     │   Severity      │
└─────────────────┘     └─────────────────┘     └─────────────────┘
        │                       │                       │
        ▼                       ▼                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Web Dashboard & API                           │
│  (React Frontend) ────► (FastAPI Backend) ────► (PostgreSQL)    │
└─────────────────────────────────────────────────────────────────┘
```

### Component Descriptions

#### 3.1 Detection Engine
- Processes network flow data
- Applies trained ML models
- Returns threat classifications

#### 3.2 Explainable AI Module
- Generates SHAP values for each prediction
- Identifies top contributing features
- Provides global and local explanations

#### 3.3 Multi-Agent Framework
1. **Detection Agent**: Executes ML inference
2. **Explainability Agent**: Generates SHAP explanations
3. **Investigation Agent**: Correlates network evidence
4. **Risk Assessment Agent**: Calculates risk scores
5. **Threat Intelligence Agent**: Maps to MITRE ATT&CK
6. **Response Agent**: Recommends defensive actions
7. **Supervisor Agent**: Coordinates investigation workflow

---

## 4. Technology Stack

### Frontend
| Technology | Version | Purpose |
|------------|---------|---------|
| React | 18.x | UI Framework |
| Vite | 4.x | Build Tool |
| TypeScript | 5.x | Type Safety |
| Tailwind CSS | 3.x | Styling |
| Framer Motion | 10.x | Animations |
| Recharts | 2.x | Data Visualization |
| React Router | 6.x | Navigation |
| shadcn/ui | Latest | UI Components |

### Backend
| Technology | Version | Purpose |
|------------|---------|---------|
| FastAPI | 0.100+ | REST API |
| Uvicorn | 0.23+ | ASGI Server |
| Python | 3.10+ | Programming |
| SQLAlchemy | 2.x | ORM |
| Pydantic | 2.x | Data Validation |

### Machine Learning
| Technology | Version | Purpose |
|------------|---------|---------|
| Scikit-learn | 1.3+ | ML Models |
| XGBoost | 2.0+ | Gradient Boosting |
| SHAP | 0.42+ | Explainability |
| Pandas | 2.x | Data Processing |
| NumPy | 1.24+ | Numerical Computing |

### AI Orchestration
| Technology | Version | Purpose |
|------------|---------|---------|
| LangGraph | Latest | Agent Orchestration |

---

## 5. Installation Guide

### Prerequisites
- Node.js 18+ and npm
- Python 3.10+
- PostgreSQL database (Neon free tier recommended)

### 5.1 Backend Installation

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt

# Environment setup
cp .env.example .env
# Edit .env with your configuration

# Start server
uvicorn main:app --reload --port 8000
```

### 5.2 Frontend Installation

```bash
cd frontend
npm install
npm run dev
```

The frontend will start at http://localhost:5173

### 5.3 Database Setup

NeuroShield uses an in-memory SQLite database for development. For production:

1. Create a PostgreSQL database on Neon
2. Set `DATABASE_URL` in `.env`:
   ```
   DATABASE_URL=postgresql://username:password@hostname:5432/neuroshield
   ```

---

## 6. API Documentation

### Authentication Endpoints

#### POST /api/auth/register
Register a new user account.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword123"
}
```

**Response:**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

#### POST /api/auth/login
Authenticate user credentials.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword123"
}
```

**Response:** Same as register

#### GET /api/auth/me
Get current user information.

**Headers:**
```
Authorization: Bearer <token>
```

### Threat Detection Endpoints

#### POST /api/predict
Analyze a network flow and return prediction.

**Request Body:**
```json
{
  "source_ip": "192.168.1.100",
  "destination_ip": "10.0.0.1",
  "protocol": "TCP",
  "bytes_sent": 15000,
  "bytes_received": 5000,
  "flow_duration": 120,
  "active_time": 100,
  "idle_time": 20,
  "src_bytes": 15000,
  "dst_bytes": 5000
}
```

**Response:**
```json
{
  "prediction_id": "uuid-string",
  "is_malicious": true,
  "threat_category": "DoS",
  "confidence_score": 0.95,
  "detection_latency": 0.15,
  "risk_score": 94.0,
  "severity": "High"
}
```

#### GET /api/threats
List all threats with optional filtering.

**Query Parameters:**
- `skip` (int): Pagination offset
- `limit` (int): Results per page
- `severity` (str): Filter by severity
- `status` (str): Filter by investigation status

### Investigation Endpoints

#### POST /api/investigations/{threat_id}
Run multi-agent investigation on a threat.

**Path Parameters:**
- `threat_id` (string): ID of threat to investigate

**Response:**
```json
{
  "investigation_id": "uuid-string",
  "status": "completed"
}
```

### Response Endpoints

#### POST /api/responses/{threat_id}/approve
Approve a defensive action.

#### POST /api/responses/{threat_id}/simulate
Simulate defensive action execution.

#### POST /api/responses/{threat_id}/reject
Reject a defensive action.

---

## 7. User Guide

### 7.1 Dashboard Navigation
- **Sidebar Navigation**: Access all main sections
- **Time Range Selector**: Filter data by time period
- **Logout**: User menu for authentication management

### 7.2 Using the Detection System

#### Method 1: CSV Dataset Upload
1. Navigate to **Detection** page
2. Select CSV Dataset tab
3. Upload network flow CSV file
4. System validates and processes the data
5. View predictions in results table

#### Method 2: Manual Entry
1. Navigate to **Detection** page
2. Select Manual Entry tab
3. Enter network flow details
4. Click "Analyze Network Flow"
5. Review prediction results

### 7.3 Using the Investigation System

1. Navigate to **Threats** page
2. Select a threat from the table
3. Click "Investigate" button
4. Review agent workflow status
5. View investigation summary and recommendations

### 7.4 Using the Response Center

1. Navigate to **Response** page
2. Review pending actions
3. Choose action: Approve, Simulate, or Reject
4. System executes or simulates the response

### 7.5 Generating Reports

1. Navigate to **Reports** page
2. Choose report type (PDF or CSV)
3. Download generated report
4. Report includes all relevant investigation details

---

## 8. Deployment Guide

### 8.1 Production Deployment

#### Backend (Render)
1. Create Render account at render.com
2. Create new Web Service
3. Connect GitHub repository
4. Set environment variables:
   - `DATABASE_URL`
   - `JWT_SECRET_KEY`
   - `GEMINI_API_KEY` (optional)
5. Set build command: `pip install -r requirements.txt`
6. Set start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`

#### Frontend (Vercel)
1. Import project to Vercel
2. Set output directory: `frontend/dist`
3. Set API base URL: `/api`
4. Deploy

### 8.2 Environment Configuration

Create `.env` file:
```env
DATABASE_URL=postgresql://user:password@localhost/neuroshield
JWT_SECRET_KEY=your-strong-secret-key-here
GEMINI_API_KEY=your-gemini-api-key  # Optional
```

### 8.3 Database Schema

Tables created automatically on startup:
- `users` - User authentication data
- `network_flows` - Raw network flow data
- `predictions` - ML prediction results
- `threats` - Threat investigations
- `investigations` - Agent investigation results
- `shap_explanations` - SHAP explanation data
- `response_actions` - Response simulation records
- `model_metrics` - Model performance metrics
- `reports` - Generated reports

---

## 9. Performance Metrics

### Model Performance (NeuroShield Framework)

| Metric | Value | Improvement |
|--------|-------|-------------|
| Accuracy | 96.0% | +1.2% |
| Precision | 94.0% | +0.8% |
| Recall | 95.0% | +1.0% |
| F1-Score | 94.5% | +0.9% |
| False Positive Rate | 3.0% | -0.5% |
| Detection Latency | 250ms | -50ms |

### System Requirements (Free Tier)
- **Frontend**: Vercel Hobby Plan
- **Backend**: Render Free Plan (512MB RAM)
- **Database**: Neon PostgreSQL Free Tier
- **Monthly Cost**: ₹0 (within free tier limits)

---

## 10. Research Contribution

### Academic Significance

This project demonstrates:

1. **Hybrid Detection Approach**: Combining traditional ML with explainable AI for transparent threat identification

2. **Multi-Agent Investigation**: Seven specialized agents implementing a complete incident response workflow

3. **Controlled Automation**: Response simulation with human approval for safe operations

4. **Open Research Framework**: Extensible architecture for academic research and development

### Publications
This research is suitable for submission to cybersecurity and AI conferences.

---

## Appendix A: Project Structure

```
neuroshield/
├── frontend/
│   ├── src/
│   │   ├── pages/          # All application pages
│   │   ├── components/     # Reusable UI components
│   │   ├── lib/            # Utility libraries
│   │   ├── App.tsx         # Main application
│   │   └── main.tsx        # Entry point
│   ├── package.json        # npm dependencies
│   ├── vite.config.ts      # Vite configuration
│   └── tailwind.config.js  # Tailwind configuration
├── backend/
│   ├── main.py             # FastAPI application
│   └── requirements.txt    # Python dependencies
├── training/
│   └── notebooks/          # Google Colab notebooks
├── docs/
└── README.md
```

---

## Appendix B: Contact Information

For questions about this documentation, please contact the project team.

**Documentation Version:** 1.0.0
**Last Updated:** December 2024
