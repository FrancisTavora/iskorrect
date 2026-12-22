// Library screen: list, open, delete, import, export, share.
import { store } from '../store.js';
import { normalizePack, extractJson } from '../schema.js';
import { makeShareLink, packToJson, download, fileName } from '../share.js';
import { h, toast, copyText } from './util.js';
import { libraryCard } from './ai-settings.js'; // Phase 7
import { htmlStore, looksLikeHtml } from './htmlpack.js';

export async function importText(text) {
  const raw = JSON.parse(extractJson(text));
  const fresh = normalizePack({ ...raw, id: '' }); // always a new copy
  store.save(fresh);
  await store.flush();
  return fresh;
}

export async function shareOne(pack) {
  const link = await makeShareLink(pack);
  if (link) {
    if (navigator.share) { try { await navigator.share({ title: pack.title, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    toast((await copyText(link)) ? 'Link copied' : 'Could not copy the link');
  } else {
    download(fileName(pack), packToJson(pack));
    toast('Too big for a link, so it was saved as a file instead');
  }
}

export function render(el) {
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);
  const draw = () => {
    const packs = store.list();
    const htmls = htmlStore.list();
    const file = h('input', { type: 'file', accept: '.json,application/json,.html,.htm,text/html', multiple: true, hidden: true, onchange: async (e) => {
      const files = [...e.target.files];
      for (const f of files) {
        try {
          const text = await f.text();
          if (looksLikeHtml(f.name, text)) { htmlStore.add(f.name, text); toast('Added ' + f.name); continue; }
          const p = await importText(text);
          toast('Imported ' + p.title);
        } catch (err) { toast(f.name + ': ' + (/quota/i.test(err.name + err.message) ? 'device storage is full' : err.message || 'not a reviewer file')); }
      }
      e.target.value = '';
      draw();
    } });
    root.replaceChildren(
      h('div', { class: 'head' }, h('h1', {}, 'Library'),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => file.click() }, 'Import'),
          h('a', { class: 'btn primary', href: '#/new' }, '+ New'))),
      file,
      (packs.length || htmls.length) ? h('ul', { class: 'list' }, packs.map(item), htmls.map(htmlItem)) : h('div', { class: 'card empty' },
        h('h2', {}, 'No reviewers yet'),
        h('p', { class: 'muted' }, 'Add your PDFs or paste your notes and get a reviewer that works offline.'),
        h('a', { class: 'btn primary', href: '#/new' }, 'Make your first reviewer')),
      h('p', { class: 'muted small' }, 'Import takes reviewer files (.json) and HTML reviewers (.html), like ones made with the exam-reviewer skill.'),
      libraryCard(),
    );
  };
  const htmlItem = (x) => h('li', { class: 'card item' },
    h('a', { class: 'title', href: '#/h/' + x.id }, x.title),
    h('div', { class: 'muted small' }, 'HTML reviewer · ' + Math.round(x.size / 1024) + ' KB'),
    h('div', { class: 'row' },
      h('a', { class: 'btn small', href: '#/h/' + x.id }, 'Open'),
      h('button', { class: 'btn small danger', onclick: () => { if (confirm('Delete "' + x.title + '" from this device?')) { htmlStore.remove(x.id); draw(); } } }, 'Delete')));
  const item = (p) => h('li', { class: 'card item' },
    h('a', { class: 'title', href: '#/r/' + p.id }, p.title),
    h('div', { class: 'muted small' }, [p.subject, p.topics.length + ' topics', p.questions.length && p.questions.length + ' questions'].filter(Boolean).join(' · ')),
    h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => download(fileName(p), packToJson(p)) }, 'Export'),
      h('button', { class: 'btn small', onclick: () => shareOne(p) }, 'Share'),
      h('button', { class: 'btn small danger', onclick: () => { if (confirm('Delete "' + p.title + '" from this device?')) { store.remove(p.id); draw(); } } }, 'Delete')));
  draw();
}
