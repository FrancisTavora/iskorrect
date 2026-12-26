// Things you can do to a saved reviewer: the ⋯ menu, rename, exam date, delete.
import { store } from '../store.js';
import { packToJson, download, fileName } from '../share.js';
import { shareOne } from './library.js';
import { openMenu, openSheet } from './sheet.js';
import { h, toast } from './util.js';

const put = async (id, change) => {
  const p = store.get(id);
  if (!p) return;
  store.save(change(p));
  try { await store.flush(); } catch { /* app.js says so */ }
};

export function packMenu(pack, { onChange, onDelete, inside = false }) {
  const r = '#/r/' + encodeURIComponent(pack.id);
  openMenu(pack.title, [
    { icon: 'settings', text: 'Customize', note: 'Difficulty, question types, tabs', href: r + '/customize' },
    pack.topics.length > 1 && { icon: 'target', text: 'What the exam covers', note: 'Leave topics out of quizzes', href: '#/cover/' + encodeURIComponent(pack.id) },
    { icon: 'plus', text: 'Add more files', href: '#/add/' + encodeURIComponent(pack.id) },
    { icon: 'calendar', text: pack.exam?.date ? 'Change exam date' : 'Set exam date', run: () => dateSheet(pack, onChange) },
    { icon: 'practice', text: 'Rename', run: () => renameSheet(pack, onChange) },
    { icon: 'share', text: 'Share with classmates', run: () => shareOne(pack) },
    { icon: 'download', text: 'Save as a file', note: 'A backup, or to move to another device', run: () => download(fileName(pack), packToJson(pack)) },
    { icon: 'trash', text: 'Delete', danger: true, run: () => {
      if (!confirm('Delete "' + pack.title + '" and your progress in it from this device?')) return;
      store.remove(pack.id);
      toast('Deleted');
      (onDelete || onChange)();
    } },
  ]);
}

export function dateSheet(pack, onChange) {
  const input = h('input', { type: 'date', class: 'date', value: (pack.exam?.date || '').slice(0, 10), 'aria-label': 'Exam date' });
  const save = async (date) => {
    s.close();
    await put(pack.id, (p) => ({ ...p, exam: { ...(p.exam || { format: [] }), date } }));
    onChange();
  };
  const s = openSheet('When is your exam?', h('form', { onsubmit: (e) => { e.preventDefault(); save(input.value); } }, input,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, 'Save'),
      pack.exam?.date && h('button', { class: 'btn', type: 'button', onclick: () => save('') }, 'Remove date'))));
}

function renameSheet(pack, onChange) {
  const input = h('input', { type: 'text', value: pack.title, maxlength: 120, 'aria-label': 'Name' });
  const s = openSheet('Rename', h('form', { onsubmit: async (e) => {
    e.preventDefault();
    const title = input.value.trim();
    if (!title) return input.focus();
    s.close();
    await put(pack.id, (p) => ({ ...p, title }));
    onChange();
  } }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Save')));
  input.select();
}
