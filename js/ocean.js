// Його «Ночной океан» (html.is-ocean): живе поверх картини art/season/his-ocean*.webp —
// промінь маяка обертається (лише transform і opacity, CSS), тап по воді — спалах планктону, зрідка на обрії кит.
// Положення ліхтаря й обрію — з dev/shaders/ocean.frag (CSS-змінні --u/--v у .sea-fx)
import { h, reduceMotion } from './ui.js';

const html = document.documentElement;
export const isOcean = () => html.dataset.side === 'vin' && html.classList.contains('is-ocean');
const quiet = () => reduceMotion || document.hidden || html.classList.contains('is-still') || html.classList.contains('is-covered');

const WHALE = `<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M60 58 C58 40 56 30 46 22 C36 14 20 14 6 6 C20 22 34 26 44 32 C50 36 54 44 55 58 Z M60 58 C62 40 64 30 74 22 C84 14 100 14 114 6 C100 22 86 26 76 32 C70 36 66 44 65 58 Z" fill="#081726"/><path d="M48 24 C40 18 24 16 12 10" stroke="#5E7896" stroke-width="1.4" fill="none" opacity=".55"/><path d="M72 24 C80 18 96 16 108 10" stroke="#5E7896" stroke-width="1.4" fill="none" opacity=".55"/></svg>`;

// Шар у .ds-pic: промінь і спалах біля ліхтаря, позначка обрію, місце для кита
export function oceanLayer() {
  return h('span', { class: 'sea-fx' },
    h('span', { class: 'sea-lamp' }, h('span', { class: 'sea-ray' }), h('span', { class: 'sea-ray is-back' }), h('span', { class: 'sea-flash' }), h('span', { class: 'sea-glare' }), h('span', { class: 'sea-streak' })),
    h('span', { class: 'sea-horizon' }),
    // Місячна доріжка: відблиски під Луною від обрію до берега — ширші ближче до нас; яскравість — за фазою (--moon-lit)
    h('span', { class: 'sea-moonpath' }, ...Array.from({ length: 34 }, () => {
      // Глибина 0 — біля обрію (вузько, дрібно), 1 — біля берега (ширше, більші іскри)
      const r = Math.random() ** 0.8;
      const g = h('i');
      g.style.setProperty('--y', `${(r * 100).toFixed(1)}%`);
      g.style.setProperty('--j', `${((Math.random() - 0.5) * (10 + r * 190)).toFixed(1)}px`);
      g.style.setProperty('--w', `${(5 + r * 34 + Math.random() * 10).toFixed(1)}px`);
      g.style.setProperty('--hh', `${(1.5 + r * 3).toFixed(1)}px`);
      g.style.setProperty('--t', `${(0.9 + Math.random() * 1.6).toFixed(2)}s`);
      g.style.setProperty('--delay', `${(-Math.random() * 2.5).toFixed(2)}s`);
      return g;
    })));
}

const horizonY = () => document.querySelector('.depth-vin .sea-horizon')?.getBoundingClientRect().top ?? innerHeight * 0.55;

// Тап по воді: бірюзові іскри розходяться кільцем і гаснуть, як планктон від весла
let glows = 0;
export function tapOcean(x, y) {
  if (!isOcean() || y < horizonY() + 6) return false;
  if (reduceMotion || html.classList.contains('is-still') || glows > 2) return true;
  glows += 1;
  const box = h('div', { class: 'sea-glow', 'aria-hidden': 'true' });
  // Ближче до обрію — дрібніше й плескатіше (перспектива)
  const depth = Math.min(1, Math.max(0.25, (y - horizonY()) / (innerHeight - horizonY())));
  const N = 18;
  for (let i = 0; i < N; i += 1) {
    const s = h('span');
    box.append(s);
    const a = (i / N) * Math.PI * 2 + Math.random() * 0.5;
    const d = (26 + Math.random() * 60) * depth;
    const tx = Math.cos(a) * d;
    const ty = Math.sin(a) * d * 0.38;
    const sc = (0.5 + Math.random() * 0.9) * (0.5 + depth * 0.6);
    s.animate([
      { transform: `translate(${x}px, ${y}px) scale(${sc * 0.4})`, opacity: 0 },
      { transform: `translate(${x + tx * 0.45}px, ${y + ty * 0.45}px) scale(${sc})`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x + tx}px, ${y + ty}px) scale(${sc * 0.6})`, opacity: 0 },
    ], { duration: 1400 + Math.random() * 900, delay: Math.random() * 120, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
  }
  const ring = h('i');
  box.append(ring);
  ring.animate([
    { transform: `translate(${x}px, ${y}px) scale(.2, .08)`, opacity: 0.9 },
    { transform: `translate(${x}px, ${y}px) scale(${1.4 * depth + 0.4}, ${0.5 * depth + 0.15})`, opacity: 0 },
  ], { duration: 1600, easing: 'ease-out', fill: 'both' });
  document.body.append(box);
  setTimeout(() => { box.remove(); glows -= 1; }, 2600);
  return true;
}

// Кит: хвіст піднімається над водою праворуч від маяка, фонтан — і пірнає
let whaleOn = false;
export function whale() {
  if (!isOcean() || quiet() || whaleOn) return;
  const fx = document.querySelector('.depth-vin .sea-fx');
  if (!fx) return;
  whaleOn = true;
  const el = h('span', { class: 'sea-whale', html: WHALE });
  el.style.setProperty('--x', String(0.55 + Math.random() * 0.35));
  const spout = h('span', { class: 'sea-spout' }, h('i'), h('i'), h('i'));
  fx.append(el, spout);
  spout.style.setProperty('--x', el.style.getPropertyValue('--x'));
  setTimeout(() => { el.remove(); spout.remove(); whaleOn = false; }, 9000);
}
