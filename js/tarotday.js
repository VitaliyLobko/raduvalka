// «☀️ Карта дня» в чаті: своя — сорочкою, «Открыть» — лице, суть карти й порада (у вікні — ще й питання дня); чужа — лише суть,
// приходить, лише коли відкрита.
// Першого за день відкриття — вікно на весь екран: Поліна з картою, тап перевертає
import { who } from './data.js';
import { h, toast } from './ui.js';
import { send } from './api.js';
import { faceEl, backEl, arcName, zoomable } from './tarotart.js';
import { polinaSays, polinaLine } from './polina.js';

// Репліка карти дня — стала на добу (за датою), щоб картка в чаті не міняла слова
const daySeed = (date) => [...String(date || '')].reduce((s, c) => s + c.charCodeAt(0), 0);
const openDay = async (n) => {
  const r = await send('tarot/today/open', 'POST');
  if (r?.tday) Object.assign(n, r.tday);
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
};
// Порада й питання — лише своєї карти (старий воркер їх не дає)
const opened = (n, ask = false) => h('div', { class: 'tk-status tr-day-text' }, h('b', {}, arcName(n.arc)), h('span', {}, n.text),
  n.mine && n.tip ? h('p', { class: 'tr-day-tip' }, h('i', {}, 'Совет: '), n.tip) : '',
  ask && n.mine && n.ask ? h('p', { class: 'tr-day-ask' }, h('i', {}, 'Вопрос дня: '), n.ask) : '');

export function tdayCard(n) {
  const card = h('div', { class: 'duel-card tk-card tr-feed tr-day' });
  let busy = false;
  const open = async () => {
    if (busy) return;
    busy = true;
    try { await openDay(n); paint(); } catch { toast('Не открылось — нет связи'); } finally { busy = false; }
  };
  function paint() {
    const head = n.mine ? '☀️ Твоя карта дня' : `☀️ ${who().partner === 'она' ? 'Её' : 'Его'} карта дня`;
    const shut = n.mine && !n.opened;
    card.className = `duel-card tk-card tr-feed tr-day${shut ? ' is-turn' : ''}`;
    card.replaceChildren(...[
      h('div', { class: 'tk-card-top' }, h('span', { class: 'duel-card-head' }, head)),
      h('div', { class: 'tr-minis' }, n.opened ? zoomable(faceEl(n.arc, 'is-mini'), n.arc, n.text) : backEl('is-mini')),
      n.opened ? opened(n) : polinaSays(h('p', { class: 'tk-status' }, n.mine ? polinaLine('day', daySeed(n.date)) : 'Карта лежит рубашкой вверх')),
      shut ? h('div', { class: 'tk-actions' }, h('button', { type: 'button', class: 'duel-card-go', onclick: open }, '☀️ Открыть')) : null,
    ].filter(Boolean));
  }
  paint();
  return card;
}

// Вікно першого за день відкриття: Поліна, велика сорочка; тап — перевернути (відкрити на сервері), ✕ — потім, із чату
export async function tdayPop(n) {
  const { gameSheet } = await import('./games.js');
  const sh = gameSheet({ icon: '☀️', title: 'Карта дня', cls: 'tk-sheet tr-sheet tr-day-pop' });
  let busy = false;
  const slot = h('div', { class: 'tr-day-big' });
  const tip = h('p', { class: 'tr-hint' }, 'Тапни по карте, чтобы перевернуть');
  const done = h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: () => sh.close() }, 'Нормально 👌');
  async function flip() {
    if (busy || n.opened) return;
    busy = true;
    try { await openDay(n); paint(); } catch { toast('Не открылось — нет связи'); } finally { busy = false; }
  }
  function paint() {
    // Відкрита — трохи менша: під нею ще порада й питання дня, а все має влізти в екран
    slot.classList.toggle('is-open', !!n.opened);
    slot.replaceChildren(n.opened ? zoomable(faceEl(n.arc), n.arc, n.text) : h('div', {
      class: 'tr-day-flip', role: 'button', tabindex: '0', 'aria-label': 'Перевернуть карту', onclick: flip,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } },
    }, backEl('is-glow')));
    if (n.opened) tip.replaceWith(opened(n, true), h('p', { class: 'tr-hint' }, 'Нажми на карту, чтобы рассмотреть'));
  }
  sh.body.append(polinaSays(h('p', { class: 'tr-sub' }, polinaLine('day', daySeed(n.date)))), slot, tip, done);
  paint();
}
