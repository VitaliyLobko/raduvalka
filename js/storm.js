// «⛈️ Злюсь»: поки в когось із двох гроза — на фоні в обох темне небо з хмарами, дощ двома шарами під одним кутом
// (далекий — тонкий і короткий, ближчий — довший і яскравіший), туман знизу. Блискавка раз на 10–25 с у випадковому
// місці: спалах мерехтить (спалах — майже темно — спалах — згасає), інколи видно тонкий розряд; грім — за 1–3 с після
// спалаху (ближче — голосніше). Менше руху чи «спокійний фон» — дощ стоїть, спалах мʼякий, без розряду.
// Під шторкою чи в фоні — без спалахів: їх не видно, а грім із нізвідки лякав би
import { h, reduceMotion } from './ui.js';
import { thunder } from './sound.js';

const BOLT = '<svg viewBox="0 0 90 330" aria-hidden="true"><path d="M52 0 L40 70 L50 72 L30 150 L42 152 L22 230 L30 232 L14 330" fill="none" stroke="#F2F6FF" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M40 70 L24 112 M30 150 L54 196 M22 230 L6 266" fill="none" stroke="#DDE6FF" stroke-width="1.2" stroke-linecap="round" opacity=".8"/></svg>';
// Мерехтіння справжньої блискавки: різкий спалах, провал, другий, слабший третій, згасання
const FLICKER = [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 0.15, offset: 0.14 }, { opacity: 0.9, offset: 0.22 },
  { opacity: 0.1, offset: 0.4 }, { opacity: 0.5, offset: 0.48 }, { opacity: 0 }];
const SOFT = [{ opacity: 0 }, { opacity: 0.35, offset: 0.2 }, { opacity: 0 }];

const html = document.documentElement;
const calm = () => reduceMotion || html.classList.contains('is-still');
const idle = () => document.hidden || html.classList.contains('is-covered');

let sky = null;
let timer = 0;

// Краплі: однакові на кожному відкритті (свій генератор), лише transform — їх веде відеокарта
function drops() {
  let s = 7;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const out = [];
  const add = (n, near) => {
    for (let i = 0; i < n; i += 1) {
      const d = near ? 0.7 + r() * 0.25 : 1.1 + r() * 0.5;
      const el = h('i', { class: `st-drop${near ? ' is-near' : ''}` });
      el.style.cssText = `left:${(r() * 160 - 10).toFixed(1)}%;top:${(r() * 100).toFixed(1)}%;height:${(near ? 30 + r() * 16 : 14 + r() * 10).toFixed(0)}px;`
        + `--o:${(near ? 0.45 + r() * 0.25 : 0.22 + r() * 0.2).toFixed(2)};--d:${d.toFixed(2)}s;--dl:${(-r() * d * 1.4).toFixed(2)}s`;
      out.push(el);
    }
  };
  add(90, false);
  add(36, true);
  return out;
}

function strike() {
  if (!sky || idle()) return;
  const fx = 15 + Math.random() * 70;
  const flash = sky.querySelector('.st-flash');
  flash.style.setProperty('--fx', `${fx.toFixed(0)}%`);
  if (calm()) { flash.animate(SOFT, { duration: 1400, easing: 'ease-out' }); return; }
  flash.animate(FLICKER, { duration: 900, easing: 'linear' });
  if (Math.random() < 0.45) {
    const bolt = sky.querySelector('.st-bolt');
    bolt.style.left = `calc(${fx.toFixed(0)}% - 45px)`;
    bolt.style.transform = Math.random() < 0.5 ? 'scaleX(-1)' : 'none';
    bolt.animate([{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 0.2, offset: 0.14 }, { opacity: 1, offset: 0.22 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], { duration: 900 });
  }
  // Грім: що пізніше, то далі й тихіше
  const late = 1000 + Math.random() * 2000;
  setTimeout(() => { if (sky && !idle()) thunder(1 - (late - 1000) / 2000); }, late);
}

function loop(first = false) {
  clearTimeout(timer);
  timer = setTimeout(() => { strike(); loop(); }, first ? 2500 : 10000 + Math.random() * 15000);
}

// Увімкнути чи прибрати грозу на фоні
export function storm(on) {
  if (!on) {
    clearTimeout(timer);
    sky?.remove();
    sky = null;
    html.classList.remove('is-storm');
    return;
  }
  html.classList.add('is-storm');
  if (sky) return;
  sky = h('div', { class: 'storm-sky', 'aria-hidden': 'true' },
    h('i', { class: 'st-dark' }), h('i', { class: 'st-flash' }), h('i', { class: 'st-clouds' }),
    h('i', { class: 'st-bolt', html: BOLT }), ...drops(), h('i', { class: 'st-mist' }));
  (document.querySelector('.depth-root') || document.body).append(sky);
  loop(true);
}
