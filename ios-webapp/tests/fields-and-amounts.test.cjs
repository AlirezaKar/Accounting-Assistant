// The one-tap clear (×) on every text field, plus the shared amount block that
// the transaction, goal and goal-entry sheets all render. Both drive the real
// app, in Persian (RTL) and English (LTR), so they share one file and one boot.
const { JSDOM } = require('jsdom');
const { indexedDB } = require('fake-indexeddb');
const { webcrypto } = require('node:crypto');
const fs = require('fs');
const assert = require('node:assert/strict');
const root = require('node:path').join(__dirname, '..') + '/';
const { evaluateClientScript } = require('./client-loader.cjs');

async function boot(lang) {
  const dom = new JSDOM(fs.readFileSync(root + 'index.html', 'utf8'), {
    url: 'https://test.local',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  const errors = [];
  w.addEventListener('error', (event) => errors.push(event.error));
  w.alert = (message) => { throw new Error(message); };
  w.confirm = () => true;
  Object.defineProperty(w, 'crypto', { value: webcrypto });
  w.indexedDB = indexedDB;
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  w.setInterval = () => 0;
  for (const file of ['i18n', 'secure-storage', 'store-models', 'store', 'jalali-picker', 'biometric', 'bank-cards', 'app']) {
    evaluateClientScript(w, file);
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

// Waits for the mutation observer that wraps freshly rendered fields.
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const addersOf = (d, id) => [...d.querySelectorAll(`[data-amount-add="${id}"]`)]
  .map((b) => Number(b.getAttribute('data-amount-value')));
const multipliersOf = (d, id) => [...d.querySelectorAll(`[data-amount-multiply="${id}"]`)]
  .map((b) => Number(b.getAttribute('data-amount-factor')));
const chipBy = (d, attr, id, value) =>
  [...d.querySelectorAll(`[${attr}="${id}"]`)].find((b) => b.getAttribute(attr === 'data-amount-add' ? 'data-amount-value' : 'data-amount-factor') === String(value));

async function main() {
  // ---- the one-tap clear on every field ----------------------------------
  // ---- Persian (RTL): the × sits at the logical end of the field ----------
  let { w, d, errors } = await boot('fa');
  assert.equal(d.documentElement.getAttribute('dir'), 'rtl');
  d.getElementById('btnFabAdd').click();
  await settle();

  const amount = d.getElementById('fAmount');
  const wrap = amount.closest('.clearable-field');
  assert(wrap, 'the amount field is wrapped so it can host a clear button');
  const clearBtn = wrap.querySelector('.field-clear-btn');
  assert(clearBtn, 'the amount field has a clear button');
  assert.equal(clearBtn.getAttribute('type'), 'button');
  assert(clearBtn.getAttribute('aria-label').length > 0, 'the clear button is labelled for screen readers');
  // An empty field has nothing to clear, so the × stays hidden.
  assert.equal(wrap.classList.contains('is-filled'), false);

  amount.value = '1234567';
  amount.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(amount.value, '1,234,567');
  assert(wrap.classList.contains('is-filled'), 'typing reveals the ×');
  assert(d.getElementById('fAmountWords').textContent.length > 0);

  // One tap empties that field only, refreshes the words preview, and keeps
  // the caret in the box so typing can continue immediately.
  d.getElementById('fTitle').value = 'Coffee';
  d.getElementById('fTitle').dispatchEvent(new w.Event('input', { bubbles: true }));
  clearBtn.click();
  assert.equal(amount.value, '', 'the amount is emptied in one tap');
  assert.equal(d.getElementById('fTitle').value, 'Coffee', 'other fields are untouched');
  assert.equal(d.getElementById('fAmountWords').textContent, '');
  assert.equal(wrap.classList.contains('is-filled'), false, 'an emptied field hides its × again');
  assert.equal(d.activeElement, amount, 'the caret stays in the field');
  // Clicking the × again on an empty field is a no-op.
  clearBtn.click();
  assert.equal(amount.value, '');

  // Every editable text box in the sheet has one, including the textarea.
  const editable = [...d.querySelectorAll('#txModalSheet input.ios-input, #txModalSheet textarea.ios-textarea')]
    .filter((field) => {
      const type = (field.getAttribute('type') || 'text').toLowerCase();
      return !field.readOnly && !['password', 'hidden', 'checkbox', 'radio'].includes(type);
    });
  assert(editable.length >= 4);
  for (const field of editable) {
    assert(field.closest('.clearable-field'), `${field.id || field.tagName} is wrapped`);
    assert(field.closest('.clearable-field').querySelector('.field-clear-btn'), `${field.id || field.tagName} has a ×`);
  }
  assert(d.querySelector('#txModalSheet textarea.ios-textarea').closest('.clearable-field').classList.contains('is-multiline'));

  // Fields that are explicitly written LTR (card numbers, IBAN, hex colours)
  // get an LTR wrapper so their × lands on the right even in the RTL layout.
  const ltrField = d.querySelector('#txModalSheet input[dir="ltr"]');
  if (ltrField) assert.equal(ltrField.closest('.clearable-field').getAttribute('dir'), 'ltr');
  // A password/PIN box has no × (it would leak the passcode length).
  assert.equal(d.querySelector('.clearable-field input[type="password"]'), null);

  d.getElementById('btnCancelTx').click();
  await settle();

  // ---- Values that are always written LTR ---------------------------------
  // Card number, IBAN, account number and balance keep their × on the right
  // even in the Persian RTL layout, while a Persian name field does not.
  d.querySelector('[data-tab="more"]').click();
  d.querySelector('#iosContent [data-go-tab="cards"]').click();
  await settle();
  d.getElementById('btnAddBankCard').click();
  await settle();
  for (const id of ['bank_card_number', 'bank_iban', 'bank_account_number', 'bank_balance_rial']) {
    const field = d.getElementById(id);
    assert(field, `${id} is rendered`);
    assert.equal(field.getAttribute('dir'), 'ltr', `${id} is declared LTR`);
    const wrap = field.closest('.clearable-field');
    assert(wrap, `${id} is wrapped`);
    assert.equal(wrap.getAttribute('dir'), 'ltr', `${id} gets an LTR wrapper, so its × lands on the right`);
    assert(wrap.querySelector('.field-clear-btn'), `${id} has a ×`);
  }
  assert.equal(d.getElementById('bank_name_fa').getAttribute('dir'), null, 'the card-name field is not forced LTR');
  d.getElementById('btnCancelBankCard').click();
  await settle();

  // The goal sheet uses the same wrapper on every field.
  d.querySelector('[data-tab="goals"]').click();
  assert(d.getElementById('btnCreateNewGoal'));
  d.getElementById('btnCreateNewGoal').click();
  await settle();
  for (const field of d.querySelectorAll('#txModalSheet input.ios-input')) {
    if (field.readOnly) continue;
    assert(field.closest('.clearable-field'), 'goal fields are clearable too');
  }
  d.getElementById('btnCloseModal').click();
  d.getElementById('btnLangToggle').click();
  await settle();
  assert.equal(d.documentElement.getAttribute('dir'), 'ltr');
  d.getElementById('btnFabAdd').click();
  await settle();
  const enWrap = d.getElementById('fAmount').closest('.clearable-field');
  assert(enWrap && enWrap.querySelector('.field-clear-btn'), 'English layout keeps the × too');
  assert.deepEqual(errors, []);
  w.close();
  w = d = errors = null;

  // ---- The CSS places the × with logical (direction-aware) properties ------
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  const block = (selector) => {
    const at = css.indexOf('\n' + selector + ' {');
    assert(at > 0, `missing ${selector}`);
    return css.slice(at, css.indexOf('}', at));
  };
  const button = block('.field-clear-btn');
  assert.match(button, /inset-inline-end:/, 'the × follows the writing direction');
  assert.doesNotMatch(button, /(^|\s)(left|right):/, 'no physical left/right offsets that ignore RTL');
  // The field reserves room for the × on the same (logical) side.
  assert.match(css, /\.clearable-field > \.ios-input,[\s\S]{0,120}?padding-inline-end:/);
  assert.match(css, /\.clearable-field\.is-filled > \.field-clear-btn/);
  assert.match(css, /\.clearable-field\.is-multiline > \.field-clear-btn/);

  // ---- one amount block shared by the transaction, goal and entry forms ---
  // A fresh boot: the second half starts from a clean ledger.
  ({ w, d, errors } = await boot('fa'));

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

  console.log('PASS: every field carries a one-tap clear (×) that honours RTL/LTR, and the goal forms reuse the transaction amount block.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
