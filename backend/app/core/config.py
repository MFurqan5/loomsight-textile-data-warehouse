from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    APP_NAME: str = "LoomSight"
    APP_TAGLINE: str = "Transforming Textile Data into Business Intelligence."
    APP_ENV: str = "development"
    SECRET_KEY: str = "loomsight-dev-secret-change-in-production"

    OLTP_DATABASE_URL: str = "postgresql+psycopg2://loomsight:loomsight_pass@localhost:5432/loomsight_oltp"
    DW_DATABASE_URL: str = "postgresql+psycopg2://loomsight:loomsight_pass@localhost:5432/loomsight_dw"
    USE_SQLITE_FALLBACK: bool = True

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
