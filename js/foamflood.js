// Піна на весь екран для «Шампанського» 🍾 (champagne.js): піднімається знизу, тримає напис і осідає.
// Малюється раз — вузький гребінь і великий шар, далі вони лише їдуть угору й униз
import { screen, canvasOf, bumps, rnd, EDGE } from './flood.js';

export const RISE = 1750;
export const FULL = 3400;
export const FALL = 4600;
export const GONE = 6000;

// Шар піни: горбистий верхній край і бульбашки по всій висоті
export const foam = (w, h, [light, base, shade], step) => canvasOf(w, h, (g) => {
  const fill = g.createLinearGradient(0, 0, 0, Math.min(h, 900));
  fill.addColorStop(0, light);
  fill.addColorStop(1, base);
  g.fillStyle = fill;
  bumps(g, w, h, step);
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
});

export function flood(shape, text, slow, also) {
  const s = screen(shape, slow);
  const { W, H, dark, part, move } = s;
  // Уночі білий екран сліпить — піна приглушена, кремово-золота
  const tone = dark ? ['#EFE1C0', '#DBC492', '#AE915A'] : ['#FFFEFA', '#F8E9C6', '#D9BC7C'];
  const back = dark ? ['#D9BF8A', '#C4A568', '#94783F'] : ['#FBEFD2', '#F0D9A2', '#CDA95F'];
  const up = H + EDGE + 60;
  const times = [RISE, FULL, FALL, GONE];
  s.ride(foam(W + 40, 260, back, 34), up + 34, times, 12);
  s.ride(foam(W + 40, H + EDGE + 70, tone, 42), up, times, -9, 70);

  // Живі бульбашки: зринають над гребенем, а коли піна осідає — лускають
  for (let i = 0; i < 14; i += 1) {
    const size = rnd(12, 30);
    const b = part('ch-foam', rnd(0, W - size), H, size, size);
    const t = i < 8 ? RISE + 150 + i * 130 : FALL + 60 + (i - 8) * 130;
    const y = i < 8 ? -H * (0.16 + i * 0.12) : -H * (0.92 - (i - 8) * 0.14);
    move(b, [[t, `translateY(${y + 60}px) scale(.3)`, 0], [t + 160, `translateY(${y}px)`, 1], [t + 380, `translateY(${y - 34}px) scale(1.15)`, 1], [t + 460, `translateY(${y - 38}px) scale(1.7)`, 0]], 'ease-out');
  }
  s.say(text, 0.36, FULL - 100, FALL);
  s.show(FULL - 500, FALL + 250, FALL, [also]);
  return s.layer;
}
