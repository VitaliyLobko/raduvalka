// «Снежок» ❄️: сам м'ячик у чаті й панелі смайлів і спільна «ліпка» снігу з кульок. Політ і клякса — snowfx.js (лениво)
import { h } from './ui.js';

export const SNOW = '❄️';
// Лише сніжинки (до трьох) — скільки сніжків кинуто; інакше 0
export const snowCount = (text) => (/^(❄️?\s*){1,3}$/u.test(String(text || '')) ? [...String(text)].filter((c) => c === '❄').length : 0);
// Кидаються взимку: грудень — лютий. Прислане влітку теж долетить
export const snowSeason = (d = new Date()) => [11, 0, 1].includes(d.getMonth());

export const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// Кульки [x, y, r] → одна снігова грудка: холодний низ, білий верх зі світлом зліва, зерно. scale — точок на піксель
export function snowLump(dots, w, h2, scale, seed) {
  const R = seeded(seed);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h2 * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  const layer = (dx, dy, k, color) => {
    g.fillStyle = color;
    g.beginPath();
    for (const [x, y, r] of dots) { const m = Math.min(1, r / 20); const q = Math.max(0.4, r * k); g.moveTo(x + dx * m + q, y + dy * m); g.arc(x + dx * m, y + dy * m, q, 0, 7); }
    g.fill();
  };
  layer(0, 0, 1, '#9DB4DC'); layer(-1, -3, 0.97, '#C9D8F1'); layer(-2.5, -6, 0.92, '#E9F0FC'); layer(-4, -9, 0.84, '#FFFFFF');
  g.globalCompositeOperation = 'source-atop';
  for (const color of ['rgba(140, 166, 214, .2)', 'rgba(255, 255, 255, .9)']) {
    g.fillStyle = color;
    g.beginPath();
    for (const [x, y, r] of dots) {
      for (let i = Math.min(110, r * r * 0.025); i > 1; i -= 1) {
        const a = R() * 6.28; const q = Math.sqrt(R()) * r; const s = 0.5 + R() * 1.3;
        g.moveTo(x + Math.cos(a) * q + s, y + Math.sin(a) * q); g.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, s, 0, 7);
      }
    }
    g.fill();
  }
  return c;
}

// Круглий бік: світло зліва згори, холодна тінь справа знизу
export function snowBall(cx, cy, r, w, h2, scale) {
  const c = snowLump(ballDots(cx, cy, r), w, h2, scale, 5);
  const g = c.getContext('2d');
  const f = g.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.25, cx - r * 0.1, cy - r * 0.12, r * 1.25);
  f.addColorStop(0, 'rgba(255, 255, 255, .5)'); f.addColorStop(0.45, 'rgba(190, 208, 240, .12)'); f.addColorStop(0.8, 'rgba(120, 148, 206, .5)'); f.addColorStop(1, 'rgba(84, 112, 178, .72)');
  g.fillStyle = f;
  g.fillRect(0, 0, w, h2);
  return c;
}

function ballDots(cx, cy, r) {
  const R = seeded(77);
  const dots = [[cx, cy, r]];
  for (let i = 0; i < 22; i += 1) { const a = i / 22 * 6.28; const q = r * (0.78 + R() * 0.07); dots.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q, r * (0.2 + R() * 0.07)]); }
  return dots;
}

let face = '';
export function snowFace() {
  face ||= snowBall(50, 50, 46, 100, 100, 2).toDataURL();
  return h('img', { class: 'snow-ball', src: face, alt: 'Снежок', draggable: 'false' });
}
