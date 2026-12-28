# iskorrect v1 plan

**TL;DR:** 6 phases. Phase 1 (engine) and Phase 2 (app shell) start together. Phases 3, 4 and 5 run in parallel after that. Phase 6 (ship it) closes v1. On-device AI is Phase 7, after v1.

Read first, every phase: `PROJECT_SETUP.md`, `docs/DECISIONS.md`, this file.

## What exists today

- `js/schema.js`: pack format `iskorrect/1`, `normalizePack()` (cleans any pack, including chatbot JSON), `extractJson()`, default settings.
- `js/generator.js`: `notesToPack()` reads notes into topics, terms, facts, steps, traps, written Q&A, essays and exam format.
- Known gaps:
  - No questions are *generated* yet. Only the ones written in the notes (Q:/A:, T:/F:) exist.
  - No seeded shuffle, so "same notes, same reviewer" isn't true yet.
  - `normalizePack()` turns `order` questions into `mc` (bug).
  - Fill-in-the-blank has no home (see DECISIONS: it is an `id` question).
  - Leftover `t.cards` line in `generator.js`.
  - No tests, docs, HTML, CSS or UI.

## Shared rules (all phases)

- Static site, vanilla JS ES modules, no build step, no dependencies in the core app.
- Pure logic lives in `js/` with no DOM access, so Node can test it. UI lives in `js/ui/`.
- Tests: `node --test` or `npm test` (built-in runner, nothing to install). Test files are `tests/*.test.js`.
- Done means: tests pass, no console errors, 390px wide with no sideways scroll, light and dark mode both checked.
- Update `docs/DECISIONS.md` when you decide something.

---

## Phase 1: Core engine (Opus)

**Goal:** notes in, full reviewer out, always the same for the same notes and seed.

**Scope**
- Fix the gaps above in `schema.js` and `generator.js`.
- `js/rng.js`: seeded random (mulberry32) plus `shuffle(arr, seed)` and `pick`.
- `js/questions.js`: `buildQuestions(pack, settings)` makes T/F, MC, identification, fill-in-the-blank and ordering questions from terms, facts, steps and traps. Distractors come from the same topic first, then other topics. Difficulty changes distractor closeness and how much of a fact is blanked.
- `js/exam.js`: `buildMock(pack, settings)` matches `pack.exam.format` exactly. `buildFocusMock()` draws only from focus topics. `score(answers)` returns totals and a per-topic breakdown.
- `samples/`: 3 sample notes files (one science, one history, one math or CS) with expected packs as test fixtures.
- `docs/PACK_FORMAT.md` and `docs/NOTES_FORMAT.md`.

**Files:** `js/schema.js`, `js/generator.js`, `js/rng.js`, `js/questions.js`, `js/exam.js`, `tests/*.test.js`, `samples/*`, `docs/PACK_FORMAT.md`, `docs/NOTES_FORMAT.md`

**Done when:** each sample gives a pack with all 5 question types where the content allows it. The same notes and seed give the exact same pack and questions. A mock exam matches the requested format. Tests pass.

**Depends on:** nothing. Agree the function names above first so Phase 2 can call them.

## Phase 2: App shell, Library and Create (Sonnet)

**Goal:** you can open the app, paste notes, get a reviewer saved on your device, and reopen it later.

**Scope**
- `index.html`, `css/app.css` (light/dark with `prefers-color-scheme` plus a toggle, mobile first).
- `js/app.js`: hash router (`#/`, `#/new`, `#/r/<id>/<tab>`), tab bar that only shows modules the pack has content for.
- `js/store.js`: saves packs and progress to `localStorage` behind a small API (`list`, `get`, `save`, `remove`), so it can switch to IndexedDB later.
- Library screen: list, open, delete, import `.json`, export `.json`, share link (pack compressed into the URL hash with `CompressionStream`; fall back to file if too long).
- Create screen with 2 tabs: **Paste notes** (tier 1, no AI) and **Use a free chatbot** (tier 2: "Copy prompt" button, then a box to paste the JSON back, run through `normalizePack`).
- `js/prompt.js`: builds the tier 2 prompt from the reviewer method and the pack format.
- Empty module placeholders so Phases 3 to 5 only fill in their own files.

**Files:** `index.html`, `css/app.css`, `js/app.js`, `js/store.js`, `js/prompt.js`, `js/ui/library.js`, `js/ui/create.js`

**Done when:** paste a sample, see it in the Library, reload the page and it's still there. Export, then import gives the same pack. A share link opens the same reviewer in a private window. Copy prompt works on a phone.

**Depends on:** Phase 1 function names only. Can start at the same time as Phase 1, using `notesToPack()` as it is today.

## Phase 3: Study modules: Learn, Flashcards, Steps, Written, Classmates (Sonnet)

**Goal:** every non-quiz tab from the exam-reviewer skill works.

**Scope**
- **Learn:** Focus callout first, then per topic: TL;DR, full explanation, step demos (Back/Next), "Every edge case", "Remember for the exam", T/F traps (tap to reveal).
- **Flashcards:** terms as cards, filter by topic, got it / again, progress saved per pack.
- **Steps:** walkthroughs with Back/Next and a "predict the next step" mode.
- **Written:** essay and problem prompts, reveal model answer, "what to write for full points" checklist.
- **From classmates:** questions with `source: "classmate"`, labeled as reconstructed.

**Files:** `js/ui/learn.js`, `js/ui/flashcards.js`, `js/ui/steps.js`, `js/ui/written.js`, `js/ui/classmates.js`, additions to `css/app.css`

**Done when:** each tab works with all 3 samples, hides itself when the pack has nothing for it, and passes the 390px and light/dark check.

**Depends on:** Phase 2. Runs in parallel with Phases 4 and 5.

## Phase 4: Practice and mock exams (Sonnet)

**Goal:** quiz yourself like the real exam and learn from your mistakes.

**Scope**
- Question bank with settings: types, count, difficulty, answers right away or at the end.
- Mock exam (matches the real format) and focus-only mock, with an optional timer.
- Results: score, per-topic breakdown, "Review your mistakes" with the simple explanation and a "See it" visual (for example, the step list with the right step highlighted, or the term card).
- "New questions" reshuffles by bumping the seed.
- Saves attempt history per pack.

**Files:** `js/ui/practice.js`, `js/ui/results.js`, additions to `css/app.css`

**Done when:** a full mock from each sample can be taken and scored, the per-topic breakdown adds up, and both feedback modes work.

**Depends on:** Phases 1 and 2. Runs in parallel with Phases 3 and 5.

## Phase 5: Tweaks by just saying it (Opus)

**Goal:** a text box that understands plain requests with no AI.

**Scope**
- `js/tweaks.js`: `parseTweak(text, pack)` returns a list of settings changes plus a short "Got it: ..." summary, or `null` with example requests when it doesn't understand.
- Must handle at least: "more true or false", "only multiple choice", "no identification", "harder", "easier", "50 questions", "focus on photosynthesis", "skip chapter 3", "show answers at the end", "mock exam 20 TF 10 MC", "new questions", "hide flashcards", "show everything", "reset". Topic names match loosely (typos, partial words, chapter numbers).
- Several requests in one line ("harder, 40 questions, only MC").
- Small UI: a box on each reviewer with an undo button.
- Hook for Phase 7: when parsing fails and on-device AI is on, hand the text to it.

**Files:** `js/tweaks.js`, `js/ui/tweakbox.js`, `tests/tweaks.test.js`

**Done when:** at least 40 test phrases (including typos and combos) give the right settings, and unknown text shows examples instead of failing silently.

**Depends on:** Phase 1 (settings shape). The parser and tests can start right away. The UI box needs Phase 2.

## Phase 6: Ship it: PWA, offline, GitHub Pages, README (Haiku)

**Goal:** anyone can open the link, install it, and use it offline.

**Scope**
- `manifest.webmanifest`, icons, `sw.js` (cache all app files, versioned cache name).
- GitHub Pages deploy (from `main`, root folder) and a short checklist for switching the repo to public.
- `README.md`: what it is, how to use the 3 tiers, how to run locally (`python3 -m http.server`), how to run tests.
- Final pass over all screens: 390px, light/dark, no console errors, works in airplane mode after the first visit.

**Files:** `manifest.webmanifest`, `sw.js`, `icons/*`, `README.md`

**Done when:** Lighthouse says installable, the app loads offline, and the Pages URL works on a phone.

**Depends on:** Phases 2 to 5 merged.

## Phase 7 (after v1): Optional on-device AI (Opus): built, then removed in v1.8, see DECISIONS

**Goal:** tier 3. Free, private, always optional.

**Scope:** WebGPU check, opt-in download with a size warning, WebLLM loaded only when turned on (never in the default page load), adds TL;DRs, edge cases and traps to a pack (each result checked with `normalizePack`), and the Phase 5 fallback for tweaks it doesn't understand.

**Files:** `js/ai.js`, `js/ui/ai-settings.js`

**Depends on:** v1 shipped. Look up the current WebLLM version and small model options when this starts.

---

## Order at a glance

| Step | Phases (run together) | Model |
|---|---|---|
| 1 | Phase 1 Engine, Phase 2 Shell | Opus, Sonnet |
| 2 | Phase 3 Study modules, Phase 4 Practice, Phase 5 Tweaks | Sonnet, Sonnet, Opus |
| 3 | Phase 6 Ship it | Haiku |
| later | Phase 7 On-device AI | Opus |

To avoid merge conflicts between parallel phases: each phase owns its listed files. Shared files (`css/app.css`, `js/app.js`) only get additions in clearly marked sections.
