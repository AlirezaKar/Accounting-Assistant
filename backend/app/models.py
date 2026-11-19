"""
SQLAlchemy models for Accounting Assistant.
Data model mirrors the iOS web app ledger plus profiles, goals, CMS items, currencies, settings.
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    String, Text, Integer, Float, DateTime, Boolean,
    ForeignKey, CheckConstraint, Index
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def _uuid() -> str:
    return str(uuid.uuid4())


class Profile(Base):
    """A profile is a separate set of books (like iOS "personal" vs "work")."""
    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(100), default="")
    color: Mapped[str] = mapped_column(String(20), default="classic")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    transactions = relationship("Transaction", back_populates="profile", cascade="all, delete-orphan")
    goals = relationship("Goal", back_populates="profile", cascade="all, delete-orphan")
    cms_items = relationship("CmsItem", back_populates="profile", cascade="all, delete-orphan")
    currencies = relationship("Currency", back_populates="profile", cascade="all, delete-orphan")
    settings = relationship("Setting", back_populates="profile", cascade="all, delete-orphan")


class Transaction(Base):
    """A single financial transaction (income, expense, or micro)."""
    __tablename__ = "transactions"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    tx_type: Mapped[str] = mapped_column(String(20), nullable=False)  # income, expense, micro
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    amount_toman: Mapped[float] = mapped_column(Float, nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    account: Mapped[str] = mapped_column(String(100), default="main_card")
    merchant: Mapped[str] = mapped_column(String(255), default="")
    iso_date: Mapped[str] = mapped_column(String(20), nullable=False)  # YYYY-MM-DD
    jalali_date: Mapped[str] = mapped_column(String(20), nullable=False)  # 1403/01/01
    necessity: Mapped[str] = mapped_column(String(50), default="essential")
    tags: Mapped[str] = mapped_column(String(255), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, default=None, onupdate=datetime.utcnow)

    profile_id: Mapped[str] = mapped_column(String, ForeignKey("profiles.id"), default="")
    profile = relationship("Profile", back_populates="transactions")

    __table_args__ = (
        Index("ix_transactions_profile_date", "profile_id", "iso_date"),
        Index("ix_transactions_profile_type", "profile_id", "tx_type"),
        Index("ix_transactions_profile_sort", "profile_id", "sort_order"),
        CheckConstraint("tx_type IN ('income', 'expense', 'micro')", name="ck_tx_type"),
    )


class Goal(Base):
    """A savings goal / project."""
    __tablename__ = "goals"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    icon: Mapped[str] = mapped_column(String(10), default="🎯")
    color: Mapped[str] = mapped_column(String(20), default="#6366F1")
    target_toman: Mapped[float] = mapped_column(Float, nullable=False)
    deadline: Mapped[str] = mapped_column(String(20), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    profile_id: Mapped[str] = mapped_column(String, ForeignKey("profiles.id"), default="")
    profile = relationship("Profile", back_populates="goals")

    entries = relationship("GoalEntry", back_populates="goal", cascade="all, delete-orphan")


class GoalEntry(Base):
    """A contribution to a goal."""
    __tablename__ = "goal_entries"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    goal_id: Mapped[str] = mapped_column(String, ForeignKey("goals.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    amount_toman: Mapped[float] = mapped_column(Float, nullable=False)
    iso_date: Mapped[str] = mapped_column(String(20), nullable=False)
    jalali_date: Mapped[str] = mapped_column(String(20), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    goal = relationship("Goal", back_populates="entries")


class CmsItem(Base):
    """Custom CMS items: categories, accounts, merchants, tags, necessity levels, quick titles, bank cards."""
    __tablename__ = "cms_items"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    group_type: Mapped[str] = mapped_column(String(50), nullable=False)  # expense_category, account, merchant, tag, necessity, quick_title, account
    code: Mapped[str] = mapped_column(String(100), nullable=False)
    name_fa: Mapped[str] = mapped_column(String(100), nullable=False)
    name_en: Mapped[str] = mapped_column(String(100), nullable=False)
    icon: Mapped[str] = mapped_column(String(20), default="")
    color: Mapped[str] = mapped_column(String(20), default="#6366F1")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Bank card fields (when group_type == "account" and it's a card)
    card_number: Mapped[str] = mapped_column(String(50), default="")
    iban: Mapped[str] = mapped_column(String(100), default="")
    account_number: Mapped[str] = mapped_column(String(100), default="")
    card_holder: Mapped[str] = mapped_column(String(100), default="")
    bank_name: Mapped[str] = mapped_column(String(100), default="")

    profile_id: Mapped[str] = mapped_column(String, ForeignKey("profiles.id"), default="")
    profile = relationship("Profile", back_populates="cms_items")

    __table_args__ = (
        Index("ix_cms_items_profile_group", "profile_id", "group_type"),
    )


class Currency(Base):
    """Currency exchange rates per profile."""
    __tablename__ = "currencies"

    code: Mapped[str] = mapped_column(String(10), primary_key=True)
    symbol: Mapped[str] = mapped_column(String(10), nullable=False)
    flag: Mapped[str] = mapped_column(String(10), nullable=False)
    name_fa: Mapped[str] = mapped_column(String(100), nullable=False)
    name_en: Mapped[str] = mapped_column(String(100), nullable=False)
    rate_toman: Mapped[float] = mapped_column(Float, nullable=False)

    profile_id: Mapped[str] = mapped_column(String, ForeignKey("profiles.id"), default="")
    profile = relationship("Profile", back_populates="currencies")

    __table_args__ = (
        Index("ix_currencies_profile", "profile_id"),
    )


class Setting(Base):
    """Key-value settings, can be global (profile_id='') or per-profile."""
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[str] = mapped_column(String(1000), nullable=False)
    profile_id: Mapped[str] = mapped_column(String, ForeignKey("profiles.id"), default="")
    profile = relationship("Profile", back_populates="settings")

    __table_args__ = (
        Index("ix_settings_profile_key", "profile_id", "key"),
    )