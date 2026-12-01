from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import get_dw_db
from app.etl.pipeline import run_etl_pipeline
from app.models.warehouse import EtlErrorLog, EtlRun

router = APIRouter(prefix="/etl", tags=["ETL Pipeline"])


class EtlRunRequest(BaseModel):
    mode: str = "INCREMENTAL"


@router.post("/run")
def trigger_etl(payload: EtlRunRequest):
    try:
        result = run_etl_pipeline(mode=payload.mode)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"ETL execution failed: {exc}")


@router.get("/status")
def get_etl_status(dw: Session = Depends(get_dw_db)):
    latest = dw.scalar(select(EtlRun).order_by(desc(EtlRun.run_id)).limit(1))
    totals = dw.execute(
        select(
            func.count(EtlRun.run_id),
            func.coalesce(func.sum(EtlRun.records_extracted), 0),
            func.coalesce(func.sum(EtlRun.records_loaded), 0),
            func.coalesce(func.sum(EtlRun.records_rejected), 0),
        )
    ).one()

    return {
        "pipeline_status": latest.status if latest else "IDLE",
        "current_stage": latest.current_stage if latest else "READY",
        "last_run": {
            "run_id": latest.run_id,
            "mode": latest.mode,
            "status": latest.status,
            "started_at": latest.started_at.isoformat(),
            "ended_at": latest.ended_at.isoformat() if latest.ended_at else None,
            "duration_seconds": float(latest.duration_seconds or 0),
            "records_extracted": latest.records_extracted,
            "records_transformed": latest.records_transformed,
            "records_loaded": latest.records_loaded,
            "records_rejected": latest.records_rejected,
            "error_message": latest.error_message,
        }
        if latest
        else None,
        "cumulative": {
            "total_runs": int(totals[0]),
            "total_extracted": int(totals[1]),
            "total_loaded": int(totals[2]),
            "total_rejected": int(totals[3]),
        },
        "schedule": "Manual trigger + Daily 02:00 UTC recommended cron",
    }


@router.get("/history")
def get_etl_history(limit: int = Query(25, ge=1, le=100), dw: Session = Depends(get_dw_db)):
    runs = dw.scalars(select(EtlRun).order_by(desc(EtlRun.run_id)).limit(limit)).all()
    return {
        "items": [
            {
                "run_id": r.run_id,
                "mode": r.mode,
                "status": r.status,
                "current_stage": r.current_stage,
                "started_at": r.started_at.isoformat(),
                "ended_at": r.ended_at.isoformat() if r.ended_at else None,
                "duration_seconds": float(r.duration_seconds or 0),
                "records_extracted": r.records_extracted,
                "records_transformed": r.records_transformed,
                "records_loaded": r.records_loaded,
                "records_rejected": r.records_rejected,
                "error_message": r.error_message,
            }
            for r in runs
        ]
    }


@router.get("/errors")
def get_etl_errors(limit: int = Query(50, ge=1, le=200), dw: Session = Depends(get_dw_db)):
    rows = dw.scalars(select(EtlErrorLog).order_by(desc(EtlErrorLog.error_id)).limit(limit)).all()
    return {
        "items": [
            {
                "error_id": e.error_id,
                "run_id": e.run_id,
                "stage": e.stage,
                "source_table": e.source_table,
                "source_record_id": e.source_record_id,
                "error_reason": e.error_reason,
                "created_at": e.created_at.isoformat(),
            }
            for e in rows
        ]
    }
