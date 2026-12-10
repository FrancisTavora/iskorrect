// Seeded randomness, so the same notes and the same seed always give the same
// reviewer. Nothing in the engine may call Math.random().

// FNV-1a: turns any string into a 32-bit number. Used for seeds and stable ids.
export function hashString(s) {
  let h = 0x811c9dc5;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Short, stable, url-safe id from any string.
export function hashId(s, prefix = '') {
  return prefix + hashString(s).toString(36).padStart(7, '0');
}

// mulberry32: tiny, fast, good enough for shuffling quiz questions.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// makeRng(seed): seed can be a number, a string, or several parts that are
// mixed together, e.g. makeRng(settings.seed, 'mock', topicId).
export function makeRng(...parts) {
  const seed = parts.length === 1 && typeof parts[0] === 'number' ? parts[0] : hashString(parts.map(String).join('\u0001'));
  return mulberry32(seed);
}

const asRng = (r) => (typeof r === 'function' ? r : makeRng(r ?? 1));

// Random integer in [0, n).
export function randInt(n, rng) {
  return Math.floor(asRng(rng)() * n);
}

// Returns a shuffled copy. `rng` can be an rng function or a seed.
export function shuffle(arr, rng) {
  const r = asRng(rng);
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// pick(arr, rng): one item. pick(arr, rng, n): n different items.
export function pick(arr, rng, n) {
  const r = asRng(rng);
  if (n === undefined) return arr.length ? arr[Math.floor(r() * arr.length)] : undefined;
  return shuffle(arr, r).slice(0, Math.max(0, n));
}
