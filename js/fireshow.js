// «Вогняна пара»: стріла від другого влучила в серце — екран темніє, іскри злітаються з серця на лінії малюнка,
// і він розгоряється; тримається й гасне. Лише transform/opacity (WAAPI); тап — прибрати раніше
import { h } from './ui.js';
import { FIRE_ART, FIRE_POINTS } from './fire-points.js';

const SRC = 'art/fire-couple.webp';
// Серце на малюнку (частки ширини й висоти) — сюди влучає стріла, звідси летять іскри
const HEART = [0.46, 0.66];
const HOLD = 3400;
const T = HOLD + 900;

export function preloadFire() {
  const i = new Image();
  i.src = SRC;
  return i.decode?.().catch(() => {});
}

// Малюнок уміщається в екран повністю (по центру); hx/hy — серце на екрані
export function fireLayout() {
  const s = Math.min(innerWidth / FIRE_ART.w, innerHeight / FIRE_ART.h);
  const w = FIRE_ART.w * s;
  const ht = FIRE_ART.h * s;
  const left = (innerWidth - w) / 2;
  const top = (innerHeight - ht) / 2;
  return { left, top, w, h: ht, hx: left + HEART[0] * w, hy: top + HEART[1] * ht };
}

export function fireShow({ done = () => {} } = {}) {
  const L = fireLayout();
  const root = h('div', { class: 'fire-show', 'aria-hidden': 'true' });
  const dim = h('div', { class: 'fire-dim' });
  const art = h('img', { class: 'fire-art', src: SRC, alt: '', decoding: 'async' });
  Object.assign(art.style, { left: `${L.left.toFixed(1)}px`, top: `${L.top.toFixed(1)}px`, width: `${L.w.toFixed(1)}px`, height: `${L.h.toFixed(1)}px` });
  root.append(dim, art);
  document.body.append(root);
  const k = (ms) => ms / T;
  // Чорне тло, як у малюнка: спершу гасне малюнок, потім тло — щоб не було видно меж картинки
  dim.animate([{ opacity: 0 }, { opacity: 1, offset: k(300) }, { opacity: 1, offset: k(HOLD + 350) }, { opacity: 0 }], { duration: T, fill: 'both' });
  art.animate([{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 0, transform: 'scale(1.04)', offset: k(700) },
    { opacity: 1, transform: 'scale(1)', offset: k(1500) }, { opacity: 1, transform: 'scale(1)', offset: k(HOLD) },
    { opacity: 0, transform: 'scale(1.02)', offset: k(HOLD + 400) }, { opacity: 0, transform: 'scale(1.02)' }], { duration: T, fill: 'both', easing: 'ease-out' });
  // Іскри: із серця дугою на свою точку лінії, там спалахують і тануть, поки малюнок розгоряється
  const at = (x, y, s) => `translate(${(x - 3).toFixed(1)}px, ${(y - 3).toFixed(1)}px) scale(${s})`;
  FIRE_POINTS.forEach(([px, py], i) => {
    const tx = L.left + px * L.w;
    const ty = L.top + py * L.h;
    const mx = (L.hx + tx) / 2 + (Math.random() - 0.5) * 90;
    const my = (L.hy + ty) / 2 + (Math.random() - 0.5) * 90;
    const e = h('span', { class: 'fire-ember' });
    root.append(e);
    e.animate([{ opacity: 0, transform: at(L.hx, L.hy, 0.6) }, { opacity: 1, offset: 0.1, transform: at(L.hx, L.hy, 1.3) },
      { offset: 0.5, transform: at(mx, my, 1) }, { opacity: 1, offset: 0.82, transform: at(tx, ty, 1) }, { opacity: 0, transform: at(tx, ty, 2.4) }],
    { duration: 950 + Math.random() * 300, delay: 150 + (i % 8) * 45, fill: 'both', easing: 'cubic-bezier(.3,.6,.3,1)' });
  });
  let gone = false;
  const end = () => {
    if (gone) return;
    gone = true;
    root.remove();
    done();
  };
  root.addEventListener('click', end);
  setTimeout(end, T + 200);
}
