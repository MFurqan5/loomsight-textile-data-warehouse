# LoomSight — System Architecture

## High-Level Data Flow

```mermaid
flowchart LR
    subgraph Sources["Operational & Public Data Sources"]
        OLTP["PostgreSQL OLTP<br/>(loomsight_oltp — 14 3NF Tables)"]
        RAW["Public Datasets<br/>(UCI, UN Comtrade, Carbonfact)"]
        CSV["Validated CSV Uploads"]
    end

    subgraph ETL["Python ETL Engine (Pandas + SQLAlchemy)"]
        E["Extract"] --> T["Transform & Validate<br/>(Rules, KPIs, Dedupe)"]
        T --> L["Load<br/>(SCD Type 2 Dims → Facts)"]
        T --> ERR["etl_error_logs"]
    end

    subgraph DW["PostgreSQL Data Warehouse (loomsight_dw)"]
        DIMS["6 Dimension Tables<br/>(dim_date, dim_product*, dim_supplier*, ...)"]
        FACTS["4 Fact Tables<br/>(fact_sales, fact_production, fact_inventory, fact_purchase)"]
        AUDIT["etl_runs & external_trade_benchmarks"]
    end

    subgraph API["FastAPI Analytical Layer"]
        REST["REST BI Endpoints (/api/*)<br/>+ Read-Only SQL Console"]
    end

    subgraph UI["React + TypeScript + Recharts UI"]
        DASH["LoomSight Executive Dashboard<br/>(10 Interactive Modules)"]
    end

    CSV --> OLTP
    RAW --> OLTP
    RAW --> E
    OLTP --> E
    L --> DIMS
    L --> FACTS
    L --> AUDIT
    DIMS --> REST
    FACTS --> REST
    AUDIT --> REST
    REST --> DASH
```

## Architectural Principles

1. **Strict OLTP / OLAP Separation**: Transactional operations never share tables with analytical Star Schema facts. Two distinct databases (`loomsight_oltp` and `loomsight_dw`) enforce clean separation of concerns.
2. **Single Source of Truth for BI Metrics**: All KPI calculations (Revenue, Profit, Production Efficiency, Rejection Rate, AOV, Inventory Value, Purchase Expenditure) are centralized in `backend/app/analytics/queries.py` and shared across Executive Overview, Departmental Dashboards, SQL Explorer, and CSV Reports.
3. **Security & Governance**:
   - Database credentials remain strictly in `.env` on the server and are never exposed to the React client.
   - The Warehouse Explorer SQL console enforces single-statement `SELECT`/`WITH` validation via `sqlparse` and blocks all DDL/DML keywords.
   - All paginated endpoints cap page sizes to prevent unbounded table scans.
