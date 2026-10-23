const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
global.localStorage = { getItem: () => null, setItem: () => {} };
require('../js/i18n.js');
require('./vault-helper.cjs').setupVault();
require('../js/store.js');
const store = window.AppStore;
require('node:test').before(async () => { await store.ready; });

test('word amounts contain Toman only', () => {
  for (const lang of ['fa', 'en']) {
    const words = window.AppI18n.tomanToWords(1250000, lang);
    assert(!/rial|ریال/i.test(words));
    assert.match(words, /Toman|تومان/);
  }
});

test('API refresh requires both market and global data; failure preserves rates and timestamp', async () => {
  const before = JSON.stringify(store.getCurrencies());
  const timestamp = store.getSettings().last_rate_update;
  global.fetch = async () => { throw new Error('offline'); };
  assert.equal((await store.fetchLiveExchangeRates()).ok, false);
  assert.equal(JSON.stringify(store.getCurrencies()), before);
  assert.equal(store.getSettings().last_rate_update, timestamp);
  global.fetch = async (url) => ({ ok: true, json: async () => url.includes('nobitex')
    ? { stats: { 'usdt-rls': { latest: '1000000' } } }
    : { usd: { eur: 0.9, gbp: 0.8, try: 40, aed: 3.67, cad: 1.4, jpy: 150, cny: 7.2, xau: 0.0003 } } });
  assert.equal((await store.fetchLiveExchangeRates()).ok, true);
  assert.equal(store.getCurrencies().find(c => c.code === 'USD').rate_toman, 100000);
  assert.equal(store.getCurrencies().find(c => c.code === 'EUR').rate_toman, 111111);
  assert.equal(store.getSettings().api_rates_verified, true);
  const valid = JSON.stringify(store.getCurrencies());
  const updated = store.getSettings().last_rate_update;
  global.fetch = async () => ({ ok: true, json: async () => ({ usd: { eur: 0.9 } }) });
  assert.equal((await store.fetchLiveExchangeRates()).ok, false);
  assert.equal(JSON.stringify(store.getCurrencies()), valid);
  assert.equal(store.getSettings().last_rate_update, updated);
});

test('amount shortcuts add to existing amounts, including zero', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(require.resolve('../js/app.js'), 'utf8');
  for (const [attribute, parser, input] of [
    ['data-g-increment', 'parseGoalAmt', 'targetEl'],
    ['data-ge-increment', 'parseEntryAmt', 'amtEl'],
    ['data-f-add', 'parseModalAmount', 'amountEl'],
  ]) {
    const start = source.indexOf(`    sheet.querySelectorAll("[${attribute}]")`);
    const end = source.indexOf('\n    });', start) + '\n    });'.length;
    assert(start > 0);
    for (const initial of [0, 2500]) {
      let click;
      const field = { value: '', dispatchEvent() {} };
      const context = {
        sheet: { querySelectorAll: () => [{ getAttribute: () => '1000', addEventListener: (_, fn) => { click = fn; } }] },
        [parser]: () => initial,
        [input]: field,
        document: { getElementById: () => ({}) },
        tomanToWords: () => '', lang: 'en', Event: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
      };
      vm.runInNewContext(source.slice(start, end), context);
      click();
      assert.equal(field.value, (initial + 1000).toLocaleString('en-US'));
    }
  }
});

test('zero multiplier shortcuts append three or six zeroes to the current amount', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(require.resolve('../js/app.js'), 'utf8');
  const start = source.indexOf('    sheet.querySelectorAll("[data-f-multiply]")');
  const end = source.indexOf('\n    });', start) + '\n    });'.length;
  assert(start > 0);
  for (const factor of [1000, 1000000]) {
    let click;
    const field = { value: '', focus() {}, dispatchEvent() {} };
    const context = {
      sheet: { querySelectorAll: () => [{ getAttribute: () => String(factor), addEventListener: (_, fn) => { click = fn; } }] },
      parseModalAmount: () => 25,
      amountEl: field,
      document: { getElementById: () => ({ textContent: '' }) },
      tomanToWords: () => '', lang: 'en', Event: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
    };
    vm.runInNewContext(source.slice(start, end), context);
    click();
    assert.equal(field.value, (25 * factor).toLocaleString('en-US'));
  }
});
