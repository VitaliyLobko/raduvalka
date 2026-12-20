// «📖 Колода»: довідник 22 старших арканів. Сітка на один екран; тап — карта крупно з сучасним значенням (суть, порада,
// питання дня) і скільки разів випадала тобі картою дня; листати — стрілками, свайпом чи клавішами
import { get } from './api.js';
import { h } from './ui.js';
import { faceEl, arcName } from './tarotart.js';

const times = (n) => `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'раза' : 'раз'}`;

export async function openDeck() {
  const { gameSheet } = await import('./games.js');
  const sh = gameSheet({ icon: '📖', title: 'Колода', cls: 'tk-sheet tr-sheet tr-deck-sheet' });
  let cards;
  try { cards = (await get('tarot/deck')).cards; } catch { sh.body.replaceChildren(h('p', { class: 'tr-sub' }, 'Нет связи — попробуй позже')); return; }
  if (!sh.body.isConnected) return;
  sh.body.replaceChildren(
    h('p', { class: 'tr-sub' }, '22 старших аркана. Тапни по карте — что она значит'),
    h('div', { class: 'tr-deck' }, ...cards.map((c, i) => h('button', {
      type: 'button', class: 'tr-deck-cell', 'aria-label': arcName(c.arc), onclick: () => view(cards, i),
    }, faceEl(c.arc, 'is-deck'), c.n ? h('span', { class: 'tr-deck-n', 'aria-label': `выпадала ${times(c.n)}` }, `×${c.n}`) : null))));
}

// Карта крупно поверх усього; ✕ чи Escape — назад до сітки
function view(cards, start) {
  let i = start;
  const box = h('div', { class: 'tr-deck-view', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); };
  const go = (d) => { i = (i + d + cards.length) % cards.length; paint(); };
  const onKey = (e) => {
    // Escape закриває лише карту, не всю «Колоду» під нею
    if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  };
  function paint() {
    const c = cards[i];
    const face = faceEl(c.arc, 'tr-deck-big');
    // Крупна картинка — коли докачається (спершу та, що вже в кеші)
    const pic = face.querySelector('.tr-pic');
    const big = new Image();
    big.onload = () => { if (pic?.isConnected) pic.src = big.src; };
    big.src = `art/tarot/big/${c.arc}.webp`;
    box.setAttribute('aria-label', arcName(c.arc));
    box.replaceChildren(
      h('button', { type: 'button', class: 'photo-view-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
      h('div', { class: 'tr-deck-row' },
        h('button', { type: 'button', class: 'tr-deck-arrow', 'aria-label': 'Предыдущая', onclick: () => go(-1) }, '‹'),
        face,
        h('button', { type: 'button', class: 'tr-deck-arrow', 'aria-label': 'Следующая', onclick: () => go(1) }, '›')),
      h('h2', { class: 'tr-deck-name' }, arcName(c.arc)),
      h('p', { class: 'tr-deck-text' }, c.text),
      h('p', { class: 'tr-day-tip' }, h('i', {}, 'Совет: '), c.tip),
      h('p', { class: 'tr-day-ask' }, h('i', {}, 'Вопрос: '), c.ask),
      h('p', { class: 'tr-deck-got' }, c.n ? `В «Карте дня» тебе выпадала ${times(c.n)}` : 'В «Карте дня» тебе ещё не выпадала'),
    );
  }
  // Свайп ліворуч/праворуч — сусідня карта
  let x0 = null;
  box.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  box.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  });
  document.addEventListener('keydown', onKey, true);
  document.body.append(box);
  paint();
  box.focus();
}

