// Service worker: makes the app work offline after the first visit.
// Cache-first for the app's own files. Bump VERSION whenever any cached file changes.
// The list must include every file the app loads; tests/pwa.test.js checks that.
const VERSION = 'iskorrect-v1.7.1';
const CACHE = VERSION;
// Phase 7: the WebLLM library (pinned version, from the CDN) is kept here after the
// user turns on-device AI on, so AI also works offline. Survives VERSION bumps.
// Model files are cached by WebLLM itself (its own caches, never deleted here).
const AI_LIB = 'iskorrect-ailib';
// The picture reader (vendor/tesseract/, about 7 MB) is kept here the first time
// it is needed, so installing the app stays small. Rename when those files change.
const OCR = 'iskorrect-ocr-7.0.0';
const AI_CDN = 'https://cdn.jsdelivr.net/npm/';

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/ai-worker.js',
  'js/ai.js',
  'js/app.js',
  'js/attempts.js',
  'js/engine.js',
  'js/exam.js',
  'js/generator.js',
  'js/prompt.js',
  'js/quality.js',
  'js/questions.js',
  'js/rng.js',
  'js/schema.js',
  'js/share.js',
  'js/store.js',
  'js/tweaks.js',
  'js/coverage.js',
  'js/docparse.js',
  'js/solve/core.js',
  'js/solve/java.js',
  'js/solve/methods.js',
  'js/solve/skills.js',
  'js/tools/parts.js',
  'js/tools/tracers.js',
  'js/ui/demo.js',
  'js/ui/cover.js',
  'js/ui/ocr.js',
  'js/ui/ai-settings.js',
  'js/ui/classmates.js',
  'js/ui/create.js',
  'js/ui/flashcards.js',
  'js/ui/learn.js',
  'js/ui/library.js',
  'js/ui/options.js',
  'js/ui/practice.js',
  'js/ui/results.js',
  'js/ui/reviewer.js',
  'js/ui/steps.js',
  'js/ui/tweakbox.js',
  'js/ui/util.js',
  'js/ui/written.js',
  'js/mastery.js',
  'js/ui/chrome.js',
  'js/ui/icons.js',
  'js/ui/levels.js',
  'js/ui/manage.js',
  'js/ui/overview.js',
  'js/ui/quizstart.js',
  'js/ui/settings.js',
  'js/ui/sheet.js',
  'fonts/gabarito.woff2',
  'samples/biology-photosynthesis.pack.json',
  'js/exampack.js',
  'js/examparse.js',
  'js/pdflines.js',
  'js/docfiles.js',
  'js/ui/readfile.js',
  'js/tools/draw.js',
  'js/tools/index.js',
  'js/tools/logic.js',
  'js/ui/exams.js',
  'js/ui/htmlpack.js',
  'js/ui/pdfimport.js',
  'js/ui/rich.js',
  'js/ui/tools.js',
  'vendor/pdfjs/pdf.min.mjs',
  'vendor/pdfjs/pdf.worker.min.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => // 'reload': skip the browser's own cache, or an update could mix old and new files
    cache.addAll(ASSETS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('iskorrect-') && k !== CACHE && k !== AI_LIB && k !== OCR).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.url.startsWith(AI_CDN)) { // on-device AI library: cache-first, versions are pinned
    event.respondWith(caches.open(AI_LIB).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  if (url.origin !== self.location.origin) return; // never intercept other sites
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(url.pathname.includes('/vendor/tesseract/') ? OCR : CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        // Offline page navigation: fall back to the app shell.
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    }),
  );
});
