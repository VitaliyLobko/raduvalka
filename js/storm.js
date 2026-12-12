// «⛈️ Злюсь»: поки в когось із двох гроза — на фоні в обох темне небо з хмарами, дощ двома шарами під одним кутом
// (далекий — тонкий і короткий, ближчий — довший і яскравіший), туман знизу. Блискавка раз на 10–25 с у випадковому
// місці: світлішає все небо, найяскравіше — хмари над місцем удару, і мерехтить 2–4 спалахами щоразу по-своєму;
// здебільшого видно й сам розряд — щоразу нової форми, з відгалуженнями. Грому нема (вона боїться) — лише тихий дощ
// (sound.js rainSound): зі звуками Радовалки й поки застосунок на екрані.
// Менше руху чи «спокійний фон» — дощ стоїть, спалах мʼякий, без розряду. Під шторкою чи в фоні — без спалахів
import { h, reduceMotion } from './ui.js';
import { rainSound } from './sound.js';

const SOFT = [{ opacity: 0 }, { opacity: 0.35, offset: 0.2 }, { opacity: 0 }];

const html = document.documentElement;
const calm = () => reduceMotion || html.classList.contains('is-still');
const idle = () => document.hidden || html.classList.contains('is-covered');
const rnd = (a, b) => a + Math.random() * (b - a);

let sky = null;
let timer = 0;
let rainTimer = 0;
// Дощ слухає, чи є гроза; перевірка раз на 2 с ловить перший дотик (до нього браузер звуку не дає) і вимикач звуків
const rainSync = () => rainSound(!!sky);
document.addEventListener('visibilitychange', rainSync);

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

// Мерехтіння: перший спалах найяскравіший, далі 1–3 слабші з провалами між ними, потім згасає післясвітінням
function flicker() {
  const n = 2 + Math.floor(Math.random() * 3);
  const f = [{ opacity: 0, offset: 0 }];
  let t = 0.04;
  for (let i = 0; i < n; i += 1) {
    f.push({ opacity: i ? rnd(0.45, 0.95) : 1, offset: t });
    t += rnd(0.06, 0.12);
    if (i < n - 1) {
      f.push({ opacity: rnd(0.05, 0.2), offset: t });
      t += rnd(0.05, 0.12);
    }
  }
  f.push({ opacity: 0, offset: Math.min(0.98, t + 0.25) }, { opacity: 0, offset: 1 });
  return f;
}
const scaled = (f, k) => f.map((x) => ({ ...x, opacity: x.opacity * k }));

// Розряд: ламана згори донизу з дрібними зламами й 1–3 відгалуженнями; ширина 100, висота — h
function boltSvg(hgt) {
  const main = [[50, 0]];
  let x = 50;
  let y = 0;
  while (y < hgt) {
    y = Math.min(hgt, y + rnd(12, 26));
    x = Math.max(8, Math.min(92, x + rnd(-13, 13)));
    main.push([x, y]);
  }
  const line = (pts) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ');
  const branches = [];
  const k = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < k; i += 1) {
    const from = main[2 + Math.floor(Math.random() * Math.max(1, main.length - 5))];
    if (!from) continue;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const pts = [from];
    let [bx, by] = from;
    for (let j = 0, n = 3 + Math.floor(Math.random() * 4); j < n; j += 1) {
      by += rnd(8, 18);
      bx = Math.max(2, Math.min(98, bx + dir * rnd(3, 11)));
      pts.push([bx, by]);
    }
    branches.push(line(pts));
  }
  const m = line(main);
  return `<svg viewBox="0 0 100 ${hgt.toFixed(0)}" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="${m}" stroke="rgba(170,190,255,.45)" stroke-width="7"/>`
    + branches.map((d) => `<path d="${d}" stroke="#DDE6FF" stroke-width="1.2" opacity=".75"/>`).join('')
    + `<path d="${m}" stroke="#F6F8FF" stroke-width="2.2"/></svg>`;
}

function strike() {
  if (!sky || idle()) return;
  const fx = rnd(15, 85);
  const wash = sky.querySelector('.st-flash');
  const glow = sky.querySelector('.st-glow');
  sky.style.setProperty('--fx', `${fx.toFixed(0)}%`);
  if (calm()) { wash.animate(SOFT, { duration: 1400, easing: 'ease-out' }); return; }
  const f = flicker();
  const dur = rnd(750, 1100);
  wash.animate(scaled(f, 0.6), { duration: dur });
  glow.animate(f, { duration: dur });
  // Розряд — у двох випадках із трьох (решта — блискавка за хмарами: світлішає лише небо)
  if (Math.random() < 0.67) {
    const bolt = sky.querySelector('.st-bolt');
    const hgt = innerHeight * rnd(0.38, 0.62);
    bolt.innerHTML = boltSvg(hgt);
    bolt.style.height = `${hgt.toFixed(0)}px`;
    bolt.style.left = `calc(${fx.toFixed(0)}% - 50px)`;
    bolt.animate(f, { duration: dur });
  }
}

function loop(first = false) {
  clearTimeout(timer);
  timer = setTimeout(() => { strike(); loop(); }, first ? 2500 : 10000 + Math.random() * 15000);
}

// Для «Отладки» й тестів: блискавка зараз
export const stormStrike = () => strike();

// Увімкнути чи прибрати грозу на фоні
export function storm(on) {
  if (!on) {
    clearTimeout(timer);
    clearInterval(rainTimer);
    rainSound(false);
    // Тучі розходяться: небо гасне за 2,5 с (без руху — одразу)
    const old = sky;
    sky = null;
    html.classList.remove('is-storm');
    if (old && !reduceMotion) old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2500, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
    else old?.remove();
    return;
  }
  html.classList.add('is-storm');
  if (sky) return;
  sky = h('div', { class: 'storm-sky', 'aria-hidden': 'true' },
    h('i', { class: 'st-dark' }), h('i', { class: 'st-flash' }), h('i', { class: 'st-clouds' }), h('i', { class: 'st-clouds2' }), h('i', { class: 'st-glow' }),
    h('i', { class: 'st-bolt' }), ...drops(), h('i', { class: 'st-mist' }));
  (document.querySelector('.depth-root') || document.body).append(sky);
  loop(true);
  rainSync();
  rainTimer = setInterval(rainSync, 2000);
}

// Веселка після грози — до кінця дня в обох: сім дуг угорі неба, низ розчиняється; зʼявляється поволі, поки розходяться тучі
const BOW = ['#FF5E5E', '#FF9F43', '#FFD84D', '#6BD66B', '#4DB7FF', '#5A6CFF', '#A66BFF'];
let bow = null;
export function rainbow(on) {
  if (!on) { bow?.remove(); bow = null; return; }
  if (bow) return;
  const arcs = BOW.map((c, i) => {
    const r = 48 - i * 1.7;
    return `<path d="M${(50 - r).toFixed(1)} 64A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(50 + r).toFixed(1)} 64" stroke="${c}"/>`;
  }).join('');
  bow = h('div', { class: 'rainbow-sky', 'aria-hidden': 'true',
    html: `<svg viewBox="0 0 100 64" preserveAspectRatio="xMidYMax meet" fill="none" stroke-width="1.8">${arcs}</svg>` });
  (document.querySelector('.depth-root') || document.body).append(bow);
  if (!reduceMotion) bow.firstChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 4000, delay: 800, easing: 'ease-out', fill: 'backwards' });
}
