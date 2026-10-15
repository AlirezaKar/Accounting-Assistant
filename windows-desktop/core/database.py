"""
SQLite Database Manager for the Windows Desktop Accounting Assistant.
Provides CRUD for transactions, budget goals & goal entries, exchange rates,
user settings, analytics queries, and 100% schema-compatible JSON/CSV import & export.
"""

import csv
import json
import sqlite3
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from .i18n import DEFAULT_CURRENCIES
from .jalali import gregorian_to_jalali, jalali_or_iso_to_iso


class AccountingDatabase:
    def __init__(self, db_path: Optional[str] = None):
        if db_path is None:
            base_dir = Path(__file__).resolve().parent.parent
            db_path = str(base_dir / "accounting_data.db")
        self.db_path = db_path
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS transactions (
                    id TEXT PRIMARY KEY,
                    tx_type TEXT NOT NULL CHECK(tx_type IN ('expense', 'income')),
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
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
                """
            )
            conn.commit()

        self._seed_defaults_if_needed()

    def _seed_defaults_if_needed(self) -> None:
        with self._connect() as conn:
            cur = conn.cursor()
            defaults = {
                "language": "fa",
                "theme": "dark",
                "font_choice": "vazir_nazanin",
                "monthly_budget_toman": "25000000",
                "seeded_demo": "0",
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

    def clear_all_transactions(self) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM transactions")
            conn.execute("DELETE FROM goal_entries")
            conn.execute("DELETE FROM goals")
            conn.commit()

    # --- Settings ---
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
                    data.get("tx_type", "expense"),
                    data.get("title", "").strip(),
                    float(data.get("amount_toman", 0)),
                    data.get("category", "other_expense"),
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

        if tx_type and tx_type in ("expense", "income"):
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
        total_income = sum(t["amount_toman"] for t in txs if t["tx_type"] == "income")
        total_expense = sum(t["amount_toman"] for t in txs if t["tx_type"] == "expense")
        net_balance = total_income - total_expense
        savings_rate = ((total_income - total_expense) / total_income * 100.0) if total_income > 0 else 0.0

        goals = self.list_goals()
        goals_total_target = sum(float(g.get("target_toman", 0)) for g in goals)
        goals_total_saved = sum(
            sum(float(e.get("amount_toman", 0)) for e in g.get("entries", []))
            for g in goals
        )

        by_category: Dict[str, float] = {}
        for t in txs:
            if t["tx_type"] == "expense":
                cat = t["category"]
                by_category[cat] = by_category.get(cat, 0.0) + t["amount_toman"]

        by_necessity: Dict[str, float] = {"essential": 0.0, "optional": 0.0, "savings": 0.0}
        for t in txs:
            if t["tx_type"] == "expense":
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
            "monthly_expense": goals_total_saved,
            "budget_limit": max(goals_total_target, 1.0),
            "goals_total_target": goals_total_target,
            "goals_total_saved": goals_total_saved,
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
            "version": "1.1",
            "exported_at": datetime.now().isoformat(),
            "currency": "TOMAN",
            "settings": {
                "language": self.get_setting("language", "fa"),
                "theme": self.get_setting("theme", "dark"),
                "font_choice": self.get_setting("font_choice", "vazir_nazanin"),
            },
            "currencies": self.get_currencies(),
            "goals": self.list_goals(),
            "transactions": self.list_transactions(),
        }

    def export_to_json_file(self, file_path: str) -> None:
        payload = self.export_json_dict()
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)

    def import_from_json_dict(self, payload: Dict[str, Any], merge: bool = True) -> int:
        if not merge:
            self.clear_all_transactions()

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

    def import_from_json_file(self, file_path: str, merge: bool = True) -> int:
        with open(file_path, "r", encoding="utf-8") as f:
            payload = json.load(f)
        return self.import_from_json_dict(payload, merge=merge)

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
