"""
LoomSight Full Operational Data Management (CRUD + CSV/Excel Import & Export).
All mutations persist directly into the PostgreSQL OLTP database (loomsight_oltp).
"""

from __future__ import annotations

import csv
import io
from datetime import date, timedelta
from decimal import Decimal
from typing import Any, Optional

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_oltp_db
from app.etl.csv_importer import import_csv_dataset
from app.etl.pipeline import run_etl_pipeline
from app.models.oltp import (
    Customer,
    Department,
    Factory,
    Inventory,
    Product,
    ProductionOrder,
    ProductionRecord,
    PurchaseOrder,
    PurchaseOrderItem,
    SalesOrder,
    SalesOrderItem,
    Supplier,
)

router = APIRouter(prefix="/manage", tags=["Data Management (CRUD)"])


# ============================================================================
# PYDANTIC SCHEMAS
# ============================================================================

class ProductIn(BaseModel):
    sku: str = Field(..., min_length=2, max_length=48)
    product_name: str = Field(..., min_length=2, max_length=160)
    fabric_type: str = Field(..., min_length=2, max_length=64)
    category: str = Field(..., min_length=2, max_length=64)
    item_class: str = "Finished Goods"
    color: str = "Natural"
    gsm: int = Field(..., ge=1, le=2000)
    composition: str = "100% Cotton"
    unit_cost: float = Field(..., ge=0)
    selling_price: float = Field(..., ge=0)
    reorder_level: int = Field(250, ge=0)


class CustomerIn(BaseModel):
    customer_code: str = Field(..., min_length=2, max_length=32)
    customer_name: str = Field(..., min_length=2, max_length=150)
    customer_type: str = "Wholesale"
    email: Optional[str] = None
    city: str = Field(..., min_length=1, max_length=80)
    region: str = Field(..., min_length=1, max_length=80)
    country: str = "Pakistan"


class SupplierIn(BaseModel):
    supplier_code: str = Field(..., min_length=2, max_length=32)
    supplier_name: str = Field(..., min_length=2, max_length=150)
    supplier_type: str = "Yarn Mill"
    raw_material_type: str = "Cotton Yarn"
    city: str = Field(..., min_length=1, max_length=80)
    region: str = Field(..., min_length=1, max_length=80)
    lead_time_days: int = Field(10, ge=0)
    rating: float = Field(4.5, ge=0, le=5)


class FactoryIn(BaseModel):
    factory_code: str = Field(..., min_length=2, max_length=32)
    factory_name: str = Field(..., min_length=2, max_length=120)
    location: str = Field(..., min_length=2, max_length=120)
    city: str = Field(..., min_length=1, max_length=80)
    region: str = Field(..., min_length=1, max_length=80)
    capacity_units_day: int = Field(..., ge=1)


class DepartmentIn(BaseModel):
    department_code: str = Field(..., min_length=2, max_length=32)
    department_name: str = Field(..., min_length=2, max_length=100)
    description: Optional[str] = None


class SalesRecordIn(BaseModel):
    order_number: str = Field(..., min_length=2, max_length=40)
    customer_id: int
    factory_id: int
    product_id: int
    order_date: date
    status: str = "Fulfilled"
    quantity_sold: int = Field(..., ge=1)
    unit_price: float = Field(..., ge=0)
    unit_cost: Optional[float] = None


class ProductionRecordIn(BaseModel):
    order_number: str = Field(..., min_length=2, max_length=40)
    product_id: int
    department_id: int
    factory_id: int
    record_date: date
    planned_quantity: int = Field(..., ge=1)
    produced_quantity: int = Field(..., ge=0)
    rejected_quantity: int = Field(0, ge=0)
    defect_type: Optional[str] = None
    production_cost: float = Field(..., ge=0)
    shift: str = "Morning"


class PurchaseRecordIn(BaseModel):
    po_number: str = Field(..., min_length=2, max_length=40)
    supplier_id: int
    factory_id: int
    product_id: int
    order_date: date
    expected_date: Optional[date] = None
    status: str = "Received"
    raw_material_type: str = "Raw Cotton"
    purchased_quantity: int = Field(..., ge=1)
    unit_cost: float = Field(..., ge=0)
    shipping_cost: float = Field(0, ge=0)


class InventoryRecordIn(BaseModel):
    product_id: int
    factory_id: int
    snapshot_date: date
    available_quantity: int = Field(..., ge=0)
    reserved_quantity: int = Field(0, ge=0)
    reorder_level: int = Field(250, ge=0)


def _handle_integrity(db: Session, exc: IntegrityError):
    db.rollback()
    raise HTTPException(status_code=400, detail=f"Database constraint violation: {str(exc.orig)}")


def _maybe_sync(sync_etl: bool):
    if sync_etl:
        try:
            run_etl_pipeline("INCREMENTAL")
        except Exception:
            pass


# ============================================================================
# LOOKUPS FOR DROPDOWN FORMS
# ============================================================================

@router.get("/lookups")
def get_form_lookups(oltp: Session = Depends(get_oltp_db)):
    return {
        "products": [
            {"id": p.product_id, "label": f"{p.sku} — {p.product_name}", "unit_cost": float(p.unit_cost), "selling_price": float(p.selling_price)}
            for p in oltp.scalars(select(Product).order_by(Product.product_name)).all()
        ],
        "customers": [
            {"id": c.customer_id, "label": f"{c.customer_code} — {c.customer_name}"}
            for c in oltp.scalars(select(Customer).order_by(Customer.customer_name)).all()
        ],
        "suppliers": [
            {"id": s.supplier_id, "label": f"{s.supplier_code} — {s.supplier_name}", "raw_material_type": s.raw_material_type}
            for s in oltp.scalars(select(Supplier).order_by(Supplier.supplier_name)).all()
        ],
        "factories": [
            {"id": f.factory_id, "label": f.factory_name}
            for f in oltp.scalars(select(Factory).order_by(Factory.factory_name)).all()
        ],
        "departments": [
            {"id": d.department_id, "label": d.department_name}
            for d in oltp.scalars(select(Department).order_by(Department.department_name)).all()
        ],
    }


# ============================================================================
# PRODUCTS CRUD
# ============================================================================

@router.get("/products")
def list_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = select(Product)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Product.sku.ilike(like), Product.product_name.ilike(like), Product.fabric_type.ilike(like), Product.category.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "sku": Product.sku,
        "product_name": Product.product_name,
        "fabric_type": Product.fabric_type,
        "category": Product.category,
        "gsm": Product.gsm,
        "unit_cost": Product.unit_cost,
        "selling_price": Product.selling_price,
        "reorder_level": Product.reorder_level,
    }
    col = sort_map.get(sort_by or "", Product.product_id)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.scalars(q.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.product_id,
                "sku": r.sku,
                "product_name": r.product_name,
                "fabric_type": r.fabric_type,
                "category": r.category,
                "item_class": r.item_class,
                "color": r.color,
                "gsm": r.gsm,
                "composition": r.composition,
                "unit_cost": float(r.unit_cost),
                "selling_price": float(r.selling_price),
                "reorder_level": r.reorder_level,
                "data_source": r.data_source,
            }
            for r in rows
        ],
    }


@router.post("/products", status_code=201)
def create_product(payload: ProductIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    try:
        obj = Product(
            sku=payload.sku.strip(),
            product_name=payload.product_name.strip(),
            fabric_type=payload.fabric_type.strip(),
            category=payload.category.strip(),
            item_class=payload.item_class,
            color=payload.color.strip(),
            gsm=payload.gsm,
            composition=payload.composition.strip(),
            unit_cost=Decimal(str(payload.unit_cost)),
            selling_price=Decimal(str(payload.selling_price)),
            reorder_level=payload.reorder_level,
            data_source="USER_ENTRY",
        )
        oltp.add(obj)
        oltp.commit()
        oltp.refresh(obj)
        _maybe_sync(sync_etl)
        return {"id": obj.product_id, "sku": obj.sku, "message": "Product created successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/products/{product_id}")
def update_product(product_id: int, payload: ProductIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Product, product_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Product not found.")
    try:
        for k, v in payload.model_dump().items():
            if k in ("unit_cost", "selling_price"):
                setattr(obj, k, Decimal(str(v)))
            else:
                setattr(obj, k, v.strip() if isinstance(v, str) else v)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": obj.product_id, "message": "Product updated successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/products/{product_id}")
def delete_product(product_id: int, oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Product, product_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Product not found.")
    try:
        oltp.delete(obj)
        oltp.commit()
        return {"id": product_id, "message": "Product deleted."}
    except IntegrityError:
        oltp.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete product referenced by existing orders or inventory records.")


# ============================================================================
# CUSTOMERS CRUD
# ============================================================================

@router.get("/customers")
def list_customers(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = select(Customer)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Customer.customer_code.ilike(like), Customer.customer_name.ilike(like), Customer.city.ilike(like), Customer.region.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "customer_code": Customer.customer_code,
        "customer_name": Customer.customer_name,
        "customer_type": Customer.customer_type,
        "city": Customer.city,
        "region": Customer.region,
        "country": Customer.country,
    }
    col = sort_map.get(sort_by or "", Customer.customer_id)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.scalars(q.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.customer_id,
                "customer_code": r.customer_code,
                "customer_name": r.customer_name,
                "customer_type": r.customer_type,
                "email": r.email or "",
                "city": r.city,
                "region": r.region,
                "country": r.country,
                "data_source": r.data_source,
            }
            for r in rows
        ],
    }


@router.post("/customers", status_code=201)
def create_customer(payload: CustomerIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    try:
        obj = Customer(**payload.model_dump(), data_source="USER_ENTRY")
        if obj.email == "":
            obj.email = None
        oltp.add(obj)
        oltp.commit()
        oltp.refresh(obj)
        _maybe_sync(sync_etl)
        return {"id": obj.customer_id, "message": "Customer created successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/customers/{customer_id}")
def update_customer(customer_id: int, payload: CustomerIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Customer, customer_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Customer not found.")
    try:
        for k, v in payload.model_dump().items():
            if k == "email" and v == "":
                v = None
            setattr(obj, k, v)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": obj.customer_id, "message": "Customer updated successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/customers/{customer_id}")
def delete_customer(customer_id: int, oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Customer, customer_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Customer not found.")
    try:
        oltp.delete(obj)
        oltp.commit()
        return {"id": customer_id, "message": "Customer deleted."}
    except IntegrityError:
        oltp.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete customer with existing sales orders.")


# ============================================================================
# SUPPLIERS CRUD
# ============================================================================

@router.get("/suppliers")
def list_suppliers(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = select(Supplier)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Supplier.supplier_code.ilike(like), Supplier.supplier_name.ilike(like), Supplier.raw_material_type.ilike(like), Supplier.region.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "supplier_code": Supplier.supplier_code,
        "supplier_name": Supplier.supplier_name,
        "raw_material_type": Supplier.raw_material_type,
        "region": Supplier.region,
        "lead_time_days": Supplier.lead_time_days,
        "rating": Supplier.rating,
    }
    col = sort_map.get(sort_by or "", Supplier.supplier_id)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.scalars(q.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.supplier_id,
                "supplier_code": r.supplier_code,
                "supplier_name": r.supplier_name,
                "supplier_type": r.supplier_type,
                "raw_material_type": r.raw_material_type,
                "city": r.city,
                "region": r.region,
                "lead_time_days": r.lead_time_days,
                "rating": float(r.rating),
                "data_source": r.data_source,
            }
            for r in rows
        ],
    }


@router.post("/suppliers", status_code=201)
def create_supplier(payload: SupplierIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    try:
        data = payload.model_dump()
        data["rating"] = Decimal(str(data["rating"]))
        obj = Supplier(**data, data_source="USER_ENTRY")
        oltp.add(obj)
        oltp.commit()
        oltp.refresh(obj)
        _maybe_sync(sync_etl)
        return {"id": obj.supplier_id, "message": "Supplier created successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/suppliers/{supplier_id}")
def update_supplier(supplier_id: int, payload: SupplierIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Supplier, supplier_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    try:
        for k, v in payload.model_dump().items():
            setattr(obj, k, Decimal(str(v)) if k == "rating" else v)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": obj.supplier_id, "message": "Supplier updated successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/suppliers/{supplier_id}")
def delete_supplier(supplier_id: int, oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Supplier, supplier_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    try:
        oltp.delete(obj)
        oltp.commit()
        return {"id": supplier_id, "message": "Supplier deleted."}
    except IntegrityError:
        oltp.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete supplier with existing purchase orders.")


# ============================================================================
# FACTORIES & DEPARTMENTS CRUD
# ============================================================================

@router.get("/factories")
def list_factories(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = select(Factory)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Factory.factory_code.ilike(like), Factory.factory_name.ilike(like), Factory.city.ilike(like), Factory.location.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "factory_code": Factory.factory_code,
        "factory_name": Factory.factory_name,
        "location": Factory.location,
        "city": Factory.city,
        "capacity_units_day": Factory.capacity_units_day,
    }
    col = sort_map.get(sort_by or "", Factory.factory_id)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.scalars(q.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.factory_id,
                "factory_code": r.factory_code,
                "factory_name": r.factory_name,
                "location": r.location,
                "city": r.city,
                "region": r.region,
                "capacity_units_day": r.capacity_units_day,
            }
            for r in rows
        ],
    }


@router.post("/factories", status_code=201)
def create_factory(payload: FactoryIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    try:
        obj = Factory(**payload.model_dump(), data_source="USER_ENTRY")
        oltp.add(obj)
        oltp.commit()
        oltp.refresh(obj)
        _maybe_sync(sync_etl)
        return {"id": obj.factory_id, "message": "Factory created successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/factories/{factory_id}")
def update_factory(factory_id: int, payload: FactoryIn, sync_etl: bool = Query(False), oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Factory, factory_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Factory not found.")
    try:
        for k, v in payload.model_dump().items():
            setattr(obj, k, v)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": obj.factory_id, "message": "Factory updated successfully."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/factories/{factory_id}")
def delete_factory(factory_id: int, oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Factory, factory_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Factory not found.")
    try:
        oltp.delete(obj)
        oltp.commit()
        return {"id": factory_id, "message": "Factory deleted."}
    except IntegrityError:
        oltp.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete factory referenced by operational records.")


# ============================================================================
# TRANSACTIONAL CRUD: SALES, PRODUCTION, PURCHASING, INVENTORY
# ============================================================================

@router.get("/sales")
def list_sales_oltp(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = (
        select(SalesOrderItem, SalesOrder, Customer.customer_name, Product.product_name, Factory.factory_name)
        .join(SalesOrder, SalesOrderItem.sales_order_id == SalesOrder.sales_order_id)
        .join(Customer, SalesOrder.customer_id == Customer.customer_id)
        .join(Product, SalesOrderItem.product_id == Product.product_id)
        .join(Factory, SalesOrder.factory_id == Factory.factory_id)
    )
    if search:
        like = f"%{search}%"
        q = q.where(or_(SalesOrder.order_number.ilike(like), Customer.customer_name.ilike(like), Product.product_name.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "order_date": SalesOrder.order_date,
        "order_number": SalesOrder.order_number,
        "customer_name": Customer.customer_name,
        "product_name": Product.product_name,
        "quantity_sold": SalesOrderItem.quantity_sold,
        "total_revenue": (SalesOrderItem.quantity_sold * SalesOrderItem.unit_price),
        "status": SalesOrder.status,
    }
    col = sort_map.get(sort_by or "", SalesOrder.order_date)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.execute(q.order_by(order_expr, desc(SalesOrderItem.sales_item_id)).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": item.sales_item_id,
                "sales_order_id": order.sales_order_id,
                "order_number": order.order_number,
                "order_date": order.order_date.isoformat(),
                "status": order.status,
                "customer_id": order.customer_id,
                "customer_name": cname,
                "factory_id": order.factory_id,
                "factory_name": fname,
                "product_id": item.product_id,
                "product_name": pname,
                "quantity_sold": item.quantity_sold,
                "unit_price": float(item.unit_price),
                "unit_cost": float(item.unit_cost),
                "total_revenue": round(float(item.unit_price) * item.quantity_sold, 2),
            }
            for item, order, cname, pname, fname in rows
        ],
    }


@router.post("/sales", status_code=201)
def create_sales_record(payload: SalesRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    prod = oltp.get(Product, payload.product_id)
    if not prod:
        raise HTTPException(status_code=400, detail="Selected product does not exist.")
    try:
        so = SalesOrder(
            order_number=payload.order_number.strip(),
            customer_id=payload.customer_id,
            factory_id=payload.factory_id,
            order_date=payload.order_date,
            status=payload.status,
            data_source="USER_ENTRY",
        )
        oltp.add(so)
        oltp.flush()
        uc = Decimal(str(payload.unit_cost)) if payload.unit_cost is not None else prod.unit_cost
        item = SalesOrderItem(
            sales_order_id=so.sales_order_id,
            product_id=payload.product_id,
            quantity_sold=payload.quantity_sold,
            unit_price=Decimal(str(payload.unit_price)),
            unit_cost=uc,
            data_source="USER_ENTRY",
        )
        oltp.add(item)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": item.sales_item_id, "order_number": so.order_number, "message": "Sales order created & synced."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/sales/{sales_item_id}")
def update_sales_record(sales_item_id: int, payload: SalesRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    item = oltp.get(SalesOrderItem, sales_item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Sales record not found.")
    so = oltp.get(SalesOrder, item.sales_order_id)
    try:
        if so:
            so.order_number = payload.order_number.strip()
            so.customer_id = payload.customer_id
            so.factory_id = payload.factory_id
            so.order_date = payload.order_date
            so.status = payload.status
        item.product_id = payload.product_id
        item.quantity_sold = payload.quantity_sold
        item.unit_price = Decimal(str(payload.unit_price))
        if payload.unit_cost is not None:
            item.unit_cost = Decimal(str(payload.unit_cost))
        oltp.commit()
        if sync_etl:
            run_etl_pipeline("FULL")
        return {"id": sales_item_id, "message": "Sales record updated."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/sales/{sales_item_id}")
def delete_sales_record(sales_item_id: int, oltp: Session = Depends(get_oltp_db)):
    item = oltp.get(SalesOrderItem, sales_item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Sales record not found.")
    so_id = item.sales_order_id
    oltp.delete(item)
    oltp.flush()
    remaining = oltp.scalar(select(func.count(SalesOrderItem.sales_item_id)).where(SalesOrderItem.sales_order_id == so_id)) or 0
    if remaining == 0:
        so = oltp.get(SalesOrder, so_id)
        if so:
            oltp.delete(so)
    oltp.commit()
    return {"id": sales_item_id, "message": "Sales record deleted."}


@router.get("/production")
def list_production_oltp(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = (
        select(ProductionRecord, ProductionOrder, Product.product_name, Department.department_name, Factory.factory_name)
        .join(ProductionOrder, ProductionRecord.production_order_id == ProductionOrder.production_order_id)
        .join(Product, ProductionOrder.product_id == Product.product_id)
        .join(Department, ProductionOrder.department_id == Department.department_id)
        .join(Factory, ProductionOrder.factory_id == Factory.factory_id)
    )
    if search:
        like = f"%{search}%"
        q = q.where(or_(ProductionOrder.order_number.ilike(like), Product.product_name.ilike(like), Department.department_name.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "record_date": ProductionRecord.record_date,
        "order_number": ProductionOrder.order_number,
        "product_name": Product.product_name,
        "department_name": Department.department_name,
        "planned_quantity": ProductionOrder.planned_quantity,
        "produced_quantity": ProductionRecord.produced_quantity,
        "rejected_quantity": ProductionRecord.rejected_quantity,
    }
    col = sort_map.get(sort_by or "", ProductionRecord.record_date)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.execute(q.order_by(order_expr, desc(ProductionRecord.production_record_id)).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": rec.production_record_id,
                "order_number": order.order_number,
                "record_date": rec.record_date.isoformat(),
                "product_id": order.product_id,
                "product_name": pname,
                "department_id": order.department_id,
                "department_name": dname,
                "factory_id": order.factory_id,
                "factory_name": fname,
                "planned_quantity": order.planned_quantity,
                "produced_quantity": rec.produced_quantity,
                "rejected_quantity": rec.rejected_quantity,
                "defect_type": rec.defect_type or "",
                "production_cost": float(rec.production_cost),
                "shift": rec.shift,
            }
            for rec, order, pname, dname, fname in rows
        ],
    }


@router.post("/production", status_code=201)
def create_production_record(payload: ProductionRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    if payload.rejected_quantity > payload.produced_quantity:
        raise HTTPException(status_code=400, detail="Rejected quantity cannot exceed produced quantity.")
    try:
        po = ProductionOrder(
            order_number=payload.order_number.strip(),
            product_id=payload.product_id,
            department_id=payload.department_id,
            factory_id=payload.factory_id,
            planned_quantity=payload.planned_quantity,
            order_date=payload.record_date,
            target_date=payload.record_date,
            status="Completed",
            data_source="USER_ENTRY",
        )
        oltp.add(po)
        oltp.flush()
        rec = ProductionRecord(
            production_order_id=po.production_order_id,
            record_date=payload.record_date,
            produced_quantity=payload.produced_quantity,
            rejected_quantity=payload.rejected_quantity,
            defect_type=payload.defect_type or None,
            production_cost=Decimal(str(payload.production_cost)),
            shift=payload.shift,
            data_source="USER_ENTRY",
        )
        oltp.add(rec)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": rec.production_record_id, "message": "Production record created & synced."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/production/{record_id}")
def update_production_record(record_id: int, payload: ProductionRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    if payload.rejected_quantity > payload.produced_quantity:
        raise HTTPException(status_code=400, detail="Rejected quantity cannot exceed produced quantity.")
    rec = oltp.get(ProductionRecord, record_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Production record not found.")
    po = oltp.get(ProductionOrder, rec.production_order_id)
    try:
        if po:
            po.order_number = payload.order_number.strip()
            po.product_id = payload.product_id
            po.department_id = payload.department_id
            po.factory_id = payload.factory_id
            po.planned_quantity = payload.planned_quantity
        rec.record_date = payload.record_date
        rec.produced_quantity = payload.produced_quantity
        rec.rejected_quantity = payload.rejected_quantity
        rec.defect_type = payload.defect_type or None
        rec.production_cost = Decimal(str(payload.production_cost))
        rec.shift = payload.shift
        oltp.commit()
        if sync_etl:
            run_etl_pipeline("FULL")
        return {"id": record_id, "message": "Production record updated."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/production/{record_id}")
def delete_production_record(record_id: int, oltp: Session = Depends(get_oltp_db)):
    rec = oltp.get(ProductionRecord, record_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Production record not found.")
    po_id = rec.production_order_id
    oltp.delete(rec)
    oltp.flush()
    po = oltp.get(ProductionOrder, po_id)
    if po:
        oltp.delete(po)
    oltp.commit()
    return {"id": record_id, "message": "Production record deleted."}


@router.get("/purchasing")
def list_purchasing_oltp(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = (
        select(PurchaseOrderItem, PurchaseOrder, Supplier.supplier_name, Product.product_name, Factory.factory_name)
        .join(PurchaseOrder, PurchaseOrderItem.purchase_order_id == PurchaseOrder.purchase_order_id)
        .join(Supplier, PurchaseOrder.supplier_id == Supplier.supplier_id)
        .join(Product, PurchaseOrderItem.product_id == Product.product_id)
        .join(Factory, PurchaseOrder.factory_id == Factory.factory_id)
    )
    if search:
        like = f"%{search}%"
        q = q.where(or_(PurchaseOrder.po_number.ilike(like), Supplier.supplier_name.ilike(like), Product.product_name.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "order_date": PurchaseOrder.order_date,
        "po_number": PurchaseOrder.po_number,
        "supplier_name": Supplier.supplier_name,
        "raw_material_type": PurchaseOrderItem.raw_material_type,
        "purchased_quantity": PurchaseOrderItem.purchased_quantity,
        "total_cost": (PurchaseOrderItem.purchased_quantity * PurchaseOrderItem.unit_cost),
        "status": PurchaseOrder.status,
    }
    col = sort_map.get(sort_by or "", PurchaseOrder.order_date)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.execute(q.order_by(order_expr, desc(PurchaseOrderItem.purchase_item_id)).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": item.purchase_item_id,
                "po_number": po.po_number,
                "order_date": po.order_date.isoformat(),
                "status": po.status,
                "supplier_id": po.supplier_id,
                "supplier_name": sname,
                "factory_id": po.factory_id,
                "factory_name": fname,
                "product_id": item.product_id,
                "product_name": pname,
                "raw_material_type": item.raw_material_type,
                "purchased_quantity": item.purchased_quantity,
                "unit_cost": float(item.unit_cost),
                "total_cost": round(float(item.unit_cost) * item.purchased_quantity, 2),
            }
            for item, po, sname, pname, fname in rows
        ],
    }


@router.post("/purchasing", status_code=201)
def create_purchase_record(payload: PurchaseRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    try:
        po = PurchaseOrder(
            po_number=payload.po_number.strip(),
            supplier_id=payload.supplier_id,
            factory_id=payload.factory_id,
            order_date=payload.order_date,
            expected_date=payload.expected_date or (payload.order_date + timedelta(days=7)),
            status=payload.status,
            shipping_cost=Decimal(str(payload.shipping_cost)),
            data_source="USER_ENTRY",
        )
        oltp.add(po)
        oltp.flush()
        item = PurchaseOrderItem(
            purchase_order_id=po.purchase_order_id,
            product_id=payload.product_id,
            raw_material_type=payload.raw_material_type.strip(),
            purchased_quantity=payload.purchased_quantity,
            unit_cost=Decimal(str(payload.unit_cost)),
            data_source="USER_ENTRY",
        )
        oltp.add(item)
        oltp.commit()
        _maybe_sync(sync_etl)
        return {"id": item.purchase_item_id, "message": "Purchase order created & synced."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/purchasing/{purchase_item_id}")
def delete_purchase_record(purchase_item_id: int, oltp: Session = Depends(get_oltp_db)):
    item = oltp.get(PurchaseOrderItem, purchase_item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Purchase record not found.")
    po_id = item.purchase_order_id
    oltp.delete(item)
    oltp.flush()
    po = oltp.get(PurchaseOrder, po_id)
    if po:
        oltp.delete(po)
    oltp.commit()
    return {"id": purchase_item_id, "message": "Purchase order deleted."}


@router.get("/inventory")
def list_inventory_oltp(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("desc"),
    oltp: Session = Depends(get_oltp_db),
):
    q = (
        select(Inventory, Product.sku, Product.product_name, Factory.factory_name)
        .join(Product, Inventory.product_id == Product.product_id)
        .join(Factory, Inventory.factory_id == Factory.factory_id)
    )
    if search:
        like = f"%{search}%"
        q = q.where(or_(Product.sku.ilike(like), Product.product_name.ilike(like), Factory.factory_name.ilike(like)))
    total = oltp.scalar(select(func.count()).select_from(q.subquery())) or 0
    sort_map = {
        "snapshot_date": Inventory.snapshot_date,
        "sku": Product.sku,
        "product_name": Product.product_name,
        "factory_name": Factory.factory_name,
        "available_quantity": Inventory.available_quantity,
        "reserved_quantity": Inventory.reserved_quantity,
        "reorder_level": Inventory.reorder_level,
    }
    col = sort_map.get(sort_by or "", Inventory.snapshot_date)
    order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)
    rows = oltp.execute(q.order_by(order_expr, desc(Inventory.inventory_id)).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": inv.inventory_id,
                "snapshot_date": inv.snapshot_date.isoformat(),
                "product_id": inv.product_id,
                "sku": sku,
                "product_name": pname,
                "factory_id": inv.factory_id,
                "factory_name": fname,
                "available_quantity": inv.available_quantity,
                "reserved_quantity": inv.reserved_quantity,
                "reorder_level": inv.reorder_level,
            }
            for inv, sku, pname, fname in rows
        ],
    }


@router.post("/inventory", status_code=201)
def create_inventory_record(payload: InventoryRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    try:
        obj = Inventory(**payload.model_dump(), data_source="USER_ENTRY")
        oltp.add(obj)
        oltp.commit()
        oltp.refresh(obj)
        _maybe_sync(sync_etl)
        return {"id": obj.inventory_id, "message": "Inventory snapshot saved."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.put("/inventory/{inventory_id}")
def update_inventory_record(inventory_id: int, payload: InventoryRecordIn, sync_etl: bool = Query(True), oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Inventory, inventory_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Inventory record not found.")
    try:
        for k, v in payload.model_dump().items():
            setattr(obj, k, v)
        oltp.commit()
        if sync_etl:
            run_etl_pipeline("FULL")
        return {"id": inventory_id, "message": "Inventory snapshot updated."}
    except IntegrityError as exc:
        _handle_integrity(oltp, exc)


@router.delete("/inventory/{inventory_id}")
def delete_inventory_record(inventory_id: int, oltp: Session = Depends(get_oltp_db)):
    obj = oltp.get(Inventory, inventory_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Inventory record not found.")
    oltp.delete(obj)
    oltp.commit()
    return {"id": inventory_id, "message": "Inventory record deleted."}


# ============================================================================
# EXCEL (.xlsx) & CSV IMPORT / EXPORT
# ============================================================================

@router.get("/export/{entity}")
def export_entity(
    entity: str,
    format: str = Query("csv", pattern="^(csv|xlsx)$"),
    oltp: Session = Depends(get_oltp_db),
):
    entity = entity.lower()
    if entity == "products":
        rows = list_products(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    elif entity == "customers":
        rows = list_customers(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    elif entity == "suppliers":
        rows = list_suppliers(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    elif entity == "factories":
        rows = list_factories(oltp=oltp)["items"]
    elif entity == "sales":
        rows = list_sales_oltp(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    elif entity == "production":
        rows = list_production_oltp(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    elif entity == "purchasing":
        rows = list_purchasing_oltp(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    elif entity == "inventory":
        rows = list_inventory_oltp(page=1, page_size=1000, search=None, oltp=oltp)["items"]
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported export entity: {entity}")

    df = pd.DataFrame(rows)
    if format == "xlsx":
        buf = io.BytesIO()
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name=entity[:31])
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="loomsight_{entity}.xlsx"'},
        )

    csv_buf = io.StringIO()
    df.to_csv(csv_buf, index=False)
    csv_buf.seek(0)
    return StreamingResponse(
        iter([csv_buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="loomsight_{entity}.csv"'},
    )


@router.post("/import/{entity}")
async def import_entity_file(
    entity: str,
    file: UploadFile = File(...),
    oltp: Session = Depends(get_oltp_db),
):
    fname = (file.filename or "").lower()
    raw = await file.read()
    try:
        if fname.endswith(".xlsx") or fname.endswith(".xls"):
            df = pd.read_excel(io.BytesIO(raw))
            csv_text = df.to_csv(index=False)
        elif fname.endswith(".csv"):
            csv_text = raw.decode("utf-8-sig")
        else:
            raise HTTPException(status_code=400, detail="Only .csv and .xlsx files are supported.")
        return import_csv_dataset(oltp, dataset_type=entity, csv_content=csv_text, source_tag="FILE_IMPORT")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Import failed: {exc}")
