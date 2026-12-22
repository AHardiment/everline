import builtinData from '../data/archive.json';

/*
 * Local tree storage.
 *
 * "The original archive" is always built into the app and is never rewritten.
 * Uploaded trees live in IndexedDB, in this browser only. Only the active tree
 * id sits in localStorage, so the app can pick up where the visitor left off.
 */

export const ORIGINAL_ID = 'original';
export const ACTIVE_KEY = 'everline.activeTreeId';
const DB_NAME = 'everline-trees';
const DB_VERSION = 1;
const META_STORE = 'trees';
const DATA_STORE = 'datasets';
const FLASH_KEY = 'everline.flash';

export const ORIGINAL_NAME = 'The original archive';

function builtinMeta() {
  return {
    id: ORIGINAL_ID,
    name: ORIGINAL_NAME,
    builtin: true,
    createdAt: null,
    updatedAt: null,
    sourceFiles: [builtinData.meta.source || 'Fictional demo dataset'],
    peopleCount: builtinData.meta.totalPeople,
    linkedCount: builtinData.meta.connectedPeople,
    storiesCount: builtinData.meta.stories,
    yearMin: builtinData.meta.yearMin,
    yearMax: builtinData.meta.yearMax,
  };
}

export function getBuiltinData() {
  return builtinData;
}

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser cannot save trees locally (IndexedDB is not available).'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      let request;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(DATA_STORE)) db.createObjectStore(DATA_STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open local tree storage.'));
      request.onblocked = () => reject(new Error('Local tree storage is blocked by another tab. Close other tabs and try again.'));
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Local tree storage failed.'));
    tx.onabort = () => reject(tx.error || new Error('Local tree storage was aborted.'));
  });
}

function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Local tree storage read failed.'));
  });
}

/** Metadata for the built-in tree followed by every locally stored tree. */
export async function listTrees() {
  let stored;
  try {
    const db = await openDb();
    const tx = db.transaction(META_STORE, 'readonly');
    stored = await requestValue(tx.objectStore(META_STORE).getAll());
  } catch {
    stored = [];
  }
  stored.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return [builtinMeta(), ...stored];
}

export async function loadTreeData(id) {
  if (id === ORIGINAL_ID) return builtinData;
  const db = await openDb();
  const tx = db.transaction(DATA_STORE, 'readonly');
  const row = await requestValue(tx.objectStore(DATA_STORE).get(id));
  return row?.data || null;
}

export async function saveTree({ id, name, data, sourceFiles = [], createdAt = null }) {
  const now = Date.now();
  const meta = {
    id,
    name,
    builtin: false,
    createdAt: createdAt || now,
    updatedAt: now,
    sourceFiles,
    peopleCount: data.meta.totalPeople,
    linkedCount: data.meta.connectedPeople,
    storiesCount: data.meta.stories || 0,
    yearMin: data.meta.yearMin,
    yearMax: data.meta.yearMax,
  };
  const db = await openDb();
  const tx = db.transaction([META_STORE, DATA_STORE], 'readwrite');
  tx.objectStore(META_STORE).put(meta);
  tx.objectStore(DATA_STORE).put({ id, data });
  await txDone(tx);
  return meta;
}

export async function deleteTree(id) {
  if (id === ORIGINAL_ID) throw new Error('The original archive cannot be deleted.');
  const db = await openDb();
  const tx = db.transaction([META_STORE, DATA_STORE], 'readwrite');
  tx.objectStore(META_STORE).delete(id);
  tx.objectStore(DATA_STORE).delete(id);
  await txDone(tx);
}

export function setActiveTreeId(id) {
  try {
    window.localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* Storage may be disabled. The reload will then fall back to the original tree. */
  }
}

export function getActiveTreeId() {
  try {
    return window.localStorage.getItem(ACTIVE_KEY) || ORIGINAL_ID;
  } catch {
    return ORIGINAL_ID;
  }
}

/** Tree metadata + dataset for the active tree, with a safe fallback to the original. */
export async function getActiveTree() {
  const wanted = getActiveTreeId();
  if (wanted !== ORIGINAL_ID) {
    try {
      const db = await openDb();
      const tx = db.transaction(META_STORE, 'readonly');
      const meta = await requestValue(tx.objectStore(META_STORE).get(wanted));
      if (meta) {
        const data = await loadTreeData(wanted);
        if (data) return { meta, data };
      }
    } catch {
      /* Fall through to the built-in archive. */
    }
    setActiveTreeId(ORIGINAL_ID);
  }
  return { meta: builtinMeta(), data: builtinData };
}

export function setFlash(message) {
  try {
    window.sessionStorage.setItem(FLASH_KEY, message);
  } catch {
    /* A missing toast should not stop an upload. */
  }
}

export function takeFlash() {
  try {
    const message = window.sessionStorage.getItem(FLASH_KEY);
    if (message) window.sessionStorage.removeItem(FLASH_KEY);
    return message || '';
  } catch {
    return '';
  }
}

export function reloadWithTree(id) {
  setActiveTreeId(id);
  window.location.reload();
}
