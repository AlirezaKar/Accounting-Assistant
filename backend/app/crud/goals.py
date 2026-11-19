"""
CRUD operations for goals and goal entries.
"""

from sqlalchemy.orm import Session
from typing import List, Optional

from app.models import Goal, GoalEntry
from app.schemas import GoalCreate, GoalUpdate, GoalEntryCreate


# --- Goals ---

def get_goal(db: Session, goal_id: str, profile_id: str = "") -> Optional[Goal]:
    query = db.query(Goal).filter(Goal.id == goal_id)
    if profile_id:
        query = query.filter(Goal.profile_id == profile_id)
    return query.first()


def get_goals(db: Session, profile_id: str = "") -> List[Goal]:
    query = db.query(Goal)
    if profile_id:
        query = query.filter(Goal.profile_id == profile_id)
    return query.order_by(Goal.created_at.desc()).all()


def create_goal(db: Session, goal_in: GoalCreate, profile_id: str = "") -> Goal:
    data = goal_in.model_dump()
    data.pop("profile_id", None)
    db_goal = Goal(**data, profile_id=profile_id)
    db.add(db_goal)
    db.commit()
    db.refresh(db_goal)
    return db_goal


def update_goal(
    db: Session, goal_id: str, goal_in: GoalUpdate, profile_id: str = ""
) -> Optional[Goal]:
    db_goal = get_goal(db, goal_id, profile_id)
    if not db_goal:
        return None

    update_data = goal_in.model_dump(exclude_unset=True)
    update_data.pop("profile_id", None)
    for field, value in update_data.items():
        setattr(db_goal, field, value)

    db.commit()
    db.refresh(db_goal)
    return db_goal


def delete_goal(db: Session, goal_id: str, profile_id: str = "") -> bool:
    db_goal = get_goal(db, goal_id, profile_id)
    if not db_goal:
        return False
    db.delete(db_goal)
    db.commit()
    return True


# --- Goal Entries ---

def get_goal_entry(db: Session, entry_id: str) -> Optional[GoalEntry]:
    return db.query(GoalEntry).filter(GoalEntry.id == entry_id).first()


def create_goal_entry(
    db: Session, entry_in: GoalEntryCreate, goal_id: str
) -> GoalEntry:
    db_entry = GoalEntry(**entry_in.model_dump(), goal_id=goal_id)
    db.add(db_entry)
    db.commit()
    db.refresh(db_entry)
    return db_entry


def delete_goal_entry(db: Session, entry_id: str) -> bool:
    db_entry = get_goal_entry(db, entry_id)
    if not db_entry:
        return False
    db.delete(db_entry)
    db.commit()
    return True