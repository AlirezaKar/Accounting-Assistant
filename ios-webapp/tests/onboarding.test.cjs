const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { requireClientModule } = require('./client-loader.cjs');

// A brand new device must start with a clean ledger: no demo transactions or
// goals, but the starter categories/accounts needed to record something today.
global.window = {};
const saved = {};
global.localStorage = { getItem: key => saved[key] || null, setItem: (key, value) => saved[key] = value };
require('../js/i18n.js');
require('./client-loader.cjs').evaluateClientScript({ eval }, 'store-models');
require('./vault-helper.cjs').setupVault();
require('../js/store.js');
const store = window.AppStore;
require('node:test').before(async () => { await store.ready; });

test('fresh install seeds starter data but no dummy transactions or goals', () => {
  assert.deepEqual(store.listTransactions(), []);
  assert.deepEqual(store.listGoals(), []);
  const items = store.listCmsItems();
  assert(items.length > 0, 'starter CMS data is seeded');
  for (const group of ['income_category', 'expense_category', 'account', 'necessity', 'merchant', 'tag', 'quick_title']) {
    assert(items.some(item => item.group_type === group), `missing starter group ${group}`);
  }
  assert.equal(store.getSettings().onboarding_done, false);
  assert.equal(store.getSummary().total_income, 0);
  assert.equal(store.getSummary().total_expense, 0);
});

test('sample data stays opt-in and is not part of a fresh state', () => {
  assert.equal(typeof store.loadSampleData, 'function');
  assert.equal(store.resetDemoData, store.loadSampleData, 'legacy alias kept');
  store.loadSampleData();
  assert(store.listTransactions().length > 0);
  assert(store.listGoals().length > 0);
  store.clearAllData();
  assert.deepEqual(store.listTransactions(), []);
  assert.deepEqual(store.listGoals(), []);
});

test('app source shows the walkthrough once, skippable, and replayable from More', () => {
  const app = require('./client-loader.cjs').readAppSource();
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /id="tutorialOverlay"/, 'tutorial overlay markup');
  assert.match(html, /id="btnTutorialSkip"/, 'skip control');
  assert.match(app, /const TUTORIAL_STEPS = \[/, 'tutorial steps');
  assert.match(app, /function maybeShowFirstRunTutorial\(\)/, 'first-run trigger');
  assert.match(app, /if \(Store\.getSettings\(\)\.onboarding_done === true\) return;/, 'only once per device');
  assert.match(app, /function renderGuide\(container\)/, 'guide page renderer');
  assert.match(app, /TAB_PARENTS = \{[^}]*guide: "more"/, 'guide is a More sub-page');
  assert.match(app, /"guide", "guide", tr\("guide_title", lang\)/, 'guide row on the More hub');
  // The last step tells people where to find it again.
  assert.match(app, /\{ icon: "check", title: "tut_end_title", body: "tut_end_body" \}/);
  const i18n = fs.readFileSync(path.join(__dirname, '..', 'js', 'i18n.js'), 'utf8');
  assert.match(i18n, /tut_end_body: "[^"]*More[^"]*Getting started/, 'end step points at More -> Getting started');
});

test('existing installs keep their own data (no seeding over a saved ledger)', () => {
  const tx = store.saveTransaction({ tx_type: 'expense', title: 'Kept', amount_toman: 1000 });
  assert(store.listTransactions().some(item => item.id === tx.id));
  const backup = store.exportJsonBackup();
  store.clearAllData();
  store.importJsonBackup(backup);
  assert(store.listTransactions().some(item => item.id === tx.id));
});

test('personalisation has defaults, so a backup restores into a working card', () => {
  const settings = store.getSettings();
  assert.deepEqual(
    Object.assign({}, settings.motivation),
    { style: '', progress: '', cadence: '', accountability: '', completedAt: '' }
  );
  assert.equal(settings.motivation_last_notice, '');
  // A backup carrying an impossible answer cannot turn the card on.
  const M = requireClientModule('motivation');
  assert.equal(M.isComplete({ style: 'own_words', progress: 'forecast', cadence: 'daily', accountability: 'buddy' }), false);
  assert.equal(M.isComplete({ style: 'rewards', progress: 'progress_soon', cadence: 'daily', accountability: 'buddy' }), false);
});
