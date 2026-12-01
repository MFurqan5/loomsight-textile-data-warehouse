# LoomSight — ETL Pipeline & Data Lineage Documentation

## Pipeline Stages (`backend/app/etl/pipeline.py`)

1. **EXTRACT**:
   - Reads all master entities (`products`, `customers`, `suppliers`, `departments`, `factories`) and transactional tables (`sales_order_items` + `sales_orders`, `production_records` + `production_orders`, `inventory`, `purchase_order_items` + `purchase_orders`) from `loomsight_oltp`.
   - Reads real public trade statistics from `data/raw/un_comtrade_textiles/comtrade_textile_trade_2023.json`.
2. **TRANSFORM**:
   - Standardizes text strings and normalizes dates to `YYYYMMDD` integer keys.
   - Detects duplicate source keys, null required fields, cancelled orders, and business rule violations (`rejected_quantity > produced_quantity`, `quantity_sold <= 0`, negative prices/stock).
   - Computes derived analytical measures:
     - `total_revenue = quantity_sold * unit_price`
     - `total_cost = quantity_sold * unit_cost`
     - `profit = total_revenue - total_cost`
     - `inventory_value = (available_quantity + reserved_quantity) * unit_cost`
     - `total_purchase_cost = purchased_quantity * unit_cost`
   - Captures every rejected row in `etl_error_logs` with `run_id`, `stage`, `source_table`, `source_record_id`, and `error_reason`.
3. **LOAD**:
   - Loads `dim_date` and all dimension tables **before** fact tables.
   - Applies **SCD Type 2** to `dim_product` and `dim_supplier` (expiring changed rows with `valid_to = NOW(), is_current = FALSE` and inserting new active versions).
   - Resolves OLTP natural keys to Data Warehouse surrogate keys.
   - Supports **FULL** rebuild and **INCREMENTAL** idempotent loading (checks existing `source_*_id` keys so re-running never creates duplicate facts).
   - Wraps the load in a database transaction with automatic rollback and failure logging in `etl_runs` and `etl_error_logs`.

## Real-World Public Datasets & Data Lineage

Raw files are preserved unmodified under `data/raw/` and indexed in [`data/raw/manifest.json`](../data/raw/manifest.json):

| Dataset | Local Raw Path | Origin Tag | Coverage |
|---|---|---|---|
| UCI Garments Worker Productivity | `data/raw/textile_factory_operations/garments_worker_productivity.csv` | `UCI_GARMENT_OPERATIONS` | 1,199 real garment factory production observations (mapped to `production_orders` / `production_records`) |
| UN Comtrade Textiles (HS 52, 61, 62) | `data/raw/un_comtrade_textiles/comtrade_textile_trade_2023.json` | `UN_COMTRADE_PUBLIC` | 36 real 2023 international cotton & apparel import/export benchmarks |
| Supply Chain Inventory | `data/raw/supply_chain_inventory/supply_chain_data.csv` | `REAL_PUBLIC_DATASET` | Public supply chain & logistics reference file |
| Carbonfact Open Source Textile LCA | `data/raw/carbonfact_lca/` | `REAL_PUBLIC_DATASET` | Open-source apparel/textile LCA metadata & methodology |
| LoomSight ERP Extension | `backend/scripts/seed_operational.py` | `DEMO_EXTENSION` | Clearly tagged multi-factory ERP transactions supplementing unavailable private mill fields |
