const {test,before}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
const storage={accounting_assistant_ios_v1:JSON.stringify({transactions:[],cms_items:[{id:'account:test',code:'test',group_type:'account',name_fa:'Private Card',name_en:'Private Card',card_number:'1234567890123456'}]})};
global.localStorage={getItem:key=>storage[key]||null,setItem:(key,value)=>storage[key]=value};
require('../js/i18n.js');
const keys=require('./vault-helper.cjs').setupVault();
require('../js/store.js');
require('../js/jalali-picker.js');
const store=window.AppStore;
before(async()=>await store.ready);

test('legacy data is migrated and all persistent state is encrypted',async()=>{
  await store.flush();
  const raw=storage.accounting_assistant_ios_v1;
  assert.equal(JSON.parse(raw).format,'AA-state-v1');
  assert(!raw.includes('1234567890123456'));assert(!raw.includes('Private Card'));
  const clear=await window.SecureStorage.decryptState(raw);
  assert.equal(clear.cms_items[0].card_number,'1234567890123456');
  assert.equal(keys.get('device').extractable,false);
  await assert.rejects(crypto.subtle.exportKey('raw',keys.get('device')));
  const corrupt=JSON.parse(raw);corrupt.ciphertext='!';
  await assert.rejects(window.SecureStorage.decryptState(JSON.stringify(corrupt)));
});

test('portable backups authenticate passwords and content',async()=>{
  const payload=store.exportJsonBackup();
  const encrypted=await window.SecureStorage.encryptBackup(payload,'test-passphrase');
  assert(!encrypted.includes('1234567890123456'));
  assert.equal(await window.SecureStorage.decryptBackup(encrypted,'test-passphrase'),payload);
  await assert.rejects(window.SecureStorage.decryptBackup(encrypted,'wrong-passphrase'));
  const corrupt=JSON.parse(encrypted);corrupt.ciphertext='AAAA';
  await assert.rejects(window.SecureStorage.decryptBackup(JSON.stringify(corrupt),'test-passphrase'));
});

test('Jalali months include leap Esfand, not a fixed 29-day February',()=>{
  assert.equal(window.JalaliPicker.daysInMonth(1399,12),30);
  assert.equal(window.JalaliPicker.daysInMonth(1400,12),29);
  assert.equal(window.JalaliPicker.daysInMonth(1403,12),30);
  for(let month=1;month<=11;month++)assert.equal(window.JalaliPicker.daysInMonth(1405,month),month<=6?31:30);
});

test('a missing device key fails closed without replacing the saved ciphertext',async()=>{
  const raw=storage.accounting_assistant_ios_v1;
  keys.clear();
  delete require.cache[require.resolve('../js/secure-storage.js')];
  require('../js/secure-storage.js');
  await assert.rejects(window.SecureStorage.decryptState(raw),/key is missing/);
  assert.equal(storage.accounting_assistant_ios_v1,raw);
});
