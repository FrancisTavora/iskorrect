// Export, import and share-link helpers. No DOM access except download().
import { normalizePack } from './schema.js';

const toB64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (b64) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export const MAX_LINK = 6000; // chars of hash; longer links break in many apps

// Returns a URL, or null if it is too long (use a file instead).
export async function makeShareLink(pack) {
  const { id, updated, ...rest } = pack;
  const bytes = new TextEncoder().encode(JSON.stringify(rest));
  let data;
  if (typeof CompressionStream === 'undefined') return null;
  data = 'z' + toB64(await pipe(bytes, new CompressionStream('deflate-raw')));
  if (data.length > MAX_LINK) return null;
  return location.href.split('#')[0] + '#/s/' + data;
}

export async function readShareData(data) {
  const kind = data[0];
  let bytes = fromB64(data.slice(1));
  if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  else if (kind !== 'r') throw new Error('This link is not valid.');
  const pack = normalizePack(new TextDecoder().decode(bytes));
  return pack;
}

export const packToJson = (pack) => JSON.stringify(pack, null, 2);

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const fileName = (pack) => (pack.title || 'reviewer').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.iskorrect.json';
