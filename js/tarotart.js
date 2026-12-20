// «🔮 Таро»: 22 аркани (римська цифра й імʼя), лице карти — картинка art/tarot/<id>.webp під нашою рамкою, і сорочка
import { h } from './ui.js';
import { who } from './data.js';
import { polinaDeck } from './polina.js';

export const LEVEL = { year: '🎄', classic: '🃏 Классика', fun: '😜 Смешно', soft: '💗 Нежно', hot: '🔥 Горячо', fire: '🌶️ Огонь', xxx: '🔞 Без запретов' };
export const PLACES = { evening: ['Начало', 'Главное', 'Финал'], mind: ['Мысли', 'Желание', 'Тайна'], day: ['Карта дня'], year: ['Что уходит со старым годом', 'Что принесёт новый', 'Совет на год'] };
// «Классика»: вечірній розклад — звичні три карти
export const placesOf = (t) => {
  // «Друг другу»: місце 0 — карта від того, хто почав, для другого; місце 1 — від другого для нього
  if (t.spread === 'each') return t.mine ? [`Для ${who().partner === 'она' ? 'неё' : 'него'}`, 'Для тебя'] : ['Для тебя', `Для ${who().partner === 'она' ? 'неё' : 'него'}`];
  return t.level === 'classic' && t.spread === 'evening' ? ['Прошлое', 'Настоящее', 'Будущее'] : PLACES[t.spread] || [];
};
// «Друг другу»: моє місце (що тягну я), чи витягнуто карту на місці i, моя й чужа відповідь
export const mySlot = (t) => (t.mine ? 0 : 1);
export const slotPicked = (t, i) => (t.spread === 'each' ? (i === mySlot(t) ? !!t.each?.me : !!t.each?.them) : i < t.taken.length);
export const myReact = (t) => (t.spread === 'each' && t.mine ? t.reactBy : t.react);
export const theirReact = (t) => (t.spread === 'each' ? (t.mine ? t.react : t.reactBy) : null);
export const REACT = { yes: '🔮 Сбудется', maybe: '😏 Посмотрим', wow: '🙈 Откуда они знают' };
// Назва розкладу з погляду цього телефона: «на уме» — у того, хто гадає
export function spreadTitle(t) {
  if (t.spread === 'mind') return t.mine ? 'Что у меня на уме' : `Что у ${who().partner === 'она' ? 'неё' : 'него'} на уме`;
  if (t.spread === 'day') return 'Карта дня';
  if (t.spread === 'year') return 'Расклад на Новый год';
  if (t.spread === 'each') return 'Друг другу';
  return t.level === 'classic' ? 'Три карты' : 'Расклад на вечер';
}
// Хто кому розклав — заголовок картки в чаті
// Хто кому розклав — заголовок картки в чаті; розклад від другого «приносить» Поліна
export const tarotHead = (t) => (t.spread === 'each' ? (t.mine ? '🔮 Гадаем друг другу' : '🔮 Полина зовёт гадать друг другу')
  : t.mine ? `🔮 Твой расклад для ${who().partner === 'она' ? 'неё' : 'него'}` : `🔮 Полина принесла тебе карты от ${who().partner === 'она' ? 'неё' : 'него'}`);

export const ARCANA = {
  fool: ['0', 'Шут'], magician: ['I', 'Маг'], priestess: ['II', 'Жрица'], empress: ['III', 'Императрица'], emperor: ['IV', 'Император'],
  hierophant: ['V', 'Иерофант'], lovers: ['VI', 'Влюблённые'], chariot: ['VII', 'Колесница'], strength: ['VIII', 'Сила'],
  hermit: ['IX', 'Отшельник'], wheel: ['X', 'Колесо'], justice: ['XI', 'Справедливость'], hanged: ['XII', 'Повешенный'],
  death: ['XIII', 'Перемена'], temperance: ['XIV', 'Умеренность'], devil: ['XV', 'Искушение'], tower: ['XVI', 'Башня'],
  star: ['XVII', 'Звезда'], moon: ['XVIII', 'Луна'], sun: ['XIX', 'Солнце'], judgement: ['XX', 'Суд'], world: ['XXI', 'Мир'],
};
// Молодші аркани: у картуші — ранг, на стрічці — масть, повна назва — третім ([num, стрічка, «Десятка Кубков»])
const SUITS = { wands: 'Жезлов', cups: 'Кубков', swords: 'Мечей', pentacles: 'Пентаклей' };
const RANKS = [['ace', 'Туз', 'Туз'], ['2', 'II', 'Двойка'], ['3', 'III', 'Тройка'], ['4', 'IV', 'Четвёрка'], ['5', 'V', 'Пятёрка'],
  ['6', 'VI', 'Шестёрка'], ['7', 'VII', 'Семёрка'], ['8', 'VIII', 'Восьмёрка'], ['9', 'IX', 'Девятка'], ['10', 'X', 'Десятка'],
  ['page', 'Паж', 'Паж'], ['knight', 'Рыцарь', 'Рыцарь'], ['queen', 'Королева', 'Королева'], ['king', 'Король', 'Король']];
for (const [s, suit] of Object.entries(SUITS)) for (const [r, num, word] of RANKS) ARCANA[`${s}-${r}`] = [num, suit, `${word} ${suit}`];
export const arcName = (arc) => (ARCANA[arc] ? ARCANA[arc][2] || `${ARCANA[arc][0]} ${ARCANA[arc][1]}` : '');

// Рамка у координатах карти 90×150 (3:5): дві лінії, кути-завитки, картуш із цифрою вгорі, золота стрічка з імʼям унизу
const corner = (t) => `<g transform="${t}"><path class="tr-g" d="M7 20V12Q7 7 12 7H20"/><path class="tr-g tr-gt" d="M10 17q0-7 7-7"/><circle class="tr-gs" cx="12" cy="12" r=".9"/><path class="tr-g tr-gt" d="M7 24v2M24 7h2"/></g>`;
const FRAME = `<rect class="tr-g" x="3" y="3" width="84" height="144" rx="6"/><rect class="tr-g tr-gt" x="5.2" y="5.2" width="79.6" height="139.6" rx="4.5"/>
  ${corner('')}${corner('translate(90 0) scale(-1 1)')}${corner('translate(0 150) scale(1 -1)')}${corner('translate(90 150) scale(-1 -1)')}
  <path class="tr-g tr-cart" d="M33 9H57L61 15.5 57 22H33L29 15.5Z"/>
  <path class="tr-ribbon" d="M13 130H77L73 136 77 142H13L17 136Z"/><path class="tr-g tr-gt tr-ribbon-line" d="M17 131.6H73M17 140.4H73"/>`;

// Лице: картинка вписана між картушем і стрічкою, краї тануть в оксамит (маска в CSS)
// rev — перевернута карта («Классика»): картинка догори ногами, рамка з назвою — як є
export function faceEl(arc, cls = '', rev = false) {
  const [num, name] = ARCANA[arc] || ['', ''];
  if (rev) cls = `${cls} is-rev`.trim();
  const fit = name.length > 9 ? ' textLength="52" lengthAdjust="spacingAndGlyphs"' : '';
  // Довгий ранг молодших («Королева», «Рыцарь») — дрібнішим шрифтом, у межах картуша
  const numFit = num.length > 4 ? ' class="tr-num is-long" textLength="27" lengthAdjust="spacingAndGlyphs"' : ' class="tr-num"';
  return h('div', {
    class: `tr-card tr-face ${cls}`.trim(), role: 'img', 'aria-label': `${arcName(arc)}${rev ? ', перевёрнутая' : ''}`,
    html: `<img class="tr-pic" src="art/tarot/${arc}.webp" alt="" decoding="async"><svg class="tr-frame" viewBox="0 0 90 150" aria-hidden="true">${FRAME}<text${numFit} x="45" y="18">${num}</text><text class="tr-name" x="45" y="139"${fit}>${name}</text></svg>`,
  });
}

// Відкрита карта на весь екран: спершу та сама (вже завантажена) картинка, крупна art/tarot/big/<id>.webp
// підміняє її, щойно докачається (тягнеться лише тут); під картою — назва й слова. Тап будь-де, ✕ чи Esc — закрити
export function zoomCard(arc, text = '', rev = false) {
  const face = faceEl(arc, 'tr-zoom-card', rev);
  const pic = face.querySelector('.tr-pic');
  const big = new Image();
  big.onload = () => { pic.src = big.src; };
  big.src = `art/tarot/big/${arc}.webp`;
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const box = h('div', { class: 'photo-view tr-zoom', role: 'dialog', 'aria-modal': 'true', 'aria-label': arcName(arc), onclick: close },
    face,
    text ? h('p', { class: 'tr-zoom-text' }, text) : null,
    h('button', { type: 'button', class: 'photo-view-close', 'aria-label': 'Закрыть' }, '✕'));
  document.addEventListener('keydown', onKey);
  document.body.append(box);
  box.querySelector('button').focus();
}
// Відкриту карту — у кнопку «рассмотреть крупно»
export function zoomable(el, arc, text = '', rev = false) {
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.setAttribute('aria-label', `${el.getAttribute('aria-label') || arcName(arc)} — открыть крупно`);
  el.classList.add('is-zoomable');
  el.addEventListener('click', (e) => { e.stopPropagation(); zoomCard(arc, text, rev); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoomCard(arc, text, rev); } });
  return el;
}

// Сорочка: вишневий оксамит, подвійна золота рамка, медальйон «сонце й місяць»
const BACK = `<svg class="tr-ic" viewBox="-30 -50 60 100" aria-hidden="true"><circle r="15"/><circle r="19" stroke-dasharray="1 3.2"/>
  ${[...Array(12)].map((_, i) => `<path transform="rotate(${i * 30})" d="M0-22V-28"/>`).join('')}
  <path d="M5-9a10 10 0 1 0 0 18 8 8 0 0 1 0-18Z"/>
  <path d="M0-44l1.2 3 3 1.2-3 1.2L0-35.6l-1.2-3-3-1.2 3-1.2Z"/><path d="M0 35.6l1.2 3 3 1.2-3 1.2L0 44l-1.2-3-3-1.2 3-1.2Z"/>
  <path d="M-24 -40h.01M24 -40h.01M-24 40h.01M24 40h.01" stroke-width="2.4"/></svg>`;
// Сорочка; перша ж — підтягує медальйон Поліни (polinaDeck, раз за запуск)
export const backEl = (cls = '') => { polinaDeck(); return h('div', { class: `tr-card tr-back ${cls}`.trim(), html: BACK }); };
