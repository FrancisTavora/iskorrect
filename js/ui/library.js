// Home screen: the next thing to do, then every reviewer on this device.
import { store } from '../store.js';
import { normalizePack, extractJson } from '../schema.js';
import { makeShareLink, packToJson, download, fileName } from '../share.js';
import { topicLevels, countLevels, countdown, daysUntil } from '../mastery.js';
import { h, toast, copyText } from './util.js';
import { icon } from './icons.js';
import { setTop, settingsLink, iconButton } from './chrome.js';
import { openMenu } from './sheet.js';
import { packMenu } from './manage.js';
import { nextAction } from './quizstart.js';
import { levelBar } from './levels.js';
import { htmlStore, looksLikeHtml } from './htmlpack.js';

export async function importText(text) {
  const raw = JSON.parse(extractJson(text));
  const fresh = normalizePack({ ...raw, id: '' }); // always a new copy
  store.save(fresh);
  await store.flush();
  return fresh;
}

// A finished reviewer (.json, or an interactive .html), not study material.
export const isReviewerFile = (name, text) => /\.json$/i.test(name) || (looksLikeHtml(name, text) && /<script[\s>]/i.test(text));

export const isFull = (err) => /quota/i.test(err?.name + ' ' + err?.message);

// Returns the hash that opens it.
export async function importReviewerFile(name, text) {
  if (looksLikeHtml(name, text)) return '#/h/' + htmlStore.add(name, text);
  return '#/r/' + (await importText(text)).id;
}

export function openFilesButton(onDone, cls = 'btn') {
  const file = h('input', { type: 'file', accept: '.json,application/json,.html,.htm,text/html', multiple: true, hidden: true, onchange: async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    let ok = 0;
    for (const f of files) {
      try { await importReviewerFile(f.name, await f.text()); ok++; } catch (err) {
        toast(f.name + ': ' + (isFull(err) ? 'this device is out of space' : err instanceof SyntaxError ? 'this is not a reviewer file' : err.message || 'this is not a reviewer file'));
      }
    }
    if (ok) { toast(ok === 1 ? 'Added to your reviewers' : 'Added ' + ok + ' reviewers'); onDone(); }
  } });
  return h('span', {}, file, h('button', { class: cls, type: 'button', onclick: () => file.click() }, 'Choose file'));
}

export async function shareOne(pack) {
  const link = await makeShareLink(pack);
  if (link) {
    if (navigator.share) { try { await navigator.share({ title: pack.title, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    toast((await copyText(link)) ? 'Link copied' : 'Could not copy the link');
  } else {
    download(fileName(pack), packToJson(pack));
    toast('Too big for a link, so it was saved as a file. Send the file, and tell them to choose it in New on this site.');
  }
}

async function addSample() {
  const res = await fetch('samples/biology-photosynthesis.pack.json');
  if (!res.ok) throw new Error('Could not open the sample.');
  const p = await importText(await res.text());
  location.hash = '#/r/' + p.id;
}

const lastUsed = (p, prog) => (String(prog.seen || '') > String(p.updated) ? prog.seen : String(p.updated));

export function render(el) {
  setTop({ actions: [settingsLink()] });
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);
  const draw = () => {
    const packs = store.list().map((p) => ({ p, prog: store.getProgress(p.id) })).sort((a, b) => lastUsed(b.p, b.prog).localeCompare(lastUsed(a.p, a.prog)));
    const htmls = htmlStore.list();
    if (!packs.length && !htmls.length) { root.replaceChildren(...welcome()); return; }
    root.replaceChildren(...[
      packs.length > 0 && hero(packs[0]),
      h('div', { class: 'head' }, h('h1', {}, 'My reviewers'), h('a', { class: 'btn', href: '#/new' }, icon('plus', 18), 'New')),
      h('ul', { class: 'list' }, packs.map(item), htmls.map(htmlItem)),
    ].filter(Boolean));
  };

  const welcome = () => [
    h('div', { class: 'welcome' },
      h('h1', {}, 'Turn your modules into quizzes'),
      h('p', {}, 'Add what your prof gave you. You get lessons, quizzes and flashcards, and it shows you what you’re weak at.'),
      h('a', { class: 'btn primary big', href: '#/new' }, icon('plus'), 'Add your files or notes'),
      h('button', { class: 'btn big', type: 'button', onclick: () => addSample().catch((e) => toast(e.message)) }, 'Try a sample first')),
    h('p', { class: 'muted small ctr' }, 'Free, no account. Your files stay on this device.'),
  ];

  // Reads and scores one pack; a list of them stays quick.
  const hero = ({ p, prog }) => {
    const a = nextAction(p, prog);
    return h('section', { class: 'pad-card' },
      h('div', { class: 'pad-from' }, p.title + (countdown(p.exam?.date) ? ' · ' + countdown(p.exam.date) : '')),
      h('h2', {}, a.title), a.text && h('p', {}, a.text),
      h('button', { class: 'btn primary', type: 'button', onclick: a.run }, a.button));
  };

  const item = ({ p, prog }) => {
    const levels = topicLevels(p, prog);
    const n = countLevels(levels);
    const d = daysUntil(p.exam?.date);
    return h('li', { class: 'card item' },
      h('a', { class: 'item-main', href: '#/r/' + encodeURIComponent(p.id) },
        h('span', { class: 'title' }, p.title),
        h('span', { class: 'muted small' }, [p.subject, p.topics.length + (p.topics.length === 1 ? ' topic' : ' topics'), p.exams?.length && p.exams.length + (p.exams.length === 1 ? ' past exam' : ' past exams')].filter(Boolean).join(' · ')),
        d != null && d >= 0 && h('span', { class: 'small due' + (d <= 3 ? ' soon' : '') }, countdown(p.exam.date)),
        levels.length > 0 && n.new < levels.length && levelBar(n)),
      iconButton('more', 'Options for ' + p.title, { onclick: () => packMenu(p, { onChange: draw }) }));
  };

  const htmlItem = (x) => h('li', { class: 'card item' },
    h('a', { class: 'item-main', href: '#/h/' + x.id }, h('span', { class: 'title' }, x.title), h('span', { class: 'muted small' }, 'HTML reviewer')),
    iconButton('more', 'Options for ' + x.title, { onclick: () => openMenu(x.title, [
      { icon: 'download', text: 'Save as a file', run: () => download(x.file || x.title + '.html', htmlStore.get(x.id), 'text/html') },
      { icon: 'trash', text: 'Delete', danger: true, run: () => { if (confirm('Delete "' + x.title + '" from this device?')) { htmlStore.remove(x.id); draw(); } } }]) }));
  draw();
}
