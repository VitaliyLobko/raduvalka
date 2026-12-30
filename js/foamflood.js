// Піна на весь екран для «Шампанського» 🍾 (champagne.js): піднімається знизу, тримає напис і осідає.
// Малюється раз — два вузькі гребені й один великий шар, далі вони лише їдуть угору й униз
import { parts } from './fxparts.js';

export const RISE = 1750;
export const FULL = 3400;
export const FALL = 4600;
export const GONE = 6000;
const EDGE = 90;
// Плавний старт і плавна зупинка, без ривка швидкості на краях
const smooth = (v) => { const x = Math.max(0, Math.min(1, v)); return x * x * x * (x * (x * 6 - 15) + 10); };
const rnd = (a, b) => a + Math.random() * (b - a);

// Шар піни: горбистий верхній край і бульбашки по всій висоті
function foam(w, h, [light, base, shade], step) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const fill = g.createLinearGradient(0, 0, 0, Math.min(h, 900));
  fill.addColorStop(0, light);
  fill.addColorStop(1, base);
  g.fillStyle = fill;
  g.beginPath();
  g.rect(0, EDGE, w, h);
  for (let x = -20; x < w + 40; x += step) {
    const r = rnd(26, 48);
    g.moveTo(x + r, EDGE);
    g.arc(x, EDGE + rnd(-16, 14), r, 0, 6.284);
  }
  g.fill();
  const n = Math.round((w * h) / 1500);
  for (let i = 0; i < n; i += 1) {
    const r = rnd(3, 6) + Math.random() ** 4 * 22;
    const x = rnd(0, w);
    const y = rnd(EDGE - 10, h);
    g.beginPath();
    g.arc(x, y, r, 0, 6.284);
    g.fillStyle = i % 3 ? light : base;
    g.globalAlpha = 0.55;
    g.fill();
    g.globalAlpha = 0.5;
    g.strokeStyle = shade;
    g.lineWidth = 1;
    g.stroke();
    g.beginPath();
    g.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, 6.284);
    g.fillStyle = '#fff';
    g.globalAlpha = 0.8;
    g.fill();
  }
  return c;
}

export function flood(shape, text, slow, also) {
  const W = innerWidth;
  const H = innerHeight;
  const dark = Boolean(document.querySelector('[data-dark]'));
  // Уночі білий екран сліпить — піна приглушена, кремово-золота
  const tone = dark ? ['#EFE1C0', '#DBC492', '#AE915A'] : ['#FFFEFA', '#F8E9C6', '#D9BC7C'];
  const back = dark ? ['#D9BF8A', '#C4A568', '#94783F'] : ['#FBEFD2', '#F0D9A2', '#CDA95F'];
  const layer = shape('fx-parts fx-flood', 0, 0);
  const { part, move } = parts(layer);
  // Шар стоїть за нижнім краєм; up — на скільки піднятись, щоб накрити екран разом із горбами
  const ride = (cls, canvas, up, late, sway) => {
    const s = part(cls, -20, H + 10, W + 40, canvas.height);
    s.append(canvas);
    // Одна безперервна крива з 60 точок: кілька відрізків з easing гальмували б хвилю на кожному стику
    const from = RISE + late;
    const to = GONE - late;
    move(s, Array.from({ length: 61 }, (_, i) => {
      const t = from + ((to - from) * i) / 60;
      const k = smooth((t - from) / (FULL - RISE)) * (1 - smooth((t - FALL + late) / (GONE - FALL)));
      return [t, `translate(${(sway * Math.sin((t - from) / 330) * Math.sin(Math.PI * k)).toFixed(1)}px, ${(-up * k).toFixed(1)}px)`];
    }), 'linear');
  };
  const up = H + EDGE + 60;
  ride('ch-ridge', foam(W + 40, 260, back, 34), up + 34, 0, 12);
  ride('ch-ridge', foam(W + 40, H + EDGE + 70, tone, 42), up, 70, -9);

  // Живі бульбашки: зринають над гребенем, а коли піна осідає — лускають
  for (let i = 0; i < 14; i += 1) {
    const size = rnd(12, 30);
    const s = part('ch-foam', rnd(0, W - size), H, size, size);
    const t = i < 8 ? RISE + 150 + i * 130 : FALL + 60 + (i - 8) * 130;
    const y = i < 8 ? -H * (0.16 + i * 0.12) : -H * (0.92 - (i - 8) * 0.14);
    move(s, [[t, `translateY(${y + 60}px) scale(.3)`, 0], [t + 160, `translateY(${y}px)`, 1], [t + 380, `translateY(${y - 34}px) scale(1.15)`, 1], [t + 460, `translateY(${y - 38}px) scale(1.7)`, 0]], 'ease-out');
  }

  const say = part('ch-big', 0, H * 0.36, W, 120);
  say.textContent = text;
  move(say, [[FULL - 100, 'scale(.3) rotate(-6deg)', 0], [FULL + 180, 'scale(1.12) rotate(2deg)', 1], [FULL + 320, 'none'], [FALL, 'none', 1], [FALL + 260, 'translateY(50px) scale(.9)', 0]], 'ease-out');

  // Поки чату не видно, дотик не йде крізь піну — від нього вона одразу осідає
  const open = setTimeout(() => layer.classList.add('is-full'), (FULL - 500) * slow);
  const shut = setTimeout(() => layer.classList.remove('is-full'), (FALL + 250) * slow);
  layer.addEventListener('click', () => {
    layer.classList.remove('is-full');
    clearTimeout(open);
    clearTimeout(shut);
    for (const a of [layer, also].flatMap((x) => x.getAnimations({ subtree: true }))) if (a.currentTime < FALL * slow) a.currentTime = FALL * slow;
  });
  document.body.append(layer);
  return layer;
}
