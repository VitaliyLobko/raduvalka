// Політ снігура й синички з ялинки, клину журавлів, чайки з пляжу (тап, js/depth.js): летить копія поверх сторінки, сама пташка тим часом схована.
// Як у справжніх дрібних пташок: серія змахів — вгору, крила складено — ковзає вниз. Лише transform/opacity (WAAPI)
import { h } from './ui.js';
import { calm, rnd, px } from './nysky.js';

const BODY = {
  finch: '<path d="M-9-2L-24-1L-23 3L-8 3Z" fill="#3A3552"/><path d="M-12 1Q-8-8 4-7Q12-6 11 0Q8 7-1 7Q-9 6-12 1Z" fill="#9AA3C4"/><path d="M-3 6.5Q4-3 11-3Q13 3 6 6Q1 7.8-3 6.5Z" fill="#EE5F7B"/><circle cx="11" cy="-4" r="5.6" fill="#332E4A"/><path d="M15.5-5.5L20.5-3L15.5-1.8Z" fill="#4A4560"/><circle cx="13" cy="-5.3" r="1.1" fill="#fff"/>',
  tit: '<path d="M-9-2L-24-2L-23 2L-8 3Z" fill="#2F5FA8"/><path d="M-10 0L-23 0" stroke="#BFD6F6" stroke-width=".9"/><path d="M-12 1Q-8-8 4-7Q12-6 11 0Q8 7-1 7Q-9 6-12 1Z" fill="#FFD21F"/><path d="M-12 1Q-8-8 4-7L8-6Q0-3-12 1Z" fill="#8FA84A"/><path d="M11 0Q8 6-3 7Q6 3 8-2Z" fill="#1F2238"/><circle cx="11" cy="-4" r="5.6" fill="#1F2238"/><path d="M6.5-3Q9-5.5 13-4Q14-1.8 12 0Q8 .5 6.5-3Z" fill="#fff"/><path d="M16-5.5L20-3.5L16-2.5Z" fill="#4A4D66"/><circle cx="13.2" cy="-5.8" r="1.1" fill="#fff"/><circle cx="13.4" cy="-5.8" r=".6" fill="#0B0C18"/>',
  swallow: '<path d="M-8-3L-26-5L-13 0L-25 5L-7 3Z" fill="#1B2452"/><path d="M-12 1Q-8-8 4-7Q12-6 11 0Q8 6-1 6Q-9 5-12 1Z" fill="#FFF6EE"/><path d="M-12 1Q-8-8 4-7L10-6Q2-2-12 1Z" fill="#2B3A78"/><circle cx="11" cy="-4" r="5.4" fill="#24316B"/><path d="M7 0Q13 2 16.4-3.5Q11-4 7 0Z" fill="#D9603C"/><path d="M16-5.2L19.5-3.4L16-2.5Z" fill="#33364F"/><circle cx="13.2" cy="-5.6" r="1" fill="#fff"/>',
  gull: '<path d="M-10-1.500L-26-5Q-24-1-26 3.500L-10 3Z" fill="#fff"/><path d="M-26-5Q-24-1-26 3.500L-16 2.500Q-19-.5-26-5Z" fill="#D8E1EA"/><path d="M-17 .5Q-7-7 5-7Q14-8 15-1Q11 7-1 7.500Q-11 6.500-17 .5Z" fill="#fff"/><path d="M-17 .5Q-7 4 1 3.500Q10 3 15-1Q11 7-1 7.500Q-11 6.500-17 .5Z" fill="#D8E1EA"/><circle cx="14" cy="-3.500" r="5" fill="#fff"/><path d="M18-5Q23-5 25-2.500Q24.500-.8 23-1.200Q21-2 18-2Z" fill="#F6B73C"/><circle cx="22.500" cy="-2.300" r=".8" fill="#E0503C"/><circle cx="15.500" cy="-4.600" r="1" fill="#1C2233"/>',
  crane: '<path d="M-10 1L-31 2.500M-10 2.500L-30 4.500" stroke="#3B3946" stroke-width="1.300" stroke-linecap="round"/><path d="M-9-1Q-17-1-20 4Q-14 6-7 3Z" fill="#4C4E5E"/><path d="M8-3.500Q17-4 25-5.500L25-2.800Q17 .5 8 2Z" fill="#5B5E70"/><path d="M-14 1Q-8-5.500 2-5Q10-4.500 13-1.500Q8 4.500 0 4.500Q-9 5-14 1Z" fill="#AEB4C2"/><path d="M-14 1Q-4 2 13-1.500Q8 4.500 0 4.500Q-9 5-14 1Z" fill="#8D93A5"/><circle cx="25.500" cy="-4.400" r="2.500" fill="#33343F"/><path d="M20-3.600Q23-5 26-3.600" stroke="#fff" stroke-width="1.100" fill="none"/><path d="M24.500-6.700Q26-7.600 27.400-6" stroke="#D8432F" stroke-width="1.300" fill="none"/><path d="M27.500-5.300L33.500-3.300L27.500-3.200Z" fill="#8A7A5C"/>',
};
const WING = { finch: ['#5A5F82', '#3A3552'], tit: ['#2F6FC4', '#1E4A8C'], swallow: ['#33468F', '#1B2452'] };
// Крило розкрите вгору від плеча (0, 0); змах — scaleY від 1 до −0,85
const wing = ([a, b]) => `<path d="M5 0Q4-13-7-22Q-9-17-12-17Q-12-13-14-11Q-13-8-14-5Q-11-2-7 0Z" fill="${b}"/><path d="M5 0Q3-10-4-15Q-6-9-8-7Q-8-2-6 0Z" fill="${a}"/><path d="M-8-7Q-4-7 1-8" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
// Чайка: крило довге й вузьке, з чорним кінцем
const LONG = '<path d="M7 0Q8-12 0-20Q-6-29-19-37Q-17-26-14-19Q-13-8-8 0Z" fill="#B4C3D3"/><path d="M7 0Q8-12 0-20Q-4-25-10-30Q-8-18-6-12Q-4-5 0 0Z" fill="#93A8BE"/><path d="M-6-27Q-12-33-19-37Q-18-31-16.500-25.500Q-12-25-6-27Z" fill="#2E3648"/><path d="M-14-19Q-13-8-8 0" stroke="#fff" stroke-width="1.400" fill="none"/>';
// Журавель: крило широке, махові пера на кінці — пальцями
const BROAD = '<path d="M8 0Q11-12 5-21Q1-31-4-40Q-8-37-8-32Q-12-37-14-35Q-15-31-13-27Q-18-31-19-28Q-19-24-16-20Q-20-21-20-18Q-16-8-9 0Z" fill="#3F414F"/><path d="M8 0Q11-12 5-21Q2-28-2-34Q-5-27-8-21Q-11-10-7 0Z" fill="#B9BFCC"/><path d="M8 0Q11-12 5-21Q3-26 1-29Q1-14-1 0Z" fill="#D3D8E1"/>';
const LARGE = { gull: LONG, crane: BROAD };
const wingOf = (kind) => LARGE[kind] || wing(WING[kind]);
const svg = (s) => `<svg viewBox="-26 -26 52 52">${s}</svg>`;

// Гладка крива через точки (Кетмулл — Ром), рівномірно за довжиною
function curve(pts) {
  const at = (u) => {
    const i = Math.min(pts.length - 2, Math.floor(u)); const t = u - i;
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
  };
  const M = 160; const line = Array.from({ length: M + 1 }, (_, i) => at((i / M) * (pts.length - 1)));
  const len = [0];
  for (let i = 1; i <= M; i += 1) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return (s) => {
    const L = Math.max(0, Math.min(1, s)) * len[M];
    let i = len.findIndex((v) => v >= L); if (i < 1) i = 1;
    const k = (L - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return [0, 1].map((n) => line[i - 1][n] + (line[i][n] - line[i - 1][n]) * k);
  };
}

// cycle — серія змахів і ковзання, мс; beat — один змах; work — частка змахів у циклі; soft — як плавно міняється крило.
// Дрібні пташки ковзають зі складеними крилами (glide 0), чайка ширяє з розкритими
const SMALL = { cycle: 860, beat: 150, step: 25, work: 0.68, glide: 0, soft: 1 };
const STYLE = { gull: { cycle: 3600, beat: 600, step: 50, work: 0.5, glide: 0.6, soft: 0.45 } };

// ease — як швидко йде вздовж шляху; size(t) — далі менша; busy(ms) — махати без ковзання (зліт, посадка)
function fly(kind, pts, { ms, ease, size, busy, shift = 0 }) {
  const path = curve(pts); const st = STYLE[kind] || SMALL;
  const box = h('div', { class: 'bird-fly', 'aria-hidden': 'true' });
  const bird = h('span', { class: 'bird' });
  const far = h('i', { class: 'bird-wing is-far', html: svg(wingOf(kind)) });
  const near = h('i', { class: 'bird-wing', html: svg(wingOf(kind)) });
  bird.dataset.kind = kind;
  bird.append(far, h('i', { html: svg(BODY[kind]) }), near);
  box.append(bird);
  document.body.append(box);
  const n = Math.round(ms / st.step);
  let want = Math.sign(path(0.03)[0] - path(0)[0]) || 1;
  let face = want;
  let tilt = 0;
  const way = []; const flap = []; let open = 1;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const now = t * ms + shift;
    const [x, y] = path(ease(t));
    const [x2, y2] = path(ease(Math.min(1, t + 0.02))); const [x1, y1] = path(ease(Math.max(0, t - 0.02)));
    const dx = x2 - x1; const dy = y2 - y1;
    // Розворот — швидко довкола себе й лише коли справді летить в інший бік; угору — повним профілем
    if (Math.abs(dx) > Math.hypot(dx, dy) * 0.3) want = Math.sign(dx);
    face += Math.max(-0.22, Math.min(0.22, want - face));
    const nose = Math.max(-34, Math.min(30, (Math.atan2(dy, Math.abs(dx) + 1) * 180) / Math.PI));
    tilt += (nose - tilt) * 0.2;
    const ph = (now % st.cycle) / st.cycle; const beat = busy(now) || ph < st.work;
    const edge = Math.min(1, t * 8, (1 - t) * 8);
    const bob = Math.cos(ph * 2 * Math.PI) * 7 * edge;
    const side = Math.abs(face) < 0.22 ? 0.22 * (face < 0 ? -1 : 1) : face;
    way.push({ transform: `translate(${x.toFixed(1)}px, ${(y + bob).toFixed(1)}px) scale(${(side * size(t)).toFixed(3)}, ${size(t).toFixed(3)}) rotate(${tilt.toFixed(1)}deg)` });
    // Крила: ковзає — складені до тіла (fold) чи розкриті
    const b = (now % st.beat) / st.beat;
    open += ((beat ? 0.08 + 0.92 * Math.cos(b * 2 * Math.PI) : st.glide || 0.16) - open) * st.soft;
    flap.push([open, !beat && !st.glide]);
  }
  const wings = (k, turn) => flap.map(([v, fold]) => ({ transform: `rotate(${(turn - (fold ? 34 : 0)).toFixed(0)}deg) scaleY(${(v * k).toFixed(2)})` }));
  near.animate(wings(1, 0), { duration: ms, fill: 'both' });
  far.animate(wings(0.86, 12), { duration: ms, fill: 'both' });
  const done = bird.animate(way, { duration: ms, fill: 'both' }).finished;
  return done.catch(() => {}).then(() => box.remove());
}

// Гілка струснулась: осипається кілька сніжинок, навесні — пелюсток; з-під чайки — пісок
function puff(x, y, sand) {
  const box = h('div', { class: `bird-fly${sand ? ' is-sand' : document.documentElement.classList.contains('is-spring') ? ' is-petals' : ''}`, 'aria-hidden': 'true' });
  for (let i = 0; i < 9; i += 1) {
    const s = h('b');
    const [a, d] = [x + rnd(-14, 14), rnd(26, 60)];
    s.animate([{ opacity: 0.95, transform: `translate(${px(a)}, ${px(y)}) scale(${rnd(0.6, 1.3).toFixed(2)})` }, { opacity: 0, transform: `translate(${px(a + rnd(-10, 10))}, ${px(y + d)}) scale(.4)` }], { duration: rnd(700, 1200), delay: rnd(0, 160), easing: 'ease-in', fill: 'both' });
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 1500);
}

const seat = (f) => { const r = f.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; };

export async function flyAway(f) {
  const from = seat(f);
  if (!from || f.dataset.away || calm()) return;
  f.dataset.away = '1';
  const kind = f.dataset.bird; const gull = kind === 'gull'; const slow = gull ? 1.4 : 1; const big = gull ? 1.15 : 1;
  const W = innerWidth; const H = innerHeight; const [x, y] = from;
  f.style.visibility = 'hidden';
  puff(x, y + (gull ? 14 : 8), gull);
  // Зліт угору, коло над галявиною й геть за край, меншаючи
  const cx = W * rnd(0.52, 0.64); const cy = H * rnd(0.36, 0.44); const r = Math.min(W * 0.2, 110);
  await fly(kind, [from, [x + 26, y - 46], [x + (cx - x) * 0.55, y - (y - cy) * 0.62], [cx + r, cy + 10], [cx + r * 0.5, cy - r * 0.85], [cx - r * 0.7, cy - r * 0.6], [cx - r * 0.5, cy + r * 0.15], [cx + r * 0.7, cy - r * 0.1], [W + 60, H * rnd(0.14, 0.24)]],
    { ms: 5200 * slow, ease: (t) => t ** 1.18, size: (t) => big * 1.05 + 0.25 * Math.sin(Math.min(1, t * 1.6) * Math.PI) - 0.25 * t, busy: (ms) => ms < 700 * slow ** 3 });
  setTimeout(async () => {
    const to = seat(f);
    // Вікно поверх, інша вкладка чи інша тема — просто знову сидить
    if (to && !calm()) {
      const [a, b] = to;
      await fly(kind, [[W + 50, H * rnd(0.12, 0.22)], [W * 0.72, H * 0.3], [a + (W - a) * 0.34, b - H * 0.12], [a + 58, b + 12], [a + 20, b - 10], [a, b]],
        { ms: 3600 * slow, ease: (t) => 1 - (1 - t) ** 1.7, size: (t) => (0.75 + 0.3 * t) * big, busy: (ms) => ms > 2300 * slow });
      puff(a, b + (gull ? 14 : 8), gull);
      f.classList.add('is-left');
      f.animate([{ transform: 'translateY(-3px) rotate(-6deg)' }, { transform: 'translateY(2px) rotate(3deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
    f.style.visibility = '';
    delete f.dataset.away;
  }, rnd(14000, 24000));
}

// Зграйка чайок через усе небо: різні за віддаллю, кожна махає у свій час
let flocking = false;
export async function gulls(y0) {
  if (flocking || calm()) return;
  flocking = true;
  const back = Math.random() < 0.5; const W = innerWidth;
  await Promise.all([[0, 0, 0.95], [60, 24, 0.72], [92, -22, 0.6], [150, 34, 0.5]].map(([dx, dy, sc]) => {
    const pts = [-60 - dx, W * 0.3 - dx * 0.8, W * 0.68 - dx * 0.6, W + 60].map((x, i) => [back ? W - x : x, y0 + dy - [0, 34, 52, 26][i] + rnd(-8, 8)]);
    return fly('gull', pts, { ms: (W > 800 ? 12000 : 8200) + dx * 9, ease: (t) => t, size: () => sc, busy: () => false, shift: rnd(0, 1800) });
  }));
  flocking = false;
}

// Клин журавлів: пливе цілий, одним рухом; кожен лише махає, такт біжить від ватажка назад. Глибокий змах униз, легкий — угору
export function wedge({ box, at }) {
  const wide = innerWidth > 800; const n = wide ? 11 : 9; const back = Math.random() < 0.5;
  const y = innerHeight * rnd(0.15, 0.24); const size = wide ? 46 : 32;
  const flock = h('i', { class: 'crane-flock' });
  const CYCLE = 5600; const N = 56;
  const beat = (k, turn) => Array.from({ length: N + 1 }, (_, i) => {
    const t = (i / N) * 7; const soft = Math.min(1, Math.max(0, Math.min(t, 5 - t) * 2));
    const open = t < 5 ? 0.1 + 0.82 * Math.cos((t % 1) ** 0.85 * 2 * Math.PI) : 0.62;
    return { transform: `rotate(${turn}deg) scaleY(${((0.62 + (open - 0.62) * soft) * k).toFixed(2)})` };
  });
  const [near, far] = [beat(1, 0), beat(0.84, 12)];
  for (let i = 0; i < n; i += 1) {
    const row = Math.ceil(i / 2); const w = size * (1 - row * 0.045);
    const parts = [h('i', { class: 'bird-wing is-far', html: svg(BROAD) }), h('i', { html: svg(BODY.crane) }), h('i', { class: 'bird-wing', html: svg(BROAD) })];
    const c = h('span', { class: 'bird' }, ...parts);
    c.dataset.kind = 'crane';
    c.style.cssText = `width:${px(w)};height:${px(w)};left:${px(-row * size * 0.86 + rnd(-3, 3))};top:${px((i % 2 ? -1 : 1) * row * size * 0.34 + rnd(-2, 2))}`;
    const timing = { duration: CYCLE, delay: -CYCLE + row * 190 + (i % 2) * 70, iterations: 6, easing: 'linear' };
    parts[0].animate(far, timing); parts[2].animate(near, timing);
    flock.append(c);
  }
  const tail = (n / 2) * size; const from = -size; const to = innerWidth + tail + size;
  const face = back ? -1 : 1;
  flock.animate(Array.from({ length: 9 }, (_, i) => { const t = i / 8; const x = from + (to - from) * t; return { transform: `translate(${at(back ? innerWidth - x : x, 0)[0].toFixed(1)}px, ${at(0, y - t * 46 - Math.sin(t * Math.PI * 2) * 9)[1].toFixed(1)}px) scaleX(${face})` }; }), { duration: 20000, easing: 'linear', fill: 'both' });
  box.append(flock);
}
