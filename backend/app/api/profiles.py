"""
Profile management API.
"""

from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import profiles as crud_profiles
from app.schemas import ProfileCreate, ProfileUpdate, ProfileOut

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.get("/", response_model=List[ProfileOut])
def list_profiles(db: Session = Depends(get_db)):
    """List all profiles."""
    return crud_profiles.get_profiles(db)


@router.post("/", response_model=ProfileOut, status_code=201)
def create_profile(profile_in: ProfileCreate, db: Session = Depends(get_db)):
    """Create a new profile."""
    return crud_profiles.create_profile(db, profile_in)


@router.get("/{profile_id}", response_model=ProfileOut)
def get_profile(profile_id: str, db: Session = Depends(get_db)):
    """Get a single profile."""
    profile = crud_profiles.get_profile(db, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.put("/{profile_id}", response_model=ProfileOut)
def update_profile(
    profile_id: str,
    profile_in: ProfileUpdate,
    db: Session = Depends(get_db),
):
    """Update a profile."""
    profile = crud_profiles.update_profile(db, profile_id, profile_in)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.delete("/{profile_id}", status_code=204)
def delete_profile(profile_id: str, db: Session = Depends(get_db)):
    """Delete a profile."""
    success = crud_profiles.delete_profile(db, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="Profile not found")
    return None