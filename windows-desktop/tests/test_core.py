"""
Automated Unit Tests for the Windows Desktop Core Engine:
- Jalali (Shamsi) <-> Gregorian calendar conversion & Dynamic Today Banner
- Toman number-to-words (حروفی) in Persian & English
- SQLite CRUD, analytics summary, currency rate updates
- Overview Page Customization (assigning a specific Budget Goal, section toggles)
- Dynamic Date & Data Synchronization (update_and_sync_all_data)
- CMS CRUD (Categories, Accounts, Priorities, Merchants, Tags, Quick Titles with optional icons)
- Theme QSS & Palette consistency (Dark & Light modes)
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
from core.i18n import (
    ACCOUNTS,
    CATEGORIES,
    CUSTOM_MERCHANTS,
    CUSTOM_TAGS,
    CUSTOM_TITLES,
    get_category_label,
)
from core.jalali import (
    format_toman,
    get_dynamic_today_banner,
    gregorian_to_jalali,
    jalali_or_iso_to_iso,
    jalali_to_gregorian,
    today_iso_str,
    today_jalali_str,
    toman_to_words,
)
from core.live_rates import recalculate_from_usd_base
from core.theme import get_palette, get_stylesheet


class TestAccountingCore(unittest.TestCase):
    def test_jalali_gregorian_roundtrip(self):
        jy, jm, jd = gregorian_to_jalali(2026, 10, 15)
        self.assertEqual((jy, jm, jd), (1405, 7, 23))
        gy, gm, gd = jalali_to_gregorian(1405, 7, 23)
        self.assertEqual((gy, gm, gd), (2026, 10, 15))

    def test_dynamic_today_banner(self):
        fa_banner = get_dynamic_today_banner("fa", include_time=True)
        en_banner = get_dynamic_today_banner("en", include_time=True)
        self.assertIn("امروز", fa_banner)
        self.assertIn("Today", en_banner)
        self.assertIn(today_iso_str(), en_banner)

    def test_jalali_or_iso_parser(self):
        iso_d, jal_d = jalali_or_iso_to_iso("۱۴۰۵/۰۷/۲۳")
        self.assertEqual(iso_d, "2026-10-15")
        self.assertEqual(jal_d, "1405/07/23")

    def test_toman_words_and_format(self):
        fa_words = toman_to_words(1250000, "fa")
        self.assertIn("یک میلیون و دویست و پنجاه هزار تومان", fa_words)
        self.assertNotIn("ریال", fa_words)

        en_words = toman_to_words(1250000, "en")
        self.assertIn("1 Million, 250 Thousand Toman", en_words)
        self.assertNotIn("Rial", en_words)

        self.assertIn("تومان", format_toman(250000, "fa"))
        self.assertEqual(format_toman(250000, "en"), "250,000 Toman")

    def test_theme_stylesheet_consistency(self):
        dark_qss = get_stylesheet("dark", "vazir_nazanin")
        light_qss = get_stylesheet("light", "vazir_nazanin")
        dark_p = get_palette("dark")
        light_p = get_palette("light")

        self.assertIn("QWidget#PageContainer", dark_qss)
        self.assertIn("QWidget#ScrollViewport", dark_qss)
        self.assertIn(dark_p["bg_main"], dark_qss)
        self.assertIn(light_p["bg_main"], light_qss)
        self.assertNotEqual(dark_p["bg_main"], light_p["bg_main"])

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

    def test_overview_customization_and_assigned_budget_goal(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db = AccountingDatabase(db_path=os.path.join(tmpdir, "custom_dash.db"))
            gid = db.save_goal(
                {
                    "title": "خرید دوربین حرفه‌ای",
                    "target_toman": 40000000,
                    "icon": "📷",
                    "deadline": "1405/11/01",
                    "notes": "هدف عکاسی",
                }
            )
            db.add_goal_entry(
                gid,
                {
                    "title": "پس‌انداز اول",
                    "amount_toman": 12000000,
                    "date": "1405/07/23",
                },
            )

            # Assign this specific goal to the Overview page
            db.set_dashboard_config(
                {
                    "dashboard_goal_id": gid,
                    "show_kpis": True,
                    "show_budget": True,
                    "show_charts": False,
                    "show_recent": True,
                    "recent_limit": 5,
                }
            )
            cfg = db.get_dashboard_config()
            self.assertEqual(cfg["dashboard_goal_id"], gid)
            self.assertFalse(cfg["show_charts"])
            self.assertEqual(cfg["recent_limit"], 5)

            summary = db.get_summary()
            self.assertEqual(summary["dashboard_goal_id"], gid)
            self.assertIsNotNone(summary["selected_goal"])
            self.assertEqual(summary["selected_goal"]["title"], "خرید دوربین حرفه‌ای")
            self.assertEqual(summary["monthly_expense"], 12000000.0)
            self.assertEqual(summary["budget_limit"], 40000000.0)

    def test_cms_custom_categories_and_data_with_optional_icons(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db = AccountingDatabase(db_path=os.path.join(tmpdir, "cms_test.db"))

            # Add custom expense category WITHOUT icon (optional icon)
            cat_no_icon_id = db.save_cms_item(
                {
                    "group_type": "expense_category",
                    "code": "pet_care",
                    "name_fa": "نگهداری حیوانات خانگی",
                    "name_en": "Pet Care",
                    "icon": "",
                    "color": "#EC4899",
                }
            )
            self.assertTrue(any(c["id"] == "pet_care" for c in CATEGORIES))
            self.assertEqual(get_category_label("pet_care", "fa"), "نگهداری حیوانات خانگی")

            # Add custom expense category WITH icon
            db.save_cms_item(
                {
                    "group_type": "expense_category",
                    "code": "coffee_shop",
                    "name_fa": "کافی‌شاپ تخصصی",
                    "name_en": "Specialty Coffee",
                    "icon": "☕",
                    "color": "#F59E0B",
                }
            )
            self.assertEqual(get_category_label("coffee_shop", "fa"), "☕ کافی‌شاپ تخصصی")

            # Add custom account, merchant, tag, quick_title
            db.save_cms_item({"group_type": "account", "code": "blu_bank", "name_fa": "بلوبانک", "icon": "💳"})
            db.save_cms_item({"group_type": "merchant", "name_fa": "اسنپ‌مارکت", "icon": ""})
            db.save_cms_item({"group_type": "tag", "name_fa": "سفر_کاری", "icon": "✈️"})
            db.save_cms_item({"group_type": "quick_title", "name_fa": "شارژ ساختمان", "icon": "🏢"})

            self.assertTrue(any(a["id"] == "blu_bank" for a in ACCOUNTS))
            self.assertTrue(any(m["fa"] == "اسنپ‌مارکت" for m in CUSTOM_MERCHANTS))
            self.assertTrue(any(t["fa"] == "سفر_کاری" for t in CUSTOM_TAGS))
            self.assertTrue(any(qt["fa"] == "شارژ ساختمان" for qt in CUSTOM_TITLES))

            # Delete custom category
            db.delete_cms_item(cat_no_icon_id)
            self.assertFalse(any(c["id"] == "pet_care" for c in CATEGORIES))

    def test_dynamic_date_sync_and_update_data(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db = AccountingDatabase(db_path=os.path.join(tmpdir, "sync_test.db"))
            db.clear_all_transactions()
            tx_id = db.add_transaction(
                {
                    "tx_type": "expense",
                    "title": "تراکنش قدیمی",
                    "amount_toman": 500000,
                    "category": "groceries",
                    "account": "main_card",
                    "date": "2025-01-10",
                }
            )
            res = db.update_and_sync_all_data(shift_dates_to_today=True)
            self.assertEqual(res["today_jalali"], today_jalali_str())
            updated_tx = db.get_transaction(tx_id)
            self.assertEqual(updated_tx["iso_date"], today_iso_str())
            self.assertEqual(updated_tx["jalali_date"], today_jalali_str())

    def test_usd_base_auto_rate_calculation(self):
        rates = recalculate_from_usd_base(95000)
        self.assertEqual(rates["USD"], 95000)
        self.assertGreater(rates["EUR"], 95000)
        self.assertGreater(rates["GBP"], rates["EUR"])
        self.assertGreater(rates["GOLD18"], 1000000)


if __name__ == "__main__":
    unittest.main()
