// 8 березня в неї: гора на картині сакури вивергає сердечка (js/depth.js — сам раз після відкриття й тап по горі).
// Поштовхи й залпи, дим, лава схилом, серця-бомби → велике серце, що бʼється й розсипається. Одне полотно поверх сторінки, лише поки йде.
// Усе — чиста функція часу: draw(t) малює будь-яку мить (так само знімає тест)
import { calm } from './nysky.js';
import { sfx } from './sound.js';

const MS = 16000;
// Кратер на картинах art/season/sakura-*: частки розміру; s — масштаб гори проти високої картини (px на 900)
const PIC = { tall: { w: 900, h: 1860, x: 0.351, y: 0.41, s: 1 }, wide: { w: 1760, h: 990, x: 0.456, y: 0.41, s: 0.54 } };
// Потоки по снігу від кратера, px високої картини (ліворуч і нижче — вже сакура)
const LAVA = [[[16, 5], [34, 26], [56, 54], [80, 82], [108, 112]], [[4, 5], [16, 26], [30, 48], [46, 70]], [[24, 9], [52, 38], [88, 72], [126, 100]], [[-22, 5], [-34, 22], [-50, 40]]];
const COLORS = [['#FF9CC4', '#F2447F'], ['#FF7A9C', '#D91E57'], ['#FFD3E4', '#F58BB4'], ['#FFC2F0', '#C25BD6'], ['#FFE3A8', '#FF9A5C']];
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const heartPath = () => { const p = new Path2D(); p.moveTo(0, 0.92); p.bezierCurveTo(-1.45, -0.05, -0.85, -1.15, 0, -0.42); p.bezierCurveTo(0.85, -1.15, 1.45, -0.05, 0, 0.92); return p; };
// Контур серця: u 0…1, радіус 1
const heartAt = (u) => { const a = u * Math.PI * 2; return [Math.sin(a) ** 3 * 1.0, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]; };

export function crater() {
  const box = document.querySelector('.depth-vona .dv-mid')?.getBoundingClientRect();
  if (!box?.width) return null;
  const p = innerWidth >= innerHeight ? PIC.wide : PIC.tall;
  const k = Math.max(box.width / p.w, box.height / p.h);
  return { x: box.left + box.width / 2 + (p.x - 0.5) * p.w * k, y: box.bottom - (1 - p.y) * p.h * k, k: k * p.s };
}

function sprites(dpr) {
  const heart = heartPath();
  return COLORS.map(([a, b]) => {
    const c = document.createElement('canvas'); const R = 26 * dpr; c.width = R * 3; c.height = R * 3;
    const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.scale(R, R);
    g.shadowColor = a; g.shadowBlur = 9 * dpr;
    const f = g.createRadialGradient(-0.35, -0.45, 0.05, 0, 0, 1.2); f.addColorStop(0, '#FFFFFF'); f.addColorStop(0.22, a); f.addColorStop(1, b);
    g.fillStyle = f; g.fill(heart);
    return c;
  });
}

// Клуб диму з обʼємом: світлий бік угорі ліворуч, тінь знизу
function puffArt([light, mid, dark], dpr) {
  const c = document.createElement('canvas'); const R = 48 * dpr; c.width = R * 2; c.height = R * 2;
  const g = c.getContext('2d');
  const f = g.createRadialGradient(R * 0.78, R * 0.7, R * 0.05, R, R, R);
  f.addColorStop(0, `rgba(${light},1)`); f.addColorStop(0.45, `rgba(${mid},.86)`); f.addColorStop(0.75, `rgba(${dark},.4)`); f.addColorStop(1, `rgba(${dark},0)`);
  g.fillStyle = f; g.fillRect(0, 0, R * 2, R * 2);
  return c;
}

// Поштовхи: з кожним — залп і здригання картини (мс)
export const BLASTS = [1500, 3300, 5000, 6600, 8000];
const FINALE = 8600; // іскри збираються у велике серце
const BREAK = 12600; // серце розсипається

export function scene(cv, at) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = innerWidth; const H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const { x: X, y: Y, k } = at;
  const night = document.documentElement.hasAttribute('data-dark');
  const art = sprites(dpr);
  const smoke = night ? [puffArt(['236,176,214', '168,96,160', '92,48,120'], dpr), puffArt(['255,196,206', '206,104,150', '110,50,120'], dpr)]
    : [puffArt(['255,246,250', '252,196,220', '222,140,186'], dpr), puffArt(['255,232,226', '255,172,196', '226,128,176'], dpr)];
  let seed = 8; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const rr = (a, b) => a + (b - a) * rnd();
  const put = (img, x, y, d, rot, o) => { if (o <= 0.01 || d < 0.6) return; g.globalAlpha = Math.min(1, o); g.translate(x, y); g.rotate(rot); g.drawImage(img, -d / 2, -d / 2, d, d); g.rotate(-rot); g.translate(-x, -y); g.globalAlpha = 1; };
  const hrt = (x, y, r, i, rot, o) => put(art[i], x, y, r * 3, rot, o);
  const soft = (x, y, r, rgb, o) => { if (o <= 0 || r <= 0) return; const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${rgb},${o})`); f.addColorStop(0.5, `rgba(${rgb},${o * 0.4})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const up = Math.min(Y * 0.95, H * 0.42); const G = 520; const V = Math.sqrt(2 * G * up);
  const wide = Math.min(W * 0.62, 470);
  // Злітає швидко, а падає неквапом, погойдуючись, як пелюстка
  const fly = (j, s) => {
    const top = -j.vy / G; const fall = Math.max(0, s - top);
    return [X + j.vx * Math.min(s, top) + j.vx * 0.3 * fall + Math.sin(fall * 2.2 + j.sway) * 15 * clamp(fall),
      s < top ? Y + j.vy * s + (G * s * s) / 2 : Y - (j.vy * j.vy) / (2 * G) + 96 * fall + 18 * fall * fall, fall];
  };
  const shot = (t0, power, side, r) => ({ t0, vx: side * wide * rr(0.5, 1), vy: -V * power, r, c: Math.floor(rnd() * 5), rot: rr(-0.5, 0.5), spin: rr(-1.4, 1.4), sway: rr(0, 6) });
  const jets = [
    // Фонтан без упину
    ...Array.from({ length: 110 }, (_, i) => shot(1500 + (i / 110) * 7000, rr(0.55, 0.98), rr(-0.42, 0.42), rr(4, 9))),
    // Залпи віялом
    ...BLASTS.flatMap((t0, b) => Array.from({ length: 30 }, (_, i) => shot(t0 + rr(0, 170), rr(0.5, 1.06), ((i + 0.5) / 30) * 2 - 1, i % 6 === b % 6 ? rr(13, 18) : rr(5, 10)))),
  ];
  // Серця-бомби: летять зі шлейфом і вгорі розсипаються серцем із маленьких
  const bombs = [[1900, -0.4, 0.7], [2900, 0.72, 0.8], [4100, -0.12, 0.84], [5200, 0.46, 0.66], [6300, -0.42, 0.8], [7300, 0.24, 0.76]].map(([t0, side, power], i) => ({ ...shot(t0, power, 0, 15), vx: side * wide * 0.62, c: i % 2, ring: rr(38, 54) }));
  const plume = Array.from({ length: 46 }, (_, i) => ({ d: i * 190, side: rr(-1, 1), r: rr(20, 34), w: rr(0, 6), a: i % 2 }));
  const sparks = Array.from({ length: 90 }, (_, i) => { const t0 = BLASTS[i % 5] + rr(0, 120); return { t0, a: rr(-2.7, -0.44), v: rr(0.45, 1.1) * V, len: rr(10, 24) }; });
  const HR = Math.min(W * 0.33, up * 0.5, 165); const hx = Math.max(HR + 14, Math.min(W - HR - 14, W / 2 + (X - W / 2) * 0.55)); const hy = Math.max(92 + HR, Y - up * 0.42);
  const big = Array.from({ length: 96 }, (_, i) => { const inner = i % 3 === 2; const [a, b] = heartAt(i / 96); const q = inner ? 0.78 : 1; return { a: a * q, b: b * q, r: inner ? rr(4, 5.5) : rr(6, 8.5), c: inner ? 2 + (i % 2) * 2 : i % 2, d: rr(0, 900), from: rr(-1, 1), out: rr(0.6, 1.7), sway: rr(0, 6) }; });

  const lava = (t) => {
    const go = smooth(1500, 5600, t); const o = go * (1 - smooth(11200, 14200, t)); if (o <= 0) return;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    LAVA.forEach((pts, n) => {
      const line = clamp(go * 1.3 - n * 0.07); if (line <= 0) return;
      // Плавна стрічка, що ширшає донизу; світліша серцевина тече
      const at2 = (u) => { const v = u * (pts.length - 1); const i = Math.min(pts.length - 2, Math.floor(v)); const f = v - i; return [X + (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f + Math.sin(u * 9 + n * 2) * 1.8) * k, Y + (pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f) * k]; };
      const M = 26;
      for (const [w, rgb, al] of [[22, '255,86,140', 0.26], [11, '232,40,104', 0.95], [6.5, '255,110,120', 0.95], [2.8, '255,226,170', 1]]) {
        for (let i = 0; i < M; i += 1) {
          const u = (i / M) * line; const [ax, ay] = at2(u); const [bx, by] = at2(((i + 1) / M) * line);
          const pulse = w < 7 ? 0.62 + 0.38 * Math.sin(u * 26 - t / 130 + n) : 1;
          g.strokeStyle = `rgba(${rgb},${al * o * pulse})`; g.lineWidth = Math.max(0.7, w * k * (0.55 + 0.75 * u)); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        }
      }
      for (let i = 0; i < 3; i += 1) { const u = ((t / 2600 + i / 3 + n * 0.17) % 1) * line; const [x, y] = at2(u); hrt(x, y - 2 * k, (4 + 4 * u) * Math.max(k, 0.7), (i + n) % 2 ? 4 : 2, Math.sin(t / 300 + i) * 0.4, o); }
    });
    g.restore();
  };

  return (t) => {
    g.clearRect(0, 0, W, H);
    const heat = smooth(100, 1500, t) * (1 - smooth(10500, 13500, t));
    const boom = BLASTS.reduce((m, b) => Math.max(m, t >= b ? Math.exp(-(t - b) / 260) : 0), 0);
    soft(X, Y, (70 + 60 * boom) * Math.max(k, 0.6), '255,96,150', (night ? 0.75 : 0.5) * heat);
    // Дим клубочиться вгору й розходиться грибом
    for (const p of plume) {
      const born = 250 + p.d; const life = (t - born) / 4300; if (life <= 0 || life >= 1) continue;
      const e = 1 - (1 - life) ** 2;
      put(smoke[p.a], X + p.side * (6 + 78 * e * e) * Math.max(k, 0.7) + Math.sin(t / 700 + p.w) * 5, Y - up * 0.62 * e, p.r * (0.7 + 2.7 * e) * Math.max(k, 0.75), p.w + life, Math.min(1, life * 7) * (1 - life) * (night ? 0.85 : 0.95));
    }
    lava(t);
    // Жерло
    g.save(); g.translate(X, Y + 3 * k); g.scale(1, 0.3); soft(0, 0, 42 * k * (1 + 0.35 * boom), '255,70,120', heat); soft(0, 0, 28 * k * (1 + 0.5 * boom), '255,240,200', heat); g.restore();
    soft(X, Y - 6, 150 * boom * Math.max(k, 0.6), '255,240,214', 0.9 * boom);
    g.lineCap = 'round';
    for (const q of sparks) {
      const s = (t - q.t0) / 1000; if (s < 0 || s > 0.9) continue;
      const vx = Math.cos(q.a) * q.v; const vy = Math.sin(q.a) * q.v + G * s; const x = X + vx * s; const y = Y + Math.sin(q.a) * q.v * s + (G * s * s) / 2; const n = Math.hypot(vx, vy) || 1;
      g.strokeStyle = `rgba(255,${night ? 214 : 170},${night ? 150 : 90},${1 - s / 0.9})`; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x - (vx / n) * q.len, y - (vy / n) * q.len); g.stroke();
    }
    const tail = 1 - smooth(MS - 1400, MS - 100, t);
    for (const j of jets) {
      const s = (t - j.t0) / 1000; if (s < 0) continue;
      const [x, y, fall] = fly(j, s);
      if (y > H + 30) continue;
      hrt(x, y, j.r * clamp(0.35 + s * 1.6), j.c, j.rot + j.spin * Math.min(s, 1.6) * 0.7 + Math.sin(fall * 2 + j.sway) * 0.25, clamp(s * 7) * tail);
    }
    for (const j of bombs) {
      const s = (t - j.t0) / 1000; const top = -j.vy / G; if (s < 0) continue;
      if (s < top) {
        for (let i = 7; i >= 0; i -= 1) { const q = s - i * 0.045; if (q < 0) continue; const [x, y] = fly(j, q); hrt(x, y, j.r * (1 - i * 0.11), i ? 4 : j.c, Math.sin(q * 9) * 0.3, i ? 0.42 - i * 0.05 : 1); }
        continue;
      }
      const q = (s - top) / 2.3; if (q > 1) continue;
      const [x, y] = fly(j, top); const e = 1 - (1 - q) ** 3;
      soft(x, y, 80 * (1 - q), '255,226,214', 0.9 * (1 - q) ** 3);
      for (let i = 0; i < 26; i += 1) { const [a, b] = heartAt(i / 26); hrt(x + a * j.ring * e, y + b * j.ring * e + 46 * q * q, 5.6 * (1 - 0.4 * q), i % 2 ? j.c : 4, 0, 1 - q ** 3); }
    }
    // Фінал: іскри з жерла збираються у велике серце, воно двічі «бʼється» й розсипається
    if (t > FINALE) {
      const beatAt = (b) => { const d = (t - b) / 420; return d > 0 && d < 1 ? Math.sin(d * Math.PI) : 0; };
      const beat = 1 + 0.13 * (beatAt(10800) + 0.6 * beatAt(11150) + beatAt(11900) + 0.6 * beatAt(12250));
      const gone = Math.max(0, t - BREAK) / 1000;
      const full = smooth(FINALE + 700, FINALE + 2000, t) * (1 - smooth(BREAK, BREAK + 500, t));
      soft(hx, hy, HR * 1.35 * beat, '255,120,170', (night ? 0.5 : 0.42) * full);
      for (const p of big) {
        const q = smooth(FINALE + p.d, FINALE + 1500 + p.d, t); if (!q) continue;
        const bx = hx + p.a * HR * beat; const by = hy + p.b * HR * beat;
        const x = X + (bx - X) * q + Math.sin(q * Math.PI) * p.from * 90 + p.a * 120 * p.out * (1 - Math.exp(-gone * 2)) + Math.sin(gone * 2.4 + p.sway) * 12 * clamp(gone);
        const y = Y + (by - Y) * q + p.b * 70 * p.out * (1 - Math.exp(-gone * 2)) + 95 * gone * gone * 0.7;
        hrt(x, y, p.r * (0.5 + 0.5 * q) * (1 + (beat - 1) * 2), p.c, Math.sin(gone * 2 + p.sway) * 0.5 * clamp(gone), Math.min(1, q * 5) * tail);
      }
    }
  };
}

// Земля здригається з кожним поштовхом: окрема властивість translate — нахил фону (transform) не чіпає
function quake() {
  const el = document.querySelector('.depth-vona .dv-mid');
  return BLASTS.map((delay, i) => el.animate(Array.from({ length: 11 }, (_, n) => { const v = (1 - n / 10) * (i ? 3.4 : 5); return { translate: `${(n % 2 ? v : -v).toFixed(1)}px ${(n % 3 ? v * 0.5 : -v * 0.5).toFixed(1)}px` }; }), { duration: 620, delay }));
}

let busy = false;
// tap — від дотику (тоді й звук: без жесту браузер його не дає)
export function erupt(tap = false) {
  const at = crater();
  if (busy || !at || calm()) return false;
  busy = true;
  const cv = Object.assign(document.createElement('canvas'), { className: 'volcano' });
  cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const draw = scene(cv, at);
  if (tap) sfx('love');
  const shakes = quake();
  const t0 = performance.now();
  const stop = () => { cv.remove(); shakes.forEach((a) => a.cancel()); busy = false; };
  const step = (now) => {
    const t = now - t0;
    // Відкрили вікно чи сховали застосунок — прибираємо
    if (t > MS || calm()) { stop(); return; }
    draw(t);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return true;
}
