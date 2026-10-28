// Values that are always written left-to-right (card number, IBAN, account
// number, balance) must keep their × on the right even inside the Persian
// RTL layout. The transaction sheet has no such field, so this exercises the
// bank-card form where they actually live.
const { JSDOM } = require('jsdom');
const { indexedDB } = require('fake-indexeddb');
const { webcrypto } = require('node:crypto');
const fs = require('fs');
const assert = require('node:assert/strict');
const root = require('node:path').join(__dirname, '..') + '/';

async function main() {
  const dom = new JSDOM(fs.readFileSync(root + 'index.html', 'utf8'), {
    url: 'https://test.local',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  const errors = [];
  w.addEventListener('error', (event) => errors.push(String((event.error && event.error.message) || event.message)));
  w.alert = () => {};
  w.confirm = () => true;
  Object.defineProperty(w, 'crypto', { value: webcrypto });
  w.indexedDB = indexedDB;
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  w.setInterval = () => 0;
  for (const file of ['i18n', 'secure-storage', 'store', 'jalali-picker', 'biometric', 'app']) {
    w.eval(fs.readFileSync(root + 'js/' + file + '.js', 'utf8'));
  }
  await w.AppStore.ready;
  await new Promise((resolve) => setTimeout(resolve, 20));
  d.getElementById('btnTutorialSkip').click();

  // Persian (RTL) document, with the LTR-value bank-card form open.
  assert.equal(d.documentElement.getAttribute('dir'), 'rtl');
  d.querySelector('[data-tab="more"]').click();
  d.querySelector('#iosContent [data-go-tab="cards"]').click();
  await new Promise((resolve) => setTimeout(resolve, 60));
  d.getElementById('btnAddBankCard').click();
  await new Promise((resolve) => setTimeout(resolve, 80));

  const ltrFields = ['bank_card_number', 'bank_iban', 'bank_account_number', 'bank_balance_rial'];
  for (const id of ltrFields) {
    const field = d.getElementById(id);
    assert(field, `${id} is rendered`);
    assert.equal(field.getAttribute('dir'), 'ltr', `${id} is declared LTR`);
    const wrap = field.closest('.clearable-field');
    assert(wrap, `${id} is wrapped`);
    assert.equal(wrap.getAttribute('dir'), 'ltr', `${id} gets an LTR wrapper, so its × lands on the right`);
    assert(wrap.querySelector('.field-clear-btn'), `${id} has a ×`);
  }
  // A plain Persian field in the same RTL form keeps the logical (left) end.
  const nameField = d.getElementById('bank_name_fa');
  assert(nameField, 'the card-name field is rendered');
  assert.equal(nameField.getAttribute('dir'), null, 'the card-name field is not forced LTR');

  // Switching to English keeps the LTR values LTR and the plain field LTR too.
  d.getElementById('btnLangToggle').click();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(d.documentElement.getAttribute('dir'), 'ltr');
  const enWrap = d.getElementById('bank_card_number').closest('.clearable-field');
  assert.equal(enWrap.getAttribute('dir'), 'ltr');

  assert.deepEqual(errors, []);
  w.close();
  console.log('PASS: always-LTR values keep their × on the right inside the RTL layout.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
