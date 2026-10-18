import json
import os
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.database import AccountingDatabase
from core.secure_storage import MAGIC, encrypt_backup, decrypt_backup
from core.jalali import jalali_days_in_month, jalali_to_gregorian, gregorian_to_jalali


class TestSecureStorage(unittest.TestCase):
    def test_database_is_encrypted_and_reopens_without_plaintext(self):
        with tempfile.TemporaryDirectory() as temp:
            path = temp + '/private.db'
            db = AccountingDatabase(path)
            db.save_bank_card({'name_fa': 'Private Card', 'card_number': '1234567890123456', 'iban': 'IR' + '1'*24})
            db.add_transaction({'title':'Private payment', 'amount_toman':123, 'notes':'Private note'})
            raw = Path(path).read_bytes()
            self.assertTrue(raw.startswith(MAGIC))
            for private in [b'1234567890123456', b'Private Card', b'Private payment', b'Private note', b'SQLite format 3']:
                self.assertNotIn(private, raw)
            reopened = AccountingDatabase(path)
            self.assertTrue(any(c['card_number'] == '1234567890123456' for c in reopened.list_cms_items('account')))
            # Missing or damaged key/data must fail closed, without replacing data.
            Path(path + '.key').unlink()
            with self.assertRaises(ValueError):
                AccountingDatabase(path)
            self.assertEqual(Path(path).read_bytes(), raw)

    def test_legacy_wal_database_migrates_and_reopens(self):
        import sqlite3
        with tempfile.TemporaryDirectory() as temp:
            path = temp + '/legacy.db'
            with sqlite3.connect(path) as conn:
                conn.execute('PRAGMA journal_mode=WAL')
                conn.execute('CREATE TABLE legacy_private (value TEXT)')
                conn.execute("INSERT INTO legacy_private VALUES ('secret')")
            conn.close()
            AccountingDatabase(path)
            reopened = AccountingDatabase(path)
            with reopened._connect() as conn:
                self.assertEqual(conn.execute('SELECT value FROM legacy_private').fetchone()[0], 'secret')
            self.assertNotIn(b'secret', Path(path).read_bytes())

    def test_backup_authentication(self):
        payload = {'private':'1234567890123456', 'unicode':'فارسی'}
        encrypted = encrypt_backup(payload, 'test-passphrase')
        self.assertNotIn(payload['private'], json.dumps(encrypted))
        self.assertEqual(decrypt_backup(encrypted, 'test-passphrase'), payload)
        with self.assertRaises(ValueError):
            decrypt_backup(encrypted, 'wrong-passphrase')
        encrypted['ciphertext'] = ('B' if encrypted['ciphertext'][0] == 'A' else 'A') + encrypted['ciphertext'][1:]
        with self.assertRaises(ValueError):
            decrypt_backup(encrypted, 'test-passphrase')

    def test_encrypted_file_backup_roundtrip(self):
        with tempfile.TemporaryDirectory() as temp:
            db = AccountingDatabase(temp + '/source.db')
            db.save_bank_card({'name_fa':'Portable card', 'card_number':'1234567890123456'})
            backup = temp + '/backup.json'
            db.export_to_json_file(backup, password='test-passphrase')
            self.assertNotIn('1234567890123456', Path(backup).read_text())
            restored = AccountingDatabase(temp + '/restored.db')
            restored.import_from_json_file(backup, password='test-passphrase')
            self.assertTrue(any(c['card_number'] for c in restored.list_cms_items('account')))


class TestJalaliPickerMath(unittest.TestCase):
    def test_month_lengths_and_leap_day(self):
        self.assertEqual(jalali_days_in_month(1399,12),30)
        self.assertEqual(jalali_days_in_month(1400,12),29)
        self.assertEqual(jalali_days_in_month(1403,12),30)
        for year in range(1398,1407):
            for month in range(1,13):
                length = jalali_days_in_month(year,month)
                self.assertEqual(length,31 if month<=6 else 30 if month<=11 else length)
                for day in [1,length]:
                    self.assertEqual(gregorian_to_jalali(*jalali_to_gregorian(year,month,day)),(year,month,day))
