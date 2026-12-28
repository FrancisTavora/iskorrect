// Opens the study files that are not PDFs: Word, PowerPoint, ZIP folders and
// source code. All of it runs on the device with what the browser already has
// (DecompressionStream), and it touches no DOM, so it is tested in Node.
//
//   openZip(blob)          -> [{ path, size, crc, read() }]
//   readDocx(blob)         -> { pages, pictures }   pages as in js/pdflines.js
//   readPptx(blob)         -> { pages }             one per slide
//   sortZip(entries)       -> { files, code, skipped }
//   analyzeCode(files)     -> a doc like analyzeDoc's

const MAX_ENTRY = 400 * 1024 * 1024; // a file bigger than this would not fit on a phone
const broken = (what) => new Error(what + ' is damaged or not a real ' + (what.split('.').pop() || 'file').toLowerCase() + ' file. Download it again.');

// ---------------------------------------------------------------- zip

// Reads the list at the end of the file, then only the parts asked for, so a
// big folder download does not have to fit in memory.
export async function openZip(blob, name = blob.name || 'That file.zip') {
  const bytes = async (from, to) => new DataView(await blob.slice(from, to).arrayBuffer());
  const tail = await bytes(Math.max(0, blob.size - 65557), blob.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw broken(name);
  let count = tail.getUint16(end + 10, true);
  let size = tail.getUint32(end + 12, true);
  let start = tail.getUint32(end + 16, true);
  const big = (v, at) => Number(v.getBigUint64(at, true));
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) { // zip64
    if (end < 20 || tail.getUint32(end - 20, true) !== 0x07064b50) throw broken(name);
    const at = big(tail, end - 20 + 8);
    const z = await bytes(at, at + 56);
    count = big(z, 32);
    size = big(z, 40);
    start = big(z, 48);
  }
  const dir = await bytes(start, start + size);
  const utf8 = new TextDecoder();
  const out = [];
  for (let p = 0, i = 0; i < count && p + 46 <= dir.byteLength; i++) {
    if (dir.getUint32(p, true) !== 0x02014b50) throw broken(name);
    const flags = dir.getUint16(p + 8, true);
    const method = dir.getUint16(p + 10, true);
    const crc = dir.getUint32(p + 16, true);
    let packed = dir.getUint32(p + 20, true);
    let real = dir.getUint32(p + 24, true);
    const nameLen = dir.getUint16(p + 28, true);
    const extraLen = dir.getUint16(p + 30, true);
    let offset = dir.getUint32(p + 42, true);
    const path = utf8.decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLen));
    for (let e = p + 46 + nameLen; e + 4 <= p + 46 + nameLen + extraLen; e += 4 + dir.getUint16(e + 2, true)) {
      if (dir.getUint16(e, true) !== 1) continue;
      let at = e + 4;
      if (real === 0xffffffff) { real = big(dir, at); at += 8; }
      if (packed === 0xffffffff) { packed = big(dir, at); at += 8; }
      if (offset === 0xffffffff) offset = big(dir, at);
    }
    p += 46 + nameLen + extraLen + dir.getUint16(p + 32, true);
    if (path.endsWith('/')) continue;
    out.push({
      path, size: real, crc,
      async read(type = '') {
        if (flags & 1) throw new Error(path + ' is locked with a password.');
        if (real > MAX_ENTRY) throw new Error(path + ' is too big to open here.');
        const head = await bytes(offset, offset + 30);
        const from = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const data = blob.slice(from, from + packed, type);
        if (method === 0) return data;
        if (method !== 8) throw new Error(path + ' is packed in a way I cannot open. Unzip it first.');
        if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to open ' + name + '. Update it, or save the file as a PDF.');
        try {
          const whole = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
          return type ? whole.slice(0, whole.size, type) : whole;
        } catch { throw broken(name); }
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------- xml

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITY[e] ?? m));

// Just enough of an XML reader for the files Office writes.
export function parseXml(src) {
  const root = { tag: '', attrs: '', kids: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<[?!][^>]*>|<(\/?)([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (let m; (m = re.exec(src));) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) top.kids.push(m[5]);
    else if (m[1]) { if (stack.length > 1) stack.pop(); }
    else if (m[2]) {
      const node = { tag: m[2], attrs: m[3], kids: [] };
      top.kids.push(node);
      if (!m[4]) stack.push(node);
    }
  }
  return root;
}

const attr = (node, name) => {
  const m = node && node.attrs.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')'));
  return m ? unescapeXml(m[1] ?? m[2]) : '';
};
const kid = (node, tag) => node?.kids.find((k) => k.tag === tag);
const kids = (node, tag) => (node ? node.kids.filter((k) => k.tag === tag) : []);
function all(node, tag, out = []) {
  for (const k of node?.kids || []) if (typeof k !== 'string') { if (k.tag === tag) out.push(k); all(k, tag, out); }
  return out;
}
const textOf = (node) => node.kids.map((k) => (typeof k === 'string' ? unescapeXml(k) : textOf(k))).join('');

// ---------------------------------------------------------------- office packages

async function openOffice(blob, name) {
  const entries = new Map((await openZip(blob, name)).map((e) => [e.path, e]));
  const xml = async (path) => (entries.has(path) ? parseXml(await (await entries.get(path).read()).text()) : null);
  // the files a part points to: id -> path inside the package
  const rels = async (part) => {
    const at = part.lastIndexOf('/');
    const doc = await xml(part.slice(0, at + 1) + '_rels/' + part.slice(at + 1) + '.rels');
    const out = {};
    for (const r of all(doc, 'Relationship')) {
      if (attr(r, 'TargetMode') === 'External') continue;
      const target = attr(r, 'Target');
      const parts = target.startsWith('/') ? [] : part.split('/').slice(0, -1);
      for (const seg of target.split('/')) if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg);
      out[attr(r, 'Id')] = parts.join('/');
    }
    return out;
  };
  const PICTURE = /\.(png|jpe?g|webp|gif|bmp)$/i;
  const picture = (path) => (entries.has(path) && PICTURE.test(path) && entries.get(path).size > 15000 // smaller ones are icons and bullets
    ? { name: path.split('/').pop(), read: () => entries.get(path).read('image/' + path.split('.').pop().toLowerCase().replace('jpg', 'jpeg')) }
    : null);
  return { xml, rels, picture };
}

const count = (s) => (String(s).match(/\p{L}/gu) || []).length;

// ---------------------------------------------------------------- word

const MONO = /courier|consolas|mono\b|mono$|menlo|inconsolata|source ?code|fira ?code/i;
const isOn = (node) => !!node && !['0', 'false', 'none'].includes(attr(node, 'w:val'));

function wordStyles(xml) {
  const map = {};
  for (const s of all(xml, 'w:style')) map[attr(s, 'w:styleId')] = s;
  const defaults = kid(all(xml, 'w:rPrDefault')[0], 'w:rPr');
  const base = { size: +attr(kid(defaults, 'w:sz'), 'w:val') / 2 || 11, bold: false, font: attr(kid(defaults, 'w:rFonts'), 'w:ascii'), level: 0, num: null };
  const cache = {};
  const resolve = (id, seen = new Set()) => {
    if (!id || !map[id] || seen.has(id)) return base;
    if (cache[id]) return cache[id];
    seen.add(id);
    const s = map[id];
    const out = { ...resolve(attr(kid(s, 'w:basedOn'), 'w:val'), seen) };
    const r = kid(s, 'w:rPr'), p = kid(s, 'w:pPr');
    const name = attr(kid(s, 'w:name'), 'w:val');
    const head = name.match(/^heading (\d)/i);
    const outline = attr(kid(p, 'w:outlineLvl'), 'w:val');
    if (/^title$/i.test(name)) out.level = 1;
    else if (head) out.level = +head[1];
    else if (outline !== '' && +outline < 9) out.level = +outline + 1;
    if (kid(r, 'w:sz')) out.size = +attr(kid(r, 'w:sz'), 'w:val') / 2 || out.size;
    if (kid(r, 'w:b')) out.bold = isOn(kid(r, 'w:b'));
    if (kid(r, 'w:rFonts')) out.font = attr(kid(r, 'w:rFonts'), 'w:ascii') || out.font;
    if (kid(p, 'w:numPr')) out.num = kid(p, 'w:numPr');
    return (cache[id] = out);
  };
  const normal = Object.keys(map).find((id) => attr(map[id], 'w:default') === '1' && attr(map[id], 'w:type') === 'paragraph');
  return (id) => resolve(id || normal);
}

function wordNumbers(xml) {
  const abstract = {};
  for (const a of all(xml, 'w:abstractNum')) {
    abstract[attr(a, 'w:abstractNumId')] = Object.fromEntries(kids(a, 'w:lvl').map((l) => [attr(l, 'w:ilvl'), { fmt: attr(kid(l, 'w:numFmt'), 'w:val'), start: +attr(kid(l, 'w:start'), 'w:val') || 1 }]));
  }
  const nums = {};
  for (const n of all(xml, 'w:num')) nums[attr(n, 'w:numId')] = attr(kid(n, 'w:abstractNumId'), 'w:val');
  const counters = {};
  const roman = (n) => ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'][n] || String(n);
  // The mark Word would draw before the next item of this list.
  return (numPr) => {
    const id = attr(kid(numPr, 'w:numId'), 'w:val');
    const level = +attr(kid(numPr, 'w:ilvl'), 'w:val') || 0;
    const a = nums[id];
    if (a === undefined) return '';
    const def = abstract[a]?.[level] || { fmt: 'bullet', start: 1 };
    const c = (counters[a] ||= []);
    c.length = level + 1;
    c[level] = c[level] === undefined ? def.start : c[level] + 1;
    const n = c[level];
    if (def.fmt === 'none') return '';
    if (/^decimal/.test(def.fmt)) return n + '. ';
    if (/Letter$/.test(def.fmt)) return String.fromCharCode((def.fmt[0] === 'u' ? 65 : 97) + ((n - 1) % 26)) + '. ';
    if (/Roman$/.test(def.fmt)) return (def.fmt[0] === 'u' ? roman(n).toUpperCase() : roman(n)) + '. ';
    return '• ';
  };
}

export async function readDocx(blob, name = blob.name || 'That file.docx') {
  const pkg = await openOffice(blob, name);
  const main = 'word/document.xml';
  const doc = await pkg.xml(main);
  const body = all(doc, 'w:body')[0];
  if (!body) throw broken(name);
  const style = wordStyles(await pkg.xml('word/styles.xml'));
  const mark = wordNumbers(await pkg.xml('word/numbering.xml'));
  const rels = await pkg.rels(main);
  const lines = [];
  const pictures = [];
  let top = 0;

  const paragraph = (p, cell) => {
    const pPr = kid(p, 'w:pPr');
    const st = style(attr(kid(pPr, 'w:pStyle'), 'w:val'));
    let text = '';
    const weight = { total: 0, bold: 0, mono: 0, size: {} };
    const boxes = []; // text boxes anchored in this paragraph come after it
    const walk = (node) => {
      for (const k of node.kids) {
        if (typeof k === 'string') continue;
        if (k.tag === 'w:r') run(k);
        else if (k.tag === 'm:oMath' || k.tag === 'm:oMathPara') text += all(k, 'm:t').map(textOf).join('');
        else if (!['w:pPr', 'w:del', 'w:moveFrom', 'mc:Fallback'].includes(k.tag)) walk(k);
      }
    };
    const run = (r) => {
      const rPr = kid(r, 'w:rPr');
      const size = +attr(kid(rPr, 'w:sz'), 'w:val') / 2 || st.size;
      const bold = kid(rPr, 'w:b') ? isOn(kid(rPr, 'w:b')) : st.bold;
      const mono = MONO.test(attr(kid(rPr, 'w:rFonts'), 'w:ascii') || st.font);
      const take = (node) => {
        for (const k of node.kids) {
          if (typeof k === 'string') continue;
          if (k.tag === 'w:t') {
            const t = textOf(k);
            text += t;
            const n = t.trim().length;
            weight.total += n;
            if (bold) weight.bold += n;
            if (mono) weight.mono += n;
            weight.size[size] = (weight.size[size] || 0) + n;
          } else if (k.tag === 'w:tab') text += '\t';
          else if (k.tag === 'w:br' || k.tag === 'w:cr') text += '\n';
          else if (k.tag === 'w:noBreakHyphen') text += '-';
          else if (k.tag === 'a:blip' || k.tag === 'v:imagedata') { const pic = pkg.picture(rels[attr(k, 'r:embed') || attr(k, 'r:id')]); if (pic) pictures.push(pic); }
          else if (k.tag === 'w:txbxContent') boxes.push(k);
          else if (k.tag !== 'mc:Fallback' && k.tag !== 'w:instrText') take(k);
        }
      };
      take(r);
    };
    walk(p);

    const code = weight.total > 0 && weight.mono / weight.total > 0.7;
    const size = +Object.entries(weight.size).sort((a, b) => b[1] - a[1])[0]?.[0] || st.size;
    const font = code ? 'mono' : weight.total && weight.bold / weight.total > 0.7 ? 'bold' : 'body';
    const numPr = kid(pPr, 'w:numPr') || st.num;
    const list = numPr && text.trim() ? mark(numPr) : '';
    const out = [];
    for (const [i, part] of text.split('\n').entries()) {
      if (!part.trim()) continue;
      const clean = part.replace(/\t/g, code ? '    ' : '   ').replace(/\u00a0/g, ' ');
      const indent = code ? clean.length - clean.trimStart().length : 0;
      const t = (i === 0 && !st.level ? list : '') + clean.trim();
      const x = 72 + (+attr(kid(pPr, 'w:ind'), 'w:left') || +attr(kid(pPr, 'w:ind'), 'w:start') || 0) / 20 + indent * size * 0.55;
      out.push({ text: t, x, x2: x + t.length * size * 0.5, size, font, code: code || undefined, role: st.level && !cell ? 'heading' : undefined, level: st.level && !cell ? st.level : undefined });
    }
    const push = (l) => { top += l.size * 1.2; lines.push({ ...l, top, bottom: top + l.size, brk: true }); };
    if (cell) cell.push(...out);
    else { out.forEach(push); if (!out.length) top += st.size * 1.5; }
    for (const box of boxes) blocks(box, cell);
  };

  const emit = (l) => { top += l.size * 1.2; lines.push({ ...l, top, bottom: top + l.size, brk: true }); };
  const table = (tbl, cell) => {
    for (const tr of all(tbl, 'w:tr')) {
      const cells = kids(tr, 'w:tc').map((tc) => { const got = []; blocks(tc, got); return got; });
      const full = cells.filter((c) => c.length);
      // a real table row reads across; a boxed text or code listing reads down
      const row = full.length > 1 && full.every((c) => c.length === 1 && c[0].text.length <= 160 && !c[0].code);
      const out = row ? [{ ...full[0][0], role: undefined, font: 'body', text: cells.map((c) => c[0]?.text || '-').join('   ') }] : full.flat();
      if (cell) cell.push(...out); else out.forEach(emit);
    }
  };
  function blocks(node, cell) {
    for (const k of node.kids) {
      if (typeof k === 'string') continue;
      if (k.tag === 'w:p') paragraph(k, cell);
      else if (k.tag === 'w:tbl') table(k, cell);
      else if (!['w:del', 'w:sectPr', 'mc:Fallback'].includes(k.tag)) blocks(k, cell);
    }
  }
  blocks(body);

  const tidied = shapeLines(lines);
  // Word files have no fixed pages; cut them into page-sized pieces.
  const pages = [];
  for (let i = 0; i < tidied.length; i += 40) pages.push({ n: pages.length + 1, unpaged: true, lines: tidied.slice(i, i + 40) });
  return { pages, pictures };
}

// Things handouts do that a PDF would show by position.
function shapeLines(lines) {
  const seen = {};
  for (const l of lines) if (!l.code && !l.role) seen[l.text] = (seen[l.text] || 0) + 1;
  // a page heading typed again on every page is kept once
  const kept = new Set();
  const list = lines.filter((l) => {
    if (l.code || l.role || seen[l.text] < 3 || l.text.split(' ').length < 4 || /[.?!:]$/.test(l.text)) return true;
    return !kept.has(l.text) && !!kept.add(l.text);
  });
  const short = (l) => l.font === 'bold' && !l.role && l.text.split(' ').length <= 8 && !/[.,;?!]$/.test(l.text);
  const joined = [];
  for (let i = 0; i < list.length; i++) {
    const l = list[i], next = list[i + 1];
    // "Thread" in bold over "a part of a program that ..." is a definition
    if (short(l) && !/:$/.test(l.text) && next && next.font === 'body' && !next.role && /^\p{Ll}/u.test(next.text)) {
      joined.push({ ...next, text: l.text + ': ' + next.text, top: next.top });
      i++;
      continue;
    }
    // one sentence typed as two paragraphs
    const prev = joined[joined.length - 1];
    if (prev && !l.code && !prev.code && !l.role && !prev.role && l.font === prev.font && /^\p{Ll}{2}/u.test(l.text) && /(?:\p{Ll}|,)$/u.test(prev.text) && prev.text.split(' ').length >= 8) {
      prev.text += ' ' + l.text;
      continue;
    }
    joined.push({ ...l });
  }
  // other bold lines on their own are headings: give them room above
  let shift = 0;
  return joined.map((l, i) => {
    const next = joined[i + 1];
    if (short(l) && next && next.font !== 'bold' && !next.role) shift += l.size;
    return { ...l, top: l.top + shift, bottom: l.bottom + shift };
  });
}

// ---------------------------------------------------------------- powerpoint

export async function readPptx(blob, name = blob.name || 'That file.pptx') {
  const pkg = await openOffice(blob, name);
  const main = 'ppt/presentation.xml';
  const pres = await pkg.xml(main);
  if (!pres) throw broken(name);
  const sz = all(pres, 'p:sldSz')[0];
  const width = +attr(sz, 'cx') / 12700 || 960;
  const height = +attr(sz, 'cy') / 12700 || 540;
  const rels = await pkg.rels(main);
  const pages = [];
  for (const id of all(pres, 'p:sldId')) {
    const path = rels[attr(id, 'r:id')];
    const slide = path && await pkg.xml(path);
    if (!slide) continue;
    const own = await pkg.rels(path);
    const page = { n: pages.length + 1, width, height, lines: [], pictures: [] };
    let title = null;

    const paragraph = (p, { body, size }) => {
      let text = '';
      let pt = 0;
      const walk = (node) => {
        for (const k of node.kids) {
          if (typeof k === 'string') continue;
          if (k.tag === 'a:r' || (k.tag === 'a:fld' && !/slidenum|datetime/i.test(attr(k, 'type')))) {
            text += textOf(kid(k, 'a:t') || { kids: [] });
            pt ||= +attr(kid(k, 'a:rPr'), 'sz') / 100;
          } else if (k.tag === 'a:br') text += '\n';
          else if (k.tag === 'm:t') text += textOf(k);
          else if (!['a:pPr', 'a:fld', 'mc:Fallback'].includes(k.tag)) walk(k);
        }
      };
      walk(p);
      const pPr = kid(p, 'a:pPr');
      const level = +attr(pPr, 'lvl') || 0;
      const bulleted = !kid(pPr, 'a:buNone') && (body || kid(pPr, 'a:buChar') || kid(pPr, 'a:buAutoNum'));
      return text.split('\n').filter((t) => t.trim()).map((t, i) => ({ text: (bulleted && i === 0 ? '• ' : '') + t.replace(/\t/g, '   ').trim(), x: 40 + level * 24, x2: 40 + level * 24 + t.length * 8, size: pt || size, font: 'body', para: true }));
    };

    const shapes = (node) => {
      for (const k of node.kids) {
        if (typeof k === 'string' || k.tag === 'mc:Fallback') continue;
        if (k.tag === 'p:sp') {
          const ph = all(kid(k, 'p:nvSpPr'), 'p:ph')[0];
          const type = ph ? attr(ph, 'type') : null;
          if (/^(?:sldNum|ftr|dt|hdr)$/.test(type || '')) continue;
          const heading = type === 'title' || type === 'ctrTitle';
          const got = kids(kid(k, 'p:txBody'), 'a:p').flatMap((p) => paragraph(p, { body: ph && !heading && type !== 'subTitle', size: heading ? 32 : 18 }));
          if (heading && !title && got.length) title = { ...got[0], text: got.map((l) => l.text).join(' '), role: 'title' };
          else page.lines.push(...got);
        } else if (k.tag === 'a:tbl') {
          for (const tr of kids(k, 'a:tr')) {
            const cells = kids(tr, 'a:tc').map((tc) => all(tc, 'a:t').map(textOf).join('').trim());
            if (cells.some(Boolean)) page.lines.push({ text: cells.map((c) => c || '-').join('   '), x: 40, x2: width - 40, size: 16, font: 'body', para: true });
          }
        } else if (k.tag === 'a:blip') {
          const pic = pkg.picture(own[attr(k, 'r:embed')]);
          if (pic) page.pictures.push(pic);
        } else shapes(k);
      }
    };
    shapes(all(slide, 'p:spTree')[0] || { kids: [] });
    if (title) page.lines.unshift(title);
    // only slides with hardly any typed words need their pictures read
    if (page.lines.reduce((a, l) => a + count(l.text), 0) >= 40) page.pictures = [];
    pages.push(page);
  }
  if (!pages.length) throw broken(name);
  return { pages };
}

// ---------------------------------------------------------------- what is in a folder

const CODE_FILE = /\.(c|h|cpp|cc|cxx|hpp|cs|java|py|js|mjs|ts|jsx|tsx|kt|swift|go|rs|rb|php|sql|asm|s|m|r|sh|hs|scala|pl|lua|dart|v|vhd)$/i;
export const isCodeFile = (name) => CODE_FILE.test(name) || /(?:^|\/)makefile$/i.test(name);
const JUNK = /(?:^|\/)(?:__MACOSX|node_modules|\.git|\.settings|\.vscode|\.idea|bin|obj|build|out|target)\/|(?:^|\/)(?:\.[^/]*|Thumbs\.db|desktop\.ini)$/i;
// program input and output used to grade lab work, and build files
const NOT_NOTES = /(?:^|\/)(?:(?:expected|actual|input|output|sample[-_ ]?(?:in|out)|test[-_ ]?\w{0,3}|out|in)\d*\.(?:txt|in|out)|(?:cmakelists|requirements|licen[cs]e)\.txt|makefile)$/i;

// Which files of a ZIP are worth reading, and what was left out.
export function sortZip(entries) {
  const files = [], code = [], pictures = [];
  const skipped = { video: 0, office: 0, other: 0 };
  const seen = new Set();
  for (const e of [...entries].sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }))) {
    if (JUNK.test(e.path) || NOT_NOTES.test(e.path) || !e.size) continue;
    const key = e.crc + ':' + e.size; // the same file copied into two folders
    if (seen.has(key)) continue;
    seen.add(key);
    if (/\.(pdf|docx|pptx|txt|md|markdown|zip)$/i.test(e.path)) files.push(e);
    else if (CODE_FILE.test(e.path)) code.push(e);
    else if (/\.(png|jpe?g|webp)$/i.test(e.path)) pictures.push(e);
    else if (/\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(e.path)) skipped.video++;
    else if (/\.(docm?|pptm?|ppsx?|odt|odp|rtf|pages|key|xopp)$/i.test(e.path)) skipped.office++;
    else skipped.other++;
  }
  // Pictures beside notes or a program are usually its sprites and screenshots;
  // a folder of only pictures is photographed notes.
  if (!files.length && !code.length) files.push(...pictures);
  else skipped.other += pictures.length;
  return { files, code, skipped };
}

// ---------------------------------------------------------------- code

const MAX_CODE_FILE = 40000; // characters
const MAX_CODE = 400000;

// Source files become topics to read in Learn, one per folder. No questions are
// made from code: a line of a program means little on a quiz card.
export function analyzeCode(files, { name = 'Code files' } = {}) {
  const sorted = [...files].filter((f) => f.text && f.text.trim() && !f.text.includes('\u0000')).sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }));
  const parts = sorted.map((f) => f.path.split('/'));
  // drop the folders every file shares
  while (parts.length && parts.every((p) => p.length > 1 && p[0] === parts[0][0])) parts.forEach((p) => p.shift());
  const title = String(name).replace(/\.zip$/i, '').replace(/_+/g, ' ').trim() || 'Code';
  const groups = new Map();
  let total = 0, used = 0;
  for (const [i, f] of sorted.entries()) {
    if (total >= MAX_CODE) break;
    let text = f.text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/^```/gm, "'''").trimEnd();
    if (text.length > MAX_CODE_FILE) text = text.slice(0, MAX_CODE_FILE) + '\n… (cut off: the file is very long)';
    total += text.length;
    used++;
    const p = parts[i];
    const folder = p.slice(0, -1).filter((s) => !/^(?:src|source|main|java|application|com)$/i.test(s)).slice(0, 2).join(' / ') || title;
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push('### ' + p[p.length - 1], '```', text, '```');
  }
  const topics = [...groups].map(([folder, body]) => ({ title: 'Code: ' + folder, pages: title, tldr: '', body: body.join('\n'), terms: [], facts: [], steps: [], edgeCases: [], remember: [], traps: [] }));
  return { name, title, kind: 'lessons', slides: false, pages: 0, topics, exam: null, notes: null, code: used, codeLeft: sorted.length - used };
}
