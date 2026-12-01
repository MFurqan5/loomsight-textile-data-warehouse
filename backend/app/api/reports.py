from __future__ import annotations

import csv
import io
from datetime import date
from typing import Any, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.analytics.queries import date_to_key, parse_date_window, safe_div
from app.core.database import get_dw_db
from app.models.warehouse import (
    DimCustomer,
    DimDate,
    DimDepartment,
    DimFactory,
    DimProduct,
    DimSupplier,
    FactInventory,
    FactProduction,
    FactPurchase,
    FactSales,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


def _export_response(filename_base: str, rows: list[dict[str, Any]], fmt: str) -> StreamingResponse:
    if fmt == "xlsx":
        import pandas as pd
        df = pd.DataFrame(rows) if rows else pd.DataFrame([{"message": "No records found"}])
        buf = io.BytesIO()
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name="Report")
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{filename_base}.xlsx"'},
        )
    buf = io.StringIO()
    if rows:
        writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    else:
        buf.write("message\nNo records found\n")
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename_base}.csv"'},
    )


@router.get("/sales")
def report_sales(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    category: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    export: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)
    q = (
        select(
            DimDate.full_date,
            FactSales.order_number,
            DimCustomer.customer_name,
            DimCustomer.region,
            DimProduct.product_name,
            DimProduct.category,
            DimFactory.factory_name,
            FactSales.quantity_sold,
            FactSales.unit_price,
            FactSales.total_revenue,
            FactSales.profit,
        )
        .join(DimDate, FactSales.date_key == DimDate.date_key)
        .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
        .where(FactSales.date_key >= s_key, FactSales.date_key <= e_key)
        .order_by(desc(FactSales.date_key))
        .limit(500)
    )
    if category:
        q = q.where(DimProduct.category == category)
    if factory_id:
        q = q.where(DimFactory.factory_id == factory_id)

    rows = [
        {
            "date": r.full_date.isoformat(),
            "order_number": r.order_number,
            "customer": r.customer_name,
            "region": r.region,
            "product": r.product_name,
            "category": r.category,
            "factory": r.factory_name,
            "quantity_sold": r.quantity_sold,
            "unit_price": float(r.unit_price),
            "total_revenue": float(r.total_revenue),
            "profit": float(r.profit),
        }
        for r in dw.execute(q).all()
    ]
    if export in ("csv", "xlsx"):
        return _export_response("loomsight_sales_report", rows, export)
    return {"report": "Sales Performance", "row_count": len(rows), "rows": rows}


@router.get("/production")
def report_production(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    category: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    export: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)
    q = (
        select(
            DimDate.full_date,
            FactProduction.production_order_id,
            DimFactory.factory_name,
            DimDepartment.department_name,
            DimProduct.product_name,
            DimProduct.category,
            FactProduction.planned_quantity,
            FactProduction.produced_quantity,
            FactProduction.rejected_quantity,
            FactProduction.production_cost,
            FactProduction.data_source,
        )
        .join(DimDate, FactProduction.date_key == DimDate.date_key)
        .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
        .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
        .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
        .where(FactProduction.date_key >= s_key, FactProduction.date_key <= e_key)
        .order_by(desc(FactProduction.date_key))
        .limit(500)
    )
    if category:
        q = q.where(DimProduct.category == category)
    if factory_id:
        q = q.where(DimFactory.factory_id == factory_id)

    rows = [
        {
            "date": r.full_date.isoformat(),
            "production_order_id": r.production_order_id,
            "factory": r.factory_name,
            "department": r.department_name,
            "product": r.product_name,
            "category": r.category,
            "planned_quantity": r.planned_quantity,
            "produced_quantity": r.produced_quantity,
            "rejected_quantity": r.rejected_quantity,
            "efficiency_pct": safe_div(r.produced_quantity, r.planned_quantity, 100.0),
            "rejection_rate_pct": safe_div(r.rejected_quantity, r.produced_quantity, 100.0),
            "production_cost": float(r.production_cost),
            "data_source": r.data_source,
        }
        for r in dw.execute(q).all()
    ]
    if export in ("csv", "xlsx"):
        return _export_response("loomsight_production_report", rows, export)
    return {"report": "Production Performance", "row_count": len(rows), "rows": rows}


@router.get("/inventory")
def report_inventory(
    category: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    export: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    latest_dk = dw.scalar(select(func.max(FactInventory.date_key)))
    rows = []
    if latest_dk:
        q = (
            select(
                DimProduct.sku,
                DimProduct.product_name,
                DimProduct.fabric_type,
                DimProduct.category,
                DimProduct.item_class,
                DimFactory.factory_name,
                FactInventory.available_quantity,
                FactInventory.reserved_quantity,
                DimProduct.reorder_level,
                FactInventory.inventory_value,
            )
            .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
            .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
            .where(FactInventory.date_key == latest_dk)
            .order_by(FactInventory.available_quantity)
            .limit(500)
        )
        if category:
            q = q.where(DimProduct.category == category)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)

        rows = [
            {
                "sku": r.sku,
                "product": r.product_name,
                "fabric_type": r.fabric_type,
                "category": r.category,
                "item_class": r.item_class,
                "factory": r.factory_name,
                "available_stock": r.available_quantity,
                "reserved_stock": r.reserved_quantity,
                "total_stock": r.available_quantity + r.reserved_quantity,
                "reorder_level": r.reorder_level,
                "status": "Low Stock" if r.available_quantity <= r.reorder_level else "Healthy",
                "inventory_value": float(r.inventory_value),
            }
            for r in dw.execute(q).all()
        ]
    if export in ("csv", "xlsx"):
        return _export_response("loomsight_inventory_report", rows, export)
    return {"report": "Inventory Status", "row_count": len(rows), "rows": rows}


@router.get("/purchasing")
def report_purchasing(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    factory_id: Optional[int] = Query(None),
    export: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)
    q = (
        select(
            DimDate.full_date,
            FactPurchase.po_number,
            FactPurchase.po_status,
            DimSupplier.supplier_name,
            DimSupplier.region,
            FactPurchase.raw_material_type,
            DimFactory.factory_name,
            FactPurchase.purchased_quantity,
            FactPurchase.unit_cost,
            FactPurchase.total_purchase_cost,
        )
        .join(DimDate, FactPurchase.date_key == DimDate.date_key)
        .join(DimSupplier, FactPurchase.supplier_key == DimSupplier.supplier_key)
        .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
        .where(FactPurchase.date_key >= s_key, FactPurchase.date_key <= e_key)
        .order_by(desc(FactPurchase.date_key))
        .limit(500)
    )
    if factory_id:
        q = q.where(DimFactory.factory_id == factory_id)

    rows = [
        {
            "date": r.full_date.isoformat(),
            "po_number": r.po_number,
            "status": r.po_status,
            "supplier": r.supplier_name,
            "region": r.region,
            "raw_material": r.raw_material_type,
            "factory": r.factory_name,
            "quantity": r.purchased_quantity,
            "unit_cost": float(r.unit_cost),
            "total_purchase_cost": float(r.total_purchase_cost),
        }
        for r in dw.execute(q).all()
    ]
    if export in ("csv", "xlsx"):
        return _export_response("loomsight_purchasing_report", rows, export)
    return {"report": "Purchasing Expenditure", "row_count": len(rows), "rows": rows}


@router.get("/suppliers")
def report_suppliers(
    export: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    q = (
        select(
            DimSupplier.supplier_name,
            DimSupplier.supplier_type,
            DimSupplier.city,
            DimSupplier.region,
            DimSupplier.lead_time_days,
            DimSupplier.rating,
            func.count(func.distinct(FactPurchase.purchase_order_id)).label("orders"),
            func.coalesce(func.sum(FactPurchase.purchased_quantity), 0).label("total_qty"),
            func.coalesce(func.sum(FactPurchase.total_purchase_cost), 0).label("total_spend"),
        )
        .outerjoin(FactPurchase, DimSupplier.supplier_key == FactPurchase.supplier_key)
        .where(DimSupplier.is_current.is_(True))
        .group_by(
            DimSupplier.supplier_name,
            DimSupplier.supplier_type,
            DimSupplier.city,
            DimSupplier.region,
            DimSupplier.lead_time_days,
            DimSupplier.rating,
        )
        .order_by(desc(func.coalesce(func.sum(FactPurchase.total_purchase_cost), 0)))
    )
    rows = [
        {
            "supplier": r.supplier_name,
            "type": r.supplier_type,
            "city": r.city,
            "region": r.region,
            "lead_time_days": r.lead_time_days,
            "rating": float(r.rating),
            "purchase_orders": int(r.orders),
            "total_quantity": int(r.total_qty),
            "total_expenditure": round(float(r.total_spend), 2),
        }
        for r in dw.execute(q).all()
    ]
    if export in ("csv", "xlsx"):
        return _export_response("loomsight_supplier_performance", rows, export)
    return {"report": "Supplier Performance", "row_count": len(rows), "rows": rows}
