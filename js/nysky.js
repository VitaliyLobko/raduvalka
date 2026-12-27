// Новорічне небо (is-newyear у неї, is-nyseason у нього): упряжка з оленями, салют уночі, блискітки вдень.
// Рідко й коротко, лише transform/opacity (WAAPI); після — усе прибирається
import { h, reduceMotion } from './ui.js';
import { sfx } from './sound.js';

const html = document.documentElement;
const COLORS = ['#FFD24A', '#FF6E8C', '#6FE0B0', '#7FB2FF', '#D59BFF', '#FFF3D0'];
export const calm = () => reduceMotion || document.hidden || ['is-still', 'is-covered', 'is-fx'].some((c) => html.classList.contains(c));
export const rnd = (a, b) => a + Math.random() * (b - a);
export const px = (v) => `${v.toFixed(0)}px`;
// У неї — узор «Новый год»; у нього — дні Нового року поверх його неба (сяйво, Земля)
export const isNewYear = () => (html.dataset.side === 'vona' ? html.classList.contains('is-newyear') : html.classList.contains('is-nyseason'));

// Упряжка летить дугою через небо, олені погойдуються в скоці, за санями — іскри
let flying = false;
export function santaFly() {
  if (flying || calm()) return;
  flying = true;
  const back = Math.random() < 0.5;
  const W = innerWidth;
  const y0 = innerHeight * rnd(0.17, 0.27);
  const T = 9000;
  const at = (t) => { const x = -250 + t * (W + 500); return [back ? W - x - 236 : x, y0 - Math.sin(t * Math.PI) * 60 + Math.sin(t * 19) * 4]; };
  const box = h('div', { class: 'ny-fly', 'aria-hidden': 'true' });
  const team = h('span', { class: 'ny-team' }, h('i', { class: 'ny-rein' }), h('i', { class: 'ny-santa' }), h('i', { class: 'ny-deer' }), h('i', { class: 'ny-deer' }));
  // Іскри лишаються там, де щойно були сани
  for (let i = 0; i < 30; i += 1) {
    const t = 0.1 + (i / 30) * 0.86;
    const [x, y] = at(t);
    const s = h('b');
    s.style.background = COLORS[i % 2 ? 0 : 5];
    const sx = x + (back ? 222 : 14) + rnd(-8, 8);
    const sy = y + 62 + rnd(-10, 8);
    s.animate([{ opacity: 0, transform: `translate(${px(sx)}, ${px(sy)}) scale(.3)` }, { opacity: 1, offset: 0.15, transform: `translate(${px(sx)}, ${px(sy)}) scale(1.2)` },
      { opacity: 0, transform: `translate(${px(sx + rnd(-14, 14))}, ${px(sy + rnd(30, 70))}) scale(.2)` }], { duration: 1900, delay: t * T, fill: 'both', easing: 'ease-out' });
    box.append(s);
  }
  box.append(team);
  document.body.append(box);
  const N = 40;
  team.animate(Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    const [x, y] = at(t);
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scaleX(${back ? -1 : 1}) rotate(${(-Math.cos(t * Math.PI) * 9).toFixed(1)}deg)` };
  }), { duration: T, fill: 'both' });
  team.querySelectorAll('.ny-deer').forEach((d, i) => d.animate([{ transform: 'translateY(3px) rotate(7deg)' }, { transform: 'translateY(-4px) rotate(-8deg)' }], { duration: 420, delay: -i * 180, iterations: Math.ceil(T / 420) + 1, direction: 'alternate', easing: 'ease-in-out' }));
  setTimeout(() => { box.remove(); flying = false; }, T + 1400);
}

// Гірлянди в лісі: три групи огників поверх картини, кожна розгоряється у своєму ритмі (CSS)
export const nyWoods = () => h('span', { class: 'ny-woods', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));

// Домик на галявині, куди ведуть сліди: картинка — CSS, із димаря — три клуби диму
export const nyHouse = () => h('span', { class: 'ny-house' }, h('b'), h('b'), h('b'));

// Різдвяна зірка на ялинці «дихає» світлом (CSS); тап — спалах, і вогник спіраллю збігає ялинкою до подарунків
export const firStar = () => h('span', { class: 'fir-star' }, h('i'));
const SPARKS = 34;
let shining = false;
export function tapStar(x, y) {
  const star = html.dataset.side === 'vona' && isNewYear() && document.querySelector('.depth-vona .fir-star');
  const r = star && star.getBoundingClientRect();
  if (!r || Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) > 30) return false;
  if (shining || calm()) return true;
  shining = true;
  sfx('pick');
  const box = h('span', { class: 'fir-run' });
  const flash = h('i');
  flash.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.9) rotate(12deg)', offset: 0.22 }, { opacity: 0, transform: 'scale(1.2) rotate(20deg)' }], { duration: 1500, easing: 'ease-out', fill: 'both' });
  box.append(flash);
  for (let i = 0; i < SPARKS; i += 1) {
    const t = i / (SPARKS - 1);
    // Висота ялинки під зіркою — 205 px, унизу пів ширини — близько 80
    const at = `translate(${px(Math.sin(t * Math.PI * 9) * (6 + 74 * t))}, ${px(24 + 181 * t)})`;
    const s = h('b');
    s.style.setProperty('--c', COLORS[i % 3 ? 5 : i % COLORS.length]);
    // Черга — кадрами, а не delay: спільні старт і кінець, інакше сторінка перераховувала б фон на кожен вогник
    const k = (v) => (180 + t * 1500 + v * 1100) / 2800; const frame = (offset, opacity, rest) => ({ offset, opacity, transform: `${at} ${rest}` });
    s.animate([frame(0, 0, 'scale(.2)'), frame(k(0), 0, 'scale(.2)'), frame(k(0.2), 1, 'scale(1.5)'), frame(k(0.5), 0.9, 'scale(1)'), frame(k(1), 0, 'translateY(10px) scale(.2)'), frame(1, 0, 'translateY(10px) scale(.2)')], { duration: 2800, fill: 'both' });
    box.append(s);
  }
  star.append(box);
  setTimeout(() => { box.remove(); shining = false; }, 3000);
  return true;
}

// Залп: ракета злітає з-за лісу й розсипається кулею іскор. Живе в шарах фону, під текстом (rocket — і в своєму шарі: торт)
export const skyBox = () => document.querySelector(html.dataset.side === 'vin' ? '.depth-vin' : '.depth-vona');
let volleys = 0;
export function rocket(box, x, y, delay) {
  const color = COLORS[Math.floor(Math.random() * 5)];
  const from = Math.max(y + 120, innerHeight * 0.55);
  const tail = h('b', { class: 'ny-tail' });
  tail.style.setProperty('--c', color);
  tail.animate([{ opacity: 0, transform: `translate(${px(x)}, ${px(from)})` }, { opacity: 1, offset: 0.2 }, { opacity: 0.9, transform: `translate(${px(x)}, ${px(y)})` }], { duration: 650, delay, easing: 'cubic-bezier(.2,.7,.4,1)' });
  const glow = h('b', { class: 'ny-glow' });
  glow.style.setProperty('--c', color);
  glow.animate([{ opacity: 0, transform: `translate(${px(x)}, ${px(y)}) scale(.2)` }, { opacity: 0.8, offset: 0.18, transform: `translate(${px(x)}, ${px(y)}) scale(1)` }, { opacity: 0, transform: `translate(${px(x)}, ${px(y)}) scale(1.3)` }], { duration: 1300, delay: delay + 620, fill: 'both' });
  box.append(tail, glow);
  const R = rnd(62, 92);
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI * 2 + rnd(-0.1, 0.1);
    const r = R * (i % 3 ? 1 : 0.58) * rnd(0.9, 1.05);
    const s = h('b');
    s.style.cssText = `background:${i % 3 ? color : '#FFF6DC'};box-shadow:0 0 6px ${color}`;
    const go = (k, d) => `translate(${px(x + Math.cos(a) * r * k)}, ${px(y + Math.sin(a) * r * k + d)})`;
    s.animate([{ opacity: 0, transform: `${go(0, 0)} scale(.4)` }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.45, transform: `${go(0.92, 4)} scale(1)`, easing: 'ease-in' }, { opacity: 0, transform: `${go(1.04, 44)} scale(.3)` }],
      { duration: 1700 + Math.random() * 300, delay: delay + 620, fill: 'both', easing: 'cubic-bezier(.1,.8,.3,1)' });
    box.append(s);
  }
}
export function fireworks(points) {
  const to = skyBox();
  if (!to || volleys > 2 || calm()) return;
  volleys += 1;
  const box = h('span', { class: 'ny-sky', 'aria-hidden': 'true' });
  const r = to.getBoundingClientRect();
  (points || [0, 1, 2].map((i) => [innerWidth * rnd(0.2 + i * 0.24, 0.32 + i * 0.24), innerHeight * rnd(0.16, 0.36), i * 620])).forEach(([x, y, d = 0]) => rocket(box, x - r.left, y - r.top, d));
  to.append(box);
  setTimeout(() => { box.remove(); volleys -= 1; }, 4400);
}

// Удень — золоті блискітки тихо опадають
function glitter() {
  const to = skyBox();
  if (!to || calm()) return;
  const box = h('span', { class: 'ny-sky', 'aria-hidden': 'true' });
  for (let i = 0; i < 26; i += 1) {
    const s = h('b', { class: 'ny-flake' });
    s.style.background = ['#F4B942', '#FF8FA8', '#B58CF0'][i % 3];
    const x = rnd(0, innerWidth);
    const w = rnd(-30, 30);
    s.animate([{ opacity: 0, transform: `translate(${px(x)}, -10px) rotate(0)` }, { opacity: 1, offset: 0.1 }, { opacity: 0.9, offset: 0.8 },
      { opacity: 0, transform: `translate(${px(x + w)}, ${px(innerHeight * rnd(0.6, 0.85))}) rotate(${px(rnd(400, 900)).replace('px', 'deg')})` }], { duration: rnd(5200, 7600), delay: rnd(0, 2200), fill: 'both', easing: 'linear' });
    box.append(s);
  }
  to.append(box);
  setTimeout(() => box.remove(), 10000);
}

// Салют чи блискітки — раз на 45 секунд з імовірністю 60 %, перший невдовзі після відкриття
export function nyLoop() {
  const maybe = () => { if (isNewYear()) { if (html.hasAttribute('data-dark')) fireworks(); else glitter(); } };
  setTimeout(maybe, 6000);
  setInterval(() => { if (Math.random() < 0.6) maybe(); }, 45000);
}
