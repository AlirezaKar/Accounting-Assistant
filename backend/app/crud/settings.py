"""
CRUD operations for settings.
"""

from sqlalchemy.orm import Session
from typing import List, Optional

from app.models import Setting
from app.schemas import SettingCreate


def get_setting(db: Session, key: str, profile_id: str = "") -> Optional[Setting]:
    query = db.query(Setting).filter(Setting.key == key)
    if profile_id:
        query = query.filter(Setting.profile_id == profile_id)
    else:
        query = query.filter(Setting.profile_id == "")
    return query.first()


def get_settings(db: Session, profile_id: str = "") -> List[Setting]:
    query = db.query(Setting)
    if profile_id:
        query = query.filter(Setting.profile_id == profile_id)
    return query.all()


def create_setting(db: Session, setting_in: SettingCreate, profile_id: str = "") -> Setting:
    data = setting_in.model_dump()
    data.pop("profile_id", None)
    db_setting = Setting(**data, profile_id=profile_id)
    db.add(db_setting)
    db.commit()
    db.refresh(db_setting)
    return db_setting


def update_setting(
    db: Session, key: str, value: str, profile_id: str = ""
) -> Optional[Setting]:
    db_setting = get_setting(db, key, profile_id)
    if not db_setting:
        return create_setting(
            db, SettingCreate(key=key, value=value), profile_id
        )
    db_setting.value = value
    db.commit()
    db.refresh(db_setting)
    return db_setting


def delete_setting(db: Session, key: str, profile_id: str = "") -> bool:
    db_setting = get_setting(db, key, profile_id)
    if not db_setting:
        return False
    db.delete(db_setting)
    db.commit()
    return True