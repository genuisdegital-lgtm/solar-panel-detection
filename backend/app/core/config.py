import base64
import json
from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from environment variables / backend/.env (run uvicorn from backend/)."""

    # hide_input_in_errors: a bad value (e.g. a secret key in the wrong field)
    # must never be echoed back in a validation error / log.
    model_config = SettingsConfigDict(
        env_file=".env", extra="ignore", hide_input_in_errors=True
    )

    app_env: str = "development"

    supabase_url: str
    # SecretStr: never shown in repr(), logs or tracebacks by accident.
    supabase_service_role_key: SecretStr
    supabase_jwt_audience: str = "authenticated"

    cors_origins: list[str] = ["http://localhost:5173"]
    jwt_leeway_seconds: int = 10  # tolerated clock difference between servers

    # Uploaded originals: same limit as the Storage bucket (50 MB).
    max_image_bytes: int = 52_428_800
    min_image_bytes: int = 1_024
    signed_url_ttl_seconds: int = 600  # lifetime of image links given to React

    # ---- AI worker (phase 4) ----
    # Broker. Empty = no worker: inspections just stay 'queued' (API still works).
    # Upstash: use the TCP url "rediss://default:<password>@<host>:6379" (NOT the REST url).
    redis_url: SecretStr | None = None
    ai_engine: Literal["mock", "yolo"] = "mock"  # 'yolo' needs requirements-worker.txt
    detector_model_name: str = "yolov8s"  # row of ai_models (kind=detector)
    detector_model_version: str = "v1"
    model_cache_dir: str = "model_cache"  # where weights are downloaded (gitignored)
    yolo_confidence: float = 0.25
    max_attempts: int = 3  # per inspection, counted in the database
    processing_stale_minutes: int = 15  # a 'processing' job older than this is considered lost
    queued_grace_seconds: int = 120  # a 'queued' job older than this is re-sent by the sweeper
    sweep_interval_seconds: int = 120
    download_timeout_seconds: int = 60

    @field_validator("redis_url", mode="before")
    @classmethod
    def _empty_redis_is_none(cls, v):
        # "REDIS_URL=" in .env means "no worker", not an invalid empty URL.
        if isinstance(v, str):
            v = v.strip()
        return v or None

    @field_validator("redis_url")
    @classmethod
    def _redis_scheme(cls, v: SecretStr | None) -> SecretStr | None:
        if v is not None and not v.get_secret_value().startswith(("redis://", "rediss://")):
            raise ValueError(
                "REDIS_URL must start with redis:// or rediss:// "
                "(for Upstash use the TCP url, not the https REST url)"
            )
        return v

    @field_validator("supabase_url")
    @classmethod
    def _strip_trailing_slash(cls, v: str) -> str:
        return v.rstrip("/")

    @field_validator("supabase_service_role_key")
    @classmethod
    def _must_be_a_secret_key(cls, v: SecretStr) -> SecretStr:
        """Refuse the PUBLIC key early: with it, every database query runs as
        'anon' and fails with 'permission denied' (a confusing 500 later)."""
        key = v.get_secret_value().strip()
        if not key:
            raise ValueError("SUPABASE_SERVICE_ROLE_KEY is empty")

        role = None
        if key.startswith("eyJ"):  # legacy JWT-style key: read its role claim
            try:
                payload = key.split(".")[1]
                role = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))).get("role")
            except Exception:
                role = None

        if key.startswith("sb_publishable_") or role == "anon":
            raise ValueError(
                "SUPABASE_SERVICE_ROLE_KEY contains the PUBLIC key (publishable/anon). "
                "Use the SECRET key (sb_secret_...) or the legacy service_role key, from "
                "Supabase > Project Settings > API Keys."
            )
        return SecretStr(key)

    @property
    def supabase_issuer(self) -> str:
        return f"{self.supabase_url}/auth/v1"

    @property
    def jwks_url(self) -> str:
        return f"{self.supabase_issuer}/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()
