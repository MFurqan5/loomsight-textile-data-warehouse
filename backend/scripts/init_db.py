"""Initialize LoomSight Operational (OLTP) and Data Warehouse (Star Schema) databases."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import DW_DIALECT, OLTP_DIALECT, DwBase, OltpBase, dw_engine, oltp_engine
from app.models import oltp, warehouse  # noqa: F401


def init_databases() -> None:
    OltpBase.metadata.create_all(bind=oltp_engine)
    DwBase.metadata.create_all(bind=dw_engine)
    print(f"[OK] Operational OLTP schema initialized ({OLTP_DIALECT})")
    print(f"[OK] Data Warehouse Star Schema initialized ({DW_DIALECT})")


if __name__ == "__main__":
    init_databases()
