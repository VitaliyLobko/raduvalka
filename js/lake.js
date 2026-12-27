// Її осіннє озеро: качки плавають парою (тап — пірнають хвостом угору), листок падає на воду й пливе, від тапу по воді — кола;
// білка бігає листям біля тикви й гризе жолудь (тап — ховається за тикву); уночі туман і вогник у хатинці.
// Координати — px картин art/season/autumn-b-* (висока 900×1860, широка 1760×990)
import { h } from './ui.js';
import { sqTail, sqSit, sqHead, sqPaws, sqRun, sqRunHead, sqRunTail, sqHind, sqFore, drake, hen, wake, hutLight, hutGlint, LEAF } from './lakeart.js';
import { calm, rnd } from './nysky.js';
import { loop } from './skylife.js';
import { sfx } from './sound.js';
import { after, ringsOn } from './water.js';

const html = document.documentElement;
const isLake = () => html.dataset.side === 'vona' && html.classList.contains('is-autumn') && !['is-love', 'is-bday', 'is-newyear'].some((c) => html.classList.contains(c));

const TALL = {
  w: 900, h: 1860, sky: 1088, hut: [668, 1],
  shore: [[0, 1558], [150, 1543], [300, 1517], [500, 1510], [700, 1493], [900, 1490]],
  // Де плавають: від, до, вода під качуром; куди падає листя: від, до, далі, ближче
  duck: [150, 720, 1318], leaf: [130, 760, 1190, 1440], pumpkin: [108, 94],
};
const WIDE = {
  w: 1760, h: 990, sky: 579, hut: [1010, 0.92],
  shore: [[0, 800], [150, 835], [300, 840], [500, 842], [650, 830], [800, 808], [1000, 795], [1250, 798], [1400, 812], [1550, 830], [1760, 845]],
  duck: [360, 1320, 706], leaf: [220, 1500, 640, 772], pumpkin: [150, 130],
};
const pic = () => (innerWidth >= innerHeight ? WIDE : TALL);
const shoreAt = (p, x) => { const i = Math.max(1, p.shore.findIndex(([a]) => a >= x)); const [a, b] = [p.shore[i - 1], p.shore[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
const part = (cls, art) => h('i', { class: cls, html: art });
const swing = (el, frames, duration, time, extra = {}) => el.animate(frames.map((transform) => ({ transform })), { duration, iterations: Math.max(1, Math.round(time / duration)), easing: 'ease-in-out', ...extra });
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

const duck = (art) => {
  const body = part('duck-in', art);
  const el = h('span', { class: 'duck' }, h('span', { class: 'duck-face' }, part('duck-wake', wake), part('duck-mirror', art), h('span', { class: 'duck-clip' }, body)));
  return { el, body, x: 0, go: null };
};
const pair = [duck(drake), duck(hen)];
const water = h('span', { class: 'sea-water lake-water' });
const hut = h('span', { class: 'hut' }, part('hut-light', hutLight), part('hut-glint', hutGlint));
const mists = [h('i', { class: 'mist' }), h('i', { class: 'mist is-near' })];
let layer = null;

const scale = () => layer.offsetHeight / pic().h;
const set = (d, x) => { d.x = x; d.el.style.transform = `translateX(${x.toFixed(1)}px)`; };

// Екран повернули чи змінили вікно — інша картина, інші місця
function place() {
  const p = pic();
  const at = (el, x, y) => { el.style.left = `${((x / p.w) * 100).toFixed(2)}%`; el.style.top = `${((y / p.h) * 100).toFixed(2)}%`; };
  const [a, b, y] = p.duck;
  pair.forEach((d, i) => { d.go?.cancel(); at(d.el, (a + b) / 2, y - i * (p === WIDE ? 13 : 22)); set(d, i ? -26 : 26); });
  const [hx, k] = p.hut;
  at(hut, hx - 60 * k, p.sky - 90 * k);
  hut.style.width = `${((120 * k) / p.w) * 100}%`; hut.style.height = `${((180 * k) / p.h) * 100}%`;
  mists.forEach((m, i) => { m.style.top = `${((p.sky / p.h) * 100 + (i ? 1.4 : -3)).toFixed(2)}%`; });
  walk.getAnimations().forEach((x) => x.cancel()); stand(home());
}
export function lakeLayer() {
  layer = h('span', { class: 'lake-pic' }, hut, water, pair[1].el, pair[0].el, ...mists);
  place();
  addEventListener('resize', place);
  return layer;
}

// Пара пливе на нове місце: качур попереду, качка трохи згодом і далі від нас
function swim() {
  if (!isLake() || calm() || !layer.offsetWidth || pair.some((d) => d.go || d.down)) return;
  const s = scale(); const [a, b] = pic().duck; const half = ((b - a) / 2) * s; const lead = pair[0];
  const reach = rnd(0.35, 0.8) * half; const dir = Math.abs(lead.x + reach) > half || (lead.x - reach > -half && Math.random() < 0.5) ? -1 : 1;
  const to = Math.max(-half, Math.min(half, lead.x + dir * reach)); const gap = innerWidth >= innerHeight ? 66 : 46;
  pair.forEach((d, i) => after(i * 700, () => {
    const from = d.x; const end = to - i * dir * gap; const way = end - from;
    if (Math.abs(way) < 6) return;
    d.el.classList.toggle('is-left', way < 0); d.el.classList.add('is-swim');
    const ms = Math.abs(way) * 62 + 900;
    set(d, end);
    d.go = d.el.animate([{ transform: `translateX(${from.toFixed(1)}px)` }, { transform: `translateX(${end.toFixed(1)}px)` }], { duration: ms, easing: 'cubic-bezier(.35, 0, .55, 1)' });
    d.go.finished.catch(() => {}).then(() => { d.go = null; d.el.classList.remove('is-swim'); });
  }));
}

// Хвостом угору: перекинулась, дриґає лапами, вирівнялась
function dive(d) {
  if (d.down || calm()) return;
  d.down = true; d.go?.pause();
  const r = d.el.getBoundingClientRect(); const o = layer.getBoundingClientRect(); const [x, y] = [r.left - o.left, r.top - o.top];
  d.el.classList.add('is-down');
  ringsOn(water, x, y, 0.35, 2);
  d.body.animate([
    { transform: 'none' }, { transform: 'translateY(-6%) rotate(-10deg)', offset: 0.07 }, { transform: 'translateY(21%) rotate(84deg)', offset: 0.22 },
    ...[72, 88, 74, 87, 76].map((a, i) => ({ transform: `translateY(21%) rotate(${a}deg)`, offset: 0.33 + i * 0.1 })),
    { transform: 'translateY(-5%) rotate(-8deg)', offset: 0.9 }, { transform: 'none' }], { duration: 3000, easing: 'ease-in-out' }).finished.catch(() => {})
    .then(() => { d.down = false; d.el.classList.remove('is-down'); d.go?.play(); });
  after(2450, () => ringsOn(water, x, y, 0.35, 2));
}
const divePair = (first) => { dive(first); after(650, () => dive(pair.find((d) => d !== first))); };

// Листок гойдається до води, лягає — кола — і тихо пливе
const LEAVES = ['#D9462E', '#F2B13C', '#B8562B', '#E8743B'];
function leafFall() {
  if (!isLake() || calm() || !layer.offsetWidth) return;
  const s = scale(); const [l, r, far, near] = pic().leaf;
  const x = rnd(l, r) * s; const y = rnd(far, near) * s; const k = 0.5 + 0.5 * ((y / s - far) / (near - far));
  const el = h('span', { class: 'lake-leaf', html: LEAF });
  el.style.setProperty('--leaf', LEAVES[Math.floor(rnd(0, 4))]);
  const T = 17000; const land = 4200 / T; const side = Math.random() < 0.5 ? -1 : 1; const up = Math.min(240, y * 0.45); const drift = rnd(24, 60) * side; const turn = rnd(0, 360);
  const pose = (dx, dy, a, flat) => `translate(${(x + dx).toFixed(1)}px, ${(y + dy).toFixed(1)}px) scale(${k.toFixed(2)}, ${(k * flat).toFixed(2)}) rotate(${a.toFixed(0)}deg)`;
  el.animate([
    ...Array.from({ length: 13 }, (_, i) => { const t = i / 12; const sway = Math.cos(t * Math.PI * 3.5) * 34 * (1 - t); return { offset: t * land, opacity: Math.min(1, t * 5), transform: pose(sway * side, -up * (1 - t), turn + sway * 1.7, 0.95 - 0.5 * t) }; }),
    { offset: 0.6, opacity: 1, transform: pose(drift * 0.6, 1, turn + 22, 0.45) }, { offset: 0.88, opacity: 0.9, transform: pose(drift * 0.93, 0, turn + 36, 0.45) }, { offset: 1, opacity: 0, transform: pose(drift, 0, turn + 40, 0.45) },
  ], { duration: T, easing: 'linear', fill: 'both' }).finished.then(() => el.remove(), () => el.remove());
  water.append(el);
  after(land * T - 40, () => ringsOn(water, x, y, k * 0.5, 3));
}

// Білка: сидить із жолудем або стрибає. Місце — px від лівого краю тикви: від'ємне — на листі, більше — за тиквою
const sit = { tail: part('sq-tail', sqTail), body: part('', sqSit), head: part('sq-head', sqHead), paws: part('sq-paws', sqPaws) };
const run = { tail: part('sq-tail', sqRunTail), fore: part('sq-fore', sqFore), hind: part('sq-hind', sqHind), body: part('', sqRun), head: part('', sqRunHead) };
const hop = h('span', { class: 'sq-hop' }, h('span', { class: 'sq-pose is-sitting' }, ...Object.values(sit)), h('span', { class: 'sq-pose is-running' }, ...Object.values(run)));
const walk = h('span', { class: 'sq-walk' }, h('span', { class: 'sq-face' }, h('i', { class: 'sq-shade' }), hop));
export const squirrel = h('span', { class: 'squirrel is-left' }, walk);
let spot = 0; let busy = false;
const big = () => (pic() === WIDE ? 1.44 : 1);
const home = () => -38 * big();
const stand = (x) => { spot = x; walk.style.transform = `translateX(${x.toFixed(1)}px)`; };

async function dash(to, speed = 120) {
  const from = spot; const ms = (Math.abs(to - from) / (speed * big())) * 1000;
  if (ms < 60) return;
  const beat = speed > 150 ? 210 : 280; const time = Math.max(beat, Math.round(ms / beat) * beat);
  squirrel.classList.toggle('is-left', to < from); squirrel.classList.add('is-run');
  stand(to);
  walk.animate([{ transform: `translateX(${from.toFixed(1)}px)` }, { transform: `translateX(${to.toFixed(1)}px)` }], { duration: time, easing: 'linear' });
  swing(hop, ['none', 'translateY(-24%) rotate(-9deg)', 'translateY(-20%) rotate(7deg)', 'none'], beat, time, { easing: 'linear' });
  swing(run.hind, ['rotate(-22deg)', 'rotate(48deg)', 'rotate(-22deg)'], beat, time);
  swing(run.fore, ['rotate(24deg)', 'rotate(-52deg)', 'rotate(24deg)'], beat, time);
  swing(run.tail, ['rotate(8deg)', 'rotate(-12deg)', 'rotate(8deg)'], beat, time);
  await wait(time);
  squirrel.classList.remove('is-run');
}
function gnaw(ms = 2600) {
  swing(sit.head, ['none', 'translateY(3%) rotate(4deg)', 'none'], 170, ms);
  swing(sit.paws, ['none', 'translateY(-3%) rotate(-5deg)', 'none'], 340, ms);
  swing(sit.tail, ['none', 'rotate(-7deg)', 'none'], 1300, ms);
}
const flick = () => swing(sit.tail, ['none', 'rotate(9deg)', 'rotate(-8deg)', 'none'], 420, 840);
const seen = () => isLake() && !calm() && squirrel.offsetParent;
async function squirrelStep() {
  if (busy || !seen()) return;
  busy = true;
  const what = Math.random();
  if (what < 0.5) { gnaw(); await wait(2600); } else if (what < 0.65) { squirrel.classList.toggle('is-left'); flick(); await wait(900); } else {
    const left = -Math.min((pic() === WIDE ? 230 : 160), squirrel.getBoundingClientRect().left - 40);
    let to = rnd(left, home()); if (Math.abs(to - spot) < 40) to = spot < (left + home()) / 2 ? home() : left;
    await dash(to); flick();
  }
  busy = false;
}
// Чкурнула за тикву, двічі визирнула — чи пішли — і вийшла
async function hide() {
  busy = true;
  const width = pic().pumpkin[0];
  sfx('pick');
  hop.animate([{ transform: 'none' }, { transform: 'translateY(-34%)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
  await wait(200);
  await dash(width / 2, 260);
  for (const ms of [rnd(900, 1700), rnd(700, 1500)]) {
    await wait(ms);
    const from = spot; const to = 7 * big();
    squirrel.classList.add('is-left'); stand(to);
    walk.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: 420, easing: 'ease-out' });
    await wait(650); swing(sit.head, ['none', 'rotate(-9deg)', 'none'], 420, 840); await wait(1200);
    stand(from);
    walk.animate([{ transform: `translateX(${to}px)` }, { transform: `translateX(${from}px)` }], { duration: 190, easing: 'ease-in' });
  }
  await wait(900);
  await dash(home() - rnd(0, 40), 110);
  gnaw(); await wait(2600);
  busy = false;
}

// Уночі в хатинці світиться; часом гасне ненадовго. Тап — вимкнути чи ввімкнути
const light = (on) => hut.classList.toggle('is-lit', on);
function hutBlink() { if ('dark' in html.dataset && isLake()) { light(false); after(rnd(5000, 9000), () => light(true)); } }

const hit = (el, x, y, m) => { const r = el.getBoundingClientRect(); return r.width && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; };
export function tapLake(cx, cy) {
  if (!isLake() || !layer?.offsetWidth || calm()) return false;
  // За тиквою білку не видно — там тап по тикві
  const q = squirrel.getBoundingClientRect(); const [pw, ph] = pic().pumpkin;
  if (cx >= q.left && cx <= q.left + pw && cy <= q.top && cy >= q.top - ph) return false;
  if (hit(walk.firstChild, cx, cy, 8)) { if (!busy || spot < 0) { if (!hide.on) { hide.on = true; hide().finally(() => { hide.on = false; }); } } return true; }
  const d = pair.find((v) => hit(v.body, cx, cy, 10));
  if (d) { if (!d.down) { sfx('splash'); divePair(d); } return true; }
  if ('dark' in html.dataset && hit(hut.firstChild, cx, cy, 4)) { sfx('pick'); light(!hut.classList.contains('is-lit')); return true; }
  const r = layer.getBoundingClientRect(); const p = pic(); const s = r.height / p.h;
  const x = (cx - r.left) / s; const y = (cy - r.top) / s;
  if (y < p.sky || y > shoreAt(p, Math.max(0, Math.min(p.w, x)))) return false;
  sfx('splash');
  ringsOn(water, cx - r.left, cy - r.top, 0.3 + (0.7 * (y - p.sky)) / (p.shore[0][1] - p.sky), 4);
  return true;
}

export function lakeLoop() {
  after(1800, () => light(true));
  loop(swim, 2500, 9000, 0.7);
  loop(leafFall, 3500, 11000, 0.75);
  loop(squirrelStep, 2000, 5200, 0.8);
  loop(() => divePair(pair[0]), 21000, 48000, 0.5);
  loop(hutBlink, 60000, 70000, 0.25);
}
