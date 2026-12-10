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
${notes.trim() || '(paste your notes here)'}
`;
}
