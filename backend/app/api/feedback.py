"""
Feedback ticket API — migrated from Node.js Vercel endpoints.
POST /api/feedback — create a ticket
POST /api/feedback/{id} — respond to a ticket
GET /api/feedback/lookup — lookup by token
"""

import re
import hashlib
import secrets
import json
import os
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Header, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Profile
from app.schemas import FeedbackCreate, FeedbackOut
from app.crud import settings as crud_settings

router = APIRouter(prefix="/feedback", tags=["feedback"])

MAX_BODY = 2000
MIN_BODY = 5
MAX_CONTACT = 200
RATE_WINDOW_MINUTES = 60
RATE_MAX = 6
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
TICKET_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def _sha256(value: str, salt: str = "") -> str:
    return hashlib.sha256(f"{salt}\0{value}".encode()).hexdigest()


def _random_token(bytes_len: int = 32) -> str:
    return secrets.token_urlsafe(bytes_len)


def _ticket_number(prefix: str = "FB") -> str:
    rb = secrets.token_bytes(8)
    out = ""
    for i in range(6):
        out += TICKET_ALPHABET[rb[i] % len(TICKET_ALPHABET)]
    return f"{prefix}-{out}"


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    first = str(forwarded.split(",")[0]).strip() if forwarded else ""
    return first or request.headers.get("x-real-ip", "unknown")


def _env(key: str, default: str = "") -> str:
    return os.getenv(key, default)


@router.post("", response_model=FeedbackOut, status_code=201)
async def create_feedback(
    request: Request,
    feedback: FeedbackCreate,
    x_device_id: Optional[str] = Header(None),
    x_device_secret: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Create a feedback ticket (migrated from Node.js feedback.js)."""
    text = str(feedback.body or "").replace("\r\n", "\n").strip()[:MAX_BODY]
    if len(text) < MIN_BODY:
        raise HTTPException(status_code=400, detail="body_too_short")

    kind = feedback.kind if feedback.kind in ("idea", "bug", "praise", "other") else "idea"
    contact = str(feedback.contact or "").strip()[:MAX_CONTACT]
    if contact and not EMAIL_RE.match(contact):
        raise HTTPException(status_code=400, detail="bad_contact")

    locale = feedback.locale if feedback.locale in ("en", "fa") else ""
    app_version = re.sub(r"[^0-9a-zA-Z._-]", "", str(feedback.appVersion or "")[:24])
    honeypot = str(getattr(feedback, "website", "") or "").strip()[:200]
    elapsed = feedback.elapsed

    if honeypot:
        raise HTTPException(status_code=400, detail="rejected")
    if elapsed is not None and 0 <= elapsed < 1200:
        raise HTTPException(status_code=400, detail="too_fast")

    salt = _env("IP_HASH_SALT", "accounting-assistant")
    ip_hash = _sha256(_client_ip(request), salt)

    device_id = None
    if x_device_id and x_device_secret:
        device = db.query(Profile).filter(Profile.id == x_device_id).first()
        if device:
            device_id = device.id

    ticket_id = _ticket_number()
    token = _random_token(32)
    token_hash = _sha256(token, salt)

    ticket_data = {
        "id": ticket_id,
        "tokenHash": token_hash,
        "kind": kind,
        "body": text,
        "contact": contact,
        "locale": locale,
        "appVersion": app_version,
        "ipHash": ip_hash,
        "deviceId": device_id or "",
        "status": "pending",
        "created_at": datetime.utcnow().isoformat(),
    }

    crud_settings.update_setting(db, f"ticket:{ticket_id}", json.dumps(ticket_data), "")

    return FeedbackOut(
        id=ticket_id,
        token=token,
        device_id=device_id or "",
        status="pending",
        created_at=ticket_data["created_at"],
    )


@router.get("/lookup")
def lookup_feedback(
    token: str,
    db: Session = Depends(get_db),
):
    """Lookup a ticket by token (migrated from Node.js lookup.js)."""
    salt = _env("IP_HASH_SALT", "accounting-assistant")
    token_hash = _sha256(token, salt)

    settings_rows = crud_settings.get_settings(db, "")
    for row in settings_rows:
        if row.key.startswith("ticket:"):
            try:
                data = json.loads(row.value)
                if data.get("tokenHash") == token_hash:
                    return {
                        "id": data["id"],
                        "kind": data["kind"],
                        "status": data["status"],
                        "created_at": data["created_at"],
                    }
            except (json.JSONDecodeError, KeyError):
                continue

    raise HTTPException(status_code=404, detail="Ticket not found")


@router.post("/{ticket_id}")
def respond_to_ticket(
    ticket_id: str,
    response: str,
    admin_token: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Respond to a feedback ticket (admin only)."""
    admin_configured = _env("ADMIN_TOKEN", "")
    if admin_token != admin_configured:
        raise HTTPException(status_code=401, detail="Unauthorized")

    row = crud_settings.get_setting(db, f"ticket:{ticket_id}", "")
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")

    data = json.loads(row.value)
    data["response"] = response
    data["responded_at"] = datetime.utcnow().isoformat()
    data["status"] = "answered"

    crud_settings.update_setting(db, f"ticket:{ticket_id}", json.dumps(data), "")
    return {"status": "ok"}