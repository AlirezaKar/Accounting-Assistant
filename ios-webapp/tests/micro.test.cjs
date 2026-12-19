const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
const saved = {};
global.localStorage = { getItem: key => saved[key] || null, setItem: (key, value) => saved[key] = value };
require('../js/i18n.js');
require('./client-loader.cjs').evaluateClientScript({ eval }, 'store-models');
require('./vault-helper.cjs').setupVault();
require('../js/store.js');
const store = window.AppStore;
const i18n = window.AppI18n;
require('node:test').before(async () => { await store.ready; });

test('micro-transactions are a third type, saved distinctly and counted as expenses', () => {
  assert.deepEqual(i18n.TX_TYPES, ['expense', 'income', 'micro']);
  assert.equal(i18n.categoryGroupForType('micro'), 'micro_category');
  assert.equal(i18n.normalizeTxType('MICRO'), 'micro');
  assert.equal(i18n.normalizeTxType('nonsense'), 'expense');

  // Default micro categories (commute, coffee, fares...) are seeded into the CMS.
  const microCats = i18n.CATEGORIES.filter(c => c.type === 'micro');
  assert.ok(microCats.length >= 6);
  assert.ok(microCats.some(c => c.id === 'micro_commute'));
  assert.ok(store.listCmsItems('micro_category').length >= 6);

  const commute = store.saveTransaction({
    title: 'کرایه رفت‌وآمد', amount_toman: 20000,
    tx_type: 'micro', category: 'micro_commute', account: 'cash_wallet', date: '1405/07/23'
  });
  assert.equal(commute.tx_type, 'micro');
  assert.equal(store.getTransaction(commute.id).tx_type, 'micro');

  // A micro-transaction is an expense: it shows under the expense filter and in the totals,
  // but never as income, and the micro filter isolates it.
  assert.ok(store.listTransactions({ tx_type: 'expense' }).some(t => t.id === commute.id));
  assert.ok(store.listTransactions({ tx_type: 'micro' }).some(t => t.id === commute.id));
  assert.ok(!store.listTransactions({ tx_type: 'income' }).some(t => t.id === commute.id));

  const summary = store.getSummary();
  assert.ok(summary.total_expense >= 20000);
  assert.ok(summary.by_category.micro_commute >= 20000);
  assert.ok(summary.by_account.cash_wallet.expense >= 20000);
  assert.equal(summary.net_balance, summary.total_income - summary.total_expense);

  // Untyped/unknown transactions fall back to expense, never to micro.
  assert.equal(store.saveTransaction({ title: 'بدون نوع', amount_toman: 1000 }).tx_type, 'expense');
  assert.equal(store.saveTransaction({ title: 'نوع نامعتبر', amount_toman: 1000, tx_type: 'oops' }).tx_type, 'expense');

  // Backups preserve the type in both directions.
  const backup = store.exportJsonBackup();
  assert.ok(JSON.parse(backup).transactions.some(t => t.tx_type === 'micro'));
  store.importJsonBackup(backup);
  assert.ok(store.listTransactions({ tx_type: 'micro' }).some(t => t.id === commute.id));

  store.deleteTransaction(commute.id);
  assert.ok(!store.listTransactions({ tx_type: 'micro' }).some(t => t.id === commute.id));
});
