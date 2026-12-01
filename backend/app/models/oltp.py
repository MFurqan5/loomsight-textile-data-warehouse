from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import OltpBase


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Department(OltpBase):
    __tablename__ = "departments"

    department_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    department_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    department_name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Factory(OltpBase):
    __tablename__ = "factories"
    __table_args__ = (CheckConstraint("capacity_units_day > 0", name="chk_factory_capacity"),)

    factory_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    factory_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    factory_name: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    region: Mapped[str] = mapped_column(String(80), nullable=False)
    capacity_units_day: Mapped[int] = mapped_column(Integer, nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Product(OltpBase):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("gsm > 0 AND gsm <= 2000", name="chk_product_gsm"),
        CheckConstraint("unit_cost >= 0", name="chk_product_unit_cost"),
        CheckConstraint("selling_price >= 0", name="chk_product_selling_price"),
        CheckConstraint("reorder_level >= 0", name="chk_product_reorder"),
        CheckConstraint("item_class IN ('Finished Goods', 'Raw Material')", name="chk_product_class"),
    )

    product_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(String(48), nullable=False, unique=True)
    product_name: Mapped[str] = mapped_column(String(160), nullable=False)
    fabric_type: Mapped[str] = mapped_column(String(64), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    item_class: Mapped[str] = mapped_column(String(32), nullable=False, default="Finished Goods")
    color: Mapped[str] = mapped_column(String(48), nullable=False)
    gsm: Mapped[int] = mapped_column(Integer, nullable=False)
    composition: Mapped[str] = mapped_column(String(120), nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    selling_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reorder_level: Mapped[int] = mapped_column(Integer, nullable=False, default=250)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Customer(OltpBase):
    __tablename__ = "customers"
    __table_args__ = (
        CheckConstraint(
            "customer_type IN ('Export Buyer', 'Wholesale', 'Retail Chain', 'Apparel Brand')",
            name="chk_customer_type",
        ),
    )

    customer_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    customer_type: Mapped[str] = mapped_column(String(48), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, unique=True)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    region: Mapped[str] = mapped_column(String(80), nullable=False)
    country: Mapped[str] = mapped_column(String(80), nullable=False, default="Pakistan")
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Supplier(OltpBase):
    __tablename__ = "suppliers"
    __table_args__ = (
        CheckConstraint("lead_time_days >= 0", name="chk_supplier_lead_time"),
        CheckConstraint("rating >= 0 AND rating <= 5", name="chk_supplier_rating"),
    )

    supplier_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    supplier_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    supplier_name: Mapped[str] = mapped_column(String(150), nullable=False)
    supplier_type: Mapped[str] = mapped_column(String(64), nullable=False)
    raw_material_type: Mapped[str] = mapped_column(String(80), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    region: Mapped[str] = mapped_column(String(80), nullable=False)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    rating: Mapped[Decimal] = mapped_column(Numeric(3, 2), nullable=False, default=Decimal("4.20"))
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Employee(OltpBase):
    __tablename__ = "employees"

    employee_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    employee_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(80), nullable=False)
    department_id: Mapped[int] = mapped_column(ForeignKey("departments.department_id"), nullable=False)
    factory_id: Mapped[int] = mapped_column(ForeignKey("factories.factory_id"), nullable=False)
    hire_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ProductionOrder(OltpBase):
    __tablename__ = "production_orders"
    __table_args__ = (
        CheckConstraint("planned_quantity > 0", name="chk_po_planned_qty"),
        CheckConstraint("status IN ('Planned', 'In Progress', 'Completed', 'Cancelled')", name="chk_prod_order_status"),
        Index("idx_prod_orders_date", "order_date"),
    )

    production_order_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_number: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.product_id"), nullable=False)
    department_id: Mapped[int] = mapped_column(ForeignKey("departments.department_id"), nullable=False)
    factory_id: Mapped[int] = mapped_column(ForeignKey("factories.factory_id"), nullable=False)
    planned_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    order_date: Mapped[date] = mapped_column(Date, nullable=False)
    target_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Completed")
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    records: Mapped[list["ProductionRecord"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class ProductionRecord(OltpBase):
    __tablename__ = "production_records"
    __table_args__ = (
        CheckConstraint("produced_quantity >= 0", name="chk_pr_produced_qty"),
        CheckConstraint("rejected_quantity >= 0", name="chk_pr_rejected_qty"),
        CheckConstraint("rejected_quantity <= produced_quantity", name="chk_pr_rej_lte_prod"),
        CheckConstraint("production_cost >= 0", name="chk_pr_cost"),
        Index("idx_prod_records_date", "record_date"),
    )

    production_record_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    production_order_id: Mapped[int] = mapped_column(ForeignKey("production_orders.production_order_id"), nullable=False)
    employee_id: Mapped[Optional[int]] = mapped_column(ForeignKey("employees.employee_id"), nullable=True)
    record_date: Mapped[date] = mapped_column(Date, nullable=False)
    produced_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    rejected_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    defect_type: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    production_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    shift: Mapped[str] = mapped_column(String(24), nullable=False, default="Day")
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    order: Mapped[ProductionOrder] = relationship(back_populates="records")


class SalesOrder(OltpBase):
    __tablename__ = "sales_orders"
    __table_args__ = (
        CheckConstraint("status IN ('Pending', 'Processing', 'Shipped', 'Fulfilled', 'Cancelled')", name="chk_sales_status"),
        Index("idx_sales_orders_date", "order_date"),
    )

    sales_order_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_number: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.customer_id"), nullable=False)
    factory_id: Mapped[int] = mapped_column(ForeignKey("factories.factory_id"), nullable=False)
    order_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Fulfilled")
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    items: Mapped[list["SalesOrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class SalesOrderItem(OltpBase):
    __tablename__ = "sales_order_items"
    __table_args__ = (
        CheckConstraint("quantity_sold > 0", name="chk_soi_qty"),
        CheckConstraint("unit_price >= 0", name="chk_soi_price"),
        CheckConstraint("unit_cost >= 0", name="chk_soi_cost"),
        Index("idx_sales_items_product", "product_id"),
    )

    sales_item_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sales_order_id: Mapped[int] = mapped_column(ForeignKey("sales_orders.sales_order_id"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.product_id"), nullable=False)
    quantity_sold: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    order: Mapped[SalesOrder] = relationship(back_populates="items")


class Inventory(OltpBase):
    __tablename__ = "inventory"
    __table_args__ = (
        UniqueConstraint("product_id", "factory_id", "snapshot_date", name="uq_inventory_prod_fact_date"),
        CheckConstraint("available_quantity >= 0", name="chk_inv_avail"),
        CheckConstraint("reserved_quantity >= 0", name="chk_inv_res"),
        CheckConstraint("reorder_level >= 0", name="chk_inv_reorder"),
        Index("idx_inventory_snapshot", "snapshot_date"),
    )

    inventory_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.product_id"), nullable=False)
    factory_id: Mapped[int] = mapped_column(ForeignKey("factories.factory_id"), nullable=False)
    snapshot_date: Mapped[date] = mapped_column(Date, nullable=False)
    available_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    reserved_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reorder_level: Mapped[int] = mapped_column(Integer, nullable=False, default=250)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class InventoryMovement(OltpBase):
    __tablename__ = "inventory_movements"
    __table_args__ = (
        CheckConstraint("quantity <> 0", name="chk_inv_mov_qty"),
        CheckConstraint(
            "movement_type IN ('INBOUND_PURCHASE', 'PRODUCTION_OUTPUT', 'SALES_DISPATCH', 'RESERVATION', 'ADJUSTMENT')",
            name="chk_inv_mov_type",
        ),
        Index("idx_inv_movements_date", "movement_date"),
    )

    movement_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.product_id"), nullable=False)
    factory_id: Mapped[int] = mapped_column(ForeignKey("factories.factory_id"), nullable=False)
    movement_date: Mapped[date] = mapped_column(Date, nullable=False)
    movement_type: Mapped[str] = mapped_column(String(32), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    reference_code: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class PurchaseOrder(OltpBase):
    __tablename__ = "purchase_orders"
    __table_args__ = (
        CheckConstraint("status IN ('Draft', 'Ordered', 'In Transit', 'Received', 'Cancelled')", name="chk_po_status"),
        CheckConstraint("shipping_cost >= 0", name="chk_po_shipping"),
        Index("idx_po_date", "order_date"),
    )

    purchase_order_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    po_number: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.supplier_id"), nullable=False)
    factory_id: Mapped[int] = mapped_column(ForeignKey("factories.factory_id"), nullable=False)
    order_date: Mapped[date] = mapped_column(Date, nullable=False)
    expected_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Received")
    shipping_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    items: Mapped[list["PurchaseOrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class PurchaseOrderItem(OltpBase):
    __tablename__ = "purchase_order_items"
    __table_args__ = (
        CheckConstraint("purchased_quantity > 0", name="chk_poi_qty"),
        CheckConstraint("unit_cost >= 0", name="chk_poi_cost"),
        Index("idx_po_items_product", "product_id"),
    )

    purchase_item_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    purchase_order_id: Mapped[int] = mapped_column(ForeignKey("purchase_orders.purchase_order_id"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.product_id"), nullable=False)
    raw_material_type: Mapped[str] = mapped_column(String(80), nullable=False)
    purchased_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    order: Mapped[PurchaseOrder] = relationship(back_populates="items")
