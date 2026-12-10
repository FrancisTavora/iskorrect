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

## Tests

`npm test` or `node --test` (Node 20+, nothing to install). After an intended change to the generator, refresh the sample fixtures with `node tests/update-fixtures.mjs` and check the diff.
