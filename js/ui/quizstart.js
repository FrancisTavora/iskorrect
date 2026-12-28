// Starts quizzes. A quiz is saved as it goes (progress.session) and runs at
// #/r/<id>/quiz, so leaving, reloading or closing the phone never loses it.
import { store } from '../store.js';
import { nextStep, quickQuiz, missedOf, newSession, sessionOf } from '../mastery.js';
import { shuffle } from '../engine.js';
import { toast } from './util.js';

// When storage is full the quiz still runs, it just can't be resumed later.
const memory = new Map();

export function getSession(id) { return memory.get(id) || sessionOf(store.getProgress(id)); }
export function putSession(id, session) {
  memory.delete(id);
  const p = store.getProgress(id);
  if (session) p.session = session; else delete p.session;
  try { store.setProgress(id, p); } catch { if (session) memory.set(id, session); }
}

const link = (id, tab) => '#/r/' + encodeURIComponent(id) + (tab ? '/' + tab : '');

export function begin(pack, opts) {
  const old = getSession(pack.id);
  if (old && Object.keys(old.answers).length && !confirm('You have an unfinished quiz. Start a new one instead?')) return false;
  if (!opts.questions.length) { toast('Not enough notes to make questions with these settings. Turn on more question types in Customize.'); return false; }
  putSession(pack.id, newSession(opts));
  if (location.hash === link(pack.id, 'quiz')) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = link(pack.id, 'quiz');
  return true;
}

const turnOf = (p) => (p.quizzes ?? (p.attempts || []).length);
const feedback = (pack) => (pack.settings.feedback === 'end' ? 'end' : 'instant');

export function startQuick(pack, topic = null) {
  const p = store.getProgress(pack.id);
  const t = topic && pack.topics.find((x) => x.id === topic);
  return begin(pack, { mode: t ? 'topic' : 'quick', title: t ? t.title : '', questions: quickQuiz(pack, p, { topic, turn: turnOf(p) }), feedback: feedback(pack) });
}
export function startMissed(pack) {
  const p = store.getProgress(pack.id);
  return begin(pack, { mode: 'missed', questions: shuffle(missedOf(pack, p), pack.id + turnOf(p)).slice(0, 20), feedback: 'instant' });
}

// The words and the action for the "do this next" card.
export function nextAction(pack, progress) {
  const n = nextStep(pack, progress);
  const go = (tab) => () => { location.hash = link(pack.id, tab); };
  switch (n.kind) {
    case 'resume': return { title: 'Continue your quiz', text: n.done + ' of ' + n.total + ' answered', button: 'Continue', run: go('quiz') };
    case 'sitting': return { title: 'Your timed exam is running', text: 'Go back before time runs out.', button: 'Go to exam', run: go('exams') };
    case 'exam': return { title: 'Answer the past exam', text: 'Try each problem, then check the answer.', button: 'Open exam', run: go('exams') };
    case 'learn': return { title: 'Read your notes', text: '', button: 'Start reading', run: go('learn') };
    case 'first': return { title: 'Take a quick quiz', text: 'A short one, to find out what you already know.', button: 'Start', run: () => startQuick(pack) };
    case 'missed': return { title: 'Fix your mistakes', text: n.count + ' questions you got wrong before.', button: 'Fix them', run: () => startMissed(pack) };
    case 'topic': return { title: 'Work on ' + n.title, text: 'This is your weakest topic.', button: 'Quiz me on it', run: () => startQuick(pack, n.topic) };
    case 'new': return { title: 'Try something new', text: n.count === 1 ? '1 topic you haven’t tried yet.' : n.count + ' topics you haven’t tried yet.', button: 'Quick quiz', run: () => startQuick(pack) };
    case 'quick': return { title: 'Keep going', text: 'You’re getting there. One more short quiz.', button: 'Quick quiz', run: () => startQuick(pack) };
    default: return { title: 'Try a mock exam', text: 'Every topic is strong. Test it for real.', button: 'Mock exam', run: go('mock') };
  }
}
