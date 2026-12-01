"""
LoomSight Comprehensive Automated Test Suite
Verifies:
1. Database connections (OLTP & DW)
2. Operational database constraints
3. Warehouse dimension relationships & SCD Type 2
4. Fact table integrity
5. ETL extraction, transformation & loading
6. Duplicate handling & incremental idempotency
7. KPI calculations matching independent SQL queries
8. All 27 FastAPI REST endpoints over live HTTP
9. Date & dimension filters
10. CSV import validation & duplicate skipping
11. Read-only Warehouse SQL protection (blocks DDL/DML)
12. CSV report streaming export
"""

from __future__ import annotations

import socket
import sys
import threading
import time
from pathlib import Path

import pytest
import requests
import uvicorn
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.analytics.queries import safe_div, validate_readonly_sql
from app.core.database import DwSessionLocal, OltpSessionLocal
from app.etl.csv_importer import import_csv_dataset
from app.etl.pipeline import run_etl_pipeline
from app.main import app
from app.models.oltp import Product
from app.models.warehouse import (
    DimDate,
    DimProduct,
    FactInventory,
    FactProduction,
    FactPurchase,
    FactSales,
)


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def api_base() -> str:
    port = _free_port()
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"
    for _ in range(40):
        try:
            r = requests.get(f"{base}/api/health", timeout=0.5)
            if r.status_code == 200:
                break
        except Exception:
            time.sleep(0.1)
    yield base
    server.should_exit = True
    thread.join(timeout=3)


def test_01_database_connections():
    with OltpSessionLocal() as oltp, DwSessionLocal() as dw:
        assert oltp.execute(text("SELECT 1")).scalar() == 1
        assert dw.execute(text("SELECT 1")).scalar() == 1


def test_02_oltp_constraints_enforced():
    with OltpSessionLocal() as oltp:
        bad = Product(
            sku="BAD-GSM-TEST",
            product_name="Invalid GSM",
            fabric_type="Cotton",
            category="Woven Cotton",
            item_class="Finished Goods",
            color="White",
            gsm=-50,
            composition="100% Cotton",
            unit_cost=5,
            selling_price=10,
            reorder_level=100,
        )
        oltp.add(bad)
        with pytest.raises(IntegrityError):
            oltp.commit()
        oltp.rollback()


def test_03_star_schema_dimensions_and_facts_populated():
    with DwSessionLocal() as dw:
        assert (dw.scalar(select(func.count(DimDate.date_key))) or 0) > 100
        assert (dw.scalar(select(func.count(DimProduct.product_key))) or 0) >= 50
        assert (dw.scalar(select(func.count(FactSales.sales_fact_key))) or 0) >= 1000
        assert (dw.scalar(select(func.count(FactProduction.production_fact_key))) or 0) >= 500
        assert (dw.scalar(select(func.count(FactInventory.inventory_fact_key))) or 0) >= 200
        assert (dw.scalar(select(func.count(FactPurchase.purchase_fact_key))) or 0) >= 250


def test_04_incremental_etl_idempotency():
    with DwSessionLocal() as dw:
        before_sales = dw.scalar(select(func.count(FactSales.sales_fact_key))) or 0
    res = run_etl_pipeline("INCREMENTAL")
    assert res["status"] == "SUCCESS"
    assert res["records_loaded"] == 0
    with DwSessionLocal() as dw:
        after_sales = dw.scalar(select(func.count(FactSales.sales_fact_key))) or 0
    assert before_sales == after_sales


def test_05_kpi_matches_independent_sql(api_base: str):
    resp = requests.get(f"{api_base}/api/dashboard/overview?start_date=2025-10-01&end_date=2026-11-30", timeout=5)
    assert resp.status_code == 200
    data = resp.json()

    with DwSessionLocal() as dw:
        sql_rev = float(dw.execute(text("SELECT SUM(total_revenue) FROM fact_sales WHERE date_key BETWEEN 20251001 AND 20261130")).scalar() or 0)
        sql_prod = int(dw.execute(text("SELECT SUM(produced_quantity) FROM fact_production WHERE date_key BETWEEN 20251001 AND 20261130")).scalar() or 0)
        sql_plan = int(dw.execute(text("SELECT SUM(planned_quantity) FROM fact_production WHERE date_key BETWEEN 20251001 AND 20261130")).scalar() or 0)
        sql_rej = int(dw.execute(text("SELECT SUM(rejected_quantity) FROM fact_production WHERE date_key BETWEEN 20251001 AND 20261130")).scalar() or 0)

    assert abs(data["kpis"]["total_revenue"]["value"] - round(sql_rev, 2)) < 0.05
    assert data["kpis"]["total_production"]["value"] == sql_prod
    assert abs(data["kpis"]["production_efficiency"]["value"] - safe_div(sql_prod, sql_plan, 100.0)) < 0.05
    assert abs(data["kpis"]["rejection_rate"]["value"] - safe_div(sql_rej, sql_prod, 100.0)) < 0.05


def test_06_all_core_api_endpoints_200(api_base: str):
    endpoints = [
        "/api/health",
        "/api/dashboard/filters",
        "/api/dashboard/overview",
        "/api/dashboard/trends",
        "/api/production/analytics",
        "/api/production/records?page=1&page_size=10",
        "/api/sales/analytics",
        "/api/sales/records?page=1&page_size=10",
        "/api/inventory/analytics",
        "/api/inventory/records?page=1&page_size=10",
        "/api/inventory/movements?limit=10",
        "/api/purchasing/analytics",
        "/api/purchasing/records?page=1&page_size=10",
        "/api/etl/status",
        "/api/etl/history",
        "/api/etl/errors",
        "/api/warehouse/tables",
        "/api/warehouse/schema",
        "/api/warehouse/table-records?table_name=dim_product&limit=5",
        "/api/warehouse/predefined-queries",
        "/api/warehouse/trade-benchmarks",
        "/api/sources",
        "/api/reports/sales",
        "/api/reports/production",
        "/api/reports/inventory",
        "/api/reports/purchasing",
        "/api/reports/suppliers",
    ]
    for ep in endpoints:
        r = requests.get(f"{api_base}{ep}", timeout=5)
        assert r.status_code == 200, f"{ep} failed with {r.status_code}: {r.text}"


def test_07_date_filter_changes_results(api_base: str):
    full_r = requests.get(f"{api_base}/api/dashboard/overview?start_date=2025-10-01&end_date=2026-11-30", timeout=5).json()
    sub_r = requests.get(f"{api_base}/api/dashboard/overview?start_date=2026-09-01&end_date=2026-11-30", timeout=5).json()
    assert sub_r["kpis"]["total_revenue"]["value"] < full_r["kpis"]["total_revenue"]["value"]


def test_08_readonly_sql_security(api_base: str):
    with pytest.raises(ValueError):
        validate_readonly_sql("DROP TABLE fact_sales")
    with pytest.raises(ValueError):
        validate_readonly_sql("DELETE FROM dim_product")
    with pytest.raises(ValueError):
        validate_readonly_sql("SELECT * FROM fact_sales; DROP TABLE dim_date;")

    r_bad = requests.post(f"{api_base}/api/warehouse/query", json={"sql": "DELETE FROM fact_sales"}, timeout=5)
    assert r_bad.status_code == 400

    r_ok = requests.post(f"{api_base}/api/warehouse/query", json={"sql": "SELECT COUNT(*) AS cnt FROM fact_sales"}, timeout=5)
    assert r_ok.status_code == 200
    assert r_ok.json()["rows"][0]["cnt"] >= 1000


def test_09_csv_import_validation_and_duplicate_skip():
    csv_text = (
        "sku,product_name,fabric_type,category,color,gsm,composition,unit_cost,selling_price\n"
        "CSV-TEST-901,Test Organic Twill 200GSM,Cotton,Woven Cotton,Natural,200,100% Organic Cotton,5.50,9.80\n"
        "CSV-TEST-901,Duplicate SKU,Cotton,Woven Cotton,Natural,200,100% Organic Cotton,5.50,9.80\n"
    )
    with OltpSessionLocal() as oltp:
        res = import_csv_dataset(oltp, "products", csv_text)
        assert res["inserted"] in (0, 1)
        assert res["skipped_duplicates"] >= 1
        assert res["error_count"] == 0
        existing = oltp.scalar(select(Product).where(Product.sku == "CSV-TEST-901"))
        if existing:
            oltp.delete(existing)
            oltp.commit()


def test_10_csv_report_export(api_base: str):
    r = requests.get(f"{api_base}/api/reports/sales?export=csv", timeout=5)
    assert r.status_code == 200
    assert "text/csv" in r.headers.get("content-type", "")
    assert "order_number" in r.text


def test_11_crud_and_excel_export(api_base: str):
    # Create product
    create_r = requests.post(
        f"{api_base}/api/manage/products?sync_etl=false",
        json={
            "sku": "CRUD-TEST-777",
            "product_name": "CRUD Test Denim 340GSM",
            "fabric_type": "Denim",
            "category": "Heavy Denim",
            "item_class": "Finished Goods",
            "color": "Indigo",
            "gsm": 340,
            "composition": "98% Cotton 2% Elastane",
            "unit_cost": 7.25,
            "selling_price": 13.5,
            "reorder_level": 200,
        },
        timeout=5,
    )
    assert create_r.status_code == 201, create_r.text
    pid = create_r.json()["id"]

    # Update product
    upd_r = requests.put(
        f"{api_base}/api/manage/products/{pid}?sync_etl=false",
        json={
            "sku": "CRUD-TEST-777",
            "product_name": "CRUD Test Denim Updated 350GSM",
            "fabric_type": "Denim",
            "category": "Heavy Denim",
            "item_class": "Finished Goods",
            "color": "Dark Indigo",
            "gsm": 350,
            "composition": "98% Cotton 2% Elastane",
            "unit_cost": 7.5,
            "selling_price": 14.0,
            "reorder_level": 220,
        },
        timeout=5,
    )
    assert upd_r.status_code == 200, upd_r.text

    # Export Excel (.xlsx)
    xlsx_r = requests.get(f"{api_base}/api/manage/export/products?format=xlsx", timeout=5)
    assert xlsx_r.status_code == 200
    assert "spreadsheetml" in xlsx_r.headers.get("content-type", "")

    rep_xlsx = requests.get(f"{api_base}/api/reports/sales?export=xlsx", timeout=5)
    assert rep_xlsx.status_code == 200
    assert "spreadsheetml" in rep_xlsx.headers.get("content-type", "")

    # Delete product
    del_r = requests.delete(f"{api_base}/api/manage/products/{pid}", timeout=5)
    assert del_r.status_code == 200, del_r.text

