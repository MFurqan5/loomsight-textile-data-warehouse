"""
LoomSight Production-Grade ETL Pipeline
Operational Database (OLTP) -> Extract -> Transform (Pandas/NumPy Validation) -> Load -> Data Warehouse (Star Schema)

Features:
- Full & Incremental idempotent loading
- Slowly Changing Dimensions (SCD Type 2) for dim_product and dim_supplier
- Surrogate key resolution and referential integrity
- Safe error capture in etl_error_logs (no silent drops)
- Transaction management with rollback on failure
- Real external dataset integration (UN Comtrade textile trade benchmarks)
"""

from __future__ import annotations

import json
import time
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import ROOT_DIR
from app.core.database import DwBase, DwSessionLocal, OltpSessionLocal, dw_engine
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
from app.models.warehouse import (
    DimCustomer,
    DimDate,
    DimDepartment,
    DimFactory,
    DimProduct,
    DimSupplier,
    EtlErrorLog,
    EtlRun,
    ExternalTradeBenchmark,
    FactInventory,
    FactProduction,
    FactPurchase,
    FactSales,
)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def to_date_key(d: date) -> int:
    return d.year * 10000 + d.month * 100 + d.day


def _clean_text(value: Any, default: str = "Unknown") -> str:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return default
    cleaned = " ".join(str(value).strip().split())
    return cleaned if cleaned else default


def _ensure_date_dimension(dw: Session, dates: set[date]) -> dict[date, int]:
    existing_keys = {
        row[0]: row[1]
        for row in dw.execute(select(DimDate.full_date, DimDate.date_key)).all()
    }
    month_names = [
        "", "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]
    weekday_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    for d in sorted(dates):
        if d not in existing_keys:
            dk = to_date_key(d)
            dw.add(
                DimDate(
                    date_key=dk,
                    full_date=d,
                    day=d.day,
                    month=d.month,
                    month_name=month_names[d.month],
                    quarter=(d.month - 1) // 3 + 1,
                    year=d.year,
                    weekday=weekday_names[d.weekday()],
                )
            )
            existing_keys[d] = dk
    dw.flush()
    return existing_keys


def _sync_dim_product_scd2(dw: Session, products: list[Product]) -> dict[int, int]:
    """SCD Type 2 upsert for dim_product. Preserves historical versions when attributes change."""
    now = utcnow()
    current_rows = {
        row.product_id: row
        for row in dw.scalars(select(DimProduct).where(DimProduct.is_current.is_(True))).all()
    }
    key_map: dict[int, int] = {}

    for p in products:
        sku = _clean_text(p.sku)
        name = _clean_text(p.product_name)
        fabric = _clean_text(p.fabric_type)
        cat = _clean_text(p.category)
        item_cls = _clean_text(p.item_class, "Finished Goods")
        color = _clean_text(p.color)
        comp = _clean_text(p.composition)

        existing = current_rows.get(p.product_id)
        if existing is None:
            rec = DimProduct(
                product_id=p.product_id,
                sku=sku,
                product_name=name,
                fabric_type=fabric,
                category=cat,
                item_class=item_cls,
                color=color,
                gsm=int(p.gsm),
                composition=comp,
                reorder_level=int(p.reorder_level),
                valid_from=now,
                valid_to=None,
                is_current=True,
                data_source=p.data_source,
            )
            dw.add(rec)
            dw.flush()
            key_map[p.product_id] = rec.product_key
        else:
            changed = (
                existing.product_name != name
                or existing.fabric_type != fabric
                or existing.category != cat
                or existing.color != color
                or existing.gsm != int(p.gsm)
                or existing.composition != comp
                or existing.reorder_level != int(p.reorder_level)
            )
            if changed:
                existing.valid_to = now
                existing.is_current = False
                new_ver = DimProduct(
                    product_id=p.product_id,
                    sku=sku,
                    product_name=name,
                    fabric_type=fabric,
                    category=cat,
                    item_class=item_cls,
                    color=color,
                    gsm=int(p.gsm),
                    composition=comp,
                    reorder_level=int(p.reorder_level),
                    valid_from=now,
                    valid_to=None,
                    is_current=True,
                    data_source=p.data_source,
                )
                dw.add(new_ver)
                dw.flush()
                key_map[p.product_id] = new_ver.product_key
            else:
                key_map[p.product_id] = existing.product_key
    return key_map


def _sync_dim_supplier_scd2(dw: Session, suppliers: list[Supplier]) -> dict[int, int]:
    """SCD Type 2 upsert for dim_supplier."""
    now = utcnow()
    current_rows = {
        row.supplier_id: row
        for row in dw.scalars(select(DimSupplier).where(DimSupplier.is_current.is_(True))).all()
    }
    key_map: dict[int, int] = {}

    for s in suppliers:
        name = _clean_text(s.supplier_name)
        stype = _clean_text(s.supplier_type)
        city = _clean_text(s.city)
        region = _clean_text(s.region)
        lt = int(s.lead_time_days)
        rating = Decimal(str(s.rating))

        existing = current_rows.get(s.supplier_id)
        if existing is None:
            rec = DimSupplier(
                supplier_id=s.supplier_id,
                supplier_name=name,
                supplier_type=stype,
                city=city,
                region=region,
                lead_time_days=lt,
                rating=rating,
                valid_from=now,
                valid_to=None,
                is_current=True,
                data_source=s.data_source,
            )
            dw.add(rec)
            dw.flush()
            key_map[s.supplier_id] = rec.supplier_key
        else:
            changed = (
                existing.supplier_name != name
                or existing.supplier_type != stype
                or existing.city != city
                or existing.region != region
                or existing.lead_time_days != lt
                or Decimal(str(existing.rating)) != rating
            )
            if changed:
                existing.valid_to = now
                existing.is_current = False
                new_ver = DimSupplier(
                    supplier_id=s.supplier_id,
                    supplier_name=name,
                    supplier_type=stype,
                    city=city,
                    region=region,
                    lead_time_days=lt,
                    rating=rating,
                    valid_from=now,
                    valid_to=None,
                    is_current=True,
                    data_source=s.data_source,
                )
                dw.add(new_ver)
                dw.flush()
                key_map[s.supplier_id] = new_ver.supplier_key
            else:
                key_map[s.supplier_id] = existing.supplier_key
    return key_map


def _sync_simple_dimensions(
    dw: Session,
    customers: list[Customer],
    departments: list[Department],
    factories: list[Factory],
) -> tuple[dict[int, int], dict[int, int], dict[int, int]]:
    # Customers
    existing_cust = {c.customer_id: c for c in dw.scalars(select(DimCustomer)).all()}
    cust_map: dict[int, int] = {}
    for c in customers:
        row = existing_cust.get(c.customer_id)
        if row is None:
            row = DimCustomer(
                customer_id=c.customer_id,
                customer_name=_clean_text(c.customer_name),
                customer_type=_clean_text(c.customer_type),
                city=_clean_text(c.city),
                region=_clean_text(c.region),
                data_source=c.data_source,
            )
            dw.add(row)
            dw.flush()
        else:
            row.customer_name = _clean_text(c.customer_name)
            row.customer_type = _clean_text(c.customer_type)
            row.city = _clean_text(c.city)
            row.region = _clean_text(c.region)
        cust_map[c.customer_id] = row.customer_key

    # Departments
    existing_dept = {d.department_id: d for d in dw.scalars(select(DimDepartment)).all()}
    dept_map: dict[int, int] = {}
    for d in departments:
        row = existing_dept.get(d.department_id)
        if row is None:
            row = DimDepartment(
                department_id=d.department_id,
                department_name=_clean_text(d.department_name),
                data_source=d.data_source,
            )
            dw.add(row)
            dw.flush()
        else:
            row.department_name = _clean_text(d.department_name)
        dept_map[d.department_id] = row.department_key

    # Factories
    existing_fac = {f.factory_id: f for f in dw.scalars(select(DimFactory)).all()}
    fac_map: dict[int, int] = {}
    for f in factories:
        row = existing_fac.get(f.factory_id)
        if row is None:
            row = DimFactory(
                factory_id=f.factory_id,
                factory_name=_clean_text(f.factory_name),
                location=_clean_text(f.location),
                data_source=f.data_source,
            )
            dw.add(row)
            dw.flush()
        else:
            row.factory_name = _clean_text(f.factory_name)
            row.location = _clean_text(f.location)
        fac_map[f.factory_id] = row.factory_key

    return cust_map, dept_map, fac_map


def _load_external_trade_benchmarks(dw: Session) -> int:
    """Load real UN Comtrade textile & apparel trade records from data/raw/un_comtrade_textiles/."""
    raw_file = ROOT_DIR / "data" / "raw" / "un_comtrade_textiles" / "comtrade_textile_trade_2023.json"
    if not raw_file.exists():
        return 0
    existing_count = dw.query(ExternalTradeBenchmark).count()
    if existing_count > 0:
        return 0

    payload = json.loads(raw_file.read_text(encoding="utf-8"))
    rows = payload.get("data", [])
    reporter_names = {842: "United States", 586: "Pakistan", 156: "China", 699: "India", 792: "Turkey"}
    partner_names = {0: "World", 156: "China", 586: "Pakistan", 699: "India", 792: "Turkey", 50: "Bangladesh", 704: "Vietnam", 842: "United States", 826: "United Kingdom", 276: "Germany", 528: "Netherlands"}
    hs_desc = {
        "52": "Cotton, Cotton Yarn & Woven Cotton Fabrics (HS 52)",
        "61": "Knitted or Crocheted Apparel & Clothing (HS 61)",
        "62": "Woven Apparel & Clothing Accessories (HS 62)",
    }

    loaded = 0
    for r in rows:
        val = r.get("primaryValue") or r.get("cifvalue") or r.get("fobvalue")
        if val is None:
            continue
        rep_code = int(r.get("reporterCode") or 0)
        part_code = int(r.get("partnerCode") or 0)
        hs_code = str(r.get("cmdCode") or "")
        flow = "Import" if str(r.get("flowCode") or "").upper() == "M" else "Export"
        dw.add(
            ExternalTradeBenchmark(
                period_year=int(r.get("period") or 2023),
                reporter_name=reporter_names.get(rep_code, f"Country-{rep_code}"),
                partner_name=partner_names.get(part_code, f"Partner-{part_code}"),
                flow_type=flow,
                hs_code=hs_code,
                commodity_desc=hs_desc.get(hs_code, f"Textile Commodity HS {hs_code}"),
                trade_value_usd=Decimal(str(round(float(val), 2))),
                net_weight_kg=Decimal(str(round(float(r.get("netWgt") or 0), 2))) if r.get("netWgt") else None,
                data_source="UN_COMTRADE_PUBLIC",
            )
        )
        loaded += 1
    dw.flush()
    return loaded


def run_etl_pipeline(
    mode: str = "INCREMENTAL",
    oltp_session: Session | None = None,
    dw_session: Session | None = None,
) -> dict[str, Any]:
    """
    Execute the complete Extract -> Transform -> Load pipeline.
    mode: 'FULL' or 'INCREMENTAL'
    """
    mode = mode.upper()
    if mode not in ("FULL", "INCREMENTAL"):
        raise ValueError("ETL mode must be FULL or INCREMENTAL")

    DwBase.metadata.create_all(bind=dw_engine)
    owns_oltp = oltp_session is None
    owns_dw = dw_session is None
    oltp = oltp_session or OltpSessionLocal()
    dw = dw_session or DwSessionLocal()

    t0 = time.perf_counter()
    run = EtlRun(mode=mode, status="RUNNING", current_stage="EXTRACT", started_at=utcnow())
    dw.add(run)
    dw.commit()
    dw.refresh(run)

    extracted = 0
    transformed = 0
    loaded = 0
    rejected = 0
    errors: list[EtlErrorLog] = []

    try:
        # ====================================================================
        # STEP 1: EXTRACT
        # ====================================================================
        products = list(oltp.scalars(select(Product)).all())
        customers = list(oltp.scalars(select(Customer)).all())
        suppliers = list(oltp.scalars(select(Supplier)).all())
        departments = list(oltp.scalars(select(Department)).all())
        factories = list(oltp.scalars(select(Factory)).all())

        sales_rows = oltp.execute(
            select(SalesOrderItem, SalesOrder).join(
                SalesOrder, SalesOrderItem.sales_order_id == SalesOrder.sales_order_id
            )
        ).all()

        prod_rows = oltp.execute(
            select(ProductionRecord, ProductionOrder).join(
                ProductionOrder, ProductionRecord.production_order_id == ProductionOrder.production_order_id
            )
        ).all()

        inv_rows = list(oltp.scalars(select(Inventory)).all())

        purch_rows = oltp.execute(
            select(PurchaseOrderItem, PurchaseOrder).join(
                PurchaseOrder, PurchaseOrderItem.purchase_order_id == PurchaseOrder.purchase_order_id
            )
        ).all()

        extracted = (
            len(products)
            + len(customers)
            + len(suppliers)
            + len(departments)
            + len(factories)
            + len(sales_rows)
            + len(prod_rows)
            + len(inv_rows)
            + len(purch_rows)
        )

        # ====================================================================
        # STEP 2: TRANSFORM & VALIDATE (Pandas/NumPy rules + Error Logging)
        # ====================================================================
        run.current_stage = "TRANSFORM"
        run.records_extracted = extracted
        dw.commit()

        product_cost_lookup = {p.product_id: Decimal(str(p.unit_cost)) for p in products}
        all_dates: set[date] = set()

        # Transform Sales
        clean_sales: list[dict[str, Any]] = []
        seen_sales_ids: set[int] = set()
        for item, order in sales_rows:
            if item.sales_item_id in seen_sales_ids:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="sales_order_items", source_record_id=str(item.sales_item_id), error_reason="Duplicate sales_item_id detected"))
                continue
            seen_sales_ids.add(item.sales_item_id)

            if order.status == "Cancelled":
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="sales_order_items", source_record_id=str(item.sales_item_id), error_reason="Excluded cancelled sales order from analytical revenue fact"))
                continue
            if item.quantity_sold is None or item.quantity_sold <= 0 or item.unit_price is None or Decimal(str(item.unit_price)) < 0:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="sales_order_items", source_record_id=str(item.sales_item_id), error_reason="Invalid quantity_sold or negative unit_price"))
                continue

            qty = int(item.quantity_sold)
            up = Decimal(str(item.unit_price))
            uc = Decimal(str(item.unit_cost))
            rev = (up * qty).quantize(Decimal("0.01"))
            cost = (uc * qty).quantize(Decimal("0.01"))
            profit = (rev - cost).quantize(Decimal("0.01"))
            all_dates.add(order.order_date)
            clean_sales.append({
                "source_item_id": item.sales_item_id,
                "order_date": order.order_date,
                "product_id": item.product_id,
                "customer_id": order.customer_id,
                "factory_id": order.factory_id,
                "order_id": order.sales_order_id,
                "order_number": _clean_text(order.order_number),
                "quantity_sold": qty,
                "unit_price": up,
                "total_revenue": rev,
                "total_cost": cost,
                "profit": profit,
                "data_source": item.data_source,
            })

        # Transform Production
        clean_prod: list[dict[str, Any]] = []
        seen_prod_ids: set[int] = set()
        for rec, porder in prod_rows:
            if rec.production_record_id in seen_prod_ids:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="production_records", source_record_id=str(rec.production_record_id), error_reason="Duplicate production_record_id"))
                continue
            seen_prod_ids.add(rec.production_record_id)

            if rec.produced_quantity < 0 or rec.rejected_quantity < 0 or rec.rejected_quantity > rec.produced_quantity:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="production_records", source_record_id=str(rec.production_record_id), error_reason="Business rule violation: rejected_quantity > produced_quantity or negative values"))
                continue
            if porder.planned_quantity <= 0:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="production_records", source_record_id=str(rec.production_record_id), error_reason="Invalid planned_quantity <= 0"))
                continue

            all_dates.add(rec.record_date)
            clean_prod.append({
                "source_record_id": rec.production_record_id,
                "record_date": rec.record_date,
                "product_id": porder.product_id,
                "department_id": porder.department_id,
                "factory_id": porder.factory_id,
                "production_order_id": porder.production_order_id,
                "planned_quantity": int(porder.planned_quantity),
                "produced_quantity": int(rec.produced_quantity),
                "rejected_quantity": int(rec.rejected_quantity),
                "defect_type": _clean_text(rec.defect_type, "None") if rec.defect_type else None,
                "production_cost": Decimal(str(rec.production_cost)).quantize(Decimal("0.01")),
                "data_source": rec.data_source,
            })

        # Transform Inventory
        clean_inv: list[dict[str, Any]] = []
        for inv in inv_rows:
            if inv.available_quantity < 0 or inv.reserved_quantity < 0:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="inventory", source_record_id=str(inv.inventory_id), error_reason="Negative stock quantity"))
                continue
            uc = product_cost_lookup.get(inv.product_id, Decimal("0.00"))
            total_units = int(inv.available_quantity) + int(inv.reserved_quantity)
            inv_val = (uc * total_units).quantize(Decimal("0.01"))
            all_dates.add(inv.snapshot_date)
            clean_inv.append({
                "source_inventory_id": inv.inventory_id,
                "snapshot_date": inv.snapshot_date,
                "product_id": inv.product_id,
                "factory_id": inv.factory_id,
                "available_quantity": int(inv.available_quantity),
                "reserved_quantity": int(inv.reserved_quantity),
                "inventory_value": inv_val,
                "data_source": inv.data_source,
            })

        # Transform Purchases
        clean_purch: list[dict[str, Any]] = []
        for pitem, po in purch_rows:
            if po.status == "Cancelled":
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="purchase_order_items", source_record_id=str(pitem.purchase_item_id), error_reason="Excluded cancelled purchase order"))
                continue
            if pitem.purchased_quantity <= 0 or Decimal(str(pitem.unit_cost)) < 0:
                rejected += 1
                errors.append(EtlErrorLog(run_id=run.run_id, stage="TRANSFORM", source_table="purchase_order_items", source_record_id=str(pitem.purchase_item_id), error_reason="Invalid purchased_quantity or unit_cost"))
                continue
            qty = int(pitem.purchased_quantity)
            uc = Decimal(str(pitem.unit_cost))
            total_cost = (uc * qty).quantize(Decimal("0.01"))
            all_dates.add(po.order_date)
            clean_purch.append({
                "source_item_id": pitem.purchase_item_id,
                "order_date": po.order_date,
                "product_id": pitem.product_id,
                "supplier_id": po.supplier_id,
                "factory_id": po.factory_id,
                "purchase_order_id": po.purchase_order_id,
                "po_number": _clean_text(po.po_number),
                "po_status": _clean_text(po.status),
                "raw_material_type": _clean_text(pitem.raw_material_type),
                "purchased_quantity": qty,
                "unit_cost": uc,
                "total_purchase_cost": total_cost,
                "data_source": pitem.data_source,
            })

        # Pandas sanity check on transformed DataFrames (data type & null verification)
        if clean_sales:
            df_sales = pd.DataFrame(clean_sales)
            assert not df_sales["total_revenue"].isna().any()
        if clean_prod:
            df_prod = pd.DataFrame(clean_prod)
            assert not df_prod["produced_quantity"].isna().any()

        transformed = len(products) + len(customers) + len(suppliers) + len(departments) + len(factories) + len(clean_sales) + len(clean_prod) + len(clean_inv) + len(clean_purch)

        # ====================================================================
        # STEP 3: LOAD (Dimensions First -> Surrogate Keys -> Facts)
        # ====================================================================
        run.current_stage = "LOAD"
        run.records_transformed = transformed
        dw.commit()

        # Load dimensions first
        date_map = _ensure_date_dimension(dw, all_dates)
        prod_map = _sync_dim_product_scd2(dw, products)
        supp_map = _sync_dim_supplier_scd2(dw, suppliers)
        cust_map, dept_map, fac_map = _sync_simple_dimensions(dw, customers, departments, factories)

        if mode == "FULL":
            dw.execute(delete(FactSales))
            dw.execute(delete(FactProduction))
            dw.execute(delete(FactInventory))
            dw.execute(delete(FactPurchase))
            dw.flush()

        existing_sales_ids = set(dw.scalars(select(FactSales.source_item_id)).all())
        existing_prod_ids = set(dw.scalars(select(FactProduction.source_record_id)).all())
        existing_inv_ids = set(dw.scalars(select(FactInventory.source_inventory_id)).all())
        existing_purch_ids = set(dw.scalars(select(FactPurchase.source_item_id)).all())

        # Load FactSales
        for row in clean_sales:
            if row["source_item_id"] in existing_sales_ids:
                continue
            dw.add(
                FactSales(
                    source_item_id=row["source_item_id"],
                    date_key=date_map[row["order_date"]],
                    product_key=prod_map[row["product_id"]],
                    customer_key=cust_map[row["customer_id"]],
                    factory_key=fac_map[row["factory_id"]],
                    order_id=row["order_id"],
                    order_number=row["order_number"],
                    quantity_sold=row["quantity_sold"],
                    unit_price=row["unit_price"],
                    total_revenue=row["total_revenue"],
                    total_cost=row["total_cost"],
                    profit=row["profit"],
                    data_source=row["data_source"],
                )
            )
            loaded += 1

        # Load FactProduction
        for row in clean_prod:
            if row["source_record_id"] in existing_prod_ids:
                continue
            dw.add(
                FactProduction(
                    source_record_id=row["source_record_id"],
                    date_key=date_map[row["record_date"]],
                    product_key=prod_map[row["product_id"]],
                    department_key=dept_map[row["department_id"]],
                    factory_key=fac_map[row["factory_id"]],
                    production_order_id=row["production_order_id"],
                    planned_quantity=row["planned_quantity"],
                    produced_quantity=row["produced_quantity"],
                    rejected_quantity=row["rejected_quantity"],
                    defect_type=row["defect_type"],
                    production_cost=row["production_cost"],
                    data_source=row["data_source"],
                )
            )
            loaded += 1

        # Load FactInventory
        for row in clean_inv:
            if row["source_inventory_id"] in existing_inv_ids:
                continue
            dw.add(
                FactInventory(
                    source_inventory_id=row["source_inventory_id"],
                    date_key=date_map[row["snapshot_date"]],
                    product_key=prod_map[row["product_id"]],
                    factory_key=fac_map[row["factory_id"]],
                    available_quantity=row["available_quantity"],
                    reserved_quantity=row["reserved_quantity"],
                    inventory_value=row["inventory_value"],
                    data_source=row["data_source"],
                )
            )
            loaded += 1

        # Load FactPurchase
        for row in clean_purch:
            if row["source_item_id"] in existing_purch_ids:
                continue
            dw.add(
                FactPurchase(
                    source_item_id=row["source_item_id"],
                    date_key=date_map[row["order_date"]],
                    product_key=prod_map[row["product_id"]],
                    supplier_key=supp_map[row["supplier_id"]],
                    factory_key=fac_map[row["factory_id"]],
                    purchase_order_id=row["purchase_order_id"],
                    po_number=row["po_number"],
                    po_status=row["po_status"],
                    raw_material_type=row["raw_material_type"],
                    purchased_quantity=row["purchased_quantity"],
                    unit_cost=row["unit_cost"],
                    total_purchase_cost=row["total_purchase_cost"],
                    data_source=row["data_source"],
                )
            )
            loaded += 1

        # Load real UN Comtrade external trade benchmarks if not yet loaded
        loaded += _load_external_trade_benchmarks(dw)

        if errors:
            dw.add_all(errors)

        duration = round(time.perf_counter() - t0, 3)
        run.status = "SUCCESS"
        run.current_stage = "COMPLETED"
        run.ended_at = utcnow()
        run.duration_seconds = Decimal(str(duration))
        run.records_extracted = extracted
        run.records_transformed = transformed
        run.records_loaded = loaded
        run.records_rejected = rejected
        dw.commit()

        return {
            "run_id": run.run_id,
            "mode": run.mode,
            "status": run.status,
            "current_stage": run.current_stage,
            "started_at": run.started_at.isoformat(),
            "ended_at": run.ended_at.isoformat() if run.ended_at else None,
            "duration_seconds": float(duration),
            "records_extracted": extracted,
            "records_transformed": transformed,
            "records_loaded": loaded,
            "records_rejected": rejected,
            "error_message": None,
        }

    except Exception as exc:
        dw.rollback()
        duration = round(time.perf_counter() - t0, 3)
        failed_run = dw.get(EtlRun, run.run_id)
        if failed_run is not None:
            failed_run.status = "FAILED"
            failed_run.current_stage = "FAILED"
            failed_run.ended_at = utcnow()
            failed_run.duration_seconds = Decimal(str(duration))
            failed_run.error_message = str(exc)
            dw.add(
                EtlErrorLog(
                    run_id=failed_run.run_id,
                    stage="LOAD",
                    source_table="pipeline",
                    error_reason=str(exc),
                )
            )
            dw.commit()
        raise
    finally:
        if owns_oltp:
            oltp.close()
        if owns_dw:
            dw.close()
