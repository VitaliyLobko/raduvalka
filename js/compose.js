// Рядок «Написать…» під перепискою, як у месенджері: ＋ зліва, поле, справа 🎤 (порожньо) або ➤.
// 🎤: тап — диктовка текстом, утримання — голосове (voicemsg.js).
// Над ним, поки пишеш, — хто понесе, коли (зараз / на утро) і «✨ Помочь»; над ними — цитата, якщо це відповідь.
// «＋» — фото, гифка, спор і особливі листи (у конверт, до дати, велике вікно). Рядок один на весь запуск:
// вкладка перемальовується, а набране, цитата й фокус лишаються
import { sfx } from './sound.js';
import { DATA } from './data.js';
import { deliver } from './outbox.js';
import { petName, petFor, petFace } from './icons.js';
import { h, toast, hideToast, ARROW, hhmm, dayWord as dayName } from './ui.js';
import { send, placeOn } from './api.js';
import { openPlace } from './place.js';
import { composeMeme, composeGif, sendSticker, sendPhotos } from './memes.js';
import { openGifs } from './maker.js';
import { openGames } from './games.js';
import { mediaPeek } from './medialink.js';
import { openWrite, draft, nextMorning, QUEUED, sentToast } from './write.js';
import { listen, canDictate, MIC } from './voice.js';
import { holdToRecord, canRecord, hintOnce } from './voicemsg.js';
import { fmtKit } from './fmt.js';

const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const CARET = '<svg class="cbar-caret" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';
const SMILE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/></svg>';
const KEYS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M8 14h8" stroke-width="2.2"/></svg>';
const MAX_H = 132;
// Значки «＋»: лінійні, одного кольору з підписом (як вкладки в Арсеналі)
const line = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const PLUS_IC = {
  gallery: line('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4 18 5-5 3.5 3 3-2.5L20 17"/>'),
  camera: line('<path d="M4 8h3l1.6-2.4h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>'),
  circle: line('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>'),
  gif: line('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.2a2 2 0 1 0 0 3.6h.6v-1.6M13.2 10v4M16 14v-4h2.4M16 12h1.8"/>'),
  file: line('<path d="m20 11.5-7.8 7.8a5 5 0 0 1-7-7L13 4.5a3.3 3.3 0 0 1 4.7 4.7l-7.8 7.7a1.7 1.7 0 0 1-2.3-2.3l7.1-7.1"/>'),
  later: line('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.6 1.6M9.5 2.5h5M12 2.5V5"/>'),
  envelope: line('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>'),
  festive: line('<path d="m4 20 3.5-11 7.5 7.5z"/><path d="M12 6c.6-1.7 2-2.5 3.6-2M16 10.5c1.5-.7 3-.5 4.5.5M14 8l3-3M18 3v1.5M21 7h-1.5"/>'),
  place: line('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
  games: line('<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>'),
};
// Що натискали останнім у «＋» — ця клітинка підсвічена: звичне — одразу під пальцем
const PLUS_LAST = 'radovalka:plus-last';
const plusLast = () => { try { return localStorage.getItem(PLUS_LAST) || 'gallery'; } catch { return 'gallery'; } };
const markPlus = (k) => { try { localStorage.setItem(PLUS_LAST, k); } catch { /* приватне вікно */ } };
const FILE_ACCEPT = 'application/*,text/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.rtf,.txt,.csv,.zip,.rar,.7z';

let ui = null;
// Android: системне «Назад» ховає клавіатуру, а поле лишається у фокусі (blur не приходить) — вкладки знизу так і
// лишались схованими. Вікно знову на повну висоту (interactive-widget=resizes-content) — клавіатури нема, знімаємо фокус
let tallest = innerHeight;
let shrunk = false;
addEventListener('resize', () => {
  // Межа висоти поля залежить від вікна: клавіатура вискочила чи сховалась — перерахувати
  if (ui) grow();
  if (!document.body.classList.contains('is-typing')) { tallest = innerHeight; shrunk = false; return; }
  if (innerHeight < tallest * 0.8) shrunk = true;
  else if (shrunk && innerHeight > tallest * 0.9) { shrunk = false; ui?.area?.blur(); }
});
// 'now' | 'morning' (о 8:00) | 'time' (свій час — atTime); «на утро» і свій час ідуть на сервер одним видом: kind 'morning' з at.
// Святковий лист — лише з плитки «Праздник» у ＋, у великому вікні
let when = 'now';
let atTime = 0;
let pet = null;
// Вибрали кур'єра самі — він і носить далі; не вибирали — після кожного листа новий випадковий
let petPicked = false;
let reply = null;
// Правка свого листа (composeEdit): { id, was — старий текст, kept — що було в рядку до правки (повернеться після) }
let editing = null;
// Чернетка відповіді: на що відповідаєш і що вже набрано — переживає закриття застосунку (sent не зберегти — він функція,
// а лист і так позначено прочитаним, коли почали відповідати)
const REPLY_DRAFT = 'radovalka:reply-draft';
const replyDraft = {
  get: () => { try { return JSON.parse(localStorage.getItem(REPLY_DRAFT) || 'null'); } catch { return null; } },
  set: (r, text) => { try { localStorage.setItem(REPLY_DRAFT, JSON.stringify({ quote: r.quote, on: r.on, text })); } catch { /* приватне вікно */ } },
  clear: () => { try { localStorage.removeItem(REPLY_DRAFT); } catch { /* приватне вікно */ } },
};
// Єдине місце, де міняється відповідь: чернетка відповіді — разом із нею
function setReply(r) {
  reply = r;
  if (r) replyDraft.set(r, ui?.area.value || '');
  else replyDraft.clear();
}
let picking = false;
let plus = null;
// Панель смайлів (на місці клавіатури) і де стояла каретка, коли клавіатура сховалась
let emo = null;
let caret = null;
// Ряд оформлення (js/fmt.js): fmt — відкритий; fmtAuto — відкрився сам від виділення (зникне з ним)
let fmt = false;
let fmtAuto = false;

// Кнопки над полем не забирають фокус: клавіатура не ховається, рядок не стрибає
const keep = { onmousedown: (e) => e.preventDefault() };

// Хто понесе наступний лист: щоразу випадковий улюбленець (у чаті різні мордочки й пози); вибрати свого — як і раніше
function anyPet() {
  const pets = Object.keys(DATA.mascots);
  return pets[Math.floor(Math.random() * pets.length)] || petFor('push');
}

function build() {
  pet = anyPet();
  const area = h('textarea', {
    class: 'cbar-text', rows: '1', enterkeyhint: 'enter', placeholder: 'Написать…', 'aria-label': 'Текст письма',
  });
  area.value = draft.get();
  // Відповідь лишилась недописаною (закрили застосунок) — цитата й текст на місці
  const rd = replyDraft.get();
  if (rd?.quote) { reply = { quote: rd.quote, on: rd.on }; area.value = rd.text || ''; }
  const act = h('button', { type: 'button', class: 'cbar-act', ...keep });
  const plusBtn = h('button', { type: 'button', class: 'cbar-plus-btn', 'aria-expanded': 'false', ...keep, onclick: () => (plus ? closePlus() : openPlus()) });
  const quote = h('div', { class: 'cbar-quote', hidden: true },
    h('span', { class: 'cbar-quote-label' }, 'Отвечаешь на'),
    h('span', { class: 'cbar-quote-text' }),
    // Передумав відповідати — набране лишається, уже як звичайний лист (і його чернетка)
    h('button', { type: 'button', class: 'cbar-quote-x', 'aria-label': 'Не отвечать', html: CROSS, ...keep, onclick: () => { if (editing) { endEdit(); return; } setReply(null); draft.set(ui.area.value); paint(); } }));
  const pets = Object.keys(DATA.mascots);
  // Питомець: свайп по чипу — сусідній одразу, тап — ряд мордочок
  let swiped = false;
  let x0 = null;
  const petBtn = h('button', {
    type: 'button', class: 'cbar-chip cbar-pet', 'aria-expanded': 'false', title: 'Свайп — сменить', ...keep,
    onclick: () => { if (swiped) { swiped = false; return; } picking = !picking; paint(); },
  });
  petBtn.addEventListener('pointerdown', (e) => {
    x0 = e.clientX;
    swiped = false;
    try { petBtn.setPointerCapture(e.pointerId); } catch { /* палець уже відпущено */ }
  });
  petBtn.addEventListener('pointermove', (e) => {
    if (x0 === null || swiped || Math.abs(e.clientX - x0) < 28) return;
    swiped = true;
    stepPet(pets, e.clientX < x0 ? 1 : -1);
  });
  const lift = () => { x0 = null; };
  petBtn.addEventListener('pointerup', lift);
  petBtn.addEventListener('pointercancel', lift);
  // «Сейчас» → тап відкриває годинник (одразу 8:00 — ранок в один дотик); уже вибраний час тап скасовує — знову «сейчас»
  const whenBtn = h('button', {
    type: 'button', class: 'cbar-chip cbar-when', ...keep,
    onclick: () => {
      if (when === 'now') { pickTime(); return; }
      when = 'now';
      paint();
    },
  });
  // Дата й час телефона: типово сьогодні, але можна будь-який день наперед (до року).
  // Час сьогодні, що вже минув, — той самий час завтра
  const clock = h('input', {
    type: 'datetime-local', class: 'visually-hidden cbar-clock', tabindex: '-1', 'aria-label': 'Ко времени',
    onchange: () => {
      // Годинник очистили — знову «сейчас»
      if (!clock.value) { if (when === 'time') { when = 'now'; paint(); } return; }
      const d = new Date(clock.value);
      if (Number.isNaN(d.getTime())) return;
      if (d.getTime() <= Date.now() + 60000) {
        const t = new Date();
        t.setHours(d.getHours(), d.getMinutes(), 0, 0);
        if (t.getTime() <= Date.now() + 60000) t.setDate(t.getDate() + 1);
        d.setTime(t.getTime());
      }
      d.setTime(Math.min(d.getTime(), Date.now() + MAX_AHEAD));
      atTime = d.getTime();
      when = 'time';
      paint();
      ui.area.focus();
    },
  });
  // Слово «Помочь» ховається, коли поруч свій час і 🎉, — щоб рядок умістився на вузькому телефоні
  const helpBtn = h('button', { type: 'button', class: 'cbar-chip cbar-help', 'aria-label': 'Помочь написать', ...keep, onclick: () => big({ help: true }) },
    '✨', h('span', { class: 'cbar-help-word' }, ' Помочь'));
  const petRow = h('div', { class: 'cbar-pets', role: 'radiogroup', 'aria-label': 'Кто понесёт', hidden: true },
    ...pets.map((k) => h('button', {
      type: 'button', role: 'radio', class: 'cbar-pet-pick', 'data-v': k, title: petName(k), ...keep,
      html: petFace(k, 40, petName(k)),
      onclick: () => { pet = k; petPicked = true; picking = false; paint(); },
    })));
  // «Aa» — ряд оформлення: Ж, З, 🪙 (js/rich.js показує). Виділили текст пальцем — ряд відкривається сам
  const aaBtn = h('button', {
    type: 'button', class: 'cbar-chip cbar-aa', 'aria-label': 'Оформление: жирный, зачёркнутый, стирашка', ...keep,
    onclick: () => { fmt = true; paint(); },
  }, 'Aa');
  const opts = h('div', { class: 'cbar-opts' }, ...[pets.length > 1 ? petBtn : null, whenBtn, helpBtn, aaBtn].filter(Boolean));
  const kit = fmtKit(area, { caret: () => caret, onChange: () => fmtSync() });
  const fmtRow = h('div', { class: 'cbar-fmt', role: 'toolbar', 'aria-label': 'Оформление', hidden: true },
    ...kit.buttons('cbar-chip'),
    h('button', {
      type: 'button', class: 'cbar-chip cbar-fmt-x', 'aria-label': 'Закрыть оформление', html: CROSS, ...keep,
      onclick: () => { fmt = false; fmtAuto = false; paint(); },
    }));
  // 😊 у полі зліва, як у месенджері: тап — смайли замість клавіатури, ще тап (⌨) — назад до клавіатури
  const emoBtn = h('button', { type: 'button', class: 'cbar-emo-btn', 'aria-expanded': 'false', ...keep, onclick: () => (emo ? closeEmoji(true) : openEmoji()) });
  // ⤢ у полі справа зверху — лише коли текст уже не вміщається: те саме, але у великому вікні
  const expandBtn = h('button', {
    type: 'button', class: 'cbar-expand', hidden: true, 'aria-label': 'Развернуть письмо на весь экран', title: 'Развернуть', ...keep,
    onclick: () => big(),
  });
  // Кутики «на весь екран», а не ⤢ — щоб не плутати зі стрілою «Отправить» поруч
  expandBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  // ✕ у полі справа знизу — стерти все набране; «Вернуть» у плашці, якщо тапнули випадково
  const clearBtn = h('button', {
    type: 'button', class: 'cbar-clear', hidden: true, 'aria-label': 'Стереть текст', title: 'Стереть', html: CROSS, ...keep,
    onclick: () => clearText(),
  });
  const side = h('span', { class: 'cbar-side' }, expandBtn, clearBtn);
  // Набране не губиться (чернетка в телефоні) — кажемо про це, коли клавіатуру сховали, а текст лишився
  const note = h('p', { class: 'cbar-note', hidden: true }, '✓ Черновик сохранён');
  const row = h('div', { class: 'cbar-row' }, plusBtn, h('label', { class: 'cbar-field' }, emoBtn, area, side), act);
  // YouTube чи музика в тексті — над полем мініатюра з назвою, як у месенджерах; ✕ — прибрати посилання
  const linkBox = h('div', { class: 'cbar-link', hidden: true });
  const el = h('div', { class: 'cbar', role: 'group', 'aria-label': 'Новое письмо' }, quote, linkBox, note, petRow, opts, fmtRow, row, clock);
  ui = { el, area, row, act, plusBtn, emoBtn, quote, linkBox, petBtn, whenBtn, petRow, opts, fmtRow, kit, clock, expandBtn, clearBtn, note };

  // Правка — не чернетка: чернетка лишається тією, що була до неї
  area.addEventListener('input', () => { if (editing) { /* правка */ } else if (reply) replyDraft.set(reply, area.value); else draft.set(area.value); grow(); paint(); });
  // Рядок додався плавно — низ поля остаточно на місці лише тепер
  area.addEventListener('transitionend', (e) => { if (e.propertyName === 'height') keepInView(); });
  // Клавіатура на телефоні — нижні вкладки ховаються, місце переписці (лише на дотиковому екрані: на ноутбуці вони не заважають)
  area.addEventListener('focus', () => { closePlus(); closeEmoji(); document.body.classList.add('is-typing'); paint(); });
  area.addEventListener('blur', () => {
    caret = [area.selectionStart, area.selectionEnd];
    document.body.classList.remove('is-typing');
    picking = false;
    fmt = false;
    fmtAuto = false;
    kit.reset();
    paint();
  });
  // На ноутбуці Ctrl+Enter — відправити; Enter — новий рядок, як і на телефоні (жирне до нього закриває fmt.js)
  area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendText(); } });
  act.addEventListener('click', () => {
    if (act.dataset.mode !== 'mic') sendText();
    else if (canDictate) listen(area, act, () => paint());
    else toast('Удерживай 🎤 — запишется голосовое');
  });
  // Утримання стрілки (у полі текст) — «🤫 Отправить тихо»
  import('./quiet.js').then(({ quietHold }) => quietHold(act, { ok: () => act.dataset.mode !== 'mic' && !!area.value.trim(), send: () => sendText(true) }));
  // Утримання 🎤 — голосове; поки йде диктовка чи в полі текст — ні
  holdToRecord(act, {
    busy: () => act.dataset.mode !== 'mic' || act.classList.contains('is-listening') || !DATA.files,
    onSend: async ({ file, d, w }) => {
      const { re, sent } = memeReply();
      const { sendFile } = await import('./files.js');
      return sendFile(file, sent, re, { d, w });
    },
  });
}

function stepPet(pets, d) {
  petPicked = true;
  const i = pets.indexOf(pet);
  pet = pets[(i + d + pets.length) % pets.length];
  picking = false;
  paint();
  const img = ui.petBtn.querySelector('img');
  img?.animate([{ transform: `translateX(${d * 14}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
}

// Коли прийде: undefined — зараз
const sendAt =() => (when === 'morning' ? nextMorning().getTime() : when === 'time' ? atTime : undefined);
// Над рядком: сьогоднішнє — лише годиною, інше — «завтра в …» чи «25 декабря в …»
// Дальній день — коротким місяцем («1 дек»), щоб чип не виштовхнув «Помочь» з рядка
const SHORT = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' });
const dayWord = (ms) => {
  const w = dayName(ms);
  if (w === 'сегодня') return '';
  return w === 'завтра' ? 'завтра ' : `${SHORT.format(ms).replace('.', '')} `;
};
const MAX_AHEAD = 365 * 24 * 3600 * 1000;
// datetime-local хоче місцевий час без зони: 2026-11-21T14:00
const local = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// «Ко времени»: своя шторка (дата сіткою, час барабанами); вибране йде через той самий обробник прихованого поля
async function pickTime() {
  closePlus();
  const { clock } = ui;
  const t = await (await import('./picker.js')).pickSendTime(when === 'time' ? atTime : 0);
  if (t == null) return;
  clock.value = local(new Date(t));
  clock.dispatchEvent(new Event('change'));
}

// Висота поля під текст. Скидаємо до auto лише коли текст коротшав — інакше на кожну літеру дві перекладки сторінки.
// Межа — не більше чверті вікна: з клавіатурою вікно низьке, і високе поле виштовхувало свій низ під клавіатуру
let grownLen = -1;
function grow() {
  const { area } = ui;
  const len = area.value.length;
  // Порожнє — завжди один рядок. Інакше висоту давала підказка «Написать…»: на вузькому екрані (крупний шрифт системи)
  // вона, поки ✕ ще поруч, переносилась на другий рядок — і після стирання лишались два порожні рядки
  if (!len) {
    if (area.style.height) area.style.height = '';
    area.classList.remove('is-tall');
    grownLen = 0;
    ui.lines = 1;
    showExpand();
    return;
  }
  const reset = len < grownLen || grownLen < 0;
  if (reset) area.style.height = 'auto';
  grownLen = len;
  const max = Math.max(56, Math.min(MAX_H, Math.round(innerHeight * 0.26)));
  // Без скидання scrollHeight не менший за саме поле: +2 запасу на кожну літеру роздували його вгору.
  // Запас додаємо, лише коли текст справді не влазить (новий рядок) або висоту щойно міряли з нуля.
  // Порівнюємо з заданою висотою, а не clientHeight: поки рядок плавно додається, поле ще нижче за неї
  const sh = area.scrollHeight;
  const set = parseFloat(area.style.height) || area.clientHeight;
  const full = reset || sh > set ? sh + 2 : set;
  const px = `${Math.min(full, max)}px`;
  if (area.style.height !== px) area.style.height = px;
  area.classList.toggle('is-tall', full > max);
  // Рядків у тексті: висоту поля вже щойно порахували, тож висота рядка — без зайвої перекладки
  const lh = parseFloat(getComputedStyle(area).lineHeight) || 27.5;
  ui.lines = Math.round((full - 2) / lh);
  showExpand();
  keepInView();
}

// Над перепискою високі блоки (SOS, «Я в порядке», прохання про сповіщення) не влазять разом з полем над клавіатурою —
// гортається вся сторінка, і кожен новий рядок зсував низ поля під клавіатуру. Пишемо — долистуємо, щоб рядок було видно
function keepInView() {
  if (!document.body.classList.contains('is-typing')) return;
  const vv = window.visualViewport;
  const bottom = vv ? vv.offsetTop + vv.height : innerHeight;
  // Гортає той, хто гортається (у «Письмах» це body), з відступом scroll-margin-bottom
  if (ui.row.getBoundingClientRect().bottom > bottom) ui.row.scrollIntoView({ block: 'nearest' });
}

// Виділили текст пальцем — ряд оформлення відкривається сам і зникає разом з виділенням (якщо не пишеш у режимі)
function fmtSync() {
  if (!ui) return;
  const { area, kit } = ui;
  const sel = document.activeElement === area && area.selectionStart !== area.selectionEnd;
  if (sel && !fmt) { fmt = true; fmtAuto = true; paint(); } else if (!sel && fmtAuto && !kit.active) { fmt = false; fmtAuto = false; paint(); }
}
document.addEventListener('selectionchange', () => { if (ui && document.activeElement === ui.area) fmtSync(); });

// Стерти все набране; «Вернуть» — назад (а якщо вже почали нове — старе стає перед ним)
function clearText() {
  const { area } = ui;
  const was = area.value;
  if (!was) return;
  area.value = '';
  area.dispatchEvent(new Event('input'));
  toast('Текст стёрт', {
    label: 'Вернуть',
    run: () => {
      const now = ui.area.value;
      ui.area.value = now ? `${was}\n${now}` : was;
      ui.area.dispatchEvent(new Event('input'));
    },
  });
  // Почали писати нове — плашка зникає: не закриває поле й не ловить дотики
  area.addEventListener('input', () => hideToast('Текст стёрт'), { once: true });
}
// innerHTML / textContent — лише коли справді інше: paint() іде на кожну літеру, а перезапис вузлів (і картинки
// улюбленця) щоразу коштує перекладки
const setHtml = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } };
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
// ⛶ — уже з третього рядка: довгий лист зручніше дописувати на весь екран, не чекаючи, поки поле впреться в межу
function showExpand() {
  if (ui) ui.expandBtn.hidden = !(ui.lines >= 3 || ui.area.classList.contains('is-tall'));
}

function paint() {
  if (!ui) return;
  const { el, area, act, plusBtn, quote, petBtn, whenBtn, petRow, opts } = ui;
  const text = area.value.trim();
  const typing = document.activeElement === area;
  quote.hidden = !reply && !editing;
  setText(quote.querySelector('.cbar-quote-label'), editing ? '✏️ Правка' : 'Отвечаешь на');
  quote.querySelector('.cbar-quote-x').setAttribute('aria-label', editing ? 'Не исправлять' : 'Не отвечать');
  if (editing || reply) setText(quote.querySelector('.cbar-quote-text'), editing ? editing.was : reply.quote);
  paintLink();
  area.setAttribute('aria-label', editing ? 'Исправленный текст' : reply ? 'Текст ответа' : 'Текст письма');
  // У другого гроза — лист піде, але дійде, коли вона мине
  area.placeholder = editing ? 'Исправленный текст…' : DATA.checkins?.theirsStorm ? '⛈️ Придёт после грозы…'
    : reply ? 'Пару слов в ответ…' : 'Написать…';
  // Правиться лише текст: кур'єр і час — ті, з якими лист пішов
  petBtn.hidden = !!editing;
  whenBtn.hidden = !!editing;
  // Над полем — лише коли пишуть: у спокої рядок один, як у месенджері. Ряд оформлення стає на місце чипів
  const above = !plus && !!(typing || text || reply);
  const fmtOn = above && fmt && typing;
  opts.hidden = !above || fmtOn;
  ui.fmtRow.hidden = !fmtOn;
  petRow.hidden = opts.hidden || !picking;
  ui.clearBtn.hidden = !area.value;
  // Чернетка є і в листа, і у відповіді (replyDraft)
  ui.note.hidden = typing || !text || !!plus || !!emo;
  petBtn.setAttribute('aria-expanded', String(picking));
  setHtml(petBtn, `${petFace(pet, 28)}<span>${petName(pet)}</span>${CARET}`);
  petBtn.setAttribute('aria-label', `Несёт ${petName(pet)} — сменить`);
  petRow.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === pet)));
  // Свій час, що вже минув (рядок довго лежав), — назад на «сейчас»
  if (when === 'time' && atTime <= Date.now()) when = 'now';
  showExpand();
  const morning = when === 'morning';
  const later = when !== 'now';
  whenBtn.classList.toggle('is-on', later);
  whenBtn.setAttribute('aria-pressed', String(later));
  setText(whenBtn, morning ? '🌅 на утро' : when === 'time' ? `🕐 ${dayWord(atTime)}в ${hhmm(atTime)}` : '🕐 сейчас');
  whenBtn.setAttribute('aria-label', morning ? `На утро, в ${hhmm(nextMorning().getTime())}. Тап — отправить сейчас`
    : when === 'time' ? `Придёт ${dayWord(atTime)}в ${hhmm(atTime)}. Тап — отправить сейчас` : 'Сейчас. Тап — выбрать время');
  // Зі своїм часом рядок довший — «Помочь» стискається до ✨
  opts.classList.toggle('is-tight', when === 'time');
  setHtml(ui.emoBtn, emo ? KEYS : SMILE);
  ui.emoBtn.setAttribute('aria-label', emo ? 'Клавиатура' : 'Смайлы');
  ui.emoBtn.setAttribute('aria-expanded', String(!!emo));
  setHtml(plusBtn, plus ? CROSS : PLUS);
  plusBtn.setAttribute('aria-label', plus ? 'Закрыть' : 'Ещё: галерея, камера, гифка, файл, письмо позже, игры');
  plusBtn.setAttribute('aria-expanded', String(!!plus));
  // Порожньо — 🎤 (де браузер уміє голос); є текст або йде запис — ➤ чи та сама 🎤, поки слухає
  const listening = act.classList.contains('is-listening');
  const voice = canRecord && !!DATA.files;
  const mode = !editing && (listening || (!text && (canDictate || voice))) ? 'mic' : 'send';
  act.dataset.mode = mode;
  if (mode === 'mic') {
    if (!listening) {
      setHtml(act, MIC);
      act.setAttribute('aria-label', voice ? (canDictate ? 'Тап — сказать текстом, удерживай — голосовое' : 'Удерживай — голосовое') : 'Сказать голосом');
    }
    if (voice && !typing && !plus && !emo) requestAnimationFrame(() => { if (act.isConnected) hintOnce(act); });
  } else {
    setHtml(act, ARROW);
    act.setAttribute('aria-label', editing ? 'Сохранить правку' : morning ? 'Отправить на утро' : when === 'time' ? `Отправить к ${hhmm(atTime)}` : 'Отправить');
    act.removeAttribute('aria-pressed');
  }
  act.classList.toggle('is-empty', mode === 'send' && !text);
  el.classList.toggle('is-active', above || !!emo);
}

// Мініатюра посилання над полем: перемальовуємо лише коли змінилось саме посилання
function paintLink() {
  const box = ui.linkBox;
  const peek = mediaPeek(ui.area.value);
  box.hidden = !peek;
  if (!peek) { delete box.dataset.url; return; }
  if (box.dataset.url === peek.url) return;
  box.dataset.url = peek.url;
  const title = h('b', { class: 'cbar-link-title' }, peek.name);
  box.replaceChildren(
    peek.thumb ? h('img', { class: 'cbar-link-pic', src: peek.thumb, alt: '', referrerpolicy: 'no-referrer' })
      : h('span', { class: 'cbar-link-pic is-icon', 'aria-hidden': 'true' }, peek.icon),
    h('span', { class: 'cbar-link-text' }, title, h('small', {}, peek.app)),
    h('button', {
      type: 'button', class: 'cbar-quote-x', 'aria-label': 'Убрать ссылку', html: CROSS, ...keep,
      onclick: () => {
        const { area } = ui;
        area.value = area.value.replace(peek.url, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (reply) replyDraft.set(reply, area.value);
        else draft.set(area.value);
        grow();
        paint();
      },
    }));
  peek.meta?.then((m) => { if (m && box.dataset.url === peek.url) title.textContent = m.t; });
}

// quiet — «🤫 Тихо»: у неї без звуку й вібрації
async function sendText(quiet = false) {
  if (editing) { saveEdit(); return; }
  const { area, act } = ui;
  const text = area.value.trim();
  if (!text) { area.focus(); return; }
  const r0 = reply;
  const p = pet;
  act.disabled = true;
  try {
    const at = sendAt();
    const r = await deliver('letter', 'letters', {
      kind: at ? 'morning' : 'now',
      text,
      mascot: p,
      at,
      quote: r0?.quote,
      on: r0?.on,
      ...(quiet ? { quiet: true } : {}),
    });
    area.value = '';
    draft.set('');
    if (reply === r0) setReply(null);
    when = 'now';
    if (!petPicked) pet = anyPet();
    r0?.sent?.();
    grow();
    paint();
    if (r.queued) { toast(QUEUED); return; }
    document.dispatchEvent(new CustomEvent('radovalka:sent'));
    sfx('sent');
    // Сервер притримав лист до кінця грози в другого
    if (r.at > Date.now() + 1000 * 86400e3) toast('⛈️ Письмо ушло — придёт, когда гроза пройдёт');
    else if (!quiet) toast(sentToast(p));
  } catch {
    toast('Не отправилось. Текст сохранён — попробуй ещё раз.');
  } finally {
    act.disabled = false;
  }
}

// Фото, гифка, файл чи наклейка: несе той, хто обраний на мордочці (як лист); цитата йде з ними й зникає, щойно надіслано
function memeReply() {
  const r0 = reply;
  return {
    re: { ...(r0 ? { quote: r0.quote, on: r0.on } : {}), mascot: pet },
    sent: () => {
      // Цитата пішла з картинкою; набране в полі лишається — уже як звичайний лист
      if (reply === r0 && r0) { setReply(null); draft.set(ui.area.value); }
      if (!petPicked) pet = anyPet();
      paint();
      r0?.sent?.();
      document.dispatchEvent(new CustomEvent('radovalka:sent'));
    },
  };
}

// Велике вікно з тим, що вже в рядку: текст (лист — через спільну чернетку), хто несе, цитата
function big(preset = {}) {
  closePlus();
  // Правка свого листа — у великому вікні той самий текст правки, «Сохранить» — це ➤ рядка; закрили — текст назад у рядок
  if (editing) {
    const e0 = editing;
    openWrite({
      fix: { text: ui.area.value, save: (t) => { ui.area.value = t; return saveEdit(); } },
      onClose: (saved, text) => { if (!saved && editing === e0) ui.area.value = text; grow(); paint(); },
    });
    return;
  }
  const r0 = reply;
  openWrite({
    where: when === 'time' ? 'time' : when === 'morning' ? 'morning' : undefined,
    at: when === 'time' ? atTime : undefined,
    ...preset,
    pet,
    text: r0 ? ui.area.value : undefined,
    reply: r0 ? { ...r0, sent: () => { if (reply === r0) setReply(null); r0.sent?.(); } } : undefined,
    onClose: (sent, text) => {
      ui.area.value = sent ? '' : r0 ? text : draft.get();
      if (!sent && reply && reply === r0) replyDraft.set(reply, ui.area.value);
      if (sent) when = 'now';
      grow();
      paint();
      // Узяли текст із помічника — він у рядку, клавіатура вже відкрита: лишилось ➤
      if (preset.help && !sent && ui.area.value.trim()) setTimeout(() => ui.area.focus(), 180);
    },
  });
}

function takePics(pics, sent, re) {
  if (pics.length === 1) composeMeme(pics[0], sent, re);
  else if (pics.length) sendPhotos(pics, sent, re);
}

// Ctrl+V: скриншот чи скопійоване фото — як із «Галереї». Є й текст (Word, Excel) — вставляється текст
document.addEventListener('paste', (e) => {
  const pics = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!pics.length || e.clipboardData.getData('text/plain') || !ui?.el?.getClientRects().length) return;
  if (e.target !== ui.area && e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
  closePlus();
  closeEmoji();
  if (document.querySelector('[role="dialog"]') || document.body.classList.contains('is-calling')) return;
  e.preventDefault();
  const { re, sent } = memeReply();
  takePics(pics, sent, re);
});

// «＋» — шторка під рядком (на місці клавіатури). role=dialog у body: «Назад» на телефоні закриває її, як інші вікна
function openPlus() {
  if (plus) return;
  closeEmoji();
  ui.area.blur();
  const { re, sent } = memeReply();
  // Фото — у редактор (підпис, мем); відео й документ — як файл до 25 МБ (files.js вантажиться лише тепер)
  const asFile = async (file) => { const { sendFile } = await import('./files.js'); sendFile(file, sent, re); };
  const input = (attrs, take) => h('input', {
    type: 'file', class: 'visually-hidden', ...attrs,
    onchange: (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      if (!files.length) return;
      closePlus();
      take(attrs.multiple ? files : files[0]);
    },
  });
  // «Галерея» — системний вибір фото й відео (камери там на новому Android нема — для неї своя плитка)
  // Кілька — фото одразу окремими повідомленнями, відео — файлами; одне фото — у редактор
  const gallery = input({ accept: DATA.files ? 'image/*,video/*' : 'image/*', multiple: true }, (files) => {
    const pics = files.filter((f) => !f.type.startsWith('video/'));
    files.filter((f) => f.type.startsWith('video/')).forEach(asFile);
    takePics(pics, sent, re);
  });
  const camera = input({ accept: 'image/*', capture: 'environment' }, (file) => composeMeme(file, sent, re));
  // Без картинок і відео в accept Android одразу відкриває файли, а не «Камера / Видеокамера»
  const filePicker = input({ accept: FILE_ACCEPT }, asFile);
  // Два ряди одразу над «＋» (до будь-чого — один тап): знизу, ближче до пальця, — прикріпити; вище — особливе.
  // Над рядами — затемнення до рядка «Написать…»: тап по ньому закриває, сам рядок і «✕» лишаються видимими
  const last = plusLast();
  const cell = (key, body) => { body.classList.add('cbar-tile'); if (key === last) body.classList.add('is-last'); body.dataset.k = key; return body; };
  const fileTile = (key, el, label) => cell(key, h('label', { onclick: () => markPlus(key) }, el, h('span', { class: 'cbar-svg', html: PLUS_IC[key] }), label));
  const tile = (key, label, onclick) => cell(key, h('button', { type: 'button', onclick: () => { markPlus(key); onclick(); } }, h('span', { class: 'cbar-svg', html: PLUS_IC[key] }), label));
  const row = (caption, list) => { const tiles = list.filter(Boolean); return tiles.length ? [h('p', { class: 'cbar-plus-label' }, caption), h('div', { class: 'cbar-tiles', role: 'group', 'aria-label': caption }, ...tiles)] : []; };
  const envs = DATA.partnerEnvelopes || [];
  const top = ui.row.getBoundingClientRect().top;
  const panel = h('div', { class: 'cbar-plus cbar-rows', role: 'dialog', 'aria-label': 'Ещё' },
    h('button', { type: 'button', class: 'sheet-close visually-hidden', 'aria-label': 'Закрыть', onclick: () => closePlus() }),
    h('div', { class: 'cbar-dim', onclick: () => closePlus() }),
    h('div', { class: 'cbar-rows-box' },
      ...row('Особое', [
        tile('later', 'Позже', () => pickTime()),
        envs.length ? tile('envelope', 'В конверт', () => big({ where: 'env' })) : null,
        reply ? null : tile('festive', 'Праздник', () => big({ festive: true })),
        // «Место» — поки лише тестова пара (dev/docs/place-share-plan.md)
        placeOn() && !reply ? tile('place', 'Место', () => { closePlus(); openPlace(); }) : null,
        reply ? null : tile('games', 'Игры', () => { closePlus(); openGames(); }),
      ]),
      ...row('Прикрепить', [
        fileTile('gallery', gallery, 'Галерея'),
        fileTile('camera', camera, 'Камера'),
        DATA.files && canRecord ? tile('circle', 'Кружок', async () => { closePlus(); (await import('./circlerec.js')).recordCircle({ re, sent }); }) : null,
        tile('gif', 'Гифка', () => { closePlus(); openGifs((gif) => composeGif(gif, sent, re), { onImage: (file) => composeMeme(file, sent, re) }); }),
        DATA.files ? fileTile('file', filePicker, 'Файл') : null,
      ])));
  // Висота — до верху рядка «Написать…»: рядок над затемненням, чат під ним не стискається
  panel.style.height = `${Math.max(0, Math.round(top) - 4)}px`;
  plus = panel;
  document.body.append(panel);
  document.body.classList.add('is-plus');
  document.documentElement.style.setProperty('--plus-h', '0px');
  document.addEventListener('keydown', onEsc);
  paint();
}

function onEsc(e) { if (e.key === 'Escape') { closePlus(); closeEmoji(); } }
// Клік чи тап повз шторку 😊 чи «＋» (і повз сам рядок вводу) — закрити, як клавіатуру; раніше на компі лише Esc
document.addEventListener('pointerdown', (e) => {
  const open = emo || plus;
  if (!open || open.contains(e.target) || ui?.el?.contains(e.target)) return;
  closePlus();
  closeEmoji();
}, true);

// Куди вставляти: у фокусі — виділення поля, інакше — де була каретка (або в кінець)
function spot() {
  const { area } = ui;
  if (document.activeElement === area) return [area.selectionStart, area.selectionEnd];
  const n = area.value.length;
  return caret ? [Math.min(caret[0], n), Math.min(caret[1], n)] : [n, n];
}
function putText(s, t, text) {
  const { area } = ui;
  area.value = area.value.slice(0, s) + text + area.value.slice(t);
  const p = s + text.length;
  caret = [p, p];
  area.setSelectionRange(p, p);
  // Той самий шлях, що й набір з клавіатури: чернетка, висота, ➤ замість 🎤
  area.dispatchEvent(new Event('input'));
}

// 😊 — смайли на місці клавіатури (модуль — лише з першим тапом). Шторка, як «＋»: рядок стоїть над нею
async function openEmoji() {
  if (emo) return;
  closePlus();
  if (document.activeElement === ui.area) ui.area.blur();
  const { emojiPanel, lastGrapheme } = await import('./emoji.js');
  if (emo || !ui) return;
  const { re, sent } = memeReply();
  const panel = h('div', { class: 'cbar-plus cbar-emoji', role: 'dialog', 'aria-label': 'Смайлы и наклейки' },
    h('button', { type: 'button', class: 'sheet-close visually-hidden', 'aria-label': 'Закрыть', onclick: () => closeEmoji() }),
    ...emojiPanel({
      // Наклейка-улюбленець: тап по позі — одразу в чат, клавіатура закривається
      onSticker: (key, i) => { closeEmoji(); sendSticker(key, i, sent, re); },
      onClose: () => closeEmoji(true),
      onPick: (e) => { const [s, t] = spot(); putText(s, t, e); },
      onErase: () => {
        const [s, t] = spot();
        if (s !== t) { putText(s, t, ''); return; }
        if (!s) return;
        const [a] = lastGrapheme(ui.area.value, s);
        putText(a, s, '');
      },
    }));
  emo = panel;
  document.body.append(panel);
  // Як клавіатура: вкладки ховаються, панель — у самому низу
  document.body.classList.add('is-emoji');
  document.documentElement.style.setProperty('--plus-h', `${panel.offsetHeight}px`);
  document.addEventListener('keydown', onEsc);
  paint();
}

// keys — повернути клавіатуру (⌨): фокус у поле, каретка там, де була
function closeEmoji(keys = false) {
  if (!emo) return;
  const p = emo;
  emo = null;
  p.remove();
  document.body.classList.remove('is-emoji');
  document.removeEventListener('keydown', onEsc);
  if (keys && ui) {
    ui.area.focus();
    if (caret) ui.area.setSelectionRange(caret[0], caret[1]);
  }
  paint();
}

function closePlus() {
  if (!plus) return;
  const p = plus;
  plus = null;
  p.remove();
  document.body.classList.remove('is-plus');
  document.removeEventListener('keydown', onEsc);
  paint();
}

// Для «Писем»: той самий рядок щоразу (вкладка перемальовується — набране не губиться)
export function composeBar() {
  if (!ui) { build(); idle(warmOpts); }
  paint();
  requestAnimationFrame(grow);
  return ui.el;
}
// Перший тап по полю вперше розкладає рядок над ним (шрифт смайлів, мордочка улюбленця) — на телефоні це помітний
// ривок разом з клавіатурою. Розкладаємо його раз невидимо заздалегідь, коли телефон нічим не зайнятий
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
function warmOpts() {
  const { el, opts } = ui || {};
  if (!opts?.hidden) return;
  if (!el.isConnected) { idle(warmOpts); return; }
  opts.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  opts.hidden = false;
  void opts.offsetWidth;
  opts.hidden = true;
  opts.style.cssText = '';
}

// Пішли з «Писем» — «＋» закриваємо, щоб не висіла над іншою вкладкою
export function composeLeave() { closePlus(); closeEmoji(); }

// Відповідь на повідомлення з чату чи з відкритого листа: цитата над рядком, клавіатура — одразу (фокус у тому ж тапі)
export function composeReply(r) {
  if (!ui) build();
  closePlus();
  setReply(r);
  paint();
  ui.area.focus();
}

// «Поделиться» з YouTube чи музики: посилання — у рядок (набране не губиться), дописати пару слів і надіслати.
// Повертає «забрати назад» — для «В хотелки»
export function composeShare(url) {
  if (!ui) build();
  closePlus();
  const put = (text) => {
    ui.area.value = text;
    if (reply) replyDraft.set(reply, text);
    else draft.set(text);
    grow();
    paint();
  };
  const cur = ui.area.value.trim();
  if (!cur.includes(url)) put(cur ? `${cur}\n${url}` : url);
  ui.area.focus();
  return () => { if (ui.area.value.includes(url)) put(ui.area.value.replace(url, '').trim()); };
}

// Виправити свій лист: його текст — у рядок, над ним «✏️ Правка» і старий текст; ➤ зберігає, ✕ — передумав.
// Набране до правки не губиться: повертається в рядок, щойно правку збережено чи скасовано
export function composeEdit(l) {
  if (!ui) build();
  closePlus();
  closeEmoji();
  if (!editing) editing = { kept: ui.area.value };
  editing.id = l.id;
  editing.text = l.text;
  editing.was = l.text.replace(/\s+/g, ' ').slice(0, 120);
  ui.area.value = l.text;
  grow();
  paint();
  ui.area.focus();
  ui.area.setSelectionRange(l.text.length, l.text.length);
}
function endEdit() {
  ui.area.value = editing?.kept || '';
  editing = null;
  grow();
  paint();
}
// true — збережено (чи нічого не змінилось), false — ні: для великого вікна, щоб знало, чи закриватись
async function saveEdit() {
  const { area, act } = ui;
  const text = area.value.trim();
  const e0 = editing;
  if (!text) { toast('Пустым письмо не оставить — лучше забрать его'); area.focus(); return false; }
  if (text === e0.text.trim()) { endEdit(); return true; }
  act.disabled = true;
  try {
    const r = await send(`letters/${e0.id}`, 'PUT', { text });
    (await import('./feed.js')).letterEdited(e0.id, text, r.edited);
    if (editing === e0) endEdit();
    toast('Исправлено ✓');
    return true;
  } catch (err) {
    toast(err.status === 409 ? 'Поздно: исправить можно в течение суток' : 'Не сохранилось — нет связи');
    return false;
  } finally {
    act.disabled = false;
  }
}

// «Написать» зі сповіщення: просто в рядок
export function composeFocus() {
  if (!ui) return;
  closePlus();
  ui.area.focus();
}

// Гроза в другого почалась чи минула — підказка в полі інша
document.addEventListener('radovalka:storm', () => paint());
