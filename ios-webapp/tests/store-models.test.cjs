const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readClientScript } = require('./client-loader.cjs');

function loadModels() {
  const window = {};
  vm.runInNewContext(readClientScript('store-models'), { window, Intl }, { filename: 'store-models.js' });
  return window.AppStoreModels;
}

test('store normalization splits install settings and upgrades only legacy starter glyphs', () => {
  const models = loadModels();
  const settings = {
    language: 'fa',
    theme: 'dark',
    app_pin: 'secret-not-a-real-pin',
    device_identity: { id: 'fixture-device' },
    custom_extension: { keep: true }
  };
  const split = models.splitAccountSettings(settings, ['app_pin', 'device_identity']);
  assert.deepEqual(JSON.parse(JSON.stringify(split)), {
    profileSettings: { language: 'fa', theme: 'dark', custom_extension: { keep: true } },
    account: { app_pin: 'secret-not-a-real-pin', device_identity: { id: 'fixture-device' } }
  });
  assert.deepEqual(settings, {
    language: 'fa',
    theme: 'dark',
    app_pin: 'secret-not-a-real-pin',
    device_identity: { id: 'fixture-device' },
    custom_extension: { keep: true }
  }, 'normalizing does not mutate the source settings object');

  const defaults = [
    { id: 'expense_category:groceries', icon: '🛒' },
    { id: 'account:custom', icon: '💳' }
  ];
  const rows = [
    { id: 'expense_category:groceries', icon: '▤', name_fa: 'Groceries' },
    { id: 'expense_category:groceries', icon: '⭐', name_fa: 'User-picked glyph' },
    { id: 'account:custom', icon: '⇄', name_fa: 'Custom card' }
  ];
  const normalized = models.normalizeCmsIcons(rows, defaults);
  assert.equal(normalized[0].icon, '🛒', 'the old built-in icon is upgraded');
  assert.equal(normalized[1].icon, '⭐', 'a user-selected icon is preserved');
  assert.equal(normalized[2].icon, '⇄', 'an unrelated legacy-looking icon is preserved');
  assert.notEqual(normalized, rows, 'the input array is not mutated');
  assert.equal(rows[0].icon, '▤');
});

test('profile icons keep whole grapheme clusters and the existing empty fallback', () => {
  const models = loadModels();
  assert.equal(models.normalizeProfileIcon(''), '👤');
  assert.equal(models.normalizeProfileIcon('  '), '👤');
  assert.equal(models.normalizeProfileIcon('👩🏽‍💻😀👨‍👩‍👧‍👦🌈✨'), '👩🏽‍💻😀👨‍👩‍👧‍👦🌈');
});
