// Її лаванда (червень): повітряні кулі пливуть, від тапу спалахує пальник і куля піднімається; полем біжить вітер (js/field.js)
import { h, reduceMotion } from './ui.js';
import { calm, rnd } from './nysky.js';
import { loop } from './skylife.js';
import { burner, soundOn } from './sound.js';

const html = document.documentElement;
export const isLavender = () => html.dataset.side === 'vona' && html.classList.contains('is-lavender') && !['is-love', 'is-bday', 'is-winter'].some((c) => html.classList.contains(c));

// Три обгортки — три рухи: пливе (.floater), піднімається (.bl-up), похитується (.bl-body). Два рухи на одному елементі
// браузер рахував би на сторінці, а не на відеокарті
const balloon = (far) => h('span', { class: `floater${far ? ' is-far' : ''}` }, h('i', { class: 'bl-up' }, h('i', { class: 'bl-body' }, h('i', { class: 'bl-glow' }, h('i')), h('i', { class: 'bl-fire' }, h('i')))));
export const balloons = [balloon(false), balloon(true)];
export const lavenderLayer = () => h('span', { class: 'lav-pic' });

// Пальник: кілька спалахів, купол зсередини світліє, куля неквапом іде вгору, а потім так само опускається
function burn(b, high, aloud) {
  if (b.dataset.up || calm() || !b.offsetWidth) return;
  b.dataset.up = '1';
  const lift = b.firstChild; const [glow, fire] = lift.firstChild.children;
  if (aloud && soundOn()) [[0, 0.72], [0.96, 0.62], [1.96, 0.98]].forEach(([at, len]) => burner(at, len));
  // Три спалахи — однією анімацією з повними кадрами: накладені чи неповні рахувала б сторінка
  const F = 3000; const puff = (at, ms) => [[0, 0, 'scale(.5, .2)'], [0.12, 1, 'scale(1, 1.05)'], [0.32, 1, 'scale(.86, .92)'], [0.5, 1, 'scale(1.06, 1.16)'], [0.78, 1, 'scale(.92, 1)'], [1, 0, 'scale(.5, .3)']].map(([t, opacity, transform]) => ({ opacity, transform, offset: (at + t * ms) / F }));
  fire.animate([...puff(0, 720), ...puff(960, 620), ...puff(1960, 1040)], { duration: F });
  // Світло в куполі — однією анімацією на всі спалахи: накладені (composite: add) відеокарта не бере
  glow.animate([[0, 0], [150, 1], [560, 0.8], [900, 0.25], [1080, 1], [1450, 0.75], [1900, 0.25], [2080, 1], [2800, 0.8], [3700, 0]].map(([t, opacity]) => ({ opacity, offset: t / 3700 })), { duration: 3700 });
  const up = -Math.min(high, Math.max(20, b.getBoundingClientRect().top - 74));
  lift.animate([{ transform: 'none' }, { transform: 'none', offset: 0.02, easing: 'cubic-bezier(.45, 0, .55, 1)' }, { transform: `translateY(${up.toFixed(0)}px)`, offset: 0.42, easing: 'cubic-bezier(.45, 0, .55, 1)' }, { transform: 'none' }], { duration: 20000 }).finished.catch(() => {}).then(() => { delete b.dataset.up; });
}

let field = null;
export function tapLavender(x, y) {
  if (!isLavender() || calm()) return false;
  // Далека куля маленька — запас більший
  const hit = [...balloons].reverse().find((b) => { const r = b.firstChild.getBoundingClientRect(); return r.width && x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; });
  if (hit) { burn(hit, 120, true); return true; }
  // Порив по полю — разом із пелюстками, які кине сам фон
  field?.gust(x, y);
  return false;
}

export function lavenderLoop() {
  if (reduceMotion) return;
  const id = setInterval(() => {
    if (!isLavender() || calm()) return;
    clearInterval(id);
    import('./field.js').then((m) => { field = m; m.startField(document.querySelector('.lav-pic'), isLavender); }).catch(() => {});
  }, 1200);
  loop(() => { if (isLavender()) burn(balloons[Math.random() < 0.5 ? 0 : 1], 34, false); }, 14000, 38000, 0.7);
}
