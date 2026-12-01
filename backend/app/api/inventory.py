from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_dw_db, get_oltp_db
from app.models.oltp import Factory, InventoryMovement, Product
from app.models.warehouse import DimDate, DimFactory, DimProduct, FactInventory

router = APIRouter(prefix="/inventory", tags=["Inventory Analytics"])


@router.get("/analytics")
def get_inventory_analytics(
    factory_id: Optional[int] = Query(None),
    fabric_type: Optional[str] = Query(None),
    item_class: Optional[str] = Query(None),
    dw: Session = Depends(get_dw_db),
    oltp: Session = Depends(get_oltp_db),
):
    latest_dk = dw.scalar(select(func.max(FactInventory.date_key)))
    if not latest_dk:
        return {"kpis": {}, "by_fabric": [], "by_class": [], "by_factory": [], "low_stock_items": []}

    def _apply(q):
        q = q.where(FactInventory.date_key == latest_dk)
        if factory_id:
            q = q.where(DimFactory.factory_id == factory_id)
        if fabric_type:
            q = q.where(DimProduct.fabric_type == fabric_type)
        if item_class:
            q = q.where(DimProduct.item_class == item_class)
        return q

    avail, reserved, total_val, total_skus = dw.execute(
        _apply(
            select(
                func.coalesce(func.sum(FactInventory.available_quantity), 0),
                func.coalesce(func.sum(FactInventory.reserved_quantity), 0),
                func.coalesce(func.sum(FactInventory.inventory_value), 0),
                func.count(FactInventory.inventory_fact_key),
            )
            .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
            .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
        )
    ).one()

    low_stock_rows = dw.execute(
        _apply(
            select(
                DimProduct.sku,
                DimProduct.product_name,
                DimProduct.fabric_type,
                DimProduct.item_class,
                DimProduct.reorder_level,
                DimFactory.factory_name,
                FactInventory.available_quantity,
                FactInventory.reserved_quantity,
                FactInventory.inventory_value,
            )
            .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
            .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
            .where(FactInventory.available_quantity <= DimProduct.reorder_level)
            .order_by(FactInventory.available_quantity)
        )
    ).all()

    by_fabric = [
        {
            "fabric_type": r.fabric_type,
            "available": int(r.avail),
            "reserved": int(r.res),
            "total_stock": int(r.avail) + int(r.res),
            "value": round(float(r.val), 2),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimProduct.fabric_type,
                    func.sum(FactInventory.available_quantity).label("avail"),
                    func.sum(FactInventory.reserved_quantity).label("res"),
                    func.sum(FactInventory.inventory_value).label("val"),
                )
                .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
                .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
                .group_by(DimProduct.fabric_type)
                .order_by(desc(func.sum(FactInventory.inventory_value)))
            )
        ).all()
    ]

    by_class = [
        {
            "item_class": r.item_class,
            "available": int(r.avail),
            "reserved": int(r.res),
            "value": round(float(r.val), 2),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimProduct.item_class,
                    func.sum(FactInventory.available_quantity).label("avail"),
                    func.sum(FactInventory.reserved_quantity).label("res"),
                    func.sum(FactInventory.inventory_value).label("val"),
                )
                .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
                .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
                .group_by(DimProduct.item_class)
            )
        ).all()
    ]

    by_factory = [
        {
            "factory": r.factory_name,
            "available": int(r.avail),
            "reserved": int(r.res),
            "value": round(float(r.val), 2),
        }
        for r in dw.execute(
            _apply(
                select(
                    DimFactory.factory_name,
                    func.sum(FactInventory.available_quantity).label("avail"),
                    func.sum(FactInventory.reserved_quantity).label("res"),
                    func.sum(FactInventory.inventory_value).label("val"),
                )
                .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
                .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
                .group_by(DimFactory.factory_name)
                .order_by(desc(func.sum(FactInventory.inventory_value)))
            )
        ).all()
    ]

    snap_date = dw.scalar(select(DimDate.full_date).where(DimDate.date_key == latest_dk))

    # Stock-In vs Stock-Out monthly trend from OLTP inventory_movements
    mov_rows = oltp.execute(
        select(InventoryMovement.movement_date, InventoryMovement.quantity)
        .order_by(InventoryMovement.movement_date)
    ).all()
    monthly_mov: dict[str, dict[str, int]] = {}
    for mdate, qty in mov_rows:
        key = mdate.strftime("%b %Y")
        if key not in monthly_mov:
            monthly_mov[key] = {"stock_in": 0, "stock_out": 0}
        if qty > 0:
            monthly_mov[key]["stock_in"] += int(qty)
        else:
            monthly_mov[key]["stock_out"] += abs(int(qty))
    stock_movements_trend = [
        {"period": k, "stock_in": v["stock_in"], "stock_out": v["stock_out"]}
        for k, v in list(monthly_mov.items())[-12:]
    ]

    # Slow-moving inventory (highest on-hand stock with low sales turnover)
    slow_rows = dw.execute(
        _apply(
            select(
                DimProduct.sku,
                DimProduct.product_name,
                DimProduct.fabric_type,
                DimFactory.factory_name,
                FactInventory.available_quantity,
                FactInventory.reserved_quantity,
                FactInventory.inventory_value,
            )
            .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
            .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
            .order_by(desc(FactInventory.available_quantity))
            .limit(8)
        )
    ).all()
    slow_moving = [
        {
            "sku": r.sku,
            "product": r.product_name,
            "fabric_type": r.fabric_type,
            "factory": r.factory_name,
            "available": r.available_quantity,
            "reserved": r.reserved_quantity,
            "value": float(r.inventory_value),
        }
        for r in slow_rows
    ]

    return {
        "snapshot_date": snap_date.isoformat() if snap_date else None,
        "kpis": {
            "total_inventory_value": round(float(total_val), 2),
            "available_stock": int(avail),
            "reserved_stock": int(reserved),
            "total_stock": int(avail) + int(reserved),
            "low_stock_count": len(low_stock_rows),
            "tracked_stock_lines": int(total_skus),
        },
        "by_fabric": by_fabric,
        "by_class": by_class,
        "by_factory": by_factory,
        "stock_movements_trend": stock_movements_trend,
        "slow_moving_items": slow_moving,
        "low_stock_items": [
            {
                "sku": r.sku,
                "product": r.product_name,
                "fabric_type": r.fabric_type,
                "item_class": r.item_class,
                "factory": r.factory_name,
                "available": r.available_quantity,
                "reserved": r.reserved_quantity,
                "reorder_level": r.reorder_level,
                "value": float(r.inventory_value),
            }
            for r in low_stock_rows
        ],
    }


@router.get("/records")
def get_inventory_records(
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    search: Optional[str] = Query(None),
    low_stock_only: bool = Query(False),
    dw: Session = Depends(get_dw_db),
):
    latest_dk = dw.scalar(select(func.max(FactInventory.date_key)))
    if not latest_dk:
        return {"total": 0, "page": page, "page_size": page_size, "items": []}

    base = (
        select(
            FactInventory.inventory_fact_key,
            DimProduct.sku,
            DimProduct.product_name,
            DimProduct.fabric_type,
            DimProduct.item_class,
            DimProduct.reorder_level,
            DimFactory.factory_name,
            FactInventory.available_quantity,
            FactInventory.reserved_quantity,
            FactInventory.inventory_value,
        )
        .join(DimProduct, FactInventory.product_key == DimProduct.product_key)
        .join(DimFactory, FactInventory.factory_key == DimFactory.factory_key)
        .where(FactInventory.date_key == latest_dk)
    )
    if low_stock_only:
        base = base.where(FactInventory.available_quantity <= DimProduct.reorder_level)
    if search:
        like = f"%{search}%"
        base = base.where(
            or_(
                DimProduct.sku.ilike(like),
                DimProduct.product_name.ilike(like),
                DimProduct.fabric_type.ilike(like),
                DimFactory.factory_name.ilike(like),
            )
        )

    total = dw.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = dw.execute(
        base.order_by(FactInventory.available_quantity).offset((page - 1) * page_size).limit(page_size)
    ).all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.inventory_fact_key,
                "sku": r.sku,
                "product": r.product_name,
                "fabric_type": r.fabric_type,
                "item_class": r.item_class,
                "factory": r.factory_name,
                "available": r.available_quantity,
                "reserved": r.reserved_quantity,
                "total_stock": r.available_quantity + r.reserved_quantity,
                "reorder_level": r.reorder_level,
                "status": "Low Stock" if r.available_quantity <= r.reorder_level else "Healthy",
                "value": float(r.inventory_value),
            }
            for r in rows
        ],
    }


@router.get("/movements")
def get_inventory_movements(
    limit: int = Query(20, ge=1, le=100),
    oltp: Session = Depends(get_oltp_db),
):
    rows = oltp.execute(
        select(
            InventoryMovement.movement_id,
            InventoryMovement.movement_date,
            InventoryMovement.movement_type,
            InventoryMovement.quantity,
            InventoryMovement.reference_code,
            Product.product_name,
            Factory.factory_name,
        )
        .join(Product, InventoryMovement.product_id == Product.product_id)
        .join(Factory, InventoryMovement.factory_id == Factory.factory_id)
        .order_by(desc(InventoryMovement.movement_date), desc(InventoryMovement.movement_id))
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": r.movement_id,
                "date": r.movement_date.isoformat(),
                "type": r.movement_type,
                "quantity": r.quantity,
                "reference": r.reference_code,
                "product": r.product_name,
                "factory": r.factory_name,
            }
            for r in rows
        ]
    }
