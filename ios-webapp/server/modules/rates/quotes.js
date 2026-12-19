"use strict";

const FX_CODES = ["EUR", "GBP", "TRY", "AED", "CAD", "JPY", "CNY"];

async function fetchJson(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

async function getMarketPrice() {
  const market = await fetchJson("https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls");
  const rial = Number(market?.stats?.["usdt-rls"]?.latest);
  return Number.isFinite(rial) && rial > 100000 ? Math.round(rial / 10) : 0;
}

function readRatios(data) {
  if (!data) return null;
  const ratios = {};
  for (const code of [...FX_CODES, "XAU"]) {
    const rate = Number(data[code] ?? data[code.toLowerCase()]);
    if (Number.isFinite(rate) && rate > 0) ratios[code] = rate;
  }
  return FX_CODES.every((code) => ratios[code]) ? ratios : null;
}

async function getGlobalRates() {
  const primary = await fetchJson("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json");
  const ratios = readRatios(primary?.usd);
  if (ratios) return ratios;
  const backup = await fetchJson("https://open.er-api.com/v6/latest/USD");
  return readRatios(backup?.rates);
}

let cached;
let pending;

async function refreshQuotes() {
  const [usdToman, ratios] = await Promise.all([getMarketPrice(), getGlobalRates()]);
  const quote = { usdToman, ratios };
  if (usdToman && ratios) cached = { quote, expires: Date.now() + 30000 };
  return quote;
}

function getQuotes() {
  if (cached?.expires > Date.now()) return Promise.resolve(cached.quote);
  pending ??= refreshQuotes().finally(() => { pending = null; });
  return pending;
}

module.exports = { getQuotes };
