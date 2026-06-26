# Cloud Cost Optimizer using AI

An AI-powered AWS cloud cost analysis and optimization platform. Upload your AWS Cost & Usage Report and get instant insights — idle resource detection, anomaly alerts, 90-day forecasting, RI/Savings Plan recommendations, and AI-generated summaries via a locally-running Ollama LLM. No data ever leaves your infrastructure.

![Stack](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat&logo=fastapi)
![Stack](https://img.shields.io/badge/React-18-61DAFB?style=flat&logo=react)
![Stack](https://img.shields.io/badge/Ollama-llama3.2-black?style=flat)
![Stack](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat&logo=docker)

---

## Features

| Category | Feature |
|---|---|
| **Cost Analysis** | Service breakdown, regional heatmap, daily cost trends |
| **AI Insights** | Ollama llama3.2 generates executive summaries, bullet insights, and chat |
| **Forecasting** | 90-day linear regression projection with confidence bands |
| **Anomaly Detection** | Z-score based per-service spike detection (high/medium/low severity) |
| **Recommendations** | Right-sizing, Reserved Instance, Savings Plan, idle resource termination |
| **Recommendation Tracker** | Mark each recommendation todo / in-progress / done / dismissed |
| **RI Coverage Analyzer** | Detects On-Demand EC2/RDS spend coverable by Reserved Instances |
| **Tag Cost Allocation** | Breaks cost down by AWS resource tag key/value |
| **Savings Waterfall** | Visualises cumulative savings as each recommendation is applied |
| **Budget Alerts** | Set monthly/quarterly budgets per service with threshold notifications |
| **Webhook / Slack Alerts** | POST budget breaches and anomalies to any webhook URL |
| **Multi-Account Comparison** | Side-by-side bar chart and daily cost overlay across N reports |
| **Cost per Unit** | Enter a denominator (API calls, users…) → $/unit per service |
| **PDF Export** | One-click executive PDF with charts, findings, and recommendations |
| **CSV Export** | Download service cost breakdown as CSV |
| **AWS Cost Explorer** | Optional: pull live data via boto3 using your own AWS keys |
| **Auth** | Optional HTTP Basic auth gate via `ADMIN_PASSWORD` env var |

---

## Tech Stack

### Backend
- **FastAPI** — async REST API
- **Pandas + NumPy** — CSV parsing, aggregation, forecasting
- **Ollama** (llama3.2 / custom `cloudcostadvisor` model) — local LLM
- **ReportLab + Matplotlib** — PDF generation
- **boto3** — AWS Cost Explorer integration
- **openpyxl** — Excel export

### Frontend
- **React 18 + TypeScript + Vite**
- **Recharts** — BarChart, LineChart, AreaChart, ComposedChart, PieChart
- **React Query** — data fetching + polling for AI readiness
- **Tailwind CSS** — dark-mode-first design
- **Lucide React** — icons

### Infrastructure
- **Docker Compose** — fully containerised; one command to run
- **Nginx** — serves React build + proxies `/api/*` to FastAPI
- **Ollama container** — GPU-optional, model pulled on first start

---

## Quick Start

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker + Docker Compose v2)
- 4 GB free RAM (8 GB recommended for llama3.2)
- 5 GB free disk (for the model weights)

### 1. Clone
```bash
git clone https://github.com/nishtha0608/Cloud-Cost-Optimizer-using-AI.git
cd Cloud-Cost-Optimizer-using-AI
```

### 2. Start
```bash
docker compose up -d
```

On first run this pulls the llama3.2 base model and builds the `cloudcostadvisor` custom model — this takes **5–15 minutes** depending on your connection. Subsequent starts are instant.

### 3. Open
```
http://localhost
```

Upload the included sample CSV (`sample_data/mock_billing.csv`) to explore all features immediately.

---

## Architecture

```
Browser
  │
  ▼
Nginx (port 80)
  ├── /           → React SPA (built static files)
  └── /api/*      → FastAPI (port 8000 internal)
                       │
                       ├── billing_parser   — CSV → normalised DataFrame
                       ├── cost_analyzer    — aggregation, idle detection, recommendations
                       ├── forecasting      — numpy polyfit 90-day projection
                       ├── anomaly_detector — per-service z-score detection
                       ├── tag_analyzer     — resource tag cost allocation
                       ├── ri_analyzer      — Reserved Instance opportunity finder
                       ├── pdf_generator    — ReportLab PDF
                       ├── ollama_service   — local LLM via HTTP
                       └── webhook_service  — Slack / HTTP alert dispatcher
                                 │
                                 ▼
                           Ollama (port 11434 internal)
                           cloudcostadvisor model (llama3.2 fine-tuned)
```

---

## Environment Variables

Set these in `docker-compose.yml` or a `.env` file:

| Variable | Default | Description |
|---|---|---|
| `OLLAMA_BASE_URL` | `http://ollama:11434` | Ollama API endpoint |
| `OLLAMA_MODEL` | `cloudcostadvisor` | Model name to use |
| `UPLOAD_DIR` | `/app/data/uploads` | Uploaded file storage |
| `REPORTS_DIR` | `/app/data/reports` | Analysis JSON storage |
| `MAX_FILE_SIZE_MB` | `20` | Upload size limit |
| `ADMIN_PASSWORD` | _(unset)_ | If set, enables HTTP Basic auth on all `/api/*` routes |

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/upload` | Upload billing CSV/XLSX/JSON |
| `GET` | `/api/analysis/{id}` | Full analysis result |
| `GET` | `/api/analysis/{id}/tags` | Tag cost allocation |
| `GET` | `/api/analysis/{id}/ri-coverage` | RI/SP coverage analysis |
| `GET` | `/api/analysis/{id}/export/csv` | Download service CSV |
| `GET` | `/api/reports` | List all reports |
| `DELETE` | `/api/reports/{id}` | Delete a report |
| `GET` | `/api/reports/{id}/pdf` | Generate PDF |
| `GET` | `/api/compare?ids=a,b,c` | Multi-report comparison |
| `GET/POST` | `/api/budgets` | Budget CRUD |
| `GET` | `/api/budgets/check/{id}` | Check budget thresholds |
| `GET/POST` | `/api/rec-tracker/{id}` | Recommendation status tracking |
| `GET/POST` | `/api/webhooks` | Webhook configuration |
| `POST` | `/api/aws/fetch` | Pull live data from AWS Cost Explorer |
| `GET` | `/api/ollama/health` | LLM status |
| `GET` | `/api/health` | Backend health |

Interactive API docs: `http://localhost:8001/api/docs`

---

## Supported CSV Formats

| Format | Columns |
|---|---|
| AWS Cost & Usage Report (CUR) | `lineItem/ProductCode`, `lineItem/UnblendedCost`, `lineItem/UsageStartDate`, … |
| Simplified | `ProductCode`, `UnblendedCost`, `UsageStartDate`, … |
| Custom | Any CSV with service/cost/date columns — fuzzy column detection handles casing and prefixes |

Download the included sample: [`sample_data/mock_billing.csv`](sample_data/mock_billing.csv)

---

## Custom Ollama Model

The project ships with a custom `cloudcostadvisor` Modelfile (`ollama/Modelfile`) that bakes a FinOps system prompt and tuned inference parameters into the llama3.2 base:

```
temperature    0.15   # deterministic cost analysis
top_p          0.85   # focused responses
repeat_penalty 1.12   # reduce repetition
num_ctx        4096   # enough for billing data + chat history
```

---

## Development

```bash
# Backend only (hot-reload)
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend only (hot-reload)
cd frontend
npm install
npm run dev
```

---

## Project Structure

```
.
├── backend/
│   ├── main.py                  # FastAPI app + auth middleware
│   ├── config.py                # Settings
│   ├── models/schemas.py        # Pydantic models
│   ├── routers/
│   │   ├── upload.py            # File upload + analysis pipeline
│   │   ├── analysis.py          # Report retrieval
│   │   ├── reports.py           # List / delete / PDF
│   │   ├── budgets.py           # Budget CRUD
│   │   ├── extras.py            # Tags, RI, export, compare, webhooks
│   │   └── aws_api.py           # AWS Cost Explorer integration
│   └── services/
│       ├── billing_parser.py    # CSV → DataFrame
│       ├── cost_analyzer.py     # Analysis engine
│       ├── forecasting.py       # 90-day forecast
│       ├── anomaly_detector.py  # Z-score anomalies
│       ├── tag_analyzer.py      # Resource tag allocation
│       ├── ri_analyzer.py       # RI opportunity finder
│       ├── recommendation_tracker.py
│       ├── webhook_service.py
│       ├── ollama_service.py    # LLM integration
│       └── pdf_generator.py
├── frontend/
│   └── src/
│       ├── pages/               # HomePage, AnalysisPage, ReportsPage, SettingsPage
│       ├── components/          # 15+ reusable components
│       ├── api/client.ts        # All API calls
│       └── types/index.ts       # TypeScript types
├── ollama/
│   └── Modelfile               # Custom cloudcostadvisor model
├── sample_data/
│   └── mock_billing.csv        # 70-row AWS CUR sample
└── docker-compose.yml
```

---

## License

MIT
