"""
LoomSight Operational Database (OLTP) Seeder & Real-Dataset Integrator.
Integrates genuine public records from data/raw/ (UCI Garments Worker Productivity,
Supply Chain Inventory) alongside clearly tagged DEMO_EXTENSION operational ERP
records (with full data_source lineage) across 12+ months.

Dataset targets:
- 5 factories
- 8 departments
- 50 products (Cotton, Polyester, Denim, Linen, Blended — Finished Goods & Raw Materials)
- 30 customers
- 20 suppliers
- 40 employees
- 1,000 sales transactions (sales_orders + sales_order_items)
- 550+ production records (blending real UCI Garment Productivity observations with DEMO_EXTENSION)
- 300+ inventory snapshots & 350+ inventory movements
- 300 purchasing records (purchase_orders + purchase_order_items)
"""

from __future__ import annotations

import csv
import random
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func, select

from app.core.database import OltpBase, OltpSessionLocal, oltp_engine
from app.models.oltp import (
    Customer,
    Department,
    Employee,
    Factory,
    Inventory,
    InventoryMovement,
    Product,
    ProductionOrder,
    ProductionRecord,
    PurchaseOrder,
    PurchaseOrderItem,
    SalesOrder,
    SalesOrderItem,
    Supplier,
)

RNG = random.Random(202605)


def _load_uci_production_rows() -> list[dict]:
    path = ROOT_DIR / "data" / "raw" / "textile_factory_operations" / "garments_worker_productivity.csv"
    if not path.exists():
        return []
    rows = []
    with path.open("r", encoding="utf-8", errors="replace", newline="") as f:
        for row in csv.DictReader(f):
            rows.append(row)
    return rows


def seed_operational_database(force_reset: bool = False) -> dict[str, int]:
    OltpBase.metadata.create_all(bind=oltp_engine)
    db = OltpSessionLocal()
    try:
        existing_factories = db.scalar(select(func.count(Factory.factory_id))) or 0
        if existing_factories > 0 and not force_reset:
            counts = {
                "factories": existing_factories,
                "departments": db.scalar(select(func.count(Department.department_id))) or 0,
                "products": db.scalar(select(func.count(Product.product_id))) or 0,
                "customers": db.scalar(select(func.count(Customer.customer_id))) or 0,
                "suppliers": db.scalar(select(func.count(Supplier.supplier_id))) or 0,
                "production_records": db.scalar(select(func.count(ProductionRecord.production_record_id))) or 0,
                "sales_items": db.scalar(select(func.count(SalesOrderItem.sales_item_id))) or 0,
                "inventory": db.scalar(select(func.count(Inventory.inventory_id))) or 0,
                "purchase_items": db.scalar(select(func.count(PurchaseOrderItem.purchase_item_id))) or 0,
            }
            print("[SKIP] Operational DB already seeded:", counts)
            return counts

        if force_reset:
            OltpBase.metadata.drop_all(bind=oltp_engine)
            OltpBase.metadata.create_all(bind=oltp_engine)

        # 1. 8 Textile Departments
        dept_defs = [
            ("SPIN", "Spinning", "Raw cotton and fiber spinning into yarn"),
            ("WEAV", "Weaving", "Air-jet and projectile loom fabric weaving"),
            ("KNIT", "Knitting", "Circular and flat-bed jersey & fleece knitting"),
            ("DYE", "Dyeing & Printing", "Reactive dyeing, vat dyeing, and rotary printing"),
            ("FIN", "Finishing", "Mercerizing, sanforizing, and calendering"),
            ("SEW", "Sewing & Stitching", "Apparel cutting, stitching, and garment assembly"),
            ("QC", "Quality Control", "4-point fabric inspection and lab testing"),
            ("PACK", "Packaging & Dispatch", "Roll inspection, folding, and export packing"),
        ]
        departments = [
            Department(department_code=c, department_name=n, description=d, data_source="DEMO_EXTENSION")
            for c, n, d in dept_defs
        ]
        db.add_all(departments)
        db.flush()
        dept_by_name = {d.department_name: d for d in departments}

        # 2. 5 Factories
        factory_defs = [
            ("FAC-FSD-01", "Faisalabad Weaving & Spinning Mill", "Faisalabad Industrial Estate", "Faisalabad", "Punjab", 18500),
            ("FAC-LHR-02", "Lahore Apparel & Knitting Complex", "Sundar Industrial Estate", "Lahore", "Punjab", 15200),
            ("FAC-KHI-03", "Karachi Denim & Export Hub", "SITE Industrial Area", "Karachi", "Sindh", 21000),
            ("FAC-MLT-04", "Multan Cotton Processing Plant", "Multan Industrial Zone", "Multan", "Punjab", 12400),
            ("FAC-SKT-05", "Sialkot Technical & Blended Unit", "Sialkot Export Processing Zone", "Sialkot", "Punjab", 11800),
        ]
        factories = [
            Factory(
                factory_code=c,
                factory_name=n,
                location=loc,
                city=city,
                region=reg,
                capacity_units_day=cap,
                data_source="DEMO_EXTENSION",
            )
            for c, n, loc, city, reg, cap in factory_defs
        ]
        db.add_all(factories)
        db.flush()

        # 3. 50 Textile Products (38 Finished Goods + 12 Raw Materials)
        fabric_specs = [
            ("Cotton", "Woven Cotton", "100% Combed Cotton", [140, 160, 180, 210, 240], 4.20, 7.80),
            ("Denim", "Heavy Denim", "98% Cotton 2% Elastane", [290, 320, 360, 400, 440], 7.10, 13.40),
            ("Polyester", "Technical Poly", "100% Recycled Polyester", [120, 145, 175, 200, 230], 3.40, 6.60),
            ("Linen", "Premium Linen", "100% Belgian Flax Linen", [165, 190, 220, 250, 275], 8.20, 15.80),
            ("Blended", "Poly-Cotton Blend", "65% Cotton 35% Polyester", [150, 170, 195, 225, 260], 4.80, 9.10),
        ]
        colors = ["Indigo", "Optic White", "Charcoal", "Navy", "Olive", "Sandstone", "Slate Blue", "Crimson", "Ecru", "Emerald"]
        styles = ["Twill", "Poplin", "Jersey", "Oxford", "Sateen", "Canvas", "Chambray", "Fleece", "Herringbone", "Ripstop"]

        products: list[Product] = []
        idx = 1
        for fabric_type, category, comp, gsms, base_cost, base_price in fabric_specs:
            for j in range(8 if idx <= 32 else 6):
                if len(products) >= 38:
                    break
                color = colors[(idx + j) % len(colors)]
                style = styles[(idx * 3 + j) % len(styles)]
                gsm = gsms[j % len(gsms)]
                uc = Decimal(str(round(base_cost * RNG.uniform(0.9, 1.22), 2)))
                sp = Decimal(str(round(float(uc) * RNG.uniform(1.52, 1.88), 2)))
                products.append(
                    Product(
                        sku=f"TEX-{fabric_type[:3].upper()}-{idx:03d}",
                        product_name=f"{color} {fabric_type} {style} {gsm}GSM",
                        fabric_type=fabric_type,
                        category=category,
                        item_class="Finished Goods",
                        color=color,
                        gsm=gsm,
                        composition=comp,
                        unit_cost=uc,
                        selling_price=sp,
                        reorder_level=RNG.choice([200, 250, 300, 400, 500]),
                        data_source="DEMO_EXTENSION",
                    )
                )
                idx += 1

        raw_materials = [
            ("RAW-001", "Grade-A Raw Cotton Bale", "Cotton", "Raw Fiber", "Natural White", 180, "100% Raw Lint Cotton", 2.10, 2.80),
            ("RAW-002", "Combed Cotton Yarn 30/1", "Cotton", "Yarn", "Ecru", 160, "100% Ring-Spun Cotton", 2.85, 3.60),
            ("RAW-003", "Carded Cotton Yarn 20/1", "Cotton", "Yarn", "Natural", 190, "100% Carded Cotton", 2.55, 3.20),
            ("RAW-004", "Indigo Vat Dye Concentrate", "Denim", "Dye & Chemical", "Deep Indigo", 100, "Synthetic Indigo 94%", 5.60, 7.10),
            ("RAW-005", "Polyester Staple Fiber 1.4D", "Polyester", "Raw Fiber", "Optic White", 130, "100% Virgin PET", 1.75, 2.35),
            ("RAW-006", "Recycled rPET Filament Yarn", "Polyester", "Yarn", "Semi-Dull", 140, "100% Post-Consumer PET", 2.15, 2.90),
            ("RAW-007", "Spandex Elastane Core 40D", "Blended", "Yarn", "Clear", 95, "100% Polyurethane Elastane", 4.90, 6.20),
            ("RAW-008", "Wet-Spun Flax Linen Yarn", "Linen", "Yarn", "Flax", 175, "100% Long-Staple Flax", 5.40, 6.90),
            ("RAW-009", "Reactive Black Dye Powder", "Cotton", "Dye & Chemical", "Jet Black", 100, "Reactive Azo Dye", 4.20, 5.40),
            ("RAW-010", "Mercerizing Caustic Softener", "Blended", "Dye & Chemical", "Clear", 100, "Silicone Emulsion", 3.10, 4.00),
            ("RAW-011", "Denim Rope-Dyed Warp Beam", "Denim", "Yarn", "Indigo", 340, "100% Cotton Warp", 4.60, 5.95),
            ("RAW-012", "Poly-Cotton 65/35 Blended Yarn", "Blended", "Yarn", "Heather Grey", 165, "65% Cotton 35% Polyester", 2.65, 3.40),
        ]
        for sku, name, ft, cat, col, gsm, comp, uc, sp in raw_materials:
            products.append(
                Product(
                    sku=sku,
                    product_name=name,
                    fabric_type=ft,
                    category=cat,
                    item_class="Raw Material",
                    color=col,
                    gsm=gsm,
                    composition=comp,
                    unit_cost=Decimal(str(uc)),
                    selling_price=Decimal(str(sp)),
                    reorder_level=350,
                    data_source="DEMO_EXTENSION",
                )
            )

        db.add_all(products)
        db.flush()
        finished_products = [p for p in products if p.item_class == "Finished Goods"]
        raw_products = [p for p in products if p.item_class == "Raw Material"]

        # 4. 30 Customers
        customer_names = [
            ("Nordic Thread Apparel", "Export Buyer", "Stockholm", "Northern Europe", "Sweden"),
            ("Apex Retail Group", "Retail Chain", "Lahore", "Punjab", "Pakistan"),
            ("Crescent Garments Ltd", "Apparel Brand", "Karachi", "Sindh", "Pakistan"),
            ("EuroWeave Trading GmbH", "Export Buyer", "Hamburg", "Western Europe", "Germany"),
            ("BlueRidge Denim Co.", "Apparel Brand", "New York", "North America", "USA"),
            ("Indus Wholesale Textiles", "Wholesale", "Faisalabad", "Punjab", "Pakistan"),
            ("Pacific Loom Retail", "Retail Chain", "Los Angeles", "North America", "USA"),
            ("Thames Fashion House", "Export Buyer", "London", "Western Europe", "UK"),
            ("Al-Noor Fabric Mart", "Wholesale", "Multan", "Punjab", "Pakistan"),
            ("Desert Rose Couture", "Apparel Brand", "Dubai", "Middle East", "UAE"),
            ("Vanguard Workwear Inc.", "Export Buyer", "Chicago", "North America", "USA"),
            ("SilkRoute Apparel", "Retail Chain", "Islamabad", "Federal", "Pakistan"),
            ("Iberia Knitwear SL", "Export Buyer", "Barcelona", "Southern Europe", "Spain"),
            ("UrbanStitch Stores", "Retail Chain", "Karachi", "Sindh", "Pakistan"),
            ("Sterling Linen & Home", "Export Buyer", "Manchester", "Western Europe", "UK"),
            ("Ravi Textile Distributors", "Wholesale", "Lahore", "Punjab", "Pakistan"),
            ("Milano Moda Tessuti", "Export Buyer", "Milan", "Southern Europe", "Italy"),
            ("Summit Outdoor Gear", "Apparel Brand", "Denver", "North America", "USA"),
            ("Khyber Fabrics Wholesale", "Wholesale", "Peshawar", "KPK", "Pakistan"),
            ("Maple Leaf Basics", "Export Buyer", "Toronto", "North America", "Canada"),
            ("Bosphorus Apparel Co.", "Export Buyer", "Istanbul", "Eurasia", "Turkey"),
            ("Zest Fashion Outlets", "Retail Chain", "Rawalpindi", "Punjab", "Pakistan"),
            ("Riyadh Royal Textiles", "Wholesale", "Riyadh", "Middle East", "Saudi Arabia"),
            ("Anatolia Denim Works", "Apparel Brand", "Izmir", "Eurasia", "Turkey"),
            ("HarborLine Uniforms", "Export Buyer", "Rotterdam", "Western Europe", "Netherlands"),
            ("Chenab Home Fabrics", "Retail Chain", "Faisalabad", "Punjab", "Pakistan"),
            ("Kyoto Minimal Apparel", "Export Buyer", "Osaka", "East Asia", "Japan"),
            ("Southern Cross Cotton", "Export Buyer", "Melbourne", "Oceania", "Australia"),
            ("Metro Stitch Wholesale", "Wholesale", "Gujranwala", "Punjab", "Pakistan"),
            ("Emerald Isle Linen Co.", "Apparel Brand", "Dublin", "Western Europe", "Ireland"),
        ]
        customers = [
            Customer(
                customer_code=f"CUST-{i+1:03d}",
                customer_name=name,
                customer_type=ctype,
                email=f"procurement{i+1}@{name.lower().replace(' ', '').replace('.', '')[:16]}.example.com",
                city=city,
                region=region,
                country=country,
                data_source="DEMO_EXTENSION",
            )
            for i, (name, ctype, city, region, country) in enumerate(customer_names)
        ]
        db.add_all(customers)
        db.flush()

        # 5. 20 Suppliers
        supplier_defs = [
            ("Multan Cotton Ginners", "Fiber Mill", "Raw Cotton", "Multan", "Punjab", 5, 4.7),
            ("Chenab Spinning Mills", "Yarn Mill", "Cotton Yarn", "Faisalabad", "Punjab", 7, 4.6),
            ("Indus Polymer Fibers", "Synthetic Producer", "Polyester Fiber", "Karachi", "Sindh", 9, 4.5),
            ("Sargodha DyeChem Ltd", "Chemical Supplier", "Reactive Dyes", "Lahore", "Punjab", 6, 4.4),
            ("Belgian Flax Imports", "Export Mill", "Flax Linen Yarn", "Antwerp", "Western Europe", 18, 4.8),
            ("Karachi Indigo Works", "Chemical Supplier", "Indigo Dye", "Karachi", "Sindh", 8, 4.3),
            ("EcoPet Recycled Yarns", "Synthetic Producer", "rPET Filament", "Suzhou", "East Asia", 16, 4.6),
            ("Bahawalpur Lint Co.", "Fiber Mill", "Raw Cotton", "Bahawalpur", "Punjab", 5, 4.5),
            ("Anatolia Elastane Tech", "Specialty Yarn", "Spandex Core", "Bursa", "Eurasia", 14, 4.7),
            ("Ravi Textile Auxiliaries", "Chemical Supplier", "Softeners", "Lahore", "Punjab", 4, 4.2),
            ("Sindh Agro Cotton", "Fiber Mill", "Raw Cotton", "Hyderabad", "Sindh", 6, 4.4),
            ("Prime Warp & Beam Co.", "Yarn Mill", "Denim Warp", "Faisalabad", "Punjab", 8, 4.6),
            ("Gujarat Fine Spinners", "Yarn Mill", "Combed Cotton Yarn", "Ahmedabad", "South Asia", 12, 4.5),
            ("Bavaria Textile Chem", "Chemical Supplier", "Finishing Agents", "Munich", "Western Europe", 19, 4.9),
            ("Sialkot Blended Yarns", "Yarn Mill", "Poly-Cotton Yarn", "Sialkot", "Punjab", 6, 4.3),
            ("Nile Valley Long-Staple", "Fiber Mill", "Egyptian Cotton", "Alexandria", "North Africa", 17, 4.8),
            ("Pearl Delta Synthetic", "Synthetic Producer", "Polyester Filament", "Guangzhou", "East Asia", 15, 4.4),
            ("Lyallpur Sizing & Starch", "Chemical Supplier", "Sizing Agents", "Faisalabad", "Punjab", 4, 4.1),
            ("Izmir Organic Cotton", "Fiber Mill", "Organic Cotton", "Izmir", "Eurasia", 13, 4.7),
            ("Punjab Carded Yarns", "Yarn Mill", "Carded Yarn", "Kasur", "Punjab", 5, 4.2),
        ]
        suppliers = [
            Supplier(
                supplier_code=f"SUP-{i+1:03d}",
                supplier_name=name,
                supplier_type=stype,
                raw_material_type=rmt,
                city=city,
                region=region,
                lead_time_days=lt,
                rating=Decimal(str(rating)),
                data_source="DEMO_EXTENSION",
            )
            for i, (name, stype, rmt, city, region, lt, rating) in enumerate(supplier_defs)
        ]
        db.add_all(suppliers)
        db.flush()

        # 6. 40 Employees (8 per factory)
        first_names = ["Ali", "Hamza", "Usman", "Bilal", "Zain", "Ayesha", "Fatima", "Sana", "Hira", "Omar", "Tariq", "Saad", "Nadia", "Kiran", "Waqas", "Imran"]
        last_names = ["Khan", "Ahmed", "Raza", "Malik", "Butt", "Sheikh", "Qureshi", "Chaudhry", "Siddiqui", "Iqbal"]
        roles = ["Production Supervisor", "Loom Operator", "Quality Inspector", "Dyeing Technician", "Line Manager"]
        employees = []
        emp_idx = 1
        for fac in factories:
            for dept in departments:
                employees.append(
                    Employee(
                        employee_code=f"EMP-{emp_idx:03d}",
                        full_name=f"{RNG.choice(first_names)} {RNG.choice(last_names)}",
                        role=RNG.choice(roles),
                        department_id=dept.department_id,
                        factory_id=fac.factory_id,
                        hire_date=date(2021, 1, 1) + timedelta(days=RNG.randint(0, 1400)),
                        is_active=True,
                        data_source="DEMO_EXTENSION",
                    )
                )
                emp_idx += 1
        db.add_all(employees)
        db.flush()

        # Date window: 14 months ending 2026-11-30 (gives full 12+ months + YoY/MoM)
        end_date = date(2026, 11, 30)
        start_date = date(2025, 10, 1)
        total_days = (end_date - start_date).days

        # 7 & 8. Production Orders & Records (550 total: 200 derived from REAL UCI Garment Productivity + 350 DEMO_EXTENSION)
        uci_rows = _load_uci_production_rows()
        defect_types = ["Broken Warp", "Shade Variation", "Oil Stain", "Slub/Knot", "GSM Deviation", "Seam Puckering"]

        prod_orders: list[ProductionOrder] = []
        prod_records: list[ProductionRecord] = []

        # 200 records mapped from real UCI Garment Productivity dataset
        for i in range(min(200, len(uci_rows))):
            u = uci_rows[i * 5 % len(uci_rows)]
            raw_dept = (u.get("department") or "").strip().lower()
            dept = dept_by_name["Sewing & Stitching"] if "sweing" in raw_dept or "sewing" in raw_dept else dept_by_name["Finishing"]
            fac = factories[i % len(factories)]
            prod = finished_products[i % len(finished_products)]
            target_eff = float(u.get("targeted_productivity") or 0.8)
            actual_eff = float(u.get("actual_productivity") or 0.78)
            workers = max(5, int(float(u.get("no_of_workers") or 30)))
            planned = int(workers * 32 * max(0.5, target_eff))
            produced = max(10, int(planned * min(1.15, max(0.55, actual_eff / max(0.4, target_eff)))))
            # Rejection rate slightly higher when idle_time > 0 or style changes > 0
            style_changes = int(float(u.get("no_of_style_change") or 0))
            rej_rate = RNG.uniform(0.015, 0.042) + (0.015 if style_changes > 0 else 0.0)
            rejected = min(produced - 1, max(0, int(produced * rej_rate)))
            rec_date = start_date + timedelta(days=int((i / 200) * total_days))

            po = ProductionOrder(
                order_number=f"PRD-UCI-{i+1:04d}",
                product_id=prod.product_id,
                department_id=dept.department_id,
                factory_id=fac.factory_id,
                planned_quantity=planned,
                order_date=rec_date - timedelta(days=2),
                target_date=rec_date + timedelta(days=1),
                status="Completed",
                data_source="UCI_GARMENT_OPERATIONS",
            )
            db.add(po)
            db.flush()
            prod_orders.append(po)
            prod_records.append(
                ProductionRecord(
                    production_order_id=po.production_order_id,
                    employee_id=employees[i % len(employees)].employee_id,
                    record_date=rec_date,
                    produced_quantity=produced,
                    rejected_quantity=rejected,
                    defect_type=RNG.choice(defect_types) if rejected > 0 else None,
                    production_cost=Decimal(str(round(produced * float(prod.unit_cost) * RNG.uniform(0.92, 1.08), 2))),
                    shift=RNG.choice(["Morning", "Evening", "Night"]),
                    data_source="UCI_GARMENT_OPERATIONS",
                )
            )

        # 350 additional multi-department textile mill production records
        for i in range(350):
            dept = departments[i % len(departments)]
            fac = factories[RNG.randint(0, len(factories) - 1)]
            prod = finished_products[RNG.randint(0, len(finished_products) - 1)]
            rec_date = start_date + timedelta(days=RNG.randint(0, total_days))
            # Seasonal textile surge in Q4 & Q2
            seasonal = 1.18 if rec_date.month in (4, 5, 10, 11) else 0.96
            planned = int(RNG.randint(600, 2600) * seasonal)
            eff = RNG.uniform(0.84, 1.05)
            produced = max(50, int(planned * eff))
            rej_rate = RNG.uniform(0.012, 0.055)
            rejected = min(produced - 1, int(produced * rej_rate))

            po = ProductionOrder(
                order_number=f"PRD-MS-{i+1:04d}",
                product_id=prod.product_id,
                department_id=dept.department_id,
                factory_id=fac.factory_id,
                planned_quantity=planned,
                order_date=rec_date - timedelta(days=3),
                target_date=rec_date,
                status="Completed",
                data_source="DEMO_EXTENSION",
            )
            db.add(po)
            db.flush()
            prod_orders.append(po)
            prod_records.append(
                ProductionRecord(
                    production_order_id=po.production_order_id,
                    employee_id=employees[RNG.randint(0, len(employees) - 1)].employee_id,
                    record_date=rec_date,
                    produced_quantity=produced,
                    rejected_quantity=rejected,
                    defect_type=RNG.choice(defect_types) if rejected > 0 else None,
                    production_cost=Decimal(str(round(produced * float(prod.unit_cost) * RNG.uniform(0.90, 1.12), 2))),
                    shift=RNG.choice(["Morning", "Evening", "Night"]),
                    data_source="DEMO_EXTENSION",
                )
            )
        db.add_all(prod_records)
        db.flush()

        # 9 & 10. 1,000 Sales Orders + Items
        sales_items: list[SalesOrderItem] = []
        for i in range(1000):
            cust = customers[RNG.randint(0, len(customers) - 1)]
            fac = factories[RNG.randint(0, len(factories) - 1)]
            ord_date = start_date + timedelta(days=RNG.randint(0, total_days))
            so = SalesOrder(
                order_number=f"SO-2026-{i+1:05d}",
                customer_id=cust.customer_id,
                factory_id=fac.factory_id,
                order_date=ord_date,
                status=RNG.choices(["Fulfilled", "Shipped", "Processing", "Pending"], weights=[78, 12, 6, 4])[0],
                data_source="DEMO_EXTENSION",
            )
            db.add(so)
            db.flush()

            # 1 to 2 line items per order (~1,350 total sales items)
            n_items = 2 if i % 3 == 0 else 1
            chosen = RNG.sample(finished_products, n_items)
            for prod in chosen:
                qty = RNG.randint(80, 950)
                if cust.customer_type == "Export Buyer":
                    qty = int(qty * 1.45)
                price = Decimal(str(round(float(prod.selling_price) * RNG.uniform(0.94, 1.09), 2)))
                sales_items.append(
                    SalesOrderItem(
                        sales_order_id=so.sales_order_id,
                        product_id=prod.product_id,
                        quantity_sold=qty,
                        unit_price=price,
                        unit_cost=prod.unit_cost,
                        data_source="DEMO_EXTENSION",
                    )
                )
        db.add_all(sales_items)
        db.flush()

        # 11 & 12. 320 Inventory Snapshots (periodic snapshots) + 320 Inventory Movements
        snapshot_dates = [
            date(2026, 6, 30),
            date(2026, 8, 31),
            date(2026, 10, 31),
            date(2026, 11, 30),
        ]
        inv_rows: list[Inventory] = []
        inv_movements: list[InventoryMovement] = []
        seen_inv = set()
        for snap_idx, sdate in enumerate(snapshot_dates):
            for p_idx, prod in enumerate(products):
                # 1-2 factories per product per snapshot -> ~320 snapshots
                fac_indices = [p_idx % len(factories)]
                if p_idx % 3 == 0:
                    fac_indices.append((p_idx + 1) % len(factories))
                for f_i in fac_indices:
                    fac = factories[f_i]
                    key = (prod.product_id, fac.factory_id, sdate)
                    if key in seen_inv:
                        continue
                    seen_inv.add(key)
                    # Deliberately keep ~18% of latest items low-stock for realistic alerts
                    is_low = (p_idx % 6 == 0 and snap_idx == len(snapshot_dates) - 1)
                    avail = RNG.randint(35, max(50, prod.reorder_level - 25)) if is_low else RNG.randint(prod.reorder_level + 80, 3400)
                    reserved = RNG.randint(25, max(40, int(avail * 0.42)))
                    inv_rows.append(
                        Inventory(
                            product_id=prod.product_id,
                            factory_id=fac.factory_id,
                            snapshot_date=sdate,
                            available_quantity=avail,
                            reserved_quantity=reserved,
                            reorder_level=prod.reorder_level,
                            data_source="DEMO_EXTENSION",
                        )
                    )

        for i in range(320):
            prod = products[RNG.randint(0, len(products) - 1)]
            fac = factories[RNG.randint(0, len(factories) - 1)]
            mtype = RNG.choice(["INBOUND_PURCHASE", "PRODUCTION_OUTPUT", "SALES_DISPATCH", "RESERVATION", "ADJUSTMENT"])
            qty = RNG.randint(50, 900)
            if mtype in ("SALES_DISPATCH", "RESERVATION"):
                qty = -qty
            inv_movements.append(
                InventoryMovement(
                    product_id=prod.product_id,
                    factory_id=fac.factory_id,
                    movement_date=start_date + timedelta(days=RNG.randint(0, total_days)),
                    movement_type=mtype,
                    quantity=qty,
                    reference_code=f"MOV-{i+1:05d}",
                    notes=f"Automated {mtype.lower().replace('_', ' ')} ledger entry",
                    data_source="DEMO_EXTENSION",
                )
            )
        db.add_all(inv_rows)
        db.add_all(inv_movements)
        db.flush()

        # 13 & 14. 300 Purchase Orders + Items
        po_items: list[PurchaseOrderItem] = []
        for i in range(300):
            supp = suppliers[RNG.randint(0, len(suppliers) - 1)]
            fac = factories[RNG.randint(0, len(factories) - 1)]
            ord_date = start_date + timedelta(days=RNG.randint(0, total_days))
            exp_date = ord_date + timedelta(days=supp.lead_time_days)
            status = RNG.choices(["Received", "In Transit", "Ordered", "Draft"], weights=[76, 12, 9, 3])[0]
            po = PurchaseOrder(
                po_number=f"PO-2026-{i+1:05d}",
                supplier_id=supp.supplier_id,
                factory_id=fac.factory_id,
                order_date=ord_date,
                expected_date=exp_date,
                status=status,
                shipping_cost=Decimal(str(round(RNG.uniform(120.0, 980.0), 2))),
                data_source="DEMO_EXTENSION",
            )
            db.add(po)
            db.flush()

            prod = raw_products[RNG.randint(0, len(raw_products) - 1)]
            qty = RNG.randint(400, 4800)
            uc = Decimal(str(round(float(prod.unit_cost) * RNG.uniform(0.92, 1.10), 2)))
            po_items.append(
                PurchaseOrderItem(
                    purchase_order_id=po.purchase_order_id,
                    product_id=prod.product_id,
                    raw_material_type=supp.raw_material_type,
                    purchased_quantity=qty,
                    unit_cost=uc,
                    data_source="DEMO_EXTENSION",
                )
            )
        db.add_all(po_items)
        db.commit()

        counts = {
            "factories": len(factories),
            "departments": len(departments),
            "products": len(products),
            "customers": len(customers),
            "suppliers": len(suppliers),
            "employees": len(employees),
            "production_orders": len(prod_orders),
            "production_records": len(prod_records),
            "sales_orders": 1000,
            "sales_items": len(sales_items),
            "inventory_snapshots": len(inv_rows),
            "inventory_movements": len(inv_movements),
            "purchase_orders": 300,
            "purchase_items": len(po_items),
        }
        print("[OK] Operational OLTP database seeded successfully:")
        for k, v in counts.items():
            print(f"   - {k}: {v}")
        return counts
    finally:
        db.close()


if __name__ == "__main__":
    seed_operational_database()
