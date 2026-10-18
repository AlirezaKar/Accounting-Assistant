// Minimal IndexedDB key-store double for Node unit tests; production uses browser IndexedDB.
const { webcrypto } = require('node:crypto');
function setupVault() {
  const keys = new Map();
  const db = {
    createObjectStore() {}, close() {},
    transaction() {
      const transaction = { objectStore: () => ({
        get(key) { const request={}; queueMicrotask(()=>{request.result=keys.get(key);request.onsuccess?.();queueMicrotask(()=>transaction.oncomplete?.());});return request; },
        put(value,key) { keys.set(key,value);queueMicrotask(()=>transaction.oncomplete?.()); }
      }) };
      return transaction;
    }
  };
  const indexedDB = {open() {
    const request={};queueMicrotask(()=>{request.result=db;request.onupgradeneeded?.();request.onsuccess?.();});return request;
  }};
  Object.defineProperty(global, 'crypto', {value:webcrypto, configurable:true});
  global.indexedDB=indexedDB;
  window.crypto=webcrypto;window.indexedDB=indexedDB;
  require('../js/secure-storage.js');
  return keys;
}
module.exports={setupVault};
