"""
Validated CSV Importer for LoomSight Data Sources Management.
Supports importing validated textile datasets ('products', 'customers', 'suppliers')
into the operational database with column validation, duplicate handling, and error reporting.
"""

from __future__ import annotations

import csv
import io
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.oltp import Customer, Product, Supplier


DATASET_SCHEMAS: dict[str, list[str]] = {
    "products": ["sku", "product_name", "fabric_type", "category", "color", "gsm", "composition", "unit_cost", "selling_price"],
    "customers": ["customer_code", "customer_name", "customer_type", "city", "region"],
    "suppliers": ["supplier_code", "supplier_name", "supplier_type", "raw_material_type", "city", "region"],
}


def import_csv_dataset(
    db: Session,
    dataset_type: str,
    csv_content: str,
    source_tag: str = "CSV_IMPORT",
) -> dict[str, Any]:
    dataset_type = dataset_type.lower().strip()
    if dataset_type not in DATASET_SCHEMAS:
        raise ValueError(f"Unsupported dataset type '{dataset_type}'. Supported: {', '.join(DATASET_SCHEMAS.keys())}")

    reader = csv.DictReader(io.StringIO(csv_content))
    if not reader.fieldnames:
        raise ValueError("CSV file is empty or missing headers.")

    normalized_headers = [h.strip().lower() for h in reader.fieldnames]
    required = DATASET_SCHEMAS[dataset_type]
    missing = [col for col in required if col not in normalized_headers]
    if missing:
        raise ValueError(f"Missing required columns for {dataset_type}: {', '.join(missing)}")

    inserted = 0
    skipped = 0
    errors: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    for row_num, raw_row in enumerate(reader, start=2):
        row = {k.strip().lower(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
        try:
            if dataset_type == "products":
                sku = row["sku"]
                if not sku or not row["product_name"]:
                    raise ValueError("sku and product_name are required")
                if sku in seen_keys or db.scalar(select(Product).where(Product.sku == sku)):
                    skipped += 1
                    continue
                seen_keys.add(sku)
                gsm = int(row["gsm"])
                uc = Decimal(row["unit_cost"])
                sp = Decimal(row["selling_price"])
                if gsm <= 0 or gsm > 2000 or uc < 0 or sp < 0:
                    raise ValueError("gsm must be 1..2000 and prices >= 0")
                db.add(
                    Product(
                        sku=sku,
                        product_name=row["product_name"],
                        fabric_type=row["fabric_type"],
                        category=row["category"],
                        item_class=row.get("item_class") or "Finished Goods",
                        color=row["color"],
                        gsm=gsm,
                        composition=row["composition"],
                        unit_cost=uc,
                        selling_price=sp,
                        reorder_level=int(row.get("reorder_level") or 250),
                        data_source=source_tag,
                    )
                )
                inserted += 1

            elif dataset_type == "customers":
                code = row["customer_code"]
                if not code or not row["customer_name"]:
                    raise ValueError("customer_code and customer_name are required")
                if code in seen_keys or db.scalar(select(Customer).where(Customer.customer_code == code)):
                    skipped += 1
                    continue
                seen_keys.add(code)
                ctype = row["customer_type"]
                if ctype not in ("Export Buyer", "Wholesale", "Retail Chain", "Apparel Brand"):
                    raise ValueError(f"Invalid customer_type '{ctype}'")
                db.add(
                    Customer(
                        customer_code=code,
                        customer_name=row["customer_name"],
                        customer_type=ctype,
                        email=row.get("email") or None,
                        city=row["city"],
                        region=row["region"],
                        country=row.get("country") or "Pakistan",
                        data_source=source_tag,
                    )
                )
                inserted += 1

            elif dataset_type == "suppliers":
                code = row["supplier_code"]
                if not code or not row["supplier_name"]:
                    raise ValueError("supplier_code and supplier_name are required")
                if code in seen_keys or db.scalar(select(Supplier).where(Supplier.supplier_code == code)):
                    skipped += 1
                    continue
                seen_keys.add(code)
                db.add(
                    Supplier(
                        supplier_code=code,
                        supplier_name=row["supplier_name"],
                        supplier_type=row["supplier_type"],
                        raw_material_type=row["raw_material_type"],
                        city=row["city"],
                        region=row["region"],
                        lead_time_days=int(row.get("lead_time_days") or 10),
                        rating=Decimal(row.get("rating") or "4.20"),
                        data_source=source_tag,
                    )
                )
                inserted += 1
        except Exception as exc:
            errors.append({"row": row_num, "error": str(exc)})

    db.commit()
    return {
        "dataset_type": dataset_type,
        "inserted": inserted,
        "skipped_duplicates": skipped,
        "error_count": len(errors),
        "errors": errors[:50],
    }
