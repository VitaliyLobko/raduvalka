// Погода від настрою (checkin.js weatherOf): «🥶 Замерзаю» — хуртовина, «🥵 Жарко» — спека з маревом, «🤯» — вихор думок. В обох на фоні,
// поки той, хто відмітив, не відмітиться інакше, і не довше кінця дня; гроза важливіша — під нею погоди нема.
// Хуртовина: холодна імла, сніг косо за вітром двома шарами, пориви раз на 6–12 с (сніг мчить швидше, біліє імла),
// позьомка внизу, іній по краях. Звук — тихий вітер (sound.js windSound), лише зі звуками й на відкритому екрані.
// Спека: тепла імла, велике сонце з променями, що поволі обертаються, над низом тремтить повітря.
// «🤯» — вихор думок: угорі неба по спіралі кружляють «?», «!», ✨, 💭, ∞, π (ближчі до центру — швидше); раз на 12–18 с
// вихор стягується в центр і розлітається з мʼяким «пуф».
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

// Вихор думок: знаки на колах різного радіуса; період росте з радіусом — спіраль, що закручується
const GLYPHS = ['?', '!', '✨', '💭', '∞', 'π', '?!', '★', '∑', '≈', '💡', '?', '!', '✨', '∞', '💭', '?', '★', '!?', 'π', '✨', '?'];
function swirl() {
  const r = seeded(23);
  const kids = GLYPHS.map((g, i) => {
    const rad = 34 + (i / GLYPHS.length) * 150 + r() * 14;
    const el = h('i', { class: `wx-glyph${/[\u{1F300}-\u{1FAFF}\u2728]/u.test(g) ? ' is-emoji' : ''}` }, g);
    el.style.cssText = `--a:${(i * 137.5 % 360).toFixed(0)}deg;--r:${rad.toFixed(0)}px;--d:${(5 + rad / 14).toFixed(1)}s;`
      + `--s:${(13 + r() * 13).toFixed(0)}px;--o:${(0.55 + r() * 0.4).toFixed(2)}`;
    return el;
  });
  return h('i', { class: 'wx-swirl' }, ...kids);
}

// «Пуф»: вихор стискається в точку й розлітається, хмаринка-спалах у центрі
function puff() {
  if (!sky || kind !== 'mind' || idle() || calm()) return;
  sky.querySelector('.wx-swirl')?.animate([
    { scale: '1', rotate: '0deg' }, { scale: '.12', rotate: '-200deg', offset: 0.55, easing: 'cubic-bezier(.2,.9,.3,1.3)' },
    { scale: '1.35', rotate: '-240deg', offset: 0.78 }, { scale: '1', rotate: '-250deg' }], { duration: 2600, easing: 'ease-in' });
  sky.querySelector('.wx-puff')?.animate([{ opacity: 0, scale: '.2' }, { opacity: 0, scale: '.2', offset: 0.5 },
    { opacity: 0.85, scale: '1', offset: 0.6 }, { opacity: 0, scale: '2.4' }], { duration: 2600, easing: 'ease-out' });
}
function puffLoop() {
  clearTimeout(gustTimer);
  gustTimer = setTimeout(() => { puff(); puffLoop(); }, 12000 + Math.random() * 6000);
}

function build(next) {
  if (next === 'mind') {
    return h('div', { class: 'weather-sky is-mind', 'aria-hidden': 'true' },
      h('i', { class: 'wx-haze' }), h('i', { class: 'wx-core' }), swirl(), h('i', { class: 'wx-puff' }));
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
  if (next === 'mind') setTimeout(puff, 2500);
  if (next === 'mind') puffLoop();
  if (next === 'snow') {
    gustLoop();
    windTimer = setInterval(windSync, 2000);
  }
}

// Для «Отладки» й тестів: порив чи «пуф» зараз і яка погода зараз
export const weatherGust = () => (kind === 'mind' ? puff() : gust());
export const weatherNow = () => kind;
