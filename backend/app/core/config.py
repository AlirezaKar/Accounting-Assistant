"""
Application configuration loaded from environment variables.
"""

import os
from typing import List


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "Accounting Assistant")
    APP_VERSION: str = os.getenv("APP_VERSION", "1.0.0")
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "change-this-in-production")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./accounting.db")
    ENCRYPTION_SALT: str = os.getenv("ENCRYPTION_SALT", "default-salt-change-me")
    CORS_ORIGINS: List[str] = [
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()
    ]
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_CHAT_ID: str = os.getenv("TELEGRAM_CHAT_ID", "")
    TELEGRAM_WEBHOOK_SECRET: str = os.getenv("TELEGRAM_WEBHOOK_SECRET", "")


settings = Settings()