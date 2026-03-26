import logging
import secrets

from pydantic_settings import BaseSettings
from pydantic import ConfigDict, model_validator
from typing import List

logger = logging.getLogger(__name__)

_INSECURE_DEFAULTS = {
    "change-me-in-production-at-least-32-characters",
    "secret",
    "changeme",
}


class Settings(BaseSettings):
    model_config = ConfigDict(env_file=".env", case_sensitive=True, extra="ignore")

    APP_NAME: str = "EduSaaS"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    SECRET_KEY: str = "change-me-in-production-at-least-32-characters"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    DATABASE_URL: str = "postgresql+asyncpg://postgres:password@localhost:5432/edusaas"
    SYNC_DATABASE_URL: str = "postgresql://postgres:password@localhost:5432/edusaas"

    REDIS_URL: str = "redis://localhost:6379/0"

    STORAGE_BACKEND: str = "local"
    UPLOAD_DIR: str = "uploads"

    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_BUCKET_NAME: str = "edusaas-uploads"
    AWS_REGION: str = "us-east-1"

    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    ESKIZ_EMAIL: str = ""
    ESKIZ_PASSWORD: str = ""
    ESKIZ_SENDER: str = "4546"

    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    @model_validator(mode="after")
    def _warn_insecure_secret(self) -> "Settings":
        if self.SECRET_KEY in _INSECURE_DEFAULTS:
            if self.DEBUG:
                logger.warning(
                    "SECRET_KEY is using an insecure default! "
                    "Set a strong SECRET_KEY in .env before deploying to production."
                )
            else:
                raise ValueError(
                    "Insecure SECRET_KEY detected in non-debug mode. "
                    "Set SECRET_KEY to a strong random value (e.g. `python -c \"import secrets; print(secrets.token_urlsafe(64))\"`)."
                )
        return self

    @property
    def allowed_origins_list(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",")]


settings = Settings()
