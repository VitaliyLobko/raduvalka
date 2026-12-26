// Вода під пальцем: кола й бризки — море (js/sea.js) та осіннє озеро (js/lake.js). Лише transform/opacity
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
