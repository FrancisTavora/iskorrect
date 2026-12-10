// Learn tab: Focus callout, then per topic TL;DR, explanation, step demos, edge cases, remember, T/F traps.
import { h } from './util.js';
import { stepper } from './steps.js';

export const id = 'learn';
export const label = 'Learn';
export const icon = '📖';
export const hasContent = (p) => p.topics.some((t) => t.tldr || t.body || t.edgeCases.length || t.remember.length || t.traps.length);

function bodyNodes(text) {
  const out = [];
  let ul = null;
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('### ')) { ul = null; out.push(h('h4', {}, line.slice(4))); }
    else if (/^[-*•]\s+/.test(line)) { if (!ul) { ul = h('ul', {}); out.push(ul); } ul.append(h('li', {}, line.replace(/^[-*•]\s+/, ''))); }
    else { ul = null; out.push(h('p', {}, line)); }
  }
  return out;
}

function trap(t) {
  const fb = h('div', { class: 'fb', hidden: '' });
  const btn = h('button', { class: 'btn small', 'aria-expanded': 'false', onclick: () => {
    const show = fb.hasAttribute('hidden');
    fb.toggleAttribute('hidden', !show);
    btn.setAttribute('aria-expanded', String(show));
    btn.textContent = show ? 'Hide answer' : 'Tap to reveal';
  } }, 'Tap to reveal');
  fb.append(h('strong', { class: t.answer ? 'ok' : 'bad' }, t.answer ? 'True. ' : 'False. '), t.why || '');
  return h('li', { class: 'trap' }, h('div', {}, '“' + t.statement + '”'), btn, fb);
}

const list = (items) => h('ul', {}, items.map((x) => h('li', {}, x)));

export function render(el, pack) {
  const focus = (pack.settings?.focus?.length ? pack.settings.focus : pack.focus || []).map((i) => pack.topics.find((t) => t.id === i)).filter(Boolean);
  const kids = [];
  if (focus.length) {
    kids.push(h('div', { class: 'card callout' }, h('h2', {}, '🎯 Focus on these first'),
      h('ul', {}, focus.map((t) => h('li', {}, h('a', { href: '#t-' + t.id, onclick: (e) => { e.preventDefault(); const d = document.getElementById('t-' + t.id); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, t.title), t.tldr ? ' — ' + t.tldr : '')))));
  }
  for (const t of pack.topics) {
    if (!hasContent({ topics: [t] })) continue;
    const d = h('details', { class: 'card topic', id: 't-' + t.id, open: focus.includes(t) || pack.topics.length === 1 });
    d.append(h('summary', {}, h('span', { class: 'ttl' }, t.title), focus.includes(t) && h('span', { class: 'chip' }, 'Focus')));
    if (t.tldr) d.append(h('div', { class: 'tldr' }, h('strong', {}, 'TL;DR '), t.tldr, t.tldrAuto && h('span', { class: 'muted small' }, ' (auto)')));
    if (t.body) d.append(h('h3', {}, 'The full picture'), ...bodyNodes(t.body));
    if (t.steps.length) d.append(h('h3', {}, 'Step by step'), ...t.steps.map((l) => h('div', {}, l.title && h('h4', {}, l.title), stepper(l))));
    if (t.edgeCases.length) d.append(h('h3', {}, 'Every edge case'), list(t.edgeCases));
    if (t.remember.length) d.append(h('h3', {}, 'Remember for the exam'), h('div', { class: 'callout inner' }, list(t.remember)));
    if (t.traps.length) d.append(h('h3', {}, 'True or false traps'), h('ul', { class: 'list' }, t.traps.map(trap)));
    kids.push(d);
  }
  el.replaceChildren(...kids);
}
