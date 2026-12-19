/**
 * Pure two-way currency conversion math.
 *
 * This TypeScript source is compiled as a classic browser script and preserves
 * the window.AppCurrency + CommonJS API used by the UI and tests.
 */
type CurrencyInput = Partial<CurrencyRecord>;

interface CurrencyUnit {
  code: string;
  symbol: string;
  flag: string;
  name_fa: string;
  name_en: string;
  rate_toman: number;
  hasRate: boolean;
}

interface CurrencyPair {
  from: string;
  to: string;
  amount: number;
}

interface ConversionRow {
  code: string;
  rate: number;
  value: number;
}

interface ConversionResult extends CurrencyPair {
  rate: number;
  total: number;
  direct: boolean;
  all: ConversionRow[];
}

interface CurrencyConverterApi {
  readonly TOMAN: Readonly<Omit<CurrencyUnit, "hasRate">>;
  buildUnits(currencies: unknown): CurrencyUnit[];
  findUnit(units: CurrencyUnit[], code: string): CurrencyUnit | null;
  rateBetween(units: CurrencyUnit[], fromCode: string, toCode: string): number;
  convertAmount(units: CurrencyUnit[], pair: CurrencyPair): ConversionResult;
  swapPair(pair: CurrencyPair | null | undefined, units: CurrencyUnit[]): CurrencyPair | null | undefined;
  parseAmount(text: unknown): number;
  decimalsFor(value: unknown, precision?: string): number;
  roundTo(value: unknown, decimals: number): number;
}

type CurrencyGlobal = typeof globalThis & { AppCurrency?: CurrencyConverterApi };

(function (root: CurrencyGlobal) {
  "use strict";

  const TOMAN: Readonly<Omit<CurrencyUnit, "hasRate">> = Object.freeze({
    code: "IRT",
    symbol: "تومان",
    flag: "🇮🇷",
    name_fa: "تومان",
    name_en: "Toman",
    rate_toman: 1
  });

  function decimalsFor(value: unknown, precision = "standard"): number {
    const n = Math.abs(Number(value) || 0);
    if (!Number.isFinite(n) || n === 0) return 0;
    if (precision === "integer" || n >= 1000) return 0;
    if (n >= 1) return 2;
    if (n >= 0.01) return 4;
    return 6;
  }

  function buildUnits(currencies: unknown): CurrencyUnit[] {
    const units: CurrencyUnit[] = [];
    const seen = new Set<string>();
    seen.add(TOMAN.code);
    const rows: unknown[] = Array.isArray(currencies) ? currencies : [];
    for (const row of rows) {
      if (!row) continue;
      const currency = row as CurrencyInput;
      if (!currency.code || seen.has(currency.code)) continue;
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

  function findUnit(units: CurrencyUnit[], code: string): CurrencyUnit | null {
    return units.find((unit) => unit.code === code) || null;
  }

  function rateBetween(units: CurrencyUnit[], fromCode: string, toCode: string): number {
    const from = findUnit(units, fromCode);
    const to = findUnit(units, toCode);
    if (!from || !to) return 0;
    const fromRate = Number(from.rate_toman);
    const toRate = Number(to.rate_toman);
    if (!(fromRate > 0) || !(toRate > 0)) return 0;
    if (fromCode === toCode) return 1;
    return fromRate / toRate;
  }

  function convertAmount(units: CurrencyUnit[], { from, to, amount }: CurrencyPair): ConversionResult {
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

  function swapPair(pair: CurrencyPair | null | undefined, units: CurrencyUnit[]): CurrencyPair | null | undefined {
    if (!pair) return pair;
    const amount = Number(pair.amount) > 0 ? Number(pair.amount) : 0;
    const rate = rateBetween(units, pair.from, pair.to);
    const converted = amount > 0 && rate > 0 ? amount * rate : amount;
    return {
      from: pair.to,
      to: pair.from,
      amount: converted ? roundTo(converted, decimalsFor(converted)) : 0
    };
  }

  function roundTo(value: unknown, decimals: number): number {
    const factor = Math.pow(10, Math.max(0, Math.min(12, Math.floor(decimals))));
    return Math.round((Number(value) || 0) * factor) / factor;
  }

  function parseAmount(text: unknown): number {
    const ascii = String(text === null || text === undefined ? "" : text)
      .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
      .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
      .replace(/[٫٬,\s]/g, (character) => (character === "٫" ? "." : ""))
      .replace(/[^\d.]/g, "");
    if (!ascii) return 0;
    const value = Number(ascii);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  const api: CurrencyConverterApi = {
    TOMAN,
    buildUnits,
    findUnit,
    rateBetween,
    convertAmount,
    swapPair,
    parseAmount,
    decimalsFor,
    roundTo
  };

  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.AppCurrency = api;
})(typeof window !== "undefined" ? window : globalThis);
