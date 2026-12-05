// Карта «🔥 Совпадёт?» у стилі 18+: лице кольору слонової кістки з золотою рамкою й мереживом
// («Без запретов» — чорна вишня з золотом), рубашка — оксамит з ромбами й медальйоном-губами
import { h } from './ui.js';

const LIPS = '<path d="M4 34C20 18 38 6 52 14c4 2 6 4 8 6 2-2 4-4 8-6 14-8 32 4 48 20-20 2-38 2-56 2S24 36 4 34Z"/><path d="M4 36c18 4 36 4 56 4s38 0 56-4c-14 20-34 30-56 30S18 56 4 36Z"/>';
const HEART = '<svg width="14" height="13" viewBox="0 0 24 22" aria-hidden="true"><path fill="currentColor" d="M12 21S1 14 1 7a5.5 5.5 0 0 1 11-1 5.5 5.5 0 0 1 11 1c0 7-11 14-11 14Z"/></svg>';
export const HOT_LABEL = { soft: 'НЕЖНО', hot: 'ГОРЯЧО', fire: 'ОГОНЬ', xxx: 'БЕЗ ЗАПРЕТОВ' };

// Рукописний шрифт карти — вантажимо заздалегідь, інакше підгін рахує по запасному
let fontReady = null;
const cardFont = () => (fontReady ||= document.fonts?.load('28px "Marck Script"', 'Жя').catch(() => null) || Promise.resolve());

// Шрифт від 28px вниз, поки текст не влізе в поле по висоті й ширині
function fitText(box) {
  const span = box.firstElementChild;
  if (!span || !box.isConnected || !box.clientHeight) return;
  let px = 28;
  box.style.fontSize = `${px}px`;
  while (px > 16 && (span.offsetHeight > box.clientHeight || span.scrollWidth > box.clientWidth + 1)) {
    px -= 1;
    box.style.fontSize = `${px}px`;
  }
}

export function hotCardFace({ level = 'hot', label = HOT_LABEL[level], n = '', text = '' }) {
  const idx = (cls) => h('span', { class: `hc-idx ${cls}`, 'aria-hidden': 'true', html: `${n}${HEART}` });
  const box = h('div', { class: 'hc-text' }, h('span', {}, text));
  const card = h('div', { class: `hc-card hc-face is-${level}` },
    h('span', { class: 'hc-lace is-top', 'aria-hidden': 'true' }), h('span', { class: 'hc-lace is-bot', 'aria-hidden': 'true' }),
    idx('is-tl'), idx('is-br'),
    h('span', { class: 'hc-lvl' }, label),
    box,
    h('span', { class: 'hc-kiss', 'aria-hidden': 'true', html: `<svg width="64" height="38" viewBox="0 0 120 70">${LIPS}</svg>` }));
  // Підгін — коли карта вже на екрані й шрифт завантажено
  const fit = () => cardFont().then(() => requestAnimationFrame(() => fitText(box)));
  requestAnimationFrame(fit);
  card.refit = fit;
  return card;
}

export function hotCardBack(cls = '') {
  return h('div', { class: `hc-card hc-back ${cls}`, 'aria-hidden': 'true' },
    h('span', { class: 'hc-medal', html: `<svg width="74" height="44" viewBox="0 0 120 70" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">${LIPS}</svg>` }));
}
