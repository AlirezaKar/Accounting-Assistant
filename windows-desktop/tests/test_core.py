"""
Automated Unit Tests for the Windows Desktop Core Engine:
- Jalali (Shamsi) <-> Gregorian calendar conversion
- Toman number-to-words (حروفی) in Persian & English
- SQLite CRUD, analytics summary, currency rate updates
- JSON & CSV export/import round-trip compatibility
"""

import os
import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core.database import AccountingDatabase
from core.jalali import (
    format_toman,
    gregorian_to_jalali,
    jalali_or_iso_to_iso,
    jalali_to_gregorian,
    toman_to_words,
)
from core.live_rates import recalculate_from_usd_base


class TestAccountingCore(unittest.TestCase):
    def test_jalali_gregorian_roundtrip(self):
        jy, jm, jd = gregorian_to_jalali(2026, 10, 15)
        self.assertEqual((jy, jm, jd), (1405, 7, 23))
        gy, gm, gd = jalali_to_gregorian(1405, 7, 23)
        self.assertEqual((gy, gm, gd), (2026, 10, 15))

    def test_jalali_or_iso_parser(self):
        iso_d, jal_d = jalali_or_iso_to_iso("۱۴۰۵/۰۷/۲۳")
        self.assertEqual(iso_d, "2026-10-15")
        self.assertEqual(jal_d, "1405/07/23")

    def test_toman_words_and_format(self):
        fa_words = toman_to_words(1250000, "fa")
        self.assertIn("یک میلیون و دویست و پنجاه هزار تومان", fa_words)
        self.assertIn("ریال", fa_words)

        en_words = toman_to_words(1250000, "en")
        self.assertIn("1 Million, 250 Thousand Toman", en_words)

        self.assertIn("تومان", format_toman(250000, "fa"))
        self.assertEqual(format_toman(250000, "en"), "250,000 Toman")

    def test_database_crud_and_json_csv_export(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "test.db")
            db = AccountingDatabase(db_path=db_path)

            # Should have initial demo transactions and currencies
            initial_txs = db.list_transactions()
            self.assertGreaterEqual(len(initial_txs), 5)
            currencies = db.get_currencies()
            self.assertGreaterEqual(len(currencies), 8)

            # Add a new purchase in Toman
            new_id = db.add_transaction(
                {
                    "tx_type": "expense",
                    "title": "خرید مانیتور اولتراواید",
                    "amount_toman": 18500000,
                    "category": "shopping",
                    "account": "main_card",
                    "merchant": "دیجی‌کالا",
                    "date": "1405/07/23",
                    "necessity": "optional",
                    "tags": "دیجیتال, کار",
                    "notes": "مانیتور ۲۹ اینچ ال‌جی",
                }
            )
            fetched = db.get_transaction(new_id)
            self.assertIsNotNone(fetched)
            self.assertEqual(fetched["amount_toman"], 18500000.0)
            self.assertEqual(fetched["iso_date"], "2026-10-15")

            # Check summary
            summary = db.get_summary()
            self.assertGreater(summary["total_expense"], 0)
            self.assertGreater(summary["total_income"], 0)

            # Update currency rate
            db.update_currency_rate("USD", 70000.0)
            usd = [c for c in db.get_currencies() if c["code"] == "USD"][0]
            self.assertEqual(usd["rate_toman"], 70000.0)

            # JSON export & import into a fresh DB
            json_path = os.path.join(tmpdir, "backup.json")
            db.export_to_json_file(json_path)
            self.assertTrue(os.path.exists(json_path))

            db2 = AccountingDatabase(db_path=os.path.join(tmpdir, "test2.db"))
            db2.clear_all_transactions()
            self.assertEqual(len(db2.list_transactions()), 0)
            imported = db2.import_from_json_file(json_path, merge=False)
            self.assertEqual(imported, len(db.list_transactions()))

            # CSV export
            csv_path = os.path.join(tmpdir, "export.csv")
            db.export_to_csv_file(csv_path)
            self.assertTrue(os.path.exists(csv_path))

            # Goals & Goal Entries CRUD
            initial_goals = db.list_goals()
            self.assertGreaterEqual(len(initial_goals), 2)
            gid = db.save_goal(
                {
                    "title": "خرید دوربین عکاسی",
                    "target_toman": 40000000,
                    "icon": "📷",
                    "deadline": "1405/11/01",
                    "notes": "هدف عکاسی",
                }
            )
            eid = db.add_goal_entry(
                gid,
                {
                    "title": "پس‌انداز اول",
                    "amount_toman": 12000000,
                    "date": "1405/07/23",
                },
            )
            goals_after = db.list_goals()
            matching = [g for g in goals_after if g["id"] == gid][0]
            self.assertEqual(len(matching["entries"]), 1)
            self.assertEqual(matching["entries"][0]["amount_toman"], 12000000.0)
            db.delete_goal_entry(eid)
            db.delete_goal(gid)

    def test_usd_base_auto_rate_calculation(self):
        rates = recalculate_from_usd_base(95000)
        self.assertEqual(rates["USD"], 95000)
        self.assertGreater(rates["EUR"], 95000)
        self.assertGreater(rates["GBP"], rates["EUR"])
        self.assertGreater(rates["GOLD18"], 1000000)


if __name__ == "__main__":
    unittest.main()
