# LoomSight — Database & Dimensional Star Schema Design

## 1. Operational Database (`loomsight_oltp` — 3NF Normalized)

Full PostgreSQL DDL: [`database/operational/schema.sql`](../database/operational/schema.sql)

| # | Table | Purpose | Key Constraints |
|---|---|---|---|
| 1 | `departments` | Manufacturing units (Spinning, Weaving, Knitting, Dyeing, etc.) | `UNIQUE(department_code, department_name)` |
| 2 | `factories` | 5 physical textile plants | `CHECK (capacity_units_day > 0)` |
| 3 | `products` | 50 Finished Fabrics & Raw Materials (GSM, color, composition) | `UNIQUE(sku)`, `CHECK (gsm BETWEEN 1 AND 2000)` |
| 4 | `customers` | Export buyers, apparel brands, retail chains, wholesalers | `CHECK (customer_type IN (...))` |
| 5 | `suppliers` | Raw cotton, yarn, polymer & dye suppliers | `CHECK (rating BETWEEN 0 AND 5)` |
| 6 | `employees` | Factory & department personnel | FK to `departments`, `factories` |
| 7 | `production_orders` | Planned textile manufacturing runs | `CHECK (planned_quantity > 0)` |
| 8 | `production_records` | Shift/run output, defects & rejections | `CHECK (rejected_quantity <= produced_quantity)` |
| 9 | `sales_orders` | Customer order headers | FK to `customers`, `factories` |
| 10 | `sales_order_items` | Order line items (qty, price, cost) | `CHECK (quantity_sold > 0)` |
| 11 | `inventory` | Periodic stock snapshots (available vs reserved) | `UNIQUE(product_id, factory_id, snapshot_date)` |
| 12 | `inventory_movements` | Inbound, production output, dispatch & adjustments | `CHECK (quantity <> 0)` |
| 13 | `purchase_orders` | Raw material PO headers | FK to `suppliers`, `factories` |
| 14 | `purchase_order_items` | Raw material PO line items | `CHECK (purchased_quantity > 0)` |

---

## 2. Data Warehouse (`loomsight_dw` — Star Schema)

Full PostgreSQL DDL: [`database/warehouse/schema.sql`](../database/warehouse/schema.sql)

### Dimension Tables (Surrogate Primary Keys)
- **`dim_date`** (`date_key` YYYYMMDD): `full_date, day, month, month_name, quarter, year, weekday`
- **`dim_product`** (`product_key`) — **SCD Type 2**: Tracks historical changes to fabric specs, category, color, GSM, composition, and reorder levels via `valid_from`, `valid_to`, and `is_current`.
- **`dim_customer`** (`customer_key`): `customer_id, customer_name, customer_type, city, region`
- **`dim_supplier`** (`supplier_key`) — **SCD Type 2**: Tracks historical changes to supplier type, location, lead time, and rating via `valid_from`, `valid_to`, and `is_current`.
- **`dim_department`** (`department_key`): `department_id, department_name`
- **`dim_factory`** (`factory_key`): `factory_id, factory_name, location`

### Fact Tables & Documented Grain
| Fact Table | Grain Definition | Foreign Keys | Key Measures |
|---|---|---|---|
| `fact_sales` | One row per sales order line item (transaction-level) | `date_key, product_key, customer_key, factory_key` | `quantity_sold, unit_price, total_revenue, total_cost, profit` |
| `fact_production` | One row per production shift/run record (transaction-level) | `date_key, product_key, department_key, factory_key` | `planned_quantity, produced_quantity, rejected_quantity, production_cost` |
| `fact_inventory` | One row per product per factory per snapshot date (periodic snapshot) | `date_key, product_key, factory_key` | `available_quantity, reserved_quantity, inventory_value` |
| `fact_purchase` | One row per purchase order line item (transaction-level) | `date_key, product_key, supplier_key, factory_key` | `purchased_quantity, unit_cost, total_purchase_cost` |

*Transaction-level facts (`fact_sales`, `fact_production`, `fact_purchase`) are never mixed with periodic snapshot facts (`fact_inventory`).*
