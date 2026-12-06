// Карта «🔥 Совпадёт?» у стилі 18+: лице кольору слонової кістки з золотою рамкою й мереживом
// («Без запретов» — чорна вишня з золотом), рубашка — оксамит з ромбами й медальйоном-губами
import { h } from './ui.js';

const LIPS = '<path d="M4 34C20 18 38 6 52 14c4 2 6 4 8 6 2-2 4-4 8-6 14-8 32 4 48 20-20 2-38 2-56 2S24 36 4 34Z"/><path d="M4 36c18 4 36 4 56 4s38 0 56-4c-14 20-34 30-56 30S18 56 4 36Z"/>';
const HEART = '<svg width="14" height="13" viewBox="0 0 24 22" aria-hidden="true"><path fill="currentColor" d="M12 21S1 14 1 7a5.5 5.5 0 0 1 11-1 5.5 5.5 0 0 1 11 1c0 7-11 14-11 14Z"/></svg>';
const MINI_LIPS = `<svg width="18" height="11" viewBox="0 0 120 70" aria-hidden="true" fill="currentColor">${LIPS}</svg>`;
const FLAME = '<svg width="13" height="16" viewBox="0 0 24 30" aria-hidden="true"><path fill="currentColor" d="M12 1c1 6 8 9 8 17a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5-1-5 0-10 1-14Z"/></svg>';
// «Масть» рівня в кутиках: ніжно — серце, гаряче — губи, вогонь — полумʼя, без заборон — серце
const SUIT = { soft: HEART, hot: MINI_LIPS, fire: FLAME, xxx: HEART };
// Рівні «🔥 Совпадёт?» і підписи збігів — тут, бо потрібні й «Планам» («Наши совпадения») без коду самої гри
export const HOT_LEVELS = [
  ['soft', '💗', 'Нежно', 'Объятия, поцелуи, вечер вдвоём'],
  ['hot', '🔥', 'Горячо', 'Посмелее и пооткровеннее'],
  ['fire', '🌶️', 'Огонь', 'Для самых смелых фантазий'],
  ['xxx', '🔞', 'Без запретов', 'Только когда оба согласны'],
];
export const MATCH = { 2: ['🔥', 'Обоим хочется'], 1: ['✨', 'Можно попробовать'] };
export const HOT_LABEL = { soft: 'НЕЖНО', hot: 'ГОРЯЧО', fire: 'ОГОНЬ', xxx: 'БЕЗ ЗАПРЕТОВ' };

// Рукописний шрифт карти — вантажимо заздалегідь, інакше підгін рахує по запасному
let fontReady = null;
let fontOk = false;
export const cardFont = () => (fontReady ||= (document.fonts?.load('28px "Marck Script"', 'Жя').catch(() => null) || Promise.resolve())
  .then(() => { fontOk = true; }));

// Найбільший шрифт 16–28px, з яким текст влазить у поле: двійковий пошук — 3–4 перерахунки замість до 12
function fitText(box) {
  const span = box?.firstElementChild;
  if (!span || !box.isConnected || !box.clientHeight) return;
  const fits = (px) => {
    box.style.fontSize = `${px}px`;
    return span.offsetHeight <= box.clientHeight && span.scrollWidth <= box.clientWidth + 1;
  };
  if (fits(28)) return;
  let lo = 16;
  let hi = 27;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (fits(mid)) lo = mid; else hi = mid - 1;
  }
  box.style.fontSize = `${lo}px`;
}
// Підігнати вже вставлену карту: шрифт готовий — одразу, ще до першого кадру (без стрибка розміру); ні — коли довантажиться
export function fitCard(card) {
  const box = card.querySelector('.hc-text');
  if (fontOk) fitText(box); else cardFont().then(() => fitText(box));
}

// fit: false — підганяє той, хто вставляє (колода готує наступну карту заздалегідь)
export function hotCardFace({ level = 'hot', label = HOT_LABEL[level], n = '', text = '', fit = true }) {
  const idx = (cls) => h('span', { class: `hc-idx ${cls}`, 'aria-hidden': 'true', html: `${n}${SUIT[level] || HEART}` });
  const box = h('div', { class: 'hc-text' }, h('span', {}, text));
  const card = h('div', { class: `hc-card hc-face is-${level}` },
    h('span', { class: 'hc-lace is-top', 'aria-hidden': 'true' }), h('span', { class: 'hc-lace is-bot', 'aria-hidden': 'true' }),
    idx('is-tl'), idx('is-br'),
    h('span', { class: 'hc-lvl' }, label),
    box,
    h('span', { class: 'hc-kiss', 'aria-hidden': 'true', html: `<svg width="64" height="38" viewBox="0 0 120 70">${LIPS}</svg>` }));
  // Підгін — коли карта вже на екрані й шрифт завантажено
  if (fit) requestAnimationFrame(() => fitCard(card));
  return card;
}

export function hotCardBack(cls = '', level = 'hot') {
  return h('div', { class: `hc-card hc-back is-${level} ${cls}`, 'aria-hidden': 'true' },
    h('span', { class: 'hc-medal', html: `<svg width="74" height="44" viewBox="0 0 120 70" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">${LIPS}</svg>` }));
}
