from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.analytics.queries import date_to_key, parse_date_window, pct_change, safe_div
from app.core.database import get_dw_db, get_oltp_db
from app.models.oltp import InventoryMovement, Product
from app.models.warehouse import (
    DimCustomer,
    DimDate,
    DimDepartment,
    DimFactory,
    DimProduct,
    DimSupplier,
    EtlRun,
    FactInventory,
    FactProduction,
    FactPurchase,
    FactSales,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/filters")
def get_dashboard_filters(dw: Session = Depends(get_dw_db)):
    categories = [
        r[0]
        for r in dw.execute(
            select(DimProduct.category).where(DimProduct.is_current.is_(True)).distinct().order_by(DimProduct.category)
        ).all()
    ]
    fabric_types = [
        r[0]
        for r in dw.execute(
            select(DimProduct.fabric_type).where(DimProduct.is_current.is_(True)).distinct().order_by(DimProduct.fabric_type)
        ).all()
    ]
    factories = [
        {"factory_id": f.factory_id, "factory_key": f.factory_key, "factory_name": f.factory_name, "location": f.location}
        for f in dw.scalars(select(DimFactory).order_by(DimFactory.factory_name)).all()
    ]
    departments = [
        {"department_id": d.department_id, "department_key": d.department_key, "department_name": d.department_name}
        for d in dw.scalars(select(DimDepartment).order_by(DimDepartment.department_name)).all()
    ]
    products = [
        {"product_id": p.product_id, "product_name": p.product_name, "category": p.category}
        for p in dw.scalars(select(DimProduct).where(DimProduct.is_current.is_(True)).order_by(DimProduct.product_name)).all()
    ]
    customers = [
        {"customer_id": c.customer_id, "customer_name": c.customer_name, "region": c.region}
        for c in dw.scalars(select(DimCustomer).order_by(DimCustomer.customer_name)).all()
    ]
    suppliers = [
        {"supplier_id": s.supplier_id, "supplier_name": s.supplier_name, "region": s.region}
        for s in dw.scalars(select(DimSupplier).where(DimSupplier.is_current.is_(True)).order_by(DimSupplier.supplier_name)).all()
    ]
    min_d, max_d = dw.execute(select(func.min(DimDate.full_date), func.max(DimDate.full_date))).one()
    return {
        "categories": categories,
        "fabric_types": fabric_types,
        "factories": factories,
        "departments": departments,
        "products": products,
        "customers": customers,
        "suppliers": suppliers,
        "date_bounds": {
            "min_date": min_d.isoformat() if min_d else "2025-10-01",
            "max_date": max_d.isoformat() if max_d else "2026-11-30",
        },
    }


@router.get("/overview")
def get_dashboard_overview(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    category: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    department_id: Optional[int] = Query(None),
    product_id: Optional[int] = Query(None),
    customer_id: Optional[int] = Query(None),
    supplier_id: Optional[int] = Query(None),
    dw: Session = Depends(get_dw_db),
    oltp: Session = Depends(get_oltp_db),
):
    s_date, e_date, ps_date, pe_date = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)
    ps_key, pe_key = date_to_key(ps_date), date_to_key(pe_date)

    def _sales_agg(dk1: int, dk2: int):
        q = (
            select(
                func.coalesce(func.sum(FactSales.total_revenue), 0),
                func.coalesce(func.sum(FactSales.profit), 0),
                func.count(func.distinct(FactSales.order_id)),
            )
            .join(DimProduct, FactSales.product_key == DimProduct.product_key)
            .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
            .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
            .where(FactSales.date_key >= dk1, FactSales.date_key <= dk2)
        )
        if category:
            q = q.where(DimProduct.category == category)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        if product_id:
            q = q.where(DimProduct.product_id == product_id)
        if customer_id:
            q = q.where(DimCustomer.customer_id == customer_id)
        rev, prof, orders = dw.execute(q).one()
        return float(rev or 0), float(prof or 0), int(orders or 0)

    def _prod_agg(dk1: int, dk2: int):
        q = (
            select(
                func.coalesce(func.sum(FactProduction.planned_quantity), 0),
                func.coalesce(func.sum(FactProduction.produced_quantity), 0),
                func.coalesce(func.sum(FactProduction.rejected_quantity), 0),
                func.coalesce(func.sum(FactProduction.production_cost), 0),
            )
            .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
            .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
            .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
            .where(FactProduction.date_key >= dk1, FactProduction.date_key <= dk2)
        )
        if category:
            q = q.where(DimProduct.category == category)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        if department_id:
            q = q.where(DimDepartment.department_id == department_id)
        if product_id:
            q = q.where(DimProduct.product_id == product_id)
        planned, produced, rejected, cost = dw.execute(q).one()
        return int(planned or 0), int(produced or 0), int(rejected or 0), float(cost or 0)

    def _purch_agg(dk1: int, dk2: int):
        q = (
            select(func.coalesce(func.sum(FactPurchase.total_purchase_cost), 0))
            .join(DimProduct, FactPurchase.product_key == DimProduct.product_key)
            .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
            .join(DimSupplier, FactPurchase.supplier_key == DimSupplier.supplier_key)
            .where(FactPurchase.date_key >= dk1, FactPurchase.date_key <= dk2)
        )
        if category:
            q = q.where(DimProduct.category == category)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        if product_id:
            q = q.where(DimProduct.product_id == product_id)
        if supplier_id:
            q = q.where(DimSupplier.supplier_id == supplier_id)
        return float(dw.scalar(q) or 0)

    def _inv_snapshot(dk_max: int):
        latest_dk = dw.scalar(select(func.max(FactInventory.date_key)).where(FactInventory.date_key <= dk_max))
        if not latest_dk:
            latest_dk = dw.scalar(select(func.max(FactInventory.date_key)))
        if not latest_dk:
            return 0.0
        q = (
            select(func.coalesce(func.sum(FactInventory.inventory_value), 0))
            .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
            .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
            .where(FactInventory.date_key == latest_dk)
        )
        if category:
            q = q.where(DimProduct.category == category)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        if product_id:
            q = q.where(DimProduct.product_id == product_id)
        return float(dw.scalar(q) or 0)

    curr_rev, curr_profit, curr_orders = _sales_agg(s_key, e_key)
    prev_rev, prev_profit, prev_orders = _sales_agg(ps_key, pe_key)

    curr_plan, curr_prod, curr_rej, _ = _prod_agg(s_key, e_key)
    prev_plan, prev_prod, prev_rej, _ = _prod_agg(ps_key, pe_key)

    curr_eff = safe_div(curr_prod, curr_plan, 100.0)
    prev_eff = safe_div(prev_prod, prev_plan, 100.0)
    curr_rej_rate = safe_div(curr_rej, curr_prod, 100.0)
    prev_rej_rate = safe_div(prev_rej, prev_prod, 100.0)

    curr_inv = _inv_snapshot(e_key)
    prev_inv = _inv_snapshot(pe_key)

    curr_purch = _purch_agg(s_key, e_key)
    prev_purch = _purch_agg(ps_key, pe_key)

    curr_aov = safe_div(curr_rev, curr_orders)
    prev_aov = safe_div(prev_rev, prev_orders)

    recent_sales = [
        {
            "order_number": r.order_number,
            "customer": r.customer_name,
            "product": r.product_name,
            "revenue": float(r.total_revenue),
            "date": r.full_date.isoformat(),
        }
        for r in dw.execute(
            select(
                FactSales.order_number,
                DimCustomer.customer_name,
                DimProduct.product_name,
                FactSales.total_revenue,
                DimDate.full_date,
            )
            .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
            .join(DimProduct, FactSales.product_key == DimProduct.product_key)
            .join(DimDate, FactSales.date_key == DimDate.date_key)
            .order_by(desc(FactSales.date_key), desc(FactSales.sales_fact_key))
            .limit(6)
        ).all()
    ]

    recent_production = [
        {
            "production_order_id": r.production_order_id,
            "department": r.department_name,
            "product": r.product_name,
            "produced": r.produced_quantity,
            "rejected": r.rejected_quantity,
            "date": r.full_date.isoformat(),
            "data_source": r.data_source,
        }
        for r in dw.execute(
            select(
                FactProduction.production_order_id,
                DimDepartment.department_name,
                DimProduct.product_name,
                FactProduction.produced_quantity,
                FactProduction.rejected_quantity,
                DimDate.full_date,
                FactProduction.data_source,
            )
            .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
            .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
            .join(DimDate, FactProduction.date_key == DimDate.date_key)
            .order_by(desc(FactProduction.date_key), desc(FactProduction.production_fact_key))
            .limit(6)
        ).all()
    ]

    recent_movements = [
        {
            "reference_code": r.reference_code,
            "product": r.product_name,
            "movement_type": r.movement_type,
            "quantity": r.quantity,
            "date": r.movement_date.isoformat(),
        }
        for r in oltp.execute(
            select(
                InventoryMovement.reference_code,
                Product.product_name,
                InventoryMovement.movement_type,
                InventoryMovement.quantity,
                InventoryMovement.movement_date,
            )
            .join(Product, InventoryMovement.product_id == Product.product_id)
            .order_by(desc(InventoryMovement.movement_date), desc(InventoryMovement.movement_id))
            .limit(6)
        ).all()
    ]

    recent_etl = [
        {
            "run_id": r.run_id,
            "mode": r.mode,
            "status": r.status,
            "records_loaded": r.records_loaded,
            "records_rejected": r.records_rejected,
            "duration_seconds": float(r.duration_seconds or 0),
            "started_at": r.started_at.isoformat(),
        }
        for r in dw.scalars(select(EtlRun).order_by(desc(EtlRun.run_id)).limit(6)).all()
    ]

    lineage_counts = dw.execute(
        select(FactProduction.data_source, func.count(FactProduction.production_fact_key)).group_by(FactProduction.data_source)
    ).all()

    return {
        "window": {"start_date": s_date.isoformat(), "end_date": e_date.isoformat()},
        "kpis": {
            "total_production": {"value": curr_prod, "previous": prev_prod, "change_pct": pct_change(curr_prod, prev_prod)},
            "total_revenue": {"value": round(curr_rev, 2), "previous": round(prev_rev, 2), "change_pct": pct_change(curr_rev, prev_rev)},
            "total_orders": {"value": curr_orders, "previous": prev_orders, "change_pct": pct_change(curr_orders, prev_orders)},
            "inventory_value": {"value": round(curr_inv, 2), "previous": round(prev_inv, 2), "change_pct": pct_change(curr_inv, prev_inv)},
            "total_purchase_cost": {"value": round(curr_purch, 2), "previous": round(prev_purch, 2), "change_pct": pct_change(curr_purch, prev_purch)},
            "net_profit": {"value": round(curr_profit, 2), "previous": round(prev_profit, 2), "change_pct": pct_change(curr_profit, prev_profit)},
            "total_profit": {"value": round(curr_profit, 2), "previous": round(prev_profit, 2), "change_pct": pct_change(curr_profit, prev_profit)},
            "production_efficiency": {"value": curr_eff, "previous": prev_eff, "change_pct": round(curr_eff - prev_eff, 2)},
            "average_order_value": {"value": curr_aov, "previous": prev_aov, "change_pct": pct_change(curr_aov, prev_aov)},
            "rejection_rate": {"value": curr_rej_rate, "previous": prev_rej_rate, "change_pct": round(curr_rej_rate - prev_rej_rate, 2)},
        },
        "recent_activity": {
            "production": recent_production,
            "sales": recent_sales,
            "inventory_movements": recent_movements,
            "etl_runs": recent_etl,
        },
        "data_lineage": {
            "production_sources": {src: cnt for src, cnt in lineage_counts},
            "coverage_note": "PostgreSQL Star Schema combining UCI Garment Operations + UN Comtrade HS 52/61/62 + LoomSight Operational ERP.",
        },
    }


@router.get("/trends")
def get_dashboard_trends(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    category: Optional[str] = Query(None),
    factory_id: Optional[int] = Query(None),
    department_id: Optional[int] = Query(None),
    product_id: Optional[int] = Query(None),
    customer_id: Optional[int] = Query(None),
    supplier_id: Optional[int] = Query(None),
    dw: Session = Depends(get_dw_db),
):
    s_date, e_date, _, _ = parse_date_window(start_date, end_date)
    s_key, e_key = date_to_key(s_date), date_to_key(e_date)

    # 1. Monthly Revenue & Profit Analysis
    rev_q = (
        select(
            DimDate.year,
            DimDate.month,
            DimDate.month_name,
            func.sum(FactSales.total_revenue).label("revenue"),
            func.sum(FactSales.total_cost).label("cost"),
            func.sum(FactSales.profit).label("profit"),
            func.count(func.distinct(FactSales.order_id)).label("orders"),
        )
        .join(DimDate, FactSales.date_key == DimDate.date_key)
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
        .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .where(FactSales.date_key >= s_key, FactSales.date_key <= e_key)
        .group_by(DimDate.year, DimDate.month, DimDate.month_name)
        .order_by(DimDate.year, DimDate.month)
    )
    if category:
        rev_q = rev_q.where(DimProduct.category == category)
    if factory_id:
        rev_q = rev_q.where(DimFactory.factory_id == factory_id)
    if product_id:
        rev_q = rev_q.where(DimProduct.product_id == product_id)
    if customer_id:
        rev_q = rev_q.where(DimCustomer.customer_id == customer_id)

    revenue_trend = []
    profit_trend = []
    for r in dw.execute(rev_q).all():
        rev = round(float(r.revenue or 0), 2)
        cost = round(float(r.cost or 0), 2)
        prof = round(float(r.profit or 0), 2)
        period = f"{r.month_name[:3]} {r.year}"
        revenue_trend.append({"period": period, "revenue": rev, "profit": prof, "orders": int(r.orders or 0)})
        profit_trend.append({"period": period, "revenue": rev, "cost": cost, "profit": prof, "margin_pct": safe_div(prof, rev, 100.0)})

    # 2. Sales by Product Category (Donut)
    cat_q = (
        select(
            DimProduct.category,
            func.sum(FactSales.total_revenue).label("revenue"),
            func.sum(FactSales.quantity_sold).label("units"),
        )
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
        .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .where(FactSales.date_key >= s_key, FactSales.date_key <= e_key)
        .group_by(DimProduct.category)
        .order_by(desc(func.sum(FactSales.total_revenue)))
    )
    if category:
        cat_q = cat_q.where(DimProduct.category == category)
    if factory_id:
        cat_q = cat_q.where(DimFactory.factory_id == factory_id)
    if product_id:
        cat_q = cat_q.where(DimProduct.product_id == product_id)
    if customer_id:
        cat_q = cat_q.where(DimCustomer.customer_id == customer_id)
    sales_by_category = [
        {"category": r.category, "revenue": round(float(r.revenue or 0), 2), "units": int(r.units or 0)}
        for r in dw.execute(cat_q).all()
    ]

    # 3. Production Trends (Monthly Line) & Efficiency
    eff_q = (
        select(
            DimDate.year,
            DimDate.month,
            DimDate.month_name,
            func.sum(FactProduction.planned_quantity).label("planned"),
            func.sum(FactProduction.produced_quantity).label("produced"),
            func.sum(FactProduction.rejected_quantity).label("rejected"),
        )
        .join(DimDate, FactProduction.date_key == DimDate.date_key)
        .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
        .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
        .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
        .where(FactProduction.date_key >= s_key, FactProduction.date_key <= e_key)
        .group_by(DimDate.year, DimDate.month, DimDate.month_name)
        .order_by(DimDate.year, DimDate.month)
    )
    if category:
        eff_q = eff_q.where(DimProduct.category == category)
    if factory_id:
        eff_q = eff_q.where(DimFactory.factory_id == factory_id)
    if department_id:
        eff_q = eff_q.where(DimDepartment.department_id == department_id)
    if product_id:
        eff_q = eff_q.where(DimProduct.product_id == product_id)

    efficiency_trend = [
        {
            "period": f"{r.month_name[:3]} {r.year}",
            "planned": int(r.planned or 0),
            "produced": int(r.produced or 0),
            "rejected": int(r.rejected or 0),
            "efficiency": safe_div(r.produced or 0, r.planned or 0, 100.0),
            "rejection_rate": safe_div(r.rejected or 0, r.produced or 0, 100.0),
        }
        for r in dw.execute(eff_q).all()
    ]

    # 4. Production by Factory (Bar)
    prod_fac_q = (
        select(
            DimFactory.factory_name,
            func.sum(FactProduction.planned_quantity).label("planned"),
            func.sum(FactProduction.produced_quantity).label("produced"),
            func.sum(FactProduction.rejected_quantity).label("rejected"),
        )
        .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
        .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
        .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
        .where(FactProduction.date_key >= s_key, FactProduction.date_key <= e_key)
        .group_by(DimFactory.factory_name)
        .order_by(desc(func.sum(FactProduction.produced_quantity)))
    )
    if category:
        prod_fac_q = prod_fac_q.where(DimProduct.category == category)
    if factory_id:
        prod_fac_q = prod_fac_q.where(DimFactory.factory_id == factory_id)
    if department_id:
        prod_fac_q = prod_fac_q.where(DimDepartment.department_id == department_id)
    if product_id:
        prod_fac_q = prod_fac_q.where(DimProduct.product_id == product_id)

    production_by_factory = [
        {
            "factory": r.factory_name.replace(" Weaving & Spinning Mill", "").replace(" Apparel & Knitting Complex", "").replace(" Denim & Export Hub", "").replace(" Cotton Processing Plant", "").replace(" Technical & Blended Unit", ""),
            "full_name": r.factory_name,
            "planned": int(r.planned or 0),
            "produced": int(r.produced or 0),
            "rejected": int(r.rejected or 0),
        }
        for r in dw.execute(prod_fac_q).all()
    ]

    # 5. Production by Department
    prod_dept_q = (
        select(
            DimDepartment.department_name,
            func.sum(FactProduction.planned_quantity).label("planned"),
            func.sum(FactProduction.produced_quantity).label("produced"),
            func.sum(FactProduction.rejected_quantity).label("rejected"),
        )
        .join(DimDepartment, FactProduction.department_key == DimDepartment.department_key)
        .join(DimProduct, FactProduction.product_key == DimProduct.product_key)
        .join(DimFactory, FactProduction.factory_key == DimFactory.factory_key)
        .where(FactProduction.date_key >= s_key, FactProduction.date_key <= e_key)
        .group_by(DimDepartment.department_name)
        .order_by(desc(func.sum(FactProduction.produced_quantity)))
    )
    if category:
        prod_dept_q = prod_dept_q.where(DimProduct.category == category)
    if factory_id:
        prod_dept_q = prod_dept_q.where(DimFactory.factory_id == factory_id)
    if department_id:
        prod_dept_q = prod_dept_q.where(DimDepartment.department_id == department_id)
    if product_id:
        prod_dept_q = prod_dept_q.where(DimProduct.product_id == product_id)

    production_by_department = [
        {
            "department": r.department_name,
            "planned": int(r.planned or 0),
            "produced": int(r.produced or 0),
            "rejected": int(r.rejected or 0),
            "efficiency": safe_div(r.produced or 0, r.planned or 0, 100.0),
        }
        for r in dw.execute(prod_dept_q).all()
    ]

    # 6. Inventory Distribution (Bar)
    latest_inv_dk = dw.scalar(select(func.max(FactInventory.date_key)).where(FactInventory.date_key <= e_key))
    if not latest_inv_dk:
        latest_inv_dk = dw.scalar(select(func.max(FactInventory.date_key)))
    inv_dist = []
    if latest_inv_dk:
        inv_q = (
            select(
                DimProduct.fabric_type,
                func.sum(FactInventory.available_quantity).label("available"),
                func.sum(FactInventory.reserved_quantity).label("reserved"),
                func.sum(FactInventory.inventory_value).label("value"),
            )
            .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
            .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
            .where(FactInventory.date_key == latest_inv_dk)
            .group_by(DimProduct.fabric_type)
            .order_by(desc(func.sum(FactInventory.inventory_value)))
        )
        if category:
            inv_q = inv_q.where(DimProduct.category == category)
        if factory_id:
            inv_q = inv_q.where(DimFactory.factory_id == factory_id)
        if product_id:
            inv_q = inv_q.where(DimProduct.product_id == product_id)
        inv_dist = [
            {
                "fabric_type": r.fabric_type,
                "available": int(r.available or 0),
                "reserved": int(r.reserved or 0),
                "value": round(float(r.value or 0), 2),
            }
            for r in dw.execute(inv_q).all()
        ]

    # 7. Top-Selling Products (Horizontal Bar)
    top_prod_q = (
        select(
            DimProduct.product_name,
            DimProduct.fabric_type,
            func.sum(FactSales.total_revenue).label("revenue"),
            func.sum(FactSales.quantity_sold).label("units"),
        )
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
        .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .where(FactSales.date_key >= s_key, FactSales.date_key <= e_key)
        .group_by(DimProduct.product_name, DimProduct.fabric_type)
        .order_by(desc(func.sum(FactSales.total_revenue)))
        .limit(8)
    )
    if category:
        top_prod_q = top_prod_q.where(DimProduct.category == category)
    if factory_id:
        top_prod_q = top_prod_q.where(DimFactory.factory_id == factory_id)
    if product_id:
        top_prod_q = top_prod_q.where(DimProduct.product_id == product_id)
    if customer_id:
        top_prod_q = top_prod_q.where(DimCustomer.customer_id == customer_id)
    top_products = [
        {"product": r.product_name, "fabric_type": r.fabric_type, "revenue": round(float(r.revenue or 0), 2), "units": int(r.units or 0)}
        for r in dw.execute(top_prod_q).all()
    ]

    # 8. Monthly Purchasing Trends (Column)
    purch_trend_q = (
        select(
            DimDate.year,
            DimDate.month,
            DimDate.month_name,
            func.sum(FactPurchase.total_purchase_cost).label("expenditure"),
            func.count(func.distinct(FactPurchase.purchase_order_id)).label("orders"),
        )
        .join(DimDate, FactPurchase.date_key == DimDate.date_key)
        .join(DimProduct, FactPurchase.product_key == DimProduct.product_key)
        .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
        .join(DimSupplier, FactPurchase.supplier_key == DimSupplier.supplier_key)
        .where(FactPurchase.date_key >= s_key, FactPurchase.date_key <= e_key)
        .group_by(DimDate.year, DimDate.month, DimDate.month_name)
        .order_by(DimDate.year, DimDate.month)
    )
    if category:
        purch_trend_q = purch_trend_q.where(DimProduct.category == category)
    if factory_id:
        purch_trend_q = purch_trend_q.where(DimFactory.factory_id == factory_id)
    if product_id:
        purch_trend_q = purch_trend_q.where(DimProduct.product_id == product_id)
    if supplier_id:
        purch_trend_q = purch_trend_q.where(DimSupplier.supplier_id == supplier_id)
    purchasing_trend = [
        {"period": f"{r.month_name[:3]} {r.year}", "expenditure": round(float(r.expenditure or 0), 2), "orders": int(r.orders or 0)}
        for r in dw.execute(purch_trend_q).all()
    ]

    # Top Customers & Purchasing by Supplier
    top_cust_q = (
        select(DimCustomer.customer_name, DimCustomer.region, func.sum(FactSales.total_revenue).label("revenue"))
        .join(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .join(DimFactory, FactSales.factory_key == DimFactory.factory_key)
        .where(FactSales.date_key >= s_key, FactSales.date_key <= e_key)
        .group_by(DimCustomer.customer_name, DimCustomer.region)
        .order_by(desc(func.sum(FactSales.total_revenue)))
        .limit(8)
    )
    if category:
        top_cust_q = top_cust_q.where(DimProduct.category == category)
    if factory_id:
        top_cust_q = top_cust_q.where(DimFactory.factory_id == factory_id)
    top_customers = [{"customer": r.customer_name, "region": r.region, "revenue": round(float(r.revenue or 0), 2)} for r in dw.execute(top_cust_q).all()]

    purch_supp_q = (
        select(DimSupplier.supplier_name, func.sum(FactPurchase.total_purchase_cost).label("expenditure"), func.sum(FactPurchase.purchased_quantity).label("quantity"))
        .join(DimSupplier, FactPurchase.supplier_key == DimSupplier.supplier_key)
        .join(DimProduct, FactPurchase.product_key == DimProduct.product_key)
        .join(DimFactory, FactPurchase.factory_key == DimFactory.factory_key)
        .where(FactPurchase.date_key >= s_key, FactPurchase.date_key <= e_key)
        .group_by(DimSupplier.supplier_name)
        .order_by(desc(func.sum(FactPurchase.total_purchase_cost)))
        .limit(8)
    )
    if factory_id:
        purch_supp_q = purch_supp_q.where(DimFactory.factory_id == factory_id)
    purchasing_by_supplier = [{"supplier": r.supplier_name, "expenditure": round(float(r.expenditure or 0), 2), "quantity": int(r.quantity or 0)} for r in dw.execute(purch_supp_q).all()]

    return {
        "production_trend": efficiency_trend,
        "revenue_trend": revenue_trend,
        "sales_by_category": sales_by_category,
        "inventory_distribution": inv_dist,
        "production_by_factory": production_by_factory,
        "profit_trend": profit_trend,
        "top_products": top_products,
        "purchasing_trend": purchasing_trend,
        "production_by_department": production_by_department,
        "top_customers": top_customers,
        "purchasing_by_supplier": purchasing_by_supplier,
        "efficiency_trend": efficiency_trend,
    }
