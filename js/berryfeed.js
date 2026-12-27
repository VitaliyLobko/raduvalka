// Картка гри для стрічки й спільне з грою; сама гра — у berry.js, вантажиться при відкритті (open… нижче)
// «🍓 Клубничка»: вікторина 18+ на двох. Рівень (💗 / 🔥 / 🌶️), 10 питань, 4 варіанти, на кожне 30 секунд.
// Питання приходять з сервера по одному, час рахує сервер; згорнув застосунок — питання згоріло.
// Рахунок і правильні відповіді відкриваються, коли відповіли обоє; переможець загадує желание на зустріч
import { who, DATA } from './data.js';
import { h, cap } from './ui.js';
export const openBerry = async (...a) => (await import('./berry.js')).openBerry(...a);

export const POLL = 3000;
export const BERRY_LEVELS = [
  ['soft', '💗', 'Нежно', 'Поцелуи, ласки и немного науки'],
  ['hot', '🔥', 'Горячо', 'Посмелее: тело, желание, удовольствие'],
  ['fire', '🌶️', 'Огонь', 'Самые откровенные вопросы'],
];
export const LETTERS = ['А', 'Б', 'В', 'Г'];
export const gen = () => (who().partner === 'она' ? 'её' : 'его');
export const them = () => cap(who().partner);

// Дограні ігри, рахунок яких я вже бачив (останні 30)
const seenKey = () => `radovalka:berry-seen:${DATA.side}`;
function seenList() {
  try { return JSON.parse(localStorage.getItem(seenKey()) || '[]'); } catch { return []; }
}
export const sawEnd = (g) => !g.done || seenList().includes(g.id);
export function markSeen(g) {
  try { if (!seenList().includes(g.id)) localStorage.setItem(seenKey(), JSON.stringify([g.id, ...seenList()].slice(0, 30))); } catch { /* приватне вікно */ }
  document.dispatchEvent(new CustomEvent('radovalka:duel-seen'));
}

// Картка в чаті — скромна: ні рівня, ні питань, лише поступ чи рахунок
export function berryCard(g, onOpen) {
  const hidden = g.done && !sawEnd(g);
  const turn = !g.done && g.me < g.n;
  const state = g.done ? (hidden ? 'Счёт открылся' : g.tie ? `Ничья ${g.score.me} : ${g.score.them}` : `Счёт ${g.score.me} : ${g.score.them}`)
    : turn ? (g.me ? `Отвечено ${g.me} из ${g.n}` : 'Твоя очередь отвечать') : `Ждём ${gen()} ответы`;
  const go = hidden ? 'Посмотреть' : turn ? (g.me ? 'Продолжить' : 'Ответить') : null;
  const dots = h('span', { class: 'same-dots', 'aria-hidden': 'true' }, ...Array.from({ length: g.n }, (_, i) => h('i', { class: i < g.me ? 'is-hit' : '' }, i < g.me ? '🍓' : '?')));
  return h('button', {
    type: 'button', class: `duel-card same-card berry-card${turn ? ' is-turn' : ''}${g.done ? ' is-done' : ''}`, onclick: onOpen,
    'aria-label': `Клубничка: кто знает больше. ${state}`,
  },
  h('span', { class: 'duel-card-head' }, '🍓 Клубничка: кто знает больше'),
  g.done ? null : dots,
  h('span', { class: 'duel-card-foot' }, h('span', { class: 'duel-card-state' }, state), go ? h('span', { class: 'duel-card-go' }, go) : null));
}
export const berrySig = (g) => JSON.stringify([g.me, g.them, g.done, g.score, sawEnd(g)]);
