-- ============================================================================
-- LoomSight – Textile Data Warehouse & Business Intelligence Platform
-- OPERATIONAL DATABASE (OLTP) SCHEMA — PostgreSQL 16 (3NF Normalized)
-- Database: loomsight_oltp
-- ============================================================================

-- 1. Departments
CREATE TABLE IF NOT EXISTS departments (
    department_id       SERIAL PRIMARY KEY,
    department_code     VARCHAR(32) NOT NULL UNIQUE,
    department_name     VARCHAR(100) NOT NULL UNIQUE,
    description         TEXT,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Factories
CREATE TABLE IF NOT EXISTS factories (
    factory_id          SERIAL PRIMARY KEY,
    factory_code        VARCHAR(32) NOT NULL UNIQUE,
    factory_name        VARCHAR(120) NOT NULL UNIQUE,
    location            VARCHAR(120) NOT NULL,
    city                VARCHAR(80) NOT NULL,
    region              VARCHAR(80) NOT NULL,
    capacity_units_day  INTEGER NOT NULL CHECK (capacity_units_day > 0),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Products (Textile SKUs & Fabrics)
CREATE TABLE IF NOT EXISTS products (
    product_id          SERIAL PRIMARY KEY,
    sku                 VARCHAR(48) NOT NULL UNIQUE,
    product_name        VARCHAR(160) NOT NULL,
    fabric_type         VARCHAR(64) NOT NULL,
    category            VARCHAR(64) NOT NULL,
    item_class          VARCHAR(32) NOT NULL DEFAULT 'Finished Goods'
                        CHECK (item_class IN ('Finished Goods', 'Raw Material')),
    color               VARCHAR(48) NOT NULL,
    gsm                 INTEGER NOT NULL CHECK (gsm > 0 AND gsm <= 2000),
    composition         VARCHAR(120) NOT NULL,
    unit_cost           NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    selling_price       NUMERIC(12, 2) NOT NULL CHECK (selling_price >= 0),
    reorder_level       INTEGER NOT NULL DEFAULT 250 CHECK (reorder_level >= 0),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Customers
CREATE TABLE IF NOT EXISTS customers (
    customer_id         SERIAL PRIMARY KEY,
    customer_code       VARCHAR(32) NOT NULL UNIQUE,
    customer_name       VARCHAR(150) NOT NULL,
    customer_type       VARCHAR(48) NOT NULL
                        CHECK (customer_type IN ('Export Buyer', 'Wholesale', 'Retail Chain', 'Apparel Brand')),
    email               VARCHAR(120) UNIQUE,
    city                VARCHAR(80) NOT NULL,
    region              VARCHAR(80) NOT NULL,
    country             VARCHAR(80) NOT NULL DEFAULT 'Pakistan',
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
    supplier_id         SERIAL PRIMARY KEY,
    supplier_code       VARCHAR(32) NOT NULL UNIQUE,
    supplier_name       VARCHAR(150) NOT NULL,
    supplier_type       VARCHAR(64) NOT NULL,
    raw_material_type   VARCHAR(80) NOT NULL,
    city                VARCHAR(80) NOT NULL,
    region              VARCHAR(80) NOT NULL,
    lead_time_days      INTEGER NOT NULL DEFAULT 10 CHECK (lead_time_days >= 0),
    rating              NUMERIC(3, 2) NOT NULL DEFAULT 4.20 CHECK (rating >= 0 AND rating <= 5),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Employees
CREATE TABLE IF NOT EXISTS employees (
    employee_id         SERIAL PRIMARY KEY,
    employee_code       VARCHAR(32) NOT NULL UNIQUE,
    full_name           VARCHAR(120) NOT NULL,
    role                VARCHAR(80) NOT NULL,
    department_id       INTEGER NOT NULL REFERENCES departments(department_id) ON DELETE RESTRICT,
    factory_id          INTEGER NOT NULL REFERENCES factories(factory_id) ON DELETE RESTRICT,
    hire_date           DATE NOT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Production Orders
CREATE TABLE IF NOT EXISTS production_orders (
    production_order_id SERIAL PRIMARY KEY,
    order_number        VARCHAR(40) NOT NULL UNIQUE,
    product_id          INTEGER NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    department_id       INTEGER NOT NULL REFERENCES departments(department_id) ON DELETE RESTRICT,
    factory_id          INTEGER NOT NULL REFERENCES factories(factory_id) ON DELETE RESTRICT,
    planned_quantity    INTEGER NOT NULL CHECK (planned_quantity > 0),
    order_date          DATE NOT NULL,
    target_date         DATE NOT NULL,
    status              VARCHAR(32) NOT NULL DEFAULT 'Completed'
                        CHECK (status IN ('Planned', 'In Progress', 'Completed', 'Cancelled')),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Production Records
CREATE TABLE IF NOT EXISTS production_records (
    production_record_id SERIAL PRIMARY KEY,
    production_order_id  INTEGER NOT NULL REFERENCES production_orders(production_order_id) ON DELETE CASCADE,
    employee_id          INTEGER REFERENCES employees(employee_id) ON DELETE SET NULL,
    record_date          DATE NOT NULL,
    produced_quantity    INTEGER NOT NULL CHECK (produced_quantity >= 0),
    rejected_quantity    INTEGER NOT NULL DEFAULT 0 CHECK (rejected_quantity >= 0),
    defect_type          VARCHAR(64),
    production_cost      NUMERIC(14, 2) NOT NULL CHECK (production_cost >= 0),
    shift                VARCHAR(24) NOT NULL DEFAULT 'Day',
    data_source          VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_rejected_lte_produced CHECK (rejected_quantity <= produced_quantity)
);

-- 9. Sales Orders
CREATE TABLE IF NOT EXISTS sales_orders (
    sales_order_id      SERIAL PRIMARY KEY,
    order_number        VARCHAR(40) NOT NULL UNIQUE,
    customer_id         INTEGER NOT NULL REFERENCES customers(customer_id) ON DELETE RESTRICT,
    factory_id          INTEGER NOT NULL REFERENCES factories(factory_id) ON DELETE RESTRICT,
    order_date          DATE NOT NULL,
    status              VARCHAR(32) NOT NULL DEFAULT 'Fulfilled'
                        CHECK (status IN ('Pending', 'Processing', 'Shipped', 'Fulfilled', 'Cancelled')),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Sales Order Items
CREATE TABLE IF NOT EXISTS sales_order_items (
    sales_item_id       SERIAL PRIMARY KEY,
    sales_order_id      INTEGER NOT NULL REFERENCES sales_orders(sales_order_id) ON DELETE CASCADE,
    product_id          INTEGER NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    quantity_sold       INTEGER NOT NULL CHECK (quantity_sold > 0),
    unit_price          NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    unit_cost           NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Inventory (Current Stock by Product & Factory)
CREATE TABLE IF NOT EXISTS inventory (
    inventory_id        SERIAL PRIMARY KEY,
    product_id          INTEGER NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    factory_id          INTEGER NOT NULL REFERENCES factories(factory_id) ON DELETE RESTRICT,
    snapshot_date       DATE NOT NULL,
    available_quantity  INTEGER NOT NULL CHECK (available_quantity >= 0),
    reserved_quantity   INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
    reorder_level       INTEGER NOT NULL DEFAULT 250 CHECK (reorder_level >= 0),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_inventory_prod_fact_date UNIQUE (product_id, factory_id, snapshot_date)
);

-- 12. Inventory Movements
CREATE TABLE IF NOT EXISTS inventory_movements (
    movement_id         SERIAL PRIMARY KEY,
    product_id          INTEGER NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    factory_id          INTEGER NOT NULL REFERENCES factories(factory_id) ON DELETE RESTRICT,
    movement_date       DATE NOT NULL,
    movement_type       VARCHAR(32) NOT NULL
                        CHECK (movement_type IN ('INBOUND_PURCHASE', 'PRODUCTION_OUTPUT', 'SALES_DISPATCH', 'RESERVATION', 'ADJUSTMENT')),
    quantity            INTEGER NOT NULL CHECK (quantity <> 0),
    reference_code      VARCHAR(48),
    notes               TEXT,
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Purchase Orders
CREATE TABLE IF NOT EXISTS purchase_orders (
    purchase_order_id   SERIAL PRIMARY KEY,
    po_number           VARCHAR(40) NOT NULL UNIQUE,
    supplier_id         INTEGER NOT NULL REFERENCES suppliers(supplier_id) ON DELETE RESTRICT,
    factory_id          INTEGER NOT NULL REFERENCES factories(factory_id) ON DELETE RESTRICT,
    order_date          DATE NOT NULL,
    expected_date       DATE NOT NULL,
    status              VARCHAR(32) NOT NULL DEFAULT 'Received'
                        CHECK (status IN ('Draft', 'Ordered', 'In Transit', 'Received', 'Cancelled')),
    shipping_cost       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Purchase Order Items
CREATE TABLE IF NOT EXISTS purchase_order_items (
    purchase_item_id    SERIAL PRIMARY KEY,
    purchase_order_id   INTEGER NOT NULL REFERENCES purchase_orders(purchase_order_id) ON DELETE CASCADE,
    product_id          INTEGER NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    raw_material_type   VARCHAR(80) NOT NULL,
    purchased_quantity  INTEGER NOT NULL CHECK (purchased_quantity > 0),
    unit_cost           NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    data_source         VARCHAR(64) NOT NULL DEFAULT 'DEMO_EXTENSION',
    ingested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_prod_orders_date ON production_orders(order_date);
CREATE INDEX IF NOT EXISTS idx_prod_records_date ON production_records(record_date);
CREATE INDEX IF NOT EXISTS idx_sales_orders_date ON sales_orders(order_date);
CREATE INDEX IF NOT EXISTS idx_sales_items_product ON sales_order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_snapshot ON inventory(snapshot_date);
CREATE INDEX IF NOT EXISTS idx_inv_movements_date ON inventory_movements(movement_date);
CREATE INDEX IF NOT EXISTS idx_po_date ON purchase_orders(order_date);
CREATE INDEX IF NOT EXISTS idx_po_items_product ON purchase_order_items(product_id);
