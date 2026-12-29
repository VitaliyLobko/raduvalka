// Спільні дрібниці інтерфейсу
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.filter((c) => c != null && c !== false));
  return el;
}

const toastEl = document.getElementById('toast');
let toastTimer;
// act — { label, run }: кнопка в тості (напр. «Вернуть»); такий тост висить довше й приймає натискання
// ms — скільки тримати (довга підказка); без нього — як завжди
export function toast(text, act = null, ms = 0) {
  toastEl.textContent = text;
  // Кілька рядків (прогноз погоди) — не пігулкою, а карткою
  toastEl.classList.toggle('is-multi', String(text).includes('\n'));
  toastEl.classList.toggle('has-act', !!act);
  if (act) {
    toastEl.append(h('button', { type: 'button', class: 'toast-act', onclick: () => { toastEl.classList.remove('is-shown'); act.run(); } }, act.label));
  }
  toastEl.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-shown'), ms || (act ? 7000 : 2400));
}

// Прибрати тост одразу (його текст — лише якщо це він: інший міг уже змінити плашку)
export function hideToast(text = null) {
  if (text && !toastEl.textContent.startsWith(text)) return;
  clearTimeout(toastTimer);
  toastEl.classList.remove('is-shown');
}

export const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Поле дати без системного календаря: readonly (Chrome не відкриває свій), тап — своя шторка (picker.js — лише тоді).
// Значення лишається в самому input, тож його input/change-обробники працюють як раніше
// today: false — без кнопки «Сегодня» (день народження сьогоднішнім не буває)
export function dateField(input, title = input.getAttribute('aria-label') || 'Дата', { today = true } = {}) {
  input.readOnly = true;
  input.classList.add('is-picker');
  const open = async (e) => {
    e.preventDefault();
    const { pickDate } = await import('./picker.js');
    const v = await pickDate({ value: input.value, min: input.min, max: input.max, title, today });
    if (v == null || v === input.value) return;
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  input.addEventListener('click', open);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); });
  return input;
}

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Форматтери дат — один раз на весь застосунок: toLocale…String з параметрами щоразу будує новий, а це дорого на кожен рядок стрічки
const HHMM = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
const DAY_MONTH = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
export const hhmm = (ms) => HHMM.format(ms);
export const dayMonth = (ms) => DAY_MONTH.format(ms);
export const dayMonthYear = (ms) => DAY_MONTH_YEAR.format(ms);
// Коли прийде відкладений лист: «сегодня», «завтра» чи «25 декабря»
export function dayWord(ms) {
  const d = new Date(ms).toDateString();
  const t = new Date();
  if (d === t.toDateString()) return 'сегодня';
  t.setDate(t.getDate() + 1);
  return d === t.toDateString() ? 'завтра' : dayMonth(ms);
}

// Стрічка чипів, що гортається вбік: край, за яким ще щось є, тане — видно, що можна горнути; вибраний чип — у полі зору
export function ribbon(row) {
  row.classList.add('mk-ribbon');
  // Стрілки по краях — і для компʼютера (мишею вбік не погортаєш), і щоб на телефоні було видно, що це стрічка
  const go = (dir) => row.scrollBy({ left: dir * row.clientWidth * 0.7, behavior: reduceMotion ? 'auto' : 'smooth' });
  const back = h('button', { type: 'button', class: 'rib-arrow rib-back', 'aria-label': 'Листать назад', tabindex: '-1', onclick: () => go(-1) }, '‹');
  const next = h('button', { type: 'button', class: 'rib-arrow rib-next', 'aria-label': 'Листать дальше', tabindex: '-1', onclick: () => go(1) }, '›');
  const wrap = h('div', { class: 'rib-wrap' });
  const edges = () => {
    const end = row.scrollWidth - row.clientWidth - row.scrollLeft;
    row.classList.toggle('is-more-start', row.scrollLeft > 4);
    row.classList.toggle('is-more-end', end > 4);
    wrap.classList.toggle('is-more-start', row.scrollLeft > 4);
    wrap.classList.toggle('is-more-end', end > 4);
  };
  // Обгортка для стрілок — щойно стрічка опинилась у документі (ribbon часто кличуть до вставки)
  const mount = (n = 0) => {
    if (!row.parentNode) { if (n < 120) requestAnimationFrame(() => mount(n + 1)); return; }
    if (!row.parentNode.classList?.contains('rib-wrap')) { row.replaceWith(wrap); wrap.append(back, row, next); }
    edges();
  };
  mount();
  row.addEventListener('scroll', edges, { passive: true });
  // Компʼютер: коліщатко миші гортає стрічку вбік, поки є куди; на краю — сторінку як завжди
  row.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const max = row.scrollWidth - row.clientWidth;
    if (max <= 0 || (e.deltaY < 0 && row.scrollLeft <= 0) || (e.deltaY > 0 && row.scrollLeft >= max - 1)) return;
    e.preventDefault();
    row.scrollLeft += e.deltaY;
  }, { passive: false });
  // Компʼютер: потягнути мишею; після перетягування клік по чипу не спрацьовує
  let drag = null;
  row.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: row.scrollLeft, moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    drag.moved = true;
    row.classList.add('is-dragging');
    row.scrollLeft = drag.left - dx;
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) row.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
    setTimeout(() => row.classList.remove('is-dragging'));
    drag = null;
  });
  row.addEventListener('click', (e) => e.target.closest('.mk-chip')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }));
  new ResizeObserver(edges).observe(row);
  // Чипи підмінили (нові варіанти від ШІ) — ширина вмісту інша
  new MutationObserver(() => requestAnimationFrame(edges)).observe(row, { childList: true });
}

// Стріла Стрільця — малюнком, бо символ ♐ телефони показують емодзі
export const SAGITTARIUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5"/><path d="M11 5h8v8"/><path d="M7 11l6 6"/></svg>`;

// Сургучна печатка: оплилий нерівний край, вдавлене кільце відбитка, видавлений знак і відблиск
const BLOB = (() => {
  const r = [45, 47.5, 44, 46.5, 48, 44.5, 46, 47, 43.5, 46.5, 48.5, 45, 44, 47];
  const pts = r.map((v, i) => {
    const a = (i / r.length) * Math.PI * 2;
    return [50 + v * Math.cos(a), 50 + v * Math.sin(a)];
  });
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const f = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  let d = `M${f(mid(pts.at(-1), pts[0]))}`;
  pts.forEach((p, i) => { d += `Q${f(p)} ${f(mid(p, pts[(i + 1) % pts.length]))}`; });
  return `${d}Z`;
})();

// Лінійні значки одного кольору з підписом: меню «＋» (compose.js) і вікно листа (write.js) беруть їх звідси
export const lineIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const LINE_IC = {
  gallery: lineIcon('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4 18 5-5 3.5 3 3-2.5L20 17"/>'),
  gif: lineIcon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.2a2 2 0 1 0 0 3.6h.6v-1.6M13.2 10v4M16 14v-4h2.4M16 12h1.8"/>'),
  later: lineIcon('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.6 1.6M9.5 2.5h5M12 2.5V5"/>'),
  festive: lineIcon('<path d="m4 20 3.5-11 7.5 7.5z"/><path d="M12 6c.6-1.7 2-2.5 3.6-2M16 10.5c1.5-.7 3-.5 4.5.5M14 8l3-3M18 3v1.5M21 7h-1.5"/>'),
  games: lineIcon('<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>'),
  smile: lineIcon('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/>'),
  music: lineIcon('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  text: lineIcon('<path d="m3 18 5-12 5 12M4.8 14h6.4"/><circle cx="17.5" cy="15" r="3"/><path d="M20.5 12v6"/>'),
  eye: lineIcon('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  spark: lineIcon('<path d="m11 4 1.7 4.8 4.8 1.7-4.8 1.7L11 17l-1.7-4.8-4.8-1.7 4.8-1.7zM18.5 15.5v4M16.5 17.5h4"/>'),
  bin: lineIcon('<path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.200 10.500v5.500M13.800 10.500v5.500"/>'),
  down: lineIcon('<path d="m7 10 5 5 5-5"/>'),
  search: lineIcon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'),
  star: lineIcon('<path d="m12 4 2.4 5 5.6.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/>'),
  fire: lineIcon('<path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.700 2.200C10.500 8.500 10.500 5.500 12 3z"/>'),
  link: lineIcon('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.300 1.300M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.300-1.300"/>'),
  camera: lineIcon('<path d="M4 8h3.500L9 5.500h6L16.500 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>'),
  signal: lineIcon('<circle cx="12" cy="12" r="2"/><path d="M8 16a5.7 5.7 0 0 1 0-8M16 8a5.7 5.7 0 0 1 0 8M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14"/>'),
  pin: lineIcon('<path d="M12 21s7-6.5 7-11.5a7 7 0 0 0-14 0C5 14.5 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  mic: lineIcon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  tel: lineIcon('<path d="M6 3.5h3l1.5 4.5-2 1.500a12 12 0 0 0 6 6l1.500-2 4.500 1.500v3a2 2 0 0 1-2 2A15.500 15.500 0 0 1 4 5.500a2 2 0 0 1 2-2z"/>'),
  again: lineIcon('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.300M19.500 3.500v4h-4"/>'),
  env: lineIcon('<rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>'),
  lock: lineIcon('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
};

let sealN = 0;
// glyph — вміст viewBox 0 0 24 24 (лише path), його «вдавлюємо» в центр
export function waxSeal(glyph) {
  const n = (sealN += 1);
  return `<svg class="wax" viewBox="0 0 100 100" aria-hidden="true">
<defs>
<radialGradient id="wx${n}" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="#d77aac"/><stop offset=".45" stop-color="#a8417d"/><stop offset="1" stop-color="#6a2149"/></radialGradient>
<radialGradient id="wi${n}" cx="60%" cy="65%" r="70%"><stop offset="0" stop-color="#a8417d"/><stop offset="1" stop-color="#7d2c5c"/></radialGradient>
</defs>
<path d="${BLOB}" fill="url(#wx${n})"/>
<circle cx="50" cy="50" r="30" fill="url(#wi${n})"/>
<circle cx="50" cy="50" r="30" fill="none" stroke="#5a1b3e" stroke-width="2.4" stroke-opacity=".55"/>
<circle cx="50.8" cy="51.2" r="31.6" fill="none" stroke="#f3bfdc" stroke-width="1.2" stroke-opacity=".45"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(32 32) scale(1.5)">
<g transform="translate(.45 .55)" stroke="#f6c9e1" stroke-opacity=".55" stroke-width="2.2">${glyph}</g>
<g stroke="#521637" stroke-width="2.2">${glyph}</g>
</g>
<ellipse cx="35" cy="27" rx="13" ry="6.5" transform="rotate(-28 35 27)" fill="#fff" fill-opacity=".22"/>
</svg>`;
}

// Підпис під листом другого: свій, якщо його задано на сервері (signs), інакше «Твой/Твоя» і стрілець
export const signLine = (sign, from) => (sign
  ? h('p', { class: 'letter-sign' }, sign)
  : h('p', { class: 'letter-sign', html: `${from} <span class="sign-arrow">${SAGITTARIUS}</span>` }));

// Кишеня великого конверта (лист дня, «Открой, когда…»): бокові й нижній клини
export const ENV_POCKET = `<svg viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden="true"><path class="pocket" d="M0 2 150 106 300 2V200H0z"/><path class="pocket-fold" d="M0 200 130 116M300 200 170 116"/></svg>`;

// «Видеозвонок»: камера (кнопка в шапці «Письма», рядок у чаті, вхідний дзвінок); stroke — currentColor
export const VIDEO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.4 21 7.2v9.6l-5.5-3.2z"/></svg>';
// Трубка (голосовий дзвінок, «Ответить» / «Завершить»): залита — колір від кнопки
export const PHONE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>';
export const SAGITTARIUS_GLYPH = '<path d="M5 19 19 5"/><path d="M11 5h8v8"/><path d="M7 11l6 6"/>';

export const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 19 5"/><path d="M12 5h7v7"/><path d="M4 20l1.5-4.5M4 20l4.5-1.5"/></svg>`;

// Фото на весь екран: тап будь-де, ✕ чи Esc — закрити
export function showPhoto(src, alt = 'Фото') {
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const box = h('div', { class: 'photo-view', role: 'dialog', 'aria-modal': 'true', 'aria-label': alt, onclick: close },
    h('img', { src, alt }),
    h('button', { type: 'button', class: 'photo-view-close', 'aria-label': 'Закрыть' }, '✕'));
  document.addEventListener('keydown', onKey);
  document.body.append(box);
  box.querySelector('button').focus();
}

// Зоряне небо справжніми елементами: кожна зірка мерехтить у своєму ритмі.
// SVG-плиткою у фоні того ж не досягти — однакові зірки сусідніх плиток гаснуть разом.
const STAR = '<svg viewBox="-6 -6 12 12"><path d="M0-6l1.5 4.5L6 0 1.5 1.5 0 6-1.5 1.5-6 0-1.5-1.5z"/></svg>';
const DOT = '<svg viewBox="-6 -6 12 12"><circle r="6"/></svg>';
export function sky(count, seed = 1, cls = '') {
  // Сталий генератор: та сама картка — те саме небо, без стрибків при перемальовуванні
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const box = h('div', { class: `sky ${cls}`.trim(), 'aria-hidden': 'true' });
  for (let i = 0; i < count; i++) {
    const big = rnd() < 0.35;
    const size = big ? 7 + rnd() * 8 : 2 + rnd() * 2.5;
    const star = h('i', { html: big ? STAR : DOT });
    star.style.cssText = `left:${(rnd() * 100).toFixed(2)}%;top:${(rnd() * 100).toFixed(2)}%;`
      + `width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;`
      + `--lo:${(0.1 + rnd() * 0.45).toFixed(2)};animation-duration:${(3 + rnd() * 6).toFixed(2)}s;`
      + `animation-delay:${(-rnd() * 9).toFixed(2)}s`;
    box.append(star);
  }
  return box;
}

// «О Радовалке» групами: підпис групи, під ним картка; рядок — значок, назва (і пояснення дрібно), стрілка
export const aboutGroup = (title, ...kids) => h('section', { class: 'about-group', 'aria-label': title },
  h('h3', { class: 'about-group-title' }, title), h('div', { class: 'about-card' }, ...kids.filter(Boolean)));
export const aboutRowBody = (icon, label, note) => [
  h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, icon),
  h('span', { class: 'about-row-label' }, label, note ? h('small', {}, note) : null),
  h('span', { class: 'about-row-go', 'aria-hidden': 'true' }, '›'),
];
export const aboutRow = (icon, label, note, onclick) => h('button', { type: 'button', class: 'about-row', onclick }, ...aboutRowBody(icon, label, note));
