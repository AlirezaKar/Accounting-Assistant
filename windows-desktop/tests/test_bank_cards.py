"""Persistence, migration and cross-platform backup schema for bank cards."""
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.database import AccountingDatabase
from core.i18n import ACCOUNTS
from core.bank_cards import normalize_card


class TestBankCards(unittest.TestCase):
    def test_validation(self):
        for data in [{'card_number': '123'}, {'iban': 'IR12'}, {'account_number': 'abc'}]:
            with self.assertRaisesRegex(ValueError, 'card_invalid'):
                normalize_card({'name_fa': 'Test', **data})
        with self.assertRaises(ValueError):
            normalize_card({'name_fa': ''})

    def test_migrate_persist_edit_backup_and_references(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'old.db')
            with sqlite3.connect(path) as conn:
                conn.execute('''CREATE TABLE cms_items (
                    id TEXT PRIMARY KEY, group_type TEXT NOT NULL, code TEXT NOT NULL,
                    name_fa TEXT NOT NULL, name_en TEXT NOT NULL, icon TEXT DEFAULT '',
                    color TEXT DEFAULT '#6366F1', sort_order INTEGER DEFAULT 0, created_at TEXT NOT NULL)''')
            db = AccountingDatabase(path)
            data = {'name_fa': 'Test card', 'card_number': '۱۲۳۴-۵۶۷۸-۹۰۱۲-۳۴۵۶',
                    'iban': 'ir' + '1' * 24, 'account_number': '۰۰۱۲۳',
                    'card_holder': 'Test holder', 'bank_name': 'Test bank', 'cvv2': '123'}
            first = db.save_bank_card(data)
            second = db.save_bank_card({'name_fa': 'Test card'})
            self.assertNotEqual(first, second)
            card = next(item for item in db.list_cms_items('account') if item['id'] == first)
            self.assertEqual(card['card_number'], '1234567890123456')
            self.assertEqual(card['account_number'], '00123')
            self.assertEqual(card['iban'], 'IR' + '1' * 24)
            self.assertNotIn('cvv2', card)
            self.assertTrue(any(acc['id'] == card['code'] and acc['fa'].endswith('3456') for acc in ACCOUNTS))
            db.save_cms_item({key: value for key, value in card.items() if key not in ('card_number', 'iban')})
            card = next(item for item in db.list_cms_items('account') if item['id'] == first)
            self.assertEqual(card['card_number'], '1234567890123456')
            db = AccountingDatabase(path)
            self.assertTrue(any(item['id'] == first for item in db.list_cms_items('account')))
            backup = os.path.join(tmp, 'backup.json')
            db.export_to_json_file(backup)
            exported = json.loads(Path(backup).read_text())
            self.assertEqual(next(item for item in exported['cms_items'] if item['id'] == first)['iban'], card['iban'])
            restored = AccountingDatabase(os.path.join(tmp, 'restored.db'))
            restored.import_from_json_file(backup)
            self.assertEqual(next(item for item in restored.list_cms_items('account') if item['id'] == first)['card_number'], card['card_number'])
            db.add_transaction({'title': 'Payment', 'amount_toman': 1000, 'account': card['code'], 'tx_type': 'expense'})
            with self.assertRaisesRegex(ValueError, 'card_in_use'):
                db.delete_cms_item(first)
            db.delete_cms_item(second)
            self.assertFalse(any(item['id'] == second for item in db.list_cms_items('account')))
