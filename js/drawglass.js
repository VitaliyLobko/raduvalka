// «Замёрзшее стекло» в «Рисунке»: іній, слід пальця, краплі. Лінії — маска: де вели, там видно вікно; гумка знову морозить
import { LINE_K } from './drawink.js';

export const GLASS = [['lights', 'Огоньки'], ['aurora', 'Сияние'], ['photo', 'Фото']];
export const viewUrl = (k) => new URL(`../art/season/glass-${k}.webp`, import.meta.url).href;
export const FREEZE_MS = 1500;
const DRIP_MS = 1300;
const RIM = 9;
// Протирання пальцем у того, хто дивиться
export const WIPE = 46;

const pics = new Map();
const pic = (k) => {
  if (!pics.has(k)) pics.set(k, (async () => { const i = new Image(); i.src = viewUrl(k); await i.decode(); return i; })().catch(() => { pics.delete(k); return null; }));
  return pics.get(k);
};
const board = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function cover(x, img, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const k = Math.max(w / iw, h / ih);
  x.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
}

// Товста лінія — крапля з найнижчої точки. Не більше трьох; стерта гумкою — без краплі
function drips(s) {
  const out = [];
  s.forEach(([c, w, p], n) => {
    if (c < 0 || w !== 28 || out.length > 2) return;
    let low = 0;
    let top = p[1];
    for (let i = 0; i < p.length; i += 3) { if (p[i + 1] > p[low + 1]) low = i; top = Math.min(top, p[i + 1]); }
    if (p[low + 1] - top < 60) return;
    const [x, y] = [p[low], p[low + 1]];
    const gone = s.slice(n + 1).some(([e, ew, q]) => (e < 0 || ew >= WIPE) && q.some((v, i) => i % 3 === 0 && Math.hypot(v - x, q[i + 1] - y) < ew));
    if (!gone && y < 900 && !out.some((d) => Math.abs(d.x - x) < 60)) out.push({ n, x, y, len: 46 + ((x * 7 + y * 3) % 30), w: w * LINE_K });
  });
  return out;
}

// w, h — точки полотна; W — ширина аркуша в одиницях рисунка
export async function glassPane(kind, photo, w, h, W) {
  const [view, frost] = await Promise.all([kind === 'photo' ? photo : pic(kind), pic('frost')]);
  const sharp = board(w, h);
  const s = sharp.getContext('2d');
  s.fillStyle = '#231A45';
  s.fillRect(0, 0, w, h);
  if (view) cover(s, view, w, h);
  // Фото буває світле — притемнюємо, щоб слід читався
  if (kind === 'photo') { s.fillStyle = 'rgba(24, 14, 44, .3)'; s.fillRect(0, 0, w, h); }
  const ice = board(w, h);
  const i = ice.getContext('2d');
  // Розмите вікно — зменшенням, не filter: працює всюди
  const tiny = board(26, 32);
  tiny.getContext('2d').drawImage(sharp, 0, 0, 26, 32);
  i.imageSmoothingQuality = 'high';
  i.drawImage(tiny, 0, 0, w, h);
  i.fillStyle = frost ? 'rgba(255, 255, 255, .1)' : 'rgba(222, 235, 250, .7)';
  i.fillRect(0, 0, w, h);
  if (frost) i.drawImage(frost, 0, 0, w, h);
  const mix = board(w, h);
  const m = mix.getContext('2d');
  const k = w / W;
  // x — полотно; mask і rim — шари ліній; live(ctx, extra) — лінія, яку ведуть; frozen 0…1; drops — [{x, y, len, w, t}]
  return function draw(x, { mask, rim, live, frozen = 1, drops = [] }) {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(sharp, 0, 0);
    if (frozen <= 0) return;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, w, h);
    m.drawImage(ice, 0, 0);
    m.globalAlpha = 0.8;
    m.drawImage(rim, 0, 0);
    m.setTransform(k, 0, 0, k, 0, 0);
    live?.(m, RIM);
    m.lineCap = 'round';
    const trail = (d, extra) => { const e = 1 - (1 - d.t) ** 3; m.beginPath(); m.moveTo(d.x, d.y); m.lineTo(d.x + 1, d.y + d.len * e); m.lineWidth = d.w * 0.38 + extra; m.strokeStyle = '#fff'; m.stroke(); return d.y + d.len * e; };
    for (const d of drops) if (d.t > 0) trail(d, 5);
    m.globalAlpha = 1;
    m.globalCompositeOperation = 'destination-out';
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.drawImage(mask, 0, 0);
    m.setTransform(k, 0, 0, k, 0, 0);
    live?.(m, 0);
    for (const d of drops) if (d.t > 0) trail(d, 0);
    // Мороз іде від країв: посередині лишається вікно, що стягується
    if (frozen < 1) {
      const r = (1 - frozen) * 640;
      for (let n = 0; n < 9; n += 1) {
        const a = n * 0.698;
        const q = n ? r * 0.62 : 0;
        const [cx, cy, cr] = [400 + Math.cos(a) * q * 0.8, 500 + Math.sin(a) * q, Math.max(1, r * (n ? 0.5 + 0.17 * Math.sin(n * 2.4) : 0.85))];
        const g = m.createRadialGradient(cx, cy, cr * 0.45, cx, cy, cr);
        g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        m.fillStyle = g;
        m.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
      }
    }
    x.drawImage(mix, 0, 0);
    x.setTransform(k, 0, 0, k, 0, 0);
    for (const d of drops) {
      if (!d.t) continue;
      const y = d.y + d.len * (1 - (1 - d.t) ** 3);
      const r = d.w * 0.34;
      const g = x.createRadialGradient(d.x - r * 0.3, y - r * 0.4, 0.5, d.x + 1, y, r * 1.2);
      g.addColorStop(0, 'rgba(255, 255, 255, .95)'); g.addColorStop(0.35, 'rgba(255, 255, 255, .15)'); g.addColorStop(0.85, 'rgba(20, 40, 80, .3)'); g.addColorStop(1, 'rgba(255, 255, 255, .5)');
      x.fillStyle = g;
      x.beginPath(); x.arc(d.x + 1, y, r, 0, 7); x.fill();
    }
  };
}

// Краплі з часом: born(n) — коли домалювали лінію n (0 — давно)
export const dropsAt = (s, born, now) => drips(s).map((d) => { const b = born(d.n); return { ...d, t: b === 0 ? 1 : Math.min(1, Math.max(0, (now - b) / DRIP_MS)) }; });
