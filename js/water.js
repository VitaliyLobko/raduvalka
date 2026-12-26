// Вода під пальцем: кола й бризки — море (js/sea.js), осіннє озеро (js/lake.js), сніг (js/winter.js). Лише transform/opacity
import { h } from './ui.js';
import { px } from './nysky.js';

export const gone = (el, a) => a.finished.then(() => el.remove(), () => el.remove());

// Елемент створюємо саме тоді, коли він з'являється: невидимий, що чекає свого delay, змушує сторінку рахувати кожен кадр
export const after = (ms, fn) => (ms > 0 ? setTimeout(fn, ms) : fn());

// Кола на воді; що далі від берега — то дрібніші й пласкіші
export function ringsOn(water, x, y, k, n = 3) {
  const w = 26 + 80 * k;
  for (let i = 0; i < n; i += 1) after(i * 300, () => {
    const s = h('s'); s.style.cssText = `left:${px(x - w / 2)};top:${px(y - w * 0.11)};width:${px(w)};height:${px(w * 0.22)}`;
    water.append(s);
    gone(s, s.animate([{ opacity: 0.3, transform: 'scale(.08)' }, { opacity: 0.9, transform: 'scale(.5)', offset: 0.15 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 2100, fill: 'forwards', easing: 'cubic-bezier(.2, .6, .4, 1)' }));
  });
}

// Частинки однією жменею: спільні початок і кінець, прибираються разом. Кожна зі своїм кінцем змушувала б сторінку
// перераховувати фон десятки разів поспіль; різні вони лише кадрами
export const burstOn = (host, tag, n, frames, duration, delay = 0, cls = '') => after(delay, () => {
  const box = h('span', { class: 'burst' });
  const list = Array.from({ length: n }, (_, i) => { const el = h(tag, cls ? { class: cls } : {}); box.append(el); return [el, frames(i)]; });
  host.append(box);
  const all = list.map(([el, f]) => el.animate(f, { duration, fill: 'forwards', easing: 'linear' }));
  gone(box, all[0]);
});
// Дуга краплі: вгору й назад; своя тривалість — часткою спільної
export const arc = (x, y, dx, up, size, life) => [...[0, 0.25, 0.5, 0.75].map((t) => ({ opacity: 1, offset: t * life, transform: `translate(${(x + dx * t).toFixed(1)}px, ${(y - up * 4 * t * (1 - t)).toFixed(1)}px) scale(${(size * (1 - t * 0.4)).toFixed(2)})` })),
  { opacity: 0, offset: life, transform: `translate(${(x + dx).toFixed(1)}px, ${y.toFixed(1)}px) scale(${(size * 0.6).toFixed(2)})` }, { opacity: 0, transform: `translate(${(x + dx).toFixed(1)}px, ${y.toFixed(1)}px) scale(${(size * 0.6).toFixed(2)})` }];
