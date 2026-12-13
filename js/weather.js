// Погода від настрою (checkin.js weatherOf): «🥶 Замерзаю» — хуртовина, «🥵 Жарко» — спека з маревом, «🤯» — смерч ідей. В обох на фоні,
// поки той, хто відмітив, не відмітиться інакше, і не довше кінця дня; гроза важливіша — під нею погоди нема.
// Хуртовина: холодна імла, сніг косо за вітром двома шарами, пориви раз на 6–12 с (сніг мчить швидше, біліє імла),
// позьомка внизу, іній по краях. Звук — тихий вітер (sound.js windSound), лише зі звуками й на відкритому екрані.
// Спека: тепла імла, велике сонце з променями, що поволі обертаються, над низом тремтить повітря.
// «🤯» — смерч ідей: лійка посеред неба, по ній знизу вгору закручуються 💡, «?», «!», ✨, 💭 і вгорі розлітаються;
// раз на 12–18 с смерч на мить розкручується швидше з мʼяким «пуф» угорі.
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

// Смерч ідей: лійка, вузька внизу й широка вгорі (частки висоти екрана); знаки піднімаються по ній від вістря вгору,
// закручуючись по витку, що ширшає, — ближчі до нас (перед лійкою) більші й яскравіші; вгорі розлітаються й тануть.
// Рух — requestAnimationFrame, лише transform і opacity; поки екран схований чи під шторкою — стоїть
const GLYPHS = ['💡', '?', '!', '✨', '💭', '∞', 'π', '?!', '★', '💡', '∑', '≈', '!', '?', '✨', '💡', '💭', '!?', '★', 'π', '?', '✨', '💡', '!', '∞', '?'];
const TOP = 0.07;
const TIP = 0.62;
const RISE = 9000;
const funnelR = () => Math.min(innerWidth * 0.42, 190);
let tw = null;

// Тіло смерчу — стос мʼяких кілець, що вужчають донизу (ширина — як радіус витка в place()) і гойдаються з
// відставанням одне від одного: лійка вигинається, як жива
const RINGS = 15;
function rings() {
  const rMax = funnelR();
  return Array.from({ length: RINGS }, (_, i) => {
    const t = 1 - i / (RINGS - 1);
    const w = 2 * (6 + rMax * t ** 1.5) + 24;
    const el = h('i', { class: 'wx-ring' });
    el.style.cssText = `top:${((TOP + (TIP - TOP) * (i / (RINGS - 1))) * 100).toFixed(1)}%;width:${w.toFixed(0)}px;height:${(14 + 30 * t).toFixed(0)}px;`
      + `margin-left:${(-w / 2).toFixed(0)}px;--dl:${(-i * 0.18).toFixed(2)}s;--sw:${(4 + 10 * (1 - t)).toFixed(0)}px`;
    return el;
  });
}

function tornado() {
  const r = seeded(23);
  const els = GLYPHS.map((g) => {
    const el = h('i', { class: `wx-glyph${/[\u{1F300}-\u{1FAFF}✨]/u.test(g) ? ' is-emoji' : ''}` }, g);
    el.style.setProperty('--s', `${(14 + r() * 12).toFixed(0)}px`);
    return el;
  });
  tw = { els, ph: GLYPHS.map((_, i) => (i / GLYPHS.length + r() * 0.03) % 1), th: GLYPHS.map(() => r() * Math.PI * 2),
    speed: 1, clock: 0, last: performance.now(), raf: 0 };
  return h('i', { class: 'wx-tornado' }, ...rings(), h('i', { class: 'wx-dust' }), ...els, h('i', { class: 'wx-puff' }));
}

function place() {
  const H = innerHeight;
  const cx = innerWidth / 2;
  const top = H * TOP;
  const tip = H * TIP;
  const rMax = funnelR();
  tw.els.forEach((el, i) => {
    const t = (tw.ph[i] + tw.clock / RISE) % 1;
    const out = t > 0.86 ? (t - 0.86) / 0.14 : 0;
    const rad = 6 + rMax * t ** 1.5 + out * 140;
    const th = tw.th[i] + t * 7 * Math.PI + tw.clock / 650;
    const depth = (Math.sin(th) + 1) / 2;
    const x = cx + rad * Math.cos(th);
    const y = tip - (tip - top) * t + rad * 0.16 * Math.sin(th) - out * 30;
    const k = 0.65 + 0.5 * depth;
    const o = Math.min(1, t * 7) * (1 - out) * (0.45 + 0.55 * depth);
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${k.toFixed(3)})`;
    el.style.opacity = o.toFixed(3);
  });
}

function frame(now) {
  if (!tw) return;
  const dt = Math.min(100, now - tw.last);
  tw.last = now;
  if (!idle()) { tw.clock += dt * tw.speed; place(); }
  tw.raf = requestAnimationFrame(frame);
}

function tornadoStop() {
  if (tw) cancelAnimationFrame(tw.raf);
  tw = null;
}

// «Пуф»: смерч на мить розкручується втричі швидше, вгорі спалахує хмаринка — ідеї вилітають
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
