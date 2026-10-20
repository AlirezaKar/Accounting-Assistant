const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
const saved = {};
global.localStorage = { getItem: key => saved[key] || null, setItem: (key, value) => saved[key] = value };
require('../js/i18n.js');
require('./vault-helper.cjs').setupVault();
require('../js/store.js');
const store = window.AppStore;
require('node:test').before(async () => { await store.ready; });

test('multiple cards have stable unique accounts, normalize input, and ignore secret fields', () => {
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
});

test('invalid optional identifiers are rejected; empty identifiers are allowed', () => {
  for (const value of [{card_number:'123'}, {iban:'IR12'}, {account_number:'abc'}]) {
    assert.throws(() => store.saveBankCard({name_fa:'Test', ...value}), /card_invalid/);
  }
  assert.throws(() => store.saveBankCard({name_fa:''}), /err_title/);
});
