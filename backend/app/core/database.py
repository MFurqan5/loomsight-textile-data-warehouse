from __future__ import annotations

import logging
from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import ROOT_DIR, settings

logger = logging.getLogger("loomsight.database")


class OltpBase(DeclarativeBase):
    """Declarative base for Operational OLTP database tables."""


class DwBase(DeclarativeBase):
    """Declarative base for Dimensional Data Warehouse Star Schema tables."""


def _enable_sqlite_fks(dbapi_connection, _connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def _create_engine_with_fallback(primary_url: str, fallback_filename: str, label: str) -> tuple[Engine, str]:
    """Connect to configured PostgreSQL database; fall back to separate local SQLite DB if enabled and PG is offline."""
    if primary_url.startswith("sqlite"):
        eng = create_engine(primary_url, connect_args={"check_same_thread": False})
        event.listen(eng, "connect", _enable_sqlite_fks)
        return eng, "sqlite"

    try:
        eng = create_engine(primary_url, pool_pre_ping=True, connect_args={"connect_timeout": 3})
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
        logger.info("Connected %s engine to PostgreSQL.", label)
        return eng, "postgresql"
    except Exception as exc:
        if not settings.USE_SQLITE_FALLBACK:
            raise
        local_dir = ROOT_DIR / "database" / "local_runtime"
        local_dir.mkdir(parents=True, exist_ok=True)
        db_path = local_dir / fallback_filename
        logger.warning(
            "PostgreSQL unavailable for %s (%s). Using separate local SQLite database: %s",
            label,
            str(exc).splitlines()[0],
            db_path,
        )
        eng = create_engine(
            f"sqlite:///{db_path.as_posix()}",
            connect_args={"check_same_thread": False},
        )
        event.listen(eng, "connect", _enable_sqlite_fks)
        return eng, "sqlite"


oltp_engine, OLTP_DIALECT = _create_engine_with_fallback(
    settings.OLTP_DATABASE_URL, "loomsight_oltp.db", "OLTP"
)
dw_engine, DW_DIALECT = _create_engine_with_fallback(
    settings.DW_DATABASE_URL, "loomsight_dw.db", "DW"
)

OltpSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=oltp_engine)
DwSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=dw_engine)


def get_oltp_db() -> Generator[Session, None, None]:
    db = OltpSessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_dw_db() -> Generator[Session, None, None]:
    db = DwSessionLocal()
    try:
        yield db
    finally:
        db.close()
