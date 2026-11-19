"""
Transaction CRUD API endpoints.
"""

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import transactions as crud_tx
from app.schemas import (
    TransactionCreate,
    TransactionUpdate,
    TransactionOut,
    TransactionReorder,
)

router = APIRouter(prefix="/transactions", tags=["transactions"])


@router.get("/", response_model=List[TransactionOut])
def list_transactions(
    tx_type: Optional[str] = Query(None, description="income, expense, micro, or all"),
    category: Optional[str] = Query(None),
    account: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: Optional[int] = Query(None, ge=1),
    skip: int = Query(0, ge=0),
    profile_id: str = Query("", description="Profile ID"),
    order_by_sort: bool = Query(False, description="Order by sort_order (for manual sort mode)"),
    db: Session = Depends(get_db),
):
    """List transactions with optional filters."""
    return crud_tx.get_transactions(
        db=db,
        profile_id=profile_id,
        tx_type=tx_type,
        category=category,
        account=account,
        search=search,
        limit=limit,
        skip=skip,
        order_by_sort=order_by_sort,
    )


@router.post("/", response_model=TransactionOut, status_code=201)
def create_transaction(
    tx_in: TransactionCreate,
    profile_id: str = Query("", description="Profile ID"),
    db: Session = Depends(get_db),
):
    """Create a new transaction."""
    if not profile_id:
        profile_id = tx_in.profile_id
    return crud_tx.create_transaction(db=db, tx_in=tx_in, profile_id=profile_id)


@router.get("/{tx_id}", response_model=TransactionOut)
def get_transaction(
    tx_id: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Get a single transaction by ID."""
    tx = crud_tx.get_transaction(db, tx_id, profile_id)
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return tx


@router.put("/{tx_id}", response_model=TransactionOut)
def update_transaction(
    tx_id: str,
    tx_in: TransactionUpdate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Update an existing transaction."""
    if not profile_id:
        profile_id = tx_in.profile_id
    tx = crud_tx.update_transaction(db, tx_id, tx_in, profile_id)
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return tx


@router.delete("/{tx_id}", status_code=204)
def delete_transaction(
    tx_id: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Delete a transaction."""
    if not profile_id:
        tx = crud_tx.get_transaction(db, tx_id, "")
        if tx:
            profile_id = tx.profile_id
    success = crud_tx.delete_transaction(db, tx_id, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return None


@router.post("/reorder", response_model=List[TransactionOut])
def reorder_transactions(
    reorder_data: TransactionReorder,
    profile_id: str = Query("", description="Profile ID"),
    db: Session = Depends(get_db),
):
    """Reorder transactions (drag and drop). Returns transactions in new order."""
    if not profile_id:
        raise HTTPException(status_code=400, detail="profile_id is required")
    return crud_tx.reorder_transactions(db, profile_id, reorder_data.transaction_ids)


@router.get("/periods/available")
def get_available_periods(
    period_type: str = Query(..., description="week, month, or year"),
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Get available time periods that have transactions (for reset feature)."""
    if period_type not in ("week", "month", "year"):
        raise HTTPException(status_code=400, detail="period_type must be week, month, or year")
    return crud_tx.get_available_periods(db, profile_id, period_type)


@router.delete("/period/{period_type}/{period_key}")
def delete_transactions_in_period(
    period_type: str,
    period_key: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Delete all transactions in a specific period (week/month/year key)."""
    from datetime import date, timedelta

    if period_type not in ("week", "month", "year"):
        raise HTTPException(status_code=400, detail="period_type must be week, month, or year")

    parts = period_key.split("_")
    if len(parts) < 2:
        raise HTTPException(status_code=400, detail="Invalid period key format")

    year = int(parts[1])

    if period_type == "week":
        week_num = int(parts[2])
        jan1 = date(year, 1, 1)
        days_to_monday = (7 - jan1.weekday()) % 7
        first_monday = date.fromordinal(jan1.toordinal() + days_to_monday)
        week_start = date.fromordinal(first_monday.toordinal() + (week_num - 1) * 7)
        week_end = date.fromordinal(week_start.toordinal() + 6)
        start_iso = week_start.isoformat()
        end_iso = week_end.isoformat()
    elif period_type == "month":
        month = int(parts[2])
        start_iso = date(year, month, 1).isoformat()
        if month == 12:
            end_iso = date(year, 12, 31).isoformat()
        else:
            end_iso = (date(year, month + 1, 1) - timedelta(days=1)).isoformat()
    else:
        start_iso = date(year, 1, 1).isoformat()
        end_iso = date(year, 12, 31).isoformat()

    deleted = crud_tx.delete_transactions_in_period(db, profile_id, start_iso, end_iso)
    return {"deleted": deleted, "period": period_key, "start": start_iso, "end": end_iso}