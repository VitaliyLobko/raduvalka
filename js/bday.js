// День народження (is-bday, в обох): торт зі свічками — тап задуває, і над ним салют; шари-серця підіймаються, тап — лускають.
// Рідко й коротко, лише transform/opacity; після — усе прибирається
import { h } from './ui.js';
import { sfx } from './sound.js';
import { calm, rnd, px, fireworks } from './nysky.js';
import { take, stage, above, move, loop } from './skylife.js';

const html = document.documentElement;
export const isBday = () => html.classList.contains('is-bday');

// Гніт кожної свічки на картинці торта, % (камера — dev/shaders/cake.frag); задні — першими
const WICKS = [[41.1, 99.3], [58.9, 99.3], [35.5, 91.6], [64.5, 91.6], [50, 86.8]];
export const cake = () => h('span', { class: 'bday-cake' }, ...WICKS.map(([x, y], i) => {
  const f = h('b', { class: 'bday-flame' });
  f.style.cssText = `left:${x}%;bottom:${y}%;--i:${i}`;
  return f;
}));
const myCake = () => [...document.querySelectorAll('.bday-cake')].find((c) => c.getBoundingClientRect().width);

function sparks(box, [x, y], n, far, colors) {
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2);
    const r = far * rnd(0.55, 1);
    const s = h('b', { class: 'love-spark' });
    s.style.background = colors[i % colors.length];
    s.animate([{ opacity: 1, transform: move([x, y], 'scale(.5)') }, { opacity: 1, offset: 0.4, transform: move([x + Math.cos(a) * r, y + Math.sin(a) * r], 'scale(1.2)') },
      { opacity: 0, transform: move([x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r + 46], 'scale(.2)') }], { duration: rnd(900, 1300), fill: 'both', easing: 'cubic-bezier(.1,.8,.3,1)' });
    box.append(s);
  }
}

// Задути свічки: димок, залп над тортом; за кілька секунд знову горять
const OUT = 9000;
export function blowCandles() {
  const c = myCake();
  if (!c || !take('cake', OUT)) return;
  sfx('blow');
  c.classList.add('is-out');
  setTimeout(() => c.classList.remove('is-out'), OUT - 600);
  if (calm()) return;
  const r = c.getBoundingClientRect();
  const { box, at } = above(3600);
  WICKS.forEach(([x, y], i) => {
    const p = [r.left + (r.width * x) / 100, r.bottom - (r.height * y) / 100];
    for (let k = 0; k < 3; k += 1) {
      const s = h('b', { class: 'bday-smoke' });
      s.animate([{ opacity: 0, transform: move(at(...p), 'scale(.3)') }, { opacity: 0.5, offset: 0.2 }, { opacity: 0, transform: move(at(p[0] + rnd(-16, 16), p[1] - rnd(44, 78)), 'scale(1.7)') }],
        { duration: 1500, delay: 140 + i * 70 + k * 190, fill: 'both', easing: 'ease-out' });
      box.append(s);
    }
  });
  const x = r.left + r.width / 2;
  setTimeout(() => fireworks([[x, innerHeight * 0.3], [x - innerWidth * 0.26, innerHeight * 0.22, 480], [x + innerWidth * 0.24, innerHeight * 0.2, 860], [x, innerHeight * 0.13, 1400]]
    .map(([a, b, d]) => [Math.min(innerWidth - 50, Math.max(50, a)), b, d])), 700);
}

// Шари-серця: ближчі — більші й швидші
function balloons() {
  const T = 36000;
  if (!isBday() || calm() || !take('balloons', T)) return;
  const { box, at } = stage(T);
  const n = innerWidth > innerHeight ? 12 : 7;
  for (let i = 0; i < n; i += 1) {
    const near = (i * 0.618) % 1;
    const w = 44 + near * 30;
    const x = innerWidth * ((((i * 4) % n) + rnd(0.15, 0.85)) / n) - w / 2;
    const b = h('i', { class: 'bday-balloon' });
    b.style.cssText = `width:${px(w)};height:${px(w * 1.58)};background-position-x:${(i % 3) * 50}%`;
    const sway = rnd(10, 24); const ph = rnd(0, 6);
    b.animate(Array.from({ length: 11 }, (_, k) => {
      const t = k / 10;
      return { transform: move(at(x + Math.sin(t * 6 + ph) * sway, innerHeight + 20 - t * (innerHeight + w * 1.6 + 60)), `rotate(${(Math.cos(t * 6 + ph) * 6).toFixed(1)}deg)`) };
    }), { duration: 24000 - near * 8000, delay: i * 1300, fill: 'both', easing: 'linear' });
    box.append(b);
  }
}
function pop(b) {
  const r = b.getBoundingClientRect();
  // Анімація знятого вузла йшла б далі, ще й у головному потоці
  b.getAnimations().forEach((a) => a.cancel());
  b.remove();
  sfx('pop');
  if (calm()) return;
  const { box, at } = above(1500);
  sparks(box, at(r.left + r.width / 2, r.top + r.width / 2), 18, r.width * 1.1, ['#FFE0A0', '#FF8FB4', '#FF5A6E']);
}

// Тап по торту чи шару: true — влучили
export function tapBday(x, y) {
  if (!isBday()) return false;
  const hit = (el, m = 0) => { const r = el.getBoundingClientRect(); return r.width && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; };
  const b = [...document.querySelectorAll('.bday-balloon')].reverse().find((el) => hit(el, 6));
  if (b) { pop(b); return true; }
  const c = myCake();
  if (!c || !hit(c, 14)) return false;
  blowCandles();
  return true;
}

const salute = () => { if (isBday()) fireworks(); };
// Проба з «Отладки»
export function bdayNow() {
  balloons();
  setTimeout(salute, 1500);
}
export function bdayLoop() {
  loop(salute, 3500, 60000, 0.5);
  loop(balloons, 6000, 50000, 0.7);
}
