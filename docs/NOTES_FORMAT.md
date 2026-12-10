# Notes format

**TL;DR:** paste normal notes and they work. A few optional labels make the reviewer better. Nothing here is required.

## What the generator reads

| You write | It becomes |
|---|---|
| `# Title` (one, at the top) | the reviewer's title |
| `## Heading` (the highest heading level used) | a topic |
| lower headings (`###`) | subheadings inside the topic |
| `Term: meaning`, `Term - meaning`, `Term = meaning`, `**Term** meaning` | a key term (flashcard, identification, MC, T/F) |
| a numbered list `1.` `2.` `3.` | a step-by-step walkthrough (ordering and "what comes next" questions). The line before it, if it ends with `:`, is its title |
| any other sentence (4+ words) | a fact (T/F and fill-in-the-blank) |

## Labels

Write the label at the start of a line. Case doesn't matter. `:` `-` or `—` after the label all work.

| Label | What it does |
|---|---|
| `TL;DR:` (or `Summary:`, `In short:`) | the topic's TL;DR |
| `Remember:` (or `Note:`, `Important:`, `Tip:`, `Key point:`) | "Remember for the exam" |
| `Edge:` (or `Edge case:`, `Exception:`) | "Every edge case" |
| `T: statement` / `F: statement` | a true or false trap. Add the reason after `\|` or `because` |
| `Q: question` then `A: answer` | your own question. With `a)` to `d)` options it is multiple choice; mark the right one with `*` or answer with the letter. `A: true` makes it true or false. Any other answer makes it identification (several accepted answers: `A: DNA \| deoxyribonucleic acid`) |
| `Why:` after a question | its explanation |
| `Classmate:` (or `Recalled:`, `CQ:`) | like `Q:`, but marked as recalled by classmates |
| `Essay: prompt` | an essay or problem prompt. Follow with `Model: answer` and `-` bullets for the "what to write for full points" checklist |
| `Exam: 20 TF 15 MC 5 identification 2 ordering` | the real exam format, used by the mock exam |
| `Focus: topic, other topic` | focus topics (matched loosely to headings) |
| `Subject:` (or `Course:`) | the subject |

Blank lines end a question or essay.

## Example

```
# Photosynthesis
Subject: General Biology 1
Exam: 15 true or false, 10 multiple choice
Focus: Calvin cycle

## Calvin cycle
TL;DR: The Calvin cycle uses ATP and NADPH to build sugar from CO2.
The Calvin cycle happens in the stroma of the chloroplast.
Stroma: the fluid that fills the chloroplast
Calvin cycle phases:
1. Carbon fixation
2. Reduction
3. Regeneration
F: The Calvin cycle only happens at night | It is light-independent, not dark-only.
Q: Where does the Calvin cycle happen?
a) Thylakoid
b) Stroma *
```

Full examples: `samples/*.md`.

## What it can't do well (no AI)

- It doesn't understand meaning, so false statements are made by swapping a term or a number. Some come out obviously false.
- Long paragraphs without labels only give facts, not terms or steps.
- It can't write TL;DRs. Without `TL;DR:` it uses the topic's first fact and marks it `tldrAuto`.
- Tables and images are ignored.
