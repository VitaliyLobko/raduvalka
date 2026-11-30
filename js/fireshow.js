// «Вогняна пара»: стріла від другого влучила в серце — екран темніє, іскри злітаються з серця на лінії малюнка,
// і він розгоряється хвилею від серця; далі живе (дихає, язики полумʼя, мерехтять зірки Стрільця), поки не натиснуть
// «Закрыть» — тоді розсипається попелом угору. Лише transform/opacity (WAAPI); після — усе прибирається
import { h } from './ui.js';
import { FIRE_ARTS } from './fire-points.js';

const SHOWN = 1700;
const AUTO_CLOSE = 90e3;
// Зірки сузірʼя спалахують хвилею: перша — за STAR_AT мс після влучання, далі кожні STAR_STEP мс
const STAR_AT = 1350;
const STAR_STEP = 50;

// Малюнків кілька — щоразу інший: спершу всі, яких ще не було в цьому колі, потім коло заново (але не той, що щойно)
const SEEN = 'radovalka:fire-seen';
let cur = null;
function pick() {
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { /* немає сховища — просто навмання */ }
  let left = FIRE_ARTS.filter((a) => !seen.includes(a.src));
  if (!left.length) {
    left = FIRE_ARTS.filter((a) => a.src !== seen[seen.length - 1]);
    seen = [];
  }
  cur = left[Math.floor(Math.random() * left.length)] || FIRE_ARTS[0];
  try { localStorage.setItem(SEEN, JSON.stringify([...seen, cur.src])); } catch { /* наступного разу може повторитись */ }
  return cur;
}
const art = () => cur || pick();

// Обирає малюнок для цієї стріли й заздалегідь його розпаковує
export function preloadFire() {
  const i = new Image();
  i.src = pick().src;
  return i.decode?.().catch(() => {});
}

// Малюнок уміщається в екран повністю (по центру); hx/hy — серце на екрані
export function fireLayout() {
  const A = art();
  const s = Math.min(innerWidth / A.w, innerHeight / A.h);
  const w = A.w * s;
  const ht = A.h * s;
  const left = (innerWidth - w) / 2;
  const top = (innerHeight - ht) / 2;
  return { left, top, w, h: ht, hx: left + A.heart[0] * w, hy: top + A.heart[1] * ht };
}

const px = (v) => `${v.toFixed(1)}px`;
const at = (x, y, s, half = 3) => `translate(${px(x - half)}, ${px(y - half)}) scale(${s})`;
const rnd = (a, b) => a + Math.random() * (b - a);

export function fireShow({ done = () => {} } = {}) {
  const A = art();
  const L = fireLayout();
  // Наступна стріла обере новий малюнок
  cur = null;
  const SRC = A.src;
  const HEART = A.heart;
  const FIRE_POINTS = A.points;
  const STARS = A.stars;
  const root = h('div', { class: 'fire-show', role: 'dialog', 'aria-label': 'Огненная стрела' });
  const dim = h('div', { class: 'fire-dim' });
  const pic = h('div', { class: 'fire-pic' });
  Object.assign(pic.style, { left: px(L.left), top: px(L.top), width: px(L.w), height: px(L.h) });
  // Три шари одного малюнка: коло біля серця, ширше коло, увесь — проявляються по черзі, тож вогонь іде від серця
  const cx = HEART[0] * L.w;
  const cy = HEART[1] * L.h;
  const layers = [0.18, 0.42, 0].map((r) => {
    const img = h('img', { src: SRC, alt: '', decoding: 'async' });
    // Увесь шар — з мʼяким краєм згори й знизу: світло на малюнку може доходити до краю, а рамки бути не повинно
    const R = r * L.h;
    const mask = r ? `radial-gradient(circle at ${px(cx)} ${px(cy)}, #000 0 ${px(R)}, transparent ${px(R * 1.4)})`
      : 'linear-gradient(transparent, #000 7%, #000 93%, transparent)';
    img.style.maskImage = mask;
    img.style.webkitMaskImage = mask;
    pic.append(img);
    return img;
  });
  const fx = h('div', { class: 'fire-fx' });
  const close = h('button', { type: 'button', class: 'fire-close' }, 'Закрыть');
  root.append(dim, pic, fx, close);
  document.body.append(root);

  dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'both' });
  layers.forEach((img, i) => img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 650 + i * 260, fill: 'both', easing: 'ease-out' }));

  // Решту будуємо не в кадрі влучання, а перед тим, як воно зʼявиться: інакше на слабкому телефоні кадр смикається
  let closing = false;
  const timers = [];
  const later = (ms, fn) => timers.push(setTimeout(() => { if (!closing) fn(); }, ms));
  later(0, embers);
  later(SHOWN - 400, () => { tongues(400); stars(STAR_AT - (SHOWN - 400)); });

  // Іскри: із серця дугою на свою точку лінії, там спалахують і тануть, поки малюнок розгоряється
  function embers() {
    FIRE_POINTS.forEach(([x, y], i) => {
      const tx = L.left + x * L.w;
      const ty = L.top + y * L.h;
      const mx = (L.hx + tx) / 2 + rnd(-45, 45);
      const my = (L.hy + ty) / 2 + rnd(-45, 45);
      const e = h('span', { class: 'fire-ember' });
      fx.append(e);
      e.animate([{ opacity: 0, transform: at(L.hx, L.hy, 0.6) }, { opacity: 1, offset: 0.1, transform: at(L.hx, L.hy, 1.3) },
        { offset: 0.5, transform: at(mx, my, 1) }, { opacity: 1, offset: 0.82, transform: at(tx, ty, 1) }, { opacity: 0, transform: at(tx, ty, 2.4) }],
      { duration: rnd(950, 1250), delay: 150 + (i % 8) * 45, fill: 'both', easing: 'cubic-bezier(.3,.6,.3,1)' });
    });
  }

  // Живий вогонь: малюнок ледь дихає й мерехтить, з ліній піднімаються язики полумʼя (wait — за скільки мс почати)
  pic.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0.9, transform: 'scale(1.006)', offset: 0.3 }, { opacity: 1, offset: 0.5 },
    { opacity: 0.94, transform: 'scale(1.003)', offset: 0.75 }, { opacity: 1, transform: 'scale(1)' }],
  { duration: 2600, delay: SHOWN, iterations: Infinity, easing: 'ease-in-out' });
  function tongues(wait) {
    for (let i = 0; i < 14; i += 1) {
      const [x, y] = FIRE_POINTS[(i * 5) % FIRE_POINTS.length];
      const tx = L.left + x * L.w;
      const ty = L.top + y * L.h;
      const t = h('span', { class: 'fire-tongue' });
      fx.append(t);
      t.animate([{ opacity: 0, transform: at(tx, ty, 0.6, 9) }, { opacity: 0.85, offset: 0.25, transform: at(tx, ty - 8, 1, 9) },
        { opacity: 0, transform: at(tx + rnd(-8, 8), ty - rnd(24, 38), 1.6, 9) }],
      { duration: rnd(1300, 1800), delay: wait + i * 170, iterations: Infinity, fill: 'backwards', easing: 'ease-out' });
    }
  }
  // Зірки Стрільця: спалахують по одній швидкою хвилею, потім мерехтять (wait — за скільки мс перша)
  function stars(wait) {
    STARS.forEach(([x, y], i) => {
      const s = h('span', { class: 'fire-star' });
      fx.append(s);
      const p = (k) => at(L.left + x * L.w, L.top + y * L.h, k, 7);
      const d = wait + i * STAR_STEP;
      s.animate([{ opacity: 0, transform: p(0) }, { opacity: 1, offset: 0.4, transform: p(1.6) }, { opacity: 0.85, transform: p(1) }],
        { duration: 420, delay: d, fill: 'backwards', easing: 'ease-out' });
      s.animate([{ opacity: 0.85, transform: p(1) }, { opacity: 0.3, transform: p(0.7), offset: 0.5 }, { opacity: 0.85, transform: p(1) }],
        { duration: rnd(1400, 2200), delay: d + 420, iterations: Infinity, easing: 'ease-in-out' });
    });
  }
  close.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: SHOWN, fill: 'both' });

  // «Закрыть»: малюнок розсипається — з ліній летять угору вуглики, вогонь гасне, потім тло
  const finish = () => {
    if (closing) return;
    closing = true;
    clearTimeout(auto);
    timers.forEach(clearTimeout);
    close.disabled = true;
    close.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
    pic.getAnimations().forEach((a) => a.cancel());
    pic.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 750, fill: 'forwards', easing: 'ease-in' });
    fx.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
    const ash = h('div', { class: 'fire-fx' });
    root.append(ash);
    FIRE_POINTS.forEach(([x, y], i) => {
      if (i % 2) return;
      const tx = L.left + x * L.w;
      const ty = L.top + y * L.h;
      const e = h('span', { class: 'fire-ember' });
      ash.append(e);
      e.animate([{ opacity: 0, transform: at(tx, ty, 1) }, { opacity: 1, offset: 0.15 },
        { opacity: 0, transform: at(tx + rnd(-30, 30), ty - rnd(50, 110), 0.4) }],
      { duration: rnd(900, 1300), delay: rnd(0, 300), fill: 'both', easing: 'ease-out' });
    });
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 650, fill: 'forwards' })
      .finished.then(() => { root.remove(); done(); }, () => { root.remove(); done(); });
  };
  close.addEventListener('click', finish);
  const auto = setTimeout(finish, AUTO_CLOSE);
}
