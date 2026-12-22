// On-device storage. Packs live in IndexedDB, which holds hundreds of MB (the
// old place, localStorage, stops at about 5 MB for everything together).
// Everything is also kept in memory, so reading stays synchronous:
//   await store.ready()   once, before the first screen
//   store.save(pack)      updates memory now and writes in the background
//   await store.flush()   waits for the writes; throws if one failed
// A failed write that nobody waits for sends "iskorrect:savefail" on globalThis.
// Progress and theme are small and stay in localStorage.
const PACKS = 'iskorrect:packs';
const PROG = 'iskorrect:progress:';
const THEME = 'iskorrect:theme';
const DB = 'iskorrect';

let packs = null; // Map id -> pack
let db = null; // null: IndexedDB is not available, use localStorage
let writes = [];
let channel = null;

function readOld() {
  try {
    const v = JSON.parse(localStorage.getItem(PACKS) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
const all = () => (packs ||= new Map(Object.entries(readOld())));

const done = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = tx.onabort = () => rej(tx.error || new Error('Could not save.'));
});
const asked = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

function openDb() {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  return new Promise((res) => {
    let req;
    try { req = indexedDB.open(DB, 1); } catch { res(null); return; }
    req.onupgradeneeded = () => req.result.createObjectStore('packs', { keyPath: 'id' });
    req.onsuccess = () => res(req.result);
    req.onerror = () => res(null); // some private windows refuse it
    setTimeout(() => res(null), 4000);
  });
}

async function load() {
  db = await openDb();
  if (!db) { all(); return; }
  try {
    const list = await asked(db.transaction('packs').objectStore('packs').getAll());
    packs = new Map(list.map((p) => [p.id, p]));
    await moveOld();
  } catch {
    db = null;
    packs = null;
    all();
    return;
  }
  if (globalThis.BroadcastChannel) {
    channel = new BroadcastChannel('iskorrect:packs'); // another tab saved something
    channel.onmessage = async ({ data }) => {
      const p = await asked(db.transaction('packs').objectStore('packs').get(data)).catch(() => null);
      if (p) packs.set(data, p); else packs.delete(data);
    };
  }
}

// Packs from before IndexedDB. The old copy goes only after the new one is written.
async function moveOld() {
  const old = Object.values(readOld()).filter((p) => p && p.id);
  if (!old.length) return;
  const tx = db.transaction('packs', 'readwrite');
  const ok = done(tx);
  for (const p of old) {
    const have = packs.get(p.id);
    if (have && String(have.updated) >= String(p.updated)) continue;
    tx.objectStore('packs').put(p);
    packs.set(p.id, p);
  }
  await ok;
  localStorage.removeItem(PACKS);
}

function write(id, fn, undo) {
  if (!db) {
    try { localStorage.setItem(PACKS, JSON.stringify(Object.fromEntries(all()))); } catch (e) { undo(); throw e; }
    return;
  }
  let p;
  try {
    const tx = db.transaction('packs', 'readwrite');
    p = done(tx);
    fn(tx.objectStore('packs'));
  } catch (e) { p = Promise.reject(e); }
  const entry = { failed: null };
  entry.p = p.then(() => channel?.postMessage(id), (e) => {
    undo();
    entry.failed = e;
    globalThis.dispatchEvent?.(new CustomEvent('iskorrect:savefail', { detail: e }));
  });
  writes.push(entry);
}

let readying = null;

export const store = {
  ready: () => (readying ||= load()),
  // The list is for reading only; get() gives a copy that is safe to change.
  list() {
    return [...all().values()].sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  },
  get(id) {
    const p = all().get(id);
    return p ? structuredClone(p) : null;
  },
  save(pack) {
    const before = all().get(pack.id);
    const rec = structuredClone({ ...pack, updated: new Date().toISOString() });
    all().set(rec.id, rec);
    write(rec.id, (s) => s.put(rec), () => { if (all().get(rec.id) === rec) { if (before) all().set(rec.id, before); else all().delete(rec.id); } });
    return structuredClone(rec);
  },
  async flush() {
    const mine = writes;
    writes = [];
    await Promise.all(mine.map((w) => w.p));
    const bad = mine.find((w) => w.failed);
    if (bad) throw bad.failed;
  },
  remove(id) {
    const before = all().get(id);
    all().delete(id);
    write(id, (s) => s.delete(id), () => { if (before) all().set(id, before); });
    localStorage.removeItem(PROG + id);
  },
  // Asks the browser not to clear our data when space runs low.
  async keep() {
    try { await navigator.storage?.persist?.(); } catch { /* it decides */ }
  },
  getProgress(id) {
    try { return JSON.parse(localStorage.getItem(PROG + id) || '{}'); } catch { return {}; }
  },
  setProgress(id, data) {
    localStorage.setItem(PROG + id, JSON.stringify(data));
  },
  getTheme: () => localStorage.getItem(THEME) || 'auto',
  setTheme: (t) => (t === 'auto' ? localStorage.removeItem(THEME) : localStorage.setItem(THEME, t)),
};
