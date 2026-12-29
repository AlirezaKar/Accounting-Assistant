"use strict";

const FX_CODES = ["EUR", "GBP", "TRY", "AED", "CAD", "JPY", "CNY"];

function positive(value) {
  if (typeof value !== "number" && typeof value !== "string") return 0;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function usdRatios(raw, keyFor) {
  const ratios = Object.fromEntries(FX_CODES.map((code) => [code, positive(raw?.[keyFor(code)])]));
  if (!Object.values(ratios).every(Boolean)) return null;
  const gold = positive(raw?.[keyFor("XAU")]);
  if (gold) ratios.XAU = gold;
  return ratios;
}

const marketFeeds = [
  ["https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls",
    (data) => positive(data?.stats?.["usdt-rls"]?.latest) / 10],
  ["https://api.tetherland.com/currencies",
    (data) => positive(data?.data?.currencies?.USDT?.price)],
  ["https://api.wallex.ir/v1/markets",
    (data) => positive(data?.result?.symbols?.USDTTMN?.stats?.lastPrice)]
];
const fxFeeds = [
  ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
    (data) => usdRatios(data?.usd, (code) => code.toLowerCase())],
  ["https://latest.currency-api.pages.dev/v1/currencies/usd.json",
    (data) => usdRatios(data?.usd, (code) => code.toLowerCase())],
  ["https://open.er-api.com/v6/latest/USD", (data) => usdRatios(data?.rates, (code) => code)]
];

async function firstValid(feeds, fetchImpl, validate = Boolean) {
  for (const [url, parse] of feeds) {
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(4000)
      });
      if (!response.ok) continue;
      const value = parse(await response.json());
      if (validate(value)) return value;
    } catch (_) {
      // Network, timeout or non-JSON response: try the next fixed provider.
    }
  }
  return null;
}

async function fetchRates(fetchImpl = globalThis.fetch) {
  const [market, ratios] = await Promise.all([
    firstValid(marketFeeds, fetchImpl, (value) => value > 10000),
    firstValid(fxFeeds, fetchImpl)
  ]);
  return { usdToman: market ? Math.round(market) : null, ratios };
}

module.exports = { fetchRates };
