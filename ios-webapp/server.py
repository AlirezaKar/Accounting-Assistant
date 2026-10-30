"""
Lightweight HTTP server for the iOS / iPhone Accounting Assistant Web App.
Binds to 0.0.0.0 so you can open it on your iPhone over Wi-Fi or preview in browser.

It also answers the feedback endpoints in memory, so the Feedback page can be
tried locally without a database. That dev inbox is wiped on restart and is NOT
what runs on Vercel - there the real functions in `api/` talk to Postgres.
"""

import hashlib
import http.server
import json
import os
import random
import re
import socket
import socketserver
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

PORT = int(os.environ.get("PORT", "8080"))
WEB_DIR = Path(__file__).resolve().parent
DEV_ADMIN_TOKEN = os.environ.get("DEV_ADMIN_TOKEN", "dev-admin")
TICKET_RE = re.compile(r"^FB-[0-9A-Z]{6}$")
TICKET_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

# id -> ticket; the token is kept as a hash, exactly like the deployed function.
DEV_TICKETS: dict[str, dict] = {}


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _new_id() -> str:
    return "FB-" + "".join(random.choice(TICKET_ALPHABET) for _ in range(6))


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def secrets_token() -> str:
    return "".join(random.choice("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_") for _ in range(43))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self):
        # Allow embedding and cross-origin access for smooth preview & PWA caching
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # --- tiny JSON helpers (dev feedback inbox) ---------------------------
    def _json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if not length:
            return {}
        try:
            return json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError:
            return {}

    def _ticket_token(self) -> str:
        return str(self.headers.get("x-ticket-token") or "").strip()

    def do_OPTIONS(self):  # noqa: N802 - http.server naming
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, x-ticket-token, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.end_headers()

    def do_GET(self):  # noqa: N802
        path = urlparse(self.path).path
        if path == "/api/health":
            self._json(200, {"storage": "dev-memory", "database": "ok", "admin": "dev-admin", "telegram": "off"})
            return
        if path == "/api/admin/tickets":
            if str(self.headers.get("Authorization") or "") != f"Bearer {DEV_ADMIN_TOKEN}":
                self._json(401, {"error": "unauthorized", "message": "Admin token is wrong."})
                return
            rows = sorted(DEV_TICKETS.values(), key=lambda row: row["created_at"], reverse=True)
            self._json(200, {"tickets": rows, "pending": sum(1 for row in rows if row["status"] == "pending")})
            return
        if path.startswith("/api/feedback/"):
            ticket_id = path.rsplit("/", 1)[-1].upper()
            ticket = DEV_TICKETS.get(ticket_id)
            if not ticket or ticket["token_hash"] != _token_hash(self._ticket_token()):
                self._json(404, {"error": "not_found", "message": "Ticket not found."})
                return
            self._json(200, {
                "id": ticket_id,
                "kind": ticket["kind"],
                "body": ticket["body"],
                "status": ticket["status"],
                "reply": ticket["reply"],
                "replied_at": ticket["replied_at"],
                "created_at": ticket["created_at"],
            })
            return
        super().do_GET()

    def do_POST(self):  # noqa: N802
        path = urlparse(self.path).path
        if path == "/api/feedback":
            payload = self._read_json()
            text = str(payload.get("body") or "").strip()
            if len(text) < 5:
                self._json(400, {"error": "body_too_short", "message": "Write at least 5 characters."})
                return
            if payload.get("website"):
                self._json(400, {"error": "rejected", "message": "Request rejected."})
                return
            ticket_id = _new_id()
            token = secrets_token()
            DEV_TICKETS[ticket_id] = {
                "id": ticket_id,
                "token_hash": _token_hash(token),
                "kind": payload.get("kind") if payload.get("kind") in ("idea", "critic", "problem") else "idea",
                "body": text[:2000],
                "contact": str(payload.get("contact") or "")[:200],
                "locale": str(payload.get("locale") or "")[:2],
                "app_version": str(payload.get("appVersion") or "")[:24],
                "status": "pending",
                "reply": "",
                "replied_at": None,
                "created_at": _now(),
            }
            print(f"💬 dev feedback {ticket_id}: {text[:60]}")
            sys.stdout.flush()
            self._json(201, {"id": ticket_id, "token": token, "status": "pending", "created_at": DEV_TICKETS[ticket_id]["created_at"]})
            return
        if path == "/api/feedback/lookup":
            payload = self._read_json()
            found = []
            for entry in (payload.get("tickets") or [])[:50]:
                ticket_id = str(entry.get("id") or "").upper()
                ticket = DEV_TICKETS.get(ticket_id)
                if not ticket or ticket["token_hash"] != _token_hash(str(entry.get("token") or "")):
                    continue
                found.append({
                    "id": ticket_id,
                    "status": ticket["status"],
                    "reply": ticket["reply"],
                    "replied_at": ticket["replied_at"],
                })
            self._json(200, {"tickets": found})
            return
        if path == "/api/admin/tickets":
            if str(self.headers.get("Authorization") or "") != f"Bearer {DEV_ADMIN_TOKEN}":
                self._json(401, {"error": "unauthorized", "message": "Admin token is wrong."})
                return
            payload = self._read_json()
            ticket = DEV_TICKETS.get(str(payload.get("id") or "").upper())
            reply = str(payload.get("reply") or "").strip()
            if not ticket:
                self._json(404, {"error": "not_found", "message": "Ticket not found."})
                return
            if len(reply) < 2:
                self._json(400, {"error": "reply_too_short", "message": "Write a reply first."})
                return
            ticket.update({"status": "answered", "reply": reply, "replied_at": _now()})
            self._json(200, {"id": ticket["id"], "status": "answered", "replied_at": ticket["replied_at"]})
            return
        self._json(404, {"error": "not_found", "message": "Unknown endpoint."})

    def do_DELETE(self):  # noqa: N802
        path = urlparse(self.path).path
        if path.startswith("/api/feedback/"):
            ticket_id = path.rsplit("/", 1)[-1].upper()
            ticket = DEV_TICKETS.get(ticket_id)
            if not ticket or ticket["token_hash"] != _token_hash(self._ticket_token()):
                self._json(404, {"error": "not_found", "message": "Ticket not found."})
                return
            DEV_TICKETS.pop(ticket_id, None)
            self._json(200, {"deleted": True, "id": ticket_id})
            return
        self._json(404, {"error": "not_found", "message": "Unknown endpoint."})


def get_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main() -> None:
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
        local_ip = get_local_ip()
        print("============================================================")
        print("🍏 Accounting Assistant — iOS / iPhone Web App Server")
        print(f"   Local Browser URL : http://localhost:{PORT}")
        print(f"   iPhone Wi-Fi URL  : http://{local_ip}:{PORT}")
        print(f"   Dev feedback inbox: /feedback-admin (token: {DEV_ADMIN_TOKEN})")
        print("============================================================")
        sys.stdout.flush()
        httpd.serve_forever()


if __name__ == "__main__":
    main()
