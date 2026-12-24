// שמירה בדפדפן (IndexedDB): הבגדים, תמונות ההשראה והפרופיל.
// הכול נשאר במכשיר של המשתמשת. שום דבר לא נשלח לשרת.

const DB_NAME = 'closet-app';
const DB_VERSION = 1;
let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of ['items', 'inspo']) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function withStore(storeName, mode, action) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

const Store = {
  all: store => withStore(store, 'readonly', s => s.getAll()),
  get: (store, key) => withStore(store, 'readonly', s => s.get(key)),
  put: (store, value, key) => withStore(store, 'readwrite', s => (key === undefined ? s.put(value) : s.put(value, key))),
  remove: (store, key) => withStore(store, 'readwrite', s => s.delete(key)),
};
