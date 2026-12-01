from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import desc, func, select, text
from sqlalchemy.orm import Session

from app.core.config import ROOT_DIR
from app.core.database import DW_DIALECT, OLTP_DIALECT, get_dw_db, get_oltp_db
from app.etl.csv_importer import DATASET_SCHEMAS, import_csv_dataset
from app.models.oltp import (
    Customer,
    Department,
    Factory,
    Inventory,
    Product,
    ProductionRecord,
    PurchaseOrderItem,
    SalesOrderItem,
    Supplier,
)
from app.models.warehouse import EtlRun

router = APIRouter(prefix="/sources", tags=["Data Sources"])


@router.get("")
def list_data_sources(oltp: Session = Depends(get_oltp_db), dw: Session = Depends(get_dw_db)):
    last_sync = dw.scalar(select(EtlRun).where(EtlRun.status == "SUCCESS").order_by(desc(EtlRun.run_id)).limit(1))
    oltp_total = (
        (oltp.scalar(select(func.count(Product.product_id))) or 0)
        + (oltp.scalar(select(func.count(Customer.customer_id))) or 0)
        + (oltp.scalar(select(func.count(Supplier.supplier_id))) or 0)
        + (oltp.scalar(select(func.count(Department.department_id))) or 0)
        + (oltp.scalar(select(func.count(Factory.factory_id))) or 0)
        + (oltp.scalar(select(func.count(ProductionRecord.production_record_id))) or 0)
        + (oltp.scalar(select(func.count(SalesOrderItem.sales_item_id))) or 0)
        + (oltp.scalar(select(func.count(Inventory.inventory_id))) or 0)
        + (oltp.scalar(select(func.count(PurchaseOrderItem.purchase_item_id))) or 0)
    )

    sources: list[dict[str, Any]] = [
        {
            "id": "loomsight_oltp",
            "name": "LoomSight Operational ERP Database (OLTP)",
            "database_type": "PostgreSQL (3NF)" if OLTP_DIALECT == "postgresql" else "SQLite Local Fallback (PostgreSQL-compatible)",
            "category": "Primary Operational Transactional DB",
            "connection_status": "Connected",
            "last_sync": last_sync.ended_at.isoformat() if last_sync and last_sync.ended_at else None,
            "record_count": int(oltp_total),
            "data_origin": "INTEGRATED_OLTP",
        }
    ]

    manifest_path = ROOT_DIR / "data" / "raw" / "manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for ds in manifest.get("datasets", []):
            sources.append({
                "id": ds["id"],
                "name": ds["name"],
                "database_type": "Raw Public Dataset (CSV/JSON)" if ds["data_origin"] == "REAL_PUBLIC_DATASET" else "Seeded Operational Extension",
                "category": ds["category"],
                "connection_status": "Available" if ds["status"] in ("downloaded", "available") else "Unavailable",
                "last_sync": ds.get("ingested_at_utc"),
                "record_count": ds.get("record_count", 0),
                "license": ds.get("license"),
                "source_url": ds.get("source_url"),
                "local_path": ds.get("local_path"),
                "data_origin": ds.get("data_origin"),
            })

    return {
        "oltp_engine": OLTP_DIALECT,
        "dw_engine": DW_DIALECT,
        "supported_csv_datasets": DATASET_SCHEMAS,
        "sources": sources,
    }


@router.post("/test")
def test_database_connectivity(oltp: Session = Depends(get_oltp_db), dw: Session = Depends(get_dw_db)):
    oltp_ok = False
    dw_ok = False
    try:
        oltp.execute(text("SELECT 1"))
        oltp_ok = True
    except Exception:
        oltp_ok = False
    try:
        dw.execute(text("SELECT 1"))
        dw_ok = True
    except Exception:
        dw_ok = False

    return {
        "oltp": {"connected": oltp_ok, "dialect": OLTP_DIALECT},
        "warehouse": {"connected": dw_ok, "dialect": DW_DIALECT},
        "overall_status": "Healthy" if (oltp_ok and dw_ok) else "Degraded",
    }


@router.post("/validate")
def validate_operational_data(oltp: Session = Depends(get_oltp_db)):
    invalid_prod = oltp.scalar(
        select(func.count(ProductionRecord.production_record_id)).where(
            ProductionRecord.rejected_quantity > ProductionRecord.produced_quantity
        )
    ) or 0
    zero_sales = oltp.scalar(
        select(func.count(SalesOrderItem.sales_item_id)).where(SalesOrderItem.quantity_sold <= 0)
    ) or 0
    neg_inv = oltp.scalar(
        select(func.count(Inventory.inventory_id)).where(Inventory.available_quantity < 0)
    ) or 0
    null_sku = oltp.scalar(select(func.count(Product.product_id)).where(Product.sku.is_(None))) or 0

    checks = [
        {"check": "Production: rejected_quantity <= produced_quantity", "violations": int(invalid_prod), "passed": invalid_prod == 0},
        {"check": "Sales: quantity_sold > 0", "violations": int(zero_sales), "passed": zero_sales == 0},
        {"check": "Inventory: available_quantity >= 0", "violations": int(neg_inv), "passed": neg_inv == 0},
        {"check": "Products: non-null SKU", "violations": int(null_sku), "passed": null_sku == 0},
    ]
    return {"passed_all": all(c["passed"] for c in checks), "checks": checks}


@router.post("/import-csv")
async def upload_csv(
    dataset_type: str = Form(...),
    file: UploadFile = File(...),
    oltp: Session = Depends(get_oltp_db),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")
    raw_bytes = await file.read()
    try:
        content = raw_bytes.decode("utf-8-sig")
        result = import_csv_dataset(oltp, dataset_type=dataset_type, csv_content=content)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"CSV import failed: {exc}")
