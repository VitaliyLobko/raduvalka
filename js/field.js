// Вітер у її лаванді: поле малюється поверх картини одним полотном WebGL (js/fieldwork.js) — шейдер гойдає лише квіти (фіолетове),
// стежка стоїть. Хвилі біжать у перспективі, від тапу — порив колом. Без WebGL лишається сама картина
import { h } from './ui.js';
import { calm, rnd } from './nysky.js';

// Поле на картині: ширина й висота картини, обрій, точка сходу рядів, найбільший зсув квітки (px картини)
const TALL = { w: 900, h: 1860, top: 1077, cx: 450, sway: 8, art: 'lavender' };
const WIDE = { w: 1760, h: 990, top: 574, cx: 875, sway: 6, art: 'lavender-wide' };

let cv = null; let send = null; let want = ''; let size = 0; let ran = false;
const pic = () => (innerWidth >= innerHeight ? WIDE : TALL);

// Порив від точки екрана; без неї — десь на полі
export function gust(x, y, power = 1) {
  if (!send || !cv.offsetWidth) return false;
  const r = cv.getBoundingClientRect(); const p = pic();
  const a = x === undefined ? rnd(0.1, 0.4) : (x - r.left) / r.width; const d = y === undefined ? rnd(0.3, 0.6) : (y - r.top) / r.height;
  if (d < 0) return false;
  send('gust', [(a - p.cx / p.w) / (d + 0.05), 0.35 / (d + 0.05), power]);
  return true;
}

// День чи ніч, телефон чи широкий екран — своя картина; поки вантажиться, полотно сховане
function dress() {
  const p = pic(); const url = new URL(`../art/season/${p.art}-${'dark' in document.documentElement.dataset ? 'night' : 'day'}.webp`, import.meta.url).href;
  const w = Math.round(Math.min(p.w, cv.offsetWidth * Math.min(devicePixelRatio, 2)));
  if (url === want && w === size) return;
  if (url !== want) cv.style.opacity = '0';
  want = url; size = w;
  send('dress', { url, p, w, h: Math.round(w * (p.h - p.top) / p.w) });
}
// Порожній url — рушій не завівся чи втратив відеокарту: лишаємо саму картину
const ready = (url) => { if (!url) { send = null; cv.remove(); } else if (url === want) cv.style.opacity = '1'; };

export async function startField(layer, alive) {
  if (cv) return;
  cv = h('canvas', { class: 'field' });
  layer.append(cv);
  if (cv.transferControlToOffscreen && window.Worker) {
    const w = new Worker(new URL('./fieldwork.js', import.meta.url), { type: 'module' });
    const off = cv.transferControlToOffscreen();
    w.onmessage = ({ data }) => ready(data.url);
    w.onerror = () => ready('');
    w.postMessage({ cv: off }, [off]);
    send = (what, v) => w.postMessage({ do: what, v });
  } else {
    const e = (await import('./fieldwork.js')).engine(cv, ready);
    if (!e) { cv.remove(); return; }
    send = (what, v) => e[what](v);
  }
  // Повернулась лаванда, пауза, змінився екран чи день на ніч — двічі на секунду
  setInterval(() => {
    if (!send) return;
    const go = !!cv.offsetWidth && alive() && !calm();
    if (go) dress();
    if (go !== ran) { ran = go; send('run', go); }
  }, 500);
  setInterval(() => { if (ran && Math.random() < 0.6) gust(undefined, undefined, 0.6); }, 12000);
}
