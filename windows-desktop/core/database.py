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
                    code TEXT PRIMARY KEY,
                    symbol TEXT NOT NULL,
                    flag TEXT NOT NULL,
                    name_fa TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    rate_toman REAL NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS cms_items (
                    id TEXT PRIMARY KEY,
                    group_type TEXT NOT NULL,
                    code TEXT NOT NULL,
                    name_fa TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    icon TEXT DEFAULT '',
                    color TEXT DEFAULT '#6366F1',
                    sort_order INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL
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
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
                """
            )
            conn.commit()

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

    def _seed_defaults_if_needed(self) -> None:
        with self._connect() as conn:
            cur = conn.cursor()
            defaults = {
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
            for k, v in defaults.items():
                cur.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

            cur.execute("SELECT COUNT(*) as cnt FROM currencies")
            if cur.fetchone()["cnt"] == 0:
                for c in DEFAULT_CURRENCIES:
                    cur.execute(
                        """
                        INSERT INTO currencies (code, symbol, flag, name_fa, name_en, rate_toman)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (c["code"], c["symbol"], c["flag"], c["fa"], c["en"], c["rate_toman"]),
                    )

            cur.execute("SELECT value FROM settings WHERE key = 'seeded_cms'")
            cms_row = cur.fetchone()
            cur.execute("SELECT COUNT(*) as cnt FROM cms_items")
            cms_cnt = cur.fetchone()["cnt"]
            if (cms_row and cms_row["value"] == "0") or cms_cnt == 0:
                self._insert_default_cms_items(conn)
                cur.execute("UPDATE settings SET value = '1' WHERE key = 'seeded_cms'")

            cur.execute("SELECT value FROM settings WHERE key = 'seeded_demo'")
            row = cur.fetchone()
            if row and row["value"] == "0":
                cur.execute("SELECT COUNT(*) as cnt FROM transactions")
                if cur.fetchone()["cnt"] == 0:
                    self._insert_sample_transactions(conn)
                cur.execute("SELECT COUNT(*) as cnt FROM goals")
                if cur.fetchone()["cnt"] == 0:
                    self._insert_sample_goals(conn)
                cur.execute("UPDATE settings SET value = '1' WHERE key = 'seeded_demo'")
            conn.commit()

    def _insert_default_cms_items(self, conn: sqlite3.Connection) -> None:
        cur = conn.cursor()
        now_iso = datetime.now().isoformat()
        order_idx = 0

        def _insert_row(gtype: str, code: str, fa: str, en: str, icon: str, color: str):
            nonlocal order_idx
            order_idx += 1
            item_id = f"{gtype}:{code}"
            cur.execute(
                """
                INSERT OR IGNORE INTO cms_items (
                    id, group_type, code, name_fa, name_en, icon, color, sort_order, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (item_id, gtype, code, fa, en, icon, color, order_idx, now_iso),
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
    def list_cms_items(self, group_type: Optional[str] = None) -> List[Dict[str, Any]]:
        query = "SELECT * FROM cms_items WHERE 1=1"
        params: List[Any] = []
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

        with self._connect() as conn:
            existing = conn.execute("SELECT * FROM cms_items WHERE id = ?", (item_id,)).fetchone()
            if existing:
                sort_order = existing["sort_order"]
            else:
                max_row = conn.execute("SELECT COALESCE(MAX(sort_order), 0) as m FROM cms_items").fetchone()
                sort_order = int(max_row["m"]) + 1

            conn.execute(
                """
                INSERT OR REPLACE INTO cms_items (
                    id, group_type, code, name_fa, name_en, icon, color, sort_order, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (item_id, group_type, raw_code, name_fa, name_en, icon, color, sort_order, now_iso),
            )
            fields = ("card_number", "iban", "account_number", "card_holder", "bank_name")
            for field in fields:
                value = str(data[field] if field in data else (existing[field] if existing else "") or "").strip()
                conn.execute(f"UPDATE cms_items SET {field} = ? WHERE id = ?", (value, item_id))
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
        with self._connect() as conn:
            item = conn.execute("SELECT * FROM cms_items WHERE id = ?", (item_id,)).fetchone()
            if item and item["group_type"] == "account" and conn.execute(
                "SELECT 1 FROM transactions WHERE account = ? LIMIT 1", (item["code"],)
            ).fetchone():
                raise ValueError("card_in_use")
            conn.execute("DELETE FROM cms_items WHERE id = ?", (item_id,))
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
            INSERT INTO goals (id, title, icon, color, target_toman, deadline, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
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
            INSERT INTO goals (id, title, icon, color, target_toman, deadline, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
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
                    merchant, iso_date, jalali_date, necessity, tags, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                ),
            )

    def reset_demo_transactions(self) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM transactions")
            conn.execute("DELETE FROM goal_entries")
            conn.execute("DELETE FROM goals")
            self._insert_sample_transactions(conn)
            self._insert_sample_goals(conn)
            conn.commit()
        self.set_setting("last_data_update", f"{today_jalali_str()} ({today_iso_str()}) - {datetime.now().strftime('%H:%M')}")

    def clear_all_transactions(self) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM transactions")
            conn.execute("DELETE FROM goal_entries")
            conn.execute("DELETE FROM goals")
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

        with self._connect() as conn:
            cur = conn.cursor()
            rows = cur.execute("SELECT id, iso_date, jalali_date FROM transactions").fetchall()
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

            g_rows = cur.execute("SELECT id, iso_date, jalali_date FROM goal_entries").fetchall()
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
        with self._connect() as conn:
            row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
            return row["value"] if row else default

    def set_setting(self, key: str, value: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, str(value)),
            )
            conn.commit()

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
        with self._connect() as conn:
            g_rows = conn.execute("SELECT * FROM goals ORDER BY created_at DESC").fetchall()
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
                    id, title, icon, color, target_toman, deadline, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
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
                ),
            )
            conn.commit()
        return goal_id

    def delete_goal(self, goal_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM goal_entries WHERE goal_id = ?", (goal_id,))
            conn.execute("DELETE FROM goals WHERE id = ?", (goal_id,))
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
                    merchant, iso_date, jalali_date, necessity, tags, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                ),
            )
            conn.commit()
        return tx_id

    def update_transaction(self, tx_id: str, data: Dict[str, Any]) -> None:
        data["id"] = tx_id
        self.add_transaction(data)

    def delete_transaction(self, tx_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM transactions WHERE id = ?", (tx_id,))
            conn.commit()

    def get_transaction(self, tx_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM transactions WHERE id = ?", (tx_id,)).fetchone()
            return dict(row) if row else None

    def list_transactions(
        self,
        tx_type: Optional[str] = None,
        category: Optional[str] = None,
        account: Optional[str] = None,
        search: str = "",
        limit: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        query = "SELECT * FROM transactions WHERE 1=1"
        params: List[Any] = []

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
            rows = conn.execute("SELECT * FROM currencies ORDER BY rowid ASC").fetchall()
            return [dict(r) for r in rows]

    def update_currency_rate(self, code: str, rate_toman: float) -> None:
        with self._connect() as conn:
            conn.execute(
                "UPDATE currencies SET rate_toman = ? WHERE code = ?",
                (float(rate_toman), code.upper()),
            )
            conn.commit()

    def reset_default_currencies(self) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM currencies")
            for c in DEFAULT_CURRENCIES:
                conn.execute(
                    """
                    INSERT INTO currencies (code, symbol, flag, name_fa, name_en, rate_toman)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (c["code"], c["symbol"], c["flag"], c["fa"], c["en"], c["rate_toman"]),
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
