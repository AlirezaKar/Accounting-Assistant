const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const {requireClientModule}=require('./client-loader.cjs');
global.window={};
const storage={accounting_assistant_ios_v1:JSON.stringify({transactions:[],cms_items:[{id:'account:test',code:'test',group_type:'account',name_fa:'Private Card',name_en:'Private Card',card_number:'1234567890123456'}]})};
global.localStorage={getItem:key=>storage[key]||null,setItem:(key,value)=>storage[key]=value};
require('../js/i18n.js');
require('./client-loader.cjs').evaluateClientScript({ eval }, 'store-models');
const vault=require('./vault-helper.cjs');
const keys=vault.setupVault();
require('../js/store.js');
requireClientModule('jalali-picker');
const store=window.AppStore;
before(async()=>await store.ready);

test('encrypted storage: migration, authenticated backups, Jalali leap months, missing key', async () => {
  // The vault is encrypted at rest, a backup authenticates its password and
  // content, leap Esfand is real, and a missing device key fails closed.
  {
  await store.flush();
  const raw=storage.accounting_assistant_ios_v1;
  const stateEnvelope=JSON.parse(raw);
  assert.deepEqual(Object.keys(stateEnvelope).sort(),['ciphertext','format','nonce']);
  assert.equal(stateEnvelope.format,'AA-state-v1');
  assert.equal(Buffer.from(stateEnvelope.nonce,'base64').length,12);
  assert(!raw.includes('1234567890123456'));assert(!raw.includes('Private Card'));
  const clear=await window.SecureStorage.decryptState(raw);
  assert.equal(clear.cms_items[0].card_number,'1234567890123456');
  assert.equal(keys.get('device').extractable,false);
  await assert.rejects(crypto.subtle.exportKey('raw',keys.get('device')));
  const corrupt=JSON.parse(raw);corrupt.ciphertext='!';
  await assert.rejects(window.SecureStorage.decryptState(JSON.stringify(corrupt)));
  }

  {
  const payload=store.exportJsonBackup();
  const encrypted=await window.SecureStorage.encryptBackup(payload,'test-passphrase');
  const backupEnvelope=JSON.parse(encrypted);
  assert.deepEqual(Object.keys(backupEnvelope).sort(),['ciphertext','format','iterations','kdf','nonce','salt','version']);
  assert.equal(backupEnvelope.format,'Accounting-Assistant-Encrypted');
  assert.equal(backupEnvelope.version,1);
  assert.equal(backupEnvelope.kdf,'PBKDF2-SHA256');
  assert.equal(backupEnvelope.iterations,600000);
  assert.equal(Buffer.from(backupEnvelope.salt,'base64').length,16);
  assert.equal(Buffer.from(backupEnvelope.nonce,'base64').length,12);
  assert(!encrypted.includes('1234567890123456'));
  assert.equal(await window.SecureStorage.decryptBackup(encrypted,'test-passphrase'),payload);
  assert.equal(await window.SecureStorage.decryptBackup(payload,'ignored-password'),payload,'plain JSON backups pass through unchanged');
  await assert.rejects(window.SecureStorage.encryptBackup(payload,'short'));
  await assert.rejects(window.SecureStorage.decryptBackup(encrypted,'wrong-passphrase'));
  const corrupt=JSON.parse(encrypted);corrupt.ciphertext='AAAA';
  await assert.rejects(window.SecureStorage.decryptBackup(JSON.stringify(corrupt),'test-passphrase'));
  }

  {
  assert.equal(window.JalaliPicker.daysInMonth(1399,12),30);
  assert.equal(window.JalaliPicker.daysInMonth(1400,12),29);
  assert.equal(window.JalaliPicker.daysInMonth(1403,12),30);
  for(let month=1;month<=11;month++)assert.equal(window.JalaliPicker.daysInMonth(1405,month),month<=6?31:30);
  }

  {
  const raw=storage.accounting_assistant_ios_v1;
  keys.clear();
  vault.loadSecureStorage();
  await assert.rejects(window.SecureStorage.decryptState(raw),/key is missing/);
  assert.equal(storage.accounting_assistant_ios_v1,raw);
  }
});
