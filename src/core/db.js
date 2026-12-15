// Archivio su IndexedDB (sopravvive meglio di localStorage, nessun limite di 5 MB).
// Archivi: "meta" (chiavi avvolte, impostazioni non sensibili) e "vault" (dati cifrati + istantanee).

const DB_NAME = 'pitstop';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('vault')) db.createObjectStore('vault');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    const r = fn(s);
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const idbGet = (store, key) => tx(store, 'readonly', (s) => s.get(key));
export const idbSet = (store, key, val) => tx(store, 'readwrite', (s) => s.put(val, key));
export const idbDel = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));
export const idbKeys = (store) => tx(store, 'readonly', (s) => s.getAllKeys());

export async function idbClearAll() {
  await tx('meta', 'readwrite', (s) => s.clear());
  await tx('vault', 'readwrite', (s) => s.clear());
}

/** Chiede al browser di non cancellare i dati in caso di poco spazio (Chrome, Edge, Firefox, Safari 15.2+). */
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return 'non-supportato';
    if (await navigator.storage.persisted()) return 'persistente';
    return (await navigator.storage.persist()) ? 'persistente' : 'non-concesso';
  } catch { return 'non-supportato'; }
}

export async function storageEstimate() {
  try { return await navigator.storage.estimate(); } catch { return null; }
}
