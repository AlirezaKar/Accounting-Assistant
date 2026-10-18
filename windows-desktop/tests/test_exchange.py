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
    def test_shortcuts_add_from_zero_and_existing_amount(self):
        import ast
        from types import SimpleNamespace
        root = Path(__file__).resolve().parent.parent / 'ui'
        cases = [
            ('converter_page.py', '_add_toman', '_parse_toman_input', 'toman_input', (1000,), 1000),
            ('transaction_dialog.py', '_add_amount', '_parse_raw_amount', 'amount_input', (1000,), 1000),
            ('analytics_page.py', '_add_million', '_parse_amt', 'target_input', (), 1000000),
            ('analytics_page.py', '_add_million', '_parse_amt', 'amount_input', (), 1000000),
        ]
        for file, method, parser, field, args, amount in cases:
            tree = ast.parse((root / file).read_text())
            methods = [node for node in ast.walk(tree) if isinstance(node, ast.FunctionDef) and node.name == method]
            node = next(node for node in methods if field in ast.unparse(node))
            module = ast.Module(body=[node], type_ignores=[])
            namespace = {}
            exec(compile(module, file, 'exec'), namespace)
            for initial in [0, 2500]:
                result = []
                obj = SimpleNamespace(**{parser: lambda: initial, field: SimpleNamespace(setText=result.append)})
                namespace[method](obj, *args)
                self.assertEqual(result, [f'{initial + amount:,}'])
