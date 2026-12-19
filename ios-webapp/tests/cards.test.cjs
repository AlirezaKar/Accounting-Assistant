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
require('node:test').before(async () => { await store.ready; });

test('bank cards: stable accounts, validated identifiers and restorable balances', () => {
  // One card = one account, input is normalised rather than trusted, and a
  // balance change can be undone to the exact snapshot it replaced.
  {
  const first = store.saveBankCard({name_fa: 'Test card', card_number: '۱۲۳۴-۵۶۷۸-۹۰۱۲-۳۴۵۶', iban: 'ir' + '1'.repeat(24), account_number: '۰۰۱۲۳', cvv2: '123', expiry: '01/01'});
  const second = store.saveBankCard({name_fa: 'Test card'});
  assert.notEqual(first.id, second.id);
  assert.equal(first.card_number, '1234567890123456');
  assert.equal(first.account_number, '00123');
  assert.equal(first.iban, 'IR' + '1'.repeat(24));
  assert.equal(first.cvv2, undefined);
  assert.equal(first.expiry, undefined);
  assert(window.AppI18n.ACCOUNTS.some(acc => acc.id === first.code && acc.en.endsWith('3456')));
  store.saveCmsItem({...first, name_fa:'Renamed', card_number:undefined, iban:undefined});
  const updated = store.listCmsItems('account').find(item => item.id === first.id);
  assert.equal(updated.card_number, first.card_number);
  assert.equal(updated.iban, first.iban);
  store.resetDefaultCmsItems();
  assert(store.listCmsItems('account').some(item => item.id === first.id));
  const backup = store.exportJsonBackup();
  assert.equal(JSON.parse(backup).cms_items.find(item => item.id === first.id).iban, first.iban);
  store.importJsonBackup(backup);
  assert.equal(store.listCmsItems('account').filter(item => item.id === first.id).length, 1);
  store.saveTransaction({title:'Card payment', amount_toman:1000, account:first.code, tx_type:'expense'});
  store.deleteCmsItem(first.id);
  assert(!store.listCmsItems('account').some(item => item.id === first.id));
  assert.equal(store.listTransactions().find(tx => tx.title === 'Card payment').account, 'unknown_card');
  assert.equal(window.AppI18n.getAccountMeta('unknown_card').en, 'Unknown card');
  store.deleteCmsItem(second.id);
  assert(!store.listCmsItems('account').some(item => item.id === second.id));
  }

  {
  for (const value of [{card_number:'123'}, {iban:'IR12'}, {account_number:'abc'}]) {
    assert.throws(() => store.saveBankCard({name_fa:'Test', ...value}), /card_invalid/);
  }
  assert.throws(() => store.saveBankCard({name_fa:''}), /err_title/);
  }

  {
  assert.equal(store.getSettings().draft_ttl_minutes, 5);
  assert.equal(store.getSettings().ui_palette, 'classic');
  assert.equal(store.getSettings().ui_accent_color, '');
  assert.equal(store.getSettings().ui_background, 'auto');
  assert.equal(store.getSettings().ui_background_color, '');
  assert.equal(store.getSettings().app_biometric, null);
  const card = store.saveBankCard({name_fa:'Undo Card', card_number:'1111222233334444', balance_rial:'12,500'});
  assert.equal(card.balance_rial, 12500);
  store.saveBankCard({...card, balance_rial: 0});
  assert.equal(store.listCmsItems('account').find(item => item.id === card.id).balance_rial, 0);
  assert.throws(() => store.saveBankCard({name_fa:'Bad balance', balance_rial:-1}), /card_balance_invalid/);

  const tx = store.saveTransaction({title:'Undo card payment', amount_toman:500, account:card.code, tx_type:'expense'});
  const items = store.listCmsItems('all');
  const cardIndex = items.findIndex(item => item.id === card.id);
  const cardSnapshot = JSON.parse(JSON.stringify(items[cardIndex]));
  store.deleteCmsItem(card.id);
  assert.equal(store.getTransaction(tx.id).account, 'unknown_card');
  store.restoreCmsItem(cardSnapshot, cardIndex, [{id:tx.id, account:card.code}]);
  assert.equal(store.listCmsItems('all')[cardIndex].id, card.id);
  assert.equal(store.getTransaction(tx.id).account, card.code);

  const goal = store.saveGoal({title:'Undo goal', target_toman:1000});
  const entry = store.addGoalEntry(goal.id, {title:'Undo entry', amount_toman:100, date:'1405/01/01'});
  const entrySnapshot = JSON.parse(JSON.stringify(entry));
  store.deleteGoalEntry(goal.id, entry.id);
  assert.equal(store.getGoal(goal.id).entries.length, 0);
  store.restoreGoalEntry(goal.id, entrySnapshot, 0);
  assert.equal(store.getGoal(goal.id).entries[0].id, entry.id);
  const goalIndex = store.listGoals().findIndex(item => item.id === goal.id);
  const goalSnapshot = JSON.parse(JSON.stringify(store.getGoal(goal.id)));
  store.deleteGoal(goal.id);
  assert(!store.getGoal(goal.id));
  store.restoreGoal(goalSnapshot, goalIndex);
  assert.equal(store.listGoals()[goalIndex].id, goal.id);
  assert.equal(store.getGoal(goal.id).entries.length, 1);
  }
});
