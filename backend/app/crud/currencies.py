"""
CRUD operations for currencies.
"""

from sqlalchemy.orm import Session
from typing import List, Optional

from app.models import Currency
from app.schemas import CurrencyCreate, CurrencyUpdate


def get_currency(db: Session, code: str, profile_id: str = "") -> Optional[Currency]:
    query = db.query(Currency).filter(Currency.code == code.upper())
    if profile_id:
        query = query.filter(Currency.profile_id == profile_id)
    return query.first()


def get_currencies(db: Session, profile_id: str = "") -> List[Currency]:
    query = db.query(Currency)
    if profile_id:
        query = query.filter(Currency.profile_id == profile_id)
    return query.all()


def create_currency(db: Session, currency_in: CurrencyCreate, profile_id: str = "") -> Currency:
    data = currency_in.model_dump()
    data.pop("profile_id", None)
    db_currency = Currency(**data, profile_id=profile_id)
    db.add(db_currency)
    db.commit()
    db.refresh(db_currency)
    return db_currency


def update_currency(
    db: Session, code: str, currency_in: CurrencyUpdate, profile_id: str = ""
) -> Optional[Currency]:
    db_currency = get_currency(db, code, profile_id)
    if not db_currency:
        return None

    update_data = currency_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_currency, field, value)

    db.commit()
    db.refresh(db_currency)
    return db_currency


def delete_currency(db: Session, code: str, profile_id: str = "") -> bool:
    db_currency = get_currency(db, code, profile_id)
    if not db_currency:
        return False
    db.delete(db_currency)
    db.commit()
    return True