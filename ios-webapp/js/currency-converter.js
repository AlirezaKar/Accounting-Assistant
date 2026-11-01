/**
 * Two-way currency converter maths, shared by the app and its tests.
 *
 * One currency table (what the store holds: an amount of Toman per unit) is
 * turned into a *graph of units*, so every pair can be converted through Toman
 * — Toman itself is simply the unit whose rate is 1. That means "JPY → EUR"
 * needs no second table and can never disagree with "JPY → Toman".
 *
 * Kept free of DOM and storage access on purpose: it is pure so it can be
 * unit-tested with node, and it is the single place exchange maths lives.
 */
(function (root) {
  "use strict";

  const TOMAN = Object.freeze({
    code: "IRT",
    symbol: "تومان",
    flag: "🇮🇷",
    name_fa: "تومان",
    name_en: "Toman",
    rate_toman: 1
  });

  // How many digits a converted amount is shown with. Fiat pairs are quoted to
  // the satoshi-free precision people actually read: 2 for normal money, 4 for
  // the small numbers you get when a cheap currency meets an expensive one.
  function decimalsFor(value, precision = "standard") {
    const n = Math.abs(Number(value) || 0);
    if (!Number.isFinite(n) || n === 0) return 0;
    if (precision === "integer" || n >= 1000) return 0;
    if (n >= 1) return 2;
    if (n >= 0.01) return 4;
    return 6;
  }

  /**
   * The conversion graph: every currency the store knows plus Toman.
   *
   * A currency without a rate is kept in the list on purpose — hiding it would
   * look like the app lost it. `hasRate` lets the UI mark it as "no rate" and
   * show a dash instead of inventing a number.
   */
  function buildUnits(currencies) {
    const units = [];
    const seen = new Set([TOMAN.code]);
    for (const currency of Array.isArray(currencies) ? currencies : []) {
      if (!currency || !currency.code || seen.has(currency.code)) continue;
      seen.add(currency.code);
      const rate = Number(currency.rate_toman);
      units.push({
        code: currency.code,
        symbol: currency.symbol || currency.code,
        flag: currency.flag || "",
        name_fa: currency.name_fa || currency.code,
        name_en: currency.name_en || currency.code,
        rate_toman: Number.isFinite(rate) && rate > 0 ? rate : 0,
        hasRate: Number.isFinite(rate) && rate > 0
      });
    }
    // Toman is the hub: it is always offered, even before any rate arrives.
    units.push({ ...TOMAN, hasRate: true });
    return units;
  }

  function findUnit(units, code) {
    return units.find((unit) => unit.code === code) || null;
  }

  /**
   * How many `toCode` one `fromCode` is worth. Returns 0 when either side has no
   * rate, so the UI can say "—" instead of showing a wrong number.
   */
  function rateBetween(units, fromCode, toCode) {
    const from = findUnit(units, fromCode);
    const to = findUnit(units, toCode);
    if (!from || !to) return 0;
    const fromRate = Number(from.rate_toman);
    const toRate = Number(to.rate_toman);
    if (!(fromRate > 0) || !(toRate > 0)) return 0;
    if (fromCode === toCode) return 1;
    return fromRate / toRate;
  }

  /**
   * Converts `amount` between two units over the whole table at once.
   *
   * `all` is every other unit in the same table expressed in the same amount —
   * the "and here is what that is in the rest of the world" strip under the
   * pair. `effective` is what actually got converted: when a rate is missing the
   * amount is carried through Toman and `direct` says which route was used.
   */
  function convertAmount(units, { from, to, amount }) {
    const value = Number(amount);
    const safe = Number.isFinite(value) && value > 0 ? value : 0;
    const rate = rateBetween(units, from, to);
    const total = safe > 0 && rate > 0 ? safe * rate : 0;
    return {
      amount: safe,
      from,
      to,
      rate,
      total,
      direct: from !== to && rate > 0,
      all: units
        .filter((unit) => unit.code !== from)
        .map((unit) => {
          const unitRate = rateBetween(units, from, unit.code);
          return { code: unit.code, rate: unitRate, value: unitRate > 0 ? safe * unitRate : 0 };
        })
    };
  }

  /**
   * The other direction of a pair, for the swap button.
   *
   * The number that was the *answer* becomes the number you now *have*: 100 JPY
   * → 0.58 EUR becomes 0.58 EUR → 100 JPY, so the headline value on screen
   * never changes meaning when the currencies change places.
   */
  function swapPair(pair, units) {
    if (!pair) return pair;
    const amount = Number(pair.amount) > 0 ? Number(pair.amount) : 0;
    const rate = rateBetween(units, pair.from, pair.to);
    const converted = amount > 0 && rate > 0 ? amount * rate : amount;
    // The swapped-in amount is rounded exactly the way it was displayed, so the
    // number that moves into the box is the number the user just read.
    return {
      from: pair.to,
      to: pair.from,
      amount: converted ? roundTo(converted, decimalsFor(converted)) : 0
    };
  }

  function roundTo(value, decimals) {
    const factor = Math.pow(10, Math.max(0, Math.min(12, Math.floor(decimals))));
    return Math.round((Number(value) || 0) * factor) / factor;
  }

  /** Parses what a person typed in either language into a plain number. */
  function parseAmount(text) {
    const ascii = String(text === null || text === undefined ? "" : text)
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[٫٬,\s]/g, (c) => (c === "٫" ? "." : ""))
      .replace(/[^\d.]/g, "");
    if (!ascii) return 0;
    const value = Number(ascii);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  const api = { TOMAN, buildUnits, findUnit, rateBetween, convertAmount, swapPair, parseAmount, decimalsFor, roundTo };

  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.AppCurrency = api;
})(typeof window !== "undefined" ? window : globalThis);
