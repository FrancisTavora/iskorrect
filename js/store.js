// On-device storage for packs and progress. Small API so it can move to
// IndexedDB later without touching the UI. Methods are synchronous for now;
// callers may `await` them.
const PACKS = 'iskorrect:packs';
const PROG = 'iskorrect:progress:';
const THEME = 'iskorrect:theme';

function readIndex() {
  try {
    const v = JSON.parse(localStorage.getItem(PACKS) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export const store = {
  list() {
    return Object.values(readIndex()).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  },
  get(id) {
    return readIndex()[id] || null;
  },
  save(pack) {
    const all = readIndex();
    all[pack.id] = { ...pack, updated: new Date().toISOString() };
    localStorage.setItem(PACKS, JSON.stringify(all)); // throws if storage is full
    return all[pack.id];
  },
  remove(id) {
    const all = readIndex();
    delete all[id];
    localStorage.setItem(PACKS, JSON.stringify(all));
    localStorage.removeItem(PROG + id);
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
