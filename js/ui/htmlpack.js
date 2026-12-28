// HTML reviewers (for example ones made with the exam-reviewer skill) kept in the
// library and opened offline. They run in a sandboxed frame with no access to
// iskorrect's storage or the rest of the page.
import { h, toast } from './util.js';
import { download } from '../share.js';
import { setTop, iconButton } from './chrome.js';

const INDEX = 'iskorrect:html';
const BODY = 'iskorrect:html:';

const readIndex = () => { try { return JSON.parse(localStorage.getItem(INDEX) || '[]'); } catch { return []; } };

export const htmlStore = {
  list: () => readIndex().sort((a, b) => String(b.added).localeCompare(String(a.added))),
  get: (id) => { try { return localStorage.getItem(BODY + id); } catch { return null; } },
  add(name, html) {
    const title = (html.match(/<title[^>]*>([^<]{1,120})<\/title>/i) || [])[1]?.trim() || name.replace(/\.html?$/i, '');
    const id = 'h-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    localStorage.setItem(BODY + id, html); // throws when storage is full
    const idx = readIndex();
    idx.push({ id, title: decodeEntities(title), file: name, size: html.length, added: new Date().toISOString() });
    localStorage.setItem(INDEX, JSON.stringify(idx));
    return id;
  },
  remove(id) {
    localStorage.removeItem(BODY + id);
    localStorage.setItem(INDEX, JSON.stringify(readIndex().filter((x) => x.id !== id)));
  },
};

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export const looksLikeHtml = (name, text) => /\.html?$/i.test(name) || /^\s*<(!doctype html|html)/i.test(text);

export function render(el, id) {
  const meta = htmlStore.list().find((x) => x.id === id);
  const html = htmlStore.get(id);
  if (!meta || html == null) {
    el.replaceChildren(h('div', { class: 'screen' }, h('div', { class: 'card empty' }, h('h2', {}, 'Reviewer not found'), h('a', { class: 'btn primary', href: '#/' }, 'Go home'))));
    return;
  }
  // allow-scripts without allow-same-origin: the page runs, but in its own
  // locked-down origin, so it cannot read iskorrect's data.
  const frame = h('iframe', { class: 'html-frame', title: meta.title, sandbox: 'allow-scripts allow-modals allow-popups allow-forms', referrerpolicy: 'no-referrer' });
  frame.srcdoc = html;
  setTop({ title: meta.title, back: '#/', actions: [iconButton('download', 'Save as a file', { onclick: () => download(meta.file || meta.title + '.html', html, 'text/html') })] });
  el.replaceChildren(h('div', { class: 'screen html-screen' },
    frame));
}

export async function importHtmlFile(f) {
  const text = await f.text();
  try { return htmlStore.add(f.name, text); } catch { toast('Could not save: device storage is full.'); return null; }
}
