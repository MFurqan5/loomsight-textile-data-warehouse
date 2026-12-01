# LoomSight — Textile Intelligence Platform

**Full Name:** LoomSight – Textile Data Warehouse & Business Intelligence Platform  
**Tagline:** *Transforming Textile Data into Business Intelligence.*

LoomSight is an end-to-end **Data Warehousing & Business Intelligence (DWBI / ADBMS)** platform built specifically for textile manufacturing companies. It integrates operational departmental data (Production, Sales, Inventory, Purchasing, Suppliers, Customers) and real public textile datasets into a 3NF Operational Database (OLTP), processes it through a transactional Python ETL pipeline with Slowly Changing Dimensions (SCD Type 2), stores historical analytics in a Star Schema Data Warehouse, and delivers interactive executive dashboards via FastAPI and React.

---

## Key Capabilities

- **Dual-Database Architecture**: Separate **Operational OLTP** database (14 normalized tables) and **Dimensional Star Schema Data Warehouse** (6 dimensions + 4 fact tables + ETL audit & external benchmark tables).
- **Production-Grade Python ETL**: Extract → Transform (Pandas/NumPy validation & KPI derivation) → Load (SCD Type 2 on `dim_product` & `dim_supplier`, surrogate key resolution, idempotent incremental loads, transactional rollback, and `etl_error_logs`).
- **Real-World Public Dataset Integration & Lineage**: Preserves untouched raw public files in `data/raw/` with `data/raw/manifest.json` and explicit record-level `data_source` tags:
  1. **UCI Garments Worker Productivity Dataset** (1,199 real textile factory operations rows)
  2. **UN Comtrade Public Preview API** (real 2023 HS 52 Cotton, HS 61 Knitted Apparel, HS 62 Woven Apparel trade statistics)
  3. **Supply Chain Inventory Dataset** (SKU-level supply chain data)
  4. **Carbonfact Open Source Apparel & Textile LCA Repository** (metadata & methodology)
  5. **LoomSight Operational ERP Extension** (clearly tagged `DEMO_EXTENSION` where ERP fields are unavailable)
- **Interactive Enterprise BI Dashboard**: 10 fully functional pages — Overview, Production Analytics, Sales Analytics, Inventory Analytics, Purchasing Analytics, Data Warehouse Explorer (with read-only SQL console), ETL Pipeline Monitor, Data Sources & CSV Importer, Business Reports (with CSV export & print), and Settings (with Light/Dark mode).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Tailwind CSS, Recharts, Lucide React, Framer Motion, Vite |
| **Backend** | Python 3.12+, FastAPI, SQLAlchemy 2.0, Pydantic v2, Alembic |
| **Databases** | PostgreSQL 16 (separate `loomsight_oltp` & `loomsight_dw` databases; optional dual-SQLite fallback for offline evaluation) |
| **Data & ETL** | Pandas, NumPy, Python ETL Pipeline, sqlparse |

---

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── api/            # 9 FastAPI routers (dashboard, production, sales, inventory, purchasing, etl, warehouse, sources, reports)
│   │   ├── analytics/      # Standardized KPI formulas, predefined OLAP SQL & read-only SQL validator
│   │   ├── core/           # Environment config & dual-engine OLTP/DW database manager
│   │   ├── etl/            # Full/Incremental ETL pipeline (SCD Type 2) & validated CSV importer
│   │   ├── models/         # SQLAlchemy ORM models for OLTP (14 tables) & Star Schema DW
│   │   └── main.py         # FastAPI application entrypoint
│   ├── migrations/         # Alembic migration environment
│   ├── scripts/            # Raw dataset downloader, DB initializer & OLTP seeder
│   ├── tests/              # Automated pytest suite (DB, constraints, ETL, SQL parity, APIs, security)
│   └── requirements.txt
├── frontend/               # React + TypeScript + Tailwind + Recharts enterprise SaaS UI
├── database/
│   ├── init/               # PostgreSQL Docker init script (creates loomsight_oltp & loomsight_dw)
│   ├── operational/        # PostgreSQL 3NF OLTP schema.sql
│   └── warehouse/          # PostgreSQL Star Schema schema.sql
├── data/raw/               # Untouched raw public datasets + manifest.json
├── docs/                   # Architecture, Database Design, ETL, and API documentation
└── docker-compose.yml
```

---

## Quick Start (Local Development)

### 1. Start PostgreSQL (Recommended via Docker)
```bash
docker compose up -d postgres
```
This starts PostgreSQL 16 and automatically creates both `loomsight_oltp` and `loomsight_dw`.  
*(If PostgreSQL is not running locally and `USE_SQLITE_FALLBACK=true` in `.env`, LoomSight automatically falls back to two separate local SQLite database files in `database/local_runtime/` for immediate offline evaluation.)*

### 2. Backend Setup, Seed & Initial ETL
```bash
cp .env.example .env
pip install -r backend/requirements.txt

# (Optional) Re-download real public datasets into data/raw/
python backend/scripts/download_raw_datasets.py

# Initialize OLTP & DW schemas, seed operational data, and run Full ETL
python backend/scripts/init_db.py
python backend/scripts/seed_operational.py
python -c "import sys; sys.path.insert(0, 'backend'); from app.etl.pipeline import run_etl_pipeline; print(run_etl_pipeline('FULL'))"

# Start FastAPI server (http://localhost:8000/docs)
uvicorn app.main:app --app-dir backend --reload --port 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** in your browser.

### 4. Run Automated Tests
```bash
pytest backend/tests/test_loomsight.py -v
```

---

## Documentation

- [System Architecture](docs/architecture.md)
- [Database & Star Schema Design](docs/database-design.md)
- [ETL Pipeline & Data Lineage](docs/etl-documentation.md)
- [REST API Reference](docs/api-documentation.md)
