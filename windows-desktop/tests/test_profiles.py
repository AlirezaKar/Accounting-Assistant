"""
Tests for the profile layer (ported from iOS v1.38 to the desktop build).

A profile is a full set of books on the same install: two profiles share a
database file but nothing else. These tests pin the behaviour that makes that
true - isolation on every ledger table, safe migration of an install written
before profiles existed, and a re-open that does not rewrite the encrypted file.
"""

import hashlib
import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core.database import (  # noqa: E402
    ACCOUNT_SETTINGS,
    DEFAULT_PROFILE_NAME_EN,
    DEFAULT_PROFILE_NAME_FA,
    GLOBAL_SETTINGS,
    AccountingDatabase,
)


def _digest(path: str) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class TestProfileIsolation(unittest.TestCase):
    def setUp(self):
        self._temp = tempfile.TemporaryDirectory()
        self.path = self._temp.name + "/books.db"
        self.db = AccountingDatabase(self.path)

    def tearDown(self):
        self._temp.cleanup()

    def _seed_first_profile(self):
        self.db.add_transaction({"title": "Alpha payment", "amount_toman": 1000})
        self.db.save_goal({"title": "Alpha goal", "target_toman": 500})
        self.db.save_bank_card({"name_fa": "Alpha Card", "card_number": "1111222233334444"})
        self.db.set_setting("monthly_budget_toman", "11111111")

    def test_a_fresh_install_has_one_profile(self):
        profiles = self.db.list_profiles()
        self.assertEqual(len(profiles), 1)
        self.assertTrue(profiles[0]["active"])
        # A blank stored name is the starter profile; the display name fills it in.
        active = self.db.get_active_profile()
        self.assertEqual(active["name"], "")
        self.assertEqual(active["display_name"], DEFAULT_PROFILE_NAME_EN)
        # A starter profile is usable straight away, not a blank shell.
        self.assertTrue(self.db.list_cms_items())
        self.assertTrue(self.db.get_currencies())

    def test_a_new_profile_gets_its_own_books(self):
        first = self.db.get_active_profile()
        self._seed_first_profile()

        second = self.db.create_profile("Second", "emerald")
        self.assertEqual(self.db.get_active_profile()["id"], second["id"])
        # Nothing of the first profile's ledger leaks across.
        self.assertEqual(self.db.list_transactions(), [])
        self.assertEqual(self.db.list_goals(), [])
        self.assertEqual(
            [c for c in self.db.list_cms_items("account") if c.get("card_number")], []
        )
        # ...but it is not empty: it gets starter categories, currencies, budget.
        self.assertTrue(self.db.list_cms_items())
        self.assertTrue(self.db.get_currencies())
        self.assertEqual(self.db.get_setting("monthly_budget_toman"), "25000000")

        self.db.set_active_profile(first["id"])
        titles = [t["title"] for t in self.db.list_transactions()]
        self.assertIn("Alpha payment", titles)
        self.assertNotIn("Beta payment", titles)
        self.assertEqual(self.db.get_setting("monthly_budget_toman"), "11111111")
        self.assertEqual(
            [c.get("card_number") for c in self.db.list_cms_items("account") if c.get("card_number")],
            ["1111222233334444"],
        )

    def test_the_same_category_id_can_exist_in_both_profiles(self):
        first = self.db.get_active_profile()
        self.db.create_profile("Second")
        # Both profiles start from the same starter ids; editing one must not
        # change the other.
        item_id = self.db.list_cms_items("expense_category")[0]["id"]
        self.db.save_cms_item(
            {"id": item_id, "group_type": "expense_category", "name_fa": "ویرایش شده", "name_en": "Edited"}
        )
        self.db.set_active_profile(first["id"])
        names = [i["name_fa"] for i in self.db.list_cms_items("expense_category") if i["id"] == item_id]
        self.assertNotIn("ویرایش شده", names)

    def test_deleting_a_profile_removes_only_that_profile(self):
        first = self.db.get_active_profile()
        self._seed_first_profile()
        second = self.db.create_profile("Second")

        result = self.db.delete_profile(first["id"])
        self.assertTrue(result["ok"])
        self.assertEqual([p["id"] for p in self.db.list_profiles()], [second["id"]])
        # Deleting the profile you are looking at repoints the switcher.
        self.assertEqual(self.db.get_active_profile()["id"], second["id"])

    def test_the_last_profile_cannot_be_deleted(self):
        only = self.db.get_active_profile()
        result = self.db.delete_profile(only["id"])
        self.assertFalse(result["ok"])
        self.assertEqual(result["reason"], "last_profile")
        self.assertEqual(len(self.db.list_profiles()), 1)

    def test_clearing_data_keeps_sibling_profiles_intact(self):
        first = self.db.get_active_profile()
        self._seed_first_profile()
        self.db.create_profile("Second")
        self.db.add_transaction({"title": "Beta payment", "amount_toman": 2000})

        # "Clear all data" means the open profile, never a sibling's ledger.
        self.db.clear_all_transactions()
        self.assertEqual(self.db.list_transactions(), [])

        self.db.set_active_profile(first["id"])
        titles = [t["title"] for t in self.db.list_transactions()]
        self.assertIn("Alpha payment", titles)
        self.assertNotIn("Beta payment", titles)

    def test_renaming_and_recolouring(self):
        profile = self.db.get_active_profile()
        self.assertTrue(self.db.rename_profile(profile["id"], "کار شخصی"))
        self.assertTrue(self.db.set_profile_color(profile["id"], "#10B981"))
        refreshed = self.db.get_active_profile()
        self.assertEqual(refreshed["name"], "کار شخصی")
        self.assertEqual(refreshed["display_name"], "کار شخصی")
        self.assertEqual(refreshed["color"], "#10B981")


class TestSettingsBuckets(unittest.TestCase):
    def test_install_level_keys_are_global_and_the_rest_are_per_profile(self):
        # The switcher itself must survive a profile switch, so its key is global;
        # account data must not, or a profile would carry another's budget.
        self.assertIn("active_profile_id", GLOBAL_SETTINGS)
        self.assertNotIn("monthly_budget_toman", GLOBAL_SETTINGS)
        self.assertIn("language", ACCOUNT_SETTINGS)
        self.assertIn("theme", ACCOUNT_SETTINGS)


class TestMigrationOfOlderInstalls(unittest.TestCase):
    def _legacy_database(self, path: str):
        """Build the pre-profile schema by hand, then open it with the new code."""
        import sqlite3

        with sqlite3.connect(path) as conn:
            conn.execute(
                "CREATE TABLE transactions ("
                " id TEXT PRIMARY KEY, tx_type TEXT NOT NULL, title TEXT NOT NULL,"
                " amount_toman REAL NOT NULL, category TEXT NOT NULL, account TEXT NOT NULL,"
                " merchant TEXT DEFAULT '', iso_date TEXT NOT NULL, jalali_date TEXT NOT NULL,"
                " necessity TEXT DEFAULT 'essential', tags TEXT DEFAULT '', notes TEXT DEFAULT '',"
                " created_at TEXT NOT NULL)"
            )
            conn.execute(
                "CREATE TABLE goals (id TEXT PRIMARY KEY, title TEXT NOT NULL, icon TEXT DEFAULT '',"
                " color TEXT DEFAULT '', target_toman REAL DEFAULT 0, deadline TEXT DEFAULT '',"
                " notes TEXT DEFAULT '', created_at TEXT NOT NULL)"
            )
            conn.execute(
                "CREATE TABLE goal_entries (id TEXT PRIMARY KEY, goal_id TEXT NOT NULL,"
                " title TEXT NOT NULL, amount_toman REAL DEFAULT 0, iso_date TEXT DEFAULT '',"
                " jalali_date TEXT DEFAULT '', notes TEXT DEFAULT '', created_at TEXT NOT NULL)"
            )
            conn.execute(
                "CREATE TABLE currencies (code TEXT PRIMARY KEY, symbol TEXT NOT NULL,"
                " flag TEXT NOT NULL, name_fa TEXT NOT NULL, name_en TEXT NOT NULL,"
                " rate_toman REAL NOT NULL)"
            )
            conn.execute(
                "CREATE TABLE cms_items (id TEXT PRIMARY KEY, group_type TEXT NOT NULL,"
                " code TEXT NOT NULL, name_fa TEXT NOT NULL, name_en TEXT NOT NULL,"
                " icon TEXT DEFAULT '', color TEXT DEFAULT '#6366F1',"
                " sort_order INTEGER DEFAULT 0, created_at TEXT NOT NULL)"
            )
            conn.execute("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            conn.execute(
                "INSERT INTO transactions VALUES ('t1','expense','قدیمی',5000,'groceries',"
                "'main_card','','2026-01-01','1404/10/11','essential','','', '2026-01-01T00:00:00')"
            )
            conn.execute(
                "INSERT INTO currencies VALUES ('USD','$','🇺🇸','دلار','Dollar',90000)"
            )
            conn.execute(
                "INSERT INTO cms_items VALUES ('expense_category:groceries','expense_category',"
                "'groceries','مواد غذایی','Groceries','🛒','#6366F1',1,'2026-01-01T00:00:00')"
            )
            conn.execute("INSERT INTO settings VALUES ('monthly_budget_toman','7000000')")
            conn.execute("INSERT INTO settings VALUES ('language','en')")

    def test_an_older_install_keeps_its_rows_under_the_first_profile(self):
        with tempfile.TemporaryDirectory() as temp:
            path = temp + "/legacy.db"
            self._legacy_database(path)
            db = AccountingDatabase(path)

            self.assertEqual(len(db.list_profiles()), 1)
            self.assertEqual([t["title"] for t in db.list_transactions()], ["قدیمی"])
            # The old single-column keys were rebuilt without losing rows.
            self.assertEqual(db.get_setting("monthly_budget_toman"), "7000000")
            self.assertEqual(db.get_setting("language"), "en")
            self.assertEqual([c["code"] for c in db.get_currencies()], ["USD"])
            self.assertTrue(any(c["id"] == "expense_category:groceries" for c in db.list_cms_items()))

            # A second profile may now reuse those same keys.
            db.create_profile("Second")
            self.assertEqual(db.get_setting("monthly_budget_toman"), "25000000")

    def test_a_data_sync_only_moves_the_open_profiles_dates(self):
        # "Update and sync all data" shifts dates forward until the newest one is
        # today. Run while another profile is open, it used to shift every
        # profile's rows, silently rewriting books the user was not looking at.
        with tempfile.TemporaryDirectory() as temp:
            db = AccountingDatabase(temp + "/books.db")
            first_id = db._active_profile_id()
            second = db.create_profile("Second", activate=True)
            second_id = second["id"] if isinstance(second, dict) else second

            with db._connect() as conn:
                rows = (
                    ("t-first", first_id, "2025-01-05", "1403/10/16", "old"),
                    ("t-second", second_id, "2026-11-04", "1405/08/13", "today"),
                )
                for tx_id, profile_id, iso, jal, title in rows:
                    conn.execute(
                        "INSERT INTO transactions (id, profile_id, tx_type, amount_toman, title,"
                        " category, account, iso_date, jalali_date, created_at)"
                        " VALUES (?,?,?,?,?,?,?,?,?,?)",
                        (tx_id, profile_id, "expense", 1000, title, "groceries", "cash",
                         iso, jal, iso + "T00:00:00"),
                    )
                conn.commit()

            db.update_and_sync_all_data(shift_dates_to_today=True)

            with db._connect() as conn:
                first_date = conn.execute(
                    "SELECT iso_date FROM transactions WHERE id = 't-first'"
                ).fetchone()["iso_date"]
            self.assertEqual(first_date, "2025-01-05")

    def test_opening_an_existing_database_does_not_rewrite_it(self):
        # Seeding must be idempotent: a read-only open should not bump the file,
        # or the encrypted database would change every time the app starts.
        with tempfile.TemporaryDirectory() as temp:
            path = temp + "/books.db"
            db = AccountingDatabase(path)
            db.add_transaction({"title": "Anything", "amount_toman": 10})
            before = _digest(path)
            AccountingDatabase(path)
            self.assertEqual(_digest(path), before)
            AccountingDatabase(path)
            self.assertEqual(_digest(path), before)


if __name__ == "__main__":
    unittest.main()
