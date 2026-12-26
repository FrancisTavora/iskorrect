// Turns any study file (slides, handouts, books, reviewers with problems) into
// lessons and exams, with no AI. Input is positioned pages from js/pdflines.js
// or js/ui/ocr.js. Pure: no DOM.
//
//   analyzeDoc(pages, { name, kind })  -> { name, title, kind, slides, topics, exam, pages }
//   analyzeText(text, { name, kind })  -> the same, for typed or pasted text
//   packFromDocs(docs, { title })      -> a pack
//   addDocs(pack, docs)                -> the pack with the files added
//
// kind: 'auto' | 'lessons' | 'exam'. In 'auto' a file can give both: the
// lessons, plus an exam made of the problem sections inside it.
import { notesToPack, parseDefinition, sentences } from './generator.js';
import { parseExam, textToPages, splitOptions } from './examparse.js';
import { examFromParsed, addExams, packFromExams } from './exampack.js';
import { normalizePack, slug, uid } from './schema.js';

// Topics per file; smaller ones are folded into their neighbour. Books get more.
const maxTopics = (pages) => Math.max(60, Math.min(150, Math.round(pages / 8)));
const MAX_FACTS = 25; // per topic
const BULLET = /^(?:[-*•▪◦●○■➢➤✓✔»§]|o(?=\s+[A-Z])|\+(?=\s))\s*/;
const LONE_BULLET = /^[-*•▪◦●○■➢➤✓✔»§+]+$/;
const SKIP_TITLE = /^(?:(?:learning |lesson |lecture )?(?:objectives?|outcomes?|outline|agenda)|contents?|table of contents|references?|bibliography|sources?|credits|thank you.*|any questions.*|questions|q ?(?:&|and) ?a|the end|end(?: of .{1,30})?|announcements?|acknowledge?ments?)\s*[!?.:]*$/i;
const PROBLEM_HEAD = /\b(?:exercises?|practice (?:problems?|exercises?|questions?|test|set)|problem sets?|problems|review questions|quiz|quizzes|seat ?work|drills?|sample (?:exam|problems?|questions?)|self[- ]?(?:check|test)|assessment|test yourself|true or false|multiple choice|identification)\b/i;
const VERB = /\b(?:is|are|was|were|has|have|had|can|cannot|must|should|will|does|do|did|may|uses?|used|contains?|consists?|requires?|means|refers|denotes?|represents?|allows?|provides?|returns?|takes?|makes?|gives?|runs?|sorts?|stores?|occurs?|becomes?|depends?|determines?|produces?|creates?|causes?|includes?|follows?|finds?|merges?|divides?|works?|needs?|keeps?|moves?|performs?|switch(?:es)?|accepts?|computes?|helps?|leads?|led|began|became|wrote|founded|established|won|invented|discovered|found|made|built|converts?|absorbs?|releases?|contributes?)\b/i;
const CONTEXT_ONLY = /\b(?:as (?:shown|illustrated|seen)|(?:shown|illustrated|figure|diagram|table|example|picture|image)s? (?:below|above|on the)|see (?:the )?(?:figure|table|page|slide)|previously|(?:this|next|previous|last) (?:lesson|slide|chapter|section|handout|lecture|module)|we (?:will|have|discussed|saw|now)|let(?:'|’)?s|let us|recall|click|https?:|www\.|you do not need|prepared by|all rights reserved)\b/i;
const NOT_A_TERM = /^(?:examples?|e\.?g\.?|i\.?e\.?|notes?|n\.?b|inputs?|outputs?|steps?|figures?|tables?|tips?|iterations?|given|find|problems?|solutions?|answers?|where|hints?|has|have|can|recall|remember|important|warning|question|exercise|case|part|chapter|section|lesson|module|page|slide|total|result|using|perform|show|sample|simple description|description|definition|time|date|room|email|instructor|professor|prepared by|source|reference|link|url|website|http|https|if|else|then|for|while|return|therefore|thus|hence|also|address|there|here|what|how|why|when|which|who|one|some|many|most|both|each|all|another|other|others|this|that|these|those|it|they|he|she|we|you|i|the following|following|goal|objective|idea|reminder)\b[\s#\d.]*$/i;

const words = (s) => String(s).split(/\s+/).filter(Boolean);
const letters = (s) => (String(s).match(/\p{L}/gu) || []).length;
const wordy = (s) => letters(s) / Math.max(1, String(s).replace(/\s/g, '').length); // share of letters
const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);

export function niceName(file) {
  return String(file || '').replace(/\.(pdf|txt|md|markdown|png|jpe?g|webp|docx|pptx|zip)$/i, '').replace(/^copy of\s+/i, '').replace(/_+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\d(?:st|nd|rd|th))(?=[A-Z])/g, '$1 ').replace(/\s+/g, ' ').trim() || 'My file';
}

// ---------------------------------------------------------------- the file

export function analyzeDoc(pagesIn, { name = '', kind = 'auto' } = {}) {
  // work on copies: the caller keeps the pages, to read them again another way
  const pages = pagesIn.map((p) => ({ ...p, lines: p.lines.map((l) => ({ ...l })) }));
  const slides = isSlides(pages);
  const title = niceName(name);
  const unpaged = !!pages[0]?.unpaged; // Word files have no real page numbers
  const out = { name, title, kind: 'lessons', slides, pages: unpaged ? 0 : pages.length, topics: [], exam: null };

  if (kind !== 'lessons') {
    const whole = readExam(pages);
    if (whole && (kind === 'exam' || whole.share >= 0.5)) {
      out.exam = { ...whole.parsed, title: examTitle(whole.parsed.title, title) };
      out.kind = 'exam';
      return out;
    }
    if (kind === 'exam') { out.kind = 'exam'; return out; }
  }

  let sections = slides ? slideSections(pages) : docSections(pages);
  if (kind === 'auto' && !slides) {
    const r = pullProblems(sections, title);
    sections = r.sections;
    if (r.exam) { out.exam = r.exam; out.kind = 'mixed'; }
  }
  sections = foldSmall(sections, maxTopics(pages.length));
  const seenTerms = new Set();
  out.topics = sections.map((s) => toTopic(s, seenTerms, { name, slides, title, unpaged })).filter(Boolean);
  if (!out.topics.length && out.exam) out.kind = 'exam';
  return out;
}

function isSlides(pages) {
  const sized = pages.filter((p) => p.width && p.height);
  return sized.length > 0 && sized.filter((p) => p.width > p.height).length > sized.length / 2;
}

// A paper's own heading makes the best title, unless it is really a sentence.
function examTitle(found, fallback) {
  const t = String(found || '').trim();
  if (!t || /^\d/.test(t) || words(t).length > 12 || /[.:;,]$/.test(t) || /^(?:reminder|instructions?|directions?|name|general)\b/i.test(t)) return fallback;
  return t;
}

// ---------------------------------------------------------------- problems

const ASKS = /\?|_{3,}|^(?:true or false|solve|find|perform|compute|determine|give|draw|explain|define|prove|show|convert|simplify|design|evaluate|using|given|list|what|which|who|when|where|why|how|calculate|write|identify|derive|state|describe|discuss|enumerate|trace|construct|implement|suppose|consider)\b|problem statement/i;
const isProblem = (it) => it.options.length >= 2 || it.points > 0 || !!it.answer || !!it.solution || it.parts.length > 1 || ASKS.test(it.prompt);

// Reads the pages as an exam. `share` is how much of the text belongs to real
// problems, so a numbered list inside a lesson does not make it an exam.
function readExam(pages) {
  const copy = pages.map((p) => ({ ...p, lines: p.lines.map((l) => ({ ...l })) }));
  const parsed = parseExam(copy);
  if (!parsed.items.length) return null;
  const good = parsed.items.filter(isProblem);
  if (good.length < Math.max(1, parsed.items.length * 0.6)) return null;
  const size = (it) => it.prompt.length + it.solution.length + it.answer.length + it.options.join('').length + it.parts.reduce((a, p) => a + p.prompt.length, 0);
  const total = copy.reduce((a, p) => a + p.lines.filter((l) => !l.drop && !l.inFigure).reduce((b, l) => b + l.text.length, 0), 0);
  // A long "problem" with nothing to answer is a lesson under a numbered heading.
  const covered = good.reduce((a, it) => a + (it.solution || it.options.length || it.parts.length ? size(it) : Math.min(size(it), 900)), 0);
  const share = covered / Math.max(1, total);
  if (good.length < 2 && !good[0].solution && !good[0].options.length) return null;
  return { parsed, share };
}

function looksLikeExam(text) {
  const t = String(text || '');
  if (/^#{1,6}\s/m.test(t) || /^\s*(?:Q|Question|TL;?DR|Focus|Exam|Remember)\s*:/im.test(t)) return false; // notes in iskorrect's own style
  const r = readExam(textToPages(t));
  return !!r && r.share >= 0.5;
}

// Typed or pasted text, or a .txt/.md file. Notes keep every convention of
// docs/NOTES_FORMAT.md (Q:/A:, Focus:, Exam: ...) through notesToPack.
export function analyzeText(text, { name = 'Pasted notes', kind = 'auto' } = {}) {
  const out = { name, title: niceName(name), kind: 'lessons', slides: false, pages: 0, topics: [], exam: null, notes: null };
  if (kind === 'exam' || (kind === 'auto' && looksLikeExam(text))) {
    const parsed = parseExam(text);
    out.kind = 'exam';
    if (parsed.items.length) out.exam = { ...parsed, title: examTitle(parsed.title, name === 'Pasted notes' ? 'Exam' : out.title) };
    return out;
  }
  out.notes = notesToPack(text);
  out.topics = out.notes.topics;
  return out;
}

// Problem sections inside a lesson ("Exercises", "Quiz") become an exam.
function pullProblems(sections, title) {
  const keep = [];
  const items = [];
  const heads = [];
  for (const s of sections) {
    const r = PROBLEM_HEAD.test(s.title) ? readExam([{ n: 1, lines: s.lines.map((l) => ({ text: l.text })) }]) : null;
    if (!r || r.share < 0.4) { keep.push(s); continue; }
    const head = heads.some((h) => h.title === s.title) ? s.title + ' (page ' + s.from + ')' : s.title;
    heads.push({ title: head, instructions: '' });
    for (const it of r.parsed.items) items.push({ ...it, n: items.length + 1, section: head });
  }
  if (!items.length) return { sections, exam: null };
  const points = items.reduce((a, it) => a + (it.points || 0), 0);
  return { sections: keep, exam: { title: title + ': problems', instructions: [], points, gradedOver: 0, sections: heads, items, figures: [] } };
}

// ---------------------------------------------------------------- running headers

const PAGE_NO = /^(?:page|slide|p\.?)?\s*\|?\s*\d{1,4}\s*(?:(?:of|\/|\|)\s*\d{1,4})?$/i;

function cleanPages(pages, { slides }) {
  const key = (t) => norm(t.replace(/\d+/g, '#'));
  const count = new Map();
  const zone = (p, l) => (typeof l.top !== 'number' ? '' : l.top < p.height * (slides ? 0.2 : 0.09) ? 'top' : l.bottom > p.height * (slides ? 0.88 : 0.91) ? 'bottom' : '');
  for (const p of pages) for (const k of new Set(p.lines.map((l) => zone(p, l) && zone(p, l) + key(l.text)))) if (k) count.set(k, (count.get(k) || 0) + 1);
  // On slides the top line is the title and often repeats, so it only counts
  // as a running header when most of the deck has it.
  const limit = { top: slides ? Math.max(6, pages.length * 0.6) : 3, bottom: slides ? Math.max(2, pages.length * 0.1) : 3 };
  return pages.map((p) => ({
    ...p,
    headed: p.lines.some((l) => zone(p, l) === 'top' && (count.get('top' + key(l.text)) || 0) >= limit.top),
    lines: p.lines.filter((l) => {
      const t = l.text.trim();
      const z = zone(p, l);
      if (z && (count.get(z + key(t)) || 0) >= limit[z]) return false;
      if (z && PAGE_NO.test(t)) return false;
      if (LONE_BULLET.test(t)) return false;
      if (/^(?:https?:\/\/|www\.)\S+(?:\s+(?:https?:\/\/|www\.)\S+)*$/i.test(t)) return false;
      if (/^\S+@\S+\.\S+(?:\s+\S+@\S+)*$/.test(t) || (/\S*\/\S*\d{5,}/.test(t) && words(t).length < 4)) return false;
      if (/^(?:copyright|©|\(c\)\s)/i.test(t)) return false;
      return true;
    }),
  }));
}

// ---------------------------------------------------------------- slides

const CONT = /\s*(?:\(?cont(?:'d|’d|d|inued|inuation|\.)?\.?\)?|\(\s*\d+\s*(?:\/|of)\s*\d+\s*\)|\b\d+\s*\/\s*\d+)\s*$/i;

function slideSections(pagesIn) {
  const pages = cleanPages(pagesIn, { slides: true });
  // Where titles sit: the most common height of a page's first line.
  const tops = {};
  for (const p of pages) if (p.lines.length > 1 && p.lines[0].top < p.height * 0.22) { const k = Math.round(p.lines[0].top / 8); tops[k] = (tops[k] || 0) + 1; }
  const best = Object.entries(tops).sort((a, b) => b[1] - a[1])[0];
  const titleTop = best && best[1] >= Math.max(3, pages.length * 0.15) ? +best[0] * 8 : null;

  const out = [];
  let cur = null;
  const open = (title, n, level) => {
    const t = tidyTitle(title);
    if (cur && norm(cur.title) === norm(t)) { cur.to = n; return; }
    const before = t !== 'Introduction' && out.find((s) => norm(s.title) === norm(t) && n - s.to <= 15);
    if (before) { cur = before; cur.to = n; return; }
    cur = { title: t, from: n, to: n, level, lines: [], seen: new Set() };
    out.push(cur);
  };
  for (const p of pages) {
    if (!p.lines.length) { if (cur) cur.to = p.n; continue; }
    const { title, rest, alone } = slideTitle(p, titleTop);
    // An "Outline" slide is over after itself; the lesson goes on where it was.
    if (!title && cur && SKIP_TITLE.test(cur.title) && !cur.alone) { const back = out.filter((s) => !SKIP_TITLE.test(s.title)).pop(); if (back) open(back.title + ' ', p.n, back.level); }
    if (title) { open(title, p.n, alone ? 1 : 2); if (alone) cur.alone = true; }
    else if (!cur) open('Introduction', p.n, 1);
    cur.to = p.n;
    // Animated slides repeat what was already shown. Keep each line once.
    let prev = null;
    for (const l of rest) {
      const k = norm(l.text) || l.text;
      if (cur.seen.has(k)) { prev = null; continue; }
      cur.seen.add(k);
      cur.lines.push({ ...l, page: p.n, brk: !prev || l.para });
      prev = l;
    }
  }
  return out.filter((s) => !SKIP_TITLE.test(s.title));
}

function titleLike(t) {
  return t.length <= 80 && words(t).length <= 11 && !/^(?!A )\S\s/.test(t) && /^[\p{Lu}\d]/u.test(t) && /\p{L}{3}/u.test(words(t)[0] + (words(t)[1] || '')) && wordy(t) > 0.7 && letters(t) >= 3 && !/ {3}/.test(t) && !/[;{}=<>]|[.,:]$|\(\)?$/.test(t) && !BULLET.test(t);
}

function slideTitle(p, titleTop) {
  const ls = p.lines;
  // PowerPoint files say which line is the title; no need to guess.
  if (ls[0].role === 'title') return { title: ls[0].text, rest: ls.slice(1), alone: ls.length === 1 };
  const joined = ls.map((l) => l.text).join(' ');
  // A slide with nothing but a few words is a divider: "Insertion sort".
  if (ls.length <= 3 && ls.every((l) => Math.abs(l.size - ls[0].size) <= ls[0].size * 0.15) && words(joined).length <= 7 && titleLike(joined) && !/\(.*[,)]|_\{|\^\{/.test(joined)) return { title: joined, rest: [], alone: true };
  const l0 = ls[0];
  if (ls.length < 2 || !titleLike(l0.text)) return { title: '', rest: ls };
  const others = ls.slice(1);
  const body = median(others.map((l) => l.size));
  const atTitle = titleTop !== null && Math.abs(l0.top - titleTop) <= 12;
  // The deck repeats one title everywhere, so the line under it is the topic.
  const under = p.headed && words(l0.text).length <= 6 && l0.x < p.width * 0.35;
  if (!atTitle && !under && !(l0.top < p.height * 0.3 && l0.size >= body * 1.15)) return { title: '', rest: ls };
  // a title that wraps onto a second line
  const l1 = ls[1];
  if (ls.length > 2 && l1.size === l0.size && l0.size > body * 1.1 && l1.top - l0.top < l0.size * 1.5 && !BULLET.test(l1.text) && (/^[\p{Ll}(&]/u.test(l1.text) || l0.x2 - l0.x > p.width * 0.6) && words(l0.text + ' ' + l1.text).length <= 14) return { title: l0.text + ' ' + l1.text, rest: ls.slice(2) };
  return { title: l0.text, rest: others };
}

function tidyTitle(t) {
  let s = String(t).replace(/\s+/g, ' ').replace(CONT, '').replace(/[\s:.\-–—]+$/, '').trim() || String(t).trim();
  if (s.length > 5 && s === s.toUpperCase() && words(s).length > 1) s = s.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(Of|The|And|In|On|To|For|A|An|Or|By|With)\b/g, (m) => m.toLowerCase());
  return s;
}

// ---------------------------------------------------------------- documents

function docSections(pagesIn) {
  const pages = cleanPages(pagesIn, { slides: false });
  const all = pages.flatMap((p) => p.lines.map((l) => ({ ...l, page: p.n })));
  const tally = (key) => {
    const by = {};
    for (const l of all) by[l[key]] = (by[l[key]] || 0) + l.text.length;
    const e = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return e ? e[0] : '';
  };
  const bodySize = +tally('size') || 10;
  const bodyFont = tally('font');
  const isHead = (l, prev, next) => {
    const t = l.text.trim();
    // Word files mark their headings, whatever the text looks like.
    if (l.role === 'heading') return letters(t) >= 3 && words(t).length <= 20 ? (l.level === 1 ? 1 : 2) : 0;
    if (t.length > 90 || words(t).length > 13 || letters(t) < 3 || / {3}/.test(t) || BULLET.test(t) || /[.,;?!]$/.test(t) || /[{}=]/.test(t)) return 0;
    if (!/^[\p{Lu}\d]/u.test(t) || wordy(t) < 0.6) return 0;
    if (/^(?:figure|fig\.|table|note|example|answer|solution)\b/i.test(t)) return 0;
    const big = l.size / bodySize;
    if (/^(?:chapter|unit|lesson|module|part|topic)\s+(?:\d+|[IVX]+)\b/i.test(t) && t.length < 80 && big >= 0.98 && (big > 1.05 || l.font !== bodyFont || !prev || !next)) return 1;
    if (big >= 1.4) return 1;
    if (big >= 1.12) return 2;
    if (big < 0.95 || !l.font || l.font === bodyFont || !next) return 0;
    // same size but set in another font (bold), alone on its line, with body text after it
    const gapBefore = !prev || prev.page !== l.page || l.top - prev.top > l.size * 1.5;
    return gapBefore && l.x2 - l.x < 380 && (next.font !== l.font || BULLET.test(next.text)) ? 2 : 0;
  };

  const out = [];
  let cur = null;
  let chapter = '';
  const titleOnly = all.length ? Math.max(...all.filter((l) => l.page === all[0].page).map((l) => l.size)) : 0;
  let first = true;
  let docTitle = '';
  for (let i = 0; i < all.length; i++) {
    const l = all[i];
    const level = isHead(l, all[i - 1], all[i + 1]);
    if (level) {
      let title = l.text;
      // a heading that wraps
      while (all[i + 1] && all[i + 1].page === l.page && all[i + 1].size === l.size && all[i + 1].font === l.font && all[i + 1].top - all[i].top < l.size * 1.6 && isHead(all[i + 1], all[i], all[i + 2]) && words(title).length < 9 && l.size > bodySize * 1.12) title += ' ' + all[++i].text;
      if (first && l.size === titleOnly && l.size > bodySize * 1.2) { first = false; docTitle = tidyTitle(title); continue; } // the document's own title
      first = false;
      if (level === 1) chapter = tidyTitle(title);
      cur = { title: tidyTitle(title), chapter, from: l.page, to: l.page, level, lines: [] };
      out.push(cur);
      continue;
    }
    if (!cur) { cur = { title: docTitle || 'Introduction', from: l.page, to: l.page, level: 1, lines: [] }; out.push(cur); }
    cur.to = l.page;
    cur.lines.push(l);
  }
  // No headings at all: cut the text into readable parts by page.
  if (out.length === 1 && pages.length > 6) {
    const s = out[0];
    const per = Math.max(3, Math.ceil(pages.length / 40));
    const parts = [];
    for (const l of s.lines) {
      const k = Math.floor((l.page - s.from) / per);
      if (!parts[k]) parts[k] = { title: 'Part ' + (k + 1), from: l.page, to: l.page, level: 1, lines: [] };
      parts[k].lines.push(l);
      parts[k].to = l.page;
    }
    return parts.filter(Boolean);
  }
  return out.filter((s) => !SKIP_TITLE.test(s.title));
}

// ---------------------------------------------------------------- sections into topics

const weight = (s) => s.lines.reduce((a, l) => a + (l.sub ? 0 : wordy(l.text) > 0.6 ? l.text.length : 0), 0);

// Sections with almost nothing in them join the one before, under a subheading.
function foldSmall(sections, max) {
  let list = sections.filter((s) => s.lines.length);
  const join = (a, b) => ({ ...a, to: Math.max(a.to, b.to), lines: [...a.lines, { text: b.title, sub: true, page: b.from }, ...b.lines] });
  const out = [];
  for (const s of list) {
    const prev = out[out.length - 1];
    if (prev && s.level > 1 && (weight(s) < 100 || weight(prev) < 100 && prev.level === 1)) out[out.length - 1] = join(prev, s);
    else out.push(s);
  }
  list = out;
  const w = list.map(weight);
  while (list.length > max) {
    let k = 1;
    let least = Infinity;
    for (let i = 1; i < list.length; i++) { const x = w[i] + w[i - 1] * 0.5 + (list[i].level === 1 ? 2000 : 0); if (x < least) { least = x; k = i; } }
    list.splice(k - 1, 2, join(list[k - 1], list[k]));
    w.splice(k - 1, 2, w[k - 1] + w[k]);
  }
  return list;
}

const CODE = /[;{}]\s*$|^\s*(?:\/\/|#include|def |class |public |private |void |int |for\s*\(|while\s*\(|if\s*\(|else\b\s*\{?$|return\b.{0,40}$|(?:for|if|while|let)\s+[\w[\]]+\s*(?:=|<|>).*)|\]+\s*=\s*\w|\w\s*=\s*\w+\[|\s\/\/|^[A-Za-z_]\w*\([^)]*\)\s*[:{;]?$/;

// Lines into blocks: paragraphs (wrapped lines rejoined), bullets, table rows, code.
function toBlocks(lines, vocab) {
  const out = [];
  let prev = null;
  for (const l of lines) {
    const raw = l.text.trim();
    if (l.sub) { out.push({ type: 'h', text: raw }); prev = null; continue; }
    if (!raw) { prev = null; continue; }
    const last = out[out.length - 1];
    const bullet = raw.match(BULLET);
    const text = bullet ? raw.slice(bullet[0].length).trim() : raw;
    if (!text) { prev = null; continue; }
    if (/ {3}/.test(raw) && !l.code && !bullet && !CODE.test(raw)) { out.push({ type: 'row', cells: raw.split(/ {3,}/) }); prev = l; continue; }
    if (l.code || (!bullet && CODE.test(raw) && !/^[A-Z][a-z]+ .*[a-z] [a-z]+/.test(raw))) { out.push({ type: 'code', text: raw, x: l.x || 0, size: l.size || 10 }); prev = l; continue; }
    const step = raw.match(/^(\d{1,2})[.)]\s+(.*)$/);
    // the rest of a bullet, wherever it sits: it starts small and nothing ended
    const carries = prev && last && prev.page === l.page && (last.type === 'li' || last.type === 'n') && !bullet && !step && !l.brk && /^\p{Ll}/u.test(text) && !/[.?!:;]$/.test(last.text) && Math.abs(l.top - prev.top) < l.size * 3;
    const wraps = carries || prev && last && !bullet && !step && !l.brk && (last.type === 'p' || last.type === 'li' || last.type === 'n')
      && (typeof l.top !== 'number' || prev.page !== l.page || (l.top - prev.top <= l.size * 1.75 && l.top >= prev.top))
      && Math.abs((l.size || 10) - (prev.size || 10)) <= (l.size || 10) * 0.15
      && (prev.page === l.page || !/[.?!:]$/.test(last.text));
    if (wraps) last.text = joinWrap(last.text, text, vocab);
    else if (step) out.push({ type: 'n', n: +step[1], text: step[2] });
    else out.push({ type: bullet ? 'li' : 'p', text });
    prev = l;
  }
  return out;
}

function joinWrap(a, b, vocab) {
  if (!/\p{L}-$/u.test(a) || !/^\p{Ll}/u.test(b)) return a + ' ' + b;
  const x = a.match(/([\p{L}]+)-$/u)[1].toLowerCase();
  const y = b.match(/^\p{L}+/u)[0].toLowerCase();
  if (vocab.slides || vocab.has(x + '-' + y) || !vocab.has(x + y) && vocab.has(x) && vocab.has(y)) return a + b; // "flip-" + "flop"
  return a.slice(0, -1) + b;
}

const tidy = (s) => s.replace(/\s+/g, ' ').replace(/\s+([,.;:?!])(?=\s|$)/g, '$1').replace(/\bO (n log n|log n|n ?\^\{\d\}|n ?\+ ?k|1|n)(?! ?(?:log|\+|\^))(?=[\s,.;|]|$)/g, 'O($1)').trim();

function toTopic(s, seenTerms, { name, slides, title, unpaged }) {
  // Whole words only: the halves of a word cut at a line end do not count.
  const cut = (l) => l && /\p{L}-\s*$/u.test(l.text);
  const vocab = new Set(s.lines.flatMap((l, i) => l.text.replace(/\p{L}+-\s*$/u, '').replace(cut(s.lines[i - 1]) ? /^\s*\p{L}+/u : /^$/, '').toLowerCase().match(/\p{L}+(?:-\p{L}+)*/gu) || []));
  vocab.slides = slides;
  const blocks = toBlocks(s.lines, vocab);
  const t = { title: s.title === 'Introduction' && !slides ? title : s.title, pages: unpaged ? name : (name ? name + ', ' : '') + (slides ? 'slide' : 'page') + (s.from === s.to ? ' ' + s.from : 's ' + s.from + '–' + s.to), tldr: '', body: [], terms: [], facts: [], steps: [], edgeCases: [], remember: [], traps: [] };
  if (s.chapter && s.chapter !== s.title && words(s.title).length <= 2) t.title = s.chapter + ': ' + s.title;
  const addTerm = (d) => {
    if (!d || !goodTerm(d)) return false;
    const k = norm(d.term);
    if (!seenTerms.has(k)) { seenTerms.add(k); t.terms.push(d); }
    return true;
  };
  let prose = 0;
  let lead = s.title;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'h') { t.body.push('### ' + b.text); lead = b.text; continue; }
    if (b.type === 'code') {
      const run = [];
      for (; i < blocks.length && blocks[i].type === 'code'; i++) run.push(blocks[i]);
      i--;
      const x0 = Math.min(...run.map((r) => r.x));
      if (run.length > 1) { t.body.push('```', ...run.map((r) => ' '.repeat(Math.min(24, Math.round((r.x - x0) / (r.size * 0.55)))) + r.text), '```'); prose += 20; } else t.body.push(run[0].text);
      continue;
    }
    if (b.type === 'row') {
      const run = [];
      for (; i < blocks.length && blocks[i].type === 'row'; i++) run.push(blocks[i].cells);
      i--;
      if (run.length > 1 && run.some((r) => wordy(r.join('')) > 0.4)) { const w = Math.max(...run.map((r) => r.length)); t.body.push(...run.map((r) => '| ' + [...r, ...Array(w - r.length).fill('')].map((c) => tidy(c).replace(/\|/g, '/')).join(' | ') + ' |')); prose += 20; } else if (run.some((r) => wordy(r.join('')) > 0.6)) t.body.push(...run.map((r) => r.join(' · ')));
      continue;
    }
    const text = tidy(b.text);
    if (b.type === 'n') {
      const run = [b];
      while (blocks[i + 1] && blocks[i + 1].type === 'n' && blocks[i + 1].n === run[run.length - 1].n + 1) run.push(blocks[++i]);
      const items = run.map((r) => tidy(r.text));
      if (run.length >= 3 && run[0].n === 1 && /\b(?:steps?|procedure|algorithm|how to|process|order|sequence|method|phases?|stages?)\b/i.test(lead) && items.every((x) => words(x).length >= 2 && x.length < 220 && wordy(x) > 0.5)) t.steps.push({ title: lead.replace(/[:.]$/, ''), items });
      else t.body.push(...run.map((r, k) => r.n + '. ' + items[k]));
      prose += 40;
      for (const x of items) if (goodFact(x)) t.facts.push(x);
      lead = s.title;
      continue;
    }
    if (letters(text) < 3 || (wordy(text) < 0.35 && text.length < 60)) continue; // array drawings, page furniture
    prose += text.length;
    t.body.push(b.type === 'li' ? '- ' + text : text);
    lead = text;
    const note = text.match(/^(?:note|remember|important|tip|key point|reminder|take note)\s*(?:#?\d+)?\s*[:!\-–—]\s*(.{10,})$/i);
    if (note) { t.remember.push(note[1]); continue; }
    for (const p of sentences(text)) {
      const sent = p.replace(/^[“"]([^“”"]*)[”"]$/, '$1');
      const isDef = addTerm(sentenceDef(sent)) || (p === text && addTerm(colonDef(sent)));
      if (goodFact(sent) && !seenTerms.has('fact ' + norm(sent))) { seenTerms.add('fact ' + norm(sent)); t.facts.push(cap(sent)); }
      else if (isDef) continue;
    }
  }
  if (!t.body.length && !t.steps.length || prose < 20) return null;
  t.facts = [...new Set(t.facts)].slice(0, MAX_FACTS);
  t.body = t.body.join('\n');
  const own = t.terms.find((x) => norm(s.title).includes(norm(x.term)));
  t.tldr = own ? own.term + ': ' + own.def : t.facts[0] || (t.terms[0] ? t.terms[0].term + ': ' + t.terms[0].def : '');
  t.tldrAuto = true;
  return t;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const MATHY = /[_^]\{|[=<>≤≥√∑∫]|\b\w+\[|[{};]/;

// A sentence that still makes sense alone on a quiz card.
function goodFact(s) {
  const n = words(s).length;
  return n >= 5 && /^[“"(]?\p{L}/u.test(s) && !/[«»|~\\[\]]| \+ |\s\S{1,2}\s\S{1,2}\s\S{1,2}\s\S{1,2}\s/.test(s) && s.length >= 25 && s.length <= 260 && !/[?:,]$/.test(s) && wordy(s) > 0.72 && !MATHY.test(s) && (VERB.test(s) || (/[.!]$/.test(s) && n >= 7)) && !CONTEXT_ONLY.test(s)
    && !/^(?:and|or|but|so|then|because|which|that|if so|thus|therefore|hence|also|however|for example|e\.g|i\.e|this|these|those|they|there|find|write|design|solve|draw|here)\b/i.test(s) && !splitOptions(s);
}

function goodTerm({ term, def }) {
  return !NOT_A_TERM.test(term) && letters(term) >= 2 && wordy(term) > 0.75 && words(term).length <= 6 && !MATHY.test(term) && !/[?!]/.test(term) && !/^(?:perspective|purpose|use|role|result|reason) of\b/i.test(term)
    && words(def).length >= 3 && def.length <= 320 && wordy(def) > 0.65 && !MATHY.test(def) && !CONTEXT_ONLY.test(def) && !/[?]$/.test(def);
}

// "Merge sort is a divide and conquer sorting algorithm."
function sentenceDef(s) {
  const m = s.match(/^(?:an?\s+|the\s+)?([\p{L}\p{N}][\p{L}\p{N}'’()/ -]{1,50}?)\s+(?:is|are|refers? to|denotes?|means|is defined as|are defined as|is called|is known as)\s+((?:an?|the|any|when|where|how|one|data|numbers?|a set|used)\b.{8,})$/iu);
  if (!m) return null;
  const term = m[1].trim();
  if (words(term).length > 5 || /\b(?:is|are|of|to|that|which|if|in|on|when|not|and|or|there|it|this|goal|number|output|input|one|value)\b/i.test(term)) return null;
  return { term: cap(term), def: m[2].replace(/\.$/, '').trim() };
}

// "Stack: last in, first out". No "=", which is nearly always a formula here.
function colonDef(s) {
  const m = s.match(/^([^:–—=]{2,60}?)\s*(?::|\s[–—-]\s)\s*(.{8,})$/);
  if (!m || /^\d/.test(m[1])) return null;
  const d = parseDefinition(m[1] + ': ' + m[2]);
  return d && { term: d.term, def: d.def.replace(/\.$/, '') };
}

// ---------------------------------------------------------------- packs

// Study files are usually numbered ("4.1 - Trees", "8 - Sorting"). Keeping that
// order lets "from Trees to Sorting" mean what the professor means.
export const inOrder = (docs) => [...docs].sort((a, b) => !!a.code - !!b.code || niceName(a.name).localeCompare(niceName(b.name), 'en', { numeric: true, sensitivity: 'base' }));

const examsOf = (docs) => docs.filter((d) => d.exam && d.exam.items.length).map((d) => examFromParsed(d.exam, d.figureSrc || {}));

// Topics of every file, plus the questions, essays and settings that came with
// typed notes. Note topics get their own ids so their questions stay attached.
function gather(docs, taken = []) {
  const out = { topics: [], questions: [], essays: [], focus: [], format: [], subject: '' };
  const used = new Set(taken);
  for (const d of docs) {
    if (!d.notes) { out.topics.push(...d.topics.map((t) => ({ ...t, id: '' }))); continue; }
    const to = {};
    for (const t of d.notes.topics) { let id = t.id; for (let n = 2; used.has(id); n++) id = t.id.slice(0, 34) + '-n' + n; used.add(id); to[t.id] = id; }
    out.topics.push(...d.notes.topics.map((t) => ({ ...t, id: to[t.id] })));
    out.questions.push(...d.notes.questions.map((q) => ({ ...q, id: 'n' + out.questions.length + '-' + q.id, topic: to[q.topic] })));
    out.essays.push(...d.notes.essays.map((e) => ({ ...e, topic: to[e.topic] || '' })));
    out.focus.push(...d.notes.focus.map((f) => to[f]));
    if (!out.format.length) out.format = d.notes.exam.format;
    out.subject ||= d.notes.subject;
  }
  // note topics go first when ids are handed out, so nothing takes theirs
  const ids = new Set(out.topics.map((t) => t.id).filter(Boolean));
  for (const t of out.topics) if (!t.id) { let id = slug(t.title); for (let n = 2; ids.has(id) || used.has(id); n++) id = slug(t.title).slice(0, 34) + '-' + n; ids.add(id); t.id = id; }
  return out;
}

export function packFromDocs(docsIn, { title = '', now } = {}) {
  const docs = inOrder(docsIn);
  if (docs.length === 1 && docs[0].notes) return normalizePack({ ...docs[0].notes, id: uid(), title: title || docs[0].notes.title }, { now });
  const g = gather(docs);
  const exams = examsOf(docs);
  if (!g.topics.length) return packFromExams(exams, { title });
  const base = normalizePack({ id: uid(), title: title || docsTitle(docs), subject: g.subject, topics: g.topics, questions: g.questions, essays: g.essays, focus: g.focus, exam: { format: g.format } }, { now });
  return exams.length ? addExams(base, exams) : base;
}

export function addDocs(pack, docsIn) {
  const docs = inOrder(docsIn);
  const g = gather(docs, pack.topics.map((t) => t.id));
  const next = g.topics.length ? normalizePack({ ...pack, topics: [...pack.topics, ...g.topics], questions: [...pack.questions, ...g.questions], essays: [...pack.essays, ...g.essays] }) : pack;
  const exams = examsOf(docs);
  return exams.length ? addExams(next, exams) : next;
}

function docsTitle(docs) {
  const names = docs.map((d) => niceName(d.name));
  if (names.length === 1) return docs[0].topics.length || !docs[0].exam ? names[0] : docs[0].exam.title;
  return names[0] + ' + ' + (names.length - 1) + ' more';
}
