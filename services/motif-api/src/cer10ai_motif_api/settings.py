from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration, read from environment variables (see .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["local", "prod"] = "local"
    base_url: str = "http://localhost:5173"

    session_secret: str = "dev-only-insecure-secret"  # noqa: S105 - rejected in prod (too short)
    session_max_age_seconds: int = 8 * 60 * 60

    oidc_issuer: str = "https://accounts.google.com"
    oidc_client_id: str = ""
    oidc_client_secret: str = ""
    allowed_emails: str = ""

    # Local development only: skips login and acts as a fixed user.
    auth_disabled: bool = False

    # SQLite is for local development and tests; prod requires PostgreSQL.
    database_url: str = "sqlite:///.data/motif.db"
    storage_dir: str = ".data/storage"
    max_upload_bytes: int = 100 * 1024 * 1024
    # Caps queued plus running jobs per user so a runaway client cannot flood the workers.
    max_active_jobs: int = 5
    # A running job whose worker stopped reporting for this long is queued again.
    job_stale_seconds: int = 15 * 60

    # Adapters are enabled by id (see adapters.py); core code resolves them from this list.
    input_adapters: str = "upload,capture"
    output_adapters: str = "download"

    @property
    def storage_path(self) -> Path:
        return Path(self.storage_dir)

    @property
    def allowed_email_set(self) -> frozenset[str]:
        return frozenset(e.strip().lower() for e in self.allowed_emails.split(",") if e.strip())

    @property
    def input_adapter_ids(self) -> list[str]:
        return [a.strip() for a in self.input_adapters.split(",") if a.strip()]

    @property
    def output_adapter_ids(self) -> list[str]:
        return [a.strip() for a in self.output_adapters.split(",") if a.strip()]

    @property
    def is_prod(self) -> bool:
        return self.app_env == "prod"

    @model_validator(mode="after")
    def _validate_prod(self) -> Self:
        if not self.is_prod:
            return self
        problems: list[str] = []
        if self.auth_disabled:
            problems.append("AUTH_DISABLED must not be set in prod")
        if not self.base_url.startswith("https://"):
            problems.append("BASE_URL must be an https:// URL in prod")
        if len(self.session_secret) < 32:
            problems.append("SESSION_SECRET must be a random value of at least 32 characters")
        if not self.oidc_client_id or not self.oidc_client_secret:
            problems.append("OIDC_CLIENT_ID and OIDC_CLIENT_SECRET are required")
        if not self.allowed_email_set:
            problems.append("ALLOWED_EMAILS must list at least one email")
        if not self.database_url.startswith("postgresql"):
            problems.append("DATABASE_URL must be a PostgreSQL URL in prod")
        if problems:
            raise ValueError("; ".join(problems))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
