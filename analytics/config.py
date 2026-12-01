from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    analytics_api_key: str = "demo-analytics-key-change-me"
    analytics_env: str = "development"
    analytics_max_body_bytes: int = 2 * 1024 * 1024

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.analytics_env == "production" and settings.analytics_api_key == "demo-analytics-key-change-me":
        raise RuntimeError("ANALYTICS_API_KEY must be configured in production")
    return settings
