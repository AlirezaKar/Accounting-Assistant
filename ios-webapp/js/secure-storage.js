/** AES-256-GCM local vault. The non-extractable device key lives in IndexedDB.
 * This protects data at rest, not a compromised browser or running application.
 */
window.SecureStorage = (() => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const ITERATIONS = 600000;
  const b64 = bytes => btoa(Array.from(new Uint8Array(bytes), byte => String.fromCharCode(byte)).join(''));
  const bytes = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  let keyPromise;

  function deviceKey(required = false) {
    if (keyPromise) return keyPromise;
    keyPromise = new Promise((resolve, reject) => {
      if (!window.crypto?.subtle || !window.indexedDB) {
        reject(new Error('Encrypted storage requires a secure browser with IndexedDB. No data was overwritten.'));
        return;
      }
      const request = indexedDB.open('accounting-assistant-vault', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('keys');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const read = db.transaction('keys', 'readonly').objectStore('keys').get('device');
        read.onerror = () => { db.close(); reject(read.error); };
        read.onsuccess = async () => {
          try {
            if (read.result) { db.close(); resolve(read.result); return; }
            if (required) throw new Error('Encryption key is missing. Restore a backup; the stored data has not been reset.');
            const key = await crypto.subtle.generateKey({name:'AES-GCM', length:256}, false, ['encrypt', 'decrypt']);
            // Recheck under a write transaction so two first-open tabs cannot
            // overwrite each other's key and strand encrypted data.
            const transaction = db.transaction('keys', 'readwrite');
            const store = transaction.objectStore('keys');
            const check = store.get('device');
            let selected;
            check.onsuccess = () => {
              selected = check.result || key;
              if (!check.result) store.put(selected, 'device');
            };
            transaction.oncomplete = () => { db.close(); resolve(selected); };
            transaction.onerror = () => { db.close(); reject(transaction.error); };
            transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Could not save encryption key.')); };
          } catch (error) { db.close(); reject(error); }
        };
      };
    });
    return keyPromise;
  }

  async function encryptState(payload) {
    const key = await deviceKey();
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM', iv:nonce, additionalData:encoder.encode('AA-state-v1')}, key, encoder.encode(payload));
    return JSON.stringify({format:'AA-state-v1', nonce:b64(nonce), ciphertext:b64(ciphertext)});
  }

  async function decryptState(raw) {
    const payload = JSON.parse(raw);
    if (payload.format && payload.format !== 'AA-state-v1') throw new Error('Unsupported encrypted storage format.');
    if (payload.format !== 'AA-state-v1') return payload;
    const key = await deviceKey(true);
    const clear = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes(payload.nonce), additionalData:encoder.encode('AA-state-v1')}, key, bytes(payload.ciphertext));
    return JSON.parse(decoder.decode(clear));
  }

  async function passwordKey(password, salt) {
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:ITERATIONS}, material, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
  }

  async function encryptBackup(payload, password) {
    if (Array.from(password).length < 8) throw new Error('Backup passphrase must contain at least 8 characters.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM', iv:nonce, additionalData:encoder.encode('Accounting-Assistant-backup-v1')}, await passwordKey(password, salt), encoder.encode(payload));
    return JSON.stringify({format:'Accounting-Assistant-Encrypted', version:1, kdf:'PBKDF2-SHA256', iterations:ITERATIONS, salt:b64(salt), nonce:b64(nonce), ciphertext:b64(ciphertext)});
  }

  async function decryptBackup(raw, password) {
    const payload = JSON.parse(raw);
    if (payload.format !== 'Accounting-Assistant-Encrypted') return raw;
    if (payload.version !== 1 || payload.kdf !== 'PBKDF2-SHA256' || payload.iterations !== ITERATIONS) throw new Error('Unsupported encrypted backup.');
    try {
      const clear = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes(payload.nonce), additionalData:encoder.encode('Accounting-Assistant-backup-v1')}, await passwordKey(password, bytes(payload.salt)), bytes(payload.ciphertext));
      return decoder.decode(clear);
    } catch (_) { throw new Error('Incorrect passphrase or damaged backup.'); }
  }
  return {encryptState, decryptState, encryptBackup, decryptBackup};
})();
