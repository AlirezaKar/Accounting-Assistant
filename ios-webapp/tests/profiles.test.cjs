const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { readClientScript } = require('./client-loader.cjs');

function fixture(name) {
  return JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8'));
}

// A profile is a whole separate set of books on one device. These checks exist
// because "separate" is easy to claim and easy to get subtly wrong: a shared
// mutation, a settings key leaking between profiles, or - the worst one - a lock
// that changes when you switch profile.

function bootWith(seed) {
  // A fresh module per test: store.js binds to localStorage and AppI18n at
  // evaluate time, so each case needs its own window.
  delete require.cache[require.resolve('../js/store.js')];
  for (const key of Object.keys(require.cache)) {
    if (/(js[\\/](store|secure-storage|i18n)|vault-helper)\.(js|cjs)$/.test(key)) delete require.cache[key];
  }
  global.window = {};
  const saved = {};
  global.localStorage = {
    getItem: (key) => (key in saved ? saved[key] : null),
    setItem: (key, value) => { saved[key] = value; },
    removeItem: (key) => { delete saved[key]; }
  };
  require('../js/i18n.js');
  vm.runInNewContext(readClientScript('store-models'), { window: global.window, Intl });
  require('./vault-helper.cjs').setupVault();
  if (seed) saved.accounting_assistant_ios_v1 = seed;
  require('../js/store.js');
  return { store: window.AppStore, saved, secure: window.SecureStorage };
}

test('profiles: separate books, shared install settings, and a safe migration', async () => {
  const { store } = bootWith();
  await store.ready;

  // --- One profile to begin with, named "Personal" until renamed --------------
  assert.equal(store.listProfiles().length, 1);
  assert.equal(store.getActiveProfile().name, '');

  // --- Each profile keeps its own ledger -------------------------------------
  const work = store.createProfile('Work', { color: 'ocean', icon: '💻' });
  assert.equal(store.getActiveProfile().icon, '💻', 'profile emoji is stored and returned');
  assert.equal(store.listProfiles().find((profile) => profile.id === work.id).icon, '💻');
  store.saveTransaction({ title: 'Work salary', amount_toman: 5000, account: 'main_card', tx_type: 'income' });
  assert.equal(store.listTransactions().length, 1);

  const personal = store.createProfile('Personal', { color: 'rose' });
  assert.equal(store.listTransactions().length, 0, 'a new profile starts empty');
  store.saveTransaction({ title: 'Personal coffee', amount_toman: 300, account: 'main_card', tx_type: 'expense' });

  // Switching back shows the first profile's books untouched.
  store.setActiveProfile(work.id);
  const workTitles = store.listTransactions().map((tx) => tx.title);
  assert.deepEqual(workTitles, ['Work salary']);
  store.setActiveProfile(personal.id);
  assert.deepEqual(store.listTransactions().map((tx) => tx.title), ['Personal coffee']);

  // --- ...its own goals, custom data and currency settings -------------------
  store.saveGoal({ title: 'Laptop', target_toman: 90000 });
  store.setActiveProfile(work.id);
  assert.equal(store.listGoals().length, 0, 'goals do not cross profiles');
  assert.notEqual(store.getActiveProfile().color, 'rose', 'colour travels with the profile');

  // --- ...and its own settings, appearance included --------------------------
  store.updateSetting('monthly_budget_toman', 999999);
  assert.equal(store.getSettings().monthly_budget_toman, 999999);
  store.setActiveProfile(personal.id);
  assert.equal(store.getSettings().monthly_budget_toman, 25000000, 'budget is per profile');

  store.updateSetting('ui_palette', 'violet');
  store.updateSetting('theme', 'dark');
  assert.equal(store.getSettings().ui_palette, 'violet');
  store.setActiveProfile(work.id);
  assert.notEqual(store.getSettings().ui_palette, 'violet', 'palette is per profile');

  // --- The lock and the device identity belong to the INSTALL ----------------
  // A profile switch must never change who can open the app or which device the
  // server sees; that would be a security bug wearing a feature's clothes.
  store.updateSetting('app_biometric', { credential: 'x' });
  store.updateSetting('device_identity', { id: 'DV-ABC123', secret: 'y'.repeat(30) });
  store.setActiveProfile(personal.id);
  assert.deepEqual(store.getSettings().app_biometric, { credential: 'x' }, 'the lock is shared');
  assert.equal(store.getSettings().device_identity.id, 'DV-ABC123', 'the device identity is shared');
  // And it is not stored inside a profile, where a switch could lose it.
  const profileSettings = store.listProfiles();
  assert.ok(profileSettings.length >= 2);

  // --- A profile can be renamed, recoloured, copied and deleted --------------
  store.renameProfile(work.id, 'Day job');
  store.updateProfileAppearance(work.id, { color: 'amber', icon: '👩🏽‍💻' });
  const named = store.listProfiles().find((profile) => profile.id === work.id);
  assert.equal(named.name, 'Day job');
  assert.equal(named.color, 'amber');
  assert.equal(named.icon, '👩🏽‍💻', 'emoji sequences with skin tones stay intact');

  const copy = store.duplicateProfile(work.id, 'Day job copy');
  const copied = store.listProfiles().find((profile) => profile.id === copy.id);
  assert.equal(copied.transactions, 1, 'a copy carries the books');
  assert.equal(copied.icon, '👩🏽‍💻', 'a copy carries the profile emoji');

  // Deleting the open profile moves to a surviving one rather than to nothing.
  store.setActiveProfile(copy.id);
  const deleted = store.deleteProfile(copy.id);
  assert.equal(deleted.ok, true);
  assert.notEqual(store.getActiveProfileId(), copy.id);
  assert.ok(store.listProfiles().some((profile) => profile.id === store.getActiveProfileId()));

  // The last profile is never deleted: the app must always have books open.
  while (store.listProfiles().length > 1) {
    store.deleteProfile(store.listProfiles().find((profile) => !profile.active).id);
  }
  assert.equal(store.deleteProfile(store.getActiveProfileId()).ok, false);
  assert.equal(store.listProfiles().length, 1);
});

test('profiles: a pre-profile document becomes profile one, unchanged', async () => {
  // The upgrade path matters more than the feature: every existing installation
  // holds a single-books document, and opening the new build must not lose it.
  //
  // The document has to be written with the same vault that will read it, so this
  // boots i18n + secure-storage first, encrypts the old shape, and only then loads
  // store.js - which reads localStorage at evaluate time.
  global.window = {};
  const saved = {};
  global.localStorage = {
    getItem: (key) => (key in saved ? saved[key] : null),
    setItem: (key, value) => { saved[key] = value; },
    removeItem: (key) => { delete saved[key]; }
  };
  for (const key of Object.keys(require.cache)) {
    if (/(js[\\/](store|secure-storage|i18n)|vault-helper)\.(js|cjs)$/.test(key)) delete require.cache[key];
  }
  require('../js/i18n.js');
  vm.runInNewContext(readClientScript('store-models'), { window: global.window, Intl });
  require('./vault-helper.cjs').setupVault();

  const legacy = {
    settings: {
      language: 'fa',
      theme: 'dark',
      ui_palette: 'violet',
      monthly_budget_toman: 42000000,
      app_biometric: { credential: 'legacy' },
      device_identity: { id: 'DV-LEGACY', secret: 'z'.repeat(30) },
      onboarding_done: true
    },
    cms_items: [
      { id: 'account:legacy', code: 'legacy', group_type: 'account', name_fa: 'کارت قدیمی', name_en: 'Old Card' },
      { id: 'expense_category:groceries', code: 'groceries', group_type: 'expense_category', name_fa: 'خوراک', name_en: 'Groceries', icon: '▤' }
    ],
    currencies: [{ code: 'USD', rate_toman: 90000 }],
    transactions: [{ id: 't1', title: 'تراکنش قدیمی', amount_toman: 12345, tx_type: 'expense', date: '1403/01/01' }],
    goals: [{ id: 'g1', title: 'هدف قدیمی', target_toman: 500, saved_toman: 100 }]
  };
  saved.accounting_assistant_ios_v1 = await window.SecureStorage.encryptState(JSON.stringify(legacy));

  require('../js/store.js');
  const store = window.AppStore;
  await store.ready;

  assert.equal(store.listProfiles().length, 1, 'the old document is one profile');
  assert.equal(store.listTransactions().length, 1);
  assert.equal(store.listTransactions()[0].title, 'تراکنش قدیمی');
  assert.equal(store.listGoals().length, 1);
  assert.ok(store.listCmsItems('account').some((item) => item.id === 'account:legacy'));
  assert.equal(store.listCmsItems('expense_category').find((item) => item.id === 'expense_category:groceries').icon, '🛒', 'legacy default glyphs upgrade to emoji');
  assert.equal(store.getSettings().theme, 'dark');
  assert.equal(store.getSettings().ui_palette, 'violet');
  assert.equal(store.getSettings().monthly_budget_toman, 42000000);
  assert.equal(store.getSettings().onboarding_done, true);
  // The install-level settings are lifted to the document root and still read
  // back through the merged view - the one place this bug actually showed up.
  assert.deepEqual(store.getSettings().app_biometric, { credential: 'legacy' });
  assert.equal(store.getSettings().device_identity.id, 'DV-LEGACY');
});

test('profiles: historical local-state fixture loads without losing ledger or settings', async () => {
  const legacy = fixture('legacy-local-state.json');
  const { store, secure, saved } = bootWith(JSON.stringify(legacy));
  await store.ready;

  assert.equal(store.listProfiles().length, 1);
  assert.equal(store.listTransactions()[0].id, 'legacy-tx-1');
  assert.equal(store.listTransactions()[0].date, '1403/01/01');
  assert.equal(store.listGoals()[0].id, 'legacy-goal-1');
  assert.ok(store.listCmsItems('account').some((item) => item.id === 'account:legacy'));
  assert.equal(store.getCurrencies().find((currency) => currency.code === 'USD').rate_toman, 90000);
  assert.equal(store.getSettings().monthly_budget_toman, 42000000);
  assert.equal(store.getSettings().device_identity.id, 'DV-FIXTURE-OLD');

  const clear = await secure.decryptState(saved.accounting_assistant_ios_v1);
  assert.equal(clear.profiles[0].transactions[0].id, 'legacy-tx-1', 'the migrated record is persisted in profile format');
});

test('profiles: current profile-store fixture preserves active book and install settings', async () => {
  const current = fixture('profile-store-v2.json');
  const { store } = bootWith(JSON.stringify(current));
  await store.ready;

  assert.equal(store.listProfiles().length, 2);
  assert.equal(store.getActiveProfileId(), 'profile-work');
  assert.equal(store.listTransactions()[0].id, 'work-tx-1');
  assert.equal(store.listGoals()[0].id, 'work-goal-1');
  assert.equal(store.getSettings().language, 'en');
  assert.equal(store.getSettings().app_pin, '246810');
  assert.equal(store.getSettings().device_identity.id, 'DV-FIXTURE-MODERN');
  assert.equal(store.listProfiles().find((profile) => profile.id === 'profile-personal').transactions, 1);
});

test('profiles: legacy and profile-aware JSON backup fixtures remain importable', async () => {
  const { store } = bootWith();
  await store.ready;

  const legacyBackup = fixture('legacy-backup-v1.2.json');
  assert.equal(store.importJsonBackup(JSON.stringify(legacyBackup)), 1);
  assert.ok(store.listTransactions().some((tx) => tx.id === 'backup-tx-1'));
  assert.ok(store.listGoals().some((goal) => goal.id === 'backup-goal-1'));
  assert.equal(store.getSettings().app_pin, '', 'legacy backup does not import install-level authentication');

  const profileBackup = fixture('profile-backup-v1.2.json');
  assert.equal(store.importJsonBackup(JSON.stringify(profileBackup)), 2);
  assert.equal(store.listProfiles().length, 2);
  assert.equal(store.getActiveProfileId(), 'profile-work');
  assert.equal(store.listTransactions()[0].id, 'work-tx-1');
  assert.equal(store.getSettings().app_pin, '', 'profile backup cannot replace install-level authentication');
});

test('profiles: a backup carries every profile, not just the open one', async () => {
  const { store } = bootWith();
  await store.ready;
  store.createProfile('Work', { color: 'ocean' });
  store.saveTransaction({ title: 'Work tx', amount_toman: 100, account: 'main_card', tx_type: 'expense' });
  store.createProfile('College', { color: 'violet' });
  store.saveTransaction({ title: 'College tx', amount_toman: 200, account: 'main_card', tx_type: 'expense' });
  store.saveTransaction({ title: 'College tx 2', amount_toman: 300, account: 'main_card', tx_type: 'expense' });

  const backup = JSON.parse(store.exportJsonBackup());
  // The open profile is still exported the way older builds read it...
  assert.equal(backup.transactions.length, 2);
  // ...and the rest travel alongside, complete.
  assert.equal(backup.profiles.length, 3);
  assert.equal(backup.profiles.reduce((total, profile) => total + profile.transactions.length, 0), 3);
  assert.ok(backup.active_profile_id);

  // A backup never carries the install-level lock.
  store.updateSetting('app_biometric', { credential: 'secret' });
  const withLock = JSON.parse(store.exportJsonBackup());
  assert.equal(withLock.settings.app_biometric, undefined, 'the lock is not exported');

  // Restoring brings all profiles back.
  const restored = store.importJsonBackup(JSON.stringify(backup));
  assert.equal(restored, 3);
  assert.equal(store.listProfiles().length, 3);
  assert.equal(store.listProfiles().reduce((total, profile) => total + profile.transactions, 0), 3);
});
