// Checks the offline and install files: manifest, icons, and the service worker's file list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.js';

const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function walk(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

// Files the app needs to run: everything under js/ and css/, plus the shell and icons.
function appFiles() {
  return [
    'index.html',
    'manifest.webmanifest',
    ...walk('js').filter((f) => f.endsWith('.js')),
    ...walk('css').filter((f) => f.endsWith('.css')),
    ...walk('icons').filter((f) => f.endsWith('.png')),
  ].map((f) => f.split(/[\\/]/).join('/'));
}

test('manifest is valid JSON with installable icons', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.ok(m.start_url && m.scope);
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'), 'needs a 192px icon');
  assert.ok(sizes.includes('512x512'), 'needs a 512px icon');
  for (const i of m.icons) assert.ok(existsSync(join(ROOT, i.src)), `missing ${i.src}`);
});

test('service worker precaches every app file', () => {
  const sw = read('sw.js');
  for (const f of appFiles()) {
    assert.ok(sw.includes(`'${f}'`), `sw.js does not precache ${f}`);
  }
});

test('service worker precache list points only at files that exist', () => {
  const sw = read('sw.js');
  const list = [...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]).filter((p) => p !== './');
  assert.ok(list.length > 0);
  for (const p of list) assert.ok(existsSync(join(ROOT, p)), `precache entry missing: ${p}`);
});

test('index.html links the manifest and registers the service worker', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /navigator\.serviceWorker\.register\('sw\.js'\)/);
});

test('pages workflow runs tests before deploying', () => {
  const wf = read('.github/workflows/pages.yml');
  assert.match(wf, /npm test/);
  assert.match(wf, /needs: test/);
});

test('nothing is loaded from other sites, and no AI model is ever downloaded', () => {
  for (const f of [...appFiles(), 'sw.js'].filter((x) => /\.(js|html)$/.test(x))) {
    const src = read(f);
    assert.ok(!/web-?llm@|jsdelivr|unpkg|esm\.(?:run|sh)|huggingface/i.test(src), f + ' reaches another site');
    assert.ok(!/<script[^>]+src="https?:/i.test(src), f + ' loads a script from another site');
  }
});
