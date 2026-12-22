// Builds the "Copy prompt" text for tier 2: paste into any free chatbot,
// then paste its JSON reply back into iskorrect.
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

export function buildPrompt(notes = '', { subject = '' } = {}) {
  return `You are helping me build an exam reviewer for studying. Turn MY NOTES (at the end) into one JSON object in the "iskorrect/1" format.

How to write it (my reviewer method):
- Start every topic with a TL;DR anyone can understand, then a fuller explanation (body).
- Add key terms, facts, step-by-step walkthroughs (steps), "edgeCases" (every exception), "remember" (must-know for the exam) and true/false "traps" (statements that sound right but are wrong, with a short "why").
- Write questions of these types only: tf (answer true/false), mc (options array, answer = index of the correct option, starting at 0), id (identification or fill-in-the-blank, answer = array of accepted answers), order is not used.
- Give every question a short, simple "why". Spread questions across all topics. Use only facts from my notes; if my notes are thin, write fewer questions instead of inventing facts.
- If my notes mention an exam format (for example "20 TF 15 MC"), put it in exam.format. Put the topics my notes call important in "focus" (topic ids).
- Give each topic a short lowercase id and use that id in "topic" fields.
${subject ? `- Subject: ${subject}\n` : ''}
Reply with ONLY the JSON in one code block. No extra words. Use this shape (example):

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
