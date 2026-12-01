# LoomSight — Complete Technical & Viva Defense Project Report
**Full Project Name:** LoomSight – Textile Data Warehouse & Business Intelligence Platform  
**Tagline:** *Transforming Textile Data into Business Intelligence.*  
**Course Domain:** Data Warehousing & Business Intelligence (DWBI) / Advanced Database Management Systems (ADBMS)

---

## 1. Executive Summary

**LoomSight** is a full-stack enterprise Data Warehouse and Business Intelligence platform designed for textile manufacturing organizations. It solves the core problem of departmental data silos (Production, Sales, Inventory, Purchasing, Suppliers, Customers) by separating transactional operations (**OLTP**) from historical analytical reporting (**OLAP Star Schema**), connected via a transactional **Python ETL Pipeline** with **Slowly Changing Dimensions (SCD Type 2)**, **FastAPI REST Analytics**, and a **React + TypeScript + Recharts** executive BI dashboard.

---

## 2. Where Are the Schemas Defined? (Exact File Locations)

LoomSight enforces strict physical separation between **two separate PostgreSQL databases**:

| Database | Purpose | SQL DDL File | Python SQLAlchemy ORM Models |
|---|---|---|---|
| **`loomsight_oltp`** | Operational Transactional DB (3NF Normalized, 14 tables) | `database/operational/schema.sql` | `backend/app/models/oltp.py` |
| **`loomsight_dw`** | Dimensional Data Warehouse (Star Schema: 6 Dimensions + 4 Facts + ETL Audit + External Benchmarks) | `database/warehouse/schema.sql` | `backend/app/models/warehouse.py` |

- **Database Initialization**: `database/init/01_create_databases.sql` (for Docker PostgreSQL) and `backend/scripts/init_db.py`.
- **Database Connection Manager**: `backend/app/core/database.py` creates two independent SQLAlchemy engines (`oltp_engine` and `dw_engine`) configured via `.env` (`OLTP_DATABASE_URL` and `DW_DATABASE_URL`).

---

## 3. Window-by-Window Functional Guide (How to Explain Every Screen in Viva)

### A. ETL Pipeline Window (Your 1st Screenshot)
**What this window does:** Orchestrates, executes, and audits the real Python Extract → Transform → Load pipeline moving operational records from `loomsight_oltp` into `loomsight_dw`.

- **Visual Flow (`Operational DB → Extract → Transform → Load → Data Warehouse`)**: Shows the 5 real architectural stages.
- **What `Run Incremental ETL` means**:
  - Extracts records from OLTP, validates them with Pandas, updates SCD Type 2 dimensions if attributes changed, and inserts **ONLY new records** whose `source_*_id` does not yet exist in the warehouse fact tables.
  - It is **idempotent**: running it twice without new OLTP data loads `0` duplicate rows (as seen in Run `#2` and `#3` in your screenshot: `Extracted: 2,565 → Loaded: 0`).
- **What `Run Full ETL` means**:
  - Performs a complete refresh of all fact tables (`fact_sales`, `fact_production`, `fact_inventory`, `fact_purchase`) from scratch while preserving SCD Type 2 dimension history and ETL audit history.
  - Used after bulk edits, historical corrections, or initial warehouse bootstrap (as seen in Run `#4`: `Extracted: 2,565 → Loaded: 2,452` in `0.36s`).
- **Top 4 KPI Cards**:
  - `Pipeline Status`: Current execution status (`SUCCESS`, `RUNNING`, `FAILED`).
  - `Records Loaded (Last)`: Net new rows inserted into the Data Warehouse in the latest run.
  - `Rejected Records`: Rows that failed validation (e.g., `rejected_quantity > produced_quantity`, cancelled orders, negative prices) — logged safely in `etl_error_logs` instead of being silently dropped.
  - `Last Duration`: Actual wall-clock execution time in seconds.
- **ETL Execution History Table**: Persisted audit trail stored in `loomsight_dw.etl_runs`.

---

### B. Data Warehouse Explorer Window (Your 2nd & 3rd Screenshots)
**What this window does:** Provides live database introspection directly against PostgreSQL (`loomsight_dw`) via SQLAlchemy's `inspect(dw_engine)` — nothing is hardcoded.

1. **Schema Explorer Tab** (shown in Screenshots 2 & 3):
   - **Left Panel (`Warehouse Tables`)**: Lists all 6 Dimension tables (`dim_date`, `dim_product [SCD2]`, `dim_customer`, `dim_supplier [SCD2]`, `dim_department`, `dim_factory`), 4 Fact tables (`fact_sales`, `fact_production`, `fact_inventory`, `fact_purchase`), and `external_trade_benchmarks`, each with its **live PostgreSQL row count** (`dim_date: 422`, `dim_product: 50`, `fact_sales: 1,334`, etc.) and a live filter box.
   - **Right Panel (`Schema: fact_sales` / `Schema: dim_date`)**: Shows the table's **grain definition**, every **column name**, **PostgreSQL data type** (`INTEGER`, `NUMERIC(14,2)`, `VARCHAR(40)`, `DATE`), **Primary Key (`PK`)** badge, **Foreign Key (`FK → dim_table.col`)** relationships, and `NULLABLE` status, followed by a live 15-row **Sample Records** preview.
2. **Visual Star Schema Tab (NEW — Between Schema Explorer & SQL Console)**:
   - **Is it dynamic?** **YES — 100% dynamic.** It reads the live JSON metadata from `GET /api/warehouse/tables` directly out of PostgreSQL. Every row count badge, PK/FK icon, column list, and SVG connector line (`1 → N`) is dynamically computed from PostgreSQL's real foreign-key metadata.
   - Supports switching between **Galaxy / All 4 Stars**, **Sales Star**, **Production Star**, **Inventory Star**, and **Purchasing Star**, clicking any node to highlight its relationships, and jumping directly to inspect its rows.
3. **Analytical SQL Console Tab**:
   - Read-only OLAP SQL workbench connected directly to PostgreSQL `loomsight_dw`.
   - Includes **6 predefined analytical SQL queries** (Monthly Revenue, Top-Selling Fabrics, Production Efficiency, Supplier Expenditure, Inventory Valuation, Rejection Analysis), displays real **execution time in milliseconds (`ms`)**, records **Query History**, and exports results to **CSV**.
   - **Security**: Protected by `validate_readonly_sql()` using `sqlparse` — only single-statement `SELECT` / `WITH` queries are allowed; `DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `TRUNCATE` are strictly blocked (HTTP `400`).
4. **UN Comtrade Benchmarks Tab**:
   - Displays genuine 2023 international textile & apparel trade data (HS 52 Cotton, HS 61 Knitted, HS 62 Woven) fetched from the official UN Comtrade Public Preview API.

---

### C. Purpose of the Top `Search records...` Bar & Global Header Controls
- **`Search records...` (Top Navigation Bar)**: Acts as a **global quick-search state** (`globalSearch` in `App.tsx`) passed automatically into the active analytical ledger pages (**Production Analytics**, **Sales Analytics**, **Inventory Analytics**, and **Purchasing Analytics**). Typing a customer name, order number, SKU, fabric type, or defect class immediately filters the paginated warehouse table on the active page without needing to re-type inside each page.
- **Top Date Range Preset Dropdown**: Custom theme-matched dropdown (`Last 90 Days`, `Last 6 Months`, `Last 12 Months`, `All Data`) that updates the global `startDate` and `endDate` across every dashboard and report.
- **Theme Switcher**: Toggles between Enterprise Light and Dark mode across all components, custom dropdowns, custom calendar pickers, and charts.
- **Notifications Bell**: Displays real-time operational alerts (live count of low-stock SKUs below reorder threshold + latest ETL pipeline status).

---

### D. Complete Module Breakdown (All 11 Sidebar Modules)

1. **Executive Overview**: 8 KPI Cards (Total Production, Total Sales Revenue, Total Orders, Inventory Value, Total Purchasing Cost, Net Profit, Production Efficiency, Average Order Value — each with prior-period comparison & `%` delta) + 8 interactive Recharts visualizations + custom-themed Filter Bar + Recent Activity feed.
2. **Production Analytics**: Planned vs actual output, efficiency %, rejection rate %, defect classification breakdown, factory comparison, and searchable/paginated `fact_production` ledger.
3. **Sales Analytics**: Revenue, profit margin %, order count, AOV, monthly revenue/profit growth, fabric category donut, top customers, regional breakdown, and searchable `fact_sales` transactions.
4. **Inventory Analytics**: Latest periodic snapshot valuation, **Available vs Reserved stock** (kept strictly distinct), low-stock alert monitoring (`available <= reorder_level`), **Stock-In vs Stock-Out monthly trend**, **Slow-Moving / High-Holding Inventory** table, and recent `inventory_movements`.
5. **Purchasing Analytics**: Total procurement spend, purchased quantities, PO counts, outstanding POs, monthly spend trend, raw material breakdown, supplier performance scorecard (lead time + rating), and searchable `fact_purchase` ledger.
6. **Data Management (Full CRUD)**: Add, Edit, Delete (with confirmation modal), Search, Paginate, **Import CSV/Excel (`.xlsx`)**, and **Export CSV/Excel (`.xlsx`)** for Products, Customers, Suppliers, Factories, Sales Orders, Production Records, Purchase Orders, and Inventory Snapshots — with optional automatic ETL sync into the Star Schema!
7. **Data Warehouse**: Schema Explorer + Dynamic Visual Star Schema + Analytical SQL Console + UN Comtrade Benchmarks.
8. **ETL Pipeline**: Live Full & Incremental ETL execution, visual pipeline stages, `etl_runs` history, and `etl_error_logs`.
9. **Data Sources**: Registry of OLTP + real public datasets (`data/raw/manifest.json`), live DB connectivity test, operational data quality validator, and CSV uploader.
10. **Reports & Export**: 5 executive reports (Sales, Production, Inventory, Purchasing, Suppliers) with date/category/factory filters and real **CSV**, **Excel (`.xlsx`)**, and **PDF / Print** export.
11. **Settings**: Theme toggle, active PostgreSQL engine diagnostics, and standardized BI KPI formula dictionary.

---

## 4. Standardized BI KPI Formulas (Single Source of Truth)

| Metric | Formula |
|---|---|
| **Total Sales Revenue** | `SUM(fact_sales.total_revenue)` |
| **Net Profit** | `SUM(fact_sales.total_revenue - fact_sales.total_cost)` |
| **Production Efficiency** | `(SUM(fact_production.produced_quantity) / SUM(fact_production.planned_quantity)) × 100` |
| **Rejection Rate** | `(SUM(fact_production.rejected_quantity) / SUM(fact_production.produced_quantity)) × 100` |
| **Average Order Value (AOV)** | `Total Revenue / COUNT(DISTINCT fact_sales.order_id)` |
| **Inventory Value** | `SUM(fact_inventory.inventory_value)` *(Latest snapshot date in window)* |
| **Purchase Expenditure** | `SUM(fact_purchase.total_purchase_cost)` |

*(All divisions use `safe_div()` to prevent zero-denominator errors.)*

---

## 5. Real-World Data Lineage & Quality Verification

- **Real Public Datasets Preserved Untouched in `data/raw/`**:
  - UCI Garments Worker Productivity (`1,199` rows) → tagged `UCI_GARMENT_OPERATIONS`
  - UN Comtrade Textile Trade HS 52/61/62 (`36` rows) → tagged `UN_COMTRADE_PUBLIC`
  - Supply Chain Inventory (`36` rows) & Carbonfact Open Source Textile LCA (`7` files)
- **Operational Extension**: Clearly tagged `DEMO_EXTENSION` (and `USER_ENTRY` for CRUD records created via the UI) so synthetic/demo rows are never misrepresented as real company data.
- **Automated Test Suite (`backend/tests/test_loomsight.py`)**: **11/11 tests passing** against live PostgreSQL 16 verifying DB connections, CHECK constraints, Star Schema counts, ETL idempotency, KPI parity with independent SQL, all 27+ REST endpoints, date filtering, read-only SQL security, CSV import, CRUD lifecycle, and CSV/Excel exports.
