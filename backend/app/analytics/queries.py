"""
LoomSight Business Intelligence KPI Formulas, Safe Read-Only SQL Validator,
and Predefined Analytical Warehouse Queries.

Consistent KPI Definitions (Section 18):
- Revenue               = SUM(fact_sales.total_revenue)
- Profit                = SUM(fact_sales.total_revenue - fact_sales.total_cost)
- Production Efficiency = (SUM(fact_production.produced_quantity) / SUM(fact_production.planned_quantity)) * 100
- Rejection Rate        = (SUM(fact_production.rejected_quantity) / SUM(fact_production.produced_quantity)) * 100
- Average Order Value   = Total Revenue / COUNT(DISTINCT fact_sales.order_id)
- Inventory Value       = SUM(fact_inventory.inventory_value) [latest snapshot in window]
- Purchase Expenditure  = SUM(fact_purchase.total_purchase_cost)
"""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

import sqlparse


def safe_div(numerator: float, denominator: float, scale: float = 1.0) -> float:
    if not denominator:
        return 0.0
    return round((float(numerator) / float(denominator)) * scale, 2)


def pct_change(current: float, previous: float) -> float:
    if not previous:
        return 0.0 if not current else 100.0
    return round(((float(current) - float(previous)) / abs(float(previous))) * 100.0, 2)


def parse_date_window(
    start_date: date | None,
    end_date: date | None,
) -> tuple[date, date, date, date]:
    """Return (start, end, prev_start, prev_end) for period-over-period comparisons."""
    end = end_date or date(2026, 11, 30)
    start = start_date or date(2025, 12, 1)
    if start > end:
        start, end = end, start
    span_days = max(1, (end - start).days + 1)
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span_days - 1)
    return start, end, prev_start, prev_end


def date_to_key(d: date) -> int:
    return d.year * 10000 + d.month * 100 + d.day


FORBIDDEN_SQL_PATTERN = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|ATTACH|DETACH|PRAGMA|GRANT|REVOKE|COPY|EXEC|EXECUTE|VACUUM|MERGE|CALL)\b",
    re.IGNORECASE,
)


def validate_readonly_sql(query: str) -> str:
    """Strictly allow single-statement SELECT / WITH analytical queries only."""
    cleaned = query.strip().rstrip(";").strip()
    if not cleaned:
        raise ValueError("SQL query cannot be empty.")

    statements = [s for s in sqlparse.split(cleaned) if s.strip()]
    if len(statements) != 1:
        raise ValueError("Only a single SQL statement is permitted.")

    parsed = sqlparse.parse(cleaned)[0]
    first_token = parsed.token_first(skip_cm=True, skip_ws=True)
    if first_token is None or first_token.value.upper() not in ("SELECT", "WITH"):
        raise ValueError("Only read-only SELECT or WITH queries are permitted in the Warehouse Explorer.")

    if FORBIDDEN_SQL_PATTERN.search(cleaned):
        raise ValueError("Destructive or DDL/DML SQL keywords are strictly blocked.")

    return cleaned


PREDEFINED_ANALYTICAL_QUERIES: list[dict[str, Any]] = [
    {
        "id": "monthly_revenue",
        "title": "1. Monthly Revenue & Profit Trend",
        "description": "Aggregates monthly revenue, cost, profit, and order volume from fact_sales joined with dim_date.",
        "sql": """SELECT d.year, d.month, d.month_name,
       COUNT(DISTINCT f.order_id) AS total_orders,
       SUM(f.quantity_sold) AS units_sold,
       ROUND(SUM(f.total_revenue), 2) AS total_revenue,
       ROUND(SUM(f.profit), 2) AS total_profit
FROM fact_sales f
JOIN dim_date d ON f.date_key = d.date_key
GROUP BY d.year, d.month, d.month_name
ORDER BY d.year, d.month""",
    },
    {
        "id": "top_selling_fabrics",
        "title": "2. Top-Selling Fabrics & Categories",
        "description": "Ranks textile products and fabric types by total revenue and units sold.",
        "sql": """SELECT p.fabric_type, p.category, p.product_name, p.gsm,
       SUM(f.quantity_sold) AS units_sold,
       ROUND(SUM(f.total_revenue), 2) AS total_revenue,
       ROUND(SUM(f.profit), 2) AS total_profit
FROM fact_sales f
JOIN dim_product p ON f.product_key = p.product_key
GROUP BY p.fabric_type, p.category, p.product_name, p.gsm
ORDER BY total_revenue DESC
LIMIT 15""",
    },
    {
        "id": "production_efficiency",
        "title": "3. Production Efficiency by Department",
        "description": "Compares planned vs produced output and computes efficiency % and rejection rate %.",
        "sql": """SELECT dep.department_name,
       SUM(f.planned_quantity) AS planned_qty,
       SUM(f.produced_quantity) AS produced_qty,
       SUM(f.rejected_quantity) AS rejected_qty,
       ROUND(CAST(SUM(f.produced_quantity) AS FLOAT) * 100.0 / NULLIF(SUM(f.planned_quantity), 0), 2) AS efficiency_pct,
       ROUND(CAST(SUM(f.rejected_quantity) AS FLOAT) * 100.0 / NULLIF(SUM(f.produced_quantity), 0), 2) AS rejection_rate_pct
FROM fact_production f
JOIN dim_department dep ON f.department_key = dep.department_key
GROUP BY dep.department_name
ORDER BY efficiency_pct DESC""",
    },
    {
        "id": "supplier_expenditure",
        "title": "4. Supplier Purchasing Expenditure",
        "description": "Ranks textile raw-material suppliers by total purchase expenditure and lead time.",
        "sql": """SELECT s.supplier_name, s.supplier_type, s.region, s.lead_time_days,
       COUNT(DISTINCT f.purchase_order_id) AS purchase_orders,
       SUM(f.purchased_quantity) AS total_qty,
       ROUND(SUM(f.total_purchase_cost), 2) AS total_expenditure
FROM fact_purchase f
JOIN dim_supplier s ON f.supplier_key = s.supplier_key
GROUP BY s.supplier_name, s.supplier_type, s.region, s.lead_time_days
ORDER BY total_expenditure DESC
LIMIT 15""",
    },
    {
        "id": "inventory_valuation",
        "title": "5. Latest Inventory Valuation by Fabric Type",
        "description": "Evaluates available vs reserved stock and total inventory valuation from the latest snapshot.",
        "sql": """SELECT p.fabric_type, p.item_class,
       SUM(f.available_quantity) AS available_stock,
       SUM(f.reserved_quantity) AS reserved_stock,
       ROUND(SUM(f.inventory_value), 2) AS total_inventory_value
FROM fact_inventory f
JOIN dim_product p ON f.product_key = p.product_key
WHERE f.date_key = (SELECT MAX(date_key) FROM fact_inventory)
GROUP BY p.fabric_type, p.item_class
ORDER BY total_inventory_value DESC""",
    },
    {
        "id": "rejection_analysis",
        "title": "6. Fabric Defect & Rejection Analysis",
        "description": "Breaks down rejected units by defect classification and factory.",
        "sql": """SELECT COALESCE(f.defect_type, 'Unspecified') AS defect_type,
       fac.factory_name,
       SUM(f.produced_quantity) AS produced_qty,
       SUM(f.rejected_quantity) AS rejected_qty,
       ROUND(CAST(SUM(f.rejected_quantity) AS FLOAT) * 100.0 / NULLIF(SUM(f.produced_quantity), 0), 2) AS rejection_rate_pct
FROM fact_production f
JOIN dim_factory fac ON f.factory_key = fac.factory_key
WHERE f.rejected_quantity > 0
GROUP BY f.defect_type, fac.factory_name
ORDER BY rejected_qty DESC
LIMIT 15""",
    },
]
