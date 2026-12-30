// «Волна» 🌊: хвиля накриває екран, відходить — на мокрому піску «Люблю» й серце; друга хвиля їх змиває.
// Викликає fxlive.js, числа — база (× SLOW там)
import { screen, canvasOf, rnd, EDGE } from './flood.js';

export const LAST = 6500;
const ONE = [150, 1500, 1650, 2900];
const TWO = [4000, 5150, 5300, 6450];

// Вода: прозорий гребінь із білим мереживом піни, глибше — темніша
const water = (w, h, [crest, mid, deep], lace) => canvasOf(w, h, (g) => {
  const a = rnd(0, 6);
  const edge = (x) => EDGE - 26 + Math.sin(x / 47 + a) * 13 + Math.sin(x / 19 + a * 2) * 5;
  const fill = g.createLinearGradient(0, EDGE - 40, 0, Math.min(h, 820));
  fill.addColorStop(0, crest);
  fill.addColorStop(0.3, mid);
  fill.addColorStop(1, deep);
  const shore = (dy) => { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, edge(x) + dy); g.lineTo(w, h); g.closePath(); };
  g.fillStyle = fill;
  shore(0);
  g.fill();
  // Мереживо: рвані петлі піни, угорі густіші
  g.strokeStyle = lace;
  g.lineCap = 'round';
  for (let i = 0; i < Math.round((w * h) / 2600); i += 1) {
    const deepness = Math.random() ** 2;
    const x = rnd(0, w);
    const y = EDGE + deepness * (h - EDGE);
    g.globalAlpha = 0.5 * (1 - deepness) + 0.08;
    g.lineWidth = rnd(1, 3.4);
    g.beginPath();
    g.ellipse(x, y, rnd(10, 34), rnd(4, 12), rnd(-0.4, 0.4), rnd(0, 3), rnd(3.4, 6));
    g.stroke();
  }
  // Біла кромка з бульбашок
  g.fillStyle = lace;
  for (let x = -6; x < w + 10; x += 7) {
    g.globalAlpha = 0.95;
    g.beginPath();
    g.arc(x, edge(x) + rnd(-5, 6), rnd(6, 13), 0, 6.284);
    g.fill();
    g.globalAlpha = 0.5;
    g.beginPath();
    g.arc(x + rnd(-6, 6), edge(x) + rnd(12, 34), rnd(2, 7), 0, 6.284);
    g.fill();
  }
});

const sand = (w, h, [top, low, grain]) => canvasOf(w, h, (g) => {
  const fill = g.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, top);
  fill.addColorStop(1, low);
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 90; i += 1) {
    g.fillStyle = i % 2 ? grain : '#fff';
    g.globalAlpha = i % 2 ? 0.22 : 0.16;
    g.fillRect(rnd(0, w), rnd(0, h), 1.4, 1.4);
  }
  // Брижі від води
  g.strokeStyle = grain;
  g.globalAlpha = 0.16;
  g.lineWidth = 3;
  for (let y = 40; y < h; y += rnd(46, 78)) {
    g.beginPath();
    const a = rnd(0, 6);
    for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x / 60 + a) * 9);
    g.stroke();
  }
});

const HEART = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 90" width="100%" height="100%"><g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"><path d="M51.500 83C20 60 9 43 11 28 13 12 36 6 51.500 27 67 6 90 12 92 28 94 43 83 60 51.500 83Z" stroke="#fff" opacity=".45" pathLength="1" class="sw-line"/><path pathLength="1" d="M50 80C18 57 7 40 9 25 11 9 34 3 50 24 66 3 89 9 91 25 93 40 82 57 50 80Z" class="sw-line sw-heart"/></g></svg>';

export function seaWave({ shape, jolt, slow }, el) {
  const s = screen(shape, slow, 'fx-sea');
  const { W, H, dark, part, move } = s;
  const tone = dark ? ['#4E8FA3', '#1F5F7C', '#0E3350'] : ['#A9ECE6', '#3FB9CC', '#1B7FB0'];
  const lace = dark ? '#D5E6EA' : '#FFFFFF';
  const up = H + EDGE + 40;

  // Пісок з'являється, коли його повністю сховала перша хвиля, і зникає під другою
  const beach = part('sw-beach', 0, 0, W, H);
  beach.append(sand(W, H, dark ? ['#8E7B5E', '#6E5C44', '#3E3222'] : ['#F3DDB0', '#E2C088', '#A67C46']));
  move(beach, [[ONE[1], 'none', 0], [ONE[1] + 80, 'none', 1], [TWO[1], 'none', 1], [TWO[1] + 80, 'none', 0]], 'linear');
  const word = part('sw-word', 0, H * 0.3, W, 90, '', beach);
  word.textContent = 'Люблю';
  word.animate([{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], { duration: 750, delay: 2300, easing: 'ease-in-out', fill: 'both' });
  const heart = part('sw-mark', W / 2 - 56, H * 0.3 + 104, 112, 100, HEART, beach);
  heart.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60, delay: 2950, fill: 'both' });
  heart.querySelectorAll('.sw-line').forEach((l) => l.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 600, delay: 2950, easing: 'ease-in-out', fill: 'both' }));
  part('sw-shell', W * 0.14, H * 0.2, 40, 40, '🐚', beach);
  part('sw-shell is-small', W * 0.78, H * 0.62, 30, 30, '🐚', beach);
  // Краб дріботить боком геть від другої хвилі
  const crab = part('sw-shell', 0, H * 0.72, 44, 44, '🦀', beach);
  move(crab, Array.from({ length: 15 }, (_, i) => [2700 + i * 110, `translate(${-50 + ((W + 90) * i) / 14}px, ${i % 2 ? -5 : 0}px) rotate(${i % 2 ? 6 : -6}deg)`]), 'linear');

  for (const [times, k] of [[ONE, 1], [TWO, -1]]) {
    s.ride(water(W + 40, 300, tone.map((c) => `${c}B0`), lace), up + 46, times, 14 * k);
    s.ride(water(W + 40, H + EDGE + 60, tone, lace), up, times, -10 * k, 60);
  }
  jolt(el, [{ transform: 'none' }, { transform: 'translateY(-8px) rotate(-1deg)' }, { transform: 'none' }], 500, 700);
  s.show(ONE[1] - 300, TWO[2] + 250, TWO[2]);
  s.end(LAST);
}
