// The goal and goal-entry forms must share the transaction form's amount
// adders and zero multipliers, and their amount boxes carry the one-tap clear
// (×). This guards the "one shared amount block" promise so the forms cannot
// drift apart again.
const { JSDOM } = require('jsdom');
const { indexedDB } = require('fake-indexeddb');
const { webcrypto } = require('node:crypto');
const fs = require('fs');
const assert = require('node:assert/strict');
const root = require('node:path').join(__dirname, '..') + '/';

async function boot(lang) {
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
  if (lang && lang !== 'fa') {
    w.AppStore.updateSetting('language', lang);
    d.getElementById('btnLangToggle').click();
  }
  d.getElementById('btnTutorialSkip').click();
  return { w, d, errors };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const addersOf = (d, id) => [...d.querySelectorAll(`[data-amount-add="${id}"]`)]
  .map((b) => Number(b.getAttribute('data-amount-value')));
const multipliersOf = (d, id) => [...d.querySelectorAll(`[data-amount-multiply="${id}"]`)]
  .map((b) => Number(b.getAttribute('data-amount-factor')));
const chipBy = (d, attr, id, value) =>
  [...d.querySelectorAll(`[${attr}="${id}"]`)].find((b) => b.getAttribute(attr === 'data-amount-add' ? 'data-amount-value' : 'data-amount-factor') === String(value));

async function main() {
  const { w, d, errors } = await boot('fa');

  // ---- The transaction form defines the shared shortcuts ----------------
  d.querySelector('[data-tab="dashboard"]').click();
  d.getElementById('btnQuickIncome').click();
  await settle();
  const txAdders = addersOf(d, 'fAmount');
  const txMultipliers = multipliersOf(d, 'fAmount');
  assert.deepEqual(txAdders, [1000, 1000000, 100000, 500000, 1000000], 'transaction adders are the standard set');
  assert.deepEqual(txMultipliers, [1000, 1000000], 'transaction multipliers append 3 or 6 zeros');
  d.getElementById('btnCancelTx').click();
  await settle();

  // ---- The goal form uses exactly the same shortcuts --------------------
  d.querySelector('[data-tab="goals"]').click();
  d.getElementById('btnCreateNewGoal').click();
  await settle();
  assert.deepEqual(addersOf(d, 'gTarget'), txAdders, 'goal adders match the transaction form');
  assert.deepEqual(multipliersOf(d, 'gTarget'), txMultipliers, 'goal multipliers match the transaction form');

  const gInput = d.getElementById('gTarget');
  gInput.value = '5000';
  gInput.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(gInput.value, '5,000');

  chipBy(d, 'data-amount-add', 'gTarget', 100000).click();
  assert.equal(gInput.value, '105,000', '+100k adds 100,000 to whatever is there');

  chipBy(d, 'data-amount-multiply', 'gTarget', 1000).click();
  assert.equal(gInput.value, '105,000,000', '× ۱٬۰۰۰ appends three zeros');

  // The × empties just this field and hides itself again.
  const gClear = gInput.closest('.clearable-field').querySelector('.field-clear-btn');
  gClear.click();
  assert.equal(gInput.value, '');
  assert.equal(d.getElementById('gTitle').value, '', 'other goal fields are untouched');
  d.getElementById('btnCancelGoal').click();
  await settle();

  // ---- The goal-entry form does too ------------------------------------
  await w.AppStore.saveGoal({
    id: 'test-goal', title: 'Test goal', target_toman: 1000000,
    icon: '🎯', deadline: '', notes: ''
  });
  d.querySelector('[data-tab="goals"]').click();
  await settle();
  const entryBtn = d.querySelector('[data-add-goal-entry]');
  assert(entryBtn, 'the goal card exposes an add-entry button');
  entryBtn.click();
  await settle();
  assert.deepEqual(addersOf(d, 'geAmount'), txAdders, 'goal-entry adders match the transaction form');
  assert.deepEqual(multipliersOf(d, 'geAmount'), txMultipliers, 'goal-entry multipliers match the transaction form');
  const geInput = d.getElementById('geAmount');
  geInput.value = '25000';
  geInput.dispatchEvent(new w.Event('input', { bubbles: true }));
  chipBy(d, 'data-amount-add', 'geAmount', 1000000).click();
  assert.equal(geInput.value, '1,025,000', '+1M adds one million');
  geInput.closest('.clearable-field').querySelector('.field-clear-btn').click();
  assert.equal(geInput.value, '');
  d.getElementById('btnCancelGoalEntry').click();
  await settle();

  // ---- English (LTR) keeps the same shortcuts and the × on the right ----
  d.getElementById('btnLangToggle').click();
  await settle();
  assert.equal(d.documentElement.getAttribute('dir'), 'ltr');
  d.querySelector('[data-tab="goals"]').click();
  d.getElementById('btnCreateNewGoal').click();
  await settle();
  assert.deepEqual(addersOf(d, 'gTarget'), txAdders, 'English goal adders are unchanged');
  const enInput = d.getElementById('gTarget');
  assert(enInput.closest('.clearable-field').querySelector('.field-clear-btn'), 'English goal box keeps its ×');
  enInput.value = '900';
  enInput.dispatchEvent(new w.Event('input', { bubbles: true }));
  chipBy(d, 'data-amount-add', 'gTarget', 1000).click();
  assert.equal(enInput.value, '1,900', 'English + هزار adds 1,000');
  d.getElementById('btnCancelGoal').click();

  assert.deepEqual(errors, []);
  w.close();
  console.log('PASS: goal & goal-entry forms share the transaction adders/multipliers and carry the × clear.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
