"""
Accounting Assistant Backend — FastAPI application.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from app.core.config import settings
from app.database import init_db
from app.api import health, transactions, goals, cms, currencies, profiles, feedback, backup
from app.api import settings as settings_api

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    debug=settings.DEBUG,
)

# CORS middleware for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Trusted host middleware (production security)
if not settings.DEBUG:
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=["*"],
    )

# Include all API routers
app.include_router(health.router)
app.include_router(transactions.router)
app.include_router(goals.router)
app.include_router(cms.router)
app.include_router(currencies.router)
app.include_router(settings_api.router)
app.include_router(profiles.router)
app.include_router(feedback.router)
app.include_router(backup.router)


# Initialize database tables on import
init_db()


@app.get("/")
def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "running",
        "docs": "/docs",
    }