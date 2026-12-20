// «📖 Колода»: довідник усіх 78 карт — вкладки «Старшие» і чотири масті, сітка вкладки на один екран; тап — карта
// крупно з сучасним значенням (суть, порада, питання дня) і скільки разів випадала тобі картою дня; листати в межах
// вкладки — стрілками, свайпом чи клавішами
import { get } from './api.js';
import { h } from './ui.js';
import { faceEl, arcName } from './tarotart.js';

const times = (n) => `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'раза' : 'раз'}`;
const GROUPS = [
  ['major', 'Старшие', '22 старших аркана — большие темы и повороты'],
  ['wands', 'Жезлы', 'Огонь: желания, планы, смелость'],
  ['cups', 'Кубки', 'Вода: чувства, нежность, отношения'],
  ['swords', 'Мечи', 'Воздух: мысли, слова, решения'],
  ['pentacles', 'Пентакли', 'Земля: деньги, дом, тело, дела'],
];
const groupOf = (arc) => (arc.includes('-') ? arc.split('-')[0] : 'major');

export async function openDeck() {
  const { gameSheet } = await import('./games.js');
  const sh = gameSheet({ icon: '📖', title: 'Колода', cls: 'tk-sheet tr-sheet tr-deck-sheet' });
  let cards;
  try { cards = (await get('tarot/deck')).cards; } catch { sh.body.replaceChildren(h('p', { class: 'tr-sub' }, 'Нет связи — попробуй позже')); return; }
  if (!sh.body.isConnected) return;
  // Вкладки — лише ті групи, що прийшли з сервера (до молодших — одна «Старшие», без смужки вкладок)
  const groups = GROUPS.map(([key, label, sub]) => ({ key, label, sub, cards: cards.filter((c) => groupOf(c.arc) === key) }))
    .filter((g) => g.cards.length);
  const sub = h('p', { class: 'tr-sub' });
  const grid = h('div', { class: 'tr-deck' });
  const tabs = h('div', { class: 'tr-deck-tabs', role: 'tablist', 'aria-label': 'Части колоды', hidden: groups.length < 2 },
    ...groups.map((g) => h('button', { type: 'button', role: 'tab', class: 'tr-deck-tab', 'data-k': g.key, onclick: () => show(g) }, g.label)));
  function show(g) {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === g.key));
    sub.textContent = `${g.sub}. Тапни по карте — что она значит`;
    grid.replaceChildren(...g.cards.map((c, i) => h('button', {
      type: 'button', class: 'tr-deck-cell', 'aria-label': arcName(c.arc), onclick: () => view(g.cards, i),
    }, faceEl(c.arc, 'is-deck'), c.n ? h('span', { class: 'tr-deck-n', 'aria-label': `выпадала ${times(c.n)}` }, `×${c.n}`) : null)));
  }
  sh.body.replaceChildren(tabs, sub, grid);
  show(groups[0]);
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

