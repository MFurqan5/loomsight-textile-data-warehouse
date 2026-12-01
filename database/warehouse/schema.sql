-- ============================================================================
-- LoomSight – Textile Data Warehouse & Business Intelligence Platform
-- DATA WAREHOUSE (OLAP) STAR SCHEMA — PostgreSQL 16
-- Database: loomsight_dw
-- ============================================================================
-- FACT TABLE GRAINS:
--   1. fact_sales      : One row per sales order line item (transaction-level)
--   2. fact_production : One row per production record (shift/run execution)
--   3. fact_inventory  : One row per product per factory per snapshot date (periodic snapshot)
--   4. fact_purchase   : One row per purchase order line item (transaction-level)
-- ============================================================================

-- DIMENSION 1: dim_date
CREATE TABLE IF NOT EXISTS dim_date (
    date_key            INTEGER PRIMARY KEY,  -- YYYYMMDD
    full_date           DATE NOT NULL UNIQUE,
    day                 INTEGER NOT NULL,
    month               INTEGER NOT NULL,
    month_name          VARCHAR(20) NOT NULL,
    quarter             INTEGER NOT NULL,
    year                INTEGER NOT NULL,
    weekday             VARCHAR(20) NOT NULL
);

-- DIMENSION 2: dim_product (SCD Type 2)
CREATE TABLE IF NOT EXISTS dim_product (
    product_key         SERIAL PRIMARY KEY,
    product_id          INTEGER NOT NULL,
    sku                 VARCHAR(48) NOT NULL,
    product_name        VARCHAR(160) NOT NULL,
    fabric_type         VARCHAR(64) NOT NULL,
    category            VARCHAR(64) NOT NULL,
    item_class          VARCHAR(32) NOT NULL DEFAULT 'Finished Goods',
    color               VARCHAR(48) NOT NULL,
    gsm                 INTEGER NOT NULL,
    composition         VARCHAR(120) NOT NULL,
    reorder_level       INTEGER NOT NULL DEFAULT 250,
    valid_from          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_to            TIMESTAMPTZ,
    is_current          BOOLEAN NOT NULL DEFAULT TRUE,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION'
);

-- DIMENSION 3: dim_customer
CREATE TABLE IF NOT EXISTS dim_customer (
    customer_key        SERIAL PRIMARY KEY,
    customer_id         INTEGER NOT NULL UNIQUE,
    customer_name       VARCHAR(150) NOT NULL,
    customer_type       VARCHAR(48) NOT NULL,
    city                VARCHAR(80) NOT NULL,
    region              VARCHAR(80) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION'
);

-- DIMENSION 4: dim_supplier (SCD Type 2)
CREATE TABLE IF NOT EXISTS dim_supplier (
    supplier_key        SERIAL PRIMARY KEY,
    supplier_id         INTEGER NOT NULL,
    supplier_name       VARCHAR(150) NOT NULL,
    supplier_type       VARCHAR(64) NOT NULL,
    city                VARCHAR(80) NOT NULL,
    region              VARCHAR(80) NOT NULL,
    lead_time_days      INTEGER NOT NULL DEFAULT 10,
    rating              NUMERIC(3, 2) NOT NULL DEFAULT 4.20,
    valid_from          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_to            TIMESTAMPTZ,
    is_current          BOOLEAN NOT NULL DEFAULT TRUE,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION'
);

-- DIMENSION 5: dim_department
CREATE TABLE IF NOT EXISTS dim_department (
    department_key      SERIAL PRIMARY KEY,
    department_id       INTEGER NOT NULL UNIQUE,
    department_name     VARCHAR(100) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION'
);

-- DIMENSION 6: dim_factory
CREATE TABLE IF NOT EXISTS dim_factory (
    factory_key         SERIAL PRIMARY KEY,
    factory_id          INTEGER NOT NULL UNIQUE,
    factory_name        VARCHAR(120) NOT NULL,
    location            VARCHAR(120) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION'
);

-- FACT 1: fact_sales (Grain: 1 row per sales_order_item)
CREATE TABLE IF NOT EXISTS fact_sales (
    sales_fact_key      SERIAL PRIMARY KEY,
    source_item_id      INTEGER NOT NULL UNIQUE,
    date_key            INTEGER NOT NULL REFERENCES dim_date(date_key),
    product_key         INTEGER NOT NULL REFERENCES dim_product(product_key),
    customer_key        INTEGER NOT NULL REFERENCES dim_customer(customer_key),
    factory_key         INTEGER NOT NULL REFERENCES dim_factory(factory_key),
    order_id            INTEGER NOT NULL,
    order_number        VARCHAR(40) NOT NULL,
    quantity_sold       INTEGER NOT NULL,
    unit_price          NUMERIC(12, 2) NOT NULL,
    total_revenue       NUMERIC(14, 2) NOT NULL,
    total_cost          NUMERIC(14, 2) NOT NULL,
    profit              NUMERIC(14, 2) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    loaded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- FACT 2: fact_production (Grain: 1 row per production_record)
CREATE TABLE IF NOT EXISTS fact_production (
    production_fact_key SERIAL PRIMARY KEY,
    source_record_id    INTEGER NOT NULL UNIQUE,
    date_key            INTEGER NOT NULL REFERENCES dim_date(date_key),
    product_key         INTEGER NOT NULL REFERENCES dim_product(product_key),
    department_key      INTEGER NOT NULL REFERENCES dim_department(department_key),
    factory_key         INTEGER NOT NULL REFERENCES dim_factory(factory_key),
    production_order_id INTEGER NOT NULL,
    planned_quantity    INTEGER NOT NULL,
    produced_quantity   INTEGER NOT NULL,
    rejected_quantity   INTEGER NOT NULL,
    defect_type         VARCHAR(64),
    production_cost     NUMERIC(14, 2) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    loaded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- FACT 3: fact_inventory (Grain: 1 row per product per factory per snapshot date)
CREATE TABLE IF NOT EXISTS fact_inventory (
    inventory_fact_key  SERIAL PRIMARY KEY,
    source_inventory_id INTEGER NOT NULL UNIQUE,
    date_key            INTEGER NOT NULL REFERENCES dim_date(date_key),
    product_key         INTEGER NOT NULL REFERENCES dim_product(product_key),
    factory_key         INTEGER NOT NULL REFERENCES dim_factory(factory_key),
    available_quantity  INTEGER NOT NULL,
    reserved_quantity   INTEGER NOT NULL,
    inventory_value     NUMERIC(14, 2) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    loaded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- FACT 4: fact_purchase (Grain: 1 row per purchase_order_item)
CREATE TABLE IF NOT EXISTS fact_purchase (
    purchase_fact_key   SERIAL PRIMARY KEY,
    source_item_id      INTEGER NOT NULL UNIQUE,
    date_key            INTEGER NOT NULL REFERENCES dim_date(date_key),
    product_key         INTEGER NOT NULL REFERENCES dim_product(product_key),
    supplier_key        INTEGER NOT NULL REFERENCES dim_supplier(supplier_key),
    factory_key         INTEGER NOT NULL REFERENCES dim_factory(factory_key),
    purchase_order_id   INTEGER NOT NULL,
    po_number           VARCHAR(40) NOT NULL,
    po_status           VARCHAR(32) NOT NULL DEFAULT 'Received',
    raw_material_type   VARCHAR(80) NOT NULL,
    purchased_quantity  INTEGER NOT NULL,
    unit_cost           NUMERIC(12, 2) NOT NULL,
    total_purchase_cost NUMERIC(14, 2) NOT NULL,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    loaded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ETL MONITORING & LINEAGE TABLES
CREATE TABLE IF NOT EXISTS etl_runs (
    run_id              SERIAL PRIMARY KEY,
    mode                VARCHAR(24) NOT NULL,  -- FULL | INCREMENTAL
    status              VARCHAR(24) NOT NULL,  -- RUNNING | SUCCESS | FAILED
    current_stage       VARCHAR(32) NOT NULL DEFAULT 'INIT',
    started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at            TIMESTAMPTZ,
    duration_seconds    NUMERIC(10, 3),
    records_extracted   INTEGER NOT NULL DEFAULT 0,
    records_transformed INTEGER NOT NULL DEFAULT 0,
    records_loaded      INTEGER NOT NULL DEFAULT 0,
    records_rejected    INTEGER NOT NULL DEFAULT 0,
    error_message       TEXT
);

CREATE TABLE IF NOT EXISTS etl_error_logs (
    error_id            SERIAL PRIMARY KEY,
    run_id              INTEGER NOT NULL REFERENCES etl_runs(run_id) ON DELETE CASCADE,
    stage               VARCHAR(32) NOT NULL,
    source_table        VARCHAR(64) NOT NULL,
    source_record_id    VARCHAR(64),
    error_reason        TEXT NOT NULL,
    raw_payload         TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- EXTERNAL PUBLIC BENCHMARK TABLES (UN Comtrade & Carbonfact LCA)
CREATE TABLE IF NOT EXISTS external_trade_benchmarks (
    trade_id            SERIAL PRIMARY KEY,
    period_year         INTEGER NOT NULL,
    reporter_name       VARCHAR(80) NOT NULL,
    partner_name        VARCHAR(80) NOT NULL,
    flow_type           VARCHAR(24) NOT NULL,
    hs_code             VARCHAR(16) NOT NULL,
    commodity_desc      VARCHAR(160) NOT NULL,
    trade_value_usd     NUMERIC(18, 2) NOT NULL,
    net_weight_kg       NUMERIC(18, 2),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'UN_COMTRADE_PUBLIC',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Star Schema Indexes
CREATE INDEX IF NOT EXISTS idx_dim_product_id_curr ON dim_product(product_id, is_current);
CREATE INDEX IF NOT EXISTS idx_dim_supplier_id_curr ON dim_supplier(supplier_id, is_current);
CREATE INDEX IF NOT EXISTS idx_fact_sales_date ON fact_sales(date_key);
CREATE INDEX IF NOT EXISTS idx_fact_sales_prod ON fact_sales(product_key);
CREATE INDEX IF NOT EXISTS idx_fact_sales_cust ON fact_sales(customer_key);
CREATE INDEX IF NOT EXISTS idx_fact_prod_date ON fact_production(date_key);
CREATE INDEX IF NOT EXISTS idx_fact_prod_dept ON fact_production(department_key);
CREATE INDEX IF NOT EXISTS idx_fact_inv_date ON fact_inventory(date_key);
CREATE INDEX IF NOT EXISTS idx_fact_purch_date ON fact_purchase(date_key);
CREATE INDEX IF NOT EXISTS idx_fact_purch_supp ON fact_purchase(supplier_key);
