// Обʼємний фон: шари на різній «глибині» зсуваються від нахилу телефона (на компʼютері — від миші).
// Лише transform шарів (рахує відеокарта), подія датчика — не частіше кадру, стоїть, коли згорнуто, під шторкою
// чи «уменьшить движение». Шари — у CSS (.depth > i, --k — наскільки далеко зсувається шар)
import { h, reduceMotion, sky, toast } from './ui.js';
import { DATA } from './data.js';
import { mascotImg, firstPose, petSrc, petName } from './icons.js';
import { sfx } from './sound.js';
import { skyLink } from './skylink.js';
import { isNewYear, santaFly, fireworks, nyLoop, nyHouse, firStar, tapStar } from './nysky.js';
import { isLove, fireArrow, jack, tapJack, ripples, loop, skyLifeLoop } from './skylife.js';
import { isBday, cake, tapBday, bdayLoop, wishToday } from './bday.js';
import { hare, tapHare } from './hare.js';
import { oceanLayer, tapOcean, whale } from './ocean.js';
import { forestLayer, tapForest, owl, nibble, forestSound } from './forest.js';
import { applyTheme, BDAYS } from './theme.js';

const MAX = 1;
// «Движение фона» вимикається в меню (раптом укачує): нахил, пелюстки, падаюча зірка, плями — стоять
const STILL = 'radovalka:still';
export function isStill() { try { return localStorage.getItem(STILL) === '1'; } catch { return false; } }
let root = null;
// Шари фону з їхньою глибиною: [елемент, k у px]; зсув пишемо прямо в transform кожного шару
let layers = [];
const shift = (x, y) => { for (const [el, k] of layers) el.style.transform = `translate3d(${(-x * k).toFixed(2)}px, ${(-y * k).toFixed(2)}px, 0)`; };
export function setStill(on) {
  try { if (on) localStorage.setItem(STILL, '1'); else localStorage.removeItem(STILL); } catch { /* приватне вікно — до перезапуску */ }
  document.documentElement.classList.toggle('is-still', on);
  shift(0, 0);
}
// Пелюстка сакури — та сама форма, що в гілочці на її фоні
const PETAL = '<svg viewBox="-7 -13 14 14" aria-hidden="true"><path d="M0 0C-3.5-1-7.5-5-6.2-9.2C-5.3-12-2.4-12.6-.9-11.6L0-10.4L.9-11.6C2.4-12.6 5.3-12 6.2-9.2C7.5-5 3.5-1 0 0Z"/></svg>';
// Зимою замість пелюстки — сніжинка (показує CSS за html.is-winter)
const FLAKE = `<svg class="flake" viewBox="-7 -7 14 14" aria-hidden="true"><g stroke-width="1.1" stroke-linecap="round">${[0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a})" d="M0 0V-6M0-3.4L-1.7-5M0-3.4L1.7-5"/>`).join('')}</g></svg>`;
// Сузірʼя Стрільця — астеризм «чайник» (як на зоряних картах): зірки й лінії між ними; heart — зірки-сердечка (її)
// Положення — зі справжніх координат зірок (схід ліворуч, північ угорі, як на зоряній карті): носик (γ) праворуч, ручка (σ, τ) ліворуч
const SGR = { g: [167, 68], d: [128, 61], e: [120, 113], l: [111, 10], p: [66, 28], s: [42, 20], t: [12, 36], z: [23, 61] };
const SGR_LINES = ['gd', 'de', 'eg', 'dl', 'lp', 'pd', 'ps', 'st', 'tz', 'zp', 'ez'];
const HEART = 'M0 1.6C-1.2.3-3.2-.6-3.2-2.3-3.2-3.6-1.6-4.2 0-2.8 1.6-4.2 3.2-3.6 3.2-2.3 3.2-.6 1.2.3 0 1.6Z';
function constellation(heart) {
  const lines = SGR_LINES.map(([a, b]) => `<line x1="${SGR[a][0]}" y1="${SGR[a][1]}" x2="${SGR[b][0]}" y2="${SGR[b][1]}"/>`).join('');
  const stars = Object.entries(SGR).map(([k, [x, y]], i) => {
    // Розмір — за справжньою яскравістю: найяскравіші ε (Каус Аустраліс) і σ (Нункі), найтьмяніші φ і τ
    const r = { e: 1.4, s: 1.3, z: 1.1, d: 1.05, l: 1, g: 0.95, p: 0.85, t: 0.85 }[k];
    const tw = `style="animation-delay:-${(i * 1.37) % 5}s;animation-duration:${4 + (i % 3) * 1.3}s;--i:${i}"`;
    return heart ? `<g transform="translate(${x} ${y}) scale(${r * 1.5})"><path ${tw} d="${HEART}"/></g>` : `<circle ${tw} cx="${x}" cy="${y}" r="${r * 2.6}"/>`;
  }).join('');
  // Під сузірʼям — підпис, як на зоряній карті (в обох; у неї — сливовим)
  const label = '<text class="sgr-label" x="8" y="144">Sagittarius</text>';
  return h('span', { class: `sgr${heart ? ' sgr-heart' : ''}`, html: `<svg viewBox="0 0 180 152" aria-hidden="true"><g class="sgr-lines">${lines}</g><g class="sgr-stars">${stars}</g>${label}</svg>` });
}
// Його фон — зоряна карта: кола координат, лінії й пунктир екліптики (тонко, золотом)
const CHART = '<svg viewBox="0 0 250 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#EDB949" stroke-width=".7">'
  + '<circle cx="125" cy="300" r="120"/><circle cx="125" cy="300" r="200"/><circle cx="125" cy="300" r="290"/>'
  + '<line x1="125" y1="0" x2="125" y2="500"/><line x1="-40" y1="300" x2="290" y2="300"/><line x1="-30" y1="150" x2="280" y2="450"/></g>'
  + '<path d="M-10 360C70 300 160 230 270 180" fill="none" stroke="#EDB949" stroke-width=".9" stroke-dasharray="5 5" opacity="1.6"/></svg>';

// Восени замість пелюстки — кленовий листок (показує CSS за html.is-autumn)
const LEAF = '<svg class="leaf" viewBox="-11 -11 22 22" aria-hidden="true"><path d="M0-9.5L1.7-5.4L4.4-6.7L3.8-2.7L8-3.8L6.5-1L9 .5L4.6 2.3L5.2 4.4L1 3.5L.6 6.6H-.6L-1 3.5L-5.2 4.4L-4.6 2.3L-9 .5L-6.5-1L-8-3.8L-3.8-2.7L-4.4-6.7L-1.7-5.4Z"/></svg>';
// Падають повільно, кожна — своїм шляхом; сталі значення, щоб при перезапуску картина не стрибала
function petals(n, seed, size) {
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  return Array.from({ length: n }, () => {
    // Гойдання — на HTML-обгортці: анімацію самого <svg> Chrome рахує на процесорі щокадру
    const p = h('span', { class: 'petal', html: `<i class="petal-in">${PETAL}${FLAKE}${LEAF}</i>` });
    // Знесення — один із 4 готових варіантів: змінна в ключових кадрах коштувала б перерахунку стилю щокадру
    const d = 14 + rnd() * 12;
    p.style.cssText = `left:${(rnd() * 100).toFixed(1)}%;--d:${d.toFixed(1)}s;--delay:${(-rnd() * d).toFixed(1)}s;`
      + `--s:${(size * (0.75 + rnd() * 0.5)).toFixed(2)};animation-name:petal-fall-${Math.floor(rnd() * 4)};--tone:${rnd() < 0.5 ? '#F7B8D2' : '#F2A7C8'}`;
    return p;
  });
}
// Лавандова ніч: світлячки петляють над полем (показує CSS за html.is-lavender)
function fireflies(n, seed) {
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  return Array.from({ length: n }, () => {
    const f = h('span', { class: 'firefly' });
    f.style.cssText = `left:${(8 + rnd() * 74).toFixed(1)}%;top:${(44 + rnd() * 36).toFixed(1)}%;--d:${(9 + rnd() * 7).toFixed(1)}s;--delay:${(-rnd() * 14).toFixed(1)}s`;
    return f;
  });
}
// Чайки біля моря: зграйка перелітає небо, махаючи крилами (WAAPI, лише transform)
const GULL = '<svg viewBox="-17 -9 34 18" aria-hidden="true"><path d="M-16-3C-11-8-5-6-1.5-1.5Q0-3 1.5-1.5C5-6 11-8 16-3C11-4.5 6-2.5 2.5 2.5Q0 5-2.5 2.5C-6-2.5-11-4.5-16-3Z"/></svg>';
let gullsFly = false;
function gullFlock(y0 = innerHeight * (0.16 + Math.random() * 0.22)) {
  const html = document.documentElement;
  if (reduceMotion || gullsFly || document.hidden || html.classList.contains('is-still') || html.classList.contains('is-covered')) return;
  gullsFly = true;
  const back = Math.random() < 0.5;
  const box = h('div', { class: 'gull-flock', 'aria-hidden': 'true' });
  [[0, 0, 1], [-46, 20, 0.8], [-58, -18, 0.7], [-100, 34, 0.62]].forEach(([dx, dy, sc], i) => {
    const g = h('span', { html: GULL });
    box.append(g);
    const N = 34;
    g.animate(Array.from({ length: N + 1 }, (_, k) => {
      const t = k / N;
      const x = -60 + dx + t * (innerWidth + 240);
      // Змах-змах-змах, потім пауза — чайка ширяє
      const flap = (k + i) % 9 < 5 ? (k % 2 ? 0.45 : 1.1) : 0.9;
      return { transform: `translate(${(back ? innerWidth - x - 34 : x).toFixed(0)}px, ${(y0 + dy - Math.sin(t * 2.6 + i * 0.3) * 60).toFixed(0)}px) scale(${sc}, ${(sc * flap).toFixed(2)})` };
    }), { duration: 7800 + i * 260, easing: 'linear', fill: 'both' });
  });
  document.body.append(box);
  setTimeout(() => { box.remove(); gullsFly = false; }, 8700);
}
// Новий рік: вогники гірлянди на ялинці — [left, bottom] у px шару .dv-front (друкує dev/fir-star-render.mjs). Мерехтять чотирма фазами:
// анімація на обгортці фази, а не на кожному вогнику — кожна запущена анімація дорожчає кожен кадр інтерфейсу
const FIR_LIGHTS = [[10,210],[4,244],[19,237],[34,230],[49,223],[64,223],[79,222],[94,224],[109,232],[124,236],[13,272],[28,265],[42,258],[57,253],[71,254],[86,254],[100,259],[115,266],[23,299],[37,293],[50,287],[64,283],[78,286],[91,288],[105,293],[32,327],[45,321],[58,317],[70,315],[83,319],[96,322],[42,356],[53,351],[64,347],[75,347],[86,352],[52,385],[60,381],[68,380],[76,381]];
function firLights() {
  return [0, 1, 2, 3].map((ph) => {
    const g = h('span', { class: 'fir-ph' }, ...FIR_LIGHTS.flatMap(([x, y], i) => {
      if (i % 4 !== ph) return [];
      const s = h('span', { class: 'fir-light' });
      s.style.cssText = `left:${x}px;bottom:${y}px;--c:${BULBS[i % BULBS.length]}`;
      return [s];
    }));
    g.style.cssText = `--i:${ph}`;
    return g;
  });
}
// Снігур і синичка на ялинці: [left, bottom] у px шару, чи дивиться вліво, малюнок
const FINCH = `<svg viewBox="-21 -24 37 28" aria-hidden="true"><path d="M-8-6L-20 0L-18 3L-7-2Z" fill="#3A3552"/><ellipse cx="-1" cy="-9" rx="10" ry="8.5" fill="#9AA3C4"/><ellipse cx="3" cy="-8.5" rx="7.5" ry="7.5" fill="#EE5F7B"/><path d="M-11-5Q-9-14 1-12Q3-5-11-3Z" fill="#5A5F82"/><path d="M-8-6Q-3-8 1-8" stroke="#FFFFFF" stroke-width="1.5" fill="none"/><circle cx="5" cy="-17" r="5.8" fill="#332E4A"/><path d="M3-12Q9-9 10-15Q6-14 3-12Z" fill="#EE5F7B"/><path d="M10-18L14.5-16L10-14.5Z" fill="#4A4560"/><circle cx="7" cy="-18" r="1.1" fill="#FFFFFF"/></svg>`;
const TIT = `<svg viewBox="-21 -24 37 28" aria-hidden="true"><path d="M-8-7L-20-2L-18.5 1L-7-3Z" fill="#2F5FA8"/><path d="M-9-6L-19-1" stroke="#BFD6F6" stroke-width=".9"/><path d="M-10-7Q-9-15 0-16Q10-17 10-9Q9 0 0 0Q-8 0-10-7Z" fill="#FFD21F"/><path d="M-10-6Q-9-15 2-16Q0-11-4-8Z" fill="#8FA84A"/><path d="M8.5-13Q10.5-8 7-2Q5.5-.5 4-.2Q7.5-6 5.5-12Z" fill="#1F2238"/><path d="M-13-4Q-9-13.5 1-11.5Q3.5-5-11-2.8Z" fill="#2F6FC4"/><path d="M-12-4Q-5-4.2 1-7" stroke="#1E4A8C" stroke-width="1" fill="none"/><path d="M-7-8.5Q-3-9.8 1.2-9.3" stroke="#FFFFFF" stroke-width="1.5" fill="none" stroke-linecap="round"/><circle cx="5" cy="-17" r="6" fill="#1F2238"/><path d="M.4-16.2Q3-18.8 7-17Q8.2-14.5 6-12.8Q2-12.3 .4-16.2Z" fill="#FFFFFF"/><circle cx="7" cy="-18.6" r="1.15" fill="#FFFFFF"/><circle cx="7.2" cy="-18.6" r=".7" fill="#0B0C18"/><path d="M10.5-18.8L14.8-16.8L10.5-15.8Z" fill="#4A4D66"/><path d="M-1 0V3M3 0V3" stroke="#5B6C93" stroke-width="1.1"/></svg>`;
const finches = [[126, 223, false, FINCH], [154, 189, true, TIT]].map(([x, y, left, html]) => {
  const f = h('span', { class: `finch${left ? ' is-left' : ''}`, html });
  f.style.cssText = `left:${x}px;bottom:${y}px`;
  return f;
});
// Політ: униз-угору крилами й геть за край; за хвилину прилітає назад тією ж дорогою
function flyFinch(f) {
  if (reduceMotion || f.dataset.away || document.documentElement.classList.contains('is-still')) return;
  f.dataset.away = '1';
  f.classList.remove('is-left');
  const way = Array.from({ length: 19 }, (_, i) => {
    const k = i / 18;
    return { transform: `translate(${(k * (innerWidth + 60)).toFixed(0)}px, ${(-Math.sin(k * 1.7) * innerHeight * 0.45).toFixed(0)}px) rotate(-18deg) scaleY(${i % 2 ? 0.72 : 1.08})` };
  });
  f.animate(way, { duration: 2200, easing: 'ease-in', fill: 'forwards' });
  setTimeout(() => {
    f.getAnimations().forEach((a) => a.cancel());
    f.classList.add('is-left');
    f.animate([...way].reverse().map((s) => ({ transform: s.transform.replace('-18deg', '8deg') })).concat({ transform: 'none' }), { duration: 2600, easing: 'ease-out' });
    delete f.dataset.away;
  }, 45000 + Math.random() * 30000);
}
// Раз на кілька секунд один із них підстрибує чи повертається
function finchLoop() {
  const html = document.documentElement;
  setInterval(() => {
    const f = finches[Math.floor(Math.random() * finches.length)];
    if (document.hidden || f.dataset.away || html.dataset.side !== 'vona' || !html.classList.contains('is-winter') || ['is-still', 'is-covered', 'is-fx'].some((c) => html.classList.contains(c))) return;
    if (Math.random() < 0.4) f.classList.toggle('is-left');
    else f.animate([{ transform: 'none' }, { transform: 'translateY(-5px)' }, { transform: 'none' }], { duration: 260, iterations: 2, easing: 'ease-out' });
  }, 7000);
}
// Осінній дощ: похилі краплі різної швидкості — лише transform. Шар видно, лише коли html.is-raining
function rain(n) {
  let s = 17;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  return Array.from({ length: n }, () => {
    const d = 0.7 + rnd() * 0.5;
    const r = h('span');
    r.style.cssText = `left:${(rnd() * 125).toFixed(1)}%;--d:${d.toFixed(2)}s;--delay:${(-rnd() * d).toFixed(2)}s;--o:${(0.35 + rnd() * 0.35).toFixed(2)}`;
    return r;
  });
}
// Порив вітру: оберемок кленового листя пролітає екраном зліва направо, крутиться й трохи падає (WAAPI, лише transform/opacity)
const GUST = ['#F2B13C', '#F08A2E', '#E5562E', '#FFCB52', '#D9462E'];
// Пелюстки сакури навесні — від блідо-рожевого до малинового
const SAKURA = ['#FFD3E2', '#FFB7CF', '#FF9DC0', '#F7C6DA', '#FF86B0'];
// Над лавандою — бузкові
const LILAC = ['#D9C4FA', '#B493EA', '#C9AEF5', '#9B78DC', '#E7D8FF'];
let gusting = false;
function leafGust(y0 = innerHeight * (0.22 + Math.random() * 0.4)) {
  const html = document.documentElement;
  if (reduceMotion || gusting || document.hidden || html.classList.contains('is-still') || html.classList.contains('is-covered')) return;
  gusting = true;
  // Узимку замість листя — сніжинки: їх більше, вони дрібніші й крутяться повільніше (стиль — як у вихора);
  // навесні — пелюстки сакури: легкі, їх багато, пливуть повільніше й хвилею
  const snow = html.classList.contains('is-winter');
  const spring = !snow && (html.classList.contains('is-spring') || html.classList.contains('is-love'));
  const tones = !spring ? GUST : html.classList.contains('is-lavender') ? LILAC : SAKURA;
  if (!snow && !spring) ripples(false);
  const box = h('div', { class: snow ? 'snow-whirl' : spring ? 'leaf-gust petal-gust' : 'leaf-gust', 'aria-hidden': 'true' });
  const W = innerWidth;
  for (let i = 0; i < (snow ? 26 : spring ? 24 : 16); i += 1) {
    const s = h('span', { html: snow ? FLAKE : spring ? PETAL : LEAF });
    if (!snow) s.style.setProperty('--leaf', tones[i % tones.length]);
    box.append(s);
    const y = y0 + (Math.random() - 0.5) * (snow ? 190 : 150);
    const dy = 30 + Math.random() * 120;
    const sc = (snow ? 0.45 + Math.random() * 0.75 : spring ? 0.5 + Math.random() * 0.7 : 0.7 + Math.random() * 0.9).toFixed(2);
    const spin = snow ? 90 + Math.random() * 200 : spring ? 200 + Math.random() * 360 : 300 + Math.random() * 600;
    s.animate([
      { transform: `translate(-40px, ${y.toFixed(0)}px) rotate(0deg) scale(${sc})`, opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { transform: `translate(${(W * 0.5).toFixed(0)}px, ${(y - 30 + dy * 0.3).toFixed(0)}px) rotate(${(spin * 0.5).toFixed(0)}deg) scale(${sc})`, offset: 0.5 },
      { transform: `translate(${W + 40}px, ${(y + dy).toFixed(0)}px) rotate(${spin.toFixed(0)}deg) scale(${sc})`, opacity: 0.85 },
    ], { duration: (spring ? 3400 : 2600) + Math.random() * 1300, delay: Math.random() * (spring ? 1100 : 800), easing: 'cubic-bezier(.35,.1,.6,.95)', fill: 'both' });
  }
  document.body.append(box);
  setTimeout(() => { box.remove(); gusting = false; }, 5000);
}
// Порив за сезоном (звоночок): у неї навесні пелюстки, восени листя, взимку сніг, біля моря чайки; у нього — false (там свої зорі)
export function seasonGust() {
  const html = document.documentElement;
  if (html.dataset.side === 'vona' && html.classList.contains('is-summer')) { gullFlock(); return true; }
  if (isNewYear() && Math.random() < 0.6) { santaFly(); return true; }
  if (html.dataset.side !== 'vona' || !['is-autumn', 'is-winter', 'is-spring', 'is-love'].some((c) => html.classList.contains(c))) return false;
  leafGust();
  return true;
}
// Порив (чайки біля моря) — раз на півтори хвилини з імовірністю 45 %, перший невдовзі після відкриття
function gustLoop() {
  const html = document.documentElement;
  const maybe = () => { if (html.dataset.side === 'vona' && Math.random() < 0.45) seasonGust(); };
  setTimeout(maybe, 15000);
  setInterval(maybe, 90000);
}
// Раз на дві хвилини кидаємо жереб: у 25 % випадків іде дощ (узимку в неї — сніг) на 40–80 с, потім за 3 с плавно вщухає
function rainLoop() {
  const html = document.documentElement;
  let on = false;
  setInterval(() => {
    if (on || document.hidden || !['is-autumn', 'is-winter'].some((c) => html.classList.contains(c)) || html.classList.contains('is-still') || Math.random() > 0.25) return;
    on = true;
    html.classList.add('is-raining');
    setTimeout(() => {
      html.classList.add('is-rain-end');
      setTimeout(() => { html.classList.remove('is-raining', 'is-rain-end'); on = false; }, 3000);
    }, 40000 + Math.random() * 40000);
  }, 120000);
}
const clamp = (v) => Math.max(-MAX, Math.min(MAX, v));

// Зимою тап по фону в неї — вихор сніжинок: закручуються від пальця, розлітаються й осідають униз.
// WAAPI, лише transform/opacity, ~16 елементів; одночасно не більше двох вихорів
// Новий рік у неї: гірлянда вгорі — провід провисає трьома дугами, на ньому лампочки, що мигають по черзі (CSS)
const BULBS = ['#FF5C7A', '#FFD24A', '#5CD6A0', '#6FA8FF', '#C98BFF'];
function garland(n) {
  // Три фази мерехтіння — три обгортки, у кожній кожна третя лампочка
  return [0, 1, 2].map((ph) => {
    const g = h('span', { class: 'bulb-ph' }, ...Array.from({ length: n }, (_, i) => i).filter((i) => i % 3 === ph).map((i) => {
      const u = (i + 0.5) / n;
      const k = (u * 3) % 1;
      const b = h('span', { class: 'bulb' });
      // Провід — квадратична дуга: y = 4 + 64·k·(1 − k) у межах однієї дуги
      b.style.cssText = `left:${(u * 100).toFixed(2)}%;top:${(3 + 64 * k * (1 - k)).toFixed(1)}px;--c:${BULBS[i % BULBS.length]}`;
      return b;
    }));
    g.style.cssText = `--i:${ph}`;
    return g;
  });
}
let whirls = 0;
function snowWhirl(x, y) {
  if (reduceMotion || whirls > 1 || document.documentElement.classList.contains('is-still')) return;
  whirls += 1;
  const box = h('div', { class: 'snow-whirl', 'aria-hidden': 'true' });
  document.body.append(box);
  const N = 16;
  const turn = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < N; i += 1) {
    const f = h('span', { html: FLAKE });
    box.append(f);
    const a = (i / N) * Math.PI * 2 + Math.random() * 0.4;
    const d = 34 + Math.random() * 52;
    const s = 0.55 + Math.random() * 0.8;
    const spin = turn * (200 + Math.random() * 260);
    // Точка на спіралі: кут повертається, радіус росте — виходить вихор, а не просто вибух
    const at = (k, fall, sc, rot, opacity, offset) => {
      const ang = a + turn * k * 1.4;
      const px = x + Math.cos(ang) * d * k - 7;
      const py = y + Math.sin(ang) * d * k - 7 + fall;
      return { opacity, offset, transform: `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) rotate(${rot.toFixed(0)}deg) scale(${sc.toFixed(2)})` };
    };
    f.animate([at(0, 0, 0.3, 0, 0, 0), at(0.55, 0, s, spin * 0.3, 1, 0.18), at(1, 10, s, spin * 0.6, 1, 0.5),
      at(1.1, 80 + Math.random() * 70, s * 0.8, spin, 0, 1)], { duration: 1700 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' });
  }
  sfx('react');
  setTimeout(() => { box.remove(); whirls -= 1; }, 2600);
}

// Сузірʼя спалахує зірка за зіркою (збіг у «Планах», тап по сузірʼю на фоні)
export function flashConstellation() {
  const el = document.querySelector('[data-side="vona"] .depth-vona .sgr, [data-side="vin"] .depth-vin .sgr');
  if (!el || reduceMotion) return;
  el.classList.remove('is-lit');
  void el.offsetWidth;
  el.classList.add('is-lit');
  setTimeout(() => el.classList.remove('is-lit'), 2600);
}

// Тап по сузірʼю: Стрілець натягує лук і стріляє — з «носика» чайника по дузі летить стріла з іскрами
// й застрягає, тремтячи; у неї в цілі розлітаються сердечка, у нього — спалахує зірка.
// Лише transform/opacity (WAAPI, без rAF), ~20 елементів, після — усе прибирається
// Вогняна стріла: язики полумʼя від наконечника назад (.sa-fire, ядро .sa-fire-in) — статичні, рухається лише вся стріла
const ARROW = '<svg viewBox="0 0 44 12" aria-hidden="true">'
  + '<path class="sa-fire" d="M38 6C36 3 31 3.2 27 1.4C29 3.4 27.5 4.3 21 5.2C26 6 25 6.6 20 7.4C26 7.8 29 8.6 27.5 10.8C31.5 8.8 36 9 38 6Z"/>'
  + '<path class="sa-fire-in" d="M37 6C35 4.4 32 4.6 29 3.6C30 4.8 28 5.4 25 6C28 6.6 30 7.2 29 8.4C32 7.4 35 7.6 37 6Z"/>'
  + '<path class="sa-tail" d="M1 2.5l5 3.5-5 3.5M5 2.5l5 3.5-5 3.5"/>'
  + '<line x1="4" y1="6" x2="37" y2="6"/><path class="sa-head" d="M33 1.5L44 6 33 10.5 35.5 6Z"/></svg>';
const STAR4 = '<svg viewBox="-5 -5 10 10" aria-hidden="true"><path d="M0-5L1.1-1.1 5 0 1.1 1.1 0 5-1.1 1.1-5 0-1.1-1.1Z"/></svg>';
const HEART_SVG = `<svg viewBox="-3.4 -4.4 6.8 6.2" aria-hidden="true"><path d="${HEART}"/></svg>`;
let shooting = false;
// Стріла долітає до другого: не частіше, ніж раз на хвилину (як приймає сервер); між ними — застрягає в нашому небі.
// Мітки — свої в кожної половини: на одному телефоні її постріл не гасить його
const ARROW_SENT = () => `radovalka:arrow-sent:${DATA.side}`;
const ARROW_SEEN = 'radovalka:arrow-seen';
const ARROW_GAP = 60e3;
const lsNum = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* приватне вікно */ } };

// Політ стріли по дузі (x0, y0) → (x2, y2): delay — після натягу лука; stuck — застрягає, тремтить і в цілі вибух
// (у неї сердечка, у нього зірки); без stuck — вилітає за край екрана. Лише transform/opacity (WAAPI), після — прибирається
// her — чия стріла: її — сердечка, його — зірки (за замовчуванням — того, хто дивиться; прилетіла — того, хто пустив)
// onHit — у мить влучання (вогняна пара в стрілі від другого)
function flight({ x0, y0, x2, y2, lift = 45, delay = 0, stuck = true, her = document.documentElement.dataset.side !== 'vin', onHit = null, done = () => {} }) {
  const cx = (x0 + x2) / 2;
  const cy = Math.min(y0, y2) - lift;
  const at = (t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y2];
  const dir = (t) => Math.atan2(2 * (1 - t) * (cy - y0) + 2 * t * (y2 - cy), 2 * (1 - t) * (cx - x0) + 2 * t * (x2 - cx));
  const ease = stuck ? (t) => 1 - (1 - t) ** 2 : (t) => t;
  const FLY = stuck ? 700 : 820;
  const STUCK = stuck ? 900 : 0;
  const box = h('div', { class: `sgr-shot${her ? ' is-her' : ''}`, 'aria-hidden': 'true' });
  document.body.append(box);
  const part = (cls, html, frames, opts) => {
    const p = h('span', { class: cls, html });
    box.append(p);
    p.animate(frames, { fill: 'both', ...opts });
  };
  const tr = (x, y, s, extra = '') => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${extra} scale(${s})`;

  // Стріла 60×16: вістря (60, 8) — у точці дуги, кут — за дотичною; в кінці тремтить і тане
  const T = FLY + STUCK;
  const end = dir(1);
  const frames = Array.from({ length: 11 }, (_, i) => {
    const u = ease(i / 10);
    const [x, y] = at(u);
    return { offset: (i / 10) * FLY / T, opacity: i ? 1 : 0, transform: `translate(${(x - 60).toFixed(1)}px, ${(y - 8).toFixed(1)}px) rotate(${dir(u).toFixed(3)}rad)` };
  });
  if (stuck) {
    const st = (k, wob, opacity = 1) => ({ offset: (FLY + k) / T, opacity, transform: `translate(${(x2 - 60).toFixed(1)}px, ${(y2 - 8).toFixed(1)}px) rotate(${(end + wob).toFixed(3)}rad)` });
    frames.push(st(70, 0.16), st(140, -0.12), st(210, 0.08), st(280, -0.04), st(350, 0), st(600, 0), st(STUCK, 0, 0));
  }
  part('sa-arrow', ARROW, frames, { duration: T, delay });

  // Вогняний слід: клубки полумʼя там, де щойно була стріла (роздуваються й тануть), і жарини, що злітають угору
  for (let i = 0; i < 10; i += 1) {
    const s = (i + 0.5) / 10;
    const [x, y] = at(ease(s));
    const jx = (Math.random() - 0.5) * 8;
    part('sa-puff', '', [{ opacity: 0, transform: tr(x - 8, y - 8, 0.5) }, { opacity: 0.9, offset: 0.2, transform: tr(x - 8, y - 9, 0.9) },
      { opacity: 0, transform: tr(x - 8 + jx, y - 18, 1.5) }], { duration: 420, delay: delay + s * FLY, easing: 'ease-out' });
  }
  for (let i = 1; i <= 9; i += 1) {
    const s = i / 10;
    const [x, y] = at(ease(s));
    const jx = (Math.random() - 0.5) * 14;
    part('sa-spark', '', [{ opacity: 0, transform: tr(x - 2.5, y - 2.5, 1) }, { opacity: 1, offset: 0.15 },
      { opacity: 0, transform: tr(x - 2.5 + jx, y - 14 - Math.random() * 10, 0.3) }], { duration: 750, delay: delay + s * FLY, easing: 'ease-out' });
  }
  const hit = delay + FLY;
  if (!stuck) {
    setTimeout(() => { box.remove(); done(); }, hit + 700);
    return;
  }

  // Влучання: у неї — велике сердце, пробите стрілою (як у Купідона), і сердечка навсібіч;
  // у нього — велика зірка й промінчики-зірочки
  if (her) {
    const [bx, by] = [x2 - Math.cos(end) * 12 - 28, y2 - Math.sin(end) * 12 - 26];
    part('sa-big', HEART_SVG, [{ opacity: 0, transform: tr(bx, by, 0.2) }, { opacity: 1, offset: 0.16, transform: tr(bx, by, 1.5) },
      { offset: 0.28, transform: tr(bx, by, 0.9) }, { offset: 0.38, transform: tr(bx, by, 1.12) }, { offset: 0.48, transform: tr(bx, by, 1) },
      { opacity: 1, offset: 0.78, transform: tr(bx, by, 1) }, { opacity: 0, transform: tr(bx, by - 14, 1.15) }],
    { duration: STUCK + 300, delay: hit - 30, easing: 'ease-out' });
    // Під стрілою — щоб стріла «пробивала» сердце
    box.prepend(box.lastChild);
  } else {
    part('sa-flash', STAR4, [{ opacity: 0, transform: tr(x2 - 20, y2 - 20, 0.2, ' rotate(0deg)') }, { opacity: 1, offset: 0.4, transform: tr(x2 - 20, y2 - 20, 2.2, ' rotate(45deg)') },
      { opacity: 0, transform: tr(x2 - 20, y2 - 20, 0.5, ' rotate(100deg)') }], { duration: 900, delay: hit, easing: 'ease-out' });
  }
  if (onHit) setTimeout(onHit, hit);
  // Спалах вогню в цілі: шість клубків розлітаються й гаснуть
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
    part('sa-puff is-big', '', [{ opacity: 0, transform: tr(x2 - 8, y2 - 8, 0.6) }, { opacity: 0.95, offset: 0.15 },
      { opacity: 0, transform: tr(x2 - 8 + Math.cos(a) * 26, y2 - 8 + Math.sin(a) * 26 - 10, 2.4) }], { duration: 650, delay: hit, easing: 'ease-out' });
  }
  // Ударна хвиля: два кільця розходяться від цілі
  for (const k of [0, 1]) {
    part('sa-ring', '', [{ opacity: 0.9, transform: tr(x2 - 20, y2 - 20, 0.3) }, { opacity: 0, transform: tr(x2 - 20, y2 - 20, 5 + k * 2) }],
      { duration: 750 + k * 200, delay: hit + k * 130, easing: 'cubic-bezier(.15,.7,.3,1)' });
  }
  // Вибух: ближнє коло — швидко й недалеко, дальнє — ширше, повільніше й падає вниз, як конфеті
  const N = 22;
  const half = her ? 10 : 8;
  for (let i = 0; i < N; i += 1) {
    const far = i >= 10;
    const a = (far ? (i - 10) / 12 : i / 10) * Math.PI * 2 + (far ? 0.26 : 0) + (Math.random() - 0.5) * 0.35;
    const d = far ? 95 + Math.random() * 70 : 48 + Math.random() * 30;
    const dx = Math.cos(a) * d;
    const dy = Math.sin(a) * d;
    const s = far ? 0.8 + Math.random() * 0.8 : 0.7 + Math.random() * 0.5;
    const spin = ` rotate(${Math.round((Math.random() - 0.5) * (far ? 120 : 60))}deg)`;
    part(her ? 'sa-heart' : 'sa-star', her ? HEART_SVG : STAR4, [
      { opacity: 0, transform: tr(x2 - half, y2 - half, 0.2) },
      { opacity: 1, offset: 0.12, transform: tr(x2 - half + dx * 0.35, y2 - half + dy * 0.35, s * 0.9) },
      { opacity: 1, offset: 0.5, transform: tr(x2 - half + dx, y2 - half + dy, s, spin) },
      { opacity: 0, transform: tr(x2 - half + dx * 1.15, y2 - half + dy * 1.15 + (far ? 70 : 24), s * 0.6, spin) },
    ], { duration: far ? 1500 : 1000, delay: hit + (far ? 60 : 0) + (i % 3) * 25, easing: 'cubic-bezier(.2,.75,.35,1)' });
    if (her) box.lastChild.style.setProperty('--c', ['#FF5C9A', '#FF8DBB', '#E0679F', '#C25A95', '#FFB3D1'][i % 5]);
  }
  setTimeout(() => { box.remove(); done(); }, Math.max(delay + T, hit + 1700) + 150);
}

// Тап по сузірʼю: Стрілець натягує лук і стріляє з «носика» чайника. Раз на хвилину стріла вилітає за край екрана й
// долітає до другого (у його небі — коли відкриє Радовалку); між ними — застрягає тут, тремтячи, і в цілі вибух
export function shootConstellation() {
  const el = document.querySelector('[data-side="vona"] .depth-vona .sgr, [data-side="vin"] .depth-vin .sgr');
  const spout = el?.querySelector('.sgr-stars > :first-child')?.getBoundingClientRect();
  if (!spout || reduceMotion || shooting) return;
  shooting = true;
  flashConstellation();
  const W = innerWidth;
  const x0 = spout.left + spout.width / 2;
  const y0 = spout.top + spout.height / 2;
  const DRAW = 380;
  // Лук натягується: сузірʼя відтягується назад і відпускає
  el.animate([{ transform: 'none' }, { transform: 'translateX(-7px) scaleX(.94)', offset: 0.75 }, { transform: 'translateX(3px)', offset: 0.88 }, { transform: 'none' }],
    { duration: DRAW / 0.75, easing: 'ease-in-out' });
  const done = () => { shooting = false; };
  const wait = ARROW_GAP - (Date.now() - lsNum(ARROW_SENT()));
  if (DATA.side && wait <= 0) {
    lsSet(ARROW_SENT(), Date.now());
    // За правий край, вище — до другого
    flight({ x0, y0, x2: W + 70, y2: Math.max(30, y0 - innerHeight * 0.42), lift: 70, delay: DRAW, stuck: false, done });
    import('./api.js').then(({ send }) => send('arrow', 'POST', {}))
      .then(() => setTimeout(() => toast(`🏹 Стрела полетела к ${DATA.side === 'vin' ? 'ней' : 'нему'}`), DRAW + 500))
      .catch(() => { lsSet(ARROW_SENT(), 0); setTimeout(() => toast('🏹 Стрела не долетела — нет связи'), DRAW + 500); });
    return;
  }
  // Ціль — праворуч угорі (Стрілець цілиться в Антарес, на карті він праворуч); дуга — вище прямої
  flight({ x0, y0, x2: Math.min(W - 90, x0 + Math.max(150, W * 0.5)), y2: Math.max(150, y0 - innerHeight * 0.3), delay: DRAW, done });
  // Щоб було видно, чому не полетіла
  setTimeout(() => toast(`🏹 Следующая полетит к ${DATA.side === 'vin' ? 'ней' : 'нему'} через ${Math.max(1, Math.ceil(wait / 1000))} с`), DRAW + 900);
}

// Стріла від другого: мітка з boot чи pulse новіша за побачену — прилітає з-за лівого краю й застрягає посеред неба.
// Чекаємо, поки на екрані нема вікон і привітання; старіші за 3 доби — лише позначаємо
let incoming = 0;
export function arrowArrived(at) {
  if (!at || at <= lsNum(ARROW_SEEN) || at === incoming) return;
  if (Date.now() - at > 3 * 864e5) { lsSet(ARROW_SEEN, at); return; }
  incoming = at;
  playIncoming();
}
function playIncoming() {
  if (!incoming) return;
  const root = document.documentElement;
  if (document.hidden || shooting || document.body.classList.contains('is-booting') || root.classList.contains('is-covered')
    || document.querySelector('.welcome, .tour, .pin-keys')) { setTimeout(playIncoming, 1500); return; }
  lsSet(ARROW_SEEN, incoming);
  incoming = 0;
  toast(`🏹 Стрела от ${DATA.side === 'vin' ? 'неё' : 'него'} долетела`);
  if (reduceMotion) return;
  shooting = true;
  flashConstellation();
  // Стріла — у стилі того, хто пустив: його в неї — зірками, її в нього — сердечками. Влучає в серце вогняної пари:
  // летить згори справа, як стріла на малюнку, і малюнок розгоряється на весь екран
  const her = DATA.side === 'vin';
  const done = () => { shooting = false; };
  import('./fireshow.js').then(({ fireLayout, preloadFire, fireShow }) => {
    preloadFire();
    const L = fireLayout();
    const x0 = innerWidth + 60;
    flight({ x0, y0: L.hy - (x0 - L.hx) * 0.94, x2: L.hx, y2: L.hy, lift: 12, delay: 250, her, onHit: () => fireShow(), done });
  }).catch(() => {
    flight({ x0: -70, y0: innerHeight * 0.6, x2: innerWidth * 0.58, y2: Math.max(150, innerHeight * 0.3), lift: 60, delay: 250, her, done });
  });
}

// «💞 Люблю тебя!»: над усіма вікнами вгорі — сузірʼя із сердечок, вони спалахують по черзі, лінії загоряються, і все тане
export function loveConstellation() {
  if (reduceMotion) return;
  document.querySelector('.love-sky')?.remove();
  const sgr = constellation(true);
  const box = h('div', { class: 'love-sky', 'aria-hidden': 'true' }, sgr);
  document.body.append(box);
  requestAnimationFrame(() => sgr.classList.add('is-love'));
  setTimeout(() => box.remove(), 3800);
}

// Особливий день (дні народження, річниця — з «Вместе»): конфеті падає, сузірʼя світиться яскравіше
const CONFETTI = ['#F6D27A', '#F7B8D2', '#C9B6F2', '#E8473C', '#8FD3E8'];
export function markFestive() {
  const T = DATA.together || {};
  // Місяць-день обох — темі: святкове тло стає ще до першого кадру (index.html)
  const days = [T.bdayVin, T.bdayVona].map((d) => (d ? d.slice(5).replace(/\b0/g, '') : '')).join();
  try { if (DATA.together && localStorage.getItem(BDAYS) !== days) { localStorage.setItem(BDAYS, days); applyTheme(); } } catch { /* без сховища — звичайне тло */ }
  const md = new Date().toLocaleDateString('sv').slice(5);
  const today = [T.since, T.bdayVona, T.bdayVin].some((d) => d && d.slice(5) === md);
  document.documentElement.classList.toggle('is-festive', today);
  wishToday();
  if (!today || !root || root.querySelector('.confetti')) return;
  for (const layer of root.querySelectorAll('.dv-front, .ds-near')) {
    for (let i = 0; i < 14; i += 1) {
      const c = h('span', { class: 'confetti' });
      const d = 9 + ((i * 7) % 9);
      c.style.cssText = `left:${(i * 37) % 100}%;--d:${d}s;--delay:-${(i * 1.9) % d}s;--c:${CONFETTI[i % CONFETTI.length]};--drift:${-30 - (i % 5) * 18}px;--s:${2.4 + (i % 4) * 0.5}s`;
      layer.append(c);
    }
  }
}

// Нерухомі прикраси для «Написать» на весь екран: та сама половина, що на фоні, без сузірʼя й без руху (дешево)
export function writeDecor() {
  const vin = DATA.side === 'vin';
  return vin
    ? h('div', { class: 'write-decor', 'aria-hidden': 'true' }, h('i', { class: 'ds-chart', html: CHART }), sky(40, 9))
    : h('div', { class: 'write-decor', 'aria-hidden': 'true' }, h('i', { class: 'dv-mid' }), h('i', { class: 'dv-front' }));
}

// Луна за справжньою фазою: 0 — молодик, 0,5 — повня. Відлік від молодика 6.01.2000 18:14 UTC, синодичний місяць 29,53 доби
const SYNODIC = 29.530588853;
const isFull = (p) => Math.abs(p - 0.5) < 1 / SYNODIC;
// Проба з «Отладки»: фаза на 3 хвилини (повня) і «вечір» для кнопки під Луною
let phaseTry = null;
let eveningTry = 0;
const moonPaints = new Set();
function moonPhase() {
  if (phaseTry != null) return phaseTry;
  try {
    const t = parseFloat(localStorage.getItem('radovalka:moon-test'));
    if (t >= 0 && t < 1) return t;
  } catch { /* без сховища — справжня фаза */ }
  const days = (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5;
  return ((days / SYNODIC) % 1 + 1) % 1;
}
// Освітлена частина: півколо з освітленого боку (до повні — праворуч) і назад по еліпсу термінатора
function moonSvg(p, id) {
  const r = 16;
  const rx = (r * Math.abs(Math.cos(2 * Math.PI * p))).toFixed(2);
  const wax = p < 0.5;
  const back = wax ? (p < 0.25 ? 0 : 1) : (p > 0.75 ? 1 : 0);
  const lit = 'M0 ' + (-r) + 'A' + r + ' ' + r + ' 0 0 ' + (wax ? 1 : 0) + ' 0 ' + r + 'A' + rx + ' ' + r + ' 0 0 ' + back + ' 0 ' + (-r) + 'Z';
  return '<svg viewBox="-20 -20 40 40" aria-hidden="true"><defs>'
    + '<radialGradient id="' + id + '-g" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#FFF8E2"/><stop offset="1" stop-color="#E6D29C"/></radialGradient>'
    + '<clipPath id="' + id + '-c"><path d="' + lit + '"/></clipPath></defs>'
    + '<circle class="moon-dark" r="' + r + '" fill-opacity=".6" stroke="#FFF0C8" stroke-opacity=".14" stroke-width=".8"/>'
    + '<path d="' + lit + '" fill="url(#' + id + '-g)"/>'
    + '<g clip-path="url(#' + id + '-c)" fill="#C9B47E" fill-opacity=".45"><circle cx="-5" cy="-6" r="3.6"/><circle cx="6" cy="3" r="2.6"/>'
    + '<circle cx="-3" cy="7" r="2"/><circle cx="8" cy="-8" r="1.5"/><circle cx="-10" cy="2" r="1.8"/></g></svg>';
}
// id — свій для кожної Луни: градієнт за id із прихованої половини (display: none) не малюється
function moon(id) {
  const disc = h('span', { class: 'ds-moon-disc' });
  const halo = h('span', { class: 'ds-moon-halo' }, h('span'));
  const el = h('span', { class: 'ds-moon-box' }, halo, disc);
  let shown = -1;
  const paint = () => {
    const p = moonPhase();
    if (Math.abs(p - shown) < 0.004) return;
    shown = p;
    disc.innerHTML = moonSvg(p, id);
    el.dataset.phase = p.toFixed(3);
    // Повня (±доба): Луна більша й яскравіша, на другий тап з-за неї виє Джастіс
    el.classList.toggle('is-full', isFull(p));
    // Ореол — за освітленою часткою: у повню сяє, у молодик майже зникає
    halo.style.opacity = String(0.15 + 0.85 * (1 - Math.cos(2 * Math.PI * p)) / 2);
    // Його Луна світить і на воду «Океана»: місячна доріжка — за освітленою часткою
    if (id === 'ds-moon') document.documentElement.style.setProperty('--moon-lit', ((1 - Math.cos(2 * Math.PI * p)) / 2).toFixed(3));
  };
  paint();
  moonPaints.add(paint);
  setInterval(paint, 30 * 60e3);
  return el;
}

// Тап по Луні: на ній зʼявляється личко — підморгує й червоніє, а вночі (23–7) спить і пускає «z». Другий тап поспіль —
// з-за Луни визирає улюбленець і каже фразу. Лише transform/opacity (WAAPI), після — усе прибирається
const INK = '#6A5232';
const FACE = '<svg viewBox="-20 -20 40 40" aria-hidden="true">'
  + '<g class="mf-cheeks" fill="#FF8DBB"><circle cx="-9.5" cy="4" r="2.8"/><circle cx="9.5" cy="4" r="2.8"/></g>'
  + `<g fill="${INK}"><ellipse class="mf-eye" cx="-5.5" cy="-2" rx="1.7" ry="2.3"/><ellipse class="mf-eye mf-wink" cx="5.5" cy="-2" rx="1.7" ry="2.3"/></g>`
  + `<path d="M-4.2 5.2Q0 9 4.2 5.2" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const SLEEPY = '<svg viewBox="-20 -20 40 40" aria-hidden="true">'
  + '<g class="mf-cheeks" fill="#FF8DBB"><circle cx="-9.5" cy="4" r="2.8"/><circle cx="9.5" cy="4" r="2.8"/></g>'
  + `<g fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"><path d="M-8 -2Q-5.5 0.4-3 -2"/><path d="M3 -2Q5.5 0.4 8 -2"/></g>`
  + `<circle cx="0" cy="6" r="1.4" fill="${INK}"/></svg>`;
const MOON_DAY = ['Я тут Луну сторожу. Пока всё спокойно 🌙', 'Сыра здесь нет. Всё обнюхано 🧀', 'С Луны вас обоих видно. Машу лапой 👋',
  'Луна одна на двоих. Отсюда это особенно заметно', 'Вид отсюда отличный. Особенно на тебя', 'Мышей на Луне нет. Одни кратеры. Обман',
  'Тут живёт лунный кролик. Договорились: друг друга не трогаем 🐇', 'Луна светит отражённым светом. Как я — твоим ✨',
  'Если что — я на Луне. Корм можно оставить у двери 🐾', 'Подмигни Луне. Она передаст кому надо 😉', 'Звёзды пересчитаны. Одна лишняя, она твоя ⭐'];
const MOON_NIGHT = ['Тсс, Луна задремала. Давай шёпотом', 'Смотрю, кто ещё не спит. Нашёлся один человек 👀', 'Ночная смена: охраняю Луну и твой сон 🌙',
  'Не спится? Луне тоже. Сидим, светим вдвоём'];
// Будь-коли — і вдень, і вночі
const MOON_ANY = ['Тут нет гравитации. Можно ронять всё со стола бесконечно', 'С Луны не достанут ни ванна, ни когтерезка. Остаюсь жить',
  'Луна — единственное место, где не говорят «слезь со стола»', 'Земля отсюда размером с мячик. Очень хочется сбить лапой',
  'Шуршит пакет на кухне? Даже здесь слышно. Сейчас спущусь', 'Космос холодный. Возвращаюсь греть твоё место на диване',
  'Хвост в невесомости живёт своей жизнью. Ловлю третий час', 'Ветеринар на Луну не ездит. Отличное место',
  'Мысленно открываю холодильник. С Луны получается плохо', 'Позовите, когда будет ужин. Спущусь быстрее метеорита'];
// Репліки під позу: улюбленець визирає в ній, якщо вона в нього є (перша знайдена зі списку); night — лише вночі
const MOON_POSE = [
  [['coffee'], 'Кофе с видом на Землю. Лучшая веранда ☕'],
  [['guilty'], 'Кусок Луны откусан не мной. Наверное'],
  [['lying', 'sleepy'], 'Лежу на Луне, как на подушке. Только не будите 💤', 'night'],
  [['teeth', 'grin'], 'Улыбаюсь Земле во все зубы. Вдруг кто-то смотрит 😁'],
  [['blep', 'lick'], 'Луну лизать не советую. Холодная 👅'],
  [['vampire', 'bat'], 'Ночью я на Луне летучая мышь. Кусаю только печеньки 🦇', 'night'],
  [['box'], 'Коробка была бы лучше. В Луну не залезешь 📦'],
  [['cowboy'], 'Луна теперь моя. Шериф тут я 🤠'],
  [['flowers'], 'Цветы с Луны. Поливать звёздной пылью раз в неделю 💐'],
  [['bowl'], 'Круглая, как миска, и такая же пустая. Намёк понятен? 🥣'],
  [['hunt'], 'Охочусь на метеорит. Он быстрее, но я терпеливее'],
  [['peek'], 'Ку-ку из-за Луны! Сюрприз 🙈'],
];
let moonSaid = '';
// Що скаже улюбленець key і в якій позі: частіше — репліка під його позу (якщо фото пози вже є), інакше загальна
function moonLine(key) {
  const nt = night();
  const own = MOON_POSE.filter(([, t, when]) => (!when || nt) && t !== moonSaid)
    .map(([poses, t]) => ({ pose: poses.find((p) => DATA.mascots[key]?.poses?.[p] && petSrc(key, p)), t })).filter((x) => x.pose);
  if (own.length && Math.random() < 0.6) return own[Math.floor(Math.random() * own.length)];
  const want = firstPose(key, 'peek', 'look', 'tilt');
  const list = [...(nt ? MOON_NIGHT : MOON_DAY), ...MOON_ANY].filter((t) => t !== moonSaid);
  return { pose: petSrc(key, want) ? want : 'main', t: list[Math.floor(Math.random() * list.length)] };
}
const night = () => { const hh = new Date().getHours(); return hh >= 23 || hh < 7; };
// «Спокойной ночи» через Луну — з 20:00 до ранку
// Проба з «Отладки» (3 хвилини): full — повня (другий тап — Джастіс), night — як світиться Луна в того, кому побажали,
// і кнопка під Луною працює вдень (шле справжній привіт)
export function previewMoon(kind) {
  const until = 180e3;
  if (kind === 'full') {
    phaseTry = 0.5;
    moonPaints.forEach((p) => p());
    toast('Полнолуние на 3 минуты 🌕 Тапни по луне дважды');
    setTimeout(() => { phaseTry = null; moonPaints.forEach((p) => p()); }, until);
    return;
  }
  eveningTry = Date.now() + until;
  if (!moonBox()) { toast('Луна видна на ночном небе — у неё в тёмной теме'); return; }
  showMoonHello('🌙 Так светится луна, когда тебе желают спокойной ночи');
  setTimeout(() => toast('Теперь тапни по луне: под ней появится кнопка. Она отправит настоящий привет'), 6500);
}
const evening = () => { const hh = new Date().getHours(); return hh >= 20 || hh < 7 || Date.now() < eveningTry; };
const partnerHer = () => DATA.side === 'vin';
// Під Луною — кнопка «Пожелать спокойной ночи»; сама по собі Луна нічого не шле (випадковий тап — лише личко)
let nightPill = null;
function offerNight(box) {
  nightPill?.remove();
  const r = box.getBoundingClientRect();
  const pill = h('button', { type: 'button', class: 'moon-night' }, '🌙 Пожелать ', partnerHer() ? 'ей' : 'ему', ' ', h('b', {}, 'спокойной ночи'));
  nightPill = pill;
  pill.addEventListener('click', () => {
    pill.disabled = true;
    import('./api.js').then(({ send }) => send('moon', 'POST', {})).then(() => {
      pill.replaceChildren('🌙 Луна передаст');
      pill.classList.add('is-sent');
    }, () => { pill.replaceChildren('Нет связи — не ушло'); });
    setTimeout(() => { if (nightPill === pill) { pill.remove(); nightPill = null; } }, 1800);
  });
  document.body.append(pill);
  const w = pill.getBoundingClientRect().width;
  pill.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w + 30))}px`;
  pill.style.top = `${r.bottom + 10}px`;
  setTimeout(() => { if (nightPill === pill && !pill.disabled) { pill.classList.add('is-out'); setTimeout(() => pill.remove(), 300); nightPill = null; } }, 6000);
}
// Привіт від другого: Луна світиться, на ній сонне личко, під нею — від кого. Луни не видно — рядком згори
const MOON_SEEN = 'radovalka:moon-seen';
let moonIn = 0;
export function moonArrived(at) {
  if (!at || at <= lsNum(MOON_SEEN) || at === moonIn) return;
  if (Date.now() - at > 864e5) { lsSet(MOON_SEEN, at); return; }
  moonIn = at;
  showMoonHello();
}
function showMoonHello(demo = '') {
  if (!moonIn && !demo) return;
  const root = document.documentElement;
  if (document.hidden || document.body.classList.contains('is-booting') || root.classList.contains('is-covered')
    || document.querySelector('.welcome, .tour, .pin-keys, .cw-stage')) { setTimeout(() => showMoonHello(demo), 1500); return; }
  if (!demo) { lsSet(MOON_SEEN, moonIn); moonIn = 0; }
  const text = demo || `🌙 ${partnerHer() ? 'Она' : 'Он'} желает спокойной ночи`;
  const box = moonBox();
  if (!box) { toast(text); return; }
  box.classList.add('is-hello');
  setTimeout(() => box.classList.remove('is-hello'), 6500);
  if (!moonBusy && !reduceMotion) { moonBusy = true; moonFace(box, true); }
  const r = box.getBoundingClientRect();
  const pill = h('div', { class: 'moon-night is-hello', role: 'status' }, text);
  document.body.append(pill);
  const w = pill.getBoundingClientRect().width;
  pill.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w + 30))}px`;
  pill.style.top = `${r.bottom + 14}px`;
  setTimeout(() => { pill.classList.add('is-out'); setTimeout(() => pill.remove(), 300); }, 6000);
}
let moonBusy = false;
let moonTaps = 0;
let moonLast = 0;
export function moonBox() {
  return [...document.querySelectorAll('.dv-moon .ds-moon-box, .ds-moon .ds-moon-box')].find((el) => el.getBoundingClientRect().width > 0) || null;
}
export function tapMoon(box = moonBox()) {
  if (!box || reduceMotion || moonBusy) return;
  moonBusy = true;
  const again = moonTaps % 2 === 1 && Date.now() - moonLast < 6000;
  moonTaps = again ? 0 : moonTaps + 1;
  moonLast = Date.now();
  // Кнопка «Пожелать…» — лише на перший тап: на другий з-за Луни визирає улюбленець, і його репліка стоїть на тому ж місці
  if (again) { nightPill?.remove(); nightPill = null; peekPet(box); } else { moonFace(box); if (evening()) offerNight(box); }
}
function moonFace(box, sleepyAnyway = false) {
  const sleepy = sleepyAnyway || night();
  const face = h('span', { class: 'moon-face', html: sleepy ? SLEEPY : FACE });
  box.append(face);
  const LONG = 2600;
  face.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: LONG, fill: 'both' });
  face.querySelector('.mf-cheeks').animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 0.75, offset: 0.4 }, { opacity: 0.75 }], { duration: LONG, fill: 'both' });
  // Похитується, ніби сміється (уві сні — ледь-ледь)
  const k = sleepy ? 0.35 : 1;
  box.animate([{ transform: 'none' }, { transform: `rotate(${-9 * k}deg)`, offset: 0.25 }, { transform: `rotate(${7 * k}deg)`, offset: 0.55 },
    { transform: `rotate(${-3 * k}deg)`, offset: 0.8 }, { transform: 'none' }], { duration: 1100, easing: 'ease-in-out' });
  if (!sleepy) {
    face.querySelector('.mf-wink').animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(1)', offset: 0.3 }, { transform: 'scaleY(.12)', offset: 0.38 },
      { transform: 'scaleY(.12)', offset: 0.5 }, { transform: 'scaleY(1)', offset: 0.58 }, { transform: 'scaleY(1)' }], { duration: LONG });
  } else {
    // «z z z» — убік і трохи вгору, кожна більша (не на кнопки шапки): праворуч, а коли там тісно — від лівого краю ліворуч
    const room = box.getBoundingClientRect().right + 48 < innerWidth;
    [0, 1, 2].forEach((i) => {
      const z = h('span', { class: 'moon-z' }, 'z');
      z.style.fontSize = `${11 + i * 4}px`;
      if (!room) { z.style.right = 'auto'; z.style.left = '-4px'; }
      box.append(z);
      const to = `translate(${(room ? 1 : -1) * (22 + i * 7)}px, ${-10 - i * 6}px)`;
      z.animate([{ opacity: 0, transform: 'translate(0, 0)' }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: to }],
        { duration: 1400, delay: 300 + i * 450, fill: 'both', easing: 'ease-out' });
      setTimeout(() => z.remove(), 2300 + i * 450);
    });
  }
  setTimeout(() => { face.remove(); moonBusy = false; }, LONG + 50);
}
function peekPet(box) {
  const keys = Object.keys(DATA.mascots || {});
  if (!keys.length) { moonFace(box); return; }
  // Повня — виглядає Джастіс і виє на Луну
  const dog = box.classList.contains('is-full') && keys.find((k) => petName(k) === 'Джастис');
  const key = dog || keys[Math.floor(Math.random() * keys.length)];
  const line = moonLine(key);
  const { pose } = line;
  const t = dog ? 'Аууууу! Полнолуние же 🌕' : line.t;
  moonSaid = t;
  const r = box.getBoundingClientRect();
  const pet = h('span', { class: `moon-peek-pet${dog ? ' is-big' : ''}`, html: mascotImg(key, pose) });
  const say = h('span', { class: 'moon-peek-say' }, t);
  const layer = h('div', { class: 'moon-peek', 'aria-hidden': 'true' }, pet, say);
  document.body.append(layer);
  // Улюбленець — з-за лівого нижнього краю Луни; репліка — під ним, не за край екрана.
  // У повню Джастіс більший і стоїть поруч, не на яскравій Луні (вона й сама більша — scale 1.22)
  const S = dog ? 88 : 62;
  const px = dog ? r.left - S - r.width * 0.14 : r.left - S * 0.55;
  const py = r.top + r.height * 0.35;
  const cx = r.left + r.width / 2 - S / 2;
  const cy = r.top + r.height / 2 - S / 2;
  pet.animate([{ opacity: 0, transform: `translate(${cx}px, ${cy}px) scale(.3) rotate(0deg)` },
    { opacity: 1, offset: 0.12, transform: `translate(${px}px, ${py}px) scale(1.08) rotate(-14deg)` },
    { opacity: 1, offset: 0.17, transform: `translate(${px}px, ${py}px) scale(1) rotate(-10deg)` },
    { opacity: 1, offset: 0.86, transform: `translate(${px}px, ${py}px) scale(1) rotate(-10deg)` },
    { opacity: 0, transform: `translate(${cx}px, ${cy}px) scale(.3) rotate(0deg)` }], { duration: 3600, fill: 'both', easing: 'ease-in-out' });
  const sw = Math.min(230, innerWidth - 24);
  say.style.width = `${sw}px`;
  const sx = Math.max(12, Math.min(innerWidth - sw - 12, px + S / 2 - sw * 0.7));
  const sy = py + S + 6;
  say.animate([{ opacity: 0, transform: `translate(${sx}px, ${sy + 8}px)` }, { opacity: 1, offset: 0.16, transform: `translate(${sx}px, ${sy}px)` },
    { opacity: 1, offset: 0.84 }, { opacity: 0, transform: `translate(${sx}px, ${sy}px)` }], { duration: 3600, delay: 150, fill: 'both' });
  setTimeout(() => { layer.remove(); moonBusy = false; }, 3800);
}

// Його падаючі зірки: щоразу в новому місці, під своїм кутом, вліво чи вправо, з довшим чи коротшим слідом;
// раз на кілька разів — зорепад із 3–5 поспіль. Між ними 20–60 с; під вікном, без «Движения фона» і у фоні — пауза
// У зорепад (showerLoop) — і в неї (рожеві, як її метеор), усі одним кутом від радіанта
let starLayer = null;
let herStars = null;
const calm = () => document.hidden || document.documentElement.classList.contains('is-still')
  || document.documentElement.classList.contains('is-covered');
export function fallingStar({ dir: d, ang: a0, shower = false } = {}) {
  const vin = document.documentElement.dataset.side === 'vin';
  const layer = vin ? starLayer : herStars;
  if (!layer || calm() || (!vin && !shower)) return;
  // Зрідка — болід: довший, товстіший і яскравіший
  const big = Math.random() < (shower ? 0.12 : 0.2);
  const len = Math.round((100 + Math.random() * 90) * (big ? 1.5 : 1));
  const m = h('span', { class: `meteor meteor-fly${vin ? '' : ' meteor-vona'}${big ? ' is-big' : ''}` });
  const W = layer.clientWidth || innerWidth;
  const H = layer.clientHeight || innerHeight;
  // dir 1 — справа наліво (голова смужки ліворуч, летить уліво й униз), −1 — дзеркально
  const dir = d ?? (Math.random() < 0.5 ? 1 : -1);
  const ang = a0 ?? -(16 + Math.random() * 30);
  const top = (shower ? 2 + Math.random() * 30 : 8 + Math.random() * 48) / 100 * H;
  const left = (dir > 0 ? 40 + Math.random() * 55 : 5 + Math.random() * 50) / 100 * W;
  m.style.cssText = `top:${top.toFixed(1)}px;left:${left.toFixed(1)}px;width:${len}px`;
  m.style.setProperty('--a', ang + 'deg');
  layer.append(m);
  const go = 'scaleX(' + dir + ') rotate(' + ang + 'deg) translateX(';
  const dist = 220 + Math.random() * 160;
  const dur = 1500 + Math.random() * 900;
  const a = m.animate([
    { opacity: 0, transform: go + '0)' }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.6 }, { opacity: 0, transform: go + (-dist).toFixed(0) + 'px)' },
  ], { duration: dur, easing: 'linear' });
  a.onfinish = () => m.remove();
  a.oncancel = () => m.remove();
  // Іскри, що лишаються за головою й тануть, ледь осідаючи. Голова — лівий край смужки; поворот — навколо її центру
  const k = ang * Math.PI / 180;
  const head = (t) => [left + len / 2 + dir * (t - len / 2) * Math.cos(k), top + 2 + (t - len / 2) * Math.sin(k)];
  for (let i = 1; i <= 6; i += 1) {
    const f = i / 7.5;
    const [x, y] = head(-dist * f);
    const s = h('span', { class: 'meteor-spark' });
    s.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`;
    layer.append(s);
    const sc = (0.6 + Math.random() * 0.7) * (big ? 1.4 : 1);
    const sp = s.animate([{ opacity: 0, transform: `scale(${sc})` }, { opacity: 0.95, offset: 0.12 },
      { opacity: 0, transform: `translate(${((Math.random() - 0.5) * 8).toFixed(1)}px, ${(5 + Math.random() * 8).toFixed(1)}px) scale(${(sc * 0.3).toFixed(2)})` }],
    { duration: 650 + Math.random() * 400, delay: dur * f * (f > 0.6 ? 0.9 : 1), easing: 'ease-out', fill: 'backwards' });
    sp.onfinish = () => s.remove();
    sp.oncancel = () => s.remove();
  }
}
function starLoop() {
  setTimeout(() => {
    // 14 лютого замість падаючих зірок — вогняні стріли (js/skylife.js)
    if (!calm() && !isLove()) {
      if (Math.random() < 0.15) {
        const n = 3 + Math.floor(Math.random() * 3);
        for (let i = 0, t = 0; i < n; i++, t += 250 + Math.random() * 500) setTimeout(fallingStar, t);
      } else fallingStar();
    }
    starLoop();
  }, 20000 + Math.random() * 40000);
}

// Справжні зорепади: у ніч піку (з 18:00 до 7:00 за часом телефона) в обох на фоні падають зорі кожні 1–4 с, усі під
// одним кутом — від радіанта, і раз за ніч тост. Піки щороку ті самі (±день). radovalka:shower-test — назва, щоб глянути
const SHOWERS = [['01-03', 'Квадрантиды'], ['04-22', 'Лириды'], ['05-05', 'Эта-Аквариды'], ['08-12', 'Персеиды'],
  ['10-21', 'Ориониды'], ['11-17', 'Леониды'], ['12-13', 'Геминиды']];
const monthDay = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let showerPreview = 0;
let showerTimer = 0;
// Отладка: зорепад на 30 с у тому небі, що зараз на екрані; her — її нічне небо (як у неї в ніч зорепаду). Тост — той самий,
// але без позначки «вже показано»
export function previewShower(her = false) {
  const root = document.documentElement;
  const was = { side: root.dataset.side, dark: root.hasAttribute('data-dark'), cls: root.className };
  if (her) { root.dataset.side = 'vona'; root.setAttribute('data-dark', ''); root.classList.remove('is-aurora', 'is-milky', 'is-love', 'is-bday'); }
  showerPreview = Date.now() + 30000;
  toast('🌠 Сегодня ночью Геминиды — настоящий звездопад. Загляни на наше небо и загадай желание');
  clearTimeout(showerTimer);
  showerLoop();
  setTimeout(() => {
    showerPreview = 0;
    if (her) { root.dataset.side = was.side; root.toggleAttribute('data-dark', was.dark); root.className = was.cls; }
  }, 30000);
}
export function showerNow(d = new Date()) {
  if (showerPreview > Date.now()) return 'Геминиды';
  try { const t = localStorage.getItem('radovalka:shower-test'); if (t) return t; } catch { /* без сховища — за датою */ }
  const hh = d.getHours();
  const eve = hh >= 18 ? d : hh < 7 ? new Date(d.getTime() - 864e5) : null;
  return (eve && SHOWERS.find(([k]) => k === monthDay(eve))?.[1]) || '';
}
function tellShower(name) {
  const key = `${name}-${new Date().getFullYear()}`;
  try { if (localStorage.getItem('radovalka:shower-told') === key) return; localStorage.setItem('radovalka:shower-told', key); } catch { return; }
  toast(`🌠 Сегодня ночью ${name} — настоящий звездопад. Загляни на наше небо и загадай желание`);
}
function showerLoop() {
  const name = showerNow();
  if (name && !calm() && !document.body.classList.contains('is-booting')) {
    if (!showerPreview) tellShower(name);
    // Увесь потік — справа наліво по діагоналі; кут — свій у кожного потоку, у кожної зорі ледь гуляє
    const ang = -(24 + (name.length % 4) * 5);
    const n = Math.random() < 0.25 ? 2 + Math.floor(Math.random() * 2) : 1;
    for (let i = 0, t = 0; i < n; i++, t += 200 + Math.random() * 400) setTimeout(() => fallingStar({ dir: 1, ang: ang + (Math.random() - 0.5) * 8, shower: true }), t);
  }
  showerTimer = setTimeout(showerLoop, name ? 1000 + Math.random() * 3000 : 60000);
}

// Хелловін у неї (html.is-halloween): кажанчики перелітають небо по 1–3, хвилясто; тап по небу — зграйка злітає звідти.
// Кажан — три HTML-шматки (крило, тільце, крило): крила махають обертом (transform, рахує відеокарта), без SVG-анімацій
const WING = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M20 8C15 2 8 1 0 5c3 2 4 4 3 7 3-2 5-1 6 2 2-3 5-3 11-2Z"/></svg>';
const BAT_BODY = '<svg viewBox="0 0 8 20" aria-hidden="true"><path d="M1.4 3.2 2 .6l1.2 2.1h1.6L6 .6l.6 2.6c.9.8 1 2.2.4 3.2C7.6 9 7 13 4 16 1 13 .4 9 1 6.4.4 5.4.5 4 1.4 3.2Z"/>'
  + '<circle cx="2.9" cy="4.4" r=".55" fill="#FFB347"/><circle cx="5.1" cy="4.4" r=".55" fill="#FFB347"/></svg>';
const halloween = () => document.documentElement.dataset.side !== 'vin' && document.documentElement.classList.contains('is-halloween');
function batEl(size) {
  const el = h('span', { class: 'bat' }, h('span', { class: 'bat-w bat-wl', html: WING }), h('span', { class: 'bat-b', html: BAT_BODY }),
    h('span', { class: 'bat-w bat-wr', html: WING }));
  el.style.width = `${size}px`;
  el.style.height = `${size / 2}px`;
  // Кожен махає у свому темпі
  el.style.setProperty('--flap', `${(0.16 + Math.random() * 0.1).toFixed(2)}s`);
  return el;
}
// Переліт через небо: з-за одного краю за інший, хвилею (шість точок синусоїди)
function batFly() {
  const layer = herStars;
  if (!layer || calm() || !halloween()) return;
  const W = layer.clientWidth || innerWidth;
  const H = layer.clientHeight || innerHeight;
  const size = 26 + Math.random() * 18;
  const b = batEl(size);
  layer.append(b);
  const rtl = Math.random() < 0.5;
  const y0 = H * (0.06 + Math.random() * 0.3);
  const amp = 14 + Math.random() * 22;
  const pts = Array.from({ length: 7 }, (_, i) => {
    const u = i / 6;
    const x = rtl ? W + 40 - u * (W + 100) : -60 + u * (W + 100);
    const y = y0 + Math.sin(u * Math.PI * 3) * amp - u * 30;
    return { offset: u, transform: `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) scaleX(${rtl ? -1 : 1})` };
  });
  const a = b.animate(pts, { duration: 5200 + Math.random() * 2600, easing: 'linear' });
  a.onfinish = () => b.remove();
  a.oncancel = () => b.remove();
}
let batTimer = 0;
function batLoop() {
  if (halloween() && !calm()) {
    const n = Math.random() < 0.3 ? 2 + Math.floor(Math.random() * 2) : 1;
    for (let i = 0; i < n; i++) setTimeout(batFly, i * (300 + Math.random() * 700));
  }
  batTimer = setTimeout(batLoop, halloween() ? 5000 + Math.random() * 8000 : 60000);
}
// Хелловін щойно ввімкнувся (31.10 опівночі чи «Показать Хэллоуин» у відладці) — не чекати хвилину
export function batsNow() {
  if (reduceMotion) return;
  clearTimeout(batTimer);
  batLoop();
}
// Тап по небу на Хелловін: 6–8 кажанчиків розлітаються від пальця вгору й у боки
let flocking = false;
function batFlock(x, y) {
  if (reduceMotion || flocking || document.documentElement.classList.contains('is-still')) return;
  flocking = true;
  const box = h('div', { class: 'bat-flock', 'aria-hidden': 'true' });
  const n = 6 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const size = 22 + Math.random() * 16;
    const b = batEl(size);
    box.append(b);
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.4 + (Math.random() - 0.5) * 0.3;
    const d = 180 + Math.random() * 160;
    const tx = x + Math.cos(a) * d;
    const ty = y + Math.sin(a) * d - 60;
    const flip = Math.cos(a) < 0 ? -1 : 1;
    const at = (px, py, s) => `translate(${(px - size / 2).toFixed(0)}px, ${(py - size / 4).toFixed(0)}px) scaleX(${flip}) scale(${s})`;
    b.animate([{ opacity: 0, transform: at(x, y, 0.3) }, { opacity: 1, offset: 0.12, transform: at(x + Math.cos(a) * 30, y + Math.sin(a) * 30, 0.9) },
      { offset: 0.55, transform: at(x + Math.cos(a) * d * 0.6 + Math.sin(i) * 20, y + Math.sin(a) * d * 0.6, 1) },
      { opacity: 0, transform: at(tx, ty, 0.8) }], { duration: 1600 + Math.random() * 700, delay: i * 40, easing: 'cubic-bezier(.25,.6,.4,1)', fill: 'both' });
  }
  document.body.append(box);
  setTimeout(() => { box.remove(); flocking = false; }, 2700);
}

// Північне сяйво в магнітну бурю (CSS: is-storm) — у неї над будь-яким фоном, у нього над усіма, крім «Гор» (там сяйво
// намальоване в картині). id — свої для кожної половини: обидві в DOM одночасно. Як справжнє: яскравий зелений низ із рожевою облямівкою,
// промені вгору тануть у фіолетовий. Кожен промінь — окремий прямокутник: градієнт іде по його висоті, тож світла смуга
// повторює хвилю нижнього краю. Малюється раз (і розмиття — всередині SVG, а не filter у CSS, що рахувався б щокадру);
// рухаються лише transform і opacity
function aurora(id = 'au') {
  let s = 7;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const curtain = (i, base, amp, waves, phase) => {
    let rays = '';
    for (let x = 0; x < 400;) {
      const w = 1 + r() * 3.5;
      const bottom = base + amp * Math.sin((x / 400) * Math.PI * 2 * waves + phase) + amp * 0.35 * Math.sin((x / 400) * Math.PI * 7 + phase * 2);
      const len = 38 + r() * 42 + 20 * Math.sin((x / 400) * Math.PI * 3 + phase);
      // Яскравість хвилями вздовж завіси — то густіше, то майже прогалина, а не рівний «штрихкод»
      const glow = 0.5 + 0.5 * Math.sin((x / 400) * Math.PI * 2.4 + phase * 1.7);
      rays += `<rect x="${x.toFixed(1)}" y="${(bottom - len).toFixed(1)}" width="${w.toFixed(1)}" height="${len.toFixed(1)}" fill-opacity="${(0.22 + (0.3 + r() * 0.7) * glow * 0.78).toFixed(2)}"/>`;
      x += w + 0.6 + r() * 4;
    }
    return h('span', { class: `au au-${i}`, html: `<svg viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><g fill="url(#${id}-g)" filter="url(#${id}-blur)">${rays}</g></svg>` });
  };
  const grad = h('span', { class: 'au-defs', html: `<svg width="0" height="0" aria-hidden="true"><defs><filter id="${id}-blur" x="-5%" y="-10%" width="110%" height="120%"><feGaussianBlur stdDeviation="1.3 1"/></filter><linearGradient id="${id}-g" class="au-grad" x1="0" y1="0" x2="0" y2="1">`
    + '<stop offset="0" stop-color="#9B6BFF" stop-opacity="0"/><stop offset=".35" stop-color="#A57CFF" stop-opacity=".35"/>'
    + '<stop offset=".68" stop-color="#4FF0A8" stop-opacity=".75"/><stop offset=".86" stop-color="#8CFFC9"/>'
    + '<stop offset=".93" stop-color="#FF7AC6"/><stop offset="1" stop-color="#FF5FB4" stop-opacity="0"/></linearGradient></defs></svg>' });
  return [grad, curtain(1, 150, 20, 1.1, 0.4), curtain(2, 112, 24, 0.7, 2.1), curtain(3, 132, 18, 1.5, 4.2)];
}

export function startDepth() {
  // Її половина: плями (далеко), сердечка й хвилі (посередині), лотос і сакура (близько)
  const vona = h('div', { class: 'depth depth-vona' },
    h('i', { class: 'dv-mid' }, nyHouse(), constellation(true), ...petals(5, 7, 0.75)),
    // Над картиною неба (вона — фон .dv-mid), під переднім планом
    h('i', { class: 'dv-aurora' }, ...aurora()),
    h('i', { class: 'dv-front' }, ...petals(6, 3, 1.2), h('span', { class: 'floater' }), h('span', { class: 'floater is-far' }), ...fireflies(7, 11), ...firLights(), firStar(), ...finches, h('span', { class: 'ny-sleigh' }), h('span', { class: 'love-heart' }), cake(), jack(), h('span', { class: 'meteor meteor-vona' })),
    h('i', { class: 'dv-moon' }, moon('dv-moon')),
    h('i', { class: 'dv-garland' }, ...garland(14)),
    h('i', { class: 'dv-rain' }, ...rain(52)));
  // Його космос (без туману): Луна, далекі дрібні зірки, середні, кілька близьких великих, що мерехтять; падаючі зірки — starLoop
  const near = h('i', { class: 'ds-near' }, sky(9, 5));
  const vin = h('div', { class: 'depth depth-vin' },
    h('i', { class: 'ds-pic' }, h('span', { class: 'sky-b' }), h('span', { class: 'link-spark' }), h('span', { class: 'love-heart' }), cake(), oceanLayer(), forestLayer()),
    h('i', { class: 'dv-aurora' }, ...aurora('au-vin')),
    h('i', { class: 'ds-moon' }, moon('ds-moon')),
    h('i', { class: 'ds-mid' }, constellation(false)),
    // Новий рік у нього — та сама гірлянда, що в неї (CSS: is-nyseason)
    h('i', { class: 'dv-garland' }, ...garland(14)),
    near);
  // Обидві половини в одній обгортці; показується — своя (CSS). Зсув — не змінною на обгортці
  // (її успадковують сотні вузлів, і кожен кадр перераховував би їм стилі), а transform самих шарів
  const box = h('div', { class: 'depth-root', 'aria-hidden': 'true' }, vona, vin);
  skyLink(vin.querySelector('.ds-pic'));
  root = box;
  // Будь-яке вікно поверх (шторка, читання, печенька, знайомство) — прикраси фону на паузу:
  // під вікном їх не видно, а рух забирав би процесор і відеокарту в самого вікна. Дивимось лише прямих дітей body
  const OVER = '.backdrop, .reader, .cookie-layer, .sheet, .photo-view, .plan-match, .tour, .cw-stage';
  const cover = () => document.documentElement.classList.toggle('is-covered', [...document.body.children].some((el) => el.matches(OVER)));
  new MutationObserver(cover).observe(document.body, { childList: true });
  document.documentElement.classList.toggle('is-still', isStill());
  document.body.prepend(box);
  document.addEventListener('click', (e) => {
    // Лише по фону: не по кнопках, полях, шторках і не по повідомленнях чи картках (у них свої дії)
    // Шлях події, а не e.target.closest: кнопка могла замінити свій значок (＋ → ✕), і ціль уже відірвана від кнопки
    const HARD = 'button, a, input, textarea, select, label, summary, [role="dialog"], .sheet, .plan-wheel, .feed-news, .want, .env-card, .plan-card, .letter, .bubble, .courier';
    if (!e.target.isConnected) return;
    const over = (sel) => e.composedPath().some((n) => n instanceof Element && n.matches(sel));
    // Шарик і торт у день народження — і крізь порожнє місце рядка переписки: рядок на всю ширину, а бульбашка в ньому — кнопка
    if (!over(HARD) && tapBday(e.clientX, e.clientY, over('.feed-row'))) return;
    if (over(`${HARD}, .feed-row`)) return;
    // Луна — з запасом 12 px навколо: вона маленька
    const mb = moonBox();
    const mr = mb?.getBoundingClientRect();
    if (mr && e.clientX >= mr.left - 12 && e.clientX <= mr.right + 12 && e.clientY >= mr.top - 12 && e.clientY <= mr.bottom + 12) { tapMoon(mb); return; }
    // Снігур — теж із запасом: він ще менший
    const bird = finches.find((f) => { const b = f.getBoundingClientRect(); return b.width && e.clientX >= b.left - 10 && e.clientX <= b.right + 10 && e.clientY >= b.top - 10 && e.clientY <= b.bottom + 10; });
    if (bird) { flyFinch(bird); return; }
    // Новий рік: сани на снігу кличуть упряжку, тап по фону — залп салюту
    const sl = isNewYear() && document.querySelector('.ny-sleigh').getBoundingClientRect();
    if (sl && e.clientX >= sl.left && e.clientX <= sl.right && e.clientY >= sl.top && e.clientY <= sl.bottom) { santaFly(); return; }
    if (tapStar(e.clientX, e.clientY)) return;
    if (tapJack(e.clientX, e.clientY) || tapHare(e.clientX, e.clientY)) return;
    const el = document.querySelector('[data-side="vona"] .depth-vona .sgr, [data-side="vin"] .depth-vin .sgr');
    const r = el?.getBoundingClientRect();
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) shootConstellation();
    else if (isLove()) fireArrow(e.clientX, Math.min(e.clientY, innerHeight * 0.6));
    else if (isNewYear() || isBday()) fireworks([[e.clientX, Math.min(e.clientY, innerHeight * 0.6)]]);
    else if (document.documentElement.dataset.side !== 'vin' && document.documentElement.classList.contains('is-winter')) snowWhirl(e.clientX, e.clientY);
    else if (document.documentElement.dataset.side !== 'vin' && document.documentElement.classList.contains('is-summer')) gullFlock(Math.min(e.clientY, innerHeight * 0.5));
    else if (halloween()) batFlock(e.clientX, e.clientY);
    else if (tapOcean(e.clientX, e.clientY)) return;
    else if (tapForest(e.clientX, e.clientY)) return;
    else if (document.documentElement.dataset.side !== 'vin' && (document.documentElement.classList.contains('is-autumn') || document.documentElement.classList.contains('is-spring'))) leafGust(e.clientY);
  });
  // Ритуал торта в день народження — і без анімацій (там він тихіший)
  wishToday();
  if (reduceMotion) return;
  rainLoop();
  gustLoop();
  finchLoop();
  nyLoop();
  skyLifeLoop();
  bdayLoop();
  loop(hare, 7000, 40000, 0.6);
  // Океан у нього: кит на обрії — зрідка
  loop(whale, 15000, 70000, 0.45);
  // Ліс у нього: зрідка сова на гілці, клює на поплавок; тріск вогнища — поки видно й нічого не звучить
  loop(owl, 25000, 80000, 0.4);
  loop(nibble, 12000, 30000, 0.5);
  setInterval(forestSound, 1500);
  starLayer = near;
  herStars = vona.querySelector('.dv-front');
  starLoop();
  showerLoop();
  // Перша перевірка — коли тема вже поставила свої класи (is-halloween)
  setTimeout(batLoop, 2500);

  // Без покадрового циклу: поки на сторінці крутиться requestAnimationFrame, браузер щокадру перераховує в головному
  // потоці всі CSS-анімації фону (на телефоні датчик нахилу тримав би його завжди). Тому рідко (≤ 5 разів на секунду
  // й лише на помітний нахил) ставимо шарам нову ціль, а пливуть вони CSS-переходом — його веде відеокарта
  let tx = 0; let ty = 0; let sx = 0; let sy = 0; let timer = 0;
  const idle = () => document.hidden || document.documentElement.classList.contains('is-covered') || document.documentElement.classList.contains('is-fx');
  const send = () => {
    timer = 0;
    // Шторка чи реакція — стоїмо; наступний нахил після них знову зсуне
    if (idle() || Math.abs(tx - sx) + Math.abs(ty - sy) < 0.04) return;
    sx = tx; sy = ty;
    if (!layers.length) layers = [...box.querySelectorAll('.depth > i')].map((el) => [el, parseFloat(getComputedStyle(el).getPropertyValue('--k')) || 0]);
    shift(sx, sy);
  };
  const aim = (nx, ny) => {
    if (document.documentElement.classList.contains('is-still')) return;
    // Датчик тремтить — ціль теж згладжуємо
    tx = tx * 0.75 + clamp(nx) * 0.25;
    ty = ty * 0.75 + clamp(ny) * 0.25;
    if (!timer) timer = setTimeout(send, 220);
  };

  // Телефон: нахил відносно того, як його зараз тримають (база повільно підлаштовується) — тож у руці завжди «посередині»
  let base = null;
  addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || e.beta == null) return;
    base = base ? { g: base.g * 0.985 + e.gamma * 0.015, b: base.b * 0.985 + e.beta * 0.015 } : { g: e.gamma, b: e.beta };
    aim((e.gamma - base.g) / 18, (e.beta - base.b) / 18);
  });
  // Компʼютер: миша по вікну
  if (matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', (e) => aim((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
  }
}
