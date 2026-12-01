from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.analytics.queries import date_to_key, parse_date_window, safe_div
from app.core.database import get_dw_db
from app.models.warehouse import (
    DimCustomer,
    DimDate,
    DimFactory,
    DimProduct,
    FactSales,
)

router = APIRouter(prefix="/sales", tags=["Sales Analytics"])


@router.get("/analytics")
def get_sales_analytics(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    category: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)

    def _apply(q):
        q = q.where(FactSales.date_key >= s_key, FactSales.date_key <= e_key)
        if category:
            q = q.where(DimProduct.category == category)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        return q

    rev, prof, units, orders = dw.execute(
        _apply(
            select(
                func.coalesce(func.sum(FactSales.total_revenue), 0),
                func.coalesce(func.sum(FactSales.profit), 0),
                func.coalesce(func.sum(FactSales.quantity_sold), 0),
                func.count(func.distinct(FactSales.order_id)),
            )
            .join(DimProduct, FactSales.product_key == DimProduct.product_key)
            .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
        )
    ).one()
    rev, prof, units, orders = float(rev), float(prof), int(units), int(orders)

    monthly = [
        {
            "period": f"{r.month_name[:3]} {r.year}",
            "revenue": round(float(r.revenue), 2),
            "profit": round(float(r.profit), 2),
            "orders": int(r.orders),
            "units": int(r.units),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimDate.year,
                    DimDate.month,
                    DimDate.month_name,
                    func.sum(FactSales.total_revenue).label("revenue"),
                    func.sum(FactSales.profit).label("profit"),
                    func.count(func.distinct(FactSales.order_id)).label("orders"),
                    func.sum(FactSales.quantity_sold).label("units"),
                )
                .join(DimDate, FactSales.date_key == DimDate.date_key)
                .join(DimProduct, FactSales.product_key == DimProduct.product_key)
                .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
                .group_by(DimDate.year, DimDate.month, DimDate.month_name)
                .order_by(DimDate.year, DimDate.month)
            )
        ).all()
    ]

    by_product = [
        {
            "product": r.product_name,
            "fabric_type": r.fabric_type,
            "revenue": round(float(r.revenue), 2),
            "profit": round(float(r.profit), 2),
            "units": int(r.units),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimProduct.product_name,
                    DimProduct.fabric_type,
                    func.sum(FactSales.total_revenue).label("revenue"),
                    func.sum(FactSales.profit).label("profit"),
                    func.sum(FactSales.quantity_sold).label("units"),
                )
                .join(DimProduct, FactSales.product_key == DimProduct.product_key)
                .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
                .group_by(DimProduct.product_name, DimProduct.fabric_type)
                .order_by(desc(func.sum(FactSales.total_revenue)))
                .limit(10)
            )
        ).all()
    ]

    by_customer = [
        {
            "customer": r.customer_name,
            "customer_type": r.customer_type,
            "region": r.region,
            "revenue": round(float(r.revenue), 2),
            "orders": int(r.orders),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimCustomer.customer_name,
                    DimCustomer.customer_type,
                    DimCustomer.region,
                    func.sum(FactSales.total_revenue).label("revenue"),
                    func.count(func.distinct(FactSales.order_id)).label("orders"),
                )
                .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
                .join(DimProduct, FactSales.product_key == DimProduct.product_key)
                .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
                .group_by(DimCustomer.customer_name, DimCustomer.customer_type, DimCustomer.region)
                .order_by(desc(func.sum(FactSales.total_revenue)))
                .limit(10)
            )
        ).all()
    ]

    by_category = [
        {"category": r.category, "revenue": round(float(r.revenue), 2), "units": int(r.units)}
        for r in dw.execute(
            _apply(
                select(
                    DimProduct.category,
                    func.sum(FactSales.total_revenue).label("revenue"),
                    func.sum(FactSales.quantity_sold).label("units"),
                )
                .join(DimProduct, FactSales.product_key == DimProduct.product_key)
                .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
                .group_by(DimProduct.category)
                .order_by(desc(func.sum(FactSales.total_revenue)))
            )
        ).all()
    ]

    by_region = [
        {"region": r.region, "revenue": round(float(r.revenue), 2), "orders": int(r.orders)}
        for r in dw.execute(
            _apply(
                select(
                    DimCustomer.region,
                    func.sum(FactSales.total_revenue).label("revenue"),
                    func.count(func.distinct(FactSales.order_id)).label("orders"),
                )
                .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
                .join(DimProduct, FactSales.product_key == DimProduct.product_key)
                .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
                .group_by(DimCustomer.region)
                .order_by(desc(func.sum(FactSales.total_revenue)))
            )
        ).all()
    ]

    return {
        "kpis": {
            "total_revenue": round(rev, 2),
            "total_profit": round(prof, 2),
            "profit_margin_pct": safe_div(prof, rev, 100.0),
            "total_orders": orders,
            "total_units_sold": units,
            "average_order_value": safe_div(rev, orders),
        },
        "monthly_trend": monthly,
        "by_product": by_product,
        "by_customer": by_customer,
        "by_category": by_category,
        "by_region": by_region,
    }


@router.get("/records")
def get_sales_records(
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    base = (
        select(
            FactSales.sales_fact_key,
            FactSales.order_number,
            DimDate.full_date,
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
    )
    if category:
        base = base.where(DimProduct.category == category)
    if search:
        like = f"%{search}%"
        base = base.where(
            or_(
                FactSales.order_number.ilike(like),
                DimCustomer.customer_name.ilike(like),
                DimProduct.product_name.ilike(like),
                DimCustomer.region.ilike(like),
            )
        )

    total = dw.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = dw.execute(
        base.order_by(desc(FactSales.date_key), desc(FactSales.sales_fact_key))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.sales_fact_key,
                "order_number": r.order_number,
                "date": r.full_date.isoformat(),
                "customer": r.customer_name,
                "region": r.region,
                "product": r.product_name,
                "category": r.category,
                "factory": r.factory_name,
                "quantity": r.quantity_sold,
                "unit_price": float(r.unit_price),
                "revenue": float(r.total_revenue),
                "profit": float(r.profit),
            }
            for r in rows
        ],
    }
