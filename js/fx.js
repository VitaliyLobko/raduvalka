// Маленькі анімації на відповідь людині: сердечка, виліт картки, згортання рядка.
// Web Animations API — без класів у CSS для кожного руху; «менше руху» в телефоні — нічого не рухаємо
// Великі анімації (реакції, дзвіночок, «Люблю тебя», фінал гри) — у fxlive.js: вантажиться при першому виклику
// або заздалегідь, коли чат уже на екрані (app.js → loadFxLive). Їхні результати ніде не потрібні — виклик просто «пізніше»
import { reduceMotion } from './ui.js';

// Сердечка (чи інший значок) розлітаються з середини елемента
export function burst(el, glyph = '❤️', n = 9) {
  if (reduceMotion || !el?.isConnected) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < n; i += 1) {
    const s = document.createElement('span');
    s.className = 'fx-burst';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = glyph;
    s.style.left = `${r.left + r.width / 2}px`;
    s.style.top = `${r.top + r.height / 2}px`;
    document.body.append(s);
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.6;
    const d = 70 + Math.random() * 70;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d - 50;
    s.animate([
      { transform: 'translate(-50%, -50%) scale(.3)', opacity: 1 },
      { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${1 + Math.random() * 0.7}) rotate(${(Math.random() - 0.5) * 70}deg)`, opacity: 0 },
    ], { duration: 750 + Math.random() * 350, easing: 'cubic-bezier(.2, .8, .3, 1)' })
      .finished.finally(() => s.remove());
  }
}

// Виліт за край: з того місця, де картку відпустили (from — її поточний transform)
export function flyOut(el, dir = -1, from = '') {
  if (reduceMotion || !el?.isConnected) return Promise.resolve();
  return el.animate([
    { transform: from || 'none', opacity: 1 },
    { transform: `translateX(${dir * 115}%) rotate(${dir * 10}deg)`, opacity: 0 },
  ], { duration: 230, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'forwards' }).finished.catch(() => {});
}

// Рядок плавно згортається, а не зникає ривком
export function collapse(el) {
  if (reduceMotion || !el?.isConnected) return Promise.resolve();
  el.style.overflow = 'hidden';
  return el.animate([
    { height: `${el.offsetHeight}px` },
    { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' },
  ], { duration: 200, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
}

// Новий лист у чаті: улюбленець-курʼєр підбігає збоку до рядка й зникає (html — мордочка)
export function petRun(row, html) {
  if (reduceMotion || !row?.isConnected || !html) return;
  const r = row.getBoundingClientRect();
  const s = document.createElement('span');
  s.className = 'fx-pet';
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = html;
  s.style.top = `${r.top + r.height / 2}px`;
  document.body.append(s);
  s.animate([
    { transform: 'translate(-110%, -50%) rotate(-8deg)', opacity: 0 },
    { transform: `translate(${Math.max(8, r.left - 40)}px, -50%) rotate(4deg)`, opacity: 1, offset: 0.45 },
    { transform: `translate(${Math.max(8, r.left - 40)}px, -62%) rotate(-4deg)`, opacity: 1, offset: 0.65 },
    { transform: `translate(${Math.max(8, r.left - 40)}px, -50%) scale(.6)`, opacity: 0 },
  ], { duration: 1500, easing: 'ease-out' }).finished.finally(() => s.remove());
}

// Не завантажилось (немає мережі) — наступний виклик спробує знову; помилки анімацій — у консоль, як були б без поділу
let fxLive = null;
export const loadFxLive = () => (fxLive ||= import('./fxlive.js').catch((e) => { fxLive = null; throw e; }));
const later = (name) => (...a) => { loadFxLive().then((m) => m[name](...a)).catch((e) => console.error(e)); };
export const loveRain = later('loveRain');
export const captainSalute = later('captainSalute');
export const reactFx = later('reactFx');
export const bellFx = later('bellFx');
export const reactFxQueued = later('reactFxQueued');
export const boardWin = later('boardWin');
export const boardLose = later('boardLose');
export const boardDraw = later('boardDraw');

// Скільки триває кожна — щоб кілька реакцій ішли по черзі
export const DUR = { '🌌': 4600, '🧸': 3000, '😉': 2600, '🍒': 2800, '🪖': 3200, '🎁': 3000, '🤣': 2700, '🫣': 3000, '🌸': 3000, '⭐': 3200, '🎖️': 3400, '🛡️': 3000, '🚀': 3000, '🍿': 2900, '💊': 3600, '🤮': 3300, '🌈': 3200, '😏': 2600, '🪐': 2900, '🏹': 2700, '🐾': 2800, '❤️': 3400, '😍': 2500, '😂': 2300, '🥺': 2700, '🍓': 2600, '🫦': 2500, '🙏': 3000, '😎': 2700, '🫡': 5400, '🤯': 3100, '🤷': 2500, '🔥': 2600, '😴': 3000, '🤗': 2600, '😢': 3300, '🙃': 3100, '🍀': 2700, '💯': 2500, '😘': 2800, '👏': 2800, '🎉': 3000, '💪': 2700, '🙈': 2600, '👀': 2600, '😱': 3400, '🤔': 2900, '🌹': 4300, '☕': 6200, '👍': 2600, '👌': 3000, '☀️': 4400, '🌙': 4600, '😇': 3300, '🍷': 3000, '🍕': 2800, '🥶': 6000, '🥵': 2900, '🤒': 3300, '✅': 2600, '❌': 2500, '👎': 2400, '🤝': 2800, '⏳': 3000, '🤞': 2700, '🙅': 2700, '🤪': 2600, '❄️': 1700, '😡': 2800, '😈': 2900, '🫶': 3000, '🍾': 6400, '🌊': 6500 };

// Відкрили лист зі смайлом-почуттям — у того, хто відкрив, ефект: сердечка, конфеті чи вогники.
// Вирішує перший такий смайл у тексті
const OPEN_FX = [
  [/❤|💕|💖|💗|💞|😍|🥰|😘|💋/u, (el) => loveRain(el)],
  [/🎉|🎊|🥳/u, (el) => { burst(el, '🎉', 6); burst(el, '🎊', 6); burst(el, '✨', 5); }],
  [/🔥/u, (el) => burst(el, '🔥', 10)],
];
// Смайл без відтінку шкіри, статі та VS16 — щоб 👏🏻 і 🤷‍♀️ впізнавались як реакції 👏 і 🤷
const bare = (s) => s.replace(/[\u{1F3FB}-\u{1F3FF}️]|‍[♀♂]/gu, '');
const REACT_BY_BARE = new Map(Object.keys(DUR).map((g) => [bare(g), g]));
// Схожі смайли — на ту саму анімацію, щоб не вгадувати, котре «живе»: 🥰 і всі серця — як ❤️ тощо
const ALIKE = {
  '❤️': '🥰💕💖💗💞💓💘💝💟♥❣🧡💛💚💙💜🤎🖤🤍🩷🩵', '🎉': '🥳🎊', '😂': '😁😆😹', '😍': '😻🤩', '😘': '💋😚😙',
  '😢': '😭', '🥺': '🥹', '🌹': '💐🌷', '⭐': '🌟', '👏': '🙌', '🙈': '🤭🙊🙉', '🍷': '🥂🍻', '😡': '😠🤬', '😈': '👿',
};
const LIVE_BY_BARE = new Map([...REACT_BY_BARE, ...Object.entries(ALIKE).flatMap(([to, s]) => [...s.matchAll(/\p{Extended_Pictographic}/gu)].map(([e]) => [bare(e), to]))]);
const graphemes = new Intl.Segmenter('ru', { granularity: 'grapheme' });
// Смайли з власною анімацією — розділ «✨ Живые» у панелі смайлів: спершу ті, що частіше в листуванні, потім решта
const LIVE_FIRST = '❤️🫶😍😘🫦🔥😈🥺😂🤣😉😏🙈🫣🤗😢😡😴🤯😱🤔🙃😇😎🤷👀🙏👍👌👏💪🫡💯🎉🍾🌊🎁🌹🌸🍓🍒';
export const LIVE = [...new Set([...[...graphemes.segment(LIVE_FIRST)].map((x) => x.segment).filter((e) => DUR[e]), ...Object.keys(DUR)])].filter((e) => e !== '🐾');
// Смайли з рідкісним фіналом (rarefx.js)
export const RARE = ['❤️', '😂', '🎁', '🫡'];
// Лист лише зі смайлів (до трьох) — анімація першого «живого» серед них; інакше null
export function liveGlyph(text) {
  const s = String(text || '').replace(/\s+/g, '');
  if (!s || s.length > 32) return null;
  const g = [...graphemes.segment(s)].map((x) => x.segment);
  if (g.length > 3 || !g.every((x) => /^\p{Extended_Pictographic}/u.test(x))) return null;
  for (const x of g) { const to = LIVE_BY_BARE.get(bare(x)); if (to) return to; }
  return null;
}
// Привітання словами — та сама сцена, що й ☀️ / 🌙 (рос. і укр.; \b кирилицю не бачить — шукаємо підрядок)
const MORNING = ['доброе утро', 'доброго утра', 'с добрым утром', 'добрий ранок', 'доброго ранку', 'з добрим ранком'];
const NIGHT = ['доброй ночи', 'спокойной ночи', 'сладких снов', 'добраніч', 'спокійної ночі', 'солодких снів', 'добрих снів', 'доброї ночі'];
export function greetGlyph(text) {
  const t = String(text || '').toLowerCase().replace(/ё/g, 'е');
  if (MORNING.some((w) => t.includes(w))) return '☀️';
  if (NIGHT.some((w) => t.includes(w))) return '🌙';
  return null;
}
// Що оживе в листі: смайли («живий» серед них) або привітання словами
export const liveOf = (text) => liveGlyph(text) || greetGlyph(text);
export function openFx(el, text, quiet = false) {
  if (!text) return;
  // Лист лише зі смайлів, серед яких є «живий», — граємо його анімацію реакції. Кілька нових на екрані разом —
  // по черзі, а не купою
  const one = liveOf(text);
  if (one) { reactFxQueued(el, one, null, quiet); return; }
  let best = null;
  let at = Infinity;
  for (const [re, fx] of OPEN_FX) {
    const m = re.exec(text);
    if (m && m.index < at) { at = m.index; best = fx; }
  }
  best?.(el);
}
