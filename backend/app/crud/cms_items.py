"""
CRUD operations for CMS items (categories, accounts, merchants, tags, etc.)
"""

from sqlalchemy.orm import Session
from typing import List, Optional

from app.models import CmsItem
from app.schemas import CmsItemCreate, CmsItemUpdate


def get_cms_item(db: Session, item_id: str, profile_id: str = "") -> Optional[CmsItem]:
    query = db.query(CmsItem).filter(CmsItem.id == item_id)
    if profile_id:
        query = query.filter(CmsItem.profile_id == profile_id)
    return query.first()


def get_cms_items(
    db: Session,
    profile_id: str = "",
    group_type: Optional[str] = None,
) -> List[CmsItem]:
    query = db.query(CmsItem)
    if profile_id:
        query = query.filter(CmsItem.profile_id == profile_id)
    if group_type and group_type != "all":
        query = query.filter(CmsItem.group_type == group_type)
    return query.order_by(CmsItem.sort_order.asc(), CmsItem.created_at.asc()).all()


def create_cms_item(db: Session, item_in: CmsItemCreate, profile_id: str = "") -> CmsItem:
    data = item_in.model_dump()
    data.pop("profile_id", None)
    db_item = CmsItem(**data, profile_id=profile_id)
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    return db_item


def update_cms_item(
    db: Session, item_id: str, item_in: CmsItemUpdate, profile_id: str = ""
) -> Optional[CmsItem]:
    db_item = get_cms_item(db, item_id, profile_id)
    if not db_item:
        return None

    update_data = item_in.model_dump(exclude_unset=True)
    update_data.pop("profile_id", None)
    for field, value in update_data.items():
        setattr(db_item, field, value)

    db.commit()
    db.refresh(db_item)
    return db_item


def delete_cms_item(db: Session, item_id: str, profile_id: str = "") -> bool:
    db_item = get_cms_item(db, item_id, profile_id)
    if not db_item:
        return False
    db.delete(db_item)
    db.commit()
    return True