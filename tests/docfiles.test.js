// Word, PowerPoint, ZIP and code files. Everything here is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { openZip, readDocx, readPptx, sortZip, analyzeCode, parseXml } from '../js/docfiles.js';
import { analyzeDoc, packFromDocs } from '../js/docparse.js';

// a small ZIP writer: deflated entries, then the list, then the end record
function zip(files) {
  const parts = [], dir = [];
  let at = 0, n = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = Buffer.from(path), raw = Buffer.from(content), data = deflateRawSync(raw);
    const crc = [...raw].reduce((a, c) => (a * 31 + c) >>> 0, 7); // the reader never checks it
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(8, 10);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(data.length, 20);
    head.writeUInt32LE(raw.length, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(at, 42);
    parts.push(local, name, data);
    dir.push(head, name);
    at += 30 + name.length + data.length;
    n++;
  }
  const list = Buffer.concat(dir);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(n, 8);
  end.writeUInt16LE(n, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return new Blob([Buffer.concat([...parts, list, end])]);
}

const rel = (map) => '<Relationships>' + Object.entries(map).map(([id, t]) => `<Relationship Id="${id}" Target="${t}"/>`).join('') + '</Relationships>';

test('zip: lists files and gives back their contents', async () => {
  const entries = await openZip(zip({ 'a/b.txt': 'hello '.repeat(50), 'c.txt': 'Café' }), 'x.zip');
  assert.deepEqual(entries.map((e) => e.path), ['a/b.txt', 'c.txt']);
  assert.equal(await (await entries[0].read()).text(), 'hello '.repeat(50));
  assert.equal(await (await entries[1].read()).text(), 'Café');
  await assert.rejects(openZip(new Blob(['not a zip at all, just some words']), 'x.zip'), /damaged/);
});

test('zip: keeps study files, leaves out junk, grading files and sprites', async () => {
  const s = sortZip(await openZip(zip({ 'L/notes.pdf': 'p', 'L/a.c': 'int a;', 'L/copy/a.c': 'int a;', 'L/expected.txt': '1', 'L/sprite.png': 'x', 'L/talk.mp4': 'v', '__MACOSX/L/._a.c': 'j', 'L/.DS_Store': 'j', 'L/Makefile': 'all:' }), 'x.zip'));
  assert.deepEqual(s.files.map((e) => e.path), ['L/notes.pdf']);
  assert.deepEqual(s.code.map((e) => e.path), ['L/a.c']);
  assert.equal(s.skipped.video, 1);
  const photos = sortZip(await openZip(zip({ '1.jpg': 'a', '2.jpg': 'b' }), 'x.zip'));
  assert.equal(photos.files.length, 2);
});

test('xml: entities, attributes and nesting', () => {
  const x = parseXml('<?xml version="1.0"?><a k="1 &amp; 2"><b/><c>x &lt; y</c></a>');
  assert.equal(x.kids[0].tag, 'a');
  assert.deepEqual(x.kids[0].kids.map((k) => k.tag), ['b', 'c']);
});

const p = (text, pPr = '', rPr = '') => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const docx = (body) => zip({
  'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>`,
  'word/styles.xml': '<w:styles><w:style w:styleId="Heading1" w:type="paragraph"><w:name w:val="heading 1"/><w:rPr><w:sz w:val="32"/></w:rPr></w:style></w:styles>',
  'word/numbering.xml': '<w:numbering><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>',
});

test('word: headings become topics; definitions, lists, tables and code survive', async () => {
  const bold = '<w:b/>';
  const num = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>';
  const mono = '<w:rFonts w:ascii="Courier New"/>';
  const cell = (t) => `<w:tc>${p(t)}</w:tc>`;
  const { pages } = await readDocx(docx(
    p('Photosynthesis', '<w:pStyle w:val="Heading1"/>')
    + p('Chlorophyll', '', bold) + p('the green pigment that absorbs light energy.')
    + p('Photosynthesis is the process plants use to make food from light.')
    + p('How it happens: the steps in order')
    + p('Light is absorbed by the leaf.', num) + p('Water molecules are split apart.', num) + p('Sugar is built from carbon dioxide.', num)
    + `<w:tbl><w:tr>${cell('Stage')}${cell('Place')}</w:tr><w:tr>${cell('Light reactions')}${cell('Thylakoid')}</w:tr></w:tbl>`
    + p('glucose = make(light)', '', mono) + p('store(glucose)', '', mono)
    + p('Cell Respiration', '<w:pStyle w:val="Heading1"/>') + p('Respiration is the process that releases energy from sugar inside cells.')), 'x.docx');
  const d = analyzeDoc(pages, { name: 'Plants.docx' });
  assert.equal(d.title, 'Plants');
  assert.equal(d.pages, 0);
  assert.deepEqual(d.topics.map((t) => t.title), ['Photosynthesis', 'Cell Respiration']);
  const t = d.topics[0];
  assert.equal(t.pages, 'Plants.docx');
  assert.ok(t.terms.some((x) => x.term === 'Chlorophyll'));
  assert.equal(t.steps[0].items.length, 3);
  assert.match(t.body, /\| Light reactions \| Thylakoid \|/);
  assert.match(t.body, /```\nglucose = make\(light\)\nstore\(glucose\)\n```/);
  packFromDocs([d]);
});

const sp = (ph, lines) => `<p:sp><p:nvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:txBody>${lines.map((t) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;

test('powerpoint: slide order and slide titles', async () => {
  const slide = (title, lines) => `<p:sld><p:cSld><p:spTree>${sp('<p:ph type="title"/>', [title])}${sp('<p:ph idx="1"/>', lines)}${sp('<p:ph type="sldNum"/>', ['7'])}</p:spTree></p:cSld></p:sld>`;
  const { pages } = await readPptx(zip({
    'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="1" r:id="b"/><p:sldId id="2" r:id="a"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>',
    'ppt/_rels/presentation.xml.rels': rel({ a: 'slides/slide1.xml', b: 'slides/slide2.xml' }),
    'ppt/slides/slide1.xml': slide('Rocks', ['Igneous rock forms when melted rock cools and hardens.', 'Sedimentary rock forms from layers of sediment pressed together over time.']),
    'ppt/slides/slide2.xml': slide('the water cycle: an overview.', ['Evaporation is the process where liquid water turns into vapor.', 'Condensation is the process where vapor turns into droplets.']),
  }), 'x.pptx');
  const d = analyzeDoc(pages, { name: 'Earth.pptx' });
  assert.equal(d.slides, true);
  assert.deepEqual(d.topics.map((t) => t.title), ['the water cycle: an overview', 'Rocks']);
  assert.equal(d.topics[0].terms.length, 2);
  assert.doesNotMatch(d.topics[0].body, /7/);
});

test('code: one topic per folder, nothing to quiz, sorted after the notes', () => {
  const d = analyzeCode([
    { path: 'lab/02 Arrays/b.c', text: 'int b[2];\n' }, { path: 'lab/01 Ints/a.c', text: 'int a;\n```\n' }, { path: 'lab/01 Ints/bin.c', text: '\u0000\u0001' },
  ], { name: 'lab.zip' });
  assert.deepEqual(d.topics.map((t) => t.title), ['Code: 01 Ints', 'Code: 02 Arrays']);
  assert.equal(d.code, 2);
  assert.equal(d.topics[0].facts.length, 0);
  assert.equal(d.topics[0].body.match(/^```/gm).length, 2);
  const notes = analyzeDoc([{ n: 1, unpaged: true, lines: [{ text: 'A stack is a list where the last item added is the first one removed.', x: 72, x2: 500, top: 10, bottom: 20, size: 11, font: 'body' }] }], { name: 'z notes.docx' });
  const pack = packFromDocs([d, notes]);
  assert.equal(pack.topics[pack.topics.length - 1].title, 'Code: 02 Arrays');
});
