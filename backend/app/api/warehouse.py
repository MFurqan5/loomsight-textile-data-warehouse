from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, inspect, select, text
from sqlalchemy.orm import Session

from app.analytics.queries import PREDEFINED_ANALYTICAL_QUERIES, validate_readonly_sql
from app.core.database import DW_DIALECT, dw_engine, get_dw_db
from app.models.warehouse import EtlRun, ExternalTradeBenchmark

router = APIRouter(prefix="/warehouse", tags=["Data Warehouse Explorer"])

ALLOWED_WAREHOUSE_TABLES = {
    "dim_date": ("Dimension", "Calendar date dimension (YYYYMMDD surrogate key)"),
    "dim_product": ("Dimension (SCD2)", "Textile SKU catalog with SCD Type 2 history (valid_from/valid_to/is_current)"),
    "dim_customer": ("Dimension", "Textile buyers, export clients, and retail chains"),
    "dim_supplier": ("Dimension (SCD2)", "Raw material & dye suppliers with SCD Type 2 history"),
    "dim_department": ("Dimension", "Manufacturing departments (Spinning, Weaving, Dyeing, Sewing, etc.)"),
    "dim_factory": ("Dimension", "Physical textile factory locations"),
    "fact_sales": ("Fact", "Grain: One row per sales order line item (transaction-level)"),
    "fact_production": ("Fact", "Grain: One row per production shift/run record"),
    "fact_inventory": ("Fact", "Grain: One row per product per factory per snapshot date"),
    "fact_purchase": ("Fact", "Grain: One row per purchase order line item (transaction-level)"),
    "external_trade_benchmarks": ("External Benchmark", "UN Comtrade real textile & apparel trade statistics (HS 52, 61, 62)"),
}


def _serialize_val(val: Any) -> Any:
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    if isinstance(val, Decimal):
        return float(val)
    return val


@router.get("/tables")
def get_warehouse_tables(dw: Session = Depends(get_dw_db)):
    insp = inspect(dw_engine)
    last_etl = dw.scalar(select(EtlRun).where(EtlRun.status == "SUCCESS").order_by(desc(EtlRun.run_id)).limit(1))
    tables = []
    for name, (kind, desc_text) in ALLOWED_WAREHOUSE_TABLES.items():
        if not insp.has_table(name):
            continue
        count = dw.execute(text(f"SELECT COUNT(*) FROM {name}")).scalar() or 0
        cols = insp.get_columns(name)
        fks = insp.get_foreign_keys(name)
        pk_info = insp.get_pk_constraint(name)
        pks = pk_info.get("constrained_columns", []) if pk_info else []
        tables.append({
            "table_name": name,
            "table_type": kind,
            "description": desc_text,
            "record_count": int(count),
            "column_count": len(cols),
            "primary_keys": pks,
            "columns": [
                {"name": c["name"], "type": str(c["type"]), "nullable": bool(c.get("nullable", True)), "is_pk": c["name"] in pks}
                for c in cols
            ],
            "foreign_keys": [
                {
                    "column": fk["constrained_columns"][0] if fk["constrained_columns"] else "",
                    "references": f"{fk['referred_table']}.{fk['referred_columns'][0]}" if fk["referred_columns"] else fk["referred_table"],
                }
                for fk in fks
            ],
        })

    return {
        "engine": DW_DIALECT,
        "schema_pattern": "Star Schema (6 Dimensions incl. SCD Type 2 + 4 Fact Tables)",
        "last_refreshed_at": last_etl.ended_at.isoformat() if last_etl and last_etl.ended_at else None,
        "tables": tables,
    }


@router.get("/schema")
def get_warehouse_schema():
    return {
        "pattern": "Star Schema",
        "dimensions": [
            {"name": "dim_date", "pk": "date_key", "scd": "Static Calendar"},
            {"name": "dim_product", "pk": "product_key", "scd": "SCD Type 2 (valid_from, valid_to, is_current)"},
            {"name": "dim_customer", "pk": "customer_key", "scd": "SCD Type 1"},
            {"name": "dim_supplier", "pk": "supplier_key", "scd": "SCD Type 2 (valid_from, valid_to, is_current)"},
            {"name": "dim_department", "pk": "department_key", "scd": "SCD Type 1"},
            {"name": "dim_factory", "pk": "factory_key", "scd": "SCD Type 1"},
        ],
        "facts": [
            {
                "name": "fact_sales",
                "grain": "One row per sales order line item",
                "foreign_keys": ["date_key -> dim_date", "product_key -> dim_product", "customer_key -> dim_customer", "factory_key -> dim_factory"],
            },
            {
                "name": "fact_production",
                "grain": "One row per production shift/run record",
                "foreign_keys": ["date_key -> dim_date", "product_key -> dim_product", "department_key -> dim_department", "factory_key -> dim_factory"],
            },
            {
                "name": "fact_inventory",
                "grain": "One row per product per factory per snapshot date",
                "foreign_keys": ["date_key -> dim_date", "product_key -> dim_product", "factory_key -> dim_factory"],
            },
            {
                "name": "fact_purchase",
                "grain": "One row per purchase order line item",
                "foreign_keys": ["date_key -> dim_date", "product_key -> dim_product", "supplier_key -> dim_supplier", "factory_key -> dim_factory"],
            },
        ],
    }


@router.get("/table-records")
def get_warehouse_table_records(
    table_name: str = Query(...),
    limit: int = Query(25, ge=1, le=100),
    dw: Session = Depends(get_dw_db),
):
    if table_name not in ALLOWED_WAREHOUSE_TABLES:
        raise HTTPException(status_code=400, detail=f"Unknown or disallowed warehouse table: {table_name}")

    result = dw.execute(text(f"SELECT * FROM {table_name} LIMIT :lim"), {"lim": limit})
    columns = list(result.keys())
    rows = [{col: _serialize_val(val) for col, val in zip(columns, row)} for row in result.fetchall()]
    return {"table_name": table_name, "columns": columns, "rows": rows}


@router.get("/predefined-queries")
def get_predefined_queries():
    return {"queries": PREDEFINED_ANALYTICAL_QUERIES}


class SqlQueryRequest(BaseModel):
    sql: str
    limit: int = 100


@router.post("/query")
def execute_readonly_query(payload: SqlQueryRequest, dw: Session = Depends(get_dw_db)):
    import time
    t0 = time.perf_counter()
    try:
        safe_sql = validate_readonly_sql(payload.sql)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    try:
        result = dw.execute(text(safe_sql))
        columns = list(result.keys())
        raw_rows = result.fetchmany(min(payload.limit, 200))
        rows = [{col: _serialize_val(val) for col, val in zip(columns, r)} for r in raw_rows]
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {"columns": columns, "row_count": len(rows), "execution_time_ms": elapsed_ms, "rows": rows}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"SQL execution error: {exc}")


@router.get("/trade-benchmarks")
def get_trade_benchmarks(dw: Session = Depends(get_dw_db)):
    rows = dw.scalars(select(ExternalTradeBenchmark).order_by(desc(ExternalTradeBenchmark.trade_value_usd)).limit(40)).all()
    return {
        "source": "UN Comtrade Public Preview API (HS 52 Cotton, HS 61 Knitted Apparel, HS 62 Woven Apparel)",
        "items": [
            {
                "period_year": r.period_year,
                "reporter": r.reporter_name,
                "partner": r.partner_name,
                "flow": r.flow_type,
                "hs_code": r.hs_code,
                "commodity": r.commodity_desc,
                "trade_value_usd": float(r.trade_value_usd),
                "net_weight_kg": float(r.net_weight_kg) if r.net_weight_kg else None,
            }
            for r in rows
        ],
    }
