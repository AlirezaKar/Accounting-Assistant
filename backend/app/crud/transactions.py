"""
CRUD operations for transactions.
"""

from sqlalchemy.orm import Session
from sqlalchemy import or_, func
from typing import List, Optional

from app.models import Transaction
from app.schemas import TransactionCreate, TransactionUpdate


def get_transaction(db: Session, tx_id: str, profile_id: str = "") -> Optional[Transaction]:
    """Get a single transaction by ID."""
    query = db.query(Transaction).filter(Transaction.id == tx_id)
    if profile_id:
        query = query.filter(Transaction.profile_id == profile_id)
    return query.first()


def get_transactions(
    db: Session,
    profile_id: str = "",
    tx_type: Optional[str] = None,
    category: Optional[str] = None,
    account: Optional[str] = None,
    search: Optional[str] = None,
    limit: Optional[int] = None,
    skip: int = 0,
) -> List[Transaction]:
    """List transactions with optional filters."""
    query = db.query(Transaction)
    if profile_id:
        query = query.filter(Transaction.profile_id == profile_id)

    if tx_type == "expense":
        query = query.filter(Transaction.tx_type.in_(["expense", "micro"]))
    elif tx_type in ("income", "micro"):
        query = query.filter(Transaction.tx_type == tx_type)

    if category and category != "all":
        query = query.filter(Transaction.category == category)

    if account and account != "all":
        query = query.filter(Transaction.account == account)

    if search and search.strip():
        search_pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Transaction.title.ilike(search_pattern),
                Transaction.merchant.ilike(search_pattern),
                Transaction.notes.ilike(search_pattern),
                Transaction.tags.ilike(search_pattern),
            )
        )

    query = query.order_by(Transaction.iso_date.desc(), Transaction.created_at.desc())

    if skip:
        query = query.offset(skip)
    if limit:
        query = query.limit(limit)

    return query.all()


def create_transaction(db: Session, tx_in: TransactionCreate, profile_id: str = "") -> Transaction:
    """Create a new transaction."""
    db_tx = Transaction(
        **tx_in.model_dump(),
        profile_id=profile_id,
    )
    db.add(db_tx)
    db.commit()
    db.refresh(db_tx)
    return db_tx


def update_transaction(
    db: Session, tx_id: str, tx_in: TransactionUpdate, profile_id: str = ""
) -> Optional[Transaction]:
    """Update an existing transaction."""
    db_tx = get_transaction(db, tx_id, profile_id)
    if not db_tx:
        return None

    update_data = tx_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_tx, field, value)

    db.commit()
    db.refresh(db_tx)
    return db_tx


def delete_transaction(db: Session, tx_id: str, profile_id: str = "") -> bool:
    """Delete a transaction. Returns True if deleted."""
    db_tx = get_transaction(db, tx_id, profile_id)
    if not db_tx:
        return False

    db.delete(db_tx)
    db.commit()
    return True


def delete_transactions_in_period(
    db: Session,
    profile_id: str,
    start_iso: str,
    end_iso: str,
) -> int:
    """Delete all transactions in a date range. Returns count deleted."""
    count = (
        db.query(Transaction)
        .filter(Transaction.profile_id == profile_id)
        .filter(Transaction.iso_date >= start_iso)
        .filter(Transaction.iso_date <= end_iso)
        .count()
    )
    db.query(Transaction).filter(
        Transaction.profile_id == profile_id,
        Transaction.iso_date >= start_iso,
        Transaction.iso_date <= end_iso,
    ).delete(synchronize_session=False)
    db.commit()
    return count


def get_available_periods(
    db: Session,
    profile_id: str,
    period_type: str,
) -> List[dict]:
    """Get available weeks/months/years that have transactions."""
    from sqlalchemy import distinct, func as sql_func

    query = db.query(Transaction.iso_date).filter(Transaction.profile_id == profile_id)
    rows = query.all()

    periods = {}
    for (iso_date,) in rows:
        if not iso_date:
            continue
        try:
            parts = iso_date.split("-")
            year = int(parts[0])
            month = int(parts[1])
            day = int(parts[2])
        except (ValueError, IndexError):
            continue

        if period_type == "week":
            # Simple week number: ISO week
            from datetime import date
            d = date(year, month, day)
            week_num = d.isocalendar()[1]
            key = f"w_{year}_{week_num}"
            label = f"Week {week_num}, {year}"
        elif period_type == "month":
            key = f"m_{year}_{month}"
            month_names = [
                "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
            ]
            label = f"{month_names[month - 1]} {year}"
        elif period_type == "year":
            key = f"y_{year}"
            label = str(year)
        else:
            continue

        if key not in periods:
            periods[key] = {"value": key, "label": label, "year": year}

    # Sort newest first
    sorted_periods = sorted(periods.values(), key=lambda x: x["year"], reverse=True)
    return sorted_periods