"""
CMS items API (categories, accounts, merchants, tags, etc.)
"""

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import cms_items as crud_cms
from app.schemas import CmsItemCreate, CmsItemUpdate, CmsItemOut

router = APIRouter(prefix="/cms", tags=["cms"])


@router.get("/", response_model=List[CmsItemOut])
def list_cms_items(
    group_type: Optional[str] = Query(None, description="expense_category, account, merchant, tag, necessity, quick_title"),
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """List CMS items, optionally filtered by group type."""
    return crud_cms.get_cms_items(db, profile_id, group_type)


@router.post("/", response_model=CmsItemOut, status_code=201)
def create_cms_item(
    item_in: CmsItemCreate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Create a new CMS item."""
    if not profile_id:
        profile_id = item_in.profile_id
    return crud_cms.create_cms_item(db, item_in, profile_id)


@router.get("/{item_id}", response_model=CmsItemOut)
def get_cms_item(
    item_id: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Get a single CMS item."""
    item = crud_cms.get_cms_item(db, item_id, profile_id)
    if not item:
        raise HTTPException(status_code=404, detail="CMS item not found")
    return item


@router.put("/{item_id}", response_model=CmsItemOut)
def update_cms_item(
    item_id: str,
    item_in: CmsItemUpdate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Update a CMS item."""
    if not profile_id:
        profile_id = item_in.profile_id
    item = crud_cms.update_cms_item(db, item_id, item_in, profile_id)
    if not item:
        raise HTTPException(status_code=404, detail="CMS item not found")
    return item


@router.delete("/{item_id}", status_code=204)
def delete_cms_item(
    item_id: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Delete a CMS item."""
    if not profile_id:
        item = crud_cms.get_cms_item(db, item_id, "")
        if item:
            profile_id = item.profile_id
    success = crud_cms.delete_cms_item(db, item_id, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="CMS item not found")
    return None