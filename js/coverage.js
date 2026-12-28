// Works out what an exam covers from a professor's announcement ("the exam is
// from Stacks to AVL Trees, except heaps") and matches it to a reviewer's
// topics. No AI. Pure: no DOM.
//
//   readCoverage(text)            -> [{ kind, ... }] what the announcement says
//   matchCoverage(text, topics)   -> { ids, found, missing }
//
// found:   [{ said, titles, from, to, kind }]  each thing understood
// missing: [text]  things it named that no topic matches
import { slug } from './schema.js';

const TO = '(?:up\\s+to(?:\\s+and\\s+including)?|until|till?|through|thru|to|hanggang(?:\\s+sa)?|[-–—]+>?)';
const NUM = '\\d{1,3}(?:\\.\\d{1,2})*';
const UNIT = '(?:chapters?|chaps?\\.?|ch\\.?|modules?|mods?\\.?|lessons?|units?|lectures?|lecs?\\.?|handouts?|topics?|weeks?|parts?|slides?|decks?|numbers?|nos?\\.?)';
const COVER = /\b(?:coverage|covers?|covered|covering|scope|pointers?|topics?|includes?|included|inclusive|aralin|sakop|saklaw|review|study|aralan)\b/i;
const OUT = /\b(?:except(?:\s+for)?|excluding|excluded?|not\s+(?:included|covered|part)|hindi\s+(?:kasama|kasali)|without|wala(?:ng)?|skip)\b/i;
// Buttons, names of screens and dates around a post in Google Classroom.
const CHROME = /^(?:stream|classwork|people|grades?|to-?do|add (?:class )?comment.*|class comments?|\d+ (?:class )?comments?|posted.*|edited.*|announcements?|assigned|turned in|missing|due .*|no due date|google classroom|your work|view (?:instructions|details)|reply|share|instructions|student work|\d{1,2}:\d{2}.*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(?:,? \d{4})?(?: \(edited.*)?)$/i;
// How the exam is given, not what it is about: "Exam Type: 15-item Multiple Choice and 1 Word Problem".
const HOW = /\b(?:(?:exam|test|quiz)\s+)?(?:types?|format|parts)\s*(?:of (?:the )?(?:exam|test|quiz))?\s*:\s*(?=[^\n]*(?:\d|multiple|true|identif|essay|problem))[^\n]*/gi;
const FILLER = new Set('a an the of and or in on at for to from with by our your this that these those is are will be exam exams quiz long midterm midterms final finals test covers cover coverage covered topic topics lesson lessons discussion discussed discuss everything all lahat ng mga ang yung sa na at class cmsc part parts po opo guys everyone hi hello please only including include includes included about lecture lectures slide slides pdf file files up till here'.split(' '));

const flat = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}.]+/gu, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
const stem = (w) => (w.length > 4 ? w.replace(/(?:ies)$/, 'y').replace(/(?:sses)$/, 'ss').replace(/(?<=[^s])s$/, '').replace(/ing$/, '') : w);
const keys = (s) => flat(s).split(' ').filter((w) => w && !FILLER.has(w)).map(stem);

// ---------------------------------------------------------------- reading

export function readCoverage(textIn) {
  const lines = String(textIn || '').replace(/\r/g, '').replace(/\bfrom\s+here\s+(?:up\s+)?to\s+here\b/gi, '').replace(HOW, '\n').split('\n').map((l) => l.trim()).filter((l) => l && !CHROME.test(l));
  // Rejoin lines the screen wrapped, but keep bullets and short lines apart.
  const paras = [];
  for (const l of lines) {
    const last = paras[paras.length - 1];
    const bullet = /^(?:[-*•▪●○]|\d{1,2}[.)])\s+/.test(l);
    if (last && !bullet && !last.bullet && last.text.length > 24 && !/[.!?:]$/.test(last.text)) last.text += ' ' + l;
    else if (last && last.bullet && !bullet && /^\p{Ll}/u.test(l)) last.text += ' ' + l;
    else paras.push({ text: l.replace(/^(?:[-*•▪●○]|\d{1,2}[.)])\s+/, ''), bullet });
  }
  const out = [];
  let listing = false; // inside the bullets after "Coverage:"
  let listOut = false;
  for (const p of paras) {
    if (p.bullet || (listing && p.text.length < 70 && !/[.!?]$/.test(p.text) && !COVER.test(p.text))) {
      if (p.bullet || listing) { readClause(p.text, out, listOut, true); continue; }
    }
    listing = false;
    for (const s of p.text.split(/(?<=[.!?;])\s+(?=\S)/)) {
      // "... except hashing": what follows is left out
      const m = s.match(OUT);
      const main = m ? s.slice(0, m.index) : s;
      const rest = m ? trim(s.slice(m.index + m[0].length)) : '';
      readClause(main, out, false, COVER.test(main));
      if (rest) for (const part of splitList(rest)) readClause(part, out, true, true);
      // "Heaps are not included"
      else if (m && /^(?:not|hindi|excluded)/i.test(m[0])) { const said = trim(main); while (out.length && out[out.length - 1].text === said) out.pop(); for (const part of splitList(said)) readClause(part, out, true, true); }
    }
    if (/:$/.test(p.text)) { listing = COVER.test(p.text) || OUT.test(p.text); listOut = OUT.test(p.text); }
  }
  return out;
}

const trim = (s) => s.replace(/^[\s:,.;"“”'()-]+|[\s:,.;!"“”'()-]+$/g, '').replace(/\b(?:is|are|will be|ay)$/i, '').trim();
const splitList = (s) => s.replace(/\(|\)/g, ',').split(/\s*(?:,|;|\band\b|\bat\b(?= [A-Z])|&|\n)\s*/).map(trim).filter((x) => x && !/^(?:that|those|which|it|etc|good luck.*|thank.*)$/i.test(x));

function readClause(text, out, not, sure) {
  let s = trim(text);
  if (!s) return;
  const add = (x) => out.push({ ...x, not, text: x.text || s });
  let m;

  // "Chapters 3 to 5", "Modules 1-3", "chapter 4.1 - 4.3", "Lessons 2, 4 and 6"
  const re = new RegExp('\\b' + UNIT + '\\s*#?\\s*(' + NUM + '(?:\\s*(?:,|&|and|at|' + TO + ')\\s*(?:' + UNIT + '\\s*#?\\s*)?' + NUM + ')*)(?![\\d%])', 'ig');
  const hits = [...s.matchAll(re)].filter((h) => !/^(?:slides?|numbers?|nos?)/i.test(h[0]));
  for (const h of hits) {
    // "Chapter 6 (Roots of Equations)": the name says more than the number,
    // because everyone numbers their files differently.
    const after = s.slice(s.indexOf(h[0]) + h[0].length);
    const n = after.match(/^\s*\(([^()]{3,80})\)/) || after.match(/^\s*\(([^()]{3,80})$/) || after.match(/^\s*[:–—-]\s*([^,;:()]{3,80}?)\s*(?=$|\(|;|,?\s*(?:and|&)\s+(?:chapter|module|unit|lesson))/i);
    const name = n && keys(n[1]).length ? trim(n[1]) : '';
    const body = h[1].replace(new RegExp(UNIT + '\\s*#?\\s*', 'ig'), '');
    for (const part of body.split(/\s*(?:,|&|\band\b|\bat\b)\s*/i)) {
      const r = part.match(new RegExp('^(' + NUM + ')\\s*' + TO + '\\s*(' + NUM + ')$', 'i'));
      if (r) add({ kind: 'numbers', from: r[1], to: r[2], name, text: h[0].trim() + (name ? ' (' + name + ')' : '') });
      else if (new RegExp('^' + NUM + '$').test(part)) add({ kind: 'numbers', from: part, to: part, name, text: h[0].trim() + (name ? ' (' + name + ')' : '') });
    }
    s = s.replace(name ? h[0] + n[0] : h[0], ' ');
  }
  if (hits.length) { s = trim(s); if (keys(s).length < 1 || !/[,:]/.test(text)) return; }

  // "from Stacks to AVL Trees", "mula stacks hanggang trees"
  m = s.match(new RegExp('\\b(?:from|starting\\s+(?:from|with|at)|start(?:s|ing)?\\s+(?:from|with|at|sa)|mula(?:\\s+sa)?|simula(?:\\s+sa)?|galing(?:\\s+sa)?)\\s+(?:the\\s+)?(.+?)\\s+' + TO + '\\s+(?:the\\s+)?(.+)$', 'i'));
  if (m) { add({ kind: 'range', from: trim(m[1]), to: endOf(m[2]) }); return; }
  // "Coverage: Stacks to AVL Trees"
  m = s.match(new RegExp('^(?:.*?\\b' + COVER.source.slice(2, -2) + '\\b[^:]*?(?::|\\bis\\b|\\bare\\b|\\bon\\b)?\\s*)?(.+?)\\s+(?:up\\s+to|until|till|through|thru|to|hanggang(?:\\s+sa)?|[-–—]+>?)\\s+(.+)$', 'i'));
  if (m && sure && keys(m[1]).length && keys(m[1]).length <= 6 && keys(endOf(m[2])).length <= 6) { add({ kind: 'range', from: trim(m[1]), to: endOf(m[2]) }); return; }
  // "everything up to Heaps"
  m = s.match(/\b(?:up\s+to(?:\s+and\s+including)?|until|hanggang(?:\s+sa)?)\s+(?:the\s+)?(.+)$/i);
  if (m) { add({ kind: 'range', from: '', to: endOf(m[1]) }); return; }
  // "Trees onwards"
  m = s.match(/^(?:.*?\bfrom\s+)?(.+?)\s+(?:onwards?|and\s+(?:up|beyond|later)|pataas)\b/i);
  if (m && keys(m[1]).length <= 6) { add({ kind: 'range', from: trim(m[1]), to: '' }); return; }

  if (!sure) return;
  // "Topics: stacks, queues and heaps"
  s = s.replace(/^.*?(?:coverage|covers?|covered|covering|scope|pointers?(?: to review)?|topics?|includes?|sakop|saklaw)\b[^:]{0,25}?(?::|\b(?:is|are|on|the following)\b)?\s*/i, '');
  for (const part of splitList(s)) {
    const k = keys(part);
    if (k.length && k.length <= 7) add({ kind: 'topic', name: part, text: part });
  }
}

// The end of a range stops where the sentence moves on: "to Heaps on Friday".
const endOf = (s) => trim(s.replace(/\s*(?:[.;!?(]|,|\b(?:only|lang|on (?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|this|next|for (?:the|our|your)|po\b|so please|so study|good luck|will be|is|are|in our|sa (?:exam|quiz)|kasama|see you|tomorrow|bukas)\b).*$/i, ''));

// ---------------------------------------------------------------- matching

// Small typing and picture-reading mistakes still match: "Quicksrt".
function near(a, b) {
  if (a === b) return 1;
  if (a.length < 4 || b.length < 4) { if (a[0] !== b[0] || Math.min(a.length, b.length) < 3 || Math.abs(a.length - b.length) !== 1) return 0; const [s, l] = a.length < b.length ? [a, b] : [b, a]; return [...l].some((_, i) => l.slice(0, i) + l.slice(i + 1) === s) ? 0.7 : 0; }
  if (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a))) return 0.85;
  if (Math.abs(a.length - b.length) > 2) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  const d = prev[b.length];
  return d <= (Math.min(a.length, b.length) >= 8 ? 2 : 1) ? 0.8 : 0;
}

function score(want, have) {
  if (!want.length || !have.length) return 0;
  let hit = 0;
  for (const w of want) hit += Math.max(0, ...have.map((x) => near(w, x)));
  // all the words asked for matter most; extra words in the title cost a little
  return (hit / want.length) * (0.75 + 0.25 * Math.min(1, want.length / have.length));
}

// "Lecture09-Inheritance-modified" -> "Inheritance"; "Lec 13 - GUI1 (final)" -> "GUI"
const plainName = (f) => {
  const bare = f.replace(/[_]+/g, ' ').replace(/^\W*[\d.]+\W*/, '').replace(/^\W*(?:lecture|lect?|handout|module|lesson|week|topic|unit|chapter|ch)\W*\d[\d.]*\W*/i, '')
    .replace(/\b(?:modified|final|updated?|revised|supplement(?:ary)?|slides?|deck|lab ?handouts?|handouts?|copy|notes|new|v\d+|part\W*\d*)\b/gi, ' ').replace(/(\p{L}{2,})\d+\b/gu, '$1');
  return /\p{L}{2,}/u.test(bare) ? bare : f;
};
const fileOf = (t) => (t.pages || '').replace(/,\s*(?:slides?|pages?)\s[\d–-]+$/, '').replace(/\.(?:pdf|txt|md)$/i, '');
// "4.1 - Trees" -> [4, 1]; "[Handout] 07 Circuits" -> [7]; "Chapter 3: Queues" -> [3]
function numberOf(s) {
  const m = String(s).match(/^\W*0*(\d{1,3}(?:\.\d{1,2})*)(?=\W|_|$)/) || String(s).match(/(?:chapter|module|lesson|unit|lecture|lect?|handout|week|topic|ch)\]?[\s._-]*0*(\d{1,3}(?:\.\d{1,2})*)/i) || String(s).match(/\bpart[\s._-]*0*(\d{1,3})/i);
  return m ? m[1].split('.').map(Number) : null;
}
const nums = (s) => String(s).split('.').map(Number);
const within = (n, a, b) => {
  const cmp = (x, y) => { for (let i = 0; i < y.length; i++) { const d = (x[i] ?? 0) - y[i]; if (d) return d; } return 0; }; // 4.3 counts as part of 4
  return cmp(n, a) >= 0 && cmp(n, b) <= 0;
};

export function matchCoverage(text, topics) {
  const rows = topics.map((t, i) => ({ i, id: t.id, title: t.title, file: fileOf(t), tk: keys(t.title), fk: keys(plainName(fileOf(t))), unit: t.unit || '' }));
  for (const r of rows) r.num = numberOf(r.file) || numberOf(r.title);
  // "7.1" and "Handout 07" belong together: what one says about its chapter holds for the other.
  const family = new Map();
  for (const r of rows) if (r.unit && numberOf(r.file)) { const n = numberOf(r.file)[0]; family.set(n, family.has(n) && family.get(n) !== r.unit ? '' : r.unit); }
  for (const r of rows) { if (!r.unit && numberOf(r.file)) r.unit = family.get(numberOf(r.file)[0]) || ''; r.chap = r.unit && /^chapter \d/i.test(r.unit) ? numberOf(r.unit) : null; r.uk = keys(r.unit.replace(/^chapter \d+:?/i, '')); }
  // A numbered file name covers all its topics; a numbered title runs until the next one.
  let run = null;
  for (const r of rows) { const own = numberOf(r.title); if (/^\s*(?:chapter|module|lesson|unit|week)\b/i.test(r.title) && own) run = { num: own, file: r.file }; if (run && run.file === r.file && !numberOf(r.file)) r.num = own && own.length > 1 ? own : run.num; }

  const best = (name) => {
    const want = keys(name);
    let top = 0;
    const s = rows.map((r) => {
      const v = Math.max(score(want, r.tk), score(want, r.fk) * 0.98, score(want, r.uk) * 0.98);
      if (v > top) top = v;
      return v;
    });
    if (top < 0.6) return [];
    // Not one topic's exact name, but it fits a whole file or chapter: take that too.
    // A file named the same is the whole lesson, even when one topic in it has that name too.
    const named = rows.some((r) => score(want, r.fk) >= 0.97);
    const wide = (r) => (top < 0.97 || named) && Math.max(score(want, r.fk), score(want, r.uk)) >= 0.8;
    return rows.filter((r) => s[r.i] >= top - 0.021 || wide(r)).map((r) => r.i);
  };

  const yes = new Set();
  const no = new Set();
  const found = [];
  const missing = [];
  const take = (c, idx) => {
    if (!idx.length) { missing.push(c.text); return; }
    for (const i of idx) (c.not ? no : yes).add(i);
    found.push({ said: c.text, kind: c.not ? 'out' : c.kind, from: rows[idx[0]].title, to: rows[idx[idx.length - 1]].title, count: idx.length });
  };
  const span = (a, b) => rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((r) => r.i);

  const said = readCoverage(text);
  for (const c of said) {
    if (c.kind === 'numbers') {
      const [a, b] = [nums(c.from), nums(c.to)];
      const named = c.name ? best(c.name) : [];
      // Chapter names win over file numbers, except for a chapter no name mentions.
      const has = new Set(/^ch/i.test(c.text) ? rows.flatMap((r) => (r.chap ? [r.chap[0]] : [])) : []);
      const byNumber = rows.filter((r) => (r.chap && within(r.chap, a, b) && has.size) || (r.num && within(r.num, a, b) && !(has.has(r.num[0]) && r.chap))).map((r) => r.i);
      // "Chapters 5 and 6 – Circuits": a name shared by several chapters, or one
      // that only picks topics the numbers already have, narrows nothing.
      const several = said.filter((x) => x.kind === 'numbers' && x.name && x.name === c.name && x.text === c.text).length > 1 || c.from !== c.to;
      take(c, named.length && !(byNumber.length && (several || named.every((i) => byNumber.includes(i)))) ? named : byNumber);
    } else if (c.kind === 'topic') take(c, best(c.name));
    else {
      const from = c.from ? best(c.from) : [0];
      const to = c.to ? best(c.to) : [rows.length - 1];
      if (from.length && to.length) {
        // the first place that matches the start, the last that matches the end
        const a = from[0];
        const later = to.filter((x) => x >= a);
        take(c, span(a, later.length ? later[later.length - 1] : to[0]));
      } else {
        // half a range is still useful, but say which end is unknown
        if (from.length && c.from) take({ ...c, kind: 'topic', text: c.from }, from);
        if (to.length && c.to) take({ ...c, kind: 'topic', text: c.to }, to);
        if (!from.length) missing.push(c.from);
        if (!to.length) missing.push(c.to);
      }
    }
  }
  // Nothing structured: use the topics it names outright.
  if (!yes.size && !no.size) {
    const all = ' ' + keys(text).join(' ') + ' ';
    const named = rows.filter((r) => r.tk.length && r.tk.join('').length >= 4 && all.includes(' ' + r.tk.join(' ') + ' '));
    if (named.length) { missing.length = 0; for (const r of named) take({ kind: 'topic', text: r.title }, [r.i]); }
  }
  // Only exclusions ("everything except heaps") means all the rest.
  const picked = yes.size ? yes : no.size ? new Set(rows.map((r) => r.i)) : yes;
  const ids = rows.filter((r) => picked.has(r.i) && !no.has(r.i)).map((r) => r.id);
  return { ids, found, missing: [...new Set(missing.filter((x) => x && slug(x) !== 'topic'))] };
}
