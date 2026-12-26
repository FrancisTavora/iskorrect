# Tweaks

**TL;DR:** type a plain request in the box above the tabs ("harder, 40 questions, only MC"). `js/tweaks.js` turns it into new `pack.settings` with no AI. Unknown text shows example requests instead of failing silently. Undo puts the last settings back.

## API

```js
import { parseTweak, describeSettings, EXAMPLES } from './js/tweaks.js';

const r = parseTweak('harder, skip chapter 3', pack /*, settings = pack.settings */);
// ok:    { ok: true,  settings, changes: ['Hard questions', 'Skipping Calvin cycle'], notes: [], unknown: [], summary: 'Got it: ...' }
// not:   { ok: false, settings (unchanged), changes: [], notes, unknown, summary: "Sorry, I didn't get that. Try one of these:", examples }
describeSettings(pack.settings, pack); // ['30 questions', 'Normal', 'Answers right away', 'Focus: Calvin cycle', ...]
```

`settings` in the result is already cleaned by `normalizeSettings()`. Partly understood requests apply what they can and name the rest in `unknown` and the summary.

## For other tabs

- Settings live in `pack.settings` (see PACK_FORMAT.md). After a tweak the reviewer re-renders, so a tab's `render(el, pack, ctx)` always gets the new settings.
- A `window` event `iskorrect:settings` fires with `detail = { packId, settings }` after every change.
- `saveSettings(ctx, pack, settings)` in `js/ui/tweakbox.js` saves settings with undo, if a tab wants its own controls.
- Phase 7 hook: `setTweakFallback(async (text, pack) => result | null)` in `js/ui/tweakbox.js`. It is called when the rules don't understand all of the text (fail, or leave parts in `unknown`). Phase 7 registers it in `js/ui/ai-settings.js` when on-device AI is on.

## What it understands

Several requests in one line work, split by commas, `;`, "and", "then", "plus", "also". A clause with no verb borrows the one before it: "skip chapter 3 and 4", "only tf and mc", "mock exam 20 tf, 10 mc".

| Request | Examples | Setting |
|---|---|---|
| More / fewer of a type | more true or false, more T/F, fewer MC, less tf | `types` weight up (to 3, then +2, max 10) or down (to 1, then 0.5) |
| Only some types | only multiple choice, MCQ only, just tf and mc | other types 0 |
| Turn a type off / on | no identification, no fill in the blanks, without ordering, add identification back | weight 0 / 1 |
| All types | mix all types, all question types | all 1 |
| What to ask about | only definitions, no lists, more trick questions, no facts, add facts back | `kinds` (see `ASK_ABOUT` in schema.js; a word that is in a topic title means the topic) |
| Choices | 5 choices, 3 options | `choices` (3 to 5) |
| Difficulty | harder, easier, hard mode, easy, normal difficulty, more challenging | `difficulty` (harder/easier move one step) |
| Count | 50 questions, fifty items, give me 40, 40, more questions (+10), fewer questions (−10) | `count` (1 to 500) |
| Type + count | give me 20 MC | `count` 20, only MC |
| Feedback | show answers at the end, exam mode, answers right away, instant feedback | `feedback` end / instant |
| Focus | focus on calvin, focus on chapter 2 and 4, drill the 3rd chapter, focus on stroma | `focus` (unhides those topics) |
| Clear focus | clear focus, no focus, stop focusing on quicksort | `focus` |
| Skip topics | skip chapter 3, skip ch. 2, skip chapters 2-3, skip respiration | `hidden` (also drops them from focus) |
| Only some topics | chapters 1-2 only, just calvin cycle, first chapter only | `hidden` = every other topic |
| Bring topics back | bring back chapter 3, unskip calvin | `hidden` |
| Mock exam format | mock exam 20 TF 10 MC, real exam has 30 MC and 10 TF | `mockFormat` |
| Mock like the real exam | mock exam like the real one, reset mock | `mockFormat` = [] |
| New questions | new questions, reshuffle, shuffle | `seed` + 1 |
| Tabs | hide flashcards, no essays, show flashcards | `hiddenTabs` |
| Show everything | show everything, show all | unhides tabs and topics, turns off types back on |
| Reset | reset, start over, default settings | `DEFAULT_SETTINGS` |

**Topics match loosely:** exact titles (even with "and" in them), partial words ("calvin", "merge"), typos ("calvn", "katipnan"), chapter numbers ("chapter 3", "ch 3", "3rd chapter", "last topic", ranges "2-4"), and finally topic content ("focus on stroma" finds the topic that defines stroma). A title like "Chapter 3: Cells" wins over the 3rd topic. A chapter that doesn't exist gets "There is no chapter 9 (this reviewer has 4 topics)."

**Typos:** words close to a known word are fixed first ("ture or flase", "mutliple", "identifcation", "hader", "flashcrds", "focsu"), but never a word that looks like one of the pack's own topic words.

**Guards:** it won't turn off every question type or skip every topic, and says so.

## Tests

`tests/tweaks.test.js`: 70+ phrases (typos and combos included) on all 3 samples, plus unknown text, stacking, undo-safe settings and engine round trips.
