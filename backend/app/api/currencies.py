"""
Currency exchange rates API.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import currencies as crud_curr
from app.schemas import CurrencyCreate, CurrencyUpdate, CurrencyOut

router = APIRouter(prefix="/currencies", tags=["currencies"])


@router.get("/", response_model=List[CurrencyOut])
def list_currencies(
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """List all currencies for a profile."""
    return crud_curr.get_currencies(db, profile_id)


@router.post("/", response_model=CurrencyOut, status_code=201)
def create_currency(
    currency_in: CurrencyCreate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Create or update a currency rate."""
    if not profile_id:
        profile_id = currency_in.profile_id
    existing = crud_curr.get_currency(db, currency_in.code, profile_id)
    if existing:
        raise HTTPException(status_code=400, detail="Currency already exists")
    return crud_curr.create_currency(db, currency_in, profile_id)


@router.get("/{code}", response_model=CurrencyOut)
def get_currency(
    code: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Get a single currency."""
    currency = crud_curr.get_currency(db, code, profile_id)
    if not currency:
        raise HTTPException(status_code=404, detail="Currency not found")
    return currency


@router.put("/{code}", response_model=CurrencyOut)
def update_currency(
    code: str,
    currency_in: CurrencyUpdate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Update a currency rate."""
    if not profile_id:
        currency = crud_curr.get_currency(db, code, "")
        if currency:
            profile_id = currency.profile_id
    currency = crud_curr.update_currency(db, code, currency_in, profile_id)
    if not currency:
        raise HTTPException(status_code=404, detail="Currency not found")
    return currency


@router.delete("/{code}", status_code=204)
def delete_currency(
    code: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Delete a currency."""
    if not profile_id:
        currency = crud_curr.get_currency(db, code, "")
        if currency:
            profile_id = currency.profile_id
    success = crud_curr.delete_currency(db, code, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="Currency not found")
    return None