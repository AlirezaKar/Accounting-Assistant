// One-tap clear (×) on text fields — DOM behaviour + direction handling.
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
  w.addEventListener('error', (event) => errors.push(event.error));
  w.alert = (message) => { throw new Error(message); };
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

// Waits for the mutation observer that wraps freshly rendered fields.
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

async function main() {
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

  console.log('PASS: every text field carries a one-tap clear (×) that honours RTL/LTR placement.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
