from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.analytics.queries import date_to_key, parse_date_window
from app.core.database import get_dw_db
from app.models.warehouse import DimDate, DimFactory, DimProduct, DimSupplier, FactPurchase

router = APIRouter(prefix="/purchasing", tags=["Purchasing Analytics"])


@router.get("/analytics")
def get_purchasing_analytics(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    factory_id: Optional[int] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)

    def _apply(q):
        q = q.where(FactPurchase.date_key >= s_key, FactPurchase.date_key <= e_key)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        return q

    spend, qty, orders = dw.execute(
        _apply(
            select(
                func.coalesce(func.sum(FactPurchase.total_purchase_cost), 0),
                func.coalesce(func.sum(FactPurchase.purchased_quantity), 0),
                func.count(func.distinct(FactPurchase.purchase_order_id)),
            ).join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
        )
    ).one()

    outstanding = dw.scalar(
        _apply(
            select(func.count(func.distinct(FactPurchase.purchase_order_id)))
            .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
            .where(FactPurchase.po_status.in_(["Draft", "Ordered", "In Transit"]))
        )
    ) or 0

    monthly = [
        {
            "period": f"{r.month_name[:3]} {r.year}",
            "expenditure": round(float(r.spend), 2),
            "quantity": int(r.qty),
            "orders": int(r.orders),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimDate.year,
                    DimDate.month,
                    DimDate.month_name,
                    func.sum(FactPurchase.total_purchase_cost).label("spend"),
                    func.sum(FactPurchase.purchased_quantity).label("qty"),
                    func.count(func.distinct(FactPurchase.purchase_order_id)).label("orders"),
                )
                .join(DimDate, FactPurchase.date_key == DimDate.date_key)
                .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
                .group_by(DimDate.year, DimDate.month, DimDate.month_name)
                .order_by(DimDate.year, DimDate.month)
            )
        ).all()
    ]

    by_supplier = [
        {
            "supplier": r.supplier_name,
            "supplier_type": r.supplier_type,
            "region": r.region,
            "lead_time_days": int(r.lead_time_days),
            "rating": float(r.rating),
            "expenditure": round(float(r.spend), 2),
            "quantity": int(r.qty),
            "orders": int(r.orders),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimSupplier.supplier_name,
                    DimSupplier.supplier_type,
                    DimSupplier.region,
                    DimSupplier.lead_time_days,
                    DimSupplier.rating,
                    func.sum(FactPurchase.total_purchase_cost).label("spend"),
                    func.sum(FactPurchase.purchased_quantity).label("qty"),
                    func.count(func.distinct(FactPurchase.purchase_order_id)).label("orders"),
                )
                .join(DimSupplier, FactPurchase.supplier_key == DimSupplier.supplier_key)
                .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
                .group_by(
                    DimSupplier.supplier_name,
                    DimSupplier.supplier_type,
                    DimSupplier.region,
                    DimSupplier.lead_time_days,
                    DimSupplier.rating,
                )
                .order_by(desc(func.sum(FactPurchase.total_purchase_cost)))
                .limit(12)
            )
        ).all()
    ]

    by_material = [
        {"material": r.raw_material_type, "expenditure": round(float(r.spend), 2), "quantity": int(r.qty)}
        for r in dw.execute(
            _apply(
                select(
                    FactPurchase.raw_material_type,
                    func.sum(FactPurchase.total_purchase_cost).label("spend"),
                    func.sum(FactPurchase.purchased_quantity).label("qty"),
                )
                .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
                .group_by(FactPurchase.raw_material_type)
                .order_by(desc(func.sum(FactPurchase.total_purchase_cost)))
            )
        ).all()
    ]

    return {
        "kpis": {
            "total_expenditure": round(float(spend), 2),
            "total_quantity": int(qty),
            "total_orders": int(orders),
            "outstanding_orders": int(outstanding),
        },
        "monthly_trend": monthly,
        "by_supplier": by_supplier,
        "by_material": by_material,
    }


@router.get("/records")
def get_purchasing_records(
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    base = (
        select(
            FactPurchase.purchase_fact_key,
            FactPurchase.po_number,
            FactPurchase.po_status,
            DimDate.full_date,
            DimSupplier.supplier_name,
            DimSupplier.region,
            DimProduct.product_name,
            FactPurchase.raw_material_type,
            DimFactory.factory_name,
            FactPurchase.purchased_quantity,
            FactPurchase.unit_cost,
            FactPurchase.total_purchase_cost,
        )
        .join(DimDate, FactPurchase.date_key == DimDate.date_key)
        .join(DimSupplier, FactPurchase.supplier_key == DimSupplier.supplier_key)
        .join(DimProduct, FactPurchase.product_key == DimProduct.product_key)
        .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
    )
    if status:
        base = base.where(FactPurchase.po_status == status)
    if search:
        like = f"%{search}%"
        base = base.where(
            or_(
                FactPurchase.po_number.ilike(like),
                DimSupplier.supplier_name.ilike(like),
                FactPurchase.raw_material_type.ilike(like),
                DimProduct.product_name.ilike(like),
            )
        )

    total = dw.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = dw.execute(
        base.order_by(desc(FactPurchase.date_key), desc(FactPurchase.purchase_fact_key))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.purchase_fact_key,
                "po_number": r.po_number,
                "status": r.po_status,
                "date": r.full_date.isoformat(),
                "supplier": r.supplier_name,
                "region": r.region,
                "product": r.product_name,
                "material": r.raw_material_type,
                "factory": r.factory_name,
                "quantity": r.purchased_quantity,
                "unit_cost": float(r.unit_cost),
                "total_cost": float(r.total_purchase_cost),
            }
            for r in rows
        ],
    }
