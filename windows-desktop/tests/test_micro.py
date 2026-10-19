"""
Automated Unit Tests for Micro-transactions (خرد / میکروتراکنش):
- A third transaction type beside Purchase (خرید) and Income (درآمد)
- Seeded micro categories (daily commute, coffee & snacks, fares, parking...)
- Counted as expenses in totals, category/necessity charts and card balances
- Filtering: "expense" includes micro, "micro" isolates them, "income" excludes them
- JSON backup round-trip and legacy (pre-micro) database migration
"""

import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core.database import AccountingDatabase
from core.i18n import CATEGORIES, category_group_for_type, normalize_tx_type


class TestMicroTransactions(unittest.TestCase):
    def test_micro_categories_are_seeded(self):
        micro_cats = [c for c in CATEGORIES if c.get("type") == "micro"]
        self.assertGreaterEqual(len(micro_cats), 6)
        self.assertTrue(any(c["id"] == "micro_commute" for c in micro_cats))
        self.assertEqual(category_group_for_type("micro"), "micro_category")
        self.assertEqual(category_group_for_type("income"), "income_category")
        self.assertEqual(category_group_for_type("expense"), "expense_category")

    def test_micro_is_saved_as_its_own_type_and_counted_as_expense(self):
        with tempfile.TemporaryDirectory() as temp:
            db = AccountingDatabase(temp + "/micro.db")

            tx_id = db.add_transaction({
                "tx_type": "micro",
                "title": "کرایه رفت‌وآمد",
                "amount_toman": 20000,
                "category": "micro_commute",
                "account": "cash_wallet",
                "date": "1405/07/23",
            })
            tx = db.get_transaction(tx_id)
            self.assertEqual(tx["tx_type"], "micro")
            self.assertEqual(tx["jalali_date"], "1405/07/23")

            # Routinely repeatable micro costs are still expenses, never income.
            self.assertTrue(any(t["id"] == tx_id for t in db.list_transactions(tx_type="expense")))
            self.assertTrue(any(t["id"] == tx_id for t in db.list_transactions(tx_type="micro")))
            self.assertFalse(any(t["id"] == tx_id for t in db.list_transactions(tx_type="income")))

            summary = db.get_summary()
            self.assertGreaterEqual(summary["total_expense"], 20000)
            self.assertGreaterEqual(summary["by_category"].get("micro_commute", 0), 20000)
            self.assertGreaterEqual(summary["by_account"]["cash_wallet"]["expense"], 20000)
            self.assertEqual(summary["net_balance"], summary["total_income"] - summary["total_expense"])

            # Unknown types stay expenses, so old/foreign data never becomes micro.
            fallback_id = db.add_transaction({"tx_type": "nonsense", "title": "بدون نوع", "amount_toman": 1000})
            self.assertEqual(db.get_transaction(fallback_id)["tx_type"], "expense")
            blank_id = db.add_transaction({"title": "بدون نوع", "amount_toman": 1000})
            self.assertEqual(db.get_transaction(blank_id)["tx_type"], "expense")
            self.assertEqual(normalize_tx_type("MICRO"), "micro")

    def test_micro_survives_backup_round_trip(self):
        with tempfile.TemporaryDirectory() as temp:
            db = AccountingDatabase(temp + "/source.db")
            db.add_transaction({
                "tx_type": "micro", "title": "قهوه", "amount_toman": 45000,
                "category": "micro_coffee", "date": "1405/07/23",
            })
            payload = db.export_json_dict()
            self.assertTrue(any(t["tx_type"] == "micro" for t in payload["transactions"]))
            self.assertTrue(
                any(i["group_type"] == "micro_category" for i in payload["cms_items"]),
                "micro categories are part of the shared backup format",
            )

            restored = AccountingDatabase(temp + "/restored.db")
            restored.import_from_json_dict(payload, merge=True)
            self.assertTrue(any(t["tx_type"] == "micro" for t in restored.list_transactions(tx_type="micro")))

    def test_legacy_database_migrates_to_allow_micro(self):
        with tempfile.TemporaryDirectory() as temp:
            path = temp + "/legacy.db"
            conn = sqlite3.connect(path)
            conn.execute(
                """
                CREATE TABLE transactions (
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
            conn.execute(
                "INSERT INTO transactions VALUES ('legacy-1','expense','قدیمی',5000,'groceries','main_card','',"
                "'2026-10-15','1405/07/23','essential','','','2026-10-15T00:00:00')"
            )
            conn.commit()
            conn.close()

            legacy = AccountingDatabase(path)
            self.assertEqual([t["title"] for t in legacy.list_transactions()], ["قدیمی"])

            new_id = legacy.add_transaction({
                "tx_type": "micro", "title": "جدید خرد", "amount_toman": 7000,
                "category": "micro_transit", "date": "1405/07/23",
            })
            self.assertEqual(legacy.get_transaction(new_id)["tx_type"], "micro")
            self.assertEqual(len(legacy.list_transactions()), 2)
            self.assertEqual(legacy.list_transactions(tx_type="micro")[0]["title"], "جدید خرد")
            self.assertGreaterEqual(legacy.get_summary()["total_expense"], 12000)

            # Re-opening keeps both the migrated rows and the new micro rows.
            reopened = AccountingDatabase(path)
            self.assertEqual(len(reopened.list_transactions()), 2)
            self.assertEqual(len(reopened.list_transactions(tx_type="micro")), 1)


if __name__ == "__main__":
    unittest.main()
