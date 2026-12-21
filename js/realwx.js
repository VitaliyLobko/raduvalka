// Погода за вікном (своя): сервер щочверть години бере її з Open-Meteo для міста з «Оформления».
// Фон — легкий шар дощу, снігу чи туману (лише transform і opacity), окремо від погоди настрою: настрій важливіший —
// поки він є, справжня погода ховається. У шапці — свої градуси зі значком
import { h, toast } from './ui.js';
import { send } from './api.js';

const KEY = 'radovalka:wx';
// Старше 3 год — не віримо (сервер замовк): ні шару, ні градусів
const FRESH = 3 * 3600e3;
const html = document.documentElement;

// Код WMO → [значок вдень, значок вночі, слово, шар, сильний]
function kindOf(code) {
  if (code === 0) return ['☀️', '🌙', 'ясно', '', false];
  if (code <= 2) return ['🌤️', '🌙', code === 1 ? 'малооблачно' : 'переменная облачность', '', false];
  if (code === 3) return ['☁️', '☁️', 'пасмурно', '', false];
  if (code === 45 || code === 48) return ['🌫️', '🌫️', 'туман', 'fog', false];
  if (code >= 51 && code <= 55) return ['🌦️', '🌧️', 'морось', 'rain', false];
  if (code === 56 || code === 57 || code === 66 || code === 67) return ['🧊', '🧊', 'ледяной дождь', 'rain', code === 57 || code === 67];
  if (code >= 61 && code <= 65) return ['🌧️', '🌧️', code === 65 ? 'сильный дождь' : 'дождь', 'rain', code >= 63];
  if (code >= 71 && code <= 77) return ['🌨️', '🌨️', code === 75 ? 'сильный снег' : 'снег', 'snow', code >= 73];
  if (code >= 80 && code <= 82) return ['🌦️', '🌧️', code === 82 ? 'ливень' : 'ливневый дождь', 'rain', code >= 81];
  if (code === 85 || code === 86) return ['🌨️', '🌨️', 'снегопад', 'snow', code === 86];
  if (code >= 95) return ['⛈️', '⛈️', 'гроза', 'rain', true];
  return ['☁️', '☁️', 'облачно', '', false];
}

export function readWx() {
  try {
    const w = JSON.parse(localStorage.getItem(KEY) || 'null');
    return w && Date.now() - w.at < FRESH ? w : null;
  } catch { return null; }
}
const deg = (t) => `${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(Math.round(t))}°`;
// Для шапки й «Оформления»: { icon, temp, word, name, feels } або null
export function wxNow() {
  const w = readWx();
  if (!w) return null;
  const [day, night, word] = kindOf(w.code);
  return { icon: w.day ? day : night, temp: deg(w.t), feels: w.feels != null ? deg(w.feels) : null, word, name: w.name || '' };
}
// Прогноз на сьогодні й два наступні дні — рядками «Завтра 🌨️ −5…+2°, снег 60%»; дні рахуємо від сьогоднішньої дати,
// тож після півночі вчорашній прогноз не стає «сьогодні»
const DAY_WORD = ['Сегодня', 'Завтра', 'Послезавтра'];
const sgn = (t) => `${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(Math.round(t))}`;
export function wxDays() {
  const w = readWx();
  const today = new Intl.DateTimeFormat('en-CA').format(new Date());
  return (w?.days || []).filter((d) => d.date >= today && Number.isFinite(d.code) && Number.isFinite(d.hi) && Number.isFinite(d.lo)).slice(0, 3).map((d) => {
    const n = Math.round((Date.parse(d.date) - Date.parse(today)) / 864e5);
    const [icon, , word, kind] = kindOf(d.code);
    const pop = kind && kind !== 'fog' && d.pop >= 30 ? ` ${d.pop}%` : '';
    const range = Math.round(d.lo) === Math.round(d.hi) ? `${sgn(d.hi)}°` : `${sgn(d.lo)}…${sgn(d.hi)}°`;
    return `${DAY_WORD[n] || d.date.slice(5).split('-').reverse().join('.')} ${icon} ${range}, ${word}${pop}`;
  });
}

// Шар — один на обидві половини, будується лише коли є опади чи туман
let layer = null;
let built = '';
function build(kind, heavy) {
  const key = `${kind}:${heavy}`;
  if (built === key) return;
  layer?.remove();
  layer = null;
  built = key;
  if (!kind) return;
  const n = kind === 'fog' ? 3 : kind === 'rain' ? (heavy ? 64 : 36) : (heavy ? 56 : 30);
  const kids = [];
  for (let i = 0; i < n; i++) {
    const s = h('i');
    // Глибина: далекі — дрібніші, повільніші й блідіші
    const z = Math.random();
    s.style.setProperty('--x', `${(Math.random() * 104 - 2).toFixed(1)}%`);
    s.style.setProperty('--z', z.toFixed(2));
    s.style.setProperty('--d', `${(kind === 'rain' ? 0.55 + (1 - z) * 0.5 : kind === 'snow' ? 7 + (1 - z) * 7 : 40 + i * 14).toFixed(2)}s`);
    s.style.setProperty('--delay', `${(-Math.random() * (kind === 'snow' ? 14 : kind === 'fog' ? 40 : 1.2)).toFixed(2)}s`);
    kids.push(s);
  }
  layer = h('div', { class: `wx-real is-${kind}${heavy ? ' is-heavy' : ''}`, 'aria-hidden': 'true' }, ...kids);
  (document.querySelector('.depth-root') || document.body).append(layer);
}

// Свіжа погода від сервера (boot, повернення в застосунок, «Оформление»): запамʼятати й показати
export function setWx(w) {
  if (w === undefined) return;
  try {
    if (w) localStorage.setItem(KEY, JSON.stringify(w)); else localStorage.removeItem(KEY);
  } catch { /* приватне вікно */ }
  paintWx();
}
export function paintWx() {
  const w = readWx();
  const [, , , kind, heavy] = w ? kindOf(w.code) : [];
  // Справжня погода відома — випадкові «епізоди» дощу й снігу її фону не суперечать їй
  html.classList.toggle('is-wx', !!w);
  build(kind || '', !!heavy);
  document.dispatchEvent(new Event('radovalka:wx'));
}

// «Оформление» → «Погода за окном»: що зараз і де; змінити місто, вимкнути або повернути своє за замовчуванням
export function wxPanel() {
  const line = h('p', { class: 'theme-note' });
  const input = h('input', { type: 'text', class: 'wx-city', placeholder: 'Другой город', maxlength: '80', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Город для погоды' });
  const go = h('button', { type: 'button', class: 'btn wx-go' }, 'Сменить');
  const off = h('button', { type: 'button', class: 'btn btn-ghost wx-off' });
  const paint = () => {
    const w = wxNow();
    line.textContent = w ? `${w.icon} ${w.name || 'Твой город'}: ${w.temp}, ${w.word}. Дождь, снег и туман — на фоне, градусы — в шапке` : 'Погода за окном выключена';
    off.textContent = w ? 'Выключить' : 'Включить снова';
  };
  let busy = false;
  const save = async (body, method = 'POST') => {
    if (busy) return;
    busy = true;
    try {
      const r = await send('wxplace', method, body || {});
      setWx(r.wx);
      paint();
      input.value = '';
      toast(r.wx ? `${wxNow()?.icon || '🌤️'} Погода: ${r.wx.name || 'твой город'}` : 'Погода за окном выключена');
    } catch (e) {
      toast(e?.status === 404 ? 'Такой город не нашёлся' : 'Не получилось — попробуй ещё раз');
    } finally { busy = false; }
  };
  go.addEventListener('click', () => { const q = input.value.trim(); if (q) save({ q }); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  off.addEventListener('click', () => (readWx() ? save({ off: true }) : save(null, 'DELETE')));
  paint();
  return h('div', { class: 'wx-panel' }, h('p', { class: 'about-sub' }, 'Погода за окном'), line,
    h('div', { class: 'wx-row' }, input, go), off,
    h('p', { class: 'wx-credit' }, 'Данные о погоде — ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com')));
}
