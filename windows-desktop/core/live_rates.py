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


def fetch_live_market_rates(fallback_usd_toman: float = 92500.0) -> Tuple[Dict[str, float], bool]:
    """
    Fetch latest open-market USD/Toman + global FX cross-rates.
    Returns (rates_dict, success_bool).
    """
    usd_toman = float(fallback_usd_toman or 92500.0)
    fetched_any = False

    # 1. Try Nobitex public market stats (RLS -> divide by 10 for Toman)
    nobitex = _http_get_json("https://api.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls")
    if nobitex and isinstance(nobitex.get("stats"), dict):
        pair = nobitex["stats"].get("usdt-rls", {})
        latest_rls = float(pair.get("latest") or 0)
        if latest_rls > 100000:
            usd_toman = round(latest_rls / 10.0)
            fetched_any = True

    # 2. Fallback to TetherLand public endpoint
    if not fetched_any:
        tl = _http_get_json("https://api.tetherland.com/currencies")
        if tl and isinstance(tl.get("data"), dict):
            usdt_info = tl["data"].get("currencies", {}).get("USDT", {})
            price = float(usdt_info.get("price") or 0)
            if price > 10000:
                usd_toman = round(price)
                fetched_any = True

    # 3. Fetch global cross-rates from jsDelivr currency-api or open.er-api.com
    fx = _http_get_json(
        "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json"
    )
    if fx and isinstance(fx.get("usd"), dict):
        u = fx["usd"]
        for k in ("eur", "gbp", "try", "aed", "cad", "jpy", "cny", "xau"):
            if u.get(k):
                GLOBAL_USD_RATIOS[k.upper()] = float(u[k])
        fetched_any = True
    else:
        er = _http_get_json("https://open.er-api.com/v6/latest/USD")
        if er and isinstance(er.get("rates"), dict):
            r = er["rates"]
            for k in ("EUR", "GBP", "TRY", "AED", "CAD", "JPY", "CNY"):
                if r.get(k):
                    GLOBAL_USD_RATIOS[k] = float(r[k])
            fetched_any = True

    return recalculate_from_usd_base(usd_toman), fetched_any
