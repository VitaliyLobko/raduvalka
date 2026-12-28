// Новий рік в обох: 31.12 у шапці відлік до півночі за Києвом; останню хвилину — «🕯 Загадай желание» (подумки, нікуди
// не пишемо): свічку запалює дотик, за 12 с до півночі — 12 ударів годинника, опівночі в обох одночасно салют і «С Новым годом!»,
// а тоді новорічна печенька. Відкрили застосунок 1.01 до третьої ночі й салюту ще не бачили — так само раз. Лише transform/opacity (WAAPI)
import { h, reduceMotion, toast } from './ui.js';
import { sfx } from './sound.js';
import { maybeCookie, previewCookie, preloadNyWish } from './cookie.js';
import { DATA } from './data.js';
import { get, send } from './api.js';
import { writeDecor } from './depth.js';

const SEEN = 'radovalka:ny-salute';

// «Моё пожелание … на Новый год» (у «Наше», у грудні): до 200 знаків, зашифроване; другий прочитає його в новорічній
// печеньці опівночі 1 січня — з підписом «от него» / «от неё» замість фрази зі списку
export const nyWishMonth = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', month: 'numeric' }).format(new Date())) === 12;
// Недописане в капсулі чи побажанні: лежить у телефоні, доки не збережуть. mark — рік чи день відкриття: торішнє не підставляємо
export const keepDraft = (key) => ({
  get: (mark) => { try { const d = JSON.parse(localStorage.getItem(key) || 'null'); return d?.mark === mark ? d.text : ''; } catch { return ''; } },
  set: (mark, text) => { try { if (text.trim()) localStorage.setItem(key, JSON.stringify({ mark, text })); else localStorage.removeItem(key); } catch { /* приватне вікно */ } },
});
const wishDraft = keepDraft('radovalka:ny-wish-draft');
export async function openNyWish() {
  const her = DATA.side === 'vin';
  const they = her ? 'она' : 'он';
  let mine = '';
  try { mine = (await get('ny-wish'))?.mine || ''; } catch { toast('Не загрузилось — нет связи'); return; }
  // Папірець печеньки: шрифт і облямівка ті самі, що побачить другий. Рядок сам переноситься, Enter — згорнути клавіатуру
  const field = h('textarea', {
    class: 'ny-wish-field', rows: 2, maxlength: 200, enterkeyhint: 'done', placeholder: 'Пусть этот год соберёт нас за одним столом…',
    'aria-label': `Пожелание ${her ? 'ей' : 'ему'} на Новый год, до 200 знаков`,
    oninput: () => grow(), onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); field.blur(); } },
  });
  const left = h('span', { class: 'ny-slip-left' });
  const text = () => field.value.replace(/\s+/g, ' ').trim();
  function grow() {
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
    left.textContent = field.value.length >= 150 ? `${field.value.length} из 200` : '';
  }
  const year = kyiv()[3];
  field.value = wishDraft.get(year) || mine;
  field.addEventListener('input', () => wishDraft.set(year, text() === mine ? '' : field.value));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = (saved = false) => {
    document.removeEventListener('keydown', onKey);
    box.remove();
    backdrop.remove();
    if (saved !== true && wishDraft.get(year)) toast('Черновик сохранён — допишешь, когда захочешь');
  };
  const save = async (words) => {
    try {
      await send('ny-wish', 'PUT', { text: words });
      wishDraft.set(year, '');
      toast(words ? `Сохранено — откроется у ${her ? 'неё' : 'него'} 1 января 🎄` : 'Убрано — будет фраза из списка');
      close(true);
    } catch { toast('Не сохранилось — нет связи'); }
  };
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const box = h('div', { class: 'sheet sheet-full sheet-maker sheet-write sheet-nywish', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Пожелание на Новый год' },
    writeDecor(),
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'write-head' }, h('h2', {}, `Пожелание ${her ? 'ей' : 'ему'}`),
        h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕')),
      h('div', { class: 'ny-stage' },
        h('span', { class: 'ny-stage-cookie', 'aria-hidden': 'true' }, '🥠'),
        h('label', { class: 'ny-slip' }, field, h('span', { class: 'ny-slip-foot' }, left, h('span', { class: 'ny-slip-from' }, `— ${her ? 'от него' : 'от неё'}`))),
        h('p', { class: 'ny-stage-hint' }, `Так ${they} увидит это в полночь, когда разломит новогоднюю печеньку`)),
      h('div', { class: 'cap-acts' },
        mine ? h('button', { type: 'button', class: 'btn', onclick: () => save('') }, 'Убрать') : null,
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => { if (!text() && !mine) field.focus(); else save(text()); } }, mine ? 'Сохранить' : 'Спрятать в печеньку'))));
  document.body.append(backdrop, box);
  document.addEventListener('keydown', onKey);
  grow();
  // Шрифт міг догрузитись пізніше — рядки перенесуться інакше
  document.fonts?.ready.then(() => { if (field.isConnected) grow(); });
}
// «⏳ Капсула времени» (js/capsule.js): рядок у «Наше» — у вікно запису (25.12–1.01) завжди, поза ним — якщо в капсулі
// щось лежить (знаємо з минулого відкриття капсули)
const CAPSULE = 'radovalka:capsule';
export function capsuleOpenNow() {
  const md = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date()).slice(5);
  return md >= '12-25' || md === '01-01';
}
export function capsuleRemember(data) {
  try { localStorage.setItem(CAPSULE, data.mine.length || data.theirs.length ? '1' : '0'); } catch { /* приватне вікно */ }
}
export const capsuleRow = () => { try { return capsuleOpenNow() || localStorage.getItem(CAPSULE) === '1'; } catch { return capsuleOpenNow(); } };
// «📊 Наш <рік>» (js/recap.js): вікно показу — 31.12 і до 14.01 включно (за Києвом); рік — той, що закінчується
export const recapYear = (now = new Date()) => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(now); return Number(d.slice(0, 4)) - (d.slice(5, 7) === '01' ? 1 : 0); };
export function recapOpenNow(now = new Date()) {
  const md = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(now).slice(5);
  return md === '12-31' || (md.startsWith('01-') && md <= '01-14');
}
export const RECAP_SEEN = 'radovalka:recap-seen';
// 31.12 перший захід (до 23:00 — далі вже новорічна ніч) — показати самому, раз на рік на цьому телефоні
export function recapDue(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).reduce((o, x) => ({ ...o, [x.type]: x.value }), {});
  if (`${p.month}-${p.day}` !== '12-31' || Number(p.hour) >= 23) return false;
  try { return localStorage.getItem(RECAP_SEEN) !== p.year; } catch { return false; }
}

const COLORS = ['#FFD24A', '#FF5C7A', '#5CD6A0', '#6FA8FF', '#C98BFF', '#FFFFFF', '#FF9A3C'];
// Дата й час за Києвом: [місяць, день, секунд від півночі, рік]
function kyiv() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kyiv', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date()).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return [p.month, p.day, p.hour * 3600 + p.minute * 60 + p.second, p.year];
}
const seen = (y) => { try { return localStorage.getItem(SEEN) === String(y); } catch { return false; } };
const markSeen = (y) => { try { localStorage.setItem(SEEN, String(y)); } catch { /* приватне вікно */ } };

let timer = 0;
let row = null;
// Опівночі: салют, тоді новорічна печенька. Раз на рік — і з екрана бажання, і з відліку, хто перший
function midnight(y) {
  if (seen(y)) return;
  markSeen(y);
  // Незакрита денна печенька не має заступити новорічну
  document.querySelector('.cookie-layer')?.remove();
  salute(() => thenCookie(() => maybeCookie({ now: true }), null));
}
// Новорічна ніч (31.12 з 22:00 до 3:00): «Карта дня» сама не вискакує — не затуляє ялинку й салют, чекає в чаті
export function nyNight() {
  const [m, d, sec] = kyiv();
  return (m === 12 && d === 31 && sec >= 22 * 3600) || (m === 1 && d === 1 && sec < 3 * 3600);
}
export function checkNewYear() {
  const [m, d, sec, y] = kyiv();
  if (m === 1 && d === 1 && sec < 3 * 3600) midnight(y);
  if (m !== 12 || d !== 31) { row?.remove(); row = null; return; }
  if (!row) {
    row = h('p', { class: 'ny-count', role: 'status' });
    document.querySelector('.top')?.append(row);
  }
  const left = 24 * 3600 - sec;
  const hh = Math.floor(left / 3600);
  const mm = Math.floor((left % 3600) / 60);
  row.textContent = hh ? `🎄 До Нового года ${hh} ч ${mm} мин` : mm ? `🎄 До Нового года ${mm} мин` : `🎄 До Нового года ${left} с…`;
  // Межа секунди за Києвом та сама, що й за UTC (пояс — цілі години), тож північ — рівно через left с від початку цієї секунди
  if (left <= 60 && !wishShut) { const now = Date.now(); openWish(now - (now % 1000) + left * 1000, () => midnight(y + 1)); }
  clearTimeout(timer);
  // Останню хвилину — щосекунди, інакше раз на півхвилини; опівночі цей самий виклик запустить салют
  timer = setTimeout(checkNewYear, left <= 60 ? 1000 : 30000);
}

// Пробний Новий рік для нього в «Отладке»: 10 секунд відліку, новорічна печенька, салют (нікуди не шле).
// look — 'light' / 'dark': на час проби його телефон бере її вигляд (її тло з ялинкою, її кольори), потім повертає свій;
// wish — його побажання їй: у пробній печеньці так, як вона побачить
export function previewNewYear({ look = null, wish = null } = {}) {
  const back = look ? herLook(look) : null;
  // 20 с: 8 с — запалити свічку, далі 12 ударів
  openWish(Date.now() + 20000, () => salute(() => thenCookie(() => previewCookie('ny', look ? wish : null, 'от него'), back)), { preview: true, onShut: back });
}

// Остання хвилина року: свічка, відлік і 12 ударів. Бажання — подумки, тож ні поля, ні запису. end — північ (мс),
// onEnd — що опівночі. ✕ — закрити (цього року вже не відкривається; салют опівночі однаково буде)
let wishBox = null;
let wishShut = false;
function openWish(end, onEnd, { preview = false, onShut = null } = {}) {
  if (wishBox) return;
  if (!preview) preloadNyWish(end);
  const time = h('p', { class: 'ny-make-time', role: 'timer' });
  const candle = h('button', { type: 'button', class: 'ny-candle', 'aria-label': 'Зажечь свечу' },
    h('span', { class: 'ny-halo' }), h('span', { class: 'ny-flame' }), h('span', { class: 'ny-wax' }));
  const hint = h('p', { class: 'ny-make-hint' }, 'Коснись свечи, чтобы зажечь');
  const dots = Array.from({ length: 12 }, () => h('i'));
  const timers = [];
  let clock = 0;
  const shut = (byUser) => {
    timers.forEach(clearTimeout);
    clearInterval(clock);
    document.removeEventListener('keydown', onKey);
    box.remove();
    wishBox = null;
    if (byUser) { if (preview) onShut?.(); else wishShut = true; }
  };
  const onKey = (e) => { if (e.key === 'Escape') shut(true); };
  const box = h('div', { class: 'ny-make', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Загадай желание', tabindex: '-1' },
    h('button', { type: 'button', class: 'sheet-close ny-make-close', 'aria-label': 'Закрыть', onclick: () => shut(true) }, '✕'),
    time, candle,
    h('h2', { class: 'ny-make-title' }, 'Загадай желание'),
    hint,
    h('p', { class: 'ny-strikes', 'aria-hidden': 'true' }, ...dots));
  // Дотик до свічки ще й дозволяє звук (браузер грає лише після дотику); не торкнулись — загориться сама з першим ударом
  const light = () => {
    if (box.classList.contains('is-lit')) return;
    box.classList.add('is-lit');
    candle.setAttribute('aria-label', 'Свеча горит');
    hint.textContent = 'Про себя — и никому не говори 🤫';
  };
  candle.addEventListener('click', light);
  const show = () => {
    const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  show();
  clock = setInterval(show, 250);
  // Удари — о 23:59:48 … 23:59:59; ті, що вже минули (відкрили пізно), — просто горять, без звуку
  for (let k = 0; k < 12; k += 1) {
    const at = end - (12 - k) * 1000;
    if (at < Date.now() - 300) { dots[k].classList.add('is-on'); continue; }
    timers.push(setTimeout(() => { light(); dots[k].classList.add('is-on'); sfx('chime'); }, at - Date.now()));
  }
  timers.push(setTimeout(() => { shut(false); onEnd(); }, Math.max(0, end - Date.now())));
  wishBox = box;
  document.body.append(box);
  document.addEventListener('keydown', onKey);
  box.focus();
}

// Новорічна печенька (1 січня вона завжди новорічна — cookie.js) — після салюту; after — коли її закрили чи відправили.
// Печеньки немає (уже була сьогодні, або поверх шторка) — after одразу. Печенька може чекати мережу (побажання другого)
async function thenCookie(open, after) {
  await open();
  const layer = document.querySelector('.cookie-layer');
  if (!layer) { after?.(); return; }
  new MutationObserver((_, ob) => { if (!layer.isConnected) { ob.disconnect(); after?.(); } }).observe(document.body, { childList: true });
}

// Її вигляд на його телефоні на час проби: її половина тла, Новий рік, світла чи нічна. Повертає «як було»
function herLook(look) {
  const root = document.documentElement;
  const was = { side: root.dataset.side, dark: root.hasAttribute('data-dark'), cls: root.className };
  root.dataset.side = 'vona';
  root.toggleAttribute('data-dark', look === 'dark');
  root.classList.remove('is-aurora', 'is-milky', 'is-summer', 'is-lavender', 'is-autumn', 'is-spring', 'is-love', 'is-bday', 'is-raining', 'is-rain-end');
  root.classList.add('is-winter', 'is-newyear');
  return () => { root.dataset.side = was.side; root.toggleAttribute('data-dark', was.dark); root.className = was.cls; };
}

// Салют: ракети злітають знизу й розсипаються кулями іскор, що осідають; посередині — напис
export function salute(after) {
  document.querySelector('.ny-salute')?.remove();
  const box = h('div', { class: 'ny-salute', 'aria-hidden': 'true' });
  const text = h('p', { class: 'ny-text', role: 'status' }, 'С Новым годом!');
  // Тло на час салюту темнішає — іскри й напис видно на будь-якому екрані
  const veil = h('span', { class: 'ny-veil' });
  box.append(veil);
  veil.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], { duration: 7000, fill: 'both' });
  document.body.append(box, text);
  text.animate([{ opacity: 0, transform: 'translate(-50%, -50%) scale(.6)' }, { opacity: 1, offset: 0.12, transform: 'translate(-50%, -50%) scale(1.06)' },
    { opacity: 1, offset: 0.2, transform: 'translate(-50%, -50%) scale(1)' }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.04)' }],
  { duration: 7000, fill: 'both', easing: 'ease-out' });
  setTimeout(() => { box.remove(); text.remove(); after?.(); }, 7400);
  sfx('reveal');
  if (reduceMotion) return;
  const W = innerWidth;
  const H = innerHeight;
  const tr = (x, y, s = 1) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s})`;
  for (let k = 0; k < 9; k += 1) {
    const x = W * (0.15 + Math.random() * 0.7);
    const y = H * (0.12 + Math.random() * 0.34);
    const t0 = k * 520 + Math.random() * 220;
    const c = COLORS[k % COLORS.length];
    const rise = 650;
    const rocket = h('span', { class: 'ny-rocket' });
    rocket.style.setProperty('--c', c);
    box.append(rocket);
    rocket.animate([{ opacity: 0, transform: tr(x, H + 10) }, { opacity: 1, offset: 0.1 }, { opacity: 1, transform: tr(x, y), offset: 0.95 }, { opacity: 0, transform: tr(x, y) }],
      { duration: rise, delay: t0, fill: 'both', easing: 'cubic-bezier(.3,.6,.4,1)' });
    const N = 26;
    for (let i = 0; i < N; i += 1) {
      const a = (i / N) * Math.PI * 2 + Math.random() * 0.2;
      const r = 75 + Math.random() * 50;
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r;
      const p = h('span', { class: 'ny-spark' });
      p.style.setProperty('--c', i % 4 ? c : '#FFFFFF');
      box.append(p);
      p.animate([{ opacity: 0, transform: tr(x, y, 0.4) }, { opacity: 1, offset: 0.08, transform: tr(x + dx * 0.3, y + dy * 0.3, 1) },
        { opacity: 1, offset: 0.55, transform: tr(x + dx, y + dy, 0.9) }, { opacity: 0, transform: tr(x + dx * 1.05, y + dy + 46, 0.4) }],
      { duration: 1500, delay: t0 + rise, fill: 'both', easing: 'cubic-bezier(.15,.7,.35,1)' });
    }
  }
}
