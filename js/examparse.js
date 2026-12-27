// Reads an exam paper (from a PDF or pasted text) into problems, with no AI.
// Understands: a title and instructions block, "Part 1 : Topic" / "I. True or False"
// sections, numbered items with points ("1. [ 5 pts ]"), sub-items ("(a) [3 pts]"),
// A–E choices (one per line or two per line), "Figure N:" captions, inline
// answers ("Answer: B", "*b) ...") and an answer key at the end.
// Pure: no DOM. Input is pages of positioned lines (js/pdflines.js) or text.

const RE_ITEM = /^(\d{1,3})\s*[.)]\s+(.*)$/;
const RE_PTS = /^[[(]\s*([\d.]+)\s*(?:pts?|points?|marks?)\.?\s*[\])]\s*/i;
const RE_PTS_ANY = /[[(]\s*([\d.]+)\s*(?:pts?|points?|marks?)\.?\s*[\])]/i;
const RE_PART = /^\(([a-z]|[ivx]{1,4})\)\s*(.*)$/;
const RE_PART_LOOSE = /^([a-z])\)\s+(.*)$/;
const RE_OPT_START = /^(\*\s*)?\(?([A-Ea-e])[.)]\s+/;
const RE_SECTION = /^(?:part|section|test|exam\s+part|chapter|unit|lesson|module)\s+([0-9]{1,2}|[ivx]{1,5}|[a-e])\b\s*[:.\-–—]?\s*(.*)$/i;
const RE_ROMAN = /^([IVX]{1,5})[.)]\s+(.{2,80})$/;
const RE_CAPTION = /^(figure|fig\.?|table)\s*(\d+)\s*[:.]\s*(.*)$/i;
const RE_KEY = /^(?:answer\s*key|answers?(?:\s+to\s+.*)?|key\s+to\s+corrections?|answer\s+sheet)\s*[:\-–—]?\s*(.*)$/i;
const RE_ANS = /^(?:answer|ans|correct\s+answer)\s*[:\-–—]\s*(.+)$/i;
const RE_SOL = /^(?:solution|explanation|why)\s*[:\-–—]\s*(.*)$/i;
const RE_INSTR_HEAD = /^(?:general\s+)?(?:information\s+and\s+)?instructions?\s*:?$|^information\s+and\s+instructions$|^directions\s*:?$/i;
const RE_PROBLEMS_HEAD = /^(?:problems?|questions?)(?:\s*\/\s*(?:problems?|questions?))?\s*:?$/i;
const RE_PAGE = /^(?:page\s*)?\d{1,3}(?:\s*(?:of|\/)\s*\d{1,3})?$/i;

export function textToPages(text) {
  return String(text || '').replace(/\r/g, '').split('\f').map((t, i) => ({
    n: i + 1,
    lines: t.split('\n').map((s) => ({ text: s.replace(/\t/g, '   ').trim() })).filter((l) => l.text),
  }));
}

// Main entry. `input` is text or pages from pdfToPages(). Returns
// { title, institution, instructions, points, gradedOver, sections, items, figures }.
export function parseExam(input, opts = {}) {
  const pages = typeof input === 'string' ? textToPages(input) : input;
  const positioned = pages.some((p) => p.lines.some((l) => typeof l.x === 'number'));
  dropRunningLines(pages, positioned);
  const figures = positioned ? findFigures(pages) : [];

  const lines = [];
  for (const p of pages) for (const l of p.lines) if (!l.inFigure && !l.drop) lines.push({ ...l, page: p.n });

  const out = { title: '', institution: [], instructions: [], points: 0, gradedOver: 0, sections: [], items: [], figures, answerKey: {} };
  const itemX = positioned ? typicalItemX(lines) : null;
  const itemSize = positioned ? typicalSize(lines) : 0;
  const centerCut = positioned ? marginOf(lines) + 110 : null;

  // ---- header: title, institution lines, instructions ----
  let i = 0;
  const firstItem = lines.findIndex((l, k) => isItemStart(l, 0, itemX) || RE_SECTION.test(l.text) || RE_PROBLEMS_HEAD.test(l.text) || (RE_ROMAN.test(l.text) && looksLikeHeading(lines, k)));
  const headEnd = firstItem < 0 ? Math.min(lines.length, 3) : firstItem;
  const head = lines.slice(0, headEnd);
  if (head.length) {
    let tIdx = 0;
    if (positioned) {
      const top = head.slice(0, 6);
      const big = Math.max(...top.map((l) => l.size || 0));
      tIdx = Math.max(0, top.findIndex((l) => l.size === big));
    }
    out.title = clean(head[tIdx].text);
    let inInstr = false;
    let bullet = null;
    for (const l of head.slice(tIdx + 1)) {
      const t = clean(l.text);
      if (RE_INSTR_HEAD.test(t)) { inInstr = true; continue; }
      if (/^[•\-*▪◦●]\s*/.test(t)) { inInstr = true; bullet = t.replace(/^[•\-*▪◦●]\s*/, ''); out.instructions.push(bullet); continue; }
      if (inInstr) {
        if (bullet !== null) out.instructions[out.instructions.length - 1] += ' ' + t;
        else out.instructions.push(t);
      } else if (out.institution.length < 4 && t.length < 80) out.institution.push(t);
      else out.instructions.push(t);
    }
  }
  i = headEnd;
  if (opts.title) out.title = opts.title;

  // ---- body ----
  let section = null;
  let item = null;
  let part = null;
  let lastN = 0;
  let inKey = false;
  let target = null; // where continuation text goes: { obj, key }
  let prevLine = null;

  const append = (obj, key, l) => {
    const t = clean(l.text);
    if (!obj[key]) { obj[key] = t; return; }
    const centered = centerCut !== null && typeof l.x === 'number' && l.x > centerCut;
    const prevCentered = prevLine && centerCut !== null && typeof prevLine.x === 'number' && prevLine.x > centerCut;
    const wrapped = prevLine && clean(prevLine.text).length > 55 && !/[:]$/.test(obj[key]);
    const bulletLine = /^[•▪◦●\-]\s/.test(t);
    if (!centered && !prevCentered && !bulletLine && wrapped) obj[key] += (obj[key].endsWith('-') ? '' : ' ') + t;
    else obj[key] += '\n' + t;
  };

  for (; i < lines.length; i++) {
    const l = lines[i];
    const t = clean(l.text);
    if (!t) continue;

    if (RE_PROBLEMS_HEAD.test(t) && !item) { prevLine = l; continue; }
    if (/^[-−–—=_*\s]*end\s+of\b.*$/i.test(t) && t.length < 60) break;

    // answer key block
    const key = t.match(RE_KEY);
    if (key && (inKey || /key|answers?\s*$|answers?\s*:/i.test(t)) && !RE_ANS.test(t)) {
      const worked = readWorkedKey(lines.slice(i + 1), out.items);
      if (worked) { i = lines.length; break; }
      inKey = true;
      readKey(key[1], out.answerKey);
      prevLine = l;
      continue;
    }
    if (inKey) {
      if (readKey(t, out.answerKey)) { prevLine = l; continue; }
      inKey = false;
    }

    // section heading
    const sec = t.match(RE_SECTION);
    const rom = !sec && t.match(RE_ROMAN);
    if ((sec && t.length < 90 && !RE_PTS_ANY.test(t)) || (rom && looksLikeHeading(lines, i))) {
      section = { title: clean(sec ? sec[2] || 'Part ' + sec[1] : rom[2]), label: sec ? 'Part ' + sec[1] : rom[1], instructions: '' };
      out.sections.push(section);
      item = null; part = null;
      target = { obj: section, key: 'instructions' };
      prevLine = l;
      continue;
    }

    // a bigger, short line between problems is a heading too ("Stacks and Queues")
    if (itemSize && l.size >= (item ? item.size : itemSize) * 1.15 && t.length < 80 && !RE_ITEM.test(t) && !splitOptions(t) && /^[A-Z]/.test(t) && !/[.?,;:]$/.test(t) && (!item || item.prompt)) {
      section = { title: t, label: '', instructions: '' };
      out.sections.push(section);
      item = null; part = null;
      target = { obj: section, key: 'instructions' };
      prevLine = l;
      continue;
    }

    // new item
    const m = isItemStart(l, lastN, itemX) && t.match(RE_ITEM);
    if (m) {
      let rest = m[2];
      let points = 0;
      const pm = rest.match(RE_PTS);
      if (pm) { points = parseFloat(pm[1]); rest = rest.slice(pm[0].length); }
      else {
        const tail = rest.match(/\s*[[(]\s*([\d.]+)\s*(?:pts?|points?|marks?)\.?\s*[\])]\s*$/i);
        if (tail) { points = parseFloat(tail[1]); rest = rest.slice(0, tail.index); }
      }
      item = { n: parseInt(m[1], 10), points, section: section ? section.title : '', prompt: '', parts: [], options: [], answer: '', solution: '', figures: [], page: l.page, top: l.top, size: l.size || itemSize };
      out.items.push(item);
      lastN = item.n;
      part = null;
      target = { obj: item, key: 'prompt' };
      if (rest.trim()) item.prompt = clean(rest);
      prevLine = l;
      continue;
    }

    if (item) {
      // choices (possibly several on one line)
      const opts = splitOptions(t);
      const partM = t.match(RE_PART) || (RE_PART_LOOSE.test(t) && RE_PTS_ANY.test(t) && t.match(RE_PART_LOOSE));
      if (partM && !(opts && /^[a-e]$/.test(partM[1]) && !RE_PTS_ANY.test(t) && !item.parts.length && item.options.length)) {
        if (!opts || RE_PTS_ANY.test(t) || item.parts.length || /^\(/.test(t)) {
          let rest = partM[2];
          let points = 0;
          const pm = rest.match(RE_PTS);
          if (pm) { points = parseFloat(pm[1]); rest = rest.slice(pm[0].length); }
          part = { label: partM[1], points, prompt: clean(rest) };
          item.parts.push(part);
          target = { obj: part, key: 'prompt' };
          prevLine = l;
          continue;
        }
      }
      if (opts) {
        for (const o of opts) {
          const idx = o.letter.toUpperCase().charCodeAt(0) - 65;
          item.options[idx] = o.text;
          if (o.correct) item.answer = o.letter.toUpperCase();
        }
        target = { obj: item.options, key: item.options.length - 1 };
        prevLine = l;
        continue;
      }
      const ans = t.match(RE_ANS);
      if (ans) { item.answer = clean(ans[1]); target = { obj: item, key: 'answer' }; prevLine = l; continue; }
      const sol = t.match(RE_SOL);
      if (sol) { item.solution = clean(sol[1]); target = { obj: item, key: 'solution' }; prevLine = l; continue; }
    }

    const cap = t.match(RE_CAPTION);
    if (cap && item && !positioned) { // text mode: keep the caption as a note on the item
      item.prompt += (item.prompt ? '\n' : '') + '[' + t + ']';
      prevLine = l;
      continue;
    }
    if (cap && positioned) { prevLine = l; continue; } // captions are handled with figures

    if (target) {
      if (Array.isArray(target.obj)) target.obj[target.key] = (target.obj[target.key] || '') + ' ' + t;
      else append(target.obj, target.key, l);
    } else if (!item && !section) out.instructions.push(t);
    prevLine = l;
  }

  // ---- tidy up ----
  for (const it of out.items) {
    it.options = Array.from(it.options, (o) => clean(o || ''));
    while (it.options.length && !it.options[it.options.length - 1]) it.options.pop();
    if (it.options.some((o) => !o)) it.options = it.options.filter(Boolean);
    const inline = !it.answer && it.prompt.match(/\s(?:answer|ans)\s*[:\-–—]\s*(.+)$/i);
    if (inline) { it.answer = clean(inline[1]); it.prompt = it.prompt.slice(0, inline.index).trim(); }
    const k = out.answerKey[it.n];
    if (k && !it.answer) it.answer = k;
    // "True or False: A stack is LIFO."
    const tf = !it.options.length && !it.parts.length && it.prompt.match(/^\(?(?:true\s*(?:or|\/)\s*false|t\s*\/\s*f)\)?\s*[:.\-–—]\s*(?=\S)/i);
    if (tf) { it.prompt = it.prompt.slice(tf[0].length); it.tf = true; }
    it.type = itemType(it);
    delete it.tf;
    if (it.type === 'mc' && it.answer) {
      const L = it.answer.trim().match(/^\(?([A-Ea-e])\)?(?:[.):\s]|$)/);
      it.answerIndex = L ? L[1].toUpperCase().charCodeAt(0) - 65 : it.options.findIndex((o) => o.toLowerCase() === it.answer.toLowerCase());
      if (!(it.answerIndex >= 0 && it.answerIndex < it.options.length)) it.answerIndex = -1;
    } else it.answerIndex = -1;
    if (!it.points && it.parts.length) it.points = it.parts.reduce((a, p) => a + (p.points || 0), 0);
  }
  attachFigures(out);

  const text = out.instructions.join(' ');
  const pts = text.match(/total\s+of\s+([\d.]+)\s+points/i) || text.match(/([\d.]+)\s+points\s+(?:in\s+)?total/i);
  out.points = pts ? parseFloat(pts[1]) : out.items.reduce((a, it) => a + (it.points || 0), 0);
  const over = text.match(/graded\s+(?:over|out\s+of)\s+([\d.]+)/i);
  out.gradedOver = over ? parseFloat(over[1]) : 0;
  delete out.answerKey;
  return out;
}

function clean(s) {
  return String(s || '').replace(/\s+/g, ' ').replace(/\s+([,.;:?!])(?=\s|$)/g, '$1').trim();
}

function looksLikeHeading(lines, k) {
  const t = clean(lines[k].text);
  if (t.length > 60 || /[.?]$/.test(t)) return false;
  const next = lines[k + 1] && clean(lines[k + 1].text);
  return /true|false|multiple|choice|identification|matching|enumeration|essay|problem|fill|modified|computation|solving/i.test(t) || (next && RE_ITEM.test(next));
}

function isItemStart(l, lastN, itemX) {
  const m = clean(l.text).match(RE_ITEM);
  if (!m) return false;
  const n = parseInt(m[1], 10);
  if (!(n === lastN + 1 || (lastN === 0 && n <= 3))) return false;
  if (itemX !== null && typeof l.x === 'number' && Math.abs(l.x - (l.colX || 0) - itemX) > 10) return false;
  if (RE_PAGE.test(clean(l.text))) return false;
  return true;
}

// The size most of the text is set in.
function typicalSize(lines) {
  const by = {};
  for (const l of lines) if (l.size) by[l.size] = (by[l.size] || 0) + l.text.length;
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return top ? +top[0] : 0;
}

// An answer key that shows its work: after "ANSWER KEY" each problem number
// starts a block of several lines. Each block becomes that problem's solution.
// Returns false for a plain key ("1. B  2. True"), which readKey handles.
function readWorkedKey(rest, items) {
  const blocks = [];
  const before = [];
  let cur = null;
  for (const l of rest) {
    const t = clean(l.text);
    if (/^[-−–—=_*\s]*end\s+of\b/i.test(t) && t.length < 60) break;
    const m = t.match(RE_ITEM) || t.match(/^(\d{1,3})\s*[.)]()$/);
    const n = m ? parseInt(m[1], 10) : 0;
    if (m && n === (cur ? cur.n + 1 : 1) && items.some((it) => it.n === n)) {
      cur = { n, lines: m[2].trim() ? [m[2]] : [] };
      blocks.push(cur);
    } else (cur ? cur.lines : before).push(l.text.trim());
  }
  const total = blocks.reduce((a, b) => a + b.lines.length, 0);
  if (!blocks.length || total < blocks.length * 1.4) return false;
  blocks[0].lines.unshift(...before);
  for (const b of blocks) {
    const it = items.find((x) => x.n === b.n);
    // "19. FALSE" then an explanation: the first line is the answer itself
    const head = b.lines[0] || '';
    if (b.lines.length > 1 && !it.answer && (b !== blocks[0] || !before.length) && (/^\(?(?:[A-E]|true|false|t|f)\)?(?:[.):\s].{0,60})?$/i.test(head) && (it.options.length > 1 || /^\(?(?:true|false)/i.test(head)) || (it.options.length > 1 && head.length < 60))) { it.answer = clean(head); b.lines.shift(); }
    else if (b.lines.length === 1 && head.length < 80 && !it.answer) { it.answer = clean(head); b.lines.shift(); }
    if (!it.solution) it.solution = b.lines.map((s) => s.replace(/ {3,}/g, '   ')).join('\n');
  }
  return true;
}

// Most common x of lines that start like "1. " — where item numbers sit.
function typicalItemX(lines) {
  const xs = lines.filter((l) => RE_ITEM.test(clean(l.text)) && typeof l.x === 'number').map((l) => Math.round(l.x - (l.colX || 0)));
  if (!xs.length) return null;
  const count = {};
  xs.forEach((x) => (count[x] = (count[x] || 0) + 1));
  return +Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
}

function marginOf(lines) {
  const xs = lines.filter((l) => typeof l.x === 'number' && clean(l.text).length > 50).map((l) => l.x).sort((a, b) => a - b);
  return xs.length ? xs[Math.floor(xs.length * 0.1)] : 60;
}

// "A. 111, 000   C. 000, 110" -> [{letter:'A',...},{letter:'C',...}]
export function splitOptions(t) {
  const first = t.match(RE_OPT_START);
  if (!first) return null;
  const out = [];
  const re = /(^|\s)(\*\s*)?\(?([A-Ea-e])[.)]\s+/g;
  const marks = [];
  let m;
  const firstLetter = first[2];
  const upper = firstLetter === firstLetter.toUpperCase();
  while ((m = re.exec(t))) {
    const L = m[3];
    if ((L === L.toUpperCase()) !== upper) continue;
    if (marks.length && L.toUpperCase() <= marks[marks.length - 1].letter.toUpperCase()) continue;
    marks.push({ letter: L, start: m.index + m[1].length, textStart: m.index + m[0].length, star: !!m[2] });
  }
  for (let k = 0; k < marks.length; k++) {
    let text = t.slice(marks[k].textStart, k + 1 < marks.length ? marks[k + 1].start : t.length).trim();
    let correct = marks[k].star;
    if (/\s*(\*|✓|\(correct\))$/i.test(text)) { correct = true; text = text.replace(/\s*(\*|✓|\(correct\))$/i, ''); }
    out.push({ letter: marks[k].letter, text, correct });
  }
  return out.length ? out : null;
}

// "1. True 2. False 3. b 4. B" or "1-B, 2-C" or "1) A" -> {1:'True',...}
function readKey(text, key) {
  const re = /(\d{1,3})\s*[.):\-–]\s*([^\s,;]+(?:\s(?!\d{1,3}\s*[.):\-–])[^\s,;]+)*)/g;
  let m, found = false;
  while ((m = re.exec(text))) { key[parseInt(m[1], 10)] = clean(m[2]); found = true; }
  return found;
}

function itemType(it) {
  const a = it.answer.toLowerCase();
  const sec = it.section.toLowerCase();
  if (it.options.length >= 2) return 'mc';
  if (it.tf || /true|false/.test(sec) || ['true', 'false', 't', 'f'].includes(a)) {
    if (!it.parts.length) { it.options = ['True', 'False']; if (a) it.answer = a[0] === 't' ? 'A' : 'B'; return 'mc'; }
  }
  if (/identification|fill|enumeration/.test(sec)) return 'id';
  return 'problem';
}

// Header/footer lines that repeat on several pages ("1  1st Semester 2026").
function dropRunningLines(pages, positioned) {
  if (pages.length < 2) {
    for (const p of pages) for (const l of p.lines) if (RE_PAGE.test(l.text.trim())) l.drop = true;
    return;
  }
  const norm = (t) => t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
  const seen = {};
  for (const p of pages) {
    const edge = positioned ? p.lines.filter((l) => l.top < 60 || l.top > (p.height || 842) - 80) : [...p.lines.slice(0, 2), ...p.lines.slice(-2)];
    for (const k of new Set(edge.map((l) => norm(l.text)))) seen[k] = (seen[k] || 0) + 1;
  }
  for (const p of pages) {
    for (const l of p.lines) {
      const isEdge = positioned ? l.top < 60 || l.top > (p.height || 842) - 80 : true;
      if (isEdge && ((seen[norm(l.text)] || 0) >= 2 && !RE_ITEM.test(l.text.trim()) && l.text.length < 80)) l.drop = true;
      if (RE_PAGE.test(l.text.trim()) && isEdge) l.drop = true;
    }
  }
}

// Finds "Figure N: caption" lines and the picture area above each one.
// Lines inside that area (labels like "R1", "n2") are marked inFigure.
export function findFigures(pages) {
  const figs = [];
  for (const p of pages) {
    if (p.lines.some((l) => l.colX)) continue; // two columns: a full-width cut would mix them
    const body = p.lines.filter((l) => !l.drop);
    const wide = body.filter((l) => clean(l.text).length > 50);
    const left = wide.length ? Math.min(...wide.map((l) => l.x)) : 50;
    const right = wide.length ? Math.max(...wide.map((l) => l.x2)) : (p.width || 595) - 50;
    const isBody = (l) => l.x < left + 50 || RE_CAPTION.test(clean(l.text)) || clean(l.text).length > 70;
    body.forEach((l, k) => {
      const cap = clean(l.text).match(RE_CAPTION);
      if (!cap || l.x < left + 20 && clean(l.text).length > 90) return;
      const isTable = /^table/i.test(cap[1]);
      // the picture is normally above its caption; tables are often below
      const above = [];
      let j = k - 1;
      while (j >= 0 && !isBody(body[j])) { above.push(body[j]); j--; }
      let top = j >= 0 ? body[j].bottom + 3 : 24;
      let bottom = l.top - 2;
      let inside = above;
      if (isTable && !above.length) {
        const below = [];
        j = k + 1;
        while (j < body.length && !isBody(body[j])) { below.push(body[j]); j++; }
        if (below.length) {
          inside = below;
          top = l.bottom + 2;
          bottom = j < body.length ? body[j].top - 3 : (p.height || 842) - 40;
        }
      }
      if (bottom - top < 18) return; // nothing drawn there
      inside.forEach((x) => (x.inFigure = true));
      figs.push({
        id: (isTable ? 'table-' : 'fig-') + cap[2] + '-p' + p.n,
        label: (isTable ? 'Table ' : 'Figure ') + cap[2],
        num: parseInt(cap[2], 10),
        kind: isTable ? 'table' : 'figure',
        caption: clean(l.text),
        page: p.n,
        box: { x: Math.max(0, left - 8) + (p.box?.x || 0), y: Math.max(0, top) + (p.box?.y || 0), w: Math.min(p.width || 595, right + 8) - Math.max(0, left - 8), h: bottom - top }, // on the whole sheet
        capTop: l.top,
      });
      l.isCaption = true;
    });
  }
  return figs;
}

// Each item gets the figures it mentions ("Figure 2") or that sit inside it.
function attachFigures(out) {
  for (const f of out.figures) f.items = [];
  const labelOf = (s) => [...s.matchAll(/\b(figure|fig\.?|table)\s*(\d+)/gi)].map((m) => (/^t/i.test(m[1]) ? 'Table ' : 'Figure ') + m[2]);
  for (const it of out.items) {
    const text = [it.prompt, ...it.parts.map((p) => p.prompt)].join(' ');
    const wanted = new Set(labelOf(text));
    for (const f of out.figures) if (wanted.has(f.label) && !it.figures.includes(f.id)) it.figures.push(f.id);
  }
  // figures nobody mentions go to the item they appear in
  for (const f of out.figures) {
    if (out.items.some((it) => it.figures.includes(f.id))) continue;
    let owner = null;
    for (const it of out.items) if (it.page < f.page || (it.page === f.page && it.top <= f.capTop)) owner = it;
    if (owner) owner.figures.push(f.id);
  }
  for (const it of out.items) { delete it.page; delete it.top; delete it.size; }
}
