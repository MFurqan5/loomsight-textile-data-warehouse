from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import DwBase


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ============================================================================
# DIMENSION TABLES (STAR SCHEMA)
# ============================================================================


class DimDate(DwBase):
    __tablename__ = "dim_date"

    date_key: Mapped[int] = mapped_column(Integer, primary_key=True)  # YYYYMMDD
    full_date: Mapped[date] = mapped_column(Date, nullable=False, unique=True)
    day: Mapped[int] = mapped_column(Integer, nullable=False)
    month: Mapped[int] = mapped_column(Integer, nullable=False)
    month_name: Mapped[str] = mapped_column(String(20), nullable=False)
    quarter: Mapped[int] = mapped_column(Integer, nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    weekday: Mapped[str] = mapped_column(String(20), nullable=False)


class DimProduct(DwBase):
    """SCD Type 2 Dimension for Textile Products."""

    __tablename__ = "dim_product"
    __table_args__ = (Index("idx_dim_product_id_curr", "product_id", "is_current"),)

    product_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(Integer, nullable=False)
    sku: Mapped[str] = mapped_column(String(48), nullable=False)
    product_name: Mapped[str] = mapped_column(String(160), nullable=False)
    fabric_type: Mapped[str] = mapped_column(String(64), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    item_class: Mapped[str] = mapped_column(String(32), nullable=False, default="Finished Goods")
    color: Mapped[str] = mapped_column(String(48), nullable=False)
    gsm: Mapped[int] = mapped_column(Integer, nullable=False)
    composition: Mapped[str] = mapped_column(String(120), nullable=False)
    reorder_level: Mapped[int] = mapped_column(Integer, nullable=False, default=250)
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    valid_to: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")


class DimCustomer(DwBase):
    __tablename__ = "dim_customer"

    customer_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    customer_type: Mapped[str] = mapped_column(String(48), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    region: Mapped[str] = mapped_column(String(80), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")


class DimSupplier(DwBase):
    """SCD Type 2 Dimension for Textile Suppliers."""

    __tablename__ = "dim_supplier"
    __table_args__ = (Index("idx_dim_supplier_id_curr", "supplier_id", "is_current"),)

    supplier_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    supplier_id: Mapped[int] = mapped_column(Integer, nullable=False)
    supplier_name: Mapped[str] = mapped_column(String(150), nullable=False)
    supplier_type: Mapped[str] = mapped_column(String(64), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    region: Mapped[str] = mapped_column(String(80), nullable=False)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    rating: Mapped[Decimal] = mapped_column(Numeric(3, 2), nullable=False, default=Decimal("4.20"))
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    valid_to: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")


class DimDepartment(DwBase):
    __tablename__ = "dim_department"

    department_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    department_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    department_name: Mapped[str] = mapped_column(String(100), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")


class DimFactory(DwBase):
    __tablename__ = "dim_factory"

    factory_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    factory_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    factory_name: Mapped[str] = mapped_column(String(120), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")


# ============================================================================
# FACT TABLES
# ============================================================================


class FactSales(DwBase):
    """Grain: One row per sales order line item (transaction-level)."""

    __tablename__ = "fact_sales"
    __table_args__ = (
        Index("idx_fact_sales_date", "date_key"),
        Index("idx_fact_sales_prod", "product_key"),
        Index("idx_fact_sales_cust", "customer_key"),
    )

    sales_fact_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_item_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    date_key: Mapped[int] = mapped_column(ForeignKey("dim_date.date_key"), nullable=False)
    product_key: Mapped[int] = mapped_column(ForeignKey("dim_product.product_key"), nullable=False)
    customer_key: Mapped[int] = mapped_column(ForeignKey("dim_customer.customer_key"), nullable=False)
    factory_key: Mapped[int] = mapped_column(ForeignKey("dim_factory.factory_key"), nullable=False)
    order_id: Mapped[int] = mapped_column(Integer, nullable=False)
    order_number: Mapped[str] = mapped_column(String(40), nullable=False)
    quantity_sold: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_revenue: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    total_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    profit: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class FactProduction(DwBase):
    """Grain: One row per production shift/run record."""

    __tablename__ = "fact_production"
    __table_args__ = (
        Index("idx_fact_prod_date", "date_key"),
        Index("idx_fact_prod_dept", "department_key"),
    )

    production_fact_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_record_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    date_key: Mapped[int] = mapped_column(ForeignKey("dim_date.date_key"), nullable=False)
    product_key: Mapped[int] = mapped_column(ForeignKey("dim_product.product_key"), nullable=False)
    department_key: Mapped[int] = mapped_column(ForeignKey("dim_department.department_key"), nullable=False)
    factory_key: Mapped[int] = mapped_column(ForeignKey("dim_factory.factory_key"), nullable=False)
    production_order_id: Mapped[int] = mapped_column(Integer, nullable=False)
    planned_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    produced_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    rejected_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    defect_type: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    production_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class FactInventory(DwBase):
    """Grain: One row per product per factory per snapshot date (periodic snapshot)."""

    __tablename__ = "fact_inventory"
    __table_args__ = (Index("idx_fact_inv_date", "date_key"),)

    inventory_fact_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_inventory_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    date_key: Mapped[int] = mapped_column(ForeignKey("dim_date.date_key"), nullable=False)
    product_key: Mapped[int] = mapped_column(ForeignKey("dim_product.product_key"), nullable=False)
    factory_key: Mapped[int] = mapped_column(ForeignKey("dim_factory.factory_key"), nullable=False)
    available_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    reserved_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    inventory_value: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class FactPurchase(DwBase):
    """Grain: One row per purchase order line item (transaction-level)."""

    __tablename__ = "fact_purchase"
    __table_args__ = (
        Index("idx_fact_purch_date", "date_key"),
        Index("idx_fact_purch_supp", "supplier_key"),
    )

    purchase_fact_key: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_item_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    date_key: Mapped[int] = mapped_column(ForeignKey("dim_date.date_key"), nullable=False)
    product_key: Mapped[int] = mapped_column(ForeignKey("dim_product.product_key"), nullable=False)
    supplier_key: Mapped[int] = mapped_column(ForeignKey("dim_supplier.supplier_key"), nullable=False)
    factory_key: Mapped[int] = mapped_column(ForeignKey("dim_factory.factory_key"), nullable=False)
    purchase_order_id: Mapped[int] = mapped_column(Integer, nullable=False)
    po_number: Mapped[str] = mapped_column(String(40), nullable=False)
    po_status: Mapped[str] = mapped_column(String(32), nullable=False, default="Received")
    raw_material_type: Mapped[str] = mapped_column(String(80), nullable=False)
    purchased_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_purchase_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="DEMO_EXTENSION")
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


# ============================================================================
# ETL MONITORING & EXTERNAL BENCHMARK TABLES
# ============================================================================


class EtlRun(DwBase):
    __tablename__ = "etl_runs"

    run_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    mode: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    current_stage: Mapped[str] = mapped_column(String(32), nullable=False, default="INIT")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_seconds: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 3), nullable=True)
    records_extracted: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    records_transformed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    records_loaded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    records_rejected: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class EtlErrorLog(DwBase):
    __tablename__ = "etl_error_logs"

    error_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("etl_runs.run_id", ondelete="CASCADE"), nullable=False)
    stage: Mapped[str] = mapped_column(String(32), nullable=False)
    source_table: Mapped[str] = mapped_column(String(64), nullable=False)
    source_record_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    error_reason: Mapped[str] = mapped_column(Text, nullable=False)
    raw_payload: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ExternalTradeBenchmark(DwBase):
    """Real-world UN Comtrade textile & apparel trade statistics (HS 52, 61, 62)."""

    __tablename__ = "external_trade_benchmarks"

    trade_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    period_year: Mapped[int] = mapped_column(Integer, nullable=False)
    reporter_name: Mapped[str] = mapped_column(String(80), nullable=False)
    partner_name: Mapped[str] = mapped_column(String(80), nullable=False)
    flow_type: Mapped[str] = mapped_column(String(24), nullable=False)
    hs_code: Mapped[str] = mapped_column(String(16), nullable=False)
    commodity_desc: Mapped[str] = mapped_column(String(160), nullable=False)
    trade_value_usd: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    net_weight_kg: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    data_source: Mapped[str] = mapped_column(String(64), nullable=False, default="UN_COMTRADE_PUBLIC")
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
