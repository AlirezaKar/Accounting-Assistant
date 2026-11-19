"""
User settings API.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import settings as crud_settings
from app.schemas import SettingCreate, SettingOut

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("/", response_model=List[SettingOut])
def list_settings(
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """List all settings for a profile."""
    return crud_settings.get_settings(db, profile_id)


@router.get("/{key}", response_model=SettingOut)
def get_setting(
    key: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Get a single setting value."""
    setting = crud_settings.get_setting(db, key, profile_id)
    if not setting:
        raise HTTPException(status_code=404, detail="Setting not found")
    return setting


@router.post("/", response_model=SettingOut, status_code=201)
def create_setting(
    setting_in: SettingCreate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Create a new setting."""
    if not profile_id:
        profile_id = setting_in.profile_id
    existing = crud_settings.get_setting(db, setting_in.key, profile_id)
    if existing:
        raise HTTPException(status_code=400, detail="Setting already exists")
    return crud_settings.create_setting(db, setting_in, profile_id)


@router.put("/{key}", response_model=SettingOut)
def update_setting(
    key: str,
    value: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Update a setting value (creates if not exists)."""
    return crud_settings.update_setting(db, key, value, profile_id)


@router.delete("/{key}", status_code=204)
def delete_setting(
    key: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Delete a setting."""
    if not profile_id:
        setting = crud_settings.get_setting(db, key, "")
        if setting:
            profile_id = setting.profile_id
    success = crud_settings.delete_setting(db, key, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="Setting not found")
    return None