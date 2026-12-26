// Її море (липень — серпень): дельфіни стрибають (самі й від тапу по воді), прибій набігає на пісок, піском ходять чайка
// (тап — злітає, js/birdfly.js) і краб (тап — ховається в пісок); уночі вода від тапу світиться планктоном.
// Координати — px картин art/season/sea-* (висока 900×1860, широка 1760×990); шар .sea-pic лежить точно по картині
import { h } from './ui.js';
import { dolphinBody, dolphinTail, gullBody, gullLeg, crabBody, crabClaw, crabClawLeft, crabLegs, starfish, scallop, conch } from './seaart.js';
import { calm, rnd, px } from './nysky.js';
import { loop } from './skylife.js';
import { sfx, surfSound } from './sound.js';

const html = document.documentElement;
export const isSea = () => html.dataset.side === 'vona' && html.classList.contains('is-summer') && !['is-love', 'is-bday', 'is-newyear'].some((c) => html.classList.contains(c));
const night = () => 'dark' in html.dataset;

const TALL = {
  w: 900, h: 1860, sky: 1195,
  shore: [[-40, 1516], [0, 1513], [100, 1499], [200, 1487], [300, 1471], [340, 1467], [500, 1467], [600, 1474], [700, 1477], [800, 1482], [900, 1486], [940, 1488]],
  // Де ходять: від, до, висота піску
  gull: [330, 600, 1541], crab: [470, 740, 1588],
  finds: [[232, 1566], [418, 1590], [700, 1545], [795, 1580]],
  jump: [230, 720, 1290, 1400], run: 24,
};
const WIDE = {
  w: 1760, h: 990, sky: 635,
  shore: [[-40, 791], [0, 792], [100, 798], [300, 797], [400, 803], [500, 812], [600, 811], [700, 797], [800, 783], [850, 780], [1000, 785], [1150, 791], [1350, 787], [1500, 803], [1650, 813], [1760, 816], [1800, 817]],
  gull: [800, 1040, 822], crab: [1090, 1330, 846],
  finds: [[690, 842], [780, 852], [1060, 838], [1400, 840]],
  jump: [330, 1420, 680, 760], run: 17,
};
const pic = () => (innerWidth >= innerHeight ? WIDE : TALL);
const shoreAt = (p, x) => { const i = Math.max(1, p.shore.findIndex(([a]) => a >= x)); const [a, b] = [p.shore[i - 1], p.shore[i]]; const t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); };

const layers = (cls, ...parts) => h('span', { class: cls }, ...parts);
const part = (cls, art) => h('i', { class: cls, html: art });

// Хвиля: смуга води по лінії берега — згори розчиняється в картині, знизу піна; повторює берег із власними зубцями
const EDGE = 60;
function surf(p, phase) {
  const top = Math.min(...p.shore.map(([, y]) => y)) - EDGE; const bottom = Math.max(...p.shore.map(([, y]) => y)) + 20;
  const line = (dy, k) => Array.from({ length: Math.round(p.w / 20) + 3 }, (_, i) => { const x = i * 20 - 20; return `${x} ${(shoreAt(p, x) + dy + k * (Math.sin(x / 47 + phase) * 3.4 + Math.sin(x / 113 + phase * 2) * 5)).toFixed(1)}`; });
  const low = line(0, p === TALL ? 1 : 0.7);
  const box = (cls, s) => { const el = part(cls, `<svg viewBox="0 ${top} ${p.w} ${bottom - top}" preserveAspectRatio="none">${s}</svg>`); el.style.cssText = `top:${((top / p.h) * 100).toFixed(2)}%;height:${(((bottom - top) / p.h) * 100).toFixed(2)}%`; return el; };
  // Прозорість наростає шарами вздовж берега: градієнт по висоті не повторив би його вигину
  const bands = Array.from({ length: 8 }, (_, i) => `<path class="sf-band" d="M${low.join('L')}L${line(-EDGE + 6 + i * 4, 0.6).reverse().join('L')}Z"/>`).join('');
  const run = p.run;
  const wet = box('surf-wet', `<path d="M${line(run - 3, 0.7).join('L')}L${line(-4, 0).reverse().join('L')}Z"/>`);
  const wave = box('surf-wave', `${bands}<path class="sf-lace" d="M${line(-9, 1.5).join('L')}"/><path class="sf-foam" d="M${low.join('L')}"/>`);
  return h('span', { class: `surf ${p === TALL ? 'is-tall' : 'is-wide'}` }, wet, wave);
}

const gullBox = layers('gull-in', part('gull-leg is-far', gullLeg), part('gull-leg', gullLeg), part('gull-body', gullBody));
export const beachGull = h('span', { class: 'gull' }, gullBox);
beachGull.dataset.bird = 'gull';
const gullWalk = h('span', { class: 'strand' }, beachGull);
const crabIn = layers('crab-in', part('crab-legs', crabLegs(0)), part('crab-legs', crabLegs(1)), part('crab-claw', crabClaw), part('crab-claw is-left', crabClawLeft), part('', crabBody));
const crab = h('span', { class: 'crab' }, crabIn);
const crabWalk = h('span', { class: 'strand' }, crab);
const finds = [conch, scallop, starfish, scallop].map((art, i) => h('span', { class: `find is-${i}`, html: art }));
let layer = null;
let water = null;

// Екран повернули чи змінили вікно — інша картина, інші місця
function place() {
  const p = pic();
  const at = (el, x, y) => { el.style.left = `${((x / p.w) * 100).toFixed(2)}%`; el.style.top = `${((y / p.h) * 100).toFixed(2)}%`; };
  finds.forEach((el, i) => at(el, ...p.finds[i]));
  for (const [el, [a, b, y]] of [[gullWalk, p.gull], [crabWalk, p.crab]]) { at(el, (a + b) / 2, y); el.getAnimations().forEach((x) => x.cancel()); el.dataset.x = '0'; }
}
export function seaLayer() {
  water = h('span', { class: 'sea-water' });
  layer = h('span', { class: 'sea-pic' }, water, surf(TALL, 0.4), surf(WIDE, 1.7), ...finds, crabWalk, gullWalk);
  place();
  addEventListener('resize', place);
  return layer;
}

const gone = (el, a) => a.finished.then(() => el.remove(), () => el.remove());

// Елемент створюємо саме тоді, коли він з'являється: невидимий, що чекає свого delay, змушує сторінку рахувати кожен кадр
const after = (ms, fn) => (ms > 0 ? setTimeout(fn, ms) : fn());

// Кола на воді; що далі від берега — то дрібніші й пласкіші
function rings(x, y, k, n = 3) {
  const w = 26 + 80 * k;
  for (let i = 0; i < n; i += 1) after(i * 300, () => {
    const s = h('s'); s.style.cssText = `left:${px(x - w / 2)};top:${px(y - w * 0.11)};width:${px(w)};height:${px(w * 0.22)}`;
    water.append(s);
    gone(s, s.animate([{ opacity: 0.3, transform: 'scale(.08)' }, { opacity: 0.9, transform: 'scale(.5)', offset: 0.15 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 2100, fill: 'forwards', easing: 'cubic-bezier(.2, .6, .4, 1)' }));
  });
}

// Частинки однією жменею: спільні початок і кінець, прибираються разом. Кожна зі своїм кінцем змушувала б сторінку
// перераховувати фон десятки разів поспіль; різні вони лише кадрами
const burst = (tag, n, frames, duration, delay = 0, cls = '') => after(delay, () => {
  const box = h('span', { class: 'burst' });
  const list = Array.from({ length: n }, (_, i) => { const el = h(tag, cls ? { class: cls } : {}); box.append(el); return [el, frames(i)]; });
  water.append(box);
  const all = list.map(([el, f]) => el.animate(f, { duration, fill: 'forwards', easing: 'linear' }));
  gone(box, all[0]);
});
// Дуга краплі: вгору й назад; своя тривалість — часткою спільної
const arc = (x, y, dx, up, size, life) => [...[0, 0.25, 0.5, 0.75].map((t) => ({ opacity: 1, offset: t * life, transform: `translate(${(x + dx * t).toFixed(1)}px, ${(y - up * 4 * t * (1 - t)).toFixed(1)}px) scale(${(size * (1 - t * 0.4)).toFixed(2)})` })),
  { opacity: 0, offset: life, transform: `translate(${(x + dx).toFixed(1)}px, ${y.toFixed(1)}px) scale(${(size * 0.6).toFixed(2)})` }, { opacity: 0, transform: `translate(${(x + dx).toFixed(1)}px, ${y.toFixed(1)}px) scale(${(size * 0.6).toFixed(2)})` }];
const splash = (x, y, k, dir, delay, n) => burst('b', n, (i) => arc(x, y, rnd(-20, 26) * k * dir, rnd(14, 46) * k * (1 - Math.abs(i / n - 0.5)), rnd(0.6, 1.5) * k, rnd(0.6, 0.98)), 860, delay);

// Один стрибок: виринув, пройшов дугу носом за рухом, пірнув. Вікно .leap обрізає все, що нижче води
const LEAP = 1500;
function leap(x, y, k, dir) {
  const w = 74 * k; const span = 118 * k; const high = 58 * k; const deep = 40 * k;
  const box = h('span', { class: 'leap' });
  const tail = part('', dolphinTail);
  const fish = h('span', { class: 'dolphin' }, tail, part('', dolphinBody));
  fish.style.cssText = `width:${px(w)};height:${px(w * 0.54)};margin:${px(-w * 0.27)} 0 0 ${px(-w / 2)}`;
  box.style.cssText = `left:${px(x - span)};top:${px(y - high * 2.2)};width:${px(span * 2)};height:${px(high * 2.2)}`;
  box.append(fish); water.append(box);
  const N = 30; const full = high + deep;
  fish.animate(Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N; const u = 2 * t - 1;
    // Нахил — за дотичною до дуги, трохи м'якший: дельфін вигинається сам
    const turn = Math.atan2(full * 2 * u, span * 0.62) * 0.82;
    return { transform: `translate(${(span + dir * u * span * 0.62).toFixed(1)}px, ${(high * 1.2 + full * u * u).toFixed(1)}px) scaleX(${dir}) rotate(${turn.toFixed(3)}rad)` };
  }), { duration: LEAP, fill: 'both', easing: 'linear' }).finished.then(() => box.remove(), () => box.remove());
  tail.animate([{ transform: 'rotate(16deg)' }, { transform: 'rotate(-14deg)' }], { duration: 330, iterations: 5, direction: 'alternate', easing: 'ease-in-out' });
  // Коли ніс і хвіст перетинають воду
  const cross = Math.sqrt(high / full);
  const out = LEAP * (1 - cross) / 2; const back = LEAP * (1 + cross) / 2;
  splash(x - dir * span * 0.62 * cross, y, k, dir, out - 60, 10);
  splash(x + dir * span * 0.62 * cross, y, k, dir, back - 60, 18);
  setTimeout(() => rings(x - dir * span * 0.62 * cross, y, k * 0.8, 2), out);
  setTimeout(() => rings(x + dir * span * 0.62 * cross, y, k), back);
}

let diving = false;
// Пара дельфінів біля точки (px картини); без неї — де захочуть
function dolphins(ax, ay) {
  if (!isSea() || calm() || diving || !layer.offsetWidth) return false;
  diving = true;
  const p = pic(); const s = layer.offsetHeight / p.h; const [l, r, far, near] = p.jump;
  const y = Math.max(far, Math.min(near, ay ?? rnd(far, near)));
  let x = Math.max(l, Math.min(r, ax ?? rnd(l, r)));
  const k = (p === WIDE ? 1.15 : 0.8) * (0.72 + 0.42 * (y - far) / (near - far));
  const step = 76 * k;
  // Парусник пливе далі від нас: стрибаємо збоку від нього, а не крізь нього
  const b = document.querySelector('.depth-vona .floater').getBoundingClientRect(); const boat = b.width ? (b.left + b.width / 2 - layer.getBoundingClientRect().left) / s : -1e4;
  const clear = (160 * k + 22) / s;
  if (Math.abs(x - boat) < clear) x = boat + clear > r + 60 / s ? boat - clear : boat + clear;
  const dir = Math.abs(x - boat) < clear * 1.6 ? Math.sign(x - boat) : x < (l + r) / 2 ? 1 : -1;
  leap(x * s, y * s, k, dir);
  setTimeout(() => leap(x * s - dir * 46 * k, y * s - 9 * k, k * 0.86, dir), 420);
  // Інколи — ще один, далі за рухом
  const far2 = x + (dir * step * 1.9) / s; const more = far2 > l && far2 < r && Math.abs(far2 - boat) > clear && Math.random() < 0.45;
  if (more) setTimeout(() => leap(x * s + dir * step * 1.9, y * s + 2, k, dir), 2050);
  setTimeout(() => { diving = false; }, more ? 4200 : 2700);
  return true;
}

// Планктон: тап запалює воду — спалах і вогники, що розпливаються хвилями й гаснуть
function plankton(x, y, k) {
  const g = h('em'); const w = 210 * k; g.style.cssText = `left:${px(x - w / 2)};top:${px(y - w * 0.17)};width:${px(w)};height:${px(w * 0.34)}`;
  water.append(g);
  gone(g, g.animate([{ opacity: 0, transform: 'scale(.15)' }, { opacity: 1, transform: 'scale(.7)', offset: 0.14 }, { opacity: 0.55, transform: 'scale(.88)', offset: 0.5 }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 4200, fill: 'both', easing: 'ease-out' }));
  burst('u', 30, () => {
    const a = rnd(0, 6.28); const r = Math.sqrt(Math.random()); const d = r * 105 * k; const s = rnd(0.45, 1.25) * (0.6 + 0.5 * k); const from = r * 0.1; const span = rnd(0.55, 0.88);
    const at = (t, opacity, m, dy, size) => ({ opacity, offset: Math.min(1, from + t * span), transform: `translate(${(x + Math.cos(a) * d * m).toFixed(1)}px, ${(y + Math.sin(a) * d * 0.3 * m + dy).toFixed(1)}px) scale(${size.toFixed(2)})` });
    return [{ ...at(0, 0, 0.25, 0, 0.2), offset: 0 }, at(0, 0, 0.25, 0, 0.2), at(0.16, 1, 0.8, -1, s), at(0.42, 0.35, 0.92, 1, s * 0.7), at(0.62, 0.95, 1, -1, s), at(1, 0, 1.12, 1, 0.3), { ...at(1, 0, 1.12, 1, 0.3), offset: 1 }];
  }, 5200);
}

// Перейти на нове місце: ноги по черзі, тулуб похитується; за межі свого відрізка не заходить
function walk(el, [a, b], reach, ms) {
  const s = layer.offsetHeight / pic().h; const half = ((b - a) / 2) * s; const from = Number(el.dataset.x) || 0;
  let to = from + (Math.random() < 0.5 ? -1 : 1) * rnd(...reach); if (Math.abs(to) > half) to = from > 0 ? from - rnd(...reach) : from + rnd(...reach);
  to = Math.max(-half, Math.min(half, to));
  el.dataset.x = to.toFixed(1);
  const time = Math.abs(to - from) * ms;
  el.animate([{ transform: `translateX(${from.toFixed(1)}px)` }, { transform: `translateX(${to.toFixed(1)}px)` }], { duration: time, fill: 'forwards', easing: 'linear' });
  return [Math.sign(to - from) || 1, time];
}
const swing = (el, frames, duration, time, extra = {}) => el.animate(frames, { duration, iterations: Math.max(1, Math.round(time / duration)), easing: 'ease-in-out', ...extra });

function gullStep() {
  if (!isSea() || calm() || beachGull.dataset.away || !layer.offsetWidth) return;
  const [farLeg, leg, body] = gullBox.children;
  if (Math.random() < 0.4) {
    // Дзьобає щось у піску
    body.animate([{ transform: 'none' }, { transform: 'rotate(52deg)', offset: 0.25 }, { transform: 'rotate(36deg)', offset: 0.4 }, { transform: 'rotate(54deg)', offset: 0.55 }, { transform: 'none' }], { duration: 1300, easing: 'ease-in-out' });
    return;
  }
  const [dir, time] = walk(gullWalk, pic().gull, [22, 60], 46);
  beachGull.classList.toggle('is-left', dir < 0);
  swing(leg, [{ transform: 'rotate(0)' }, { transform: 'rotate(-26deg)' }, { transform: 'rotate(0)' }, { transform: 'rotate(26deg)' }, { transform: 'rotate(0)' }], 460, time);
  swing(farLeg, [{ transform: 'rotate(0)' }, { transform: 'rotate(26deg)' }, { transform: 'rotate(0)' }, { transform: 'rotate(-26deg)' }, { transform: 'rotate(0)' }], 460, time);
  swing(body, [{ transform: 'none' }, { transform: 'translate(3%, -2%)' }, { transform: 'none' }], 230, time);
}

function crabStep() {
  if (!isSea() || calm() || crab.dataset.away || !layer.offsetWidth) return;
  const [a, b, c, d] = crabIn.children;
  if (Math.random() < 0.35) {
    // Махає клешнями
    swing(c, [{ transform: 'none' }, { transform: 'rotate(-16deg)' }, { transform: 'none' }], 420, 1300);
    swing(d, [{ transform: 'none' }, { transform: 'rotate(16deg)' }, { transform: 'none' }], 420, 1300, { delay: 140 });
    return;
  }
  const [, time] = walk(crabWalk, pic().crab, [18, 70], 24);
  swing(a, [{ transform: 'none' }, { transform: 'translateY(-7%) rotate(5deg)' }, { transform: 'none' }], 210, time);
  swing(b, [{ transform: 'translateY(-7%) rotate(-5deg)' }, { transform: 'none' }, { transform: 'translateY(-7%) rotate(-5deg)' }], 210, time);
}

// Пісок із-під краба
function dig() {
  const r = crab.getBoundingClientRect(); const o = layer.getBoundingClientRect(); const [x, y] = [r.left - o.left + r.width / 2, r.bottom - o.top];
  burst('b', 12, () => arc(x, y - 3, rnd(-16, 16), rnd(5, 14), 1, rnd(0.5, 0.98)), 700, 0, 'is-sand');
}
function crabHide() {
  if (crab.dataset.away) return;
  crab.dataset.away = '1';
  sfx('pick');
  dig();
  const down = crabIn.animate([{ transform: 'none' }, { transform: 'translateY(-14%) rotate(-5deg)', offset: 0.2 }, { transform: 'translateY(30%) rotate(6deg)', offset: 0.6 }, { transform: 'translateY(104%)' }], { duration: 620, fill: 'forwards', easing: 'ease-in' });
  // Спершу визирають самі очі, потім вилазить увесь
  setTimeout(() => {
    crabIn.animate([{ transform: 'translateY(104%)' }, { transform: 'translateY(68%)', offset: 0.16 }, { transform: 'translateY(68%)', offset: 0.7 }, { transform: 'none' }], { duration: 2600, easing: 'ease-in-out' }).finished.catch(() => {}).then(() => { delete crab.dataset.away; });
    down.cancel();
    setTimeout(dig, 1900);
  }, rnd(4500, 7500));
}

const hit = (el, x, y, m) => { const r = el.getBoundingClientRect(); return r.width && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; };
export function tapSea(cx, cy) {
  if (!isSea() || !layer?.offsetWidth || calm()) return false;
  if (hit(crab, cx, cy, 10)) { crabHide(); return true; }
  const r = layer.getBoundingClientRect(); const p = pic(); const s = r.height / p.h;
  const x = (cx - r.left) / s; const y = (cy - r.top) / s;
  if (y < p.sky || y > shoreAt(p, Math.max(0, Math.min(p.w, x)))) return false;
  const k = (p === WIDE ? 1.2 : 1) * (0.35 + 0.75 * (y - p.sky) / (p.shore[0][1] - p.sky));
  if (night()) { sfx('pick'); plankton(cx - r.left, cy - r.top, k); } else { rings(cx - r.left, cy - r.top, k); if (dolphins(x, y)) sfx('splash'); }
  return true;
}

// Прибій чути, коли море видно й нічого іншого не звучить: голосове, кружок, дзвінок, погода настрою
const busy = () => document.body.classList.contains('is-recording') || document.body.classList.contains('is-calling')
  || !!document.querySelector('.is-playing, .is-rec') || /\bis-(snowstorm|storm-me|storm-them)\b/.test(html.className);
// Скільки мс до наступної хвилі на картині
function nextWave() {
  const a = [...layer.querySelectorAll('.surf-wave')].find((w) => w.offsetWidth)?.getAnimations()[0];
  const ms = a?.effect.getTiming().duration;
  return ms ? ms - ((a.currentTime || 0) % ms) : 8500;
}
export const seaSound = () => surfSound(isSea() && !document.hidden && !html.classList.contains('is-covered') && !busy(), nextWave);

export function seaLoop() {
  setInterval(seaSound, 1500);
  document.addEventListener('visibilitychange', seaSound);
  loop(dolphins, 9000, 75000, 0.85);
  loop(gullStep, 2500, 4300, 0.75);
  loop(crabStep, 4000, 5200, 0.7);
}
