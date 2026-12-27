// Заєць на снігу (її зима): стрибає полем, лишає сліди, посередині стає стовпчиком і слухає; тап — тікає.
// Кадри — смужкою (dev/shaders/hare.frag), рух — лише transform/opacity; за ялинкою його не видно
import { h } from './ui.js';
import { calm, rnd } from './nysky.js';

const html = document.documentElement;
const HOP = 620;
const SIT = 2600;
let run = null;

export function hare() {
  if (html.dataset.side !== 'vona' || !html.classList.contains('is-winter') || calm() || run) return;
  const near = Math.random();
  const w = (92 + near * 44) * (innerWidth > 900 ? 1.35 : 1);
  const back = Math.random() < 0.5;
  const W = innerWidth + 64;
  const step = w * 0.76;
  const n = Math.ceil((W + w * 2) / step);
  // Стовпчиком — на відкритому, правіше ялинки
  const seen = W * rnd(0.46, 0.66);
  const stop = Math.round(((back ? W - w - seen : seen) + w) / step);
  const T = n * HOP + SIT;
  const at = (x) => (back ? W - w - x : x).toFixed(1);
  const spot = []; const jump = []; const film = []; const prints = [];
  let t = 0;
  const frame = (f, ms) => film.push({ offset: Math.min(1, ms / T), transform: `translateX(${-f * 10}%)`, easing: 'steps(1, end)' });
  for (let i = 0; i < n; i += 1) {
    const x0 = -w + i * step;
    if (i === stop) {
      spot.push({ offset: t / T, transform: `translateX(${at(x0)}px)` });
      jump.push({ offset: t / T, transform: 'none' });
      [[0, 0], [8, 260], [9, 900], [8, 1150], [9, 1500], [8, 1700], [0, 2350]].forEach(([f, ms]) => frame(f, t + ms));
      t += SIT;
    }
    for (let k = 0; k < 8; k += 1) {
      const p = k / 8;
      const go = Math.min(1, Math.max(0, (p - 0.1) / 0.78));
      const up = Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.16) / 0.66)));
      spot.push({ offset: (t + p * HOP) / T, transform: `translateX(${at(x0 + step * go)}px)` });
      jump.push({ offset: (t + p * HOP) / T, transform: `translateY(${(-up * w * 0.17).toFixed(1)}px)` });
      frame(k, t + p * HOP);
    }
    t += HOP;
    prints.push([x0 + step, t]);
  }
  const end = { offset: 1, transform: `translateX(${at(-w + n * step)}px)` };
  const opt = { duration: T, fill: 'both' };
  const strip = h('b', { class: 'hare-film' });
  const body = h('b', { class: 'hare-body' }, h('b', { class: 'hare-turn' }, strip));
  const it = h('i', { class: 'hare' }, h('b', { class: 'hare-shade' }), body);
  const box = h('span', { class: 'hare-lane', 'aria-hidden': 'true' });
  box.style.cssText = `--w:${w.toFixed(0)}px;bottom:calc(var(--ih) * ${(0.315 - near * 0.15).toFixed(3)});--dir:${back ? -1 : 1}`;
  const all = prints.map(([x, ms]) => {
    const s = h('b', { class: 'hare-print' });
    s.style.left = `${(Number(at(x)) + w * 0.42).toFixed(0)}px`;
    box.append(s);
    return s.animate([{ opacity: 0 }, { opacity: 0, offset: (ms - 60) / (T + 5000) }, { opacity: 0.75, offset: ms / (T + 5000) }, { opacity: 0.6, offset: 0.8 }, { opacity: 0 }], { duration: T + 5000, fill: 'both' });
  });
  box.append(it);
  const moves = [it.animate([...spot, end], opt), body.animate([...jump, { offset: 1, transform: 'none' }], opt), strip.animate([...film, { offset: 1, transform: 'translateX(0)' }], opt)];
  document.querySelector('.depth-vona .dv-mid').append(box);
  run = { it, moves, all, sit: [prints[stop - 1][1], prints[stop - 1][1] + SIT] };
  moves[0].onfinish = () => { it.remove(); run = null; };
  all[0].onfinish = () => box.remove();
}

// Тап по зайцю: true — влучили; злякався й тікає
export function tapHare(x, y) {
  const r = run?.it.getBoundingClientRect();
  if (!r || x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  const now = run.moves[0].currentTime;
  [...run.moves, ...run.all].forEach((a) => {
    if (now > run.sit[0] && now < run.sit[1]) a.currentTime = run.sit[1];
    a.playbackRate = 2;
  });
  return true;
}
