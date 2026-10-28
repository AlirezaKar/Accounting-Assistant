"""API-only exchange rate regression tests (no network required)."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.live_rates import fetch_live_market_rates


class TestExchangeRates(unittest.TestCase):
    @patch('core.live_rates._http_get_json', return_value=None)
    def test_offline_has_no_default_rates(self, get):
        self.assertEqual(fetch_live_market_rates(), ({}, False))

    def test_requires_both_sources(self):
        market = {'stats': {'usdt-rls': {'latest': '1000000'}}}
        fx = {'usd': dict(eur=.9, gbp=.8, try_=40, aed=3.67, cad=1.4, jpy=150, cny=7.2, xau=.0003)}
        fx['usd']['try'] = 40
        with patch('core.live_rates._http_get_json', side_effect=[market, fx]):
            rates, success = fetch_live_market_rates()
        self.assertTrue(success)
        self.assertEqual(rates['USD'], 100000)
        self.assertEqual(rates['EUR'], 111111)
        self.assertGreater(rates['GOLD18'], 0)
        with patch('core.live_rates._http_get_json', side_effect=[market, None, None]):
            self.assertEqual(fetch_live_market_rates(), ({}, False))
        with patch('core.live_rates._http_get_json', side_effect=[None, None, fx]):
            self.assertEqual(fetch_live_market_rates(), ({}, False))

    def test_fallback_has_no_fabricated_gold(self):
        fx = {'rates': dict(EUR=.9, GBP=.8, TRY=40, AED=3.67, CAD=1.4, JPY=150, CNY=7.2)}
        with patch('core.live_rates._http_get_json', side_effect=[None, {'data': {'currencies': {'USDT': {'price': 100000}}}}, None, fx]):
            rates, success = fetch_live_market_rates()
        self.assertTrue(success)
        self.assertNotIn('GOLD18', rates)


class TestAmountShortcuts(unittest.TestCase):
    """Every Toman form shares one amount widget with the same shortcuts."""

    UI = Path(__file__).resolve().parent.parent / "ui"

    def _method(self, class_name: str, method: str):
        import ast
        tree = ast.parse((self.UI / "form_helpers.py").read_text())
        cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == class_name)
        node = next(n for n in cls.body if isinstance(n, ast.FunctionDef) and n.name == method)
        namespace = {}
        exec(compile(ast.Module(body=[node], type_ignores=[]), "form_helpers.py", "exec"), namespace)
        return namespace[method]

    def test_the_three_amount_forms_use_the_shared_widget(self):
        transaction = (self.UI / "transaction_dialog.py").read_text()
        analytics = (self.UI / "analytics_page.py").read_text()
        self.assertIn("AmountEntry(", transaction)
        # Goal + goal entry.
        self.assertEqual(analytics.count("AmountEntry("), 2)
        # The old one-off "+ million" helpers are gone.
        self.assertNotIn("_add_million", analytics)

    def test_shortcuts_add_from_zero_and_existing_amount(self):
        from types import SimpleNamespace
        add = self._method("AmountEntry", "add")
        for initial in (0, 2500):
            written = []
            obj = SimpleNamespace(
                amount=lambda initial=initial: initial,
                set_amount=written.append,
            )
            add(obj, 1000)
            self.assertEqual(written, [initial + 1000])

    def test_zero_multipliers_scale_the_current_amount(self):
        from types import SimpleNamespace
        multiply = self._method("AmountEntry", "multiply")
        for factor in (1000, 1000000):
            written = []
            obj = SimpleNamespace(
                amount=lambda: 25,
                set_amount=written.append,
                input=SimpleNamespace(setFocus=lambda: None),
            )
            multiply(obj, factor)
            self.assertEqual(written, [25 * factor])

    def test_every_dialog_offers_a_one_tap_clear(self):
        for file in ("transaction_dialog.py", "analytics_page.py", "bank_cards.py",
                     "dashboard_page.py", "cms_page.py", "converter_page.py",
                     "transactions_page.py", "main_window.py"):
            self.assertIn("enable_clear_buttons", (self.UI / file).read_text(), file)
