// Живе небо свят і осені: 14 лютого — вогняні стріли й ліхтарики (в обох); у неї восени — журавлі й брижі на озері,
// на Хелловін — відьма, привид і тиква, що регоче. Рідко й коротко, лише transform/opacity; після — усе прибирається
import { h } from './ui.js';
import { sfx } from './sound.js';
import { calm, rnd, px, skyBox } from './nysky.js';

const html = document.documentElement;
const has = (c) => html.classList.contains(c);
const hers = () => html.dataset.side === 'vona';
const dark = () => html.hasAttribute('data-dark');
export const isLove = () => has('is-love');
const isAutumn = () => hers() && has('is-autumn');
const isSpooky = () => isAutumn() && has('is-halloween');

// Кожен герой — один за раз: false, якщо ще в кадрі
const busy = new Set();
export const take = (who, ms) => {
  if (busy.has(who)) return false;
  busy.add(who);
  setTimeout(() => busy.delete(who), ms);
  return true;
};
// Шар під текстом; точки екрана → точки шару (він більший за екран)
export function stage(ms, cls = '') {
  const to = skyBox();
  const r = to.getBoundingClientRect();
  const box = h('span', { class: `ny-sky ${cls}`, 'aria-hidden': 'true' });
  to.append(box);
  setTimeout(() => box.remove(), ms);
  return { box, at: (x, y) => [x - r.left, y - r.top] };
}
// Поверх карток, як новорічна упряжка: коротке й рідкісне
export function above(ms) {
  const box = h('div', { class: 'ny-fly', 'aria-hidden': 'true' });
  document.body.append(box);
  setTimeout(() => box.remove(), ms);
  return { box, at: (x, y) => [x, y] };
}
export const move = ([x, y], rest = '') => `translate(${px(x)}, ${px(y)}) ${rest}`;

// Вогняна стріла дугою в точку неба, там — серце з іскор
let arrows = 0;
export function fireArrow(x = innerWidth * rnd(0.22, 0.78), y = innerHeight * rnd(0.17, 0.34)) {
  if (!isLove() || arrows > 2 || calm()) return;
  arrows += 1;
  const { box, at } = above(4200);
  setTimeout(() => { arrows -= 1; }, 4200);
  const T = 1250;
  const from = x > innerWidth / 2 ? [-90, y + innerHeight * rnd(0.12, 0.3)] : [innerWidth + 90, y + innerHeight * rnd(0.12, 0.3)];
  const top = [(from[0] + x) / 2, Math.min(from[1], y) - innerHeight * 0.1];
  const on = (t) => [0, 1].map((i) => (1 - t) ** 2 * from[i] + 2 * t * (1 - t) * top[i] + t * t * [x, y][i]);
  const a = h('i', { class: 'love-arrow' });
  a.animate(Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const [x0, y0] = on(Math.max(0, t - 0.01)); const [x1, y1] = on(t + 0.01);
    return { transform: move(at(...on(t)), `rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI).toFixed(1)}deg)`), opacity: i === 24 ? 0 : 1 };
  }), { duration: T, easing: 'cubic-bezier(.3,.2,.7,1)', fill: 'both' });
  box.append(a);
  for (let i = 1; i < 16; i += 1) {
    const s = h('b', { class: 'love-spark' });
    const [sx, sy] = on(i / 16);
    s.animate([{ opacity: 0, transform: move(at(sx, sy), 'scale(.4)') }, { opacity: 1, offset: 0.1 }, { opacity: 0, transform: move(at(sx + rnd(-12, 12), sy + rnd(16, 44)), 'scale(.2)') }],
      { duration: rnd(700, 1200), delay: T * (i / 16), fill: 'both', easing: 'ease-out' });
    box.append(s);
  }
  const glow = h('b', { class: 'ny-glow' });
  glow.style.setProperty('--c', '#FF8A3C');
  glow.animate([{ opacity: 0, transform: move(at(x, y), 'scale(.2)') }, { opacity: 0.9, offset: 0.15, transform: move(at(x, y), 'scale(.9)') }, { opacity: 0, transform: move(at(x, y), 'scale(1.1)') }], { duration: 1900, delay: T - 60, fill: 'both' });
  box.append(glow);
  const R = Math.min(4, innerWidth / 110);
  for (let i = 0; i < 36; i += 1) {
    const t = (i / 36) * Math.PI * 2;
    const hx = 16 * Math.sin(t) ** 3 * R;
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * R;
    const s = h('b', { class: 'love-spark' });
    s.animate([{ opacity: 0, transform: move(at(x, y), 'scale(.3)') }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.3, transform: move(at(x + hx, y + hy), 'scale(1.15)'), easing: 'linear' },
      { opacity: 1, offset: 0.62, transform: move(at(x + hx * 1.05, y + hy * 1.05), 'scale(1)'), easing: 'ease-in' }, { opacity: 0, transform: move(at(x + hx * 1.12, y + hy * 1.1 + rnd(24, 60)), 'scale(.2)') }],
    { duration: 2500, delay: T - 60, fill: 'both', easing: 'cubic-bezier(.1,.8,.3,1)' });
    box.append(s);
  }
}

// Небесні ліхтарики підіймаються з-за хмар; далекі — менші й повільніші
function lanterns() {
  if (!isLove() || calm() || !take('lanterns', 34000)) return;
  const { box, at } = stage(34000);
  const n = innerWidth > innerHeight ? 11 : 7;
  for (let i = 0; i < n; i += 1) {
    const near = (i * 0.618) % 1;
    const size = 28 + near * 34;
    const x = innerWidth * ((i + rnd(0.2, 0.8)) / n) - size / 2;
    const y0 = innerHeight * 0.69;
    const l = h('i', { class: 'love-lantern' });
    l.style.cssText = `width:${size.toFixed(0)}px;height:${(size * 1.25).toFixed(0)}px`;
    const w = rnd(8, 22); const ph = rnd(0, 6);
    l.animate(Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      return { opacity: k === 0 || k === 8 ? 0 : 0.55 + near * 0.4, transform: move(at(x + Math.sin(t * 5 + ph) * w, y0 - t * (y0 + 90)), `rotate(${(Math.cos(t * 5 + ph) * 4).toFixed(1)}deg)`) };
    }), { duration: 23000 - near * 7000, delay: i * 1150, fill: 'both', easing: 'linear' });
    box.append(l);
  }
}

// Клин журавлів високо в небі: кожен махає у своєму такті
const CRANE = '<svg viewBox="-20 -13 40 24" aria-hidden="true"><path d="M-19 2.200-5-.600Q1-2.200 8-1L19-2.400 9 1Q2 3.400-5 1.200Z"/><path class="crane-w" d="M-4-.400Q-5-8-13-12 0-10 6-.600Z"/></svg>';
function cranes() {
  const T = 17000;
  if (!isAutumn() || calm() || !take('cranes', T)) return;
  const { box, at } = stage(T + 200, 'cranes');
  const back = Math.random() < 0.5;
  const y = innerHeight * rnd(0.15, 0.24);
  const flock = h('i', { class: 'crane-flock' });
  for (let i = 0; i < 9; i += 1) {
    const row = Math.ceil(i / 2);
    const c = h('span', { html: CRANE });
    c.style.transform = `translate(${-row * 21}px, ${(i % 2 ? -1 : 1) * row * 10}px) scale(${(1 - row * 0.05).toFixed(2)})`;
    c.querySelector('.crane-w').animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(-.75)' }], { duration: 520 + (i % 3) * 25, delay: -i * 130, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    flock.append(c);
  }
  const way = back ? [innerWidth + 110, -140] : [-40, innerWidth + 140];
  flock.animate([0, 0.5, 1].map((t) => ({ transform: move(at(way[0] + (way[1] - way[0]) * t, y - t * 46 - Math.sin(t * Math.PI) * 10), `scaleX(${back ? -1 : 1})`) })), { duration: T, easing: 'linear', fill: 'both' });
  box.append(flock);
}

// Порив вітру жене по озеру смуги брижів: далекі — вужчі й повільніші. Дві фази мерехтять
export function ripples(back = Math.random() < 0.5) {
  if (!isAutumn() || calm() || !take('ripples', 6500)) return;
  const box = h('span', { class: 'ripples', 'aria-hidden': 'true' });
  const W = innerWidth;
  for (let i = 0; i < 7; i += 1) {
    const near = ((i * 3) % 7) / 6;
    const w = (170 + near * 300) * (W > 900 ? 1.5 : 1);
    const el = h('i', {}, h('b'), h('b'));
    el.style.cssText = `width:${px(w)};height:${px(w * (0.09 + near * 0.13))};bottom:${(88 - near * 84).toFixed(0)}%`;
    const path = [-w - rnd(0, 80), W * rnd(0.5, 0.9), W + 90];
    el.animate(path.map((x, k) => ({ opacity: k === 1 ? 0.95 : 0.2, transform: `translateX(${px(back ? W - x - w + 64 : x)})` })), { duration: 5200 - near * 1500, delay: i * 190, fill: 'both', easing: 'linear' });
    [...el.children].forEach((b, k) => b.animate([{ opacity: k }, { opacity: 1 - k }], { duration: 330 + near * 120, iterations: 14, direction: 'alternate', easing: 'ease-in-out' }));
    box.append(el);
  }
  document.querySelector('.depth-vona .dv-mid').append(box);
  setTimeout(() => box.remove(), 6600);
}

// Відьма на мітлі: хвилею через небо, за мітлою — іскри
function witch() {
  const T = 7600;
  if (!isSpooky() || calm() || !take('witch', T)) return;
  const { box, at } = above(T + 1700);
  const back = Math.random() < 0.5;
  const y0 = innerHeight * rnd(0.17, 0.3);
  const on = (t) => { const x = -190 + t * (innerWidth + 380); return [back ? innerWidth - x - 164 : x, y0 + Math.sin(t * 8) * 22 - Math.sin(t * Math.PI) * 40]; };
  for (let i = 0; i < 26; i += 1) {
    const t = 0.1 + (i / 26) * 0.8;
    const [x, y] = on(t);
    const s = h('b');
    s.style.background = ['#FFB13D', '#B98CFF', '#8BE08A'][i % 3];
    const sx = x + (back ? 156 : 4); const sy = y + 98 + rnd(-12, 12);
    s.animate([{ opacity: 0, transform: move(at(sx, sy), 'scale(.4)') }, { opacity: 1, offset: 0.12, transform: move(at(sx, sy), 'scale(1.3)') }, { opacity: 0, transform: move(at(sx + rnd(-16, 16), sy + rnd(24, 60)), 'scale(.2)') }],
      { duration: 1500, delay: t * T, fill: 'both', easing: 'ease-out' });
    box.append(s);
  }
  const w = h('i', { class: 'witch' });
  w.animate(Array.from({ length: 33 }, (_, i) => ({ transform: move(at(...on(i / 32)), `scaleX(${back ? -1 : 1}) rotate(${(Math.cos(i / 4) * 7 - 3).toFixed(1)}deg)`) })), { duration: T, fill: 'both', easing: 'linear' });
  box.append(w);
}

// Тиква-ліхтар: регоче (тап — зі сміхом уголос), з-за неї визирає привид і лякається реготу
export const jack = () => h('span', { class: 'jack' }, h('i', { class: 'jack-ghost' }, h('i', { class: 'gh-calm' }), h('i', { class: 'gh-boo' })), h('i', { class: 'jack-p' }, h('i', { class: 'jack-calm' }), h('i', { class: 'jack-laugh' })));
const part = (s) => document.querySelector(`.depth-vona .jack ${s}`);
export function jackLaugh(aloud = false) {
  if (!isSpooky() || !take('laugh', 1900)) return;
  if (aloud) sfx('laugh');
  const T = 1700;
  part('.jack-laugh').animate([{ opacity: 1 }, { opacity: 1 }], { duration: T });
  part('.jack-calm').animate([{ opacity: 0 }, { opacity: 0 }], { duration: T });
  if (calm()) return;
  part('.jack-p').animate([{ transform: 'none' }, { transform: 'scale(1.05, .92) rotate(-3deg)' }, { transform: 'scale(.97, 1.06) rotate(2deg) translateY(-3px)' }, { transform: 'none' }], { duration: 243, iterations: 7, easing: 'ease-in-out' });
  const box = part('.jack-p').parentNode;
  for (let i = 0; i < 4; i += 1) {
    const s = h('b', { class: 'jack-ha' }, i === 3 ? 'ха!' : 'ха');
    const x = -rnd(18, 52) + (i % 2) * 14;
    const a = s.animate([{ opacity: 0, transform: 'translate(0, 0) scale(.5)' }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `translate(${px(x)}, ${px(-rnd(52, 84))}) rotate(${(x / 3).toFixed(0)}deg) scale(1.15)` }], { duration: 1150, delay: i * 250, fill: 'both', easing: 'ease-out' });
    a.onfinish = () => s.remove();
    box.append(s);
  }
}
function ghostPeek() {
  const T = 5600;
  if (!isSpooky() || calm() || !take('ghost', T)) return;
  part('.jack-ghost').animate([
    { opacity: 0, transform: 'translateY(0)' }, { opacity: 1, offset: 0.06, transform: 'translateY(0)' }, { offset: 0.22, transform: 'translate(-6px, -44px) rotate(-7deg)' },
    { offset: 0.36, transform: 'translate(7px, -51px) rotate(6deg)' }, { offset: 0.48, transform: 'translate(0, -53px)' }, { offset: 0.52, transform: 'translate(0, -57px) scale(.94, 1.1)' },
    ...Array.from({ length: 8 }, (_, i) => ({ offset: 0.55 + i * 0.03, transform: `translate(${i % 2 ? 3 : -3}px, -55px)` })), { opacity: 1, offset: 0.86, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(0)' },
  ], { duration: T, easing: 'ease-in-out' });
  const swap = (s, a, b) => part(s).animate([{ opacity: a }, { opacity: a, offset: 0.5 }, { opacity: b, offset: 0.51 }, { opacity: b }], { duration: T });
  swap('.gh-calm', 1, 0);
  swap('.gh-boo', 0, 1);
  setTimeout(jackLaugh, T * 0.47);
}
// Тап по тикві: true — влучили
export function tapJack(x, y) {
  const r = isSpooky() && part('.jack-p').getBoundingClientRect();
  if (!r || x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  jackLaugh(true);
  return true;
}

// Проба з «Отладки»
export function skyNow() {
  if (isLove()) { lanterns(); setTimeout(fireArrow, 2500); setTimeout(fireArrow, 9000); return; }
  setTimeout(ghostPeek, 600);
  setTimeout(witch, 6500);
}
export const loop = (fn, first, every, chance) => { setTimeout(fn, first); setInterval(() => { if (Math.random() < chance) fn(); }, every); };
export function skyLifeLoop() {
  loop(lanterns, 4000, 55000, 0.7);
  loop(() => fireArrow(), 9000, 40000, 0.5);
  loop(() => ripples(), 4000, 21000, 0.7);
  loop(cranes, 12000, 85000, 0.5);
  loop(witch, 8000, 70000, 0.6);
  loop(ghostPeek, 17000, 52000, 0.6);
}
