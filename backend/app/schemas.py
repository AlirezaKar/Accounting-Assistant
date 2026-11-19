"""
Pydantic schemas for API request/response validation.
"""

from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict


# --- Transaction schemas ---
class TransactionBase(BaseModel):
    tx_type: str = Field(..., pattern="^(income|expense|micro)$")
    title: str = Field(..., min_length=1, max_length=255)
    amount_toman: float = Field(..., ge=0)
    category: str = Field(..., min_length=1, max_length=100)
    account: str = Field(default="main_card", max_length=100)
    merchant: str = Field(default="", max_length=255)
    iso_date: str = Field(..., min_length=1, max_length=20)
    jalali_date: str = Field(..., min_length=1, max_length=20)
    necessity: str = Field(default="essential", max_length=50)
    tags: str = Field(default="", max_length=255)
    notes: str = Field(default="")
    sort_order: int = Field(default=0)


class TransactionCreate(TransactionBase):
    profile_id: str = Field(default="")


class TransactionUpdate(TransactionBase):
    profile_id: str = Field(default="")


class TransactionOut(TransactionBase):
    id: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    profile_id: str = ""

    model_config = ConfigDict(from_attributes=True)


# --- Reorder schema ---
class TransactionReorder(BaseModel):
    """Batch update sort_order for multiple transactions."""
    transaction_ids: List[str] = Field(..., min_length=1)


# --- Goal schemas ---
class GoalBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    icon: str = Field(default="🎯", max_length=10)
    color: str = Field(default="#6366F1", max_length=20)
    target_toman: float = Field(..., ge=0)
    deadline: str = Field(default="", max_length=20)
    notes: str = Field(default="")


class GoalCreate(GoalBase):
    profile_id: str = Field(default="")


class GoalUpdate(GoalBase):
    profile_id: str = Field(default="")


class GoalEntryBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    amount_toman: float = Field(..., ge=0)
    iso_date: str = Field(..., min_length=1, max_length=20)
    jalali_date: str = Field(..., min_length=1, max_length=20)
    notes: str = Field(default="")


class GoalEntryCreate(GoalEntryBase):
    pass


class GoalEntryOut(GoalEntryBase):
    id: str
    goal_id: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class GoalOut(GoalBase):
    id: str
    created_at: datetime
    profile_id: str = ""
    entries: List[GoalEntryOut] = []

    model_config = ConfigDict(from_attributes=True)


# --- CMS Item schemas ---
class CmsItemBase(BaseModel):
    group_type: str = Field(..., max_length=50)
    code: str = Field(..., min_length=1, max_length=100)
    name_fa: str = Field(..., min_length=1, max_length=100)
    name_en: str = Field(..., min_length=1, max_length=100)
    icon: str = Field(default="", max_length=20)
    color: str = Field(default="#6366F1", max_length=20)
    sort_order: int = Field(default=0)
    card_number: str = Field(default="", max_length=50)
    iban: str = Field(default="", max_length=100)
    account_number: str = Field(default="", max_length=100)
    card_holder: str = Field(default="", max_length=100)
    bank_name: str = Field(default="", max_length=100)


class CmsItemCreate(CmsItemBase):
    profile_id: str = Field(default="")


class CmsItemUpdate(CmsItemBase):
    profile_id: str = Field(default="")


class CmsItemOut(CmsItemBase):
    id: str
    created_at: datetime
    profile_id: str = ""

    model_config = ConfigDict(from_attributes=True)


# --- Currency schemas ---
class CurrencyBase(BaseModel):
    code: str = Field(..., min_length=1, max_length=10)
    symbol: str = Field(..., min_length=1, max_length=10)
    flag: str = Field(..., min_length=1, max_length=10)
    name_fa: str = Field(..., min_length=1, max_length=100)
    name_en: str = Field(..., min_length=1, max_length=100)
    rate_toman: float = Field(..., ge=0)


class CurrencyCreate(CurrencyBase):
    profile_id: str = Field(default="")


class CurrencyUpdate(BaseModel):
    symbol: Optional[str] = None
    flag: Optional[str] = None
    name_fa: Optional[str] = None
    name_en: Optional[str] = None
    rate_toman: Optional[float] = Field(None, ge=0)


class CurrencyOut(CurrencyBase):
    profile_id: str = ""

    model_config = ConfigDict(from_attributes=True)


# --- Setting schemas ---
class SettingBase(BaseModel):
    key: str = Field(..., min_length=1, max_length=100)
    value: str = Field(..., min_length=0, max_length=1000)


class SettingCreate(SettingBase):
    profile_id: str = Field(default="")


class SettingOut(SettingBase):
    profile_id: str = ""

    model_config = ConfigDict(from_attributes=True)


# --- Profile schemas ---
class ProfileBase(BaseModel):
    name: str = Field(default="", max_length=100)
    color: str = Field(default="classic", max_length=20)
    sort_order: int = Field(default=0)


class ProfileCreate(ProfileBase):
    pass


class ProfileUpdate(ProfileBase):
    pass


class ProfileOut(ProfileBase):
    id: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Auth schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    username: Optional[str] = None


# --- Feedback schemas (existing Vercel endpoints) ---
class FeedbackCreate(BaseModel):
    body: str = Field(..., min_length=5, max_length=2000)
    kind: str = Field(default="idea", max_length=50)
    contact: str = Field(default="", max_length=200)
    locale: str = Field(default="fa", max_length=10)
    appVersion: str = Field(default="", max_length=24)
    elapsed: Optional[float] = None


class FeedbackOut(BaseModel):
    id: str
    token: str
    device_id: str
    status: str
    created_at: str