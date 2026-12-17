// Safe rich text for problems, answers and solutions (often written by a chatbot).
// Builds DOM nodes, never innerHTML, so a shared pack cannot inject markup.
// Supports: paragraphs, "- " and "1. " lists, "| a | b |" tables, "### " headings,
// ``` code blocks, **bold**, *italic*, `code`, x_{sub}, x^{sup}, and bare x_1, 2^10.
import { h } from './util.js';

export function rich(text, { inline = false } = {}) {
  const src = String(text ?? '');
  if (inline) return h('span', {}, ...inlineNodes(src));
  const out = h('div', { class: 'rich' });
  const lines = src.replace(/\r/g, '').split('\n');
  let list = null;
  let listKind = '';
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) { list = null; continue; }
    if (line.startsWith('```')) {
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith('```'); i++) code.push(lines[i]);
      out.append(h('pre', {}, h('code', {}, code.join('\n'))));
      list = null;
      continue;
    }
    if (line.startsWith('|')) {
      const rows = [];
      for (; i < lines.length && lines[i].trim().startsWith('|'); i++) rows.push(lines[i].trim());
      i--;
      out.append(tableOf(rows));
      list = null;
      continue;
    }
    const hd = line.match(/^#{1,6}\s+(.*)$/);
    if (hd) { out.append(h('h4', {}, ...inlineNodes(hd[1]))); list = null; continue; }
    const ul = line.match(/^[-*•]\s+(.*)$/);
    const ol = line.match(/^(\d{1,3})[.)]\s+(.*)$/);
    if (ul || ol) {
      const kind = ul ? 'ul' : 'ol';
      if (!list || listKind !== kind) {
        list = h(kind, ol && ol[1] !== '1' ? { start: ol[1] } : {});
        listKind = kind;
        out.append(list);
      }
      list.append(h('li', {}, ...inlineNodes(ul ? ul[1] : ol[2])));
      continue;
    }
    list = null;
    out.append(h('p', {}, ...inlineNodes(line)));
  }
  return out;
}

function tableOf(rows) {
  const cells = (r) => r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const body = rows.filter((r) => !/^\|[\s:|-]+\|?$/.test(r));
  const [head, ...rest] = body;
  return h('div', { class: 'scroll' }, h('table', { class: 'tt' },
    head && h('thead', {}, h('tr', {}, cells(head).map((c) => h('th', {}, ...inlineNodes(c))))),
    h('tbody', {}, rest.map((r) => h('tr', {}, cells(r).map((c) => h('td', {}, ...inlineNodes(c))))))));
}

const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_\{[^}]{1,40}\}|\^\{[^}]{1,40}\}|(?<=[A-Za-z0-9)])_[A-Za-z0-9]{1,3}(?![A-Za-z0-9])|(?<=[A-Za-z0-9)])\^-?[0-9]{1,4}(?![0-9]))/g;

export function inlineNodes(s) {
  const out = [];
  let last = 0;
  for (const m of String(s).matchAll(TOKEN)) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(h('strong', {}, ...inlineNodes(t.slice(2, -2))));
    else if (t.startsWith('`')) out.push(h('code', {}, t.slice(1, -1)));
    else if (t.startsWith('*')) out.push(h('em', {}, t.slice(1, -1)));
    else if (t.startsWith('_{')) out.push(h('sub', {}, t.slice(2, -1)));
    else if (t.startsWith('^{')) out.push(h('sup', {}, t.slice(2, -1)));
    else if (t.startsWith('_')) out.push(h('sub', {}, t.slice(1)));
    else out.push(h('sup', {}, t.slice(1)));
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
