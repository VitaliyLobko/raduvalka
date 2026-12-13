// Погода від настрою (checkin.js weatherOf): «🥶 Замерзаю» — хуртовина, «🥵 Жарко» — спека з маревом, «🤯» — вихор думок. В обох на фоні,
// поки той, хто відмітив, не відмітиться інакше, і не довше кінця дня; гроза важливіша — під нею погоди нема.
// Хуртовина: холодна імла, сніг косо за вітром двома шарами, пориви раз на 6–12 с (сніг мчить швидше, біліє імла),
// позьомка внизу, іній по краях. Звук — тихий вітер (sound.js windSound), лише зі звуками й на відкритому екрані.
// Спека: тепла імла, велике сонце з променями, що поволі обертаються, над низом тремтить повітря.
// «🤯» — вихор думок: справжня лійка смерчу гуляє по небу й вигинається, по ній угору закручуються 💡, «?», «!» і формули;
// раз на 12–18 с вихор на мить розкручується швидше з мʼяким «пуф» під хмарою.
// Менше руху чи «спокійний фон» — усе стоїть, без поривів
import { h, reduceMotion } from './ui.js';
import { windSound } from './sound.js';

const html = document.documentElement;
const calm = () => reduceMotion || html.classList.contains('is-still');
const idle = () => document.hidden || html.classList.contains('is-covered');

let sky = null;
let kind = '';
let gustTimer = 0;
let windTimer = 0;
const windSync = () => windSound(kind === 'snow');
document.addEventListener('visibilitychange', windSync);

// Однакові на кожному відкритті (свій генератор)
const seeded = (seed) => {
  let s = seed;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
};

// Сніжинки: дальні — дрібні й повільніші, ближні — більші, розмиті й витягнуті вздовж вітру (штрихи); лише transform
function flakes() {
  const r = seeded(17);
  const out = [];
  const add = (n, near) => {
    for (let i = 0; i < n; i += 1) {
      const d = near ? 0.9 + r() * 0.6 : 1.7 + r() * 1.2;
      const size = near ? 5 + r() * 5 : 2.4 + r() * 2.6;
      const el = h('i', { class: `wx-flake${near ? ' is-near' : ''}` });
      el.style.cssText = `left:${(r() * 150 - 70).toFixed(1)}%;top:${(r() * 130 - 30).toFixed(1)}%;width:${(size * (near ? 2.6 : 1.3)).toFixed(1)}px;height:${size.toFixed(1)}px;`
        + `--o:${(near ? 0.7 + r() * 0.3 : 0.55 + r() * 0.35).toFixed(2)};--d:${d.toFixed(2)}s;--dl:${(-r() * d * 1.5).toFixed(2)}s;--w:${(r() * 40 - 20).toFixed(0)}px`;
      out.push(el);
    }
  };
  add(150, false);
  add(46, true);
  return out;
}

// Пелена: широкі розмиті білі смуги, що проносяться через увесь екран за вітром — повітря повне снігу
const sheets = () => [0, 1, 2].map((i) => {
  const el = h('i', { class: 'wx-sheet' });
  el.style.cssText = `top:${[18, 46, 70][i]}%;--d:${[5.5, 7, 6.2][i]}s;--dl:${[-1, -4.2, -2.6][i]}s;--o:${[0.5, 0.42, 0.55][i]}`;
  return el;
});

// Позьомка: довгі білі смуги біля землі, що мчать за вітром
const drifts = () => [0, 1, 2, 3].map((i) => {
  const el = h('i', { class: 'wx-drift' });
  el.style.cssText = `bottom:${[2, 8, 15, 5][i]}%;--d:${[3.2, 4.4, 5.6, 3.8][i]}s;--dl:${[-0.4, -2.1, -3.5, -1.2][i]}s;--o:${[0.7, 0.5, 0.35, 0.6][i]}`;
  return el;
});

// Іній по краях: шум, перетворений на білі кристалики, лише біля країв (малюється один раз)
const FROST = '<svg aria-hidden="true" width="100%" height="100%"><filter id="wx-frost-f" x="0" y="0" width="100%" height="100%">'
  + '<feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4"/>'
  + '<feColorMatrix values="0 0 0 0 .93  0 0 0 0 .96  0 0 0 0 1  0 0 0 -2.6 1.75"/></filter>'
  + '<rect width="100%" height="100%" filter="url(#wx-frost-f)"/></svg>';

// Хвилі марева: тонкі хвилясті лінії піднімаються від низу й тануть
const WAVE = '<svg viewBox="0 0 400 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10 Q25 2 50 10 T100 10 T150 10 T200 10 T250 10 T300 10 T350 10 T400 10" fill="none"/></svg>';
const waves = () => [0, 1, 2, 3, 4, 5].map((i) => {
  const el = h('i', { class: 'wx-wave', html: WAVE });
  el.style.cssText = `bottom:${[4, 10, 2, 14, 7, 18][i]}%;--d:${[7, 8.5, 6.5, 9, 7.5, 8][i]}s;--dl:${(-i * 1.35).toFixed(2)}s`;
  return el;
});

// Порив: сніг мчить удвічі швидше секунду-дві, імла біліє
function gust() {
  if (!sky || kind !== 'snow' || idle() || calm()) return;
  const flakesNow = sky.getAnimations({ subtree: true }).filter((a) => a.animationName === 'wx-blow');
  for (const a of flakesNow) a.updatePlaybackRate(2);
  sky.querySelector('.wx-white')?.animate([{ opacity: 0 }, { opacity: 0.45, offset: 0.35 }, { opacity: 0 }], { duration: 2600, easing: 'ease-in-out' });
  setTimeout(() => { for (const a of flakesNow) a.updatePlaybackRate(1); }, 1700);
}
function gustLoop() {
  clearTimeout(gustTimer);
  gustTimer = setTimeout(() => { gust(); gustLoop(); }, 6000 + Math.random() * 6000);
}

// Вихор думок: справжня лійка торнадо — сотні мʼяких клубків пилу, що кружляють навколо зігнутої осі (широко під хмарою,
// тонким хоботом донизу), біля землі — вихор уламків. Вісь гуляє: низ ходить по екрану, тіло вигинається.
// Знаки й формули підіймаються по тій самій осі від вістря до хмари й там розлітаються. Малює canvas (dpr ≤ 2)
const GLYPHS = ['E=mc²', '💡', '?', 'a²+b²=c²', '!', '∫', '✨', 'π≈3,14', '?!', '√2', '💭', 'x²', '∞', 'eⁱᵖ+1=0', '💡',
  '∑', '!?', '2+2', '?', 'sin x', '✨', 'Δ', '!', 'φ', '💡', 'n!'];
const TOP = 0.08;
const TIP = 0.66;
const RISE = 9000;
const PUFFS = 520;
const DEBRIS = 46;
const CLOUD = 22;
let tw = null;

const rTop = () => Math.min(innerWidth * 0.34, 165);
// Радіус лійки на висоті u (0 — під хмарою, 1 — вістря): увігнутий конус, як у справжнього смерчу
const radius = (u) => 7 + (rTop() - 7) * (1 - u) ** 2.3;
// Кутова швидкість: унизу крутить швидше
const spin = (u) => 1 / (300 + 520 * (1 - u));

// Вісь: верх майже на місці, низ гуляє по екрану; посередині тіло вигинається хвилею
function axis(u) {
  const W = innerWidth;
  const c = tw.clock;
  const top = W / 2 + W * 0.06 * Math.sin(c / 9000);
  const low = W / 2 + W * 0.2 * Math.sin(c / 6100) + W * 0.07 * Math.sin(c / 2300 + 1);
  return top + (low - top) * u ** 1.4 + W * 0.06 * Math.sin(u * Math.PI) * Math.sin(c / 1700);
}

// Мʼякий клубок: радіальний градієнт, намальований раз на тему
function sprite(dark) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  const [r, gg, b] = dark ? [222, 206, 255] : [96, 70, 138];
  gr.addColorStop(0, `rgba(${r},${gg},${b},1)`);
  gr.addColorStop(0.45, `rgba(${r},${gg},${b},.5)`);
  gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function tornado() {
  const r = seeded(23);
  const els = GLYPHS.map((g) => {
    const emoji = /[\u{1F300}-\u{1FAFF}✨]/u.test(g);
    const el = h('i', { class: `wx-glyph${emoji ? ' is-emoji' : g.length > 2 ? ' is-math' : ''}` }, g);
    el.style.setProperty('--s', `${(g.length > 4 ? 12 + r() * 4 : 14 + r() * 10).toFixed(0)}px`);
    return el;
  });
  const canvas = h('canvas', { class: 'wx-vortex' });
  tw = {
    els, canvas, ctx: canvas.getContext('2d'), sprites: {},
    ph: GLYPHS.map((_, i) => (i / GLYPHS.length + r() * 0.03) % 1), th: GLYPHS.map(() => r() * Math.PI * 2),
    puffs: Array.from({ length: PUFFS }, () => ({ u: r(), th: r() * Math.PI * 2, s: 0.7 + r() * 0.6, a: 0.5 + r() * 0.5 })),
    debris: Array.from({ length: DEBRIS }, () => ({ k: r(), th: r() * Math.PI * 2, s: 0.5 + r() * 0.8, h: r() })),
    cloud: Array.from({ length: CLOUD }, () => ({ th: r() * Math.PI * 2, k: 0.6 + r() * 0.7, s: 0.8 + r() * 0.6 })),
    speed: 1, clock: r() * 20000, last: performance.now(), raf: 0,
  };
  return h('i', { class: 'wx-tornado' }, canvas, ...els, h('i', { class: 'wx-puff' }));
}

function draw() {
  const { canvas, ctx } = tw;
  const W = innerWidth;
  const H = innerHeight;
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const dark = html.hasAttribute('data-dark');
  const img = tw.sprites[dark] || (tw.sprites[dark] = sprite(dark));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const top = H * TOP;
  const tip = H * TIP;
  const blob = (x, y, size, a) => { ctx.globalAlpha = a; ctx.drawImage(img, x - size / 2, y - size / 2, size, size); };
  // Хмара, з якої звисає лійка: широкі клубки, що поволі обертаються
  const tx = axis(0);
  for (const p of tw.cloud) {
    const R = rTop() * 1.25 * p.k;
    blob(tx + R * Math.cos(p.th), top - 10 + R * 0.18 * Math.sin(p.th), 80 * p.s, 0.16);
  }
  // Тіло: спершу задні клубки, потім передні — так видно обʼєм і обертання
  for (const front of [false, true]) {
    for (const p of tw.puffs) {
      if (Math.sin(p.th) > 0 !== front) continue;
      const R = radius(p.u);
      const y = top + (tip - top) * p.u + R * 0.14 * Math.sin(p.th);
      const size = (8 + R * 0.5) * p.s;
      const fade = Math.min(1, p.u * 6 + 0.25) * Math.min(1, (1 - p.u) * 14 + 0.3);
      // Край лійки (бік, cos ≈ ±1) щільніший — так читається силует
      const rim = 0.6 + 0.4 * Math.abs(Math.cos(p.th));
      blob(axis(p.u) + R * Math.cos(p.th), y, size, (front ? 0.34 : 0.2) * p.a * fade * rim);
    }
  }
  // Уламки біля землі: пласке кільце, що кружляє навколо вістря
  const bx = axis(1);
  for (const p of tw.debris) {
    const R = 14 + 60 * p.k;
    blob(bx + R * Math.cos(p.th), tip + 4 - 30 * p.h * (1 - p.k) + R * 0.22 * Math.sin(p.th), 14 * p.s + 12 * p.k, 0.26);
  }
  ctx.globalAlpha = 1;
}

// Знаки: від вістря (t=0) вгору по лійці (t=1), угорі — розлітаються з хмари
function place() {
  const H = innerHeight;
  const top = H * TOP;
  const tip = H * TIP;
  tw.els.forEach((el, i) => {
    const t = (tw.ph[i] + tw.clock / RISE) % 1;
    const u = 1 - t;
    const out = t > 0.86 ? (t - 0.86) / 0.14 : 0;
    const rad = radius(u) * 0.85 + out * 140;
    const th = tw.th[i];
    const depth = (Math.sin(th) + 1) / 2;
    const x = axis(u) + rad * Math.cos(th);
    const y = tip - (tip - top) * t + rad * 0.14 * Math.sin(th) - out * 30;
    const k = 0.65 + 0.5 * depth;
    const o = Math.min(1, t * 7) * (1 - out) * (0.35 + 0.65 * depth);
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${k.toFixed(3)})`;
    el.style.opacity = o.toFixed(3);
  });
  const flash = sky?.querySelector('.wx-puff');
  if (flash) flash.style.left = `${axis(0).toFixed(0)}px`;
}

// Крок часу: клубки кружляють і поволі піднімаються, знаки кружляють трохи повільніше за пил
function step(dt) {
  tw.clock += dt;
  for (const p of tw.puffs) {
    p.th += dt * spin(p.u);
    p.u -= dt / 26000;
    if (p.u < 0) p.u += 1;
  }
  for (const p of tw.debris) p.th += dt / 230;
  for (const p of tw.cloud) p.th += dt / 2600;
  tw.els.forEach((_, i) => { tw.th[i] += dt * spin(1 - (tw.ph[i] + tw.clock / RISE) % 1) * 0.8; });
}

function frame(now) {
  if (!tw) return;
  const dt = Math.min(100, now - tw.last);
  tw.last = now;
  if (!idle()) { step(dt * tw.speed); draw(); place(); }
  tw.raf = requestAnimationFrame(frame);
}

function tornadoStop() {
  if (tw) cancelAnimationFrame(tw.raf);
  tw = null;
}

// «Пуф»: вихор на мить розкручується втричі швидше, під хмарою спалахує — ідеї вилітають
function puff() {
  if (!sky || kind !== 'mind' || !tw || idle() || calm()) return;
  tw.speed = 3;
  setTimeout(() => { if (tw) tw.speed = 1; }, 1300);
  sky.querySelector('.wx-puff')?.animate([{ opacity: 0, scale: '.3' }, { opacity: 0.9, scale: '1', offset: 0.25 }, { opacity: 0, scale: '2.2' }],
    { duration: 1800, easing: 'ease-out' });
}
function puffLoop() {
  clearTimeout(gustTimer);
  gustTimer = setTimeout(() => { puff(); puffLoop(); }, 12000 + Math.random() * 6000);
}

function build(next) {
  if (next === 'mind') {
    return h('div', { class: 'weather-sky is-mind', 'aria-hidden': 'true' }, h('i', { class: 'wx-haze' }), tornado());
  }
  if (next === 'snow') {
    return h('div', { class: 'weather-sky is-snow', 'aria-hidden': 'true' },
      h('i', { class: 'wx-cold' }), h('i', { class: 'wx-white' }), ...sheets(), ...flakes(), ...drifts(), h('i', { class: 'wx-frost', html: FROST }));
  }
  return h('div', { class: 'weather-sky is-heat', 'aria-hidden': 'true' },
    h('i', { class: 'wx-warm' }), h('i', { class: 'wx-rays' }), h('i', { class: 'wx-sun' }), h('i', { class: 'wx-ground' }), ...waves());
}

// 'snow' | 'heat' | 'mind' | '' — увімкнути, змінити чи прибрати погоду на фоні
export function weather(next = '') {
  if (next === kind) return;
  clearTimeout(gustTimer);
  clearInterval(windTimer);
  tornadoStop();
  const old = sky;
  sky = null;
  kind = next;
  html.classList.toggle('is-snowstorm', next === 'snow');
  html.classList.toggle('is-heat', next === 'heat');
  html.classList.toggle('is-mind', next === 'mind');
  windSync();
  // Стара погода розходиться за 2 с (без руху — одразу)
  if (old && !reduceMotion) old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2000, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
  else old?.remove();
  if (!next) return;
  sky = build(next);
  (document.querySelector('.depth-root') || document.body).append(sky);
  if (!reduceMotion) sky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 2500, easing: 'ease-out' });
  if (next === 'mind') {
    draw();
    place();
    if (!calm()) {
      tw.raf = requestAnimationFrame(frame);
      setTimeout(puff, 2500);
      puffLoop();
    }
  }
  if (next === 'snow') {
    gustLoop();
    windTimer = setInterval(windSync, 2000);
  }
}

// Для «Отладки» й тестів: порив чи «пуф» зараз і яка погода зараз
export const weatherGust = () => (kind === 'mind' ? puff() : gust());
export const weatherNow = () => kind;
