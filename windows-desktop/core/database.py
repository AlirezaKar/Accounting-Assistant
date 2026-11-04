"""
SQLite Database Manager for the Windows Desktop Accounting Assistant.
Provides CRUD for transactions, budget goals & goal entries, custom CMS items
(categories, accounts, priorities, merchants, tags, quick titles), exchange rates,
user settings, overview customization, dynamic date sync, and 100% schema-compatible
JSON/CSV import & export.
"""

import csv
import json
import re
import sqlite3
import threading
from contextlib import contextmanager
from .secure_storage import DeviceCipher, MAGIC, atomic_write, encrypt_backup, decrypt_backup
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from .i18n import (
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    DEFAULT_CURRENCIES,
    DEFAULT_MERCHANTS,
    DEFAULT_NECESSITY_LEVELS,
    DEFAULT_QUICK_TITLES,
    DEFAULT_TAGS,
    NECESSITY_LEVELS,
    category_group_for_type,
    normalize_tx_type,
    sync_cms_lists,
)
from .jalali import (
    get_dynamic_today_banner,
    gregorian_to_jalali,
    jalali_or_iso_to_iso,
    today_iso_str,
    today_jalali_str,
)


# --- Profiles ---------------------------------------------------------------
# A profile is a whole separate set of books on the same computer: its own
# transactions, goals, custom data (categories/accounts/merchants/tags/quick
# titles), currencies and per-profile settings. One SQLite file still holds
# everything; data rows carry a profile_id and every query is scoped by it.
#
# These settings belong to the INSTALL, not to a profile. A profile switch must
# never change the app lock, the encryption setup or the appearance of the
# window chrome in a way that would surprise the person sitting at the machine.
ACCOUNT_SETTINGS = frozenset(
    {
        "language",
        "font_choice",
        "seeded_cms",
        "seeded_demo",
        "last_data_update",
        "theme",  # kept global for the desktop window chrome
    }
)

# Keys that belong to the installation, not to a profile. active_profile_id
# must be here: the profile switcher itself has to keep working whatever profile
# is open, and adopting it into a profile would collide on the next open.
GLOBAL_SETTINGS = ACCOUNT_SETTINGS | {"active_profile_id"}

DEFAULT_PROFILE_NAME_FA = "پروفایل شخصی"
DEFAULT_PROFILE_NAME_EN = "Personal"


def _truthy(value: Any) -> bool:
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def _memory_sqlite_image(image: bytes) -> bytes:
    # serialize() can retain WAL read/write header flags from a legacy database.
    # Deserialized RAM databases have no WAL files, so use rollback-journal flags.
    if image.startswith(b"SQLite format 3\0"):
        return image[:18] + b"\x01\x01" + image[20:]
    return image


class AccountingDatabase:
    def __init__(self, db_path: Optional[str] = None):
        if db_path is None:
            base_dir = Path(__file__).resolve().parent.parent
            db_path = str(base_dir / "accounting_data.db")
        self.db_path = db_path
        self._lock = threading.RLock()
        self._memory = sqlite3.connect(":memory:", check_same_thread=False)
        self._memory.row_factory = sqlite3.Row
        disk = Path(db_path)
        raw = disk.read_bytes() if disk.exists() else b""
        self._cipher = DeviceCipher(db_path, raw.startswith(MAGIC))
        if raw.startswith(MAGIC):
            self._memory.deserialize(_memory_sqlite_image(self._cipher.decrypt(raw)))
        elif raw:
            # SQLite backup includes any committed WAL pages before migrating.
            with sqlite3.connect(db_path) as legacy:
                legacy.backup(self._memory)
            legacy.close()
            atomic_write(db_path, self._cipher.encrypt(_memory_sqlite_image(self._memory.serialize())))
            for suffix in ("-wal", "-shm", "-journal"):
                Path(str(db_path) + suffix).unlink(missing_ok=True)
        self._memory.execute("PRAGMA temp_store=MEMORY")
        self._init_db()

    @contextmanager
    def _connect(self):
        # Decrypted SQLite pages live only in RAM, never in temp files/journals.
        with self._lock:
            before = self._memory.total_changes
            schema = self._memory.execute("PRAGMA schema_version").fetchone()[0]
            with self._memory:
                yield self._memory
            if (self._memory.total_changes != before or
                    self._memory.execute("PRAGMA schema_version").fetchone()[0] != schema):
                atomic_write(self.db_path, self._cipher.encrypt(_memory_sqlite_image(self._memory.serialize())))

    def _init_db(self) -> None:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS transactions (
                    id TEXT PRIMARY KEY,
                    tx_type TEXT NOT NULL CHECK(tx_type IN ('expense', 'income', 'micro')),
                    title TEXT NOT NULL,
                    amount_toman REAL NOT NULL,
                    category TEXT NOT NULL,
                    account TEXT NOT NULL DEFAULT 'main_card',
                    merchant TEXT DEFAULT '',
                    iso_date TEXT NOT NULL,
                    jalali_date TEXT NOT NULL,
                    necessity TEXT NOT NULL DEFAULT 'essential',
                    tags TEXT DEFAULT '',
                    notes TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS goals (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    icon TEXT NOT NULL DEFAULT '🎯',
                    color TEXT NOT NULL DEFAULT '#6366F1',
                    target_toman REAL NOT NULL,
                    deadline TEXT DEFAULT '',
                    notes TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS goal_entries (
                    id TEXT PRIMARY KEY,
                    goal_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    amount_toman REAL NOT NULL,
                    iso_date TEXT NOT NULL,
                    jalali_date TEXT NOT NULL,
                    notes TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS currencies (
                    code TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    flag TEXT NOT NULL,
                    name_fa TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    rate_toman REAL NOT NULL,
                    profile_id TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (code, profile_id)
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS cms_items (
                    id TEXT NOT NULL,
                    group_type TEXT NOT NULL,
                    code TEXT NOT NULL,
                    name_fa TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    icon TEXT DEFAULT '',
                    color TEXT DEFAULT '#6366F1',
                    sort_order INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL,
                    profile_id TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (id, profile_id)
                )
                """
            )
            columns = {row[1] for row in cur.execute("PRAGMA table_info(cms_items)")}
            for field in ("card_number", "iban", "account_number", "card_holder", "bank_name"):
                if field not in columns:
                    cur.execute(f"ALTER TABLE cms_items ADD COLUMN {field} TEXT DEFAULT ''")
            self._migrate_transaction_types(cur)
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT NOT NULL,
                    value TEXT NOT NULL,
                    profile_id TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (key, profile_id)
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS profiles (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL DEFAULT '',
                    color TEXT NOT NULL DEFAULT 'classic',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                )
                """
            )
            # An older install keys `settings` on key alone and `currencies` on
            # code alone, neither of which can hold the same row for two profiles.
            # Rebuild each once, keeping every row.
            def _rebuild(table: str, pk_column: str, create_sql: str) -> None:
                """Rebuild one table whose key must become (pk_column, profile_id)."""
                info = cur.execute(f"PRAGMA table_info({table})").fetchall()
                cols = {row["name"] for row in info}
                pk = [row["name"] for row in info if row["pk"]]
                if pk == [pk_column] and "profile_id" not in cols:
                    cur.execute(f"ALTER TABLE {table} RENAME TO {table}_legacy")
                    cur.execute(create_sql)
                    names = ", ".join(sorted(cols))
                    cur.execute(
                        f"INSERT INTO {table} ({names}, profile_id) "
                        f"SELECT {names}, '' FROM {table}_legacy"
                    )
                    cur.execute(f"DROP TABLE {table}_legacy")

            _rebuild(
                "settings",
                "key",
                """
                CREATE TABLE settings (
                    key TEXT NOT NULL,
                    value TEXT NOT NULL,
                    profile_id TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (key, profile_id)
                )
                """,
            )
            _rebuild(
                "currencies",
                "code",
                """
                CREATE TABLE currencies (
                    code TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    flag TEXT NOT NULL,
                    name_fa TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    rate_toman REAL NOT NULL,
                    profile_id TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (code, profile_id)
                )
                """,
            )
            # Starter categories, accounts and cards share ids across profiles
            # ("expense_category:groceries" exists in each), so the id alone cannot
            # be the key - that was why a second profile came up with no categories.
            _rebuild(
                "cms_items",
                "id",
                """
                CREATE TABLE cms_items (
                    id TEXT NOT NULL,
                    group_type TEXT NOT NULL,
                    code TEXT NOT NULL,
                    name_fa TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    icon TEXT DEFAULT '',
                    color TEXT DEFAULT '#6366F1',
                    sort_order INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL,
                    card_number TEXT DEFAULT '',
                    iban TEXT DEFAULT '',
                    account_number TEXT DEFAULT '',
                    card_holder TEXT DEFAULT '',
                    bank_name TEXT DEFAULT '',
                    profile_id TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (id, profile_id)
                )
                """,
            )
            conn.commit()

        # Order matters: the first profile (and the profile_id columns) must exist
        # before anything is seeded, or sample data would be written with no owner
        # and never appear in any profile.
        self._migrate_to_profiles()
        self._seed_defaults_if_needed()
        self.sync_cms_to_i18n()

    def _migrate_transaction_types(self, cur: sqlite3.Cursor) -> None:
        """
        Databases created before micro-transactions existed carry a
        CHECK(tx_type IN ('expense','income')) constraint, which rejects the new
        'micro' type. SQLite cannot alter a CHECK, so rebuild the table (data-preserving).
        """
        row = cur.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='transactions'"
        ).fetchone()
        if not row or not row[0]:
            return
        ddl = row[0]
        if "micro" in ddl:
            return

        cur.execute("ALTER TABLE transactions RENAME TO transactions_legacy")
        cur.execute(
            """
            CREATE TABLE transactions (
                id TEXT PRIMARY KEY,
                tx_type TEXT NOT NULL CHECK(tx_type IN ('expense', 'income', 'micro')),
                title TEXT NOT NULL,
                amount_toman REAL NOT NULL,
                category TEXT NOT NULL,
                account TEXT NOT NULL DEFAULT 'main_card',
                merchant TEXT DEFAULT '',
                iso_date TEXT NOT NULL,
                jalali_date TEXT NOT NULL,
                necessity TEXT NOT NULL DEFAULT 'essential',
                tags TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            INSERT INTO transactions (
                id, tx_type, title, amount_toman, category, account,
                merchant, iso_date, jalali_date, necessity, tags, notes, created_at
            )
            SELECT
                id, tx_type, title, amount_toman, category, account,
                merchant, iso_date, jalali_date, necessity, tags, notes, created_at
            FROM transactions_legacy
            """
        )
        cur.execute("DROP TABLE transactions_legacy")

    # --- Profiles ---------------------------------------------------------
    def _migrate_to_profiles(self) -> None:
        """Give every existing row a profile, once.

        An installation written before profiles existed has one set of books and
        no profile_id columns. Those rows become the first profile - untouched,
        with the same ids - so opening the new build loses nothing. The columns
        are added even when the tables are empty, so fresh installs follow the
        same code path afterwards.
        """
        with self._connect() as conn:
            cur = conn.cursor()
            for table in ("transactions", "goals", "cms_items", "currencies"):
                cols = {row["name"] for row in cur.execute(f"PRAGMA table_info({table})").fetchall()}
                if "profile_id" not in cols:
                    cur.execute(f"ALTER TABLE {table} ADD COLUMN profile_id TEXT NOT NULL DEFAULT ''")
            settings_cols = {row["name"] for row in cur.execute("PRAGMA table_info(settings)").fetchall()}
            if "profile_id" not in settings_cols:
                cur.execute("ALTER TABLE settings ADD COLUMN profile_id TEXT NOT NULL DEFAULT ''")

            cur.execute("SELECT COUNT(*) AS cnt FROM profiles")
            if cur.fetchone()["cnt"] == 0:
                profile_id = f"pf-{uuid.uuid4().hex[:10]}"
                now = datetime.now().isoformat()
                cur.execute(
                    "INSERT INTO profiles (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?)",
                    (profile_id, "", "classic", 0, now),
                )
            else:
                row = cur.execute("SELECT id FROM profiles ORDER BY sort_order ASC LIMIT 1").fetchone()
                profile_id = row["id"]

            # Adopt every unowned row.
            for table in ("transactions", "goals", "cms_items", "currencies"):
                cur.execute(f"UPDATE {table} SET profile_id = ? WHERE profile_id = ''", (profile_id,))
            # Settings are trickier: the global ones stay global (profile_id = ''),
            # everything else belongs to the first profile.
            placeholders = ", ".join("?" for _ in GLOBAL_SETTINGS)
            cur.execute(
                f"UPDATE settings SET profile_id = ? WHERE profile_id = '' AND key NOT IN ({placeholders})",
                (profile_id, *sorted(GLOBAL_SETTINGS)),
            )

            cur.execute(
                "INSERT OR IGNORE INTO settings (key, value, profile_id) VALUES ('active_profile_id', ?, '')",
                (profile_id,),
            )
            # Any row inserted before this migration is the active profile.
            active = cur.execute(
                "SELECT value FROM settings WHERE key = 'active_profile_id' AND profile_id = ''"
            ).fetchone()
            if not active or not active["value"]:
                cur.execute(
                    "INSERT INTO settings (key, value, profile_id) VALUES ('active_profile_id', ?, '') "
                    "ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value",
                    (profile_id,),
                )
            conn.commit()

    def _active_profile_id(self) -> str:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT value FROM settings WHERE key = 'active_profile_id' AND profile_id = ''"
            ).fetchone()
            if row and row["value"]:
                return row["value"]
            first = conn.execute("SELECT id FROM profiles ORDER BY sort_order ASC LIMIT 1").fetchone()
            return first["id"] if first else ""

    def _profile_display_name(self, name: str) -> str:
        """The name to show. A blank name is the starter profile, as on iOS."""
        return (name or "").strip() or DEFAULT_PROFILE_NAME_EN

    def list_profiles(self) -> List[Dict[str, Any]]:
        active = self._active_profile_id()
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM profiles ORDER BY sort_order ASC, created_at ASC").fetchall()
            result = []
            for row in rows:
                item = dict(row)
                item["display_name"] = self._profile_display_name(item.get("name"))
                item["active"] = item["id"] == active
                item["transactions"] = conn.execute(
                    "SELECT COUNT(*) AS cnt FROM transactions WHERE profile_id = ?", (item["id"],)
                ).fetchone()["cnt"]
                item["goals"] = conn.execute(
                    "SELECT COUNT(*) AS cnt FROM goals WHERE profile_id = ?", (item["id"],)
                ).fetchone()["cnt"]
                result.append(item)
            return result

    def get_active_profile(self) -> Dict[str, Any]:
        profile_id = self._active_profile_id()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM profiles WHERE id = ?", (profile_id,)).fetchone()
        if row:
            profile = dict(row)
        else:
            profile = {"id": profile_id, "name": "", "color": "classic", "sort_order": 0}
        profile["display_name"] = self._profile_display_name(profile.get("name"))
        return profile

    def set_active_profile(self, profile_id: str) -> bool:
        with self._connect() as conn:
            exists = conn.execute("SELECT 1 FROM profiles WHERE id = ?", (profile_id,)).fetchone()
            if not exists:
                return False
            conn.execute(
                "INSERT INTO settings (key, value, profile_id) VALUES ('active_profile_id', ?, '') "
                "ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value",
                (profile_id,),
            )
            conn.commit()
        self.sync_cms_to_i18n()
        return True

    def create_profile(self, name: str, color: str = "classic", activate: bool = True) -> Dict[str, Any]:
        """A new profile starts with its own starter categories and currencies.

        It does not inherit the other profile's custom data: two sets of books
        that share nothing are the entire point, and copying would make "college"
        silently inherit "work" reminders and accounts.
        """
        profile_id = f"pf-{uuid.uuid4().hex[:10]}"
        now = datetime.now().isoformat()
        with self._connect() as conn:
            cur = conn.cursor()
            order = cur.execute("SELECT COALESCE(MAX(sort_order), -1) + 1 AS nxt FROM profiles").fetchone()["nxt"]
            cur.execute(
                "INSERT INTO profiles (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?)",
                (profile_id, (name or "").strip()[:40], color or "classic", order, now),
            )
            self._insert_default_cms_items(conn, profile_id)
            # The new profile needs its own budget and dashboard defaults; without
            # them the dashboard would read blank until something was saved.
            for key, value in self._profile_defaults().items():
                if key in GLOBAL_SETTINGS:
                    continue
                cur.execute(
                    "INSERT OR IGNORE INTO settings (key, value, profile_id) VALUES (?, ?, ?)",
                    (key, value, profile_id),
                )
            for c in DEFAULT_CURRENCIES:
                cur.execute(
                    "INSERT INTO currencies (code, symbol, flag, name_fa, name_en, rate_toman, profile_id) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (c["code"], c["symbol"], c["flag"], c["fa"], c["en"], c["rate_toman"], profile_id),
                )
            conn.commit()
        if activate:
            self.set_active_profile(profile_id)
        return {"id": profile_id, "name": (name or "").strip()[:40], "color": color or "classic"}

    def rename_profile(self, profile_id: str, name: str) -> bool:
        with self._connect() as conn:
            changed = conn.execute(
                "UPDATE profiles SET name = ? WHERE id = ?", ((name or "").strip()[:40], profile_id)
            ).rowcount
            conn.commit()
            return changed > 0

    def set_profile_color(self, profile_id: str, color: str) -> bool:
        with self._connect() as conn:
            changed = conn.execute(
                "UPDATE profiles SET color = ? WHERE id = ?", (color or "classic", profile_id)
            ).rowcount
            conn.commit()
            return changed > 0

    def delete_profile(self, profile_id: str) -> Dict[str, Any]:
        """Erase one profile and everything in it. The last profile is never removed."""
        with self._connect() as conn:
            count = conn.execute("SELECT COUNT(*) AS cnt FROM profiles").fetchone()["cnt"]
            if count <= 1:
                return {"ok": False, "reason": "last_profile"}
            if not conn.execute("SELECT 1 FROM profiles WHERE id = ?", (profile_id,)).fetchone():
                return {"ok": False, "reason": "missing"}
            cur = conn.cursor()
            cur.execute(
                "DELETE FROM goal_entries WHERE goal_id IN (SELECT id FROM goals WHERE profile_id = ?)",
                (profile_id,),
            )
            for table in ("transactions", "goals", "cms_items", "currencies"):
                cur.execute(f"DELETE FROM {table} WHERE profile_id = ?", (profile_id,))
            cur.execute("DELETE FROM settings WHERE profile_id = ?", (profile_id,))
            cur.execute("DELETE FROM profiles WHERE id = ?", (profile_id,))
            conn.commit()
            remaining = cur.execute("SELECT id FROM profiles ORDER BY sort_order ASC LIMIT 1").fetchone()
            active = remaining["id"] if remaining else ""
            cur.execute(
                "INSERT INTO settings (key, value, profile_id) VALUES ('active_profile_id', ?, '') "
                "ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value",
                (active,),
            )
            conn.commit()
        self.sync_cms_to_i18n()
        return {"ok": True, "active": active}

    def profile_setting(self, key: str, default: str = "") -> str:
        """Read a setting for the active profile, falling back to its global value."""
        profile_id = self._active_profile_id()
        with self._connect() as conn:
            row = conn.execute(
                "SELECT value FROM settings WHERE key = ? AND profile_id = ?", (key, profile_id)
            ).fetchone()
            if row:
                return row["value"]
            row = conn.execute(
                "SELECT value FROM settings WHERE key = ? AND profile_id = ''", (key,)
            ).fetchone()
            return row["value"] if row else default

    def set_profile_setting(self, key: str, value: Any) -> None:
        """Write a setting into the bucket that owns it.

        Install-level keys stay global; everything else is written for the active
        profile only, so two profiles can hold different budgets and colours.
        """
        bucket = "" if key in GLOBAL_SETTINGS else self._active_profile_id()
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO settings (key, value, profile_id) VALUES (?, ?, ?) "
                "ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value",
                (key, str(value), bucket),
            )
            conn.commit()

    # --- Motivation answers -------------------------------------------------
    def get_motivation_answers(self) -> Dict[str, Any]:
        """The four answers for the open profile, or an empty dict."""
        raw = self.profile_setting("motivation_answers", "")
        if not raw:
            return {}
        try:
            parsed = json.loads(raw)
        except (ValueError, TypeError):
            return {}
        return parsed if isinstance(parsed, dict) else {}

    def set_motivation_answers(self, answers: Dict[str, Any]) -> None:
        self.set_profile_setting("motivation_answers", json.dumps(answers or {}, ensure_ascii=False))

    def reset_motivation(self) -> None:
        """Turn the whole feature off: the answers go, the ledger stays."""
        self.set_profile_setting("motivation_answers", "")

    def _profile_defaults(self) -> Dict[str, str]:
        """The starter settings, shared by the first-run seeder and new profiles."""
        return {
            "language": "fa",
            "theme": "dark",
            "font_choice": "vazir_nazanin",
            "monthly_budget_toman": "25000000",
            "dashboard_goal_id": "all",
            "dash_show_kpis": "1",
            "dash_show_budget": "1",
            "dash_show_charts": "1",
            "dash_show_recent": "1",
            "dash_recent_limit": "8",
            "last_data_update": f"{today_jalali_str()} ({today_iso_str()})",
            "seeded_demo": "0",
            "seeded_cms": "0",
        }

    def _seed_defaults_if_needed(self) -> None:
        with self._connect() as conn:
            cur = conn.cursor()
            defaults = self._profile_defaults()
            owner = self._active_profile_id()
            for k, v in defaults.items():
                # Same bucketing as set_profile_setting: install-level keys are
                # global, the rest belong to a profile. Writing them all globally
                # would make _migrate_to_profiles move them again on every open,
                # rewriting the encrypted file just for opening it.
                bucket = "" if k in GLOBAL_SETTINGS else owner
                cur.execute(
                    "INSERT OR IGNORE INTO settings (key, value, profile_id) VALUES (?, ?, ?)",
                    (k, v, bucket),
                )

            cur.execute("SELECT COUNT(*) as cnt FROM currencies WHERE profile_id = ?", (owner,))
            if cur.fetchone()["cnt"] == 0:
                for c in DEFAULT_CURRENCIES:
                    cur.execute(
                        """
                        INSERT INTO currencies (code, symbol, flag, name_fa, name_en, rate_toman, profile_id)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (c["code"], c["symbol"], c["flag"], c["fa"], c["en"], c["rate_toman"], owner),
                    )

            cur.execute("SELECT COUNT(*) as cnt FROM cms_items WHERE profile_id = ?", (owner,))
            if cur.fetchone()["cnt"] == 0:
                # Each profile carries its own starter categories and accounts.
                self._insert_default_cms_items(conn, owner)
            cur.execute("SELECT value FROM settings WHERE key = 'seeded_cms' AND profile_id = ''")
            cms_row = cur.fetchone()
            if not cms_row:
                cur.execute("INSERT INTO settings (key, value, profile_id) VALUES ('seeded_cms', '1', '')")
            elif cms_row["value"] != "1":
                cur.execute("UPDATE settings SET value = '1' WHERE key = 'seeded_cms' AND profile_id = ''")

            cur.execute("SELECT value FROM settings WHERE key = 'seeded_demo' AND profile_id = ''")
            row = cur.fetchone()
            if row and row["value"] == "0":
                cur.execute("SELECT COUNT(*) as cnt FROM transactions")
                if cur.fetchone()["cnt"] == 0:
                    self._insert_sample_transactions(conn)
                cur.execute("SELECT COUNT(*) as cnt FROM goals")
                if cur.fetchone()["cnt"] == 0:
                    self._insert_sample_goals(conn)
                cur.execute("UPDATE settings SET value = '1' WHERE key = 'seeded_demo' AND profile_id = ''")
            conn.commit()

    def _insert_default_cms_items(self, conn: sqlite3.Connection, profile_id: Optional[str] = None) -> None:
        cur = conn.cursor()
        now_iso = datetime.now().isoformat()
        order_idx = 0
        owner = profile_id if profile_id is not None else self._active_profile_id()

        def _insert_row(gtype: str, code: str, fa: str, en: str, icon: str, color: str):
            nonlocal order_idx
            order_idx += 1
            item_id = f"{gtype}:{code}"
            cur.execute(
                """
                INSERT OR IGNORE INTO cms_items (
                    id, group_type, code, name_fa, name_en, icon, color, sort_order, created_at, profile_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (item_id, gtype, code, fa, en, icon, color, order_idx, now_iso, owner),
            )

        for c in DEFAULT_CATEGORIES:
            gtype = category_group_for_type(c["type"])
            _insert_row(gtype, c["id"], c["fa"], c["en"], c.get("icon", ""), c.get("color", "#6366F1"))

        for a in DEFAULT_ACCOUNTS:
            _insert_row("account", a["id"], a["fa"], a["en"], a.get("icon", ""), a.get("color", "#6366F1"))

        for n in DEFAULT_NECESSITY_LEVELS:
            _insert_row("necessity", n["id"], n["fa"], n["en"], n.get("icon", ""), n.get("color", "#10B981"))

        for m in DEFAULT_MERCHANTS:
            _insert_row("merchant", m["id"], m["fa"], m["en"], m.get("icon", ""), m.get("color", "#3B82F6"))

        for t in DEFAULT_TAGS:
            _insert_row("tag", t["id"], t["fa"], t["en"], t.get("icon", ""), t.get("color", "#8B5CF6"))

        for qt in DEFAULT_QUICK_TITLES:
            _insert_row("quick_title", qt["id"], qt["fa"], qt["en"], qt.get("icon", ""), qt.get("color", "#10B981"))

    # --- CMS Items CRUD ---
    def list_cms_items(self, group_type: Optional[str] = None, profile_id: Optional[str] = None) -> List[Dict[str, Any]]:
        query = "SELECT * FROM cms_items WHERE profile_id = ?"
        params: List[Any] = [profile_id or self._active_profile_id()]
        if group_type and group_type != "all":
            query += " AND group_type = ?"
            params.append(group_type)
        query += " ORDER BY sort_order ASC, created_at ASC"
        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
            return [dict(r) for r in rows]

    def sync_cms_to_i18n(self) -> None:
        all_items = self.list_cms_items()
        sync_cms_lists(all_items)

    def save_cms_item(self, data: Dict[str, Any]) -> str:
        group_type = (data.get("group_type") or "expense_category").strip()
        name_fa = (data.get("name_fa") or data.get("fa") or "").strip()
        name_en = (data.get("name_en") or data.get("en") or "").strip() or name_fa
        if not name_fa:
            name_fa = name_en
        icon = (data.get("icon") or "").strip()
        color = (data.get("color") or "#6366F1").strip()

        raw_code = (data.get("code") or "").strip()
        if not raw_code:
            slug = re.sub(r"[^a-zA-Z0-9_]+", "_", name_en.lower()).strip("_")
            if not slug or len(slug) < 2:
                slug = f"custom_{uuid.uuid4().hex[:8]}"
            raw_code = slug

        item_id = data.get("id") or f"{group_type}:{raw_code}"
        now_iso = data.get("created_at") or datetime.now().isoformat()

        owner = self._active_profile_id()
        with self._connect() as conn:
            # The same code can exist in two profiles (both start with the starter
            # categories), so an item is identified by its profile as well as its id.
            existing = conn.execute(
                "SELECT * FROM cms_items WHERE id = ? AND profile_id = ?", (item_id, owner)
            ).fetchone()
            if existing:
                sort_order = existing["sort_order"]
            else:
                max_row = conn.execute(
                    "SELECT COALESCE(MAX(sort_order), 0) as m FROM cms_items WHERE profile_id = ?", (owner,)
                ).fetchone()
                sort_order = int(max_row["m"]) + 1

            conn.execute(
                """
                INSERT OR REPLACE INTO cms_items (
                    id, group_type, code, name_fa, name_en, icon, color, sort_order, created_at, profile_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (item_id, group_type, raw_code, name_fa, name_en, icon, color, sort_order, now_iso, owner),
            )
            fields = ("card_number", "iban", "account_number", "card_holder", "bank_name")
            for field in fields:
                value = str(data[field] if field in data else (existing[field] if existing else "") or "").strip()
                conn.execute(
                    f"UPDATE cms_items SET {field} = ? WHERE id = ? AND profile_id = ?", (value, item_id, owner)
                )
            conn.commit()

        self.sync_cms_to_i18n()
        return item_id

    def save_bank_card(self, data: Dict[str, Any]) -> str:
        from .bank_cards import normalize_card
        payload = normalize_card(data)
        payload.update(group_type="account", icon="💳")
        payload["code"] = data.get("code") or f"card_{uuid.uuid4().hex}"
        return self.save_cms_item(payload)

    def delete_cms_item(self, item_id: str) -> None:
        owner = self._active_profile_id()
        with self._connect() as conn:
            item = conn.execute(
                "SELECT * FROM cms_items WHERE id = ? AND profile_id = ?", (item_id, owner)
            ).fetchone()
            if item and item["group_type"] == "account" and conn.execute(
                "SELECT 1 FROM transactions WHERE account = ? AND profile_id = ? LIMIT 1", (item["code"], owner)
            ).fetchone():
                raise ValueError("card_in_use")
            conn.execute("DELETE FROM cms_items WHERE id = ? AND profile_id = ?", (item_id, owner))
            conn.commit()
        self.sync_cms_to_i18n()

    def reset_default_cms_items(self) -> None:
        with self._connect() as conn:
            self._insert_default_cms_items(conn)
            conn.commit()
        self.sync_cms_to_i18n()

    def _insert_sample_goals(self, conn: sqlite3.Connection) -> None:
        today = date.today()
        jy, jm, jd = gregorian_to_jalali(today.year, today.month, today.day)
        jal_str = f"{jy:04d}/{jm:02d}/{jd:02d}"
        iso_str = today.isoformat()
        now_iso = datetime.now().isoformat()

        g1_id = str(uuid.uuid4())
        g2_id = str(uuid.uuid4())
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO goals (id, title, icon, color, target_toman, deadline, notes, created_at, profile_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                g1_id,
                "پروژه خرید لپ‌تاپ / ارتقای سیستم",
                "💻",
                "#6366F1",
                65000000.0,
                "1405/10/01",
                "پس‌انداز هدفمند برای خرید لپ‌تاپ جدید کاری",
                now_iso,
                self._active_profile_id(),
            ),
        )
        cur.execute(
            """
            INSERT INTO goal_entries (id, goal_id, title, amount_toman, iso_date, jalali_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                g1_id,
                "پس‌انداز مرحله اول از حقوق",
                18000000.0,
                iso_str,
                jal_str,
                "انتقال به کارت پس‌انداز",
                now_iso,
            ),
        )
        cur.execute(
            """
            INSERT INTO goal_entries (id, goal_id, title, amount_toman, iso_date, jalali_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                g1_id,
                "درآمد پروژه فریلنسری",
                14500000.0,
                iso_str,
                jal_str,
                "اختصاص کل دریافتی پروژه به هدف لپ‌تاپ",
                now_iso,
            ),
        )

        cur.execute(
            """
            INSERT INTO goals (id, title, icon, color, target_toman, deadline, notes, created_at, profile_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                g2_id,
                "بودجه سفر و تعطیلات",
                "✈️",
                "#10B981",
                25000000.0,
                "1405/09/15",
                "هزینه بلیط، اقامت و گشت‌وگذار",
                now_iso,
                self._active_profile_id(),
            ),
        )
        cur.execute(
            """
            INSERT INTO goal_entries (id, goal_id, title, amount_toman, iso_date, jalali_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                g2_id,
                "واریز اولیه صندوق سفر",
                9500000.0,
                iso_str,
                jal_str,
                "",
                now_iso,
            ),
        )

    def _insert_sample_transactions(self, conn: sqlite3.Connection) -> None:
        today = date.today()

        def make_dates(days_ago: int):
            d = today - timedelta(days=days_ago)
            jy, jm, jd = gregorian_to_jalali(d.year, d.month, d.day)
            return d.isoformat(), f"{jy:04d}/{jm:02d}/{jd:02d}"

        samples = [
            {
                "tx_type": "income",
                "title": "حقوق و دستمزد ماهانه",
                "amount_toman": 38000000,
                "category": "salary",
                "account": "main_card",
                "merchant": "شرکت فناوری پارس",
                "days_ago": 12,
                "necessity": "essential",
                "tags": "حقوق, ماهانه",
                "notes": "واریز حقوق پایه و مزایای ماه جاری",
            },
            {
                "tx_type": "income",
                "title": "پروژه طراحی رابط کاربری و توسعه وب",
                "amount_toman": 14500000,
                "category": "freelance",
                "account": "savings_card",
                "merchant": "کارفرمای خصوصی",
                "days_ago": 7,
                "necessity": "savings",
                "tags": "فریلنسری, پروژه",
                "notes": "تسویه مرحله دوم پروژه نرم‌افزاری",
            },
            {
                "tx_type": "expense",
                "title": "خرید هفتگی سوپرمارکت و پروتئین",
                "amount_toman": 2850000,
                "category": "groceries",
                "account": "main_card",
                "merchant": "هایپراستار / کوروش",
                "days_ago": 6,
                "necessity": "essential",
                "tags": "خوراک, خانه",
                "notes": "لبنیات، مرغ، میوه، برنج و اقلام مصرفی منزل",
            },
            {
                "tx_type": "expense",
                "title": "اجاره خانه و شارژ ساختمان",
                "amount_toman": 9500000,
                "category": "housing_bills",
                "account": "main_card",
                "merchant": "صاحب‌خانه و مدیریت ساختمان",
                "days_ago": 10,
                "necessity": "essential",
                "tags": "اجاره, قبوض",
                "notes": "پرداخت اجاره ماهانه + شارژ و قبض برق و گاز",
            },
            {
                "tx_type": "expense",
                "title": "کافه و شام با دوستان",
                "amount_toman": 980000,
                "category": "restaurant",
                "account": "main_card",
                "merchant": "کافه رستوران لمیز",
                "days_ago": 4,
                "necessity": "optional",
                "tags": "کافه, دورهمی",
                "notes": "پیتزا، قهوه و دسر",
            },
            {
                "tx_type": "expense",
                "title": "خرید هدفون بی‌سیم و جانبی موبایل",
                "amount_toman": 3400000,
                "category": "shopping",
                "account": "main_card",
                "merchant": "دیجی‌کالا",
                "days_ago": 3,
                "necessity": "optional",
                "tags": "گجت, دیجیتال",
                "notes": "همراه با گارانتی ۱۸ ماهه شرکتی",
            },
            {
                "tx_type": "expense",
                "title": "سفرهای درون‌شهری اسنپ و بنزین",
                "amount_toman": 720000,
                "category": "transport",
                "account": "cash_wallet",
                "merchant": "اسنپ / پمپ بنزین",
                "days_ago": 2,
                "necessity": "essential",
                "tags": "رفت‌وآمد, خودرو",
                "notes": "هزینه تردد هفتگی و سوخت",
            },
            {
                "tx_type": "micro",
                "title": "رفت‌وآمد روزانه (مترو و اتوبوس)",
                "amount_toman": 18000,
                "category": "micro_commute",
                "account": "cash_wallet",
                "merchant": "مترو و اتوبوسرانی",
                "days_ago": 1,
                "necessity": "essential",
                "tags": "رفت‌وآمد, روزانه",
                "notes": "کرایه رفت و برگشت محل کار",
            },
            {
                "tx_type": "micro",
                "title": "قهوه و میان‌وعده روزانه",
                "amount_toman": 45000,
                "category": "micro_coffee",
                "account": "cash_wallet",
                "merchant": "کافه محل",
                "days_ago": 0,
                "necessity": "optional",
                "tags": "قهوه, روزانه",
                "notes": "قهوه صبحگاهی و میان‌وعده",
            },
            {
                "tx_type": "expense",
                "title": "تمدید اینترنت فیبر نوری و اشتراک‌ها",
                "amount_toman": 640000,
                "category": "entertainment",
                "account": "main_card",
                "merchant": "مخابرات / فیلیمو",
                "days_ago": 1,
                "necessity": "essential",
                "tags": "اینترنت, اشتراک",
                "notes": "بسته سه ماهه اینترنت پرسرعت",
            },
            {
                "tx_type": "income",
                "title": "سود ماهانه صندوق درآمد ثابت",
                "amount_toman": 2150000,
                "category": "investment",
                "account": "savings_card",
                "merchant": "کارگزاری مفید",
                "days_ago": 0,
                "necessity": "savings",
                "tags": "سود, بورس",
                "notes": "واریز سود ماهانه صندوق سرمایه‌گذاری",
            },
        ]

        cur = conn.cursor()
        for item in samples:
            iso_d, jal_d = make_dates(item["days_ago"])
            cur.execute(
                """
                INSERT INTO transactions (
                    id, tx_type, title, amount_toman, category, account,
                    merchant, iso_date, jalali_date, necessity, tags, notes, created_at, profile_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    item["tx_type"],
                    item["title"],
                    float(item["amount_toman"]),
                    item["category"],
                    item["account"],
                    item["merchant"],
                    iso_d,
                    jal_d,
                    item["necessity"],
                    item["tags"],
                    item["notes"],
                    datetime.now().isoformat(),
                    self._active_profile_id(),
                ),
            )

    def reset_demo_transactions(self) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM transactions WHERE profile_id = ?", (self._active_profile_id(),))
            conn.execute("DELETE FROM goal_entries")
            conn.execute("DELETE FROM goals")
            self._insert_sample_transactions(conn)
            self._insert_sample_goals(conn)
            conn.commit()
        self.set_setting("last_data_update", f"{today_jalali_str()} ({today_iso_str()}) - {datetime.now().strftime('%H:%M')}")

    def clear_all_transactions(self) -> None:
        """Erase the open profile's books - not every profile's.

        "Clear all data" on a profile must mean that profile: wiping a sibling's
        ledger because it shares a database file would be indefensible.
        """
        owner = self._active_profile_id()
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM goal_entries WHERE goal_id IN (SELECT id FROM goals WHERE profile_id = ?)", (owner,)
            )
            conn.execute("DELETE FROM transactions WHERE profile_id = ?", (owner,))
            conn.execute("DELETE FROM goals WHERE profile_id = ?", (owner,))
            conn.commit()

    def update_and_sync_all_data(self, shift_dates_to_today: bool = True) -> Dict[str, Any]:
        """
        Dynamically synchronize all dates, transactions, goal entries, and CMS data:
        - Normalizes all iso_date <-> jalali_date pairs.
        - If shift_dates_to_today is True and existing transactions are older than today,
          shifts the transaction dates forward by the delta so the latest transaction aligns
          with today's dynamic date.
        - Updates 'last_data_update' setting with the current dynamic Jalali & Gregorian timestamp.
        """
        today = date.today()
        today_iso = today.isoformat()
        today_jal = today_jalali_str()
        updated_count = 0

        # Only this profile's rows: with profiles on the same install, syncing
        # every row would shift the dates of every other person's ledger.
        profile_id = self._active_profile_id()

        with self._connect() as conn:
            cur = conn.cursor()
            rows = cur.execute(
                "SELECT id, iso_date, jalali_date FROM transactions WHERE profile_id = ?",
                (profile_id,),
            ).fetchall()
            delta_days = 0
            if shift_dates_to_today and rows:
                parsed_dates = []
                for r in rows:
                    iso_d, _ = jalali_or_iso_to_iso(r["iso_date"] or r["jalali_date"] or "")
                    try:
                        parsed_dates.append(date.fromisoformat(iso_d))
                    except ValueError:
                        pass
                if parsed_dates:
                    max_date = max(parsed_dates)
                    if max_date < today:
                        delta_days = (today - max_date).days

            for r in rows:
                iso_d, jal_d = jalali_or_iso_to_iso(r["iso_date"] or r["jalali_date"] or "")
                if delta_days > 0:
                    try:
                        d_obj = date.fromisoformat(iso_d) + timedelta(days=delta_days)
                        jy, jm, jd = gregorian_to_jalali(d_obj.year, d_obj.month, d_obj.day)
                        iso_d = d_obj.isoformat()
                        jal_d = f"{jy:04d}/{jm:02d}/{jd:02d}"
                    except ValueError:
                        pass
                cur.execute(
                    "UPDATE transactions SET iso_date = ?, jalali_date = ? WHERE id = ?",
                    (iso_d, jal_d, r["id"]),
                )
                updated_count += 1

            g_rows = cur.execute(
                "SELECT e.id, e.iso_date, e.jalali_date FROM goal_entries e "
                "JOIN goals g ON g.id = e.goal_id WHERE g.profile_id = ?",
                (profile_id,),
            ).fetchall()
            for gr in g_rows:
                iso_d, jal_d = jalali_or_iso_to_iso(gr["iso_date"] or gr["jalali_date"] or "")
                if delta_days > 0:
                    try:
                        d_obj = date.fromisoformat(iso_d) + timedelta(days=delta_days)
                        jy, jm, jd = gregorian_to_jalali(d_obj.year, d_obj.month, d_obj.day)
                        iso_d = d_obj.isoformat()
                        jal_d = f"{jy:04d}/{jm:02d}/{jd:02d}"
                    except ValueError:
                        pass
                cur.execute(
                    "UPDATE goal_entries SET iso_date = ?, jalali_date = ? WHERE id = ?",
                    (iso_d, jal_d, gr["id"]),
                )

            conn.commit()

        self.sync_cms_to_i18n()
        stamp = f"{today_jal} ({today_iso}) - {datetime.now().strftime('%H:%M:%S')}"
        self.set_setting("last_data_update", stamp)
        return {
            "updated_transactions": updated_count,
            "today_jalali": today_jal,
            "today_iso": today_iso,
            "timestamp": stamp,
        }

    # --- Settings & Dashboard Customization ---
    def get_setting(self, key: str, default: str = "") -> str:
        """Read a setting, profile-aware.

        Per-profile keys answer for the open profile and fall back to whatever the
        install had before profiles existed; install-level keys are global.
        """
        return self.profile_setting(key, default)

    def set_setting(self, key: str, value: str) -> None:
        self.set_profile_setting(key, value)

    def get_dashboard_config(self) -> Dict[str, Any]:
        limit_str = self.get_setting("dash_recent_limit", "8")
        try:
            recent_limit = max(int(limit_str), 1)
        except ValueError:
            recent_limit = 8
        return {
            "dashboard_goal_id": self.get_setting("dashboard_goal_id", "all") or "all",
            "show_kpis": self.get_setting("dash_show_kpis", "1") != "0",
            "show_budget": self.get_setting("dash_show_budget", "1") != "0",
            "show_charts": self.get_setting("dash_show_charts", "1") != "0",
            "show_recent": self.get_setting("dash_show_recent", "1") != "0",
            "recent_limit": recent_limit,
        }

    def set_dashboard_config(self, config: Dict[str, Any]) -> None:
        if "dashboard_goal_id" in config:
            self.set_setting("dashboard_goal_id", str(config["dashboard_goal_id"] or "all"))
        if "show_kpis" in config:
            self.set_setting("dash_show_kpis", "1" if config["show_kpis"] else "0")
        if "show_budget" in config:
            self.set_setting("dash_show_budget", "1" if config["show_budget"] else "0")
        if "show_charts" in config:
            self.set_setting("dash_show_charts", "1" if config["show_charts"] else "0")
        if "show_recent" in config:
            self.set_setting("dash_show_recent", "1" if config["show_recent"] else "0")
        if "recent_limit" in config:
            self.set_setting("dash_recent_limit", str(int(config["recent_limit"])))

    # --- Goals & Projects CRUD ---
    def list_goals(self) -> List[Dict[str, Any]]:
        owner = self._active_profile_id()
        with self._connect() as conn:
            g_rows = conn.execute(
                "SELECT * FROM goals WHERE profile_id = ? ORDER BY created_at DESC", (owner,)
            ).fetchall()
            goals: List[Dict[str, Any]] = []
            for g in g_rows:
                gd = dict(g)
                e_rows = conn.execute(
                    "SELECT * FROM goal_entries WHERE goal_id = ? ORDER BY created_at DESC",
                    (gd["id"],),
                ).fetchall()
                gd["entries"] = [dict(e) for e in e_rows]
                goals.append(gd)
            return goals

    def save_goal(self, data: Dict[str, Any]) -> str:
        goal_id = data.get("id") or str(uuid.uuid4())
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO goals (
                    id, title, icon, color, target_toman, deadline, notes, created_at, profile_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    goal_id,
                    data.get("title", "").strip(),
                    data.get("icon", "🎯"),
                    data.get("color", "#6366F1"),
                    float(data.get("target_toman", 0)),
                    data.get("deadline", "").strip(),
                    data.get("notes", "").strip(),
                    data.get("created_at") or datetime.now().isoformat(),
                    self._active_profile_id(),
                ),
            )
            conn.commit()
        return goal_id

    def delete_goal(self, goal_id: str) -> None:
        owner = self._active_profile_id()
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM goal_entries WHERE goal_id = ? AND goal_id IN (SELECT id FROM goals WHERE profile_id = ?)",
                (goal_id, owner),
            )
            conn.execute("DELETE FROM goals WHERE id = ? AND profile_id = ?", (goal_id, owner))
            conn.commit()
        if self.get_setting("dashboard_goal_id", "all") == goal_id:
            self.set_setting("dashboard_goal_id", "all")

    def add_goal_entry(self, goal_id: str, data: Dict[str, Any]) -> str:
        entry_id = data.get("id") or str(uuid.uuid4())
        raw_date = data.get("date") or data.get("jalali_date") or data.get("iso_date") or ""
        iso_date, jalali_date = jalali_or_iso_to_iso(raw_date)
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO goal_entries (
                    id, goal_id, title, amount_toman, iso_date, jalali_date, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry_id,
                    goal_id,
                    data.get("title", "").strip(),
                    float(data.get("amount_toman", 0)),
                    iso_date,
                    jalali_date,
                    data.get("notes", "").strip(),
                    data.get("created_at") or datetime.now().isoformat(),
                ),
            )
            conn.commit()
        return entry_id

    def delete_goal_entry(self, entry_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM goal_entries WHERE id = ?", (entry_id,))
            conn.commit()

    # --- Transactions CRUD ---
    def add_transaction(self, data: Dict[str, Any]) -> str:
        tx_id = data.get("id") or str(uuid.uuid4())
        tx_type = normalize_tx_type(data.get("tx_type"))
        raw_date = data.get("date") or data.get("jalali_date") or data.get("iso_date") or ""
        iso_date, jalali_date = jalali_or_iso_to_iso(raw_date)
        if data.get("iso_date") and data.get("jalali_date"):
            iso_date = data["iso_date"]
            jalali_date = data["jalali_date"]

        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO transactions (
                    id, tx_type, title, amount_toman, category, account,
                    merchant, iso_date, jalali_date, necessity, tags, notes, created_at, profile_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    tx_id,
                    tx_type,
                    data.get("title", "").strip(),
                    float(data.get("amount_toman", 0)),
                    data.get("category") or ("other_micro" if tx_type == "micro" else "other_expense"),
                    data.get("account", "main_card"),
                    data.get("merchant", "").strip(),
                    iso_date,
                    jalali_date,
                    data.get("necessity", "essential"),
                    data.get("tags", "").strip(),
                    data.get("notes", "").strip(),
                    data.get("created_at") or datetime.now().isoformat(),
                    self._active_profile_id(),
                ),
            )
            conn.commit()
        return tx_id

    def update_transaction(self, tx_id: str, data: Dict[str, Any]) -> None:
        data["id"] = tx_id
        self.add_transaction(data)

    def delete_transaction(self, tx_id: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM transactions WHERE id = ? AND profile_id = ?", (tx_id, self._active_profile_id())
            )
            conn.commit()

    def get_transaction(self, tx_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM transactions WHERE id = ? AND profile_id = ?", (tx_id, self._active_profile_id())
            ).fetchone()
            return dict(row) if row else None

    def list_transactions(
        self,
        tx_type: Optional[str] = None,
        category: Optional[str] = None,
        account: Optional[str] = None,
        search: str = "",
        limit: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        query = "SELECT * FROM transactions WHERE profile_id = ?"
        params: List[Any] = [self._active_profile_id()]

        # "expense" also returns micro-transactions (small routine expenses),
        # while "micro" isolates them. None/"all" returns everything.
        if tx_type == "expense":
            query += " AND tx_type IN ('expense', 'micro')"
        elif tx_type and tx_type in ("income", "micro"):
            query += " AND tx_type = ?"
            params.append(tx_type)
        if category and category != "all":
            query += " AND category = ?"
            params.append(category)
        if account and account != "all":
            query += " AND account = ?"
            params.append(account)
        if search.strip():
            s = f"%{search.strip()}%"
            query += " AND (title LIKE ? OR merchant LIKE ? OR notes LIKE ? OR tags LIKE ?)"
            params.extend([s, s, s, s])

        query += " ORDER BY iso_date DESC, created_at DESC"
        if limit:
            query += f" LIMIT {int(limit)}"

        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
            return [dict(r) for r in rows]

    # --- Summary & Analytics ---
    def get_summary(self) -> Dict[str, Any]:
        txs = self.list_transactions()
        # Micro-transactions are routine small expenses, so they belong to the expense totals.
        total_income = sum(t["amount_toman"] for t in txs if t["tx_type"] == "income")
        total_expense = sum(t["amount_toman"] for t in txs if t["tx_type"] != "income")
        net_balance = total_income - total_expense
        savings_rate = ((total_income - total_expense) / total_income * 100.0) if total_income > 0 else 0.0

        goals = self.list_goals()
        goals_total_target = sum(float(g.get("target_toman", 0)) for g in goals)
        goals_total_saved = sum(
            sum(float(e.get("amount_toman", 0)) for e in g.get("entries", []))
            for g in goals
        )

        dash_goal_id = self.get_setting("dashboard_goal_id", "all") or "all"
        selected_goal = next((g for g in goals if g["id"] == dash_goal_id), None)
        if selected_goal:
            active_goal_saved = sum(float(e.get("amount_toman", 0)) for e in selected_goal.get("entries", []))
            active_goal_target = max(float(selected_goal.get("target_toman", 0)), 1.0)
        else:
            active_goal_saved = goals_total_saved
            active_goal_target = max(goals_total_target, 1.0)

        by_category: Dict[str, float] = {}
        for t in txs:
            if t["tx_type"] != "income":
                cat = t["category"]
                by_category[cat] = by_category.get(cat, 0.0) + t["amount_toman"]

        by_necessity: Dict[str, float] = {n["id"]: 0.0 for n in NECESSITY_LEVELS}
        for t in txs:
            if t["tx_type"] != "income":
                nec = t.get("necessity", "essential")
                by_necessity[nec] = by_necessity.get(nec, 0.0) + t["amount_toman"]

        by_account: Dict[str, Dict[str, float]] = {}
        for t in txs:
            acc = t.get("account", "main_card")
            if acc not in by_account:
                by_account[acc] = {"income": 0.0, "expense": 0.0, "balance": 0.0}
            if t["tx_type"] == "income":
                by_account[acc]["income"] += t["amount_toman"]
                by_account[acc]["balance"] += t["amount_toman"]
            else:
                by_account[acc]["expense"] += t["amount_toman"]
                by_account[acc]["balance"] -= t["amount_toman"]

        return {
            "total_income": total_income,
            "total_expense": total_expense,
            "net_balance": net_balance,
            "savings_rate": savings_rate,
            "tx_count": len(txs),
            "monthly_expense": active_goal_saved,
            "budget_limit": active_goal_target,
            "goals_total_target": goals_total_target,
            "goals_total_saved": goals_total_saved,
            "dashboard_goal_id": selected_goal["id"] if selected_goal else "all",
            "selected_goal": selected_goal,
            "goals": goals,
            "today_jalali": today_jalali_str(),
            "today_iso": today_iso_str(),
            "dynamic_date_fa": get_dynamic_today_banner("fa"),
            "dynamic_date_en": get_dynamic_today_banner("en"),
            "last_data_update": self.get_setting("last_data_update", ""),
            "by_category": by_category,
            "by_necessity": by_necessity,
            "by_account": by_account,
        }

    # --- Currencies ---
    def get_currencies(self) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM currencies WHERE profile_id = ? ORDER BY rowid ASC",
                (self._active_profile_id(),),
            ).fetchall()
            return [dict(r) for r in rows]

    def update_currency_rate(self, code: str, rate_toman: float) -> None:
        with self._connect() as conn:
            conn.execute(
                "UPDATE currencies SET rate_toman = ? WHERE code = ? AND profile_id = ?",
                (float(rate_toman), code.upper(), self._active_profile_id()),
            )
            conn.commit()

    def reset_default_currencies(self) -> None:
        owner = self._active_profile_id()
        with self._connect() as conn:
            conn.execute("DELETE FROM currencies WHERE profile_id = ?", (owner,))
            for c in DEFAULT_CURRENCIES:
                conn.execute(
                    """
                    INSERT INTO currencies (code, symbol, flag, name_fa, name_en, rate_toman, profile_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (c["code"], c["symbol"], c["flag"], c["fa"], c["en"], c["rate_toman"], owner),
                )
            conn.commit()

    # --- Export / Import (Compatible between Windows Desktop & iOS Web App) ---
    def export_json_dict(self) -> Dict[str, Any]:
        return {
            "app": "Accounting-Assistant",
            "version": "1.2",
            "exported_at": datetime.now().isoformat(),
            "currency": "TOMAN",
            "settings": {
                "language": self.get_setting("language", "fa"),
                "theme": self.get_setting("theme", "dark"),
                "font_choice": self.get_setting("font_choice", "vazir_nazanin"),
                "dashboard_goal_id": self.get_setting("dashboard_goal_id", "all"),
                "dash_show_kpis": self.get_setting("dash_show_kpis", "1"),
                "dash_show_budget": self.get_setting("dash_show_budget", "1"),
                "dash_show_charts": self.get_setting("dash_show_charts", "1"),
                "dash_show_recent": self.get_setting("dash_show_recent", "1"),
                "dash_recent_limit": self.get_setting("dash_recent_limit", "8"),
            },
            "cms_items": self.list_cms_items(),
            "currencies": self.get_currencies(),
            "goals": self.list_goals(),
            "transactions": self.list_transactions(),
        }

    def export_to_json_file(self, file_path: str, password: Optional[str] = None) -> None:
        payload = self.export_json_dict()
        if password is not None:
            payload = encrypt_backup(payload, password)
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)

    def import_from_json_dict(self, payload: Dict[str, Any], merge: bool = True) -> int:
        if not merge:
            self.clear_all_transactions()

        if "settings" in payload and isinstance(payload["settings"], dict):
            for k in (
                "dashboard_goal_id",
                "dash_show_kpis",
                "dash_show_budget",
                "dash_show_charts",
                "dash_show_recent",
                "dash_recent_limit",
            ):
                if k in payload["settings"] and payload["settings"][k] is not None:
                    self.set_setting(k, str(payload["settings"][k]))

        if "cms_items" in payload and isinstance(payload["cms_items"], list):
            for item in payload["cms_items"]:
                if isinstance(item, dict) and (item.get("name_fa") or item.get("fa")):
                    self.save_cms_item(item)

        if "currencies" in payload and isinstance(payload["currencies"], list):
            for c in payload["currencies"]:
                if "code" in c and "rate_toman" in c:
                    self.update_currency_rate(c["code"], float(c["rate_toman"]))

        if "goals" in payload and isinstance(payload["goals"], list):
            for g in payload["goals"]:
                if isinstance(g, dict) and g.get("title"):
                    gid = self.save_goal(g)
                    for e in g.get("entries", []):
                        if isinstance(e, dict) and e.get("title"):
                            self.add_goal_entry(gid, e)

        imported_count = 0
        tx_list = payload.get("transactions", [])
        if isinstance(tx_list, list):
            for tx in tx_list:
                if isinstance(tx, dict) and tx.get("title") and tx.get("amount_toman") is not None:
                    self.add_transaction(tx)
                    imported_count += 1
        return imported_count

    def import_from_json_file(self, file_path: str, merge: bool = True, password: Optional[str] = None) -> int:
        with open(file_path, "r", encoding="utf-8") as f:
            payload = json.load(f)
        return self.import_from_json_dict(decrypt_backup(payload, password), merge=merge)

    def export_to_csv_file(self, file_path: str) -> None:
        txs = self.list_transactions()
        fieldnames = [
            "id",
            "jalali_date",
            "iso_date",
            "tx_type",
            "title",
            "amount_toman",
            "category",
            "account",
            "merchant",
            "necessity",
            "tags",
            "notes",
        ]
        with open(file_path, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
            writer.writeheader()
            for t in txs:
                writer.writerow(t)
