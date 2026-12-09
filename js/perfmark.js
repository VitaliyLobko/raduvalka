// Замір запуску на цьому телефоні для «⚙️ Техническое»: скільки до екрана й до чату, скільки з цього — код, стилі з
// розкладкою, довгі задачі. Нікуди не шлеться — лише localStorage цього телефона, останні 6 запусків
import { VERSION } from './version.js';

const KEY = 'radovalka:perf';
const KEEP = 6;
const AFTER = 3000; // ще 3 с після чату — догружається решта
const marks = {};
let paused = 0;
let hidden = document.visibilityState !== 'visible';
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') hidden = true; });

// Кадри, що тривали довше 50 мс (long-animation-frame, Chrome 123+): буфер браузера тримає їх від самого початку
const frames = [];
const tasks = [];
try { new PerformanceObserver((l) => frames.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true }); } catch { /* старий браузер */ }
try { new PerformanceObserver((l) => tasks.push(...l.getEntries())).observe({ type: 'longtask', buffered: true }); } catch { /* старий браузер */ }

const paint = () => new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok, 0)); });
export const perfMark = async (k) => { await paint(); marks[k] ??= performance.now() - paused; };
// Мітка без очікування кадру: «код готовий» — app.js дійшов до запиту boot (усі статичні модулі вже виконані)
// raw — справжній час (для порівняння з завантаженими файлами), без відрахування PIN, що буде вже після
const raw = {};
export const perfAt = (k) => { raw[k] ??= performance.now(); marks[k] ??= raw[k] - paused; };
// Час, коли запуск чекав людину (замок PIN), — не рахуємо
export const perfPause = (ms) => { paused += ms; };

export function perfLast() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}

// Від старту застосунку: дочекатися першого запису чату (до 2 хв — разом із замком PIN), ще 3 с — і зберегти.
// Перевірка раз на 50 мс — дешевше, ніж щокадру, і точності для замірів у секундах досить
let watching = false;
export function perfWatch() {
  if (watching) return;
  watching = true;
  const look = () => {
    if (document.querySelector('.feed-list > *')) { perfMark('chat').then(() => setTimeout(save, AFTER)); return; }
    if (performance.now() < 120000) setTimeout(look, 50);
  };
  look();
}

// Скільки js-файлів і КБ телефон завантажив до готовності коду
function codeAt() {
  if (!marks.code) return {};
  const js = performance.getEntriesByType('resource').filter((e) => /\/js\/[\w.-]+\.js/.test(e.name) && e.responseEnd <= raw.code);
  return { code: Math.round(marks.code), files: js.length, kb: Math.round(js.reduce((s, e) => s + (e.decodedBodySize || 0), 0) / 1024) };
}

function save() {
  if (hidden || !marks.chat) return;
  const end = marks.chat + paused + AFTER;
  const nav = performance.getEntriesByType('navigation')[0];
  const inRange = (e) => e.startTime < end;
  let js = 0;
  let layout = 0;
  for (const f of frames.filter(inRange)) {
    js += (f.scripts || []).reduce((s, x) => s + x.duration, 0);
    if (f.styleAndLayoutStart) layout += f.startTime + f.duration - f.styleAndLayoutStart;
  }
  const long = tasks.filter(inRange);
  // Запит boot по частинах: коли пішов (до того — завантаження коду), зʼєднання, сервер (Server-Timing), мережа, прийом.
  // Подробиці лише з timing-allow-origin від воркера; без нього requestStart = 0 — лишаються «пішов» і «прийшов»
  const b = performance.getEntriesByType('resource').find((e) => e.name.includes('/api/boot'));
  const net = b ? {
    sent: Math.round(b.startTime),
    got: Math.round(b.responseEnd),
    ...(b.requestStart ? {
      conn: Math.round(Math.max(0, (b.connectEnd || b.startTime) - b.startTime)),
      wait: Math.round(b.responseStart - b.requestStart),
      down: Math.round(b.responseEnd - b.responseStart),
      srv: Math.round(b.serverTiming?.find((t) => t.name === 'w')?.duration ?? -1),
    } : {}),
  } : null;
  const row = {
    at: Date.now(), v: VERSION, kind: nav?.type || '', cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0,
    dcl: Math.round(nav?.domContentLoadedEventEnd || 0), boot: Math.round(marks.boot || 0), screen: Math.round(marks.screen || 0),
    chat: Math.round(marks.chat), loaf: frames.length > 0, js: Math.round(js), layout: Math.round(layout),
    ...codeAt(),
    // Розклад «Отрисовки» (0.7.196): дані прийшли → улюбленці готові → почали малювати → екран
    data: Math.round(marks.data || 0), pets: Math.round(marks.pets || 0), draw: Math.round(marks.draw || 0),
    longN: long.length, longMs: Math.round(long.reduce((s, t) => s + t.duration, 0)), wait: Math.round(paused), net,
  };
  try { localStorage.setItem(KEY, JSON.stringify([row, ...perfLast()].slice(0, KEEP))); } catch { /* приватне вікно */ }
}
