// Її весна (картина сакури): ліхтарі мерехтять уночі й розгоряються від тапу вздовж річки, водою пливуть пелюстки,
// на ліхтарях синичка й ластівка; 8 березня гора вивергає сердечка (js/volcano.js).
// Координати — px картин art/season/sakura-* (висока 900×1860, широка 1760×990); шар .spring-pic лежить точно по картині
import { h, reduceMotion } from './ui.js';
import { TIT, SWALLOW } from './birds.js';
import { calm, rnd, px } from './nysky.js';
import { loop } from './skylife.js';
import { isMarch8 } from './theme.js';
import { sfx } from './sound.js';

const html = document.documentElement;
export const isSpring = () => html.dataset.side === 'vona' && html.classList.contains('is-spring') && !['is-lavender', 'is-love', 'is-bday'].some((c) => html.classList.contains(c));

const TALL = {
  w: 900, h: 1860,
  // Ліхтарі від ближнього до далекого: центр і ширина
  lamps: [[354, 1395, 74], [796, 1310, 53], [227, 1262, 39], [580, 1231, 32], [266, 1208, 25], [535, 1192, 20], [506, 1170, 12], [349, 1163, 11]],
  birds: [[322, 1300], [212, 1213]],
  // Плин: ліва й права межа русла на різній висоті
  flow: [[1205, 390, 480], [1290, 330, 530], [1390, 400, 640], [1500, 430, 780], [1740, 440, 880]],
  river: [[370, 1190], [520, 1190], [490, 1215], [565, 1250], [555, 1300], [700, 1370], [800, 1450], [900, 1540], [900, 1860], [380, 1860], [410, 1580], [380, 1480], [330, 1400], [255, 1350], [300, 1300], [290, 1230]],
};
const WIDE = {
  w: 1760, h: 990,
  lamps: [[829, 742, 58], [1064, 699, 42], [761, 671, 30], [949, 655, 24], [782, 643, 19], [925, 634, 15], [910, 623, 9], [826, 619, 8]],
  birds: [[813, 693], [1077, 663]],
  flow: [[646, 815, 890], [692, 800, 925], [742, 850, 1010], [812, 875, 1090], [975, 880, 1150]],
  river: [[800, 638], [905, 638], [890, 650], [935, 675], [930, 700], [1030, 740], [1100, 800], [1180, 850], [1180, 990], [800, 990], [850, 860], [830, 780], [780, 730], [790, 690], [795, 650]],
};
const pic = () => (innerWidth >= innerHeight ? WIDE : TALL);

const bird = (kind, svg, far, left) => { const f = h('span', { class: `perch${far ? ' is-far' : ''}${left ? ' is-left' : ''}`, html: svg }); f.dataset.bird = kind; return f; };
export const perches = [bird('tit', TIT, false, false), bird('swallow', SWALLOW, true, false)];
let layer = null;
let lit = null;

// Екран повернули чи змінили вікно — інша картина, інші місця
function place() {
  const p = pic();
  const at = (el, x, y, w) => { el.style.left = `${((x / p.w) * 100).toFixed(2)}%`; el.style.top = `${((y / p.h) * 100).toFixed(2)}%`; if (w) el.style.width = `${((w / p.w) * 100).toFixed(2)}%`; };
  layer.querySelectorAll('.lamp').forEach((el) => { const [x, y, w] = p.lamps[el.dataset.n]; at(el, x, y, w * 3.6); });
  perches.forEach((f, i) => { const [x, y] = p.birds[i]; f.style.left = `${((x / p.w) * 100).toFixed(2)}%`; f.style.bottom = `${((1 - y / p.h) * 100).toFixed(2)}%`; });
}
export function springLayer() {
  const lamp = (n, cls = '') => { const el = h('span', { class: `lamp${cls}` }); el.dataset.n = n; return el; };
  // Мерехтіння — на трьох обгортках, а не на кожному ліхтарі
  const sets = [0, 1, 2].map((i) => { const s = h('span', { class: 'lamp-set' }, ...TALL.lamps.flatMap((_, n) => (n % 3 === i ? [lamp(n)] : []))); s.style.setProperty('--i', i); return s; });
  lit = TALL.lamps.map((_, n) => lamp(n, ' is-lit'));
  layer = h('span', { class: 'spring-pic' }, ...sets, ...lit, h('span', { class: 'river' }), ...perches);
  place();
  addEventListener('resize', place);
  return layer;
}

// Пелюстки пливуть від далекого берега до нас, більшають; погойдуються
function petals() {
  if (!isSpring() || calm()) return;
  const p = pic(); const k = layer.offsetHeight / p.h; const river = layer.querySelector('.river');
  for (let i = 0; i < 9; i += 1) {
    const el = h('u'); const lane = rnd(0.12, 0.88); const ph = rnd(0, 6); const N = 16; const turn = rnd(-60, 60);
    river.append(el);
    el.animate(Array.from({ length: N + 1 }, (_, j) => {
      const t = j / N; const u = t ** 1.5 * (p.flow.length - 1); const a = Math.min(p.flow.length - 2, Math.floor(u)); const f = u - a;
      const [y, l, r] = p.flow[a].map((v, n) => v + (p.flow[a + 1][n] - v) * f);
      const x = l + (r - l) * (lane + Math.sin(t * 9 + ph) * 0.05);
      return { opacity: j === 0 || j === N ? 0 : 0.95, transform: `translate(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px) rotate(${(turn * t * 3 + Math.sin(t * 7 + ph) * 25).toFixed(0)}deg) scale(${(0.35 + 1.05 * t ** 1.3).toFixed(2)})` };
    }), { duration: rnd(13000, 17000), delay: i * rnd(500, 1100), fill: 'both', easing: 'linear' }).finished.then(() => el.remove(), () => el.remove());
  }
}

// Ліхтарі розгоряються по черзі: від того, по якому тапнули, до решти вздовж річки
let glowing = false;
function lampWave(from) {
  if (glowing) return;
  glowing = true;
  sfx('pick');
  const { lamps } = pic();
  const far = (n) => Math.hypot(lamps[n][0] - lamps[from][0], lamps[n][1] - lamps[from][1]);
  const order = lamps.map((_, n) => n).sort((a, b) => far(a) - far(b));
  order.forEach((n, i) => lit[n].animate([{ opacity: 0, transform: 'translate(-50%, -50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.18)', offset: 0.09 }, { opacity: 0.9, transform: 'translate(-50%, -50%) scale(1)', offset: 0.18 }, { opacity: 0.95, transform: 'translate(-50%, -50%) scale(1.05)', offset: 0.7 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(.95)' }], { duration: 5600, delay: i * 210, fill: 'both', easing: 'ease-in-out' }));
  setTimeout(() => { glowing = false; }, 5600 + lamps.length * 210);
}

// Кола на воді: ближче до нас — ширші
function rings(x, y, depth) {
  const river = layer.querySelector('.river');
  const w = 34 + 120 * depth;
  for (let i = 0; i < 4; i += 1) {
    const s = h('s');
    s.style.cssText = `left:${px(x - w / 2)};top:${px(y - w * 0.15)};width:${px(w)};height:${px(w * 0.3)}`;
    river.append(s);
    s.animate([{ opacity: 0, transform: 'scale(.08)' }, { opacity: 0.95, offset: 0.15 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 2300, delay: i * 330, fill: 'both', easing: 'cubic-bezier(.2, .6, .4, 1)' }).finished.then(() => s.remove(), () => s.remove());
  }
}

const inside = (poly, x, y) => poly.reduce((on, [ax, ay], i) => { const [bx, by] = poly[(i + poly.length - 1) % poly.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !on : on; }, false);

export function tapSpring(cx, cy) {
  if (!isSpring() || !layer?.offsetWidth || calm()) return false;
  const r = layer.getBoundingClientRect(); const p = pic(); const k = r.height / p.h;
  const x = (cx - r.left) / k; const y = (cy - r.top) / k;
  const lampAt = p.lamps.findIndex(([a, b, w]) => Math.hypot(a - x, b - y) < Math.max(w * 0.75, 24 / k));
  if (lampAt >= 0) { lampWave(lampAt); return true; }
  if (inside(p.river, x, y)) { rings(cx - r.left, cy - r.top, Math.min(1, (y - p.flow[0][0]) / (p.flow[4][0] - p.flow[0][0]))); return true; }
  // Гора: кратер і схил праворуч від нього
  const top = p === TALL ? [316, 763, 1] : [803, 406, 0.54];
  if (isMarch8() && Math.abs(x - top[0] - 40 * top[2]) < 120 * top[2] && y > top[1] - 40 * top[2] && y < top[1] + 150 * top[2]) { import('./volcano.js').then((m) => m.erupt(true)).catch(() => {}); return true; }
  return false;
}

// 8 березня вулкан прокидається сам — раз за день, коли на екрані вже нема вікон
const SEEN = 'radovalka:march8';
function wake() {
  if (reduceMotion) return;
  const id = setInterval(async () => {
    const year = String(new Date().getFullYear());
    let seen = null;
    try { seen = localStorage.getItem(SEEN); } catch { /* приватне вікно */ }
    if (!isMarch8() || seen === year || !isSpring() || calm()) return;
    clearInterval(id);
    if (!(await import('./volcano.js').then((m) => m.erupt()).catch(() => false))) return;
    try { localStorage.setItem(SEEN, year); } catch { /* приватне вікно */ }
  }, 4000);
}

export function springLoop() {
  loop(petals, 3000, 21000, 0.85);
  wake();
}
