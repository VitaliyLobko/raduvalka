// «☀️ Карта дня» в чаті: своя — сорочкою, «Открыть» — лице й світлі слова Уейта; чужа приходить, лише коли відкрита
import { who } from './data.js';
import { h, toast } from './ui.js';
import { send } from './api.js';
import { faceEl, backEl, arcName } from './tarotart.js';
import { polinaSays } from './polina.js';

export function tdayCard(n) {
  const card = h('div', { class: 'duel-card tk-card tr-feed tr-day' });
  let busy = false;
  const open = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await send('tarot/today/open', 'POST');
      if (r?.tday) Object.assign(n, r.tday);
      paint();
    } catch { toast('Не открылось — нет связи'); } finally { busy = false; }
  };
  function paint() {
    const head = n.mine ? '☀️ Твоя карта дня' : `☀️ ${who().partner === 'она' ? 'Её' : 'Его'} карта дня`;
    const shut = n.mine && !n.opened;
    card.className = `duel-card tk-card tr-feed tr-day${shut ? ' is-turn' : ''}`;
    card.replaceChildren(...[
      h('div', { class: 'tk-card-top' }, h('span', { class: 'duel-card-head' }, head)),
      h('div', { class: 'tr-minis' }, n.opened ? faceEl(n.arc, 'is-mini') : backEl('is-mini')),
      n.opened ? h('p', { class: 'tk-status tr-day-text' }, h('b', {}, arcName(n.arc)), h('span', {}, n.text)) : polinaSays(h('p', { class: 'tk-status' }, n.mine ? 'Полина вытянула тебе карту дня' : 'Карта лежит рубашкой вверх')),
      shut ? h('div', { class: 'tk-actions' }, h('button', { type: 'button', class: 'duel-card-go', onclick: open }, '☀️ Открыть')) : null,
    ].filter(Boolean));
  }
  paint();
  return card;
}
