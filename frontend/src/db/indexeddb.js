/**
 * IndexedDB storage layer for private user data.
 * Data stored here never leaves the user's device — not even the server admin can access it.
 *
 * Stores:
 *   transactions  - user's financial transactions
 *   goals         - user's savings goals
 *   profiles      - user's profiles
 *   settings      - user's app settings
 *   smsFormats    - user's custom SMS parsing formats
 */

const DB_NAME = "AccountingAssistantDB";
const DB_VERSION = 1;

// Object store schemas: { name, keyPath, autoIncrement, indexes: [{name, keyPath, options}] }
const STORES = {
  transactions: {
    keyPath: "id",
    autoIncrement: false,
    indexes: [
      { name: "profile_id", keyPath: "profile_id", options: { unique: false } },
      { name: "iso_date", keyPath: "iso_date", options: { unique: false } },
      { name: "tx_type", keyPath: "tx_type", options: { unique: false } },
    ],
  },
  goals: {
    keyPath: "id",
    autoIncrement: false,
    indexes: [
      { name: "profile_id", keyPath: "profile_id", options: { unique: false } },
    ],
  },
  profiles: {
    keyPath: "id",
    autoIncrement: false,
    indexes: [],
  },
  settings: {
    keyPath: "key",
    autoIncrement: false,
    indexes: [
      { name: "profile_id", keyPath: "profile_id", options: { unique: false } },
    ],
  },
  smsFormats: {
    keyPath: "id",
    autoIncrement: false,
    indexes: [],
  },
};

let dbPromise = null;

function initDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      for (const [storeName, config] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, {
            keyPath: config.keyPath,
            autoIncrement: config.autoIncrement,
          });

          for (const index of config.indexes) {
            store.createIndex(index.name, index.keyPath, index.options);
          }
        }
      }
    };

    request.onsuccess = (event) => {
      resolve(event.target.result);
    };

    request.onerror = (event) => {
      reject(new Error(`IndexedDB error: ${event.target.error}`));
    };
  });

  return dbPromise;
}

function getStore(storeName, mode = "readonly") {
  return initDB().then((db) => {
    const tx = db.transaction(storeName, mode);
    return tx.objectStore(storeName);
  });
}

/**
 * Generic CRUD operations
 */

export async function dbPut(storeName, item) {
  const store = await getStore(storeName, "readwrite");
  return new Promise((resolve, reject) => {
    const request = store.put(item);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function dbGet(storeName, key) {
  const store = await getStore(storeName, "readonly");
  return new Promise((resolve, reject) => {
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function dbDelete(storeName, key) {
  const store = await getStore(storeName, "readwrite");
  return new Promise((resolve, reject) => {
    const request = store.delete(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function dbGetAll(storeName, indexName = null, indexValue = null) {
  const store = await getStore(storeName, "readonly");
  return new Promise((resolve, reject) => {
    const source = indexName ? store.index(indexName) : store;
    const request = indexName ? source.getAll(IDBKeyRange.only(indexValue)) : source.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function dbClear(storeName) {
  const store = await getStore(storeName, "readwrite");
  return new Promise((resolve, reject) => {
    const request = store.clear();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Convenience wrappers per store
 */

// Transactions
export const txDb = {
  getAll: () => dbGetAll("transactions"),
  getByProfile: (profileId) => dbGetAll("transactions", "profile_id", profileId),
  put: (tx) => dbPut("transactions", tx),
  delete: (id) => dbDelete("transactions", id),
  clear: () => dbClear("transactions"),
};

// Goals
export const goalDb = {
  getAll: () => dbGetAll("goals"),
  getByProfile: (profileId) => dbGetAll("goals", "profile_id", profileId),
  put: (goal) => dbPut("goals", goal),
  delete: (id) => dbDelete("goals", id),
  clear: () => dbClear("goals"),
};

// Profiles
export const profileDb = {
  getAll: () => dbGetAll("profiles"),
  put: (profile) => dbPut("profiles", profile),
  delete: (id) => dbDelete("profiles", id),
  clear: () => dbClear("profiles"),
};

// Settings
export const settingsDb = {
  getAll: () => dbGetAll("settings"),
  getByProfile: (profileId) => dbGetAll("settings", "profile_id", profileId),
  put: (setting) => dbPut("settings", setting),
  delete: (key) => dbDelete("settings", key),
  clear: () => dbClear("settings"),
};

// SMS Formats
export const smsFormatDb = {
  getAll: () => dbGetAll("smsFormats"),
  put: (format) => dbPut("smsFormats", format),
  delete: (id) => dbDelete("smsFormats", id),
  clear: () => dbClear("smsFormats"),
};

/**
 * Export all data to a JSON-serializable object (for backup)
 */
export async function exportAllData() {
  const [transactions, goals, profiles, settings, smsFormats] = await Promise.all([
    txDb.getAll(),
    goalDb.getAll(),
    profileDb.getAll(),
    settingsDb.getAll(),
    smsFormatDb.getAll(),
  ]);

  return {
    transactions,
    goals,
    profiles,
    settings,
    smsFormats,
    exportedAt: new Date().toISOString(),
    version: 1,
  };
}

/**
 * Import data from a JSON object (for restore)
 * @param {Object} data - The exported data object
 * @param {boolean} merge - If true, merge with existing; if false, replace all
 */
export async function importAllData(data, merge = true) {
  if (!merge) {
    await Promise.all([
      txDb.clear(),
      goalDb.clear(),
      profileDb.clear(),
      settingsDb.clear(),
      smsFormatDb.clear(),
    ]);
  }

  const puts = [];
  if (data.transactions) puts.push(...data.transactions.map((t) => txDb.put(t)));
  if (data.goals) puts.push(...data.goals.map((g) => goalDb.put(g)));
  if (data.profiles) puts.push(...data.profiles.map((p) => profileDb.put(p)));
  if (data.settings) puts.push(...data.settings.map((s) => settingsDb.put(s)));
  if (data.smsFormats) puts.push(...data.smsFormats.map((f) => smsFormatDb.put(f)));

  await Promise.all(puts);
  return {
    importedTransactions: data.transactions ? data.transactions.length : 0,
    importedGoals: data.goals ? data.goals.length : 0,
    importedProfiles: data.profiles ? data.profiles.length : 0,
    importedSettings: data.settings ? data.settings.length : 0,
    importedSmsFormats: data.smsFormats ? data.smsFormats.length : 0,
  };
}

/**
 * Check if IndexedDB is available in this browser
 */
export function isIndexedDBAvailable() {
  return typeof indexedDB !== "undefined";
}
