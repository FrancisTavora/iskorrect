# Decisions

Every decision about iskorrect, newest last. Read before building. Add a line when something is decided.

## Product (from PROJECT_SETUP.md, 2026-12-09)

- iskorrect is a free reviewer app: paste notes, get an interactive reviewer. Works for any subject.
- Static web app: HTML, CSS, vanilla JS, no build step. Works offline as a PWA. Hosted free on GitHub Pages.
- No backend, no accounts. Nothing leaves the device unless the user shares it.
- Never require a paid API or an account for the core app.
- A reviewer is a shareable JSON "pack". Format id: `iskorrect/1`.
- Each tab is a module that only shows when the pack has content for it.
- Same notes and same seed always give the same reviewer. A new seed reshuffles on purpose.
- 3 tiers: (1) rule-based generator, the default; (2) "Copy prompt" for any free chatbot, then paste JSON back; (3) optional on-device AI through WebGPU.
- Plain-language tweaks work without AI. On-device AI is only a fallback when it is turned on.
- Every change is tested: no JS errors, 390px with no sideways scroll, light and dark mode.

## v1 plan (2026-12-10)

- v1 is built in 6 phases, see `docs/PLAN.md`. On-device AI (Phase 7) comes after v1.
- Pure logic in `js/` has no DOM access, so it can be tested in Node. UI code lives in `js/ui/`.
- Tests use Node's built-in runner: `node --test tests/`. No test dependencies.
- Seeded random uses mulberry32 in `js/rng.js`.
- Question types in a pack: `tf`, `mc`, `id`, `order`. Fill-in-the-blank is an `id` question whose prompt has a blank. `order` stays its own type (fixes the current bug that turns it into `mc`).
- Storage: `localStorage` behind `js/store.js`, so it can move to IndexedDB later without touching the UI.
- Share link: pack compressed into the URL hash. Falls back to a file when the link is too long.
- Routing: hash routes (`#/`, `#/new`, `#/r/<id>/<tab>`), so GitHub Pages needs no server config.

## Phase 2: app shell (2026-12-10)

- Tab modules are files `js/ui/<tab>.js` exporting `id, label, icon, hasContent(pack), render(el, pack, ctx)`. `js/ui/reviewer.js` lists them; later phases only replace the placeholder files.
- Share link format: `#/s/z<base64url(deflate-raw JSON)>`. The pack id and updated time are left out, and opening a link always imports a new copy. Over 6000 characters falls back to a file download.
- Import (file, link, pasted chatbot reply) always gets a new id, so it never overwrites an existing reviewer.
- Engine call site: `makePackFromNotes()` in `js/ui/create.js` is the only place the UI calls `notesToPack()`.
