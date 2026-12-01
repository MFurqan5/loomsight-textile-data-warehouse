# LoomSight — REST API Documentation

Base URL: `http://localhost:8000/api`  
Interactive OpenAPI / Swagger UI: `http://localhost:8000/docs`

## Endpoints Summary

### System
- `GET /api/health` — Returns service health and active OLTP/DW database dialects.

### Executive Dashboard
- `GET /api/dashboard/filters` — Returns available categories, fabric types, factories, departments, and date bounds.
- `GET /api/dashboard/overview` — Returns 6 executive KPIs with period-over-period `% change`, recent activity feeds, and data lineage summary. Supports `start_date`, `end_date`, `category`, `factory_id`, `department_id`.
- `GET /api/dashboard/trends` — Returns datasets for all 6 executive charts (Revenue Trend, Production by Department, Inventory Distribution, Top Products, Top Customers, Purchasing by Supplier, Efficiency & Rejection Trend).

### Departmental Analytics
- `GET /api/production/analytics` & `GET /api/production/records` — Production KPIs, trends, defect breakdown, and paginated/searchable/sortable records.
- `GET /api/sales/analytics` & `GET /api/sales/records` — Sales KPIs, monthly growth, product/customer/category/region charts, and paginated transactions.
- `GET /api/inventory/analytics`, `GET /api/inventory/records`, `GET /api/inventory/movements` — Inventory valuation, available vs reserved stock, low-stock alerts, and movement history.
- `GET /api/purchasing/analytics` & `GET /api/purchasing/records` — Purchasing expenditure, outstanding POs, supplier scorecard, raw material spend, and paginated POs.

### ETL Pipeline
- `POST /api/etl/run` — Triggers real backend ETL (`{"mode": "INCREMENTAL"}` or `{"mode": "FULL"}`).
- `GET /api/etl/status` — Latest run status, current stage, and cumulative totals.
- `GET /api/etl/history` — Paginated ETL execution history from `etl_runs`.
- `GET /api/etl/errors` — Rejected record audit logs from `etl_error_logs`.

### Data Warehouse Explorer
- `GET /api/warehouse/tables` — Lists all dimension, fact, and benchmark tables with record counts, columns, and foreign keys.
- `GET /api/warehouse/schema` — Returns Star Schema metadata and fact grain definitions.
- `GET /api/warehouse/table-records?table_name=fact_sales&limit=25` — Previews rows from any whitelisted warehouse table.
- `GET /api/warehouse/predefined-queries` — Returns 6 ready-to-run analytical OLAP SQL queries.
- `POST /api/warehouse/query` — Executes validated read-only `SELECT` / `WITH` queries (`{"sql": "...", "limit": 100}`). Destructive SQL is rejected with HTTP 400.
- `GET /api/warehouse/trade-benchmarks` — Returns loaded UN Comtrade HS 52/61/62 textile trade benchmarks.

### Data Sources & CSV Import
- `GET /api/sources` — Lists OLTP DB and all public/extension datasets from `data/raw/manifest.json`.
- `POST /api/sources/test` — Live connectivity test for both OLTP and DW databases.
- `POST /api/sources/validate` — Executes data quality constraint checks on OLTP tables.
- `POST /api/sources/import-csv` — Multipart CSV upload (`dataset_type`: `products` | `customers` | `suppliers`) with column validation and duplicate skipping.

### Reports & CSV Export
- `GET /api/reports/sales` (`?export=csv` for streaming CSV download)
- `GET /api/reports/production` (`?export=csv`)
- `GET /api/reports/inventory` (`?export=csv`)
- `GET /api/reports/purchasing` (`?export=csv`)
- `GET /api/reports/suppliers` (`?export=csv`)
