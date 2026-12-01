from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import dashboard, etl, inventory, management, production, purchasing, reports, sales, sources, warehouse
from app.core.config import settings
from app.core.database import DW_DIALECT, OLTP_DIALECT, DwBase, OltpBase, dw_engine, oltp_engine

# Ensure tables exist on startup
OltpBase.metadata.create_all(bind=oltp_engine)
DwBase.metadata.create_all(bind=dw_engine)

app = FastAPI(
    title="LoomSight – Textile Data Warehouse & Business Intelligence API",
    description="Enterprise BI, Star Schema Data Warehouse, and ETL Pipeline API for textile manufacturing analytics.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dashboard.router, prefix="/api")
app.include_router(production.router, prefix="/api")
app.include_router(sales.router, prefix="/api")
app.include_router(inventory.router, prefix="/api")
app.include_router(purchasing.router, prefix="/api")
app.include_router(etl.router, prefix="/api")
app.include_router(warehouse.router, prefix="/api")
app.include_router(sources.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(management.router, prefix="/api")


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "app_name": settings.APP_NAME,
        "tagline": settings.APP_TAGLINE,
        "oltp_engine": OLTP_DIALECT,
        "dw_engine": DW_DIALECT,
    }
