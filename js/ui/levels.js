// How well topics are known, drawn the same way everywhere.
import { LEVELS } from '../mastery.js';
import { h } from './util.js';

const ORDER = ['strong', 'ok', 'weak', 'new'];
export const levelPill = (level) => h('span', { class: 'lv lv-' + level }, LEVELS[level]);
const words = (n) => ORDER.filter((k) => n[k]).map((k) => n[k] + ' ' + LEVELS[k].toLowerCase());

export function levelBar(n) {
  return h('span', { class: 'lvbar', role: 'img', 'aria-label': 'Topics: ' + words(n).join(', ') }, ORDER.filter((k) => n[k]).map((k) => h('span', { class: 'lv-' + k, style: 'flex:' + n[k] })));
}
export const levelLegend = (n) => h('div', { class: 'lvlegend small', 'aria-hidden': 'true' }, ORDER.filter((k) => n[k]).map((k) => h('span', {}, h('i', { class: 'lv-' + k }), n[k] + ' ' + LEVELS[k].toLowerCase())));
