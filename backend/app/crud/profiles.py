"""
CRUD operations for profiles.
"""

from sqlalchemy.orm import Session
from typing import List, Optional

from app.models import Profile
from app.schemas import ProfileCreate, ProfileUpdate


def get_profile(db: Session, profile_id: str) -> Optional[Profile]:
    return db.query(Profile).filter(Profile.id == profile_id).first()


def get_profiles(db: Session) -> List[Profile]:
    return db.query(Profile).order_by(Profile.sort_order.asc(), Profile.created_at.asc()).all()


def create_profile(db: Session, profile_in: ProfileCreate) -> Profile:
    db_profile = Profile(**profile_in.model_dump())
    db.add(db_profile)
    db.commit()
    db.refresh(db_profile)
    return db_profile


def update_profile(
    db: Session, profile_id: str, profile_in: ProfileUpdate
) -> Optional[Profile]:
    db_profile = get_profile(db, profile_id)
    if not db_profile:
        return None

    update_data = profile_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_profile, field, value)

    db.commit()
    db.refresh(db_profile)
    return db_profile


def delete_profile(db: Session, profile_id: str) -> bool:
    db_profile = get_profile(db, profile_id)
    if not db_profile:
        return False
    db.delete(db_profile)
    db.commit()
    return True