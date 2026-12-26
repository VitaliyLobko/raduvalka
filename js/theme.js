// Тема: у нього завжди ніч; у неї — «Как в телефоне» (за темною темою телефона), «Светлая», «Ночная»
// чи «По времени» (ніч від заходу до сходу сонця над Києвом).
// Узор фону — у кожного свій: у неї 25.12–14.01 Новий рік, решта грудня–лютого зима, червень лаванда, липень–серпень море, вересень–листопад осінь, інакше весна (сакура);
// 14 лютого в обох — двоє на вогняному місяці; у дні народження (дати — з «Вместе») — святкова картина того, чий день;
// у нього з грудня до 14 січня й улітку ліс біля озера (узимку засніжений, js/forest.js), з 15 січня до кінця лютого гори
// (Чумацький Шлях, у справжню магнітну бурю — північне сяйво), восени нічний океан з маяком,
// навесні Земля вночі. Або обраний вручну.
// Пам'ятає цей телефон; ранній скрипт в index.html ставить те саме ще до першого кадру
import { h } from './ui.js';

const KEY = 'radovalka:theme';
export const BDAYS = 'radovalka:bdays'; // «місяць-день» його і її, через кому
const MODES = [['auto', '📱', 'Как в телефоне'], ['time', '🌗', 'По времени'], ['light', '☀️', 'Светлая'], ['dark', '🌙', 'Ночная']];
// Схід і захід сонця над Києвом, хвилини UTC (наближення NOAA, похибка — хвилина-дві); те саме в index.html
export function sunTimes(d = new Date()) {
  const g = (2 * Math.PI / 365) * (Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5) - 1);
  const k = Math.PI / 180;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const de = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * k) / (Math.cos(50.45 * k) * Math.cos(de)) - Math.tan(50.45 * k) * Math.tan(de)) / k;
  return [720 - 4 * (30.52 + ha) - eq, 720 - 4 * (30.52 - ha) - eq];
}
const nightNow = (d = new Date()) => { const [rise, set] = sunTimes(d); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m < rise || m >= set; };
// Хвилини UTC → «16:05» за Києвом
const hm = (min) => { const d = new Date(); d.setUTCHours(0, Math.round(min), 0, 0); return d.toLocaleTimeString('ru-RU', { timeZone: 'Europe/Kyiv', hour: 'numeric', minute: '2-digit' }); };
const mq = matchMedia('(prefers-color-scheme: dark)');
const read = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
const PATTERNS = {
  vona: { key: 'radovalka:season', list: [['auto', '🗓️', 'По сезону'], ['spring', '🌸', 'Весна'], ['lavender', '💜', 'Лаванда'], ['summer', '🏖️', 'Море'], ['autumn', '🍁', 'Осень'], ['winter', '❄️', 'Зима'], ['newyear', '🎄', 'Новый год']],
    names: { spring: 'весна', lavender: 'лаванда', summer: 'море', autumn: 'осень', winter: 'зима', newyear: 'Новый год', love: 'День влюблённых', hisday: 'день рождения', herday: 'день рождения' },
    about: 'В июне лаванда, в июле и августе море, остальные сезоны по три месяца. Новый год — с 25 декабря по 14 января' },
  vin: { key: 'radovalka:season:vin', list: [['auto', '🗓️', 'По сезону'], ['stars', '🌍', 'Земля'], ['milky', '🏔️', 'Горы'], ['ocean', '🌊', 'Океан'], ['forest', '🔥', 'Лес']],
    names: { stars: 'ночная Земля', aurora: 'горы и северное сияние', milky: 'горы и Млечный Путь', ocean: 'ночной океан', forest: 'лесное озеро у костра', love: 'День влюблённых', hisday: 'день рождения', herday: 'день рождения' },
    about: 'Лес у озера — летом и с декабря до 14 января (в снегу, озеро замёрзло), Горы — с 15 января до конца февраля, океан — осенью, весной — Земля. Над горами северное сияние, когда на Земле настоящая магнитная буря' },
};
const sideOf = (side) => (side === 'vin' ? 'vin' : 'vona');
// «Сияние» і «Млечный Путь» тепер одна плитка «Горы» (milky): старий вибір сяйва — теж гори
const readPattern = (side) => { try { const v = localStorage.getItem(PATTERNS[sideOf(side)].key) || 'auto'; return v === 'aurora' ? 'milky' : v; } catch { return 'auto'; } };
// Магнітна буря (індекс Kp NOAA, сервер бере щогодини): { kp, at }. Сяйво — від Kp 5 і лише за свіжими даними (≤ 4 год),
// щоб замовклий сервер не лишив його назавжди. Пам'ятає телефон — ранній скрипт в index.html малює сяйво з першого кадру
const GEO = 'radovalka:geomag';
const KP_STORM = 5;
const GEO_FRESH = 4 * 3600e3;
const readGeo = () => { try { return JSON.parse(localStorage.getItem(GEO) || 'null'); } catch { return null; } };
let tryAurora = 0;
let tryKp = 6;
// Kp зараз (проба з «Отладки» — свій) або null, якщо даних нема чи застаріли
export const stormKp = () => { if (Date.now() < tryAurora) return tryKp; const g = readGeo(); return g && Date.now() - g.at < GEO_FRESH ? g.kp : null; };
const stormNow = () => stormKp() >= KP_STORM;
// Сила бури для сяйва: 1 — слабка (Kp 5), 2 — помірна (6), 3 — сильна (7), 4 — дуже сильна й екстремальна (8–9); 0 — спокійно
export const stormLevel = () => { const k = stormKp(); return k >= 8 ? 4 : k >= 7 ? 3 : k >= 6 ? 2 : k >= KP_STORM ? 1 : 0; };
const readBdays = () => { try { return (localStorage.getItem(BDAYS) || '').split(','); } catch { return []; } };
// Дні Нового року за Києвом — 25 грудня … 14 січня
export function nySeason() {
  const [m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', month: 'numeric', day: 'numeric' }).formatToParts(new Date())
    .filter((p) => p.type !== 'literal').map((p) => Number(p.value));
  return (m === 12 && d >= 25) || (m === 1 && d <= 14);
}
// Що дає «По сезону» сьогодні (за Києвом)
function bySeason(side) {
  const [m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', month: 'numeric', day: 'numeric' }).formatToParts(new Date())
    .filter((p) => p.type !== 'literal').map((p) => Number(p.value));
  const winter = [12, 1, 2].includes(m);
  if (m === 2 && d === 14) return 'love';
  const bday = readBdays().indexOf(`${m}-${d}`);
  if (bday >= 0) return bday ? 'herday' : 'hisday';
  // У нього зима навпіл: до 14 січня — засніжений ліс, далі — гори
  if (sideOf(side) === 'vin') return m === 12 || (m === 1 && d <= 14) || [6, 7, 8].includes(m) ? 'forest' : winter ? 'milky' : [9, 10, 11].includes(m) ? 'ocean' : 'stars';
  if ((m === 12 && d >= 25) || (m === 1 && d <= 14)) return 'newyear';
  return winter ? 'winter' : m === 6 ? 'lavender' : [7, 8].includes(m) ? 'summer' : [9, 10, 11].includes(m) ? 'autumn' : 'spring';
}
// Свята сильніші за вибраний руками узор: день народження, 14 лютого, Новий рік, Хелловін (осінь 31.10) — у свій день
// вмикаються завжди, а назавтра повертається вибране
const isHalloween = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date()).slice(5) === '10-31';
// 8 березня в неї — весна з вулканом сердечок (js/spring.js), хоч би який узор вибрано
export const isMarch8 = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date()).slice(5) === '03-08';
const feast = (side) => { const p = bySeason(side); return ['love', 'hisday', 'herday', 'newyear'].includes(p) || (p === 'autumn' && isHalloween()) || (p === 'spring' && isMarch8()) ? p : null; };
// Гори: у бурю над ними сяйво (та сама картина, інше небо)
const sky = (p) => (p === 'milky' && stormNow() ? 'aurora' : p);
const pattern = (side) => { const s = readPattern(side); return sky(s === 'auto' ? bySeason(side) : feast(side) || s); };
// Сьогодні справді чийсь день народження (не проба з «Отладки»): 'hisday' | 'herday' | null
export const bdayToday = () => { const p = bySeason(document.documentElement.dataset.side); return p === 'hisday' || p === 'herday' ? p : null; };
// Колір смужки браузера — під тло: його ніч, її слива чи лаванда, біля моря — індиго чи блакить, лаванда — бузок, восени — каштан чи персик
const BAR = { ocean: ['#071630', '#071630'], forest: ['#0A111C', '#0A111C'], summer: ['#14163A', '#CDEDF6'], lavender: ['#1C1546', '#D8DBF8'], autumn: ['#331D14', '#FFF6E8'], love: ['#120818', '#120818'], hisday: ['#070B1C', '#070B1C'], herday: ['#170A22', '#170A22'] };
const color = (side, dark, p) => (BAR[p] ? BAR[p][dark ? 0 : 1] : side === 'vin' ? '#0B384B' : dark ? '#2A1730' : '#EADFFB');

let shown = null;
// Проба з «Отладки» (його телефон): { side, p, dark } — чужий узор і день/ніч, поки не повернуть (previewTheme(null))
let preview = null;
export function applyTheme(side = document.documentElement.dataset.side) {
  const m = read();
  const p = preview ? preview.p : pattern(side);
  shown = p;
  // Святкові картини нічні в обох — і зі світлою темою
  const dark = preview ? preview.dark
    : side === 'vin' || ['love', 'hisday', 'herday'].includes(p) || m === 'dark' || (m === 'auto' && mq.matches) || (m === 'time' && nightNow());
  const root = document.documentElement;
  root.toggleAttribute('data-dark', dark);
  root.classList.toggle('is-winter', p === 'winter' || p === 'newyear');
  root.classList.toggle('is-newyear', p === 'newyear');
  root.classList.toggle('is-nyseason', nySeason());
  root.classList.toggle('is-summer', p === 'summer');
  root.classList.toggle('is-autumn', p === 'autumn');
  root.classList.toggle('is-lavender', p === 'lavender');
  root.classList.toggle('is-spring', p === 'spring' || p === 'lavender');
  // 31 жовтня — Хелловін: гарбузик у купці листя стає Джеком-ліхтарем
  root.classList.toggle('is-halloween', p === 'autumn' && isHalloween());
  root.classList.toggle('is-aurora', p === 'aurora');
  root.classList.toggle('is-milky', p === 'milky');
  root.classList.toggle('is-ocean', p === 'ocean');
  root.classList.toggle('is-forest', p === 'forest');
  // Ліс із грудня до лютого — зимовий: сніг, замерзле озеро з лункою
  root.classList.toggle('is-frost', p === 'forest' && [12, 1, 2].includes(Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', month: 'numeric' }).format(new Date()))));
  // У магнітну бурю — північне сяйво поверх фону: у неї будь-якого, у нього всіх, крім «Гор» (там сяйво в самій картині)
  root.classList.toggle('is-storm', p !== 'aurora' && stormNow());
  // Сила бури: у неї — скільки завіс і як високо, у нього — наскільки проступає сяйво над горами
  const lv = String(stormLevel() || '');
  if ((root.dataset.storm || '') !== lv) {
    if (lv) root.dataset.storm = lv; else delete root.dataset.storm;
    document.dispatchEvent(new Event('radovalka:geostorm'));
  }
  root.classList.toggle('is-love', p === 'love');
  root.classList.toggle('is-bday', p === 'hisday' || p === 'herday');
  root.classList.toggle('is-hisday', p === 'hisday');
  document.querySelector('meta[name="theme-color"]').content = color(side, dark, p);
}
mq.addEventListener?.('change', () => applyTheme());
// «По времени»: раз на хвилину звіряємось із сонцем (і щойно застосунок знову на екрані) — тема міняється сама.
// Так само опівночі: настав день народження чи інше свято, а застосунок відкритий з вечора — тло міняється без перезапуску
const byTime = () => { if (!preview && !document.hidden && (read() === 'time' || pattern(document.documentElement.dataset.side) !== shown)) applyTheme(); };

// Подивитись її вигляд на своєму телефоні: v — { p: узор, dark }; null — повернути свій (і обмін темами, якщо діє)
let ownSide = null;
export function previewTheme(v) {
  const root = document.documentElement;
  if (v) {
    ownSide ??= root.dataset.side;
    preview = { p: v.p, dark: !!v.dark };
    root.dataset.side = 'vona';
  } else {
    preview = null;
    if (ownSide) root.dataset.side = ownSide;
    ownSide = null;
  }
  applyTheme();
}
export const previewing = () => preview;
// Свіжий Kp від сервера (boot, повернення в застосунок): запамʼятати й перемалювати, якщо сяйво зʼявилось чи зникло
export function setGeomag(g) {
  if (!g || typeof g.kp !== 'number') return;
  const was = stormLevel();
  try { localStorage.setItem(GEO, JSON.stringify({ kp: g.kp, at: g.at })); } catch { /* приватне вікно */ }
  if (stormLevel() !== was) applyTheme();
}
// «Отладка»: сяйво над горами на ms, ніби буря
export function auroraTry(ms = 60000, kp = 6) {
  tryAurora = Date.now() + ms;
  tryKp = kp;
  applyTheme();
  setTimeout(() => { tryAurora = 0; applyTheme(); }, ms);
}
// Її узор «по сезону» сьогодні — для проби з «Отладки» на його телефоні
export const herSeason = () => bySeason('vona');
export const HER_PATTERNS = PATTERNS.vona.list.filter(([v]) => v !== 'auto');
setInterval(byTime, 60000);
document.addEventListener('visibilitychange', byTime);

// Рядок плиток вибору: значок над підписом, натиснута — підсвічена
function tiles(title, key, list, now, onPick) {
  const btns = list.map(([v, icon, label]) => h('button', {
    type: 'button', class: 'theme-tile', 'aria-pressed': String(v === now),
    onclick: () => {
      try { localStorage.setItem(key, v); } catch { /* приватне вікно — до закриття */ }
      applyTheme();
      btns.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === v)));
      onPick?.();
    },
  }, h('span', { class: 'theme-tile-ic', 'aria-hidden': 'true' }, icon), h('span', {}, label)));
  return h('div', { class: 'theme-block' }, h('p', { class: 'about-sub' }, title),
    h('div', { class: `theme-tiles is-${list.length}`, role: 'group', 'aria-label': title }, ...btns));
}

// Блок у групі «Оформление»: у неї «Тема» й «Узор фона», у нього — лише свій узор
export function themePanel(side) {
  const P = PATTERNS[sideOf(side)];
  const note = h('p', { class: 'theme-note' });
  const timeNote = h('p', { class: 'theme-note' });
  const paintTime = () => {
    const [rise, set] = sunTimes();
    timeNote.hidden = read() !== 'time';
    timeNote.textContent = `Ночная — с заката до рассвета: сегодня с ${hm(set)} до ${hm(rise)}`;
  };
  paintTime();
  const paint = () => {
    const f = readPattern(side) !== 'auto' && feast(side);
    const g = readGeo();
    const fresh = g && Date.now() - g.at < GEO_FRESH;
    const storm = fresh && g.kp >= KP_STORM ? ` Сейчас магнитная буря (Kp ${Math.round(g.kp)}) — в небе северное сияние.` : '';
    const geo = sideOf(side) === 'vin' && fresh && !storm ? ` Сейчас спокойно (Kp ${Math.round(g.kp)}).` : '';
    note.textContent = (readPattern(side) === 'auto' ? `Сейчас — ${P.names[sky(bySeason(side))]}. ${P.about}.${geo}`
      : f ? `Сегодня праздник — ${f === 'autumn' ? 'Хэллоуин' : P.names[f]}. Потом вернётся выбранный узор`
        : `Узор выбран вручную — «По сезону» вернёт смену по календарю.${readPattern(side) === 'milky' ? geo : ''}`) + storm;
  };
  paint();
  return h('div', { class: 'theme-panel' },
    sideOf(side) === 'vin' ? null : tiles('Тема', KEY, MODES, read(), paintTime),
    sideOf(side) === 'vin' ? null : timeNote,
    tiles('Узор фона', P.key, P.list, readPattern(side), paint),
    note);
}
