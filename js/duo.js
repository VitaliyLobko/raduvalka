// «🧩 Собираем вместе?»: другий кличе до свого пазла — картка «Собирать / Позже». Кожен поклик — один раз,
// лише свіжий (15 хв); сам пазл вантажиться тільки з «Собирать»
import { DATA } from './data.js';
import { h } from './ui.js';
import { sfx } from './sound.js';

const SEEN = 'radovalka:duo-seen';
const FRESH = 15 * 60e3;
let card = null;
const close = () => { card?.remove(); card = null; };

// Приходить із boot і з кожного pulse: { id, by, inv } або null (зібрали чи поклику нема)
export function duoArrived(duo) {
  DATA.duo = duo || null;
  if (!duo) { close(); return; }
  if (duo.by === DATA.side || Date.now() - duo.inv > FRESH) return;
  let seen = 0;
  try { seen = Number(localStorage.getItem(SEEN)) || 0; } catch { /* приватне вікно */ }
  if (duo.inv <= seen) return;
  try { localStorage.setItem(SEEN, String(duo.inv)); } catch { /* приватне вікно */ }
  // Уже в пазлі (покликали вдруге) — картка зайва
  if (document.querySelector('.sp-view')) return;
  invite(duo);
}

function invite(duo) {
  close();
  const she = DATA.side === 'vin';
  const go = async () => {
    close();
    (await import('./surprise.js')).joinDuo(duo);
  };
  card = h('div', { class: 'bell-card duo-card', role: 'dialog', 'aria-label': 'Пазл вместе' },
    h('p', { class: 'bell-card-title' }, h('span', { class: 'bell-card-ic duo-card-ic', 'aria-hidden': 'true' }, '🧩'),
      `${she ? 'Она' : 'Он'} зовёт собирать ${duo.kind === 'art' ? 'картину' : duo.kind === 'photo' ? 'фото' : 'пазл'}`),
    h('div', { class: 'bell-card-acts' },
      h('button', { type: 'button', class: 'btn btn-primary', onclick: go }, '👫 Собирать'),
      h('button', { type: 'button', class: 'btn', onclick: close }, 'Позже'),
      h('button', { type: 'button', class: 'sheet-close bell-card-x', 'aria-label': 'Закрыть', onclick: close }, '✕')));
  document.body.append(card);
  navigator.vibrate?.([40, 70, 40]);
  sfx('pair', 0, 'them');
  const mine = card;
  setTimeout(() => { if (card === mine) close(); }, 120000);
}
