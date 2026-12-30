// «Кофе» ☕: чашка нахиляється, кава з пінкою заливає екран, на ній розпускається молочне серце — латте-арт.
// Викликає fxlive.js, числа — база (× SLOW там)
import { screen, canvasOf, bumps, rnd, EDGE } from './flood.js';

export const LAST = 6200;
const TIMES = [900, 2350, 4700, 6100];

const coffee = (w, h, [crema, body, deep], step) => canvasOf(w, h, (g) => {
  const fill = g.createLinearGradient(0, EDGE - 40, 0, Math.min(h, 900));
  fill.addColorStop(0, crema);
  fill.addColorStop(0.12, body);
  fill.addColorStop(1, deep);
  g.fillStyle = fill;
  bumps(g, w, h, step);
  // Пінка м'якими колами розходиться від середини, де розпуститься серце (верх екрана — на EDGE + 60 нижче краю полотна)
  g.strokeStyle = crema;
  if (h > 400) for (let i = 0; i < 9; i += 1) {
    const r = w * (0.44 + i * 0.13);
    g.globalAlpha = 0.2 - i * 0.017;
    g.lineWidth = 20 - i * 1.4;
    g.beginPath();
    for (let a = 0; a <= 6.3; a += 0.07) g.lineTo(w / 2 + Math.cos(a) * r * (1 + 0.025 * Math.sin(a * 3 + i)), EDGE + 60 + (h - EDGE - 70) * 0.4 + Math.sin(a) * r * (1 + 0.03 * Math.cos(a * 2 + i * 1.7)));
    g.closePath();
    g.stroke();
  }
  for (let i = 0; i < 150; i += 1) {
    const top = i < 90;
    g.globalAlpha = top ? 0.6 : 0.3;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(rnd(0, w), top ? EDGE + rnd(-10, 60) : rnd(EDGE, h), rnd(2, top ? 9 : 5), 0, 6.284);
    g.stroke();
  }
});

// Латте-арт: серця одне в одному, як їх виливає бариста
const heart = (k, fill) => `<path d="M0 ${62 * k}C${-62 * k} ${20 * k} ${-72 * k} ${-12 * k} ${-66 * k} ${-32 * k}C${-56 * k} ${-62 * k} ${-14 * k} ${-60 * k} 0 ${-28 * k}C${14 * k} ${-60 * k} ${56 * k} ${-62 * k} ${66 * k} ${-32 * k}C${72 * k} ${-12 * k} ${62 * k} ${20 * k} 0 ${62 * k}Z" fill="${fill}"/>`;
const ART = [[1.6, '#F6E3C6'], [1.36, '#B87B47'], [1.2, '#FBEFDA'], [0.94, '#C08650'], [0.8, '#FFF8EA']];

export function coffeeFlood({ shape, glyphAt, jolt, slow }, el, x, y) {
  const s = screen(shape, slow, 'fx-coffee');
  const { W, H, dark, part, move } = s;
  const cup = glyphAt('☕', x, y, '6rem', 'fx-big');
  const C = 'translate(-50%, -50%)';
  move(cup, [[0, `${C} translateY(30px) scale(.3)`, 0], [220, `${C} scale(1.1)`, 1], [360, C], [560, C], [820, `${C} translateY(-18px) rotate(-14deg)`], [1000, `${C} translateY(-24px) rotate(-58deg)`], [1900, `${C} translateY(-24px) rotate(-62deg)`, 1], [2100, `${C} rotate(-62deg)`, 0]]);
  document.body.append(cup);
  // Струмінь із чашки до низу екрана
  const stream = part('cf-stream', x - 50, y - 6, 15, H - y + 20);
  move(stream, [[930, 'scaleY(0)', 1], [1180, 'scaleY(1)', 1], [1900, 'scaleY(1)', 1], [2000, 'scaleY(1)', 0]], 'ease-in');

  const up = H + EDGE + 60;
  const tone = dark ? ['#B98A57', '#6E452A', '#3A2115'] : ['#DDB07A', '#9A6238', '#5A3420'];
  s.ride(coffee(W + 40, 270, dark ? ['#9C7142', '#8A5F38', '#6E452A'] : ['#EBCB9C', '#D0A06A', '#A87245'], 34), up + 34, TIMES, 12);
  s.ride(coffee(W + 40, H + EDGE + 70, tone, 44), up, TIMES, -9, 60);

  const size = Math.min(W * 0.78, H * 0.42);
  const art = part('cf-art', (W - size) / 2, H * 0.4 - size / 2, size, size);
  ART.forEach(([k, c], i) => {
    const ring = part('cf-ring', 0, 0, size, size, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -120 240 240" width="100%" height="100%">${heart(k, c)}</svg>`, art);
    const t = 2250 + i * 190;
    move(ring, [[t, 'scale(.05) rotate(-40deg)', 0], [t + 80, 'scale(.2) rotate(-32deg)', 1], [t + 620, 'scale(1.06) rotate(3deg)', 1], [t + 800, 'none', 1]], 'ease-out');
  });
  move(art, [[TIMES[2] - 50, 'none', 1], [TIMES[2] + 420, 'translateY(70px) scale(1.1, .8)', 0]], 'ease-in');
  const hour = new Date().getHours();
  s.say(hour >= 5 && hour < 11 ? 'Доброе утро!' : 'Кофе для тебя', 0.66, 3350, TIMES[2]);
  // Пара
  for (let i = 0; i < 5; i += 1) {
    const p = part('cf-steam', W * (0.2 + i * 0.15), H * 0.5, 26, 130);
    const t = 2700 + i * 230;
    move(p, [[t, 'translateY(60px) scaleY(.4)', 0], [t + 700, `translate(${i % 2 ? 14 : -14}px, -40px)`, 0.55], [t + 1500, `translate(${i % 2 ? -10 : 10}px, -170px) scaleY(1.3)`, 0]], 'linear');
  }
  jolt(el, [{ transform: 'none' }, { transform: 'translateY(4px)' }, { transform: 'none' }], 300, 200);
  s.show(TIMES[1] - 400, TIMES[2] + 250, TIMES[2], [cup]);
  s.end(LAST, [cup]);
}
