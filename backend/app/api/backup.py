"""
Backup & Restore API — enables data migration between iOS web app and React frontend.
Exports/imports encrypted JSON compatible with the existing iOS backup format.
"""

import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.config import settings
from app.security.encryption import encrypt_backup, decrypt_backup
from app.models import Profile
from app.crud import (
    transactions as crud_tx,
    goals as crud_goals,
    cms_items as crud_cms,
    currencies as crud_curr,
    settings as crud_settings,
    profiles as crud_profiles,
)

router = APIRouter(prefix="/backup", tags=["backup"])


def _get_profile_data(db: Session, profile_id: str) -> dict:
    """Export all data for a profile into a JSON-serializable dict."""
    return {
        "app": "Accounting Assistant",
        "version": "1.0",
        "exported_at": datetime.utcnow().isoformat(),
        "currency": "TOMAN",
        "profile_id": profile_id,
        "settings": {
            s.key: s.value
            for s in crud_settings.get_settings(db, profile_id)
        },
        "cms_items": [
            {
                "group_type": item.group_type,
                "code": item.code,
                "name_fa": item.name_fa,
                "name_en": item.name_en,
                "icon": item.icon,
                "color": item.color,
                "sort_order": item.sort_order,
                "card_number": item.card_number,
                "iban": item.iban,
                "account_number": item.account_number,
                "card_holder": item.card_holder,
                "bank_name": item.bank_name,
            }
            for item in crud_cms.get_cms_items(db, profile_id)
        ],
        "currencies": [
            {
                "code": c.code,
                "symbol": c.symbol,
                "flag": c.flag,
                "name_fa": c.name_fa,
                "name_en": c.name_en,
                "rate_toman": c.rate_toman,
            }
            for c in crud_curr.get_currencies(db, profile_id)
        ],
        "goals": [
            {
                "title": g.title,
                "icon": g.icon,
                "color": g.color,
                "target_toman": g.target_toman,
                "deadline": g.deadline,
                "notes": g.notes,
                "entries": [
                    {
                        "title": e.title,
                        "amount_toman": e.amount_toman,
                        "iso_date": e.iso_date,
                        "jalali_date": e.jalali_date,
                        "notes": e.notes,
                    }
                    for e in g.entries
                ],
            }
            for g in crud_goals.get_goals(db, profile_id)
        ],
        "transactions": [
            {
                "tx_type": t.tx_type,
                "title": t.title,
                "amount_toman": t.amount_toman,
                "category": t.category,
                "account": t.account,
                "merchant": t.merchant,
                "iso_date": t.iso_date,
                "jalali_date": t.jalali_date,
                "necessity": t.necessity,
                "tags": t.tags,
                "notes": t.notes,
            }
            for t in crud_tx.get_transactions(db, profile_id)
        ],
    }


def _import_profile_data(db: Session, payload: dict, profile_id: str, merge: bool = True) -> int:
    """Import data from a JSON payload into a profile. Returns count of imported transactions."""
    imported = 0

    # Settings
    if "settings" in payload and isinstance(payload["settings"], dict):
        for key, value in payload["settings"].items():
            if key in ("language", "theme", "font_choice", "dashboard_goal_id",
                        "dash_show_kpis", "dash_show_budget", "dash_show_charts",
                        "dash_show_recent", "dash_recent_limit"):
                crud_settings.update_setting(db, key, str(value), profile_id)

    # CMS items
    if "cms_items" in payload and isinstance(payload["cms_items"], list):
        for item in payload["cms_items"]:
            if isinstance(item, dict) and (item.get("name_fa") or item.get("fa")):
                from app.schemas import CmsItemCreate
                crud_cms.create_cms_item(
                    db,
                    CmsItemCreate(
                        group_type=item.get("group_type", "expense_category"),
                        code=item.get("code", ""),
                        name_fa=item.get("name_fa", item.get("fa", "")),
                        name_en=item.get("name_en", item.get("en", item.get("name_fa", item.get("fa", "")))),
                        icon=item.get("icon", ""),
                        color=item.get("color", "#6366F1"),
                        sort_order=item.get("sort_order", 0),
                        card_number=item.get("card_number", ""),
                        iban=item.get("iban", ""),
                        account_number=item.get("account_number", ""),
                        card_holder=item.get("card_holder", ""),
                        bank_name=item.get("bank_name", ""),
                    ),
                    profile_id,
                )

    # Currencies
    if "currencies" in payload and isinstance(payload["currencies"], list):
        for c in payload["currencies"]:
            if isinstance(c, dict) and "code" in c and "rate_toman" in c:
                from app.schemas import CurrencyCreate
                crud_curr.create_currency(
                    db,
                    CurrencyCreate(
                        code=c["code"],
                        symbol=c.get("symbol", ""),
                        flag=c.get("flag", ""),
                        name_fa=c.get("name_fa", ""),
                        name_en=c.get("name_en", ""),
                        rate_toman=float(c["rate_toman"]),
                    ),
                    profile_id,
                )

    # Goals
    if "goals" in payload and isinstance(payload["goals"], list):
        for g in payload["goals"]:
            if isinstance(g, dict) and g.get("title"):
                from app.schemas import GoalCreate, GoalEntryCreate
                gid = crud_goals.create_goal(
                    db,
                    GoalCreate(
                        title=g["title"],
                        icon=g.get("icon", "🎯"),
                        color=g.get("color", "#6366F1"),
                        target_toman=float(g.get("target_toman", 0)),
                        deadline=g.get("deadline", ""),
                        notes=g.get("notes", ""),
                    ),
                    profile_id,
                )
                for e in g.get("entries", []):
                    if isinstance(e, dict) and e.get("title"):
                        crud_goals.create_goal_entry(
                            db,
                            GoalEntryCreate(
                                title=e["title"],
                                amount_toman=float(e.get("amount_toman", 0)),
                                iso_date=e.get("iso_date", ""),
                                jalali_date=e.get("jalali_date", ""),
                                notes=e.get("notes", ""),
                            ),
                            gid,
                        )

    # Transactions
    tx_list = payload.get("transactions", [])
    if isinstance(tx_list, list):
        from app.schemas import TransactionCreate
        for tx in tx_list:
            if isinstance(tx, dict) and tx.get("title") and tx.get("amount_toman") is not None:
                crud_tx.create_transaction(
                    db,
                    TransactionCreate(
                        tx_type=tx.get("tx_type", "expense"),
                        title=tx["title"],
                        amount_toman=float(tx["amount_toman"]),
                        category=tx.get("category", "other_expense"),
                        account=tx.get("account", "main_card"),
                        merchant=tx.get("merchant", ""),
                        iso_date=tx.get("iso_date", ""),
                        jalali_date=tx.get("jalali_date", ""),
                        necessity=tx.get("necessity", "essential"),
                        tags=tx.get("tags", ""),
                        notes=tx.get("notes", ""),
                    ),
                    profile_id,
                )
                imported += 1

    return imported


@router.post("/export")
def export_backup(
    profile_id: str = Form(""),
    password: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """Export all data for a profile as encrypted JSON backup."""
    if not profile_id:
        # Get the first/active profile
        profiles = crud_profiles.get_profiles(db)
        if not profiles:
            raise HTTPException(status_code=404, detail="No profiles found")
        profile_id = profiles[0].id

    payload = _get_profile_data(db, profile_id)

    if password:
        encrypted = encrypt_backup(payload, password)
        return {"encrypted": True, "data": encrypted, "profile_id": profile_id}

    return {"encrypted": False, "data": payload, "profile_id": profile_id}


@router.post("/import")
def import_backup(
    file: UploadFile = File(...),
    password: Optional[str] = Form(None),
    profile_id: str = Form(""),
    merge: bool = Form(True),
    db: Session = Depends(get_db),
):
    """Import data from an uploaded JSON backup file."""
    # Read file content
    content = file.file.read()

    # Try to parse as JSON
    try:
        raw = content.decode("utf-8")
        payload = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON file: {str(e)}")

    # Handle wrapped export format
    if isinstance(payload, dict) and "data" in payload and "encrypted" in payload:
        payload = payload["data"]

    # Decrypt if needed
    if payload.get("format") == "Accounting-Assistant-Encrypted":
        if not password:
            raise HTTPException(status_code=400, detail="Password required for encrypted backup")
        try:
            decrypted = decrypt_backup(raw, password)
            payload = json.loads(decrypted)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Decryption failed: {str(e)}")

    # Resolve profile
    if not profile_id:
        profiles = crud_profiles.get_profiles(db)
        if profiles:
            profile_id = profiles[0].id
        else:
            # Create a default profile
            from app.schemas import ProfileCreate
            default = crud_profiles.create_profile(
                db, ProfileCreate(name="Imported Profile", color="classic")
            )
            profile_id = default.id

    imported_count = _import_profile_data(db, payload, profile_id, merge=merge)

    return {
        "imported_transactions": imported_count,
        "profile_id": profile_id,
        "merge": merge,
        "imported_at": datetime.utcnow().isoformat(),
    }


@router.post("/import/text")
def import_backup_text(
    payload: dict,
    password: Optional[str] = None,
    profile_id: Optional[str] = None,
    merge: bool = True,
    db: Session = Depends(get_db),
):
    """Import data from raw JSON body (for copy/paste migration).

    Send the JSON backup as the request body with Content-Type: application/json.
    Optional query params: password, profile_id, merge
    """
    data = payload

    # Handle wrapped export format: {"encrypted": false, "data": {...}, "profile_id": "..."}
    if isinstance(data, dict) and "data" in data and "encrypted" in data:
        data = data["data"]

    # Decrypt if needed
    if data.get("format") == "Accounting-Assistant-Encrypted":
        if not password:
            raise HTTPException(status_code=400, detail="Password required for encrypted backup")
        try:
            # Re-serialize to string for decrypt_backup
            decrypted = decrypt_backup(json.dumps(data), password)
            data = json.loads(decrypted)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Decryption failed: {str(e)}")

    # Resolve profile
    if not profile_id:
        profiles = crud_profiles.get_profiles(db)
        if profiles:
            profile_id = profiles[0].id
        else:
            # Create a default profile
            from app.schemas import ProfileCreate
            default = crud_profiles.create_profile(
                db, ProfileCreate(name="Imported Profile", color="classic")
            )
            profile_id = default.id

    imported_count = _import_profile_data(db, data, profile_id, merge=merge)

    return {
        "imported_transactions": imported_count,
        "profile_id": profile_id,
        "merge": merge,
        "imported_at": datetime.utcnow().isoformat(),
    }