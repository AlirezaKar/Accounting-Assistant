const { test } = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/exchange-rates');
const { fetchRates } = require('../server/modules/exchange/rates');

const fx = { EUR: 0.9, GBP: 0.8, TRY: 40, AED: 3.67, CAD: 1.4, JPY: 150, CNY: 7.2 };
const json = (data) => ({ ok: true, json: async () => data });

function request(method = 'GET') {
  const headers = new Map();
  const res = { setHeader: (key, value) => headers.set(key, value), end: (raw) => { res.body = JSON.parse(raw); } };
  return handler({ method }, res).then(() => ({ ...res, headers }));
}

test('the same-origin endpoint normalizes Nobitex rials and validates the USD feed', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert(options.signal instanceof AbortSignal);
    if (url.startsWith('https://apiv2.nobitex.ir/market/stats?')) {
      return json({ stats: { 'usdt-rls': { latest: '1000000' } } });
    }
    assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\//);
    const usd = Object.fromEntries(Object.entries(fx).map(([code, value]) => [code.toLowerCase(), value]));
    return json({ usd: { ...usd, xau: 0.0003 } });
  });
  const response = await request();
  assert.equal(response.statusCode, 200);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual(response.body, { ok: true, usdToman: 100000, ratios: { ...fx, XAU: 0.0003 } });
  const unsupported = await request('POST');
  assert.equal(unsupported.statusCode, 405);
  assert.equal(unsupported.headers.get('Allow'), 'GET');
});

test('fallbacks recover from network errors, invalid quotes and partial global data', async () => {
  const rates = await fetchRates(async (url) => {
    if (url.includes('nobitex')) throw new Error('unreachable');
    if (url.includes('tetherland')) return json({ data: { currencies: { USDT: { price: 'Infinity' } } } });
    if (url.includes('wallex')) return json({ result: { symbols: { USDTTMN: { stats: { lastPrice: '95000' } } } } });
    if (url.includes('jsdelivr')) return json({ usd: { eur: 0.9 } });
    if (url.includes('pages.dev')) return { ok: false, status: 503 };
    assert.match(url, /^https:\/\/open\.er-api\.com\//);
    return json({ rates: fx });
  });
  assert.deepEqual(rates, { usdToman: 95000, ratios: fx });
});

test('the endpoint reports a provider outage instead of returning fake rates', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 503 }));
  const response = await request();
  assert.equal(response.statusCode, 502);
  assert.deepEqual(response.body, { ok: false, fetchedIranMarket: false, fetchedGlobalFx: false });
});
