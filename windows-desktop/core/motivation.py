"""
Motivation model, ported from the iOS build (js/motivation.js).

Everything here is pure: answers in, a card's worth of text and numbers out. The
Qt card in ui/motivation_card.py only paints what this module decides, so the
rules can be tested without a display - which is how the iOS version is tested
too.

The four questions decide the emphasis, not what the user may see. Each style
leads with its own headline and tracker, and the same underlying numbers are
available to all of them.
"""

from datetime import date, datetime, timedelta
from typing import Any, Dict, Iterable, List, Optional

# --- the questions ---------------------------------------------------------
# (id, [option ids]). Titles and descriptions live in i18n so both languages stay
# in one place; the ids are the stable part that gets saved.
QUESTIONS: List[Dict[str, Any]] = [
    {"id": "style", "options": ["progress", "simplicity", "accountability", "rewards"]},
    {"id": "progress", "options": ["milestones", "forecast", "charts"]},
    {"id": "cadence", "options": ["daily", "weekly", "monthly"]},
    {"id": "accountability", "options": ["reminders", "commitments", "buddy"]},
]

# Days each cadence puts between two nudges.
CADENCE_DAYS = {"daily": 1, "weekly": 7, "monthly": 30}

# Half-open ranges from 0 to 1: the next milestone is the first the figure has
# not passed yet, so there is always a near, concrete next step.
SAVING_MILESTONES = [0.1, 0.25, 0.5, 0.75, 1.0]


def question_by_id(question_id: str) -> Optional[Dict[str, Any]]:
    return next((q for q in QUESTIONS if q["id"] == question_id), None)


def normalize_answers(answers: Optional[Dict[str, Any]]) -> Dict[str, str]:
    """Keep only answers that name a real question and one of its options."""
    clean: Dict[str, str] = {}
    if not isinstance(answers, dict):
        return clean
    for question in QUESTIONS:
        value = answers.get(question["id"])
        if isinstance(value, str) and value in question["options"]:
            clean[question["id"]] = value
    return clean


def is_complete(answers: Optional[Dict[str, Any]]) -> bool:
    return len(normalize_answers(answers)) == len(QUESTIONS)


def answered_count(answers: Optional[Dict[str, Any]]) -> int:
    return len(normalize_answers(answers))


def _as_date(value: Any) -> Optional[date]:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str) and value:
        try:
            return date.fromisoformat(value[:10])
        except ValueError:
            return None
    return None


def activity(txs: Iterable[Dict[str, Any]], days: int, now: Optional[date] = None) -> Dict[str, Any]:
    """What happened in the window that ends today."""
    window = max(1, int(days or 1))
    end = _as_date(now) or date.today()
    start = end - timedelta(days=window - 1)
    rows = []
    for tx in txs or []:
        stamp = _as_date(str(tx.get("iso_date") or "")[:10])
        if stamp and start <= stamp <= end:
            rows.append((stamp, tx))

    day_keys = {stamp for stamp, _ in rows}
    income = expense = 0.0
    for _, tx in rows:
        amount = float(tx.get("amount_toman") or 0)
        if tx.get("tx_type") == "income":
            income += amount
        else:
            expense += amount

    return {
        "days": window,
        "count": len(rows),
        "activeDays": len(day_keys),
        "income": income,
        "expense": expense,
        "net": income - expense,
        "lastActivity": max((stamp for stamp, _ in rows), default=None),
    }


def days_since_last_entry(txs: Iterable[Dict[str, Any]], now: Optional[date] = None) -> Optional[int]:
    """Quiet days since the most recent transaction, or None with no history."""
    stamps = [s for s in (_as_date(str(tx.get("iso_date") or "")[:10]) for tx in txs or []) if s]
    if not stamps:
        return None
    return max(0, ((_as_date(now) or date.today()) - max(stamps)).days)


def next_milestone(ratio: float) -> Optional[float]:
    value = float(ratio or 0)
    return next((m for m in SAVING_MILESTONES if value < m), None)


def consistency(stats: Dict[str, Any], days: int) -> float:
    """How well the window went, 0-1. No history is not a failure."""
    active = (stats or {}).get("activeDays", 0) or 0
    return max(0.0, min(1.0, active / max(1, int(days or 1))))


# --- badges ---------------------------------------------------------------
# Small, earnable and derived from numbers the app already has, so nothing is
# stored: a badge can never be "lost" and a backup always rebuilds them.
BADGES: List[Dict[str, Any]] = [
    {"id": "first_entry", "icon": "🌱", "label": "badge_first_entry", "test": lambda c: c["txCount"] >= 1},
    {"id": "ten_entries", "icon": "📒", "label": "badge_ten_entries", "test": lambda c: c["txCount"] >= 10},
    {"id": "fifty_entries", "icon": "📚", "label": "badge_fifty_entries", "test": lambda c: c["txCount"] >= 50},
    {"id": "first_goal", "icon": "🎯", "label": "badge_first_goal", "test": lambda c: bool(c["goal"] and c["goal"].get("target", 0) > 0)},
    {
        "id": "goal_half",
        "icon": "🌗",
        "label": "badge_goal_half",
        "test": lambda c: bool(c["goal"] and c["goal"].get("target", 0) > 0 and c["goal"].get("saved", 0) / c["goal"]["target"] >= 0.5),
    },
    {
        "id": "goal_done",
        "icon": "🏆",
        "label": "badge_goal_done",
        "test": lambda c: bool(c["goal"] and c["goal"].get("target", 0) > 0 and c["goal"].get("saved", 0) >= c["goal"]["target"]),
    },
    {
        "id": "steady_week",
        "icon": "📅",
        "label": "badge_steady_week",
        "test": lambda c: bool(c["stats"] and c["stats"].get("activeDays", 0) >= min(5, c["days"])),
    },
    {"id": "saver", "icon": "🐖", "label": "badge_saver", "test": lambda c: float(c["summary"].get("savings_rate") or 0) >= 20},
]


def unlocked_badges(input_data: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    data = input_data or {}
    ctx = {
        "txCount": int(data.get("txCount") or 0),
        "summary": data.get("summary") or {},
        "goal": data.get("goal"),
        "stats": data.get("stats") or {},
        "days": int(data.get("days") or 7),
    }
    unlocked = []
    for badge in BADGES:
        try:
            if badge["test"](ctx):
                unlocked.append(badge)
        except (TypeError, ZeroDivisionError, KeyError):
            continue
    return unlocked


def commitment_tier(score: float) -> str:
    if score >= 80:
        return "strong"
    if score >= 40:
        return "steady"
    return "starting"


# --- the card -------------------------------------------------------------
# Strings are i18n keys, not text: the card asks core.i18n for the wording so
# Persian and English stay in the same place as every other string.
EMPTY_STEPS = {
    "progress": ("motivation_empty_progress_h", "motivation_empty_progress_d"),
    "simplicity": ("motivation_empty_simplicity_h", "motivation_empty_simplicity_d"),
    "accountability": ("motivation_empty_accountability_h", "motivation_empty_accountability_d"),
    "rewards": ("motivation_empty_rewards_h", "motivation_empty_rewards_d"),
}


def build_motivation(answers: Optional[Dict[str, Any]], input_data: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
    """The headline and supporting lines for this user.

    `input_data` carries the numbers the dashboard already has:
      {txCount, summary: {net_balance, savings_rate, total_income},
       goal: {title, saved, target, pct}, txs, days?}
    Every branch returns the same shape so the card stays dumb.
    """
    clean = normalize_answers(answers)
    if not clean.get("style"):
        return None

    data = input_data or {}
    summary = data.get("summary") or {}
    goal = data.get("goal") or None
    txs = data.get("txs") or []
    has_data = int(data.get("txCount") or 0) > 0
    style = clean["style"]
    days = CADENCE_DAYS.get(clean.get("cadence", ""), 7)
    stats = activity(txs, days, data.get("now"))
    quiet = days_since_last_entry(txs, data.get("now"))

    card: Dict[str, Any] = {
        "style": style,
        "progressStyle": clean.get("progress"),
        "cadence": clean.get("cadence"),
        "accountability": clean.get("accountability"),
        "hasData": has_data,
        "stats": stats,
        "quiet": quiet,
        "headlineKey": "",
        "detailKey": "",
        "metricLabelKey": "",
        "metricValue": 0,
        "tracker": None,
        # Progress style with no goal has nothing to point at; the card offers the
        # goals page instead of showing a misleading 0%.
        "goalMissing": style == "progress" and not (goal and goal.get("target", 0) > 0),
    }

    if not has_data:
        headline, detail = EMPTY_STEPS[style]
        card["headlineKey"] = headline
        card["detailKey"] = detail
        return card

    if style == "progress":
        ratio = 0.0
        if goal and goal.get("target", 0) > 0:
            ratio = max(0.0, min(1.0, goal.get("saved", 0) / goal["target"]))
        card["headlineKey"] = "motivation_progress_h"
        card["detailKey"] = "motivation_progress_d"
        card["metricLabelKey"] = "motivation_metric_goal_pct"
        card["metricValue"] = ratio
        card["tracker"] = {
            "kind": "progress",
            "ratio": ratio,
            "milestones": SAVING_MILESTONES,
            "next": next_milestone(ratio),
        }
        return card

    if style == "simplicity":
        card["headlineKey"] = "motivation_simple_h"
        card["detailKey"] = "motivation_simple_d"
        card["metricLabelKey"] = "motivation_metric_entries"
        card["metricValue"] = stats["count"]
        card["tracker"] = {"kind": "quick", "count": stats["count"]}
        return card

    if style == "accountability":
        score = round(consistency(stats, days) * 100)
        card["headlineKey"] = "motivation_account_h"
        card["detailKey"] = "motivation_account_d"
        card["metricLabelKey"] = "motivation_metric_consistency"
        card["metricValue"] = score
        card["tracker"] = {
            "kind": "commitment",
            "activeDays": stats["activeDays"],
            "days": days,
            "quiet": quiet,
            "tier": commitment_tier(score),
        }
        return card

    unlocked = unlocked_badges({"txCount": data.get("txCount"), "summary": summary, "goal": goal, "stats": stats, "days": days})
    card["headlineKey"] = "motivation_rewards_h"
    card["detailKey"] = "motivation_rewards_d"
    card["metricLabelKey"] = "motivation_metric_badges"
    card["metricValue"] = len(unlocked)
    card["tracker"] = {"kind": "badges", "unlocked": unlocked[-3:], "total": len(BADGES)}
    return card


def reminder_plan(answers: Optional[Dict[str, Any]], state_data: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Whether a nudge is due, and why not when it is not.

    Deliberately conservative: never for a brand-new install, never within the
    cadence window of the last nudge, never when something was logged today.
    """
    clean = normalize_answers(answers)
    if not clean.get("style"):
        return {"due": False, "reason": "unanswered"}
    data = state_data or {}
    txs = data.get("txs") or []
    today = _as_date(data.get("now")) or date.today()
    days = CADENCE_DAYS.get(clean.get("cadence", ""), 7)
    quiet = days_since_last_entry(txs, today)
    if quiet is None:
        return {"due": False, "reason": "no-history"}
    if quiet == 0:
        return {"due": False, "reason": "logged-today"}
    last = _as_date(str(data.get("lastNotifiedAt") or "")[:10])
    if last and (today - last).days < days:
        return {"due": False, "reason": "too-soon"}
    return {"due": True, "reason": "quiet", "days": quiet, "cadence": clean.get("cadence")}


def summary_rows(answers: Optional[Dict[str, Any]]) -> List[Dict[str, str]]:
    """One row per answered question, for the settings summary."""
    clean = normalize_answers(answers)
    rows = []
    for question in QUESTIONS:
        chosen = clean.get(question["id"])
        if not chosen:
            continue
        rows.append(
            {
                "question": question["id"],
                "value": chosen,
                "titleKey": f"motivation_q_{question['id']}",
                "valueKey": f"motivation_{question['id']}_{chosen}",
            }
        )
    return rows
