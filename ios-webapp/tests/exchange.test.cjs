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

// Pulls a top-level function out of app.js (a browser IIFE) so its behaviour can
// be exercised directly.
function extractFunction(source, name) {
  const at = source.indexOf(`  function ${name}(`);
  if (at < 0) return '';
  const brace = source.indexOf('{', at);
  let depth = 0;
  for (let i = brace; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(at, i + 1);
    }
  }
  return '';
}

// Runs bindAmountEntry() against a tiny fake DOM: one amount input, one words
// element and the chips rendered for that input.
function amountBinder(source, { adders = [], multipliers = [], id = 'amount' } = {}) {
  const field = { value: '', focus() {}, dispatchEvent() {}, addEventListener() {} };
  const words = { textContent: '' };
  const clicks = { add: [], multiply: [] };
  const chips = (kind, list) =>
    list.map((value) => {
      const index = clicks[kind].length;
      clicks[kind].push(null);
      return {
        getAttribute: () => String(value),
        addEventListener: (_, handler) => { clicks[kind][index] = handler; }
      };
    });
  const addChips = chips('add', adders);
  const mulChips = chips('multiply', multipliers);
  const context = {
    document: { getElementById: (target) => (target === id ? field : words) },
    sheet: {
      querySelectorAll: (selector) => (selector.includes('data-amount-add') ? addChips : mulChips)
    },
    toEnglishDigits: window.AppI18n.toEnglishDigits,
    tomanToWords: () => 'words',
    formatAmountTyping: () => {},
    Event: class { constructor(type, options) { this.type = type; Object.assign(this, options); } }
  };
  require('node:vm').runInNewContext(`(${extractFunction(source, 'bindAmountEntry')})`, context)(context.sheet, {
    id,
    wordsId: 'words',
    lang: 'en'
  });
  return {
    field,
    words,
    set: (value) => { field.value = value; },
    clickAdd: (index) => clicks.add[index](),
    clickMultiply: (index) => clicks.multiply[index]()
  };
}

test('every Toman amount form uses one shared amount block', () => {
  const fs = require('node:fs');
  const source = fs.readFileSync(require.resolve('../js/app.js'), 'utf8');
  // The transaction, goal and goal-entry sheets all render the same helper, so
  // their additive chips and zero multipliers can never fall out of step.
  for (const id of ['fAmount', 'gTarget', 'geAmount']) {
    assert.match(source, new RegExp(`amountEntryHtml\\(\\{[^}]*id: "${id}"`), `${id} uses the shared amount block`);
  }
  assert.equal((source.match(/amountEntryHtml\(\{/g) || []).length, 3);
  assert.match(source, /const AMOUNT_MULTIPLIERS = \[/);
  assert.match(source, /data-amount-multiply="\$\{opts\.id\}"/);
  // The old per-form shortcut handlers are gone.
  assert.doesNotMatch(source, /data-g-increment|data-g-set/);
  assert.doesNotMatch(source, /data-ge-increment|data-ge-set/);
  assert.doesNotMatch(source, /data-f-add|data-f-multiply/);
});

test('amount shortcuts add to existing amounts, including zero', () => {
  const source = require('node:fs').readFileSync(require.resolve('../js/app.js'), 'utf8');
  for (const initial of ['', '2,500', '0']) {
    const binder = amountBinder(source, { adders: [1000], multipliers: [1000, 1000000] });
    binder.set(initial);
    binder.clickAdd(0);
    const expected = initial ? Number(initial.replace(/,/g, '')) + 1000 : 1000;
    assert.equal(binder.field.value, expected.toLocaleString('en-US'));
  }
  // "+ ۱ میلیون" on top of an already large amount keeps both.
  const binder = amountBinder(source, { adders: [1000000] });
  binder.set('2,500,000');
  binder.clickAdd(0);
  assert.equal(binder.field.value, '3,500,000');
});

test('zero multiplier shortcuts append three or six zeroes to the current amount', () => {
  const source = require('node:fs').readFileSync(require.resolve('../js/app.js'), 'utf8');
  for (const factor of [1000, 1000000]) {
    const binder = amountBinder(source, { multipliers: [factor] });
    binder.set('25');
    binder.clickMultiply(0);
    assert.equal(binder.field.value, (25 * factor).toLocaleString('en-US'));
  }
  // Nothing entered yet: the multipliers leave the field empty instead of "0".
  const empty = amountBinder(source, { multipliers: [1000, 1000000] });
  empty.clickMultiply(0);
  assert.equal(empty.field.value, '');
});
