from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.analytics.queries import date_to_key, parse_date_window, safe_div
from app.core.database import get_dw_db
from app.models.warehouse import (
    DimDate,
    DimDepartment,
    DimFactory,
    DimProduct,
    FactProduction,
)

router = APIRouter(prefix="/production", tags=["Production Analytics"])


@router.get("/analytics")
def get_production_analytics(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    factory_id: Optional[int] = Query(None),
    department_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)

    def _apply(q):
        q = q.where(FactProduction.date_key >= s_key, FactProduction.date_key <= e_key)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        if department_id:
            q = q.where(DimDepartment.department_id == department_id)
        if category:
            q = q.where(DimProduct.category == category)
        return q

    totals = dw.execute(
        _apply(
            select(
                func.coalesce(func.sum(FactProduction.planned_quantity), 0),
                func.coalesce(func.sum(FactProduction.produced_quantity), 0),
                func.coalesce(func.sum(FactProduction.rejected_quantity), 0),
                func.coalesce(func.sum(FactProduction.production_cost), 0),
                func.count(FactProduction.production_fact_key),
            )
            .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
            .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
            .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
        )
    ).one()

    planned, produced, rejected, cost, total_runs = int(totals[0]), int(totals[1]), int(totals[2]), float(totals[3]), int(totals[4])

    monthly = [
        {
            "period": f"{r.month_name[:3]} {r.year}",
            "planned": int(r.planned),
            "produced": int(r.produced),
            "rejected": int(r.rejected),
            "efficiency": safe_div(r.produced, r.planned, 100.0),
            "rejection_rate": safe_div(r.rejected, r.produced, 100.0),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimDate.year,
                    DimDate.month,
                    DimDate.month_name,
                    func.sum(FactProduction.planned_quantity).label("planned"),
                    func.sum(FactProduction.produced_quantity).label("produced"),
                    func.sum(FactProduction.rejected_quantity).label("rejected"),
                )
                .join(DimDate, FactProduction.date_key == DimDate.date_key)
                .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
                .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
                .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
                .group_by(DimDate.year, DimDate.month, DimDate.month_name)
                .order_by(DimDate.year, DimDate.month)
            )
        ).all()
    ]

    by_department = [
        {
            "department": r.department_name,
            "planned": int(r.planned),
            "produced": int(r.produced),
            "rejected": int(r.rejected),
            "cost": round(float(r.cost), 2),
            "efficiency": safe_div(r.produced, r.planned, 100.0),
            "rejection_rate": safe_div(r.rejected, r.produced, 100.0),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimDepartment.department_name,
                    func.sum(FactProduction.planned_quantity).label("planned"),
                    func.sum(FactProduction.produced_quantity).label("produced"),
                    func.sum(FactProduction.rejected_quantity).label("rejected"),
                    func.sum(FactProduction.production_cost).label("cost"),
                )
                .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
                .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
                .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
                .group_by(DimDepartment.department_name)
                .order_by(desc(func.sum(FactProduction.produced_quantity)))
            )
        ).all()
    ]

    by_factory = [
        {
            "factory": r.factory_name,
            "location": r.location,
            "planned": int(r.planned),
            "produced": int(r.produced),
            "rejected": int(r.rejected),
            "efficiency": safe_div(r.produced, r.planned, 100.0),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimFactory.factory_name,
                    DimFactory.location,
                    func.sum(FactProduction.planned_quantity).label("planned"),
                    func.sum(FactProduction.produced_quantity).label("produced"),
                    func.sum(FactProduction.rejected_quantity).label("rejected"),
                )
                .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
                .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
                .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
                .group_by(DimFactory.factory_name, DimFactory.location)
                .order_by(desc(func.sum(FactProduction.produced_quantity)))
            )
        ).all()
    ]

    by_defect = [
        {"defect_type": r.defect_type or "Unspecified", "rejected": int(r.rejected), "runs": int(r.runs)}
        for r in dw.execute(
            _apply(
                select(
                    FactProduction.defect_type,
                    func.sum(FactProduction.rejected_quantity).label("rejected"),
                    func.count(FactProduction.production_fact_key).label("runs"),
                )
                .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
                .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
                .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
                .where(FactProduction.rejected_quantity > 0)
                .group_by(FactProduction.defect_type)
                .order_by(desc(func.sum(FactProduction.rejected_quantity)))
            )
        ).all()
    ]

    return {
        "kpis": {
            "planned_quantity": planned,
            "produced_quantity": produced,
            "rejected_quantity": rejected,
            "production_efficiency": safe_div(produced, planned, 100.0),
            "rejection_rate": safe_div(rejected, produced, 100.0),
            "production_cost": round(cost, 2),
            "total_runs": total_runs,
        },
        "monthly_trend": monthly,
        "by_department": by_department,
        "by_factory": by_factory,
        "by_defect": by_defect,
    }


@router.get("/records")
def get_production_records(
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    search: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    department_id: Optional[int] = Query(None),
    sort_by: str = Query("date"),
    sort_dir: str = Query("desc"),
    dw: Session = Depends(get_dw_db),
):
    base = (
        select(
            FactProduction.production_fact_key,
            FactProduction.production_order_id,
            DimDate.full_date,
            DimProduct.product_name,
            DimProduct.fabric_type,
            DimDepartment.department_name,
            DimFactory.factory_name,
            FactProduction.planned_quantity,
            FactProduction.produced_quantity,
            FactProduction.rejected_quantity,
            FactProduction.defect_type,
            FactProduction.production_cost,
            FactProduction.data_source,
        )
        .join(DimDate, FactProduction.date_key == DimDate.date_key)
        .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
        .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
        .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
    )
    if factory_id:
        base = base.where(DimFactory.factory_id == factory_id)
    if department_id:
        base = base.where(DimDepartment.department_id == department_id)
    if search:
        like = f"%{search}%"
        base = base.where(
            or_(
                DimProduct.product_name.ilike(like),
                DimDepartment.department_name.ilike(like),
                DimFactory.factory_name.ilike(like),
                FactProduction.defect_type.ilike(like),
            )
        )

    total = dw.scalar(select(func.count()).select_from(base.subquery())) or 0
    sort_col_map = {
        "date": DimDate.full_date,
        "produced": FactProduction.produced_quantity,
        "planned": FactProduction.planned_quantity,
        "rejected": FactProduction.rejected_quantity,
        "cost": FactProduction.production_cost,
    }
    col = sort_col_map.get(sort_by, DimDate.full_date)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)

    rows = dw.execute(base.order_by(order_expr, desc(FactProduction.production_fact_key)).offset((page - 1) * page_size).limit(page_size)).all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.production_fact_key,
                "order_id": r.production_order_id,
                "date": r.full_date.isoformat(),
                "product": r.product_name,
                "fabric_type": r.fabric_type,
                "department": r.department_name,
                "factory": r.factory_name,
                "planned": r.planned_quantity,
                "produced": r.produced_quantity,
                "rejected": r.rejected_quantity,
                "efficiency": safe_div(r.produced_quantity, r.planned_quantity, 100.0),
                "defect_type": r.defect_type or "None",
                "cost": float(r.production_cost),
                "data_source": r.data_source,
            }
            for r in rows
        ],
    }
