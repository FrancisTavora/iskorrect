// Builds the "Copy prompt" text for tier 2: paste into any free chatbot,
// then paste its JSON reply back into iskorrect.
import { normalizeSettings, ASK_ABOUT } from './schema.js';

const EXAMPLE = {
  format: 'iskorrect/1',
  title: 'Photosynthesis quiz',
  subject: 'Biology',
  exam: { date: '', format: [{ type: 'tf', count: 10 }, { type: 'mc', count: 10 }] },
  focus: ['light-reactions'],
  topics: [
    {
      id: 'light-reactions',
      title: 'Light reactions',
      tldr: 'Plants turn sunlight into stored chemical energy.',
      body: 'Longer explanation in plain words.',
      terms: [{ term: 'Chlorophyll', def: 'The green pigment that absorbs light.' }],
      facts: ['Light reactions happen in the thylakoid membranes.'],
      steps: [{ title: 'Order of events', items: ['Light hits chlorophyll', 'Water is split', 'ATP is made'] }],
      edgeCases: ['Without light, the Calvin cycle soon stops.'],
      remember: ['Oxygen comes from water, not CO2.'],
      traps: [{ statement: 'Oxygen released comes from CO2.', answer: false, why: 'It comes from splitting water.' }],
    },
  ],
  questions: [
    { type: 'tf', topic: 'light-reactions', prompt: 'Chlorophyll absorbs green light best.', answer: false, why: 'It reflects green.' },
    { type: 'mc', topic: 'light-reactions', prompt: 'Where do light reactions happen?', options: ['Thylakoid', 'Nucleus', 'Cell wall', 'Vacuole'], answer: 0, why: 'Thylakoid membranes hold the pigments.' },
    { type: 'id', topic: 'light-reactions', prompt: 'The green pigment in plants is called ____.', answer: ['chlorophyll'], why: '' },
  ],
  essays: [{ prompt: 'Explain how light becomes chemical energy.', model: 'Model answer...', checklist: ['Names chlorophyll', 'Mentions ATP'], topic: 'light-reactions' }],
};

const TYPE_ASK = { tf: 'tf (true or false)', mc: 'mc (multiple choice)', id: 'id (identification or fill in the blank)' };
const LEVEL = {
  easy: 'Easy: ask directly what a term means or what a fact says, in the words of the notes.',
  normal: 'Medium: mix direct recall with questions that make me apply the idea to a small new case.',
  hard: 'Hard, like a strict professor: apply ideas to new cases, compare similar ideas, trace steps or code with real values, and test the exceptions.',
};
const STYLE = {
  simple: 'Explain like I am 12: short sentences, everyday words, one comparison from daily life per topic. Then give the exact wording a professor expects.',
  normal: '',
  full: 'Explain in depth: why it works, a full worked example with real values, and how it connects to the other topics.',
};

// opts: subject; settings (count, difficulty, types, kinds, choices, as in
// DEFAULT_SETTINGS); only (topics to cover, in the student's words);
// style (simple | normal | full); lang (en | taglish).
export function buildPrompt(notes = '', { subject = '', settings = {}, only = '', style = 'normal', lang = 'en' } = {}) {
  const s = normalizeSettings(settings);
  const types = Object.keys(TYPE_ASK).filter((t) => s.types[t] > 0);
  const use = types.length ? types : Object.keys(TYPE_ASK);
  const extra = use.filter((t) => s.types[t] > 1);
  const kinds = Object.keys(ASK_ABOUT);
  const off = kinds.filter((k) => !(s.kinds[k] > 0));
  const more = kinds.filter((k) => s.kinds[k] > 1);
  const names = (ks) => ks.map((k) => ASK_ABOUT[k].toLowerCase()).join(', ');
  return `You are helping me build an exam reviewer. Turn MY NOTES (at the end, or in the files I attached) into one JSON object in the "iskorrect/1" format.

Lessons ("topics"):
- One topic per real concept in the notes, in the order the notes teach them. Skip title slides, course codes, objectives, references and "practice at home" pages.
- "tldr": one sentence anyone understands. "body": the full explanation in plain words, with the formulas, code or tables that matter.
- "terms": key terms with a definition that would fit only that term. "facts": complete sentences that make sense alone, with no "this", "it" or "the figure above".
- "steps": every procedure or algorithm, one action per step. "edgeCases": the exceptions. "remember": what is most likely on the exam. "traps": statements that sound right but are wrong, with a short "why".
${STYLE[style] ? '- ' + STYLE[style] + '\n' : ''}${lang === 'taglish' ? '- Write tldr, body and every "why" in natural Taglish, the way a Filipino classmate would explain it. Keep terms, definitions, questions and options in English, because the exam is in English.\n' : ''}
Questions ("questions"):
- Write about ${s.count}, spread over all topics. Types: ${use.map((t) => TYPE_ASK[t]).join(', ')}.${extra.length ? ' Most of them ' + extra.join(' and ') + '.' : ''} Do not use any other type.
- ${LEVEL[s.difficulty]}
- Test the subject, never the document: nothing about page numbers, who wrote it, or what an example happened to be named.
- mc: ${s.choices || 4} options, one clearly right, "answer" = its index from 0. Wrong options must be real mistakes students make, of the same kind and about the same length as the right one. No "all of the above" and no joke options. Put the right one in a different place each time.
- tf: about half true, half false. A false one is wrong in one meaningful detail, not a trick of wording.
- id: only one answer can be right. "answer" lists every accepted spelling, short name and symbol.
- "why": say why the answer is right and, for mc, why the most tempting wrong option is wrong.
${more.length ? '- Ask more about: ' + names(more) + '.\n' : ''}${off.length ? '- Do not ask about: ' + names(off) + '.\n' : ''}
Rules:
- Use only what is in my notes. If they are thin, write fewer questions instead of inventing facts. If the notes have a mistake, use the correct version and say so in "why".
- Before you reply, solve every question yourself and fix any whose answer does not match.
- Give each topic a short lowercase id and use it in every "topic" field.
- If my notes mention an exam format (for example "20 TF 15 MC"), put it in exam.format. Put the topics they call important in "focus" (topic ids).
${subject ? '- Subject: ' + subject + '\n' : ''}${only.trim() ? '- Cover only this: ' + only.trim() + '\n' : ''}
Reply with ONLY the JSON in one code block, nothing before or after it. Use this shape (the content is only an example):

${JSON.stringify(EXAMPLE, null, 1)}

MY NOTES:
${notes.trim() || '(in the file I attached. If there is no file, ask me to paste my notes here.)'}
`;
}

// Tier 2 for exams: a prompt that asks any chatbot to solve exam problems the
// way the exam-reviewer method does, and reply with JSON iskorrect can merge.
const TOOL_HELP = {
  resistor: 'resistor: input is a string like "100 | (100 + 100|100)" (+ series, | parallel)',
  base: 'base: input { "num": "15203", "from": 6, "to": 5 }',
  kmap: 'kmap: input { "vars": 4, "ones": "2 3 5 7", "dcs": "10 11" }',
  truthtable: 'truthtable: input is a Boolean expression string like "AB\' + A\'C"',
  flipflop: 'flipflop: input { "cfg": [{"t":"JK","a":"1","b":"1"},{"t":"D","a":"Q2\'"},{"t":"JK","a":"Q2","b":"Q1"}], "start": "111", "n": 3 } (flip-flops Q2, Q1, Q0; t is D, JK or T)',
  sort: 'sort: input { "algo": "insertion", "list": "29 10 14 37" } (algo is insertion, selection, bubble, merge, quick, heap, counting or radix)',
  heap: 'heap: input { "kind": "max", "op": "build", "list": "4 10 3 5 1", "extra": "" } (op is build, insert each, insert or delete; extra = values to insert, or how many times to delete)',
  hash: 'hash: input { "way": "chain", "keys": "15 22 8", "m": 7 } (way is chain, linear, quadratic or double)',
  graph: 'graph: input { "algo": "dijkstra", "edges": "A B 4\\nA C 1", "source": "A" } (algo is bfs, dfs, kruskal, prim or dijkstra)',
  roots: 'roots: input { "method": "newton", "f": "x^2 - 3", "a": "2", "b": "", "c": "", "n": "5" } (method is bisection, falsepos, fixed, newton, secant or muller)',
  numeric: 'numeric: input { "method": "trapezoid", "f": "x^2 + 1", "a": "0", "b": "2", "h": "0.1", "n": "1" } (method is diff, euler, trapezoid, simpson13 or simpson38)',
  states: 'states: input { "rows": "a b c 0 0\\nb d e 0 1" } (state, next for 0, next for 1, output for 0, output for 1)',
  design: 'design: input { "type": "JK", "next": "00 01 01 10 10 11 11 00" } (next state of flip-flops A B for ABx = 000 to 111)',
  blocks: 'blocks: input { "vars": "A B C", "ones": "1 3 5 6", "via": "A" } (decoder and multiplexer versions of one output; via = the variable on the data inputs)',
  detector: 'detector: input { "pattern": "10011", "overlap": true, "mealy": false, "input": "100110011" }',
};

export function examText(exam, from = 1, to = Infinity) {
  const lines = [`EXAM: ${exam.name}${exam.meta ? ' (' + exam.meta + ')' : ''}`];
  let section = null;
  for (const it of exam.items) {
    if (it.n < from || it.n > to) continue;
    if (it.section && it.section !== section) { section = it.section; lines.push('', `== ${section} ==`); const s = exam.sections.find((x) => x.title === section); if (s && s.instructions) lines.push(s.instructions); }
    lines.push('', `#${it.n}${it.points ? ` [${it.points} pts]` : ''} ${it.prompt}`);
    for (const f of it.figures) lines.push(`(${f.caption || 'figure'}: see the attached exam PDF)`);
    it.parts.forEach((p) => lines.push(`(${p.label})${p.points ? ` [${p.points} pts]` : ''} ${p.prompt}`));
    it.options.forEach((o, k) => lines.push(`${'ABCDEFGH'[k]}. ${o}`));
    if (it.answer) lines.push(`(answer key says: ${it.answer})`);
  }
  return lines.join('\n');
}

export function buildExamPrompt(pack, exam, { from = 1, to = Infinity, lessons = true } = {}) {
  const shape = {
    answers: [{ exam: exam.name, n: 1, answer: 'B', solution: '1. First step with the real numbers…\n2. …\n**So the answer is B.**', see: { tool: 'flipflop', input: { cfg: [{ t: 'JK', a: '1', b: '1' }, { t: 'D', a: "Q2'" }, { t: 'JK', a: 'Q2', b: 'Q1' }], start: '111', n: 3 } }, topic: 'Flip-flops' }],
  };
  if (lessons) {
    shape.topics = [{ id: 'flip-flops', title: 'Flip-flops', tldr: 'Explained so a kid gets it.', body: 'The real rules, in the professor\'s notation. One idea per line.', terms: [{ term: 'JK flip-flop', def: '…' }], steps: [{ title: 'How to trace a circuit', items: ['…', '…'] }], edgeCases: ['…'], remember: ['…'], traps: [{ statement: '…', answer: false, why: '…' }] }];
    shape.questions = [{ type: 'mc', topic: 'flip-flops', prompt: '…', options: ['…', '…', '…', '…'], answer: 0, why: '…' }, { type: 'tf', topic: 'flip-flops', prompt: '…', answer: true, why: '…' }];
    shape.tools = [{ tool: 'flipflop', presets: [{ label: `${exam.name} #1`, input: '(same shape as "see" input)' }] }];
  }
  const range = to === Infinity || to >= exam.items.length ? (from > 1 ? `problems #${from} to the end` : 'every problem') : `problems #${from} to #${to}`;
  return `You are helping me study for an exam. Solve ${range} of the exam below, then reply with ONE JSON object for my reviewer app (iskorrect).

How to solve (my reviewer method):
- Get every answer right. If you can run code, compute and check every number with code. Never guess.
- "solution": step by step, slow, every intermediate value with real numbers (no "…" or placeholders). Show where each number comes from. One step per line, numbered "1. 2. 3.".
- You can use **bold**, tables written as | a | b | rows (great for truth tables and state tables), and x_{sub} / x^{sup}.
- "answer": the final answer only. For multiple choice give the letter (if none of the choices is right and the exam allows it, give "E: <correct answer>"). For problems with parts, give each part: "(a) … (b) …".
- If a problem is ambiguous or has a typo, say so in the solution and give the alternative answer too.
- If a figure is needed and you can't see it (no PDF attached), say what you assumed.
- "see" (optional): open one of my app's interactive tools on this problem, choose from: ${Object.values(TOOL_HELP).join('; ')}. Or "see": "a short text or table". Leave it out if nothing fits.
- "topic": a short topic name for the problem.
${lessons ? `- Also teach every topic the exam covers in "topics": a TL;DR anyone understands with zero background, then the real rules, step lists, every edge case, "remember for the exam" points, and true/false traps. Add key terms (they become flashcards) and 3 to 6 practice "questions" per topic (types: tf, mc with answer = option index from 0, id with answer = list of accepted answers). Put tools the exam needs in "tools" with the exam's own examples as presets.\n` : ''}- If you run out of space, stop after a complete problem, end with the word CONTINUE, and I will ask for the rest. Each reply must be valid JSON on its own.

Reply with ONLY the JSON in one code block, shaped like this:

${JSON.stringify(shape, null, 1)}

${examText(exam, from, to)}
`;
}
