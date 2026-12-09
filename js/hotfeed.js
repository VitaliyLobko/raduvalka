// Картка гри для стрічки й спільне з грою; сама гра — у hot.js, вантажиться при відкритті (open… нижче)
// «🔥 Совпадёт?» для двох: рівень (💗 / 🔥 / 🌶️), 10 питань, «да / может / нет» кожен за себе.
// Другий бачить лише збіги: обидва «да» — «Обоим хочется», «да» + «может» — «Можно попробовать»; «нет» не видно нікому.
// Тексти питань — лише з сервера в шторці (у коді й у стрічці — ні), відповіді рахує сервер і після гри стирає
import { who, DATA } from './data.js';
import { h } from './ui.js';
import { HOT_LEVELS, MATCH } from './hotcard.js';
export const openHot = async (...a) => (await import('./hot.js')).openHot(...a);

const N = 10;
export const POLL = 3000;
export { HOT_LEVELS };
export const gen = () => (who().partner === 'она' ? 'её' : 'его');
export const qText = (t) => t || 'Вопрос из новой версии — обнови Радовалку';

// Дограні ігри, підсумок яких я вже бачив (останні 30)
const seenKey = () => `radovalka:hot-seen:${DATA.side}`;
function seenList() {
  try { return JSON.parse(localStorage.getItem(seenKey()) || '[]'); } catch { return []; }
}
export const sawEnd = (g) => !g.done || seenList().includes(g.id);
export function markSeen(g) {
  try { if (!seenList().includes(g.id)) localStorage.setItem(seenKey(), JSON.stringify([g.id, ...seenList()].slice(0, 30))); } catch { /* приватне вікно */ }
  document.dispatchEvent(new CustomEvent('radovalka:duel-seen'));
}

export const verdict = (hits) => (hits === 0 ? 'В этот раз мимо — попробуйте другие вопросы'
  : hits <= 2 ? 'Есть с чего начать 😉'
    : hits <= 5 ? 'Есть о чём помечтать вместе'
      : hits <= 8 ? 'Вы явно на одной волне' : 'Огонь! Хочется одного и того же');

// Картка в чаті — скромна: ні рівня, ні питань, лише чия черга чи скільки збіглося
export function hotCard(g, onOpen) {
  const hidden = g.done && !sawEnd(g);
  const turn = !g.done && !g.me;
  const state = g.done ? (hidden ? 'Ответы открылись' : `Совпало ${g.hits} из ${g.n}`) : turn ? 'Твоя очередь отвечать' : `Ждём ${gen()} ответы`;
  const go = hidden ? 'Посмотреть' : turn ? 'Ответить' : null;
  const dots = h('span', { class: 'same-dots', 'aria-hidden': 'true' }, ...Array.from({ length: g.n }, (_, i) => {
    const m = g.done && !hidden ? g.match[i] : -1;
    return h('i', { class: m > 0 ? 'is-hit' : '' }, m > 0 ? MATCH[m][0] : m === 0 ? '·' : '?');
  }));
  return h('button', {
    type: 'button', class: `duel-card same-card hot-card${turn ? ' is-turn' : ''}${g.done ? ' is-done' : ''}`, onclick: onOpen,
    'aria-label': `Вопросы только для вас двоих. ${state}`,
  },
  h('span', { class: 'duel-card-head' }, '🔥 Вопросы только для вас двоих'),
  dots,
  h('span', { class: 'duel-card-foot' }, h('span', { class: 'duel-card-state' }, state), go ? h('span', { class: 'duel-card-go' }, go) : null));
}
export const hotSig = (g) => JSON.stringify([g.me, g.theirDone, g.done, g.hits, sawEnd(g)]);
