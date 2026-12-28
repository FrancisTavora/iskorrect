# Pack format (`iskorrect/1`)

**TL;DR:** a reviewer is one JSON object, the "pack". It holds topics (with terms, facts, steps and traps), questions written by a person, essays, the exam format and settings. Quiz questions are *not* stored: the engine makes them from the pack every time, seeded, so they are always the same until you change the seed.

Any pack, including one a chatbot wrote, goes through `normalizePack()` before use. It fills in missing fields, fixes common shapes and drops anything broken, so the UI can trust every field below.

## Pack

```json
{
  "format": "iskorrect/1",
  "id": "p-1x9k2ab",
  "title": "Photosynthesis and Cellular Respiration",
  "subject": "General Biology 1",
  "description": "",
  "created": "2026-12-10T00:00:00.000Z",
  "updated": "2026-12-10T00:00:00.000Z",
  "exam": { "date": "", "format": [{ "type": "tf", "count": 15 }, { "type": "mc", "count": 10 }] },
  "focus": ["calvin-cycle"],
  "topics": [ ...Topic ],
  "questions": [ ...Question ],
  "essays": [ ...Essay ],
  "notes": "the original notes, if any",
  "settings": { ...Settings }
}
```

- `id`: content-based (a hash of the notes, or of the topics), so the same notes give the same id. Pass `opts.id` to `notesToPack()` to choose your own.
- `exam.format`: the real exam's sections in order. `type` is one of `tf`, `mc`, `id`, `order`. Fill-in-the-blank counts as `id`.
- `coverage` (optional): what the professor said the exam covers. The topics outside it are in `settings.hidden`.
- `focus`: topic ids to drill first. The Learn tab shows them in the "Focus" callout.

## Topic

```json
{
  "id": "calvin-cycle",
  "title": "Calvin cycle",
  "tldr": "The Calvin cycle uses ATP and NADPH to build sugar from CO2.",
  "tldrAuto": false,
  "body": "Full explanation, one paragraph or bullet per line. Lines starting with '### ' are subheadings.",
  "terms": [{ "term": "Stroma", "def": "the fluid that fills the chloroplast around the thylakoids" }],
  "facts": ["The Calvin cycle happens in the stroma of the chloroplast."],
  "steps": [{ "title": "Calvin cycle phases", "items": ["Carbon fixation ...", "Reduction ...", "Regeneration ..."] }],
  "edgeCases": ["..."],
  "remember": ["..."],
  "traps": [{ "statement": "The Calvin cycle only happens at night", "answer": false, "why": "It is light-independent, not dark-only." }]
}
```

- `pages` (optional): where the topic came from, for example `"Sorting.pdf, slides 40–72"`.
- `unit` (optional): the chapter the file says it belongs to, for example `"Chapter 7: Rocks"`. Used to match what an exam covers.
- `tldrAuto: true` means the generator guessed the TL;DR from the first fact, so the UI can mark it.
- `steps`: each list has at least 2 items, in the right order.

## Question (written by a person or a chatbot)

| type | fields |
|---|---|
| `tf` | `answer`: `true` / `false` |
| `mc` | `options`: strings, `answer`: index of the right option |
| `id` | `answer`: list of accepted answers (`["DNA", "deoxyribonucleic acid"]`) |
| `order` | `items`: the right order (shown shuffled) |

Every question also has `id`, `topic` (topic id), `prompt`, `why` and `source`: `author` (from the notes), `classmate` (recalled by classmates, show it as reconstructed) or `ai`.

`normalizePack()` also accepts these chatbot shapes: `question` for `prompt`, `explanation` for `why`, an mc `answer` given as a letter (`"b"`) or the option text, and an `order` question given as `options` plus `answer` (indexes or texts in the right order).

## Essay

```json
{ "prompt": "Compare photosynthesis and respiration.", "model": "Model answer...", "checklist": ["Name the organelle for each"], "topic": "overview" }
```

## Settings

```json
{
  "types": { "tf": 1, "mc": 1, "id": 1, "order": 1 },
  "difficulty": "normal",
  "count": 30,
  "feedback": "instant",
  "focus": [],
  "hidden": [],
  "hiddenTabs": [],
  "mockFormat": [],
  "seed": 1
}
```

- `types`: weights from 0 to 10. 0 turns a type off for practice. 2 asks for twice as many.
- `kinds`: weights for what is asked about: `term`, `fact`, `list`, `steps`, `trap`, `solve` (computed problems), `core` (textbook basics). 0 leaves it out, 3 asks more. Missing means 1.
- `choices`: options in a multiple choice question, 3, 4 or 5. 0 follows the difficulty.
- `difficulty`: `easy` (3 options, far-off distractors, hints on typed answers, short ordering lists), `normal`, or `hard` (closest-looking distractors, more of a fact blanked, full ordering lists).
- `focus`: topic ids that show up twice as often. Empty means use `pack.focus`.
- `hidden`: topic ids left out of quizzes.
- `mockFormat`: overrides `exam.format` for mocks (for the tweak "mock exam 20 TF 10 MC").
- `seed`: bump it for new questions ("New questions" button).

Use `normalizeSettings()` after changing settings; it clamps every value.

## Questions the engine makes

`questionPool()`, `buildQuestions()` and `buildMock()` return questions in this shape (ready to show):

```json
{
  "id": "g-0k3j9xa",
  "topic": "calvin-cycle",
  "type": "mc",
  "kind": "term",
  "prompt": "Which term matches this? the fluid that fills the chloroplast around the thylakoids",
  "options": ["RuBisCO", "Stroma", "G3P", "Thylakoid"],
  "answer": 1,
  "hint": "",
  "why": "Stroma: the fluid that fills the chloroplast around the thylakoids",
  "ref": { "kind": "term", "topic": "calvin-cycle", "term": "Stroma" },
  "src": "term:calvin-cycle:0",
  "source": "generated"
}
```

- `type` decides the input. `order` questions have `options` (shuffled), `items` (right order) and `answer` (option indexes in the right order). `id` questions have `answer` as a list of accepted answers.
- `kind` says where it came from: `term`, `def`, `fact`, `fill` (fill-in-the-blank: the prompt has `_____`), `trap`, `steps`, `next-step`, `solve`, `core`, `authored`.
- `hint`: only on easy typed answers, for example `Starts with "S", 6 letters`.
- `why`: the simple explanation for "Review your mistakes".
- `see` (on `solve` questions): `{ tool, input }`, the tool that shows the answer step by step.
- `ref`: what to draw for "See it": `{kind: 'term', term}`, `{kind: 'fact', fact}`, `{kind: 'trap', trap: index}`, `{kind: 'steps', list: index, from, to, highlight?}`, `{kind: 'question', question: id}`. All have `topic`.
- `source`: `generated`, or the authored question's `author` / `classmate` / `ai`.

## Exam (`pack.exams[]`)

```json
{
  "id": "cs-20-exam-3",
  "name": "CS 20 Exam 3",
  "meta": "14 problems · 170 points · graded over 100",
  "points": 170,
  "gradedOver": 100,
  "minutes": 0,
  "instructions": ["This exam has 14 problems…"],
  "sections": [{ "title": "Latches and Flip-flops", "instructions": "For Items 1-6, write the capital letter…" }],
  "items": [{
    "n": 1,
    "points": 5,
    "section": "Latches and Flip-flops",
    "topic": "latches-and-flip-flops",
    "prompt": "A synchronous sequential circuit… J_{1} = CLK…",
    "parts": [{ "label": "a", "points": 4, "prompt": "Truth table showing…" }],
    "options": ["111, 000, 110", "000, 110, 000", "000, 110, 001", "000, 111, 001"],
    "answer": "C",
    "answerIndex": 2,
    "solution": "1. Start at 111.\n2. …\n| Edge | Before | After |\n|---|---|---|\n| 1 | 111 | 000 |",
    "see": { "tool": "flipflop", "input": { "cfg": [{ "t": "JK", "a": "1", "b": "1" }, { "t": "D", "a": "Q2'" }, { "t": "JK", "a": "Q2", "b": "Q1" }], "start": "111", "n": 3 } },
    "figures": [{ "src": "data:image/png;base64,…", "caption": "Figure 1: Three flip-flop components" }],
    "source": "exam",
    "answeredBy": "ai"
  }]
}
```

- `answer`: text. For choices, a letter (`"B"`, or `"E: 010"` when none of the choices is right). `answerIndex` is worked out from it (-1 when unknown or not one of the options).
- `solution` and `prompt` are rich text: lines, `1.` and `-` lists, `| a | b |` tables, `**bold**`, `x_{sub}`, `x^{sup}`.
- `see`: `{ "tool": id, "input": … }` opens a tool, or `{ "text": "…" }`.
- `figures[].src` must be a `data:image/(png|jpeg|webp|gif);base64,` URL, anything else is dropped.
- `answeredBy`: `key` (found in the paper), `author` (typed by the user), `ai` (from a chatbot), or empty.

## Tools (`pack.tools[]`)

```json
[{ "tool": "kmap", "title": "", "presets": [{ "label": "Exam 2 #7", "input": { "vars": 4, "ones": "2 3 5 7", "dcs": "10 11 12 13 14 15" } }] }]
```

Tool ids and their inputs: `resistor` (string like `"100 | (100 + 100|100)"`), `base` (`{ num, from, to }`), `kmap` (`{ vars, ones, dcs }`), `truthtable` (expression string), `flipflop` (`{ cfg: [{ t, a, b }×3], start, n }`), `detector` (`{ pattern, overlap, mealy, input }`).
