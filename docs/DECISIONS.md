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
- Tests use Node's built-in runner: `node --test` (finds `tests/*.test.js`). No test dependencies.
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

## Phase 1: core engine (2026-12-10)

- The UI imports everything from `js/engine.js`. API in `docs/ENGINE.md`.
- Generated questions are not stored in the pack. They are made from the pack each time, seeded by `settings.seed`. `pack.questions` only holds questions a person (or chatbot) wrote.
- Pack ids are content-based (hash of the notes), so the same notes give the same pack. Phase 2 can pass its own id.
- `order` questions are stored as `items` in the right order. The engine shows them as shuffled `options` with `answer` = option indexes in order.
- Fill-in-the-blank is an `id` question with `kind: 'fill'` and `_____` in the prompt. MC fill-ins also exist when the blank is a key term.
- Difficulty: easy = 3 options, far-off distractors, hints on typed answers, 4-step ordering; normal = 4 options, same-topic distractors; hard = closest-looking distractors, more of a fact blanked, full ordering lists.
- Typed answers forgive case, accents, "the" and 1 to 2 letter typos (not on numbers or answers under 5 letters). "Name (ABBR)" accepts the name or the abbreviation.
- Mock exams follow `settings.mockFormat`, else `pack.exam.format`, else `settings.count`. Types turned off for practice still count in a mock. If the notes can't fill a section, the mock reports it in `short` instead of repeating questions.
- The focus-only mock uses the same format, limited to focus topics. It throws "Pick focus topics first." when there are none.
- New note labels: `Focus:` (focus topics) and `Classmate:` / `Recalled:` / `CQ:` (classmate questions).
- `package.json` exists only for `"type": "module"` and `npm test`. Still no dependencies.

## Phase 4: practice and mock exams (2026-12-10)

- Practice tab flow: setup, quiz (one question at a time), results (`js/ui/results.js`). Pure helpers (attempt history, "See it" model) are in `js/attempts.js` so Node can test them.
- Setup choices (types, count, difficulty, feedback, timer) are a draft that starts from `pack.settings` and is not saved back, so Phase 5 tweaks stay in charge of settings. Only "New questions" writes to the pack (seed + 1).
- Mock and focus mock always show answers at the end. Timer is optional and finishes the quiz at 0.
- Attempt history lives in `progress.attempts` (newest first, max 30, totals only, no answers).
- "See it": steps list with the right step highlighted, the term card, the fact with the answer marked, or the trap/TL;DR text.

## Phase 5: tweaks (2026-12-10)

- `parseTweak(text, pack, settings?)` always returns an object: `ok: false` (with `examples`) instead of `null`, so the UI never has to guess. API in `docs/TWEAKS.md`.
- Tweaks change `pack.settings` and save the pack; the reviewer re-renders and fires `iskorrect:settings` on `window`. Tabs just read `pack.settings`.
- The tweak box sits above the tab bar on every reviewer (added to `js/ui/reviewer.js`), so it can bring back hidden tabs.
- Undo keeps up to 20 earlier settings per pack in memory for this visit only.
- "more X" sets that type's weight to 3 (then +2); "fewer X" to 1 (then 0.5). "chapter N" means the Nth topic unless a topic title starts with that number.
- "only <topics>" skips every other topic; "focus" only makes topics come up twice as often.
- When the rules don't understand, Phase 7's on-device AI can plug in through `setTweakFallback()`.

## Phase 6: ship it (2026-12-10)

- Offline: `sw.js` precaches the app shell and every `js/` and `css/` file, cache-first. The cache name is `VERSION` in `sw.js`; bump it when a cached file changes. `tests/pwa.test.js` fails if a file is missing from the list.
- Install: `manifest.webmanifest` with 192 and 512 PNG icons plus a maskable icon. Icons are generated, not hand-drawn.
- Deploy: `.github/workflows/pages.yml` runs `npm test` and deploys to GitHub Pages on push to `main`. Pages on a private repo needs a paid plan, so the repo must go public for free hosting.
- `npm test` is now `node --test` (no folder argument). The folder form failed on Node 22.

## Phase 7: on-device AI (2026-12-10)

**Removed in v1.8**, see below. Kept here for the record.

- WebLLM `0.2.89`, imported with dynamic `import()` from jsDelivr (pinned) only when the user turns AI on or uses it. No WebLLM code or request on a normal page load; `tests/ai.test.js` checks this.
- Models: Small = Llama 3.2 1B Instruct, Better = Llama 3.2 3B Instruct (q4f16 when the GPU has `shader-f16`, else q4f32). Chosen because they are in WebLLM's prebuilt list, low-resource, and good at short JSON.
- The model runs in a Web Worker (`js/ai-worker.js`). Engine is a single lazy instance in `js/ai.js`; switching models unloads the old one.
- Settings in `localStorage` `iskorrect:ai` = `{ enabled, model, ready }`. `ready` is the model id that finished downloading; the reviewer card and tweak fallback only appear when enabled and ready, and always use that downloaded model (never start a new download on their own).
- Enrich: one request per visible topic, JSON out, checked by `parseEnrichReply` then `normalizePack`. It only adds: a TL;DR is filled only when empty or auto-made; up to 3 new edge cases and 3 traps per topic per run (8 max per topic), duplicates dropped. "Undo AI" restores the pack from before the run (this visit only) but keeps tweaks made since.
- Tweak fallback: the model rewrites the request into commands the rule parser knows, then `parseTweak` applies them. The model never writes settings directly. The fallback is tried when the rules fail or only partly understood the text.
- Offline: `sw.js` caches the pinned WebLLM library in `iskorrect-ailib` (kept across VERSION bumps). Model files are cached by WebLLM itself; the service worker now only deletes its own old `iskorrect-*` caches so it never wipes a downloaded model.

## v1.2: real exams, tools, HTML reviewers (2026-12-17)

- Exams are a new part of the pack: `pack.exams[]`, each with problems (`items`) that have points, section, parts, options, figures, answer, solution and "see". Format in `docs/PACK_FORMAT.md`. Older packs just get `exams: []` and `tools: []`.
- Exam import has no AI. `js/examparse.js` reads text or positioned PDF lines (`js/pdflines.js`). Items must be numbered in order (1, 2, 3…) so numbered lists inside a problem are not mistaken for new problems; with a PDF, the item number must also sit at the usual item margin.
- PDFs are read with pdf.js 4.10.38 (legacy build), bundled in `vendor/pdfjs/` and precached, so import works offline. It loads only when a PDF is picked.
- Figures: the area between a "Figure N:" caption and the text above it is cut out at 2× and trimmed (tables: above, else below the caption). Text labels inside it are kept out of the problem text. Pictures are stored in the pack as data URLs, max 1000 px wide, PNG or JPEG, whichever is smaller. `normalizePack` drops any figure that is not a `data:image/...;base64` URL, so a shared pack can never load from the internet.
- Sub/superscripts from PDFs become `x_{6}` / `x^{2}`; `js/ui/rich.js` shows them. Rich text is built as DOM nodes, never innerHTML.
- iskorrect does not solve problems. Answers come from the answer key in the paper, from the user (Edit answer), or from a chatbot reply merged with `mergeReply()` (`answeredBy: 'key' | 'author' | 'ai'`). Chatbot answers show "From a chatbot. Check it against your notes."
- The exam prompt (`buildExamPrompt`) follows the exam-reviewer skill: compute and check with code, every step with real numbers, flag typos with the alternative answer, TL;DR lessons and traps. It can be sent for a range of problems; replies can be pasted one after another.
- Multiple-choice problems with an answer and no figure or parts are copied into Practice as `source: 'exam'` questions (`syncExamQuestions`).
- Scoring: choices are checked automatically; other problems use points the student gives themself. The percentage is over `gradedOver` when the exam has one. Marks live in `progress.examMarks[examId][n]`; timed sittings in `progress.examSitting`, history in `progress.examAttempts` (max 30).
- Tools (`js/tools/`) are ported from the CS 20 exam reviewer made with the skill: resistor, base, kmap, truthtable, flipflop, detector. `TOOL_IDS` in `js/schema.js` is the allow-list. A pack lists its tools with presets in `pack.tools`; a problem's `see: { tool, input }` opens one inline.
- HTML reviewers are stored apart from packs (`iskorrect:html` index, `iskorrect:html:<id>` bodies) and shown in an iframe with `sandbox="allow-scripts allow-modals allow-popups allow-forms"` and no `allow-same-origin`, so they can't read iskorrect's data.
- The real CS 20 exam PDFs are not committed (the repo is public and they are the department's papers). Tests use made-up exams in the same layout.

## v1.3: any PDF, any size, and what's covered (2026-12-22)

- One input for everything. "Paste notes" and "Import an exam" are gone; `analyzeDoc()` / `analyzeText()` in `js/docparse.js` decide between lessons, exam or both ("mixed": problem sections such as "Exercises" become an exam). The student can override it per file.
- Real course files drove the rules: animated decks (168 pages for about 8 topics), decks whose titles are drawn as shapes with no text behind them, print-to-PDF slides with missing body text, prose handouts, and problem reviewers with worked answers at the back. Those files are not in the repo (it is public); tests use made-up pages in the same layouts.
- Better a short clean reviewer than a long junk one: a sentence becomes a fact, and a definition a key term, only if it makes sense alone (`goodFact`, `goodTerm`). "=" never makes a key term from a PDF, because it is nearly always a formula. Everything else still shows in Learn.
- Picture reading: Tesseract.js 7.0.0 (`vendor/tesseract/`, SIMD LSTM core plus `4.0.0_best_int` English data, about 7 MB). Only pages with little or no text go through it (`needsOcr`). It is not precached; `sw.js` keeps it in its own cache, `iskorrect-ocr-<version>`, from first use and across VERSION bumps. Low-confidence words are dropped, which is what keeps photos from turning into noise.
- Memory: pdf.js reads the file in 256 KB pieces from disk (`PDFDataRangeTransport`), pages are cleaned up after reading, one canvas is reused, and at most 120 figures are cut per exam. Measured: 1,200 pages, 198 MB, about 11 MB of JS heap.
- Packs moved from localStorage (5 MB in total) to IndexedDB. `store` keeps its synchronous API with a memory copy; `await store.ready()` before use, `await store.flush()` to know a save worked. Old packs move over on first load, and the old key is removed only after the new write commits. Without IndexedDB it falls back to localStorage. HTML reviewers and progress stay in localStorage.
- Topics have an optional `pages` ("Sorting.pdf, slides 40–72"), so students can go back to the source. Files are ordered by the numbers in their names, which is what makes ranges work.
- What's covered (`js/coverage.js`): the announcement is read with rules, no AI. A range takes everything between its two ends in the material's order. What was understood, and anything not found, is always shown. The result is `settings.hidden` (the same as the "skip" tweak) plus the text in `pack.coverage`, so it can be undone. A screenshot dropped with the study files that looks like a post is used as coverage.
- Quizzes on huge packs use a seeded share of each topic's notes (`MAX_NOTES`), so making one stays quick; "New questions" brings a different share.

## v1.4: more file types (2026-12-26)

- Chosen from what is really in the professors' Drive folder: mostly PDFs, then ZIPs of labs and examples, C and Java code, a few Word handouts, videos. PowerPoint was added because it costs little once ZIP and XML reading exist.
- No new library: `js/docfiles.js` reads ZIP (with the browser's `DecompressionStream`), `.docx` and `.pptx` itself. Only the parts needed are read, so a big folder download does not have to fit in memory. `js/ui/readfile.js` is the one place that turns a picked file into something the Create screen uses.
- Word and PowerPoint become the same page and line shape as PDFs, plus what the file already knows: `line.role` (`title` on a slide, `heading` with `level` in Word), `line.code`, `line.para` (never joined), `page.unpaged` (no page numbers).
- Code is shown in Learn only. A line of a program means little on a quiz card, and questions made from code comments were out of context.
- In a ZIP, program input and output files, build files and pictures beside code or notes (sprites, screenshots) are left out. A ZIP of only pictures is read as photos of notes.
- Not read: video and audio, `.doc`/`.ppt`, Xournal++ (`.xopp`). Each says so in plain words.

## v1.5: easier to use (2026-12-26)

- One idea per screen, and one yellow button for the next thing to do. Home and each reviewer's Overview start with that "next" card; `nextStep()` in `js/mastery.js` decides it: continue a quiz, running timed exam, past exam (when there are no lessons), first quiz, fix 3 or more mistakes, weakest topic, untried topics, another quick quiz, mock exam.
- Navigation: a top bar with back, and in a reviewer a bottom bar with Overview plus at most 4 tabs. Other tabs are tiles on the Overview. Old links (`#/r/<id>/learn` and so on) still work. `#/r/<id>` now opens the Overview, not the first tab.
- The tweak box moved from the top of every tab to `#/r/<id>/customize`. The ⋯ menu holds everything you do to a reviewer (customize, coverage, add files, date, rename, share, file, delete).
- New reviewer shows only the file button at first. Name, exam date, coverage and the make button appear once something was added. Files stay there if you leave the screen by accident. Reviewer files (.json, scripted .html) picked there open right away.
- Quizzes are routes (`#/r/<id>/quiz`) and are saved in `progress.session` with their questions, so reloads, app updates and changed settings can't break one halfway. Only one unfinished quiz per reviewer. Time counts only while the quiz is on screen.
- What the student knows lives in progress, never in the pack, so sharing a reviewer never shares it: `progress.topics` (last 12 answers per topic), `progress.missed` (up to 80 questions; one right answer removes it), `progress.quizzes`. Scores from before v1.5 are used until a topic has its own answers.
- Levels: strong is 80% or more over at least 4 answers, weak is under 60%. Shown as words, not one "readiness" number, because that would promise more than quizzes can tell.
- "I don't know" counts as wrong. Questions never reached count for nothing. A typed answer that means the same can be counted right by the student.
- Look: yellow pad paper and ballpen blue. Gabarito (OFL, 33 KB, `fonts/`) for headings, system font for text, icons drawn in `js/ui/icons.js`. Colors are variables at the top of `css/app.css`.
- `sw.js` now fetches with `cache: 'reload'` when installing, so an update can't mix old files from the browser's own cache with new ones.

## v1.6: better questions, more to steer (2026-12-26)

- Checked by reading questions made from 18 real course files (slides, handouts, labs, past exams) against the source. The files stay out of this public repo; tests use made-up notes.
- Fewer, correct questions beat more. A thin deck gives a short quiz. Nothing is asked when the notes cannot tell a wrong choice from a right one.
- Two facts that differ by one opposite word ("at most its parent", "at least its parent") are each right only under their own heading, so neither is asked.
- True or false statements are made false with an opposite (first/last, positive/negative) before a swapped idea, and a set keeps true and false about even.
- New settings `kinds` and `choices` have defaults that change nothing for saved reviewers.
- Known limits: slides with two columns side by side can still mix their text, formulas in pictures are not asked, and a mistake in the notes is repeated in the question.

## v1.7: as good as a hand-made reviewer (2026-12-27)

- Checked by making reviewers from the same course files as four reviewers made by hand, and comparing coverage, question types, answers, tools, cards and formulas. One of the four was held back until the rules were done; what it showed was then fixed too. None of that material is in this public repo.
- The app can now solve problems of standard methods itself (`js/solve/`). `skills.js` finds which methods the lessons teach; `methods.js` computes every step; `core.js` holds textbook basics and formulas. Quizzes, tools and answers share the same computed steps, so they cannot disagree. This replaces "iskorrect does not solve problems" from v1.2, but only for these methods. Problems typed in a past exam are still not solved.
- Nothing in `js/solve/` comes from one teacher. Numbers are random, prompts spell out the rules they use (pivot, ties, bit order), and things classes disagree on are left out.
- Wrong choices are the results of real mistakes (the other child, a flipped sign, the wrong variable). Anything equal to the right answer, also as a Boolean function, is dropped.
- Two settings for `kinds`: `solve` and `core`.
- Text from files is judged harder: no statement about the page or the class, no half sentences, no names that say nothing, one entry per term over all files, and a sentence that starts with "Output is ..." gets its topic in front.
- Slides that build up: a line that appears later, indented under an earlier one, stays under that one. Before this, the meaning of one term could land on another.
- PDFs printed with several slides on a sheet are cut apart (`findSheet`, `cutSheet` in `js/pdflines.js`).
- Coverage: a file's chapter name (`topic.unit`) counts. Chapter names win over file numbers, because files are often numbered differently from the announcement; a name after the number ("Chapter 6 (Roots)") is used when the numbers do not already contain it.
- The announcement's exam format sets the mock exam.
- Still better by hand: essays with model answers, hints about one teacher, classmates' questions, and pictures for theory. The copy-a-prompt way can add those.

## v1.8: works for anyone with the link (2026-12-28)

- On-device AI is gone (`js/ai.js`, `js/ai-worker.js`, `js/ui/ai-settings.js`, the WebLLM cache). Bro's rule: someone who gets the link must be able to use it right away. On start, `js/app.js` deletes a model downloaded by an older version, once. Reviewers and scores are not touched.
- The chatbot prompt stays as a plain "Optional" link in New and in Exams, never a main button.
- A new version that arrives while the app is open is shown on the Home screen by reloading there. Other screens are left alone, so nothing being typed is lost.
- `index.html` has a link preview (for Messenger and the like), and says "update your browser" instead of a blank page on browsers without lookbehind or `structuredClone` (Safari before 16.4).
- `normalizeSettings()` takes a list or a Set of topic ids. Custom quiz and Mock exam passed a list, which threw as soon as a topic was skipped or left out of the coverage.

## v1.9: Java, circuit analysis, and cleaner slides (2026-12-28)

Found by remaking two more real exams. One set of files was held back until the rules were done.

- **Two columns on a slide.** Pages of a paper were split already, slides were not, so two lists or a program and its notes were read across. A slide is split when the rows on both sides do not share baselines, or both sides are lists, or one side is code. Labels of a drawing are never a column. Tables stay tables.
- **Bullets that are only drawn.** Many PDFs have no bullet character in the text. A line starts its own point when its first word would still have fit on the line above, or when it is another "Term: meaning".
- **What the exam covers.** "Coverage: Inheritance" now takes the whole file "Lecture09-Inheritance-modified.pdf", not only the topic with that exact name.
- **Stories.** "A pet has a name and an age" is about a sample program. A slide with such a line gives no facts or terms.
- **"Can be" claims are not twisted.** "Queues can be built from lists" says nothing about other things, so swapping a word does not make it false.
- **New methods with computed answers:** Java (casting, overriding, super, abstract and final, interfaces, access, ArrayList and HashMap, threads), JavaFX basics, analysis of sequential circuits, Bairstow, resistors, pattern detectors. Slides full of formulas or code now give questions too.
- **Code under a question** is its own field, so it is shown as code and the question stays readable.
