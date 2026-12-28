# Engine API

**TL;DR:** `import { ... } from './js/engine.js'`. Pure functions, no DOM, same input gives the same output.

| Function | Takes | Returns |
|---|---|---|
| `notesToPack(text, opts?)` | notes text; `opts.title`, `opts.id`, `opts.now` | a clean pack. Throws `Error` with a friendly message if the notes are empty |
| `normalizePack(raw, opts?)` | any pack-like object or JSON text (chatbot reply) | a clean pack. Throws on hopeless input |
| `normalizeSettings(raw, topicIds?)` | settings from a tweak or the UI | clamped settings |
| `questionPool(pack, settings?)` | pack, settings (default `pack.settings`) | every question the pack can give (the question bank) |
| `buildQuestions(pack, settings?)` | | a practice set: `settings.count` questions, mixed types by weight, spread across topics, focus topics twice as often |
| `buildMock(pack, settings?)` | | `{ kind, format, seed, sections: [{ type, label, count, questions }], questions, short }`. Matches `settings.mockFormat`, else `pack.exam.format`, else `settings.count` split across types. `short` lists types the notes couldn't fill: `[{ type, wanted, got }]` |
| `buildFocusMock(pack, settings?)` | | same shape, `kind: 'focus'`, only focus topics. Throws `'Pick focus topics first.'` if there are none |
| `mockFormat(pack, settings?)` | | the format a mock will follow |
| `checkAnswer(question, response)` | tf: `true`/`false`; mc: option index; id: typed text; order: option indexes in the student's order | `true` / `false`. Typed answers forgive case, accents, "the" and 1–2 letter typos (not numbers or short answers) |
| `orderCorrectCount(question, response)` | | how many positions are right (partial feedback) |
| `answerText(question)` | | the right answer as text |
| `score(questions, answers, pack?)` | `answers`: `{ [questionId]: response }` or a `Map` | `{ correct, total, answered, percent, byTopic: [{ topic, title, correct, total, percent }], byType, results, mistakes }` |
| `makeRng(...parts)`, `shuffle(arr, seedOrRng)`, `pick(arr, seedOrRng, n?)`, `hashString(s)` | | seeded random helpers |
| `extractJson(text)`, `slug(text)`, `uid(prefix)` | | helpers |

Constants: `FORMAT`, `QUESTION_TYPES` (`{ tf, mc, id, order }` with labels), `DEFAULT_SETTINGS`.

Question and pack shapes: [PACK_FORMAT.md](PACK_FORMAT.md). Notes syntax: [NOTES_FORMAT.md](NOTES_FORMAT.md).

## Typical UI flow

```js
import { notesToPack, buildQuestions, buildMock, checkAnswer, score } from './js/engine.js';

const pack = notesToPack(textarea.value);            // Create screen
const set = buildQuestions(pack);                    // Practice
const ok = checkAnswer(set[0], userResponse);        // instant feedback
const mock = buildMock(pack);                        // Mock exam
const result = score(mock.questions, answers, pack); // Results
const fresh = buildQuestions(pack, { ...pack.settings, seed: pack.settings.seed + 1 }); // New questions
```

## Question quality

`js/quality.js` decides what is worth asking, for every path that has no AI.

- Text from a file (topics with `pages`) must pass `strictFact` / `strictTerm`; typed notes pass the gentler `soundFact` / `soundTerm`. This runs when questions are made, so reviewers saved earlier improve too.
- `conceptsOf` finds the ideas of a reviewer (terms, topic names, phrases several notes share). Blanks and wrong choices come only from these.
- A wrong choice is dropped when the notes say nearly the same thing of it (`alsoTrue`), when it is the wider kind of the answer, or when its running time is unknown or equal.
- `listsOf` and `tablesOf` read lists and tables from `topic.body`; nothing new is stored in the pack.
- `tier` on a question: 0 strong, 1 normal, 2 plain. Stronger ones are picked first. One note gives at most two questions per set, so a set can be shorter than `count`.

`js/ui/options.js`: `optionsPanel(state, { pack, bot, onChange })` and `applyOptions(pack, state)`. `js/prompt.js`: `buildPrompt(notes, { subject, settings, only, style, lang })`.

## Solving (`js/solve/`)

- `skillsFor(topics)` gives the methods the lessons teach: `[{ skill, topic, input }]`. A skill needs its name in a title, a sub-heading, or 4 times in one lesson.
- `solveQuestions(found, rngFor, { hard })` makes problems with computed answers (`kind: 'solve'`), `coreQuestions(found)` the textbook basics (`kind: 'core'`). `formulasFor(found)`, `cardsFor(topics)` and `toolsFor(topics)` fill the formula sheet, the cards and the Tools tab.
- To add a method: a function in `methods.js` that returns `{ frames }`, an `ask` and one `S(...)` line in `skills.js`, basics and formulas in `core.js`, and a tool in `js/tools/tracers.js` when no tool shows it yet (also in `TOOL_IDS` and `TOOL_HELP`).
- A skill may have no tool (`tool: null`). A question may carry `code`, a program shown under the prompt; `prompt` stays plain text.
- `java.js` holds the rules of Java used for its questions (casts, which method runs, constructors, access, lists, threads). When you change one, run the made-up programs through `javac` and `java` and compare: 527 of them matched when it was written.

## Tests

`npm test` or `node --test` (Node 20+, nothing to install). After an intended change to the generator, refresh the sample fixtures with `node tests/update-fixtures.mjs` and check the diff.
