"""
SQLite database connection and session management for Accounting Assistant.
Uses SQLAlchemy 2.0 with synchronous SQLite for simplicity and offline support.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Import Base from models so all model classes share the same registry
from app.models import Base

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./accounting.db")

# SQLite needs check_same_thread=False for use with FastAPI dependency injection
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {},
    echo=False,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """FastAPI dependency that yields a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create all tables defined in models."""
    Base.metadata.create_all(bind=engine)