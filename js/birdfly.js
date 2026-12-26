// Політ снігура й синички з ялинки (тап, js/depth.js): летить копія поверх сторінки, сама пташка тим часом схована.
// Як у справжніх дрібних пташок: серія змахів — вгору, крила складено — ковзає вниз. Лише transform/opacity (WAAPI)
import { h } from './ui.js';
import { calm, rnd, px } from './nysky.js';

const BODY = {
  finch: '<path d="M-9-2L-24-1L-23 3L-8 3Z" fill="#3A3552"/><path d="M-12 1Q-8-8 4-7Q12-6 11 0Q8 7-1 7Q-9 6-12 1Z" fill="#9AA3C4"/><path d="M-3 6.5Q4-3 11-3Q13 3 6 6Q1 7.8-3 6.5Z" fill="#EE5F7B"/><circle cx="11" cy="-4" r="5.6" fill="#332E4A"/><path d="M15.5-5.5L20.5-3L15.5-1.8Z" fill="#4A4560"/><circle cx="13" cy="-5.3" r="1.1" fill="#fff"/>',
  tit: '<path d="M-9-2L-24-2L-23 2L-8 3Z" fill="#2F5FA8"/><path d="M-10 0L-23 0" stroke="#BFD6F6" stroke-width=".9"/><path d="M-12 1Q-8-8 4-7Q12-6 11 0Q8 7-1 7Q-9 6-12 1Z" fill="#FFD21F"/><path d="M-12 1Q-8-8 4-7L8-6Q0-3-12 1Z" fill="#8FA84A"/><path d="M11 0Q8 6-3 7Q6 3 8-2Z" fill="#1F2238"/><circle cx="11" cy="-4" r="5.6" fill="#1F2238"/><path d="M6.5-3Q9-5.5 13-4Q14-1.8 12 0Q8 .5 6.5-3Z" fill="#fff"/><path d="M16-5.5L20-3.5L16-2.5Z" fill="#4A4D66"/><circle cx="13.2" cy="-5.8" r="1.1" fill="#fff"/><circle cx="13.4" cy="-5.8" r=".6" fill="#0B0C18"/>',
  swallow: '<path d="M-8-3L-26-5L-13 0L-25 5L-7 3Z" fill="#1B2452"/><path d="M-12 1Q-8-8 4-7Q12-6 11 0Q8 6-1 6Q-9 5-12 1Z" fill="#FFF6EE"/><path d="M-12 1Q-8-8 4-7L10-6Q2-2-12 1Z" fill="#2B3A78"/><circle cx="11" cy="-4" r="5.4" fill="#24316B"/><path d="M7 0Q13 2 16.4-3.5Q11-4 7 0Z" fill="#D9603C"/><path d="M16-5.2L19.5-3.4L16-2.5Z" fill="#33364F"/><circle cx="13.2" cy="-5.6" r="1" fill="#fff"/>',
};
const WING = { finch: ['#5A5F82', '#3A3552'], tit: ['#2F6FC4', '#1E4A8C'], swallow: ['#33468F', '#1B2452'] };
// Крило розкрите вгору від плеча (0, 0); змах — scaleY від 1 до −0,85
const wing = ([a, b]) => `<path d="M5 0Q4-13-7-22Q-9-17-12-17Q-12-13-14-11Q-13-8-14-5Q-11-2-7 0Z" fill="${b}"/><path d="M5 0Q3-10-4-15Q-6-9-8-7Q-8-2-6 0Z" fill="${a}"/><path d="M-8-7Q-4-7 1-8" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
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

const CYCLE = 860; // серія змахів і ковзання, мс
const BEAT = 150; // один змах
const STEP = 25;

// ease — як швидко йде вздовж шляху; size(t) — далі менша; busy(ms) — махати без ковзання (зліт, посадка)
function fly(kind, pts, { ms, ease, size, busy }) {
  const path = curve(pts);
  const box = h('div', { class: 'bird-fly', 'aria-hidden': 'true' });
  const bird = h('span', { class: 'bird' });
  const far = h('i', { class: 'bird-wing is-far', html: svg(wing(WING[kind])) });
  const near = h('i', { class: 'bird-wing', html: svg(wing(WING[kind])) });
  bird.append(far, h('i', { html: svg(BODY[kind]) }), near);
  box.append(bird);
  document.body.append(box);
  const n = Math.round(ms / STEP);
  let want = Math.sign(path(0.03)[0] - path(0)[0]) || 1;
  let face = want;
  let tilt = 0;
  const way = []; const flap = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const now = t * ms;
    const [x, y] = path(ease(t));
    const [x2, y2] = path(ease(Math.min(1, t + 0.02))); const [x1, y1] = path(ease(Math.max(0, t - 0.02)));
    const dx = x2 - x1; const dy = y2 - y1;
    // Розворот — швидко довкола себе й лише коли справді летить в інший бік; угору — повним профілем
    if (Math.abs(dx) > Math.hypot(dx, dy) * 0.3) want = Math.sign(dx);
    face += Math.max(-0.22, Math.min(0.22, want - face));
    const nose = Math.max(-34, Math.min(30, (Math.atan2(dy, Math.abs(dx) + 1) * 180) / Math.PI));
    tilt += (nose - tilt) * 0.2;
    const ph = (now % CYCLE) / CYCLE; const beat = busy(now) || ph < 0.68;
    const edge = Math.min(1, t * 8, (1 - t) * 8);
    const bob = Math.cos(ph * 2 * Math.PI) * 7 * edge;
    const side = Math.abs(face) < 0.22 ? 0.22 * (face < 0 ? -1 : 1) : face;
    way.push({ transform: `translate(${x.toFixed(1)}px, ${(y + bob).toFixed(1)}px) scale(${(side * size(t)).toFixed(3)}, ${size(t).toFixed(3)}) rotate(${tilt.toFixed(1)}deg)` });
    // Крила: змах униз різкіший за підйом; ковзає — притиснуті до тіла
    const b = (now % BEAT) / BEAT;
    flap.push(beat ? 0.08 + 0.92 * Math.cos(b * 2 * Math.PI) : 0.16);
  }
  const wings = (k, turn) => flap.map((v) => ({ transform: `rotate(${(turn - (v < 0.17 && v > 0.15 ? 34 : 0)).toFixed(0)}deg) scaleY(${(v * k).toFixed(2)})` }));
  near.animate(wings(1, 0), { duration: ms, fill: 'both' });
  far.animate(wings(0.86, 12), { duration: ms, fill: 'both' });
  const done = bird.animate(way, { duration: ms, fill: 'both' }).finished;
  return done.catch(() => {}).then(() => box.remove());
}

// Гілка струснулась: осипається кілька сніжинок, навесні — пелюсток
function puff(x, y) {
  const box = h('div', { class: `bird-fly${document.documentElement.classList.contains('is-spring') ? ' is-petals' : ''}`, 'aria-hidden': 'true' });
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
  const kind = f.dataset.bird;
  const W = innerWidth; const H = innerHeight; const [x, y] = from;
  f.style.visibility = 'hidden';
  puff(x, y + 8);
  // Зліт угору, коло над галявиною й геть за край, меншаючи
  const cx = W * rnd(0.52, 0.64); const cy = H * rnd(0.36, 0.44); const r = Math.min(W * 0.2, 110);
  await fly(kind, [from, [x + 26, y - 46], [x + (cx - x) * 0.55, y - (y - cy) * 0.62], [cx + r, cy + 10], [cx + r * 0.5, cy - r * 0.85], [cx - r * 0.7, cy - r * 0.6], [cx - r * 0.5, cy + r * 0.15], [cx + r * 0.7, cy - r * 0.1], [W + 60, H * rnd(0.14, 0.24)]],
    { ms: 5200, ease: (t) => t ** 1.18, size: (t) => 1.05 + 0.25 * Math.sin(Math.min(1, t * 1.6) * Math.PI) - 0.25 * t, busy: (ms) => ms < 700 });
  setTimeout(async () => {
    const to = seat(f);
    // Вікно поверх, інша вкладка чи інша тема — просто знову сидить
    if (to && !calm()) {
      const [a, b] = to;
      await fly(kind, [[W + 50, H * rnd(0.12, 0.22)], [W * 0.72, H * 0.3], [a + (W - a) * 0.34, b - H * 0.12], [a + 58, b + 12], [a + 20, b - 10], [a, b]],
        { ms: 3600, ease: (t) => 1 - (1 - t) ** 1.7, size: (t) => 0.75 + 0.3 * t, busy: (ms) => ms > 2300 });
      puff(a, b + 8);
      f.classList.add('is-left');
      f.animate([{ transform: 'translateY(-3px) rotate(-6deg)' }, { transform: 'translateY(2px) rotate(3deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
    f.style.visibility = '';
    delete f.dataset.away;
  }, rnd(14000, 24000));
}
