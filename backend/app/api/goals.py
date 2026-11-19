"""
Goals and goal entries API endpoints.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import goals as crud_goals
from app.schemas import (
    GoalCreate,
    GoalUpdate,
    GoalOut,
    GoalEntryCreate,
    GoalEntryOut,
)

router = APIRouter(prefix="/goals", tags=["goals"])


@router.get("/", response_model=List[GoalOut])
def list_goals(
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """List all goals with their entries."""
    return crud_goals.get_goals(db, profile_id)


@router.post("/", response_model=GoalOut, status_code=201)
def create_goal(
    goal_in: GoalCreate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Create a new goal."""
    if not profile_id:
        profile_id = goal_in.profile_id
    return crud_goals.create_goal(db, goal_in, profile_id)


@router.get("/{goal_id}", response_model=GoalOut)
def get_goal(
    goal_id: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Get a single goal with entries."""
    goal = crud_goals.get_goal(db, goal_id, profile_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    return goal


@router.put("/{goal_id}", response_model=GoalOut)
def update_goal(
    goal_id: str,
    goal_in: GoalUpdate,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Update a goal."""
    if not profile_id:
        profile_id = goal_in.profile_id
    goal = crud_goals.update_goal(db, goal_id, goal_in, profile_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    return goal


@router.delete("/{goal_id}", status_code=204)
def delete_goal(
    goal_id: str,
    profile_id: str = Query(""),
    db: Session = Depends(get_db),
):
    """Delete a goal and its entries."""
    if not profile_id:
        goal = crud_goals.get_goal(db, goal_id, "")
        if goal:
            profile_id = goal.profile_id
    success = crud_goals.delete_goal(db, goal_id, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="Goal not found")
    return None


@router.post("/{goal_id}/entries", response_model=GoalEntryOut, status_code=201)
def add_goal_entry(
    goal_id: str,
    entry_in: GoalEntryCreate,
    db: Session = Depends(get_db),
):
    """Add an entry to a goal."""
    goal = crud_goals.get_goal(db, goal_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    return crud_goals.create_goal_entry(db, entry_in, goal_id)


@router.delete("/entries/{entry_id}", status_code=204)
def delete_goal_entry(
    entry_id: str,
    db: Session = Depends(get_db),
):
    """Delete a goal entry."""
    success = crud_goals.delete_goal_entry(db, entry_id)
    if not success:
        raise HTTPException(status_code=404, detail="Goal entry not found")
    return None