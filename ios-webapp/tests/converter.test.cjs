// The two-way currency converter: the exchange maths on its own, the page that
// renders it, and the layout rules that keep the pair readable on an iPhone.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..') + '/';
const AppCurrency = require('../js/currency-converter.js');

// A table shaped like the one the store keeps: Toman per one unit.
const units = AppCurrency.buildUnits([
  { code: 'USD', flag: '🇺🇸', name_fa: 'دلار', name_en: 'US Dollar', rate_toman: 100000 },
  { code: 'EUR', flag: '🇪🇺', name_fa: 'یورو', name_en: 'Euro', rate_toman: 111111 },
  { code: 'JPY', flag: '🇯🇵', name_fa: 'ین', name_en: 'Yen', rate_toman: 645 },
  { code: 'GOLD18', flag: '🪙', name_fa: 'طلا', name_en: 'Gold', rate_toman: 0 }
]);

test('every currency the app holds is a unit, Toman included', () => {
  assert.deepEqual(units.map((u) => u.code), ['USD', 'EUR', 'JPY', 'GOLD18', 'IRT']);
  const toman = AppCurrency.findUnit(units, 'IRT');
  assert.equal(toman.rate_toman, 1);
  // A currency the refresh could not price is still listed, flagged, not hidden.
  assert.equal(AppCurrency.findUnit(units, 'GOLD18').hasRate, false);
});

test('rates are read from the Toman hub, so every pair agrees with Toman', () => {
  // USD → EUR through Toman: 100000 / 111111.
  assert.equal(AppCurrency.rateBetween(units, 'USD', 'EUR'), 100000 / 111111);
  assert.equal(AppCurrency.rateBetween(units, 'JPY', 'IRT'), 645);
  assert.equal(AppCurrency.rateBetween(units, 'IRT', 'IRT'), 1);
  // No price means no invented number.
  assert.equal(AppCurrency.rateBetween(units, 'GOLD18', 'IRT'), 0);
  assert.equal(AppCurrency.rateBetween(units, 'JPY', 'NOPE'), 0);
});

test('a conversion answers the pair and every other unit at once', () => {
  const converted = AppCurrency.convertAmount(units, { from: 'JPY', to: 'EUR', amount: 100 });
  assert.equal(converted.total, 100 * (645 / 111111));
  assert.equal(converted.rate, 645 / 111111);
  assert.equal(converted.direct, true);
  const byCode = Object.fromEntries(converted.all.map((row) => [row.code, row]));
  // The strip below the pair: Toman and the dollar are the two people look for.
  assert.equal(byCode.IRT.value, 64500);
  assert.equal(byCode.USD.value, 100 * (645 / 100000));
  assert.equal(byCode.from, undefined, 'the amount you typed in is not repeated');
  // A unit with no price is listed with no value instead of a zero that reads
  // like it is worth nothing.
  assert.equal(byCode.GOLD18.rate, 0);
  assert.equal(byCode.GOLD18.value, 0);
});

test('swapping shows the answer as the new amount, both ways', () => {
  const one = AppCurrency.swapPair({ from: 'JPY', to: 'EUR', amount: 100 }, units);
  assert.equal(one.from, 'EUR');
  assert.equal(one.to, 'JPY');
  // 0.58 EUR really is 100 JPY: no drift from rounding the swap.
  assert.equal(one.amount, 0.5805);
  const back = AppCurrency.swapPair(one, units);
  assert.deepEqual([back.from, back.to, back.amount], ['JPY', 'EUR', 100]);
  // Toman ⇄ foreign works the same way round.
  assert.deepEqual(AppCurrency.swapPair({ from: 'USD', to: 'IRT', amount: 2 }, units), { from: 'IRT', to: 'USD', amount: 200000 });
});

test('typed amounts are read in either language', () => {
  assert.equal(AppCurrency.parseAmount('۱۲٬۳۴۵'), 12345);
  assert.equal(AppCurrency.parseAmount('1,234.5'), 1234.5);
  assert.equal(AppCurrency.parseAmount('٠٫٥'), 0.5);
  assert.equal(AppCurrency.parseAmount(''), 0);
  assert.equal(AppCurrency.parseAmount('-5'), 5);
});

test('decimals fit what is being read', () => {
  assert.equal(AppCurrency.decimalsFor(17226.5), 0);
  assert.equal(AppCurrency.decimalsFor(42.5), 2);
  assert.equal(AppCurrency.decimalsFor(0.5805), 4);
  assert.equal(AppCurrency.decimalsFor(0.0001234), 6);
});

// --- the page itself ------------------------------------------------------

async function openConverter() {
  const { JSDOM } = require('jsdom');
  const { indexedDB } = require('fake-indexeddb');
  const { webcrypto } = require('node:crypto');
  const dom = new JSDOM(fs.readFileSync(root + 'index.html', 'utf8'), {
    url: 'https://test.local', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  const errors = [];
  w.addEventListener('error', (event) => errors.push(String(event.error && event.error.stack || event.message)));
  w.alert = () => {};
  w.confirm = () => true;
  Object.defineProperty(w, 'crypto', { value: webcrypto });
  w.indexedDB = indexedDB;
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  w.setInterval = () => 0;
  for (const file of ['i18n', 'currency-converter', 'secure-storage', 'store', 'jalali-picker', 'biometric', 'app']) {
    w.eval(fs.readFileSync(root + 'js/' + file + '.js', 'utf8'));
  }
  await w.AppStore.ready;
  await new Promise((resolve) => setTimeout(resolve, 20));
  d.getElementById('btnTutorialSkip').click();
  w.AppStore.updateSetting('api_rates_verified', true);
  w.AppStore.updateCurrencyRates({ USD: 100000, EUR: 111111, JPY: 645 });
  d.querySelector('[data-tab="more"]').click();
  d.querySelector('#iosContent [data-go-tab="converter"]').click();
  const q = (selector) => d.querySelector(selector);
  const type = (value) => {
    const input = q('#convFromAmount');
    input.value = value;
    input.dispatchEvent(new w.Event('input'));
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 120));
  return { w, d, q, type, settle, errors, close: () => w.close() };
}

test('the converter is a two-sided pair with a swap, not a one-way box', async () => {
  const page = await openConverter();
  try {
    const { d, q } = page;
    // Both sides have their own amount/answer and their own currency picker.
    assert.equal(d.querySelectorAll('#iosContent input').length, 1, 'one amount to type');
    assert.equal(q('#convFromCurrency').value, 'USD');
    assert.equal(q('#convToCurrency').value, 'IRT', 'the familiar foreign → Toman pair opens first');
    assert(q('#btnSwapCurrencies'), 'the pair has its swap control');
    assert(q('#convToResult').textContent.trim() !== '', 'the answer is there before typing');
    // The title moves with the pair: rate line names both units.
    assert.match(q('#convRateLine').textContent, /USD/);
    assert.match(q('#convRateLine').textContent, /IRT/);
    // "1 USD = 100,000 IRT": one unit of the left side, in the right side.
    assert.match(q('#convRateLine').textContent, /(۱|1)\s*USD/);
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

test('typing converts live, in the direction the pair points', async () => {
  const page = await openConverter();
  try {
    const { q, type, settle, w } = page;
    type('2');
    await settle();
    // 2 USD at 100,000 Toman, rendered in the Persian UI.
    assert.equal(q('#convToResult').textContent.trim(), w.AppI18n.formatNumber(200000, 'fa'));
    assert.equal(q('#convResultWords').textContent.trim(), w.AppI18n.tomanToWords(200000, 'fa'));

    // Foreign → foreign needs no extra mode switch.
    q('#convFromCurrency').value = 'JPY';
    q('#convFromCurrency').dispatchEvent(new w.Event('change'));
    q('#convToCurrency').value = 'EUR';
    q('#convToCurrency').dispatchEvent(new w.Event('change'));
    type('100');
    await settle();
    const expected = 100 * (645 / 111111);
    assert.equal(q('#convToResult').textContent.trim(), w.AppI18n.formatNumber(expected, 'fa', 4));
    // A foreign-currency answer is not read out in Toman words.
    assert.equal(q('#convResultWords').hidden, true);

    // Below the pair, the same amount is already in Toman and in dollars.
    const rows = [...page.d.querySelectorAll('.conv-other-row')];
    const codes = rows.map((row) => row.getAttribute('data-conv-set'));
    assert.deepEqual(codes.slice(0, 2), ['IRT', 'USD'], 'Toman and the dollar lead the list');
    assert.equal(rows.find((row) => row.getAttribute('data-conv-set') === 'IRT').textContent.includes(w.AppI18n.formatNumber(64500, 'fa')), true);
  } finally {
    page.close();
  }
});

test('the swap button moves the answer into the amount box and flips the pickers', async () => {
  const page = await openConverter();
  try {
    const { q, type, settle, w } = page;
    type('100');
    await settle();
    page.d.querySelector('#btnSwapCurrencies').click();
    await settle();
    assert.equal(q('#convFromCurrency').value, 'IRT');
    assert.equal(q('#convToCurrency').value, 'USD');
    assert.equal(q('#convFromAmount').value, '10,000,000', 'the Toman answer becomes the amount to convert back');
    // …and it converts back to the same 100 USD, so swap twice is a no-op.
    assert.equal(q('#convToResult').textContent.trim(), w.AppI18n.formatNumber(100, 'fa'), 'it converts back to the 100 USD');

    // Picking the currency already on the other side turns the pair around
    // instead of leaving the same unit on both lines: "actually I have dollars"
    // means USD → Toman, with the dollar amount that was already on screen.
    q('#convFromCurrency').value = 'USD';
    q('#convFromCurrency').dispatchEvent(new w.Event('change'));
    assert.equal(q('#convFromCurrency').value, 'USD');
    assert.equal(q('#convToCurrency').value, 'IRT');
    assert.equal(q('#convFromAmount').value, '100', 'the dollars you were looking at become the amount');
    assert.equal(q('#convToResult').textContent.trim(), w.AppI18n.formatNumber(10000000, 'fa'));
  } finally {
    page.close();
  }
});

test('tapping a row in the list below makes that currency the target', async () => {
  const page = await openConverter();
  try {
    const { q, type, settle, w } = page;
    type('10');
    await settle();
    const row = page.d.querySelector('.conv-other-row[data-conv-set="CAD"]');
    row.dispatchEvent(new w.Event('click', { bubbles: true }));
    await settle();
    assert.equal(q('#convToCurrency').value, 'CAD');
    assert.equal(q('#convToResult').textContent.trim(), w.AppI18n.formatNumber(10 * (100000 / 66200), 'fa', 2));
  } finally {
    page.close();
  }
});

test('an unpriced currency says so instead of showing a wrong number', async () => {
  const page = await openConverter();
  try {
    const { q, settle, w, d } = page;
    // A refresh that could not price gold leaves rate 0 on the saved unit (the
    // store keeps the old number rather than zeroing a good rate).
    w.AppStore.getCurrencies().find(c => c.code === 'GOLD18').rate_toman = 0;
    // Force a fresh render with the zero rate in place.
    d.querySelector('[data-tab="more"]').click();
    d.querySelector('#iosContent [data-go-tab="converter"]').click();
    q('#convToCurrency').value = 'GOLD18';
    q('#convToCurrency').dispatchEvent(new w.Event('change'));
    await settle();
    assert.equal(q('#convToResult').textContent.trim(), '—');
    assert.equal(q('#convNoRate').hidden, false);
    assert.match(q('#convNoRate').textContent, /GOLD18/);
    // The option is still listed, and says why it shows a dash.
    assert.match(q('#convToCurrency option[value="GOLD18"]').textContent, /GOLD18/);
  } finally {
    page.close();
  }
});

test('the pair and its numbers keep their layout rules', () => {
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  const block = (marker) => {
    const at = css.indexOf(marker);
    assert.notEqual(at, -1, `missing CSS rule: ${marker}`);
    const open = css.indexOf('{', at);
    const close = css.indexOf('}', open);
    return css.slice(open, close);
  };
  // The label and its currency picker share the head line; the amount gets the
  // whole width below it, so a long Persian currency name can never squeeze it.
  const head = block('\n.conv-leg-head {');
  assert.match(head, /display:\s*flex/);
  assert.match(head, /justify-content:\s*space-between/);
  const amount = block('\n.conv-amount {');
  assert.match(amount, /font-size:\s*3\dpx/);
  assert.match(amount, /font-variant-numeric:\s*tabular-nums/);
  assert.match(amount, /width:\s*100%/);
  // Big numbers wrap inside the card instead of pushing it wider than the phone.
  assert.match(block('\noutput.conv-amount {'), /overflow-wrap:\s*anywhere/);
  assert.match(block('\n.conv-currency {'), /max-width:\s*\d+%/);
  // The swap control stays a comfortable tap target.
  const swap = block('\n.conv-swap-btn {');
  assert.match(swap, /min-height:\s*3[6-9]px|min-height:\s*4[0-9]px/);
  assert.match(swap, /border-radius:\s*var\(--radius-pill\)/);
  // Rows in the "same amount elsewhere" strip are full-width tap targets.
  assert.match(block('\n.conv-other-row {'), /min-height:\s*44px/);
  // Screen-reader-only labels exist, since the pickers are named by their line.
  assert.match(block('\n.visually-hidden {'), /clip-path:\s*inset\(50%\)/);
  // The page code and the stylesheet ship with a cache-busted URL, and sw.js
  // lists the new script so it is there offline too.
  const html = fs.readFileSync(root + 'index.html', 'utf8');
  assert.match(html, /js\/currency-converter\.js\?v=/);
  const sw = fs.readFileSync(root + 'sw.js', 'utf8');
  assert.match(sw, /js\/currency-converter\.js\?v=/);
});

// --- notices, keyboard layout and the CMS pickers -------------------------

test('every notice carries a close that takes it away at once', () => {
  const app = fs.readFileSync(root + 'js/app.js', 'utf8');
  const html = fs.readFileSync(root + 'index.html', 'utf8');
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  // The toast has the same ✕ as the text fields, wired once at boot.
  assert.match(html, /id="btnDismissToast"/);
  assert.match(html, /class="ios-toast-text" id="iosToastText"/);
  assert.match(app, /function hideToast\(\)/);
  assert.match(app, /getElementById\("btnDismissToast"\)/);
  // Inline warnings are marked, and one module-level handler closes any of them.
  assert.match(app, /function bindNoticeCloses\(root\)/);
  assert.match(app, /data-notice/);
  assert.match(app, /function closeNotice\(node\)/);
  // The toast must be clickable while it is showing (it used to be a dead pill).
  assert.match(css, /\.ios-toast\.show \{[^}]*pointer-events:\s*auto/s);
  assert.match(css, /\.notice-close \{/);
});

test('the section under the keyboard is the visual viewport, not the layout one', () => {
  const app = fs.readFileSync(root + 'js/app.js', 'utf8');
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  // The shell, the sheet and the centred windows follow visualViewport while a
  // keyboard is up, and the dock gives its strip to the form.
  assert.match(css, /body\.kb-open \.app-shell \{[^}]*height:\s*var\(--vv-height/s);
  assert.match(css, /body\.kb-open \.ios-sheet \{[^}]*max-height:\s*calc\(var\(--vv-height/s);
  assert.match(css, /body\.kb-open \.ios-toast \{[^}]*bottom:\s*calc\(var\(--kb-height/s);
  // The measurement itself, and the field being typed in is scrolled into view.
  assert.match(app, /const keyboard = Math\.max\(0, Math\.round\(layoutHeight - visible - top\)\)/);
  assert.match(app, /function keepFocusedFieldVisible\(\)/);
});

test('a CMS item can take any icon and any colour, not just the presets', () => {
  const app = fs.readFileSync(root + 'js/app.js', 'utf8');
  const html = fs.readFileSync(root + 'index.html', 'utf8');
  const i18n = fs.readFileSync(root + 'js/i18n.js', 'utf8');
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  // A free text field for the icon, with the current glyph shown in the grid.
  assert.match(html, /id="quickCreateIconCustom"/);
  assert.match(app, /function normalizeCustomIcon\(value\)/);
  assert.match(app, /class="quick-create-swatch active is-custom"/);
  // Any colour: the platform wheel, a typed hex code, and a normaliser that
  // accepts short/full codes with or without the hash.
  assert.match(html, /type="color" id="quickCreateColorPicker"/);
  assert.match(html, /id="quickCreateColorHex"/);
  assert.match(app, /function normalizeCmsHexColor\(value\)/);
  assert.match(app, /class="quick-create-dot active is-custom"/);
  // A bad code is reported instead of being saved as a preset colour.
  assert.match(app, /quick_create_color_invalid/);
  assert.match(i18n, /quick_create_icon_custom_ph/);
  assert.match(i18n, /quick_create_color_pick/);
  assert.match(css, /\.quick-create-custom-row \{/);
  assert.match(css, /\.quick-create-color-pick input\[type="color"\]/);
});
