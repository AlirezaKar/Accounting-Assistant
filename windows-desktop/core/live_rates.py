"""
Free Live Exchange Rate Fetcher for the Windows Desktop App.
Uses zero-dependency urllib to query:
1. Public Iranian market USDT/Toman endpoints (Nobitex / TetherLand)
2. Free global currency & gold APIs (@fawazahmed0/currency-api on jsDelivr & open.er-api.com)
"""

import json
import urllib.request
from typing import Dict, Optional, Tuple

GLOBAL_USD_RATIOS: Dict[str, float] = {
    "EUR": 0.92,
    "GBP": 0.77,
    "TRY": 34.5,
    "AED": 3.6725,
    "CAD": 1.39,
    "JPY": 152.0,
    "CNY": 7.20,
    "XAU": 0.00036,  # Troy ounces of gold per 1 USD
}


def _http_get_json(url: str, timeout: float = 5.0) -> Optional[dict]:
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "AccountingAssistant/1.1"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None
    return None


def recalculate_from_usd_base(usd_toman: float) -> Dict[str, float]:
    base = float(usd_toman or 92500.0)
    rates: Dict[str, float] = {
        "USD": round(base),
        "EUR": round(base / max(GLOBAL_USD_RATIOS.get("EUR", 0.92), 0.0001)),
        "GBP": round(base / max(GLOBAL_USD_RATIOS.get("GBP", 0.77), 0.0001)),
        "TRY": round(base / max(GLOBAL_USD_RATIOS.get("TRY", 34.5), 0.0001)),
        "AED": round(base / max(GLOBAL_USD_RATIOS.get("AED", 3.6725), 0.0001)),
        "CAD": round(base / max(GLOBAL_USD_RATIOS.get("CAD", 1.39), 0.0001)),
        "JPY": round(base / max(GLOBAL_USD_RATIOS.get("JPY", 152.0), 0.0001)),
        "CNY": round(base / max(GLOBAL_USD_RATIOS.get("CNY", 7.20), 0.0001)),
    }
    xau = GLOBAL_USD_RATIOS.get("XAU", 0.00036)
    if xau > 0:
        usd_per_oz = 1.0 / xau
        gram_18k_usd = (usd_per_oz / 31.1034768) * 0.75
        rates["GOLD18"] = round(gram_18k_usd * base)
    return rates


def _positive(value) -> float:
    import math
    try:
        number = float(value)
        return number if math.isfinite(number) and number > 0 else 0.0
    except (TypeError, ValueError):
        return 0.0


def fetch_live_market_rates() -> Tuple[Dict[str, float], bool]:
    """Only publish rates when both the local market and global FX APIs succeed.

    The local USD proxy is USDT. Gold is omitted if the API has no gold quote.
    No default or manually entered rates are used on refresh failure.
    """
    usd_toman = 0.0
    nobitex = _http_get_json("https://api.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls")
    try:
        latest = _positive(nobitex["stats"]["usdt-rls"]["latest"])
        if latest > 100000:
            usd_toman = round(latest / 10)
    except (KeyError, TypeError):
        pass
    if not usd_toman:
        tl = _http_get_json("https://api.tetherland.com/currencies")
        try:
            price = _positive(tl["data"]["currencies"]["USDT"]["price"])
            if price > 10000:
                usd_toman = round(price)
        except (KeyError, TypeError):
            pass
    required = ("EUR", "GBP", "TRY", "AED", "CAD", "JPY", "CNY")
    fx = _http_get_json(
        "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json"
    )
    quotes = fx.get("usd", {}) if isinstance(fx, dict) else {}
    quotes = quotes if isinstance(quotes, dict) else {}
    ratios = {key: _positive(quotes.get(key.lower())) for key in required}
    gold = _positive(quotes.get("xau"))
    if not all(ratios.values()):
        er = _http_get_json("https://open.er-api.com/v6/latest/USD")
        quotes = er.get("rates", {}) if isinstance(er, dict) else {}
        quotes = quotes if isinstance(quotes, dict) else {}
        ratios = {key: _positive(quotes.get(key)) for key in required}
        gold = 0.0
    if not usd_toman or not all(ratios.values()):
        return {}, False
    rates = {"USD": usd_toman}
    rates.update({key: round(usd_toman / ratio) for key, ratio in ratios.items()})
    if gold:
        rates["GOLD18"] = round(usd_toman / gold / 31.1034768 * 0.75)
    return rates, True
