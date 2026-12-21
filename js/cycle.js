// «🌸 Цикл»: її календар для обох — місячні, самопочуття, прогноз фаз; увесь стан шифрується ключем пари (сервер бачить рядок).
// Відмічати можуть обоє; фаза дня — у чипі шапки, у словах розділу і в тості першого за день відкриття
import { get, send } from './api.js';
import { seal, hasSecret, LOCKED_TEXT } from './seal.js';
import { DATA } from './data.js';
import { h, toast } from './ui.js';
import { cyIcon, CY_PATHS } from './cycleicons.js';
import {
  emptyCycle, normalize, model, kindOf, chanceOf, CHANCE_WORD, marksFor, applyMark, setDay, setSettings, history,
  addDays, parse, todayIso, between, SYMPTOMS, SCHEMA, backupOf, readBackup, mergeBackup, splitOwn, joinOwn,
} from './cyclecalc.js';

let doc = null;
let month = null;
const listeners = new Set();
export const onCycle = (fn) => listeners.add(fn);
const changed = () => listeners.forEach((fn) => { try { fn(); } catch { /* чужий слухач */ } });

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const dm = (d) => { const x = parse(d); return `${x.getDate()} ${GEN[x.getMonth()]}`; };
const span = (a, b) => {
  const x = parse(a); const y = parse(b);
  return x.getMonth() === y.getMonth() ? `${x.getDate()}–${y.getDate()} ${GEN[y.getMonth()]}` : `${dm(a)} – ${dm(b)}`;
};
const days = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'день' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'дня' : 'дней'}`;
const her = () => DATA.side === 'vona';

// Слова фаз: їй — заспокоїти (ПМС, місячні) чи подражнити (овуляція); йому — підказка. Сталі на добу
const LINES = {
  her: {
    per: ['Береги себя: грелка, чай и никаких подвигов', 'Сегодня можно лениться официально', 'Плед, сладкое и сериал — по рецепту'],
    pms: ['Если всё бесит — это гормоны, а не ты', 'Сегодня можно капризничать, тебя всё равно любят', 'Шоколадка разрешена. Две — тоже'],
    ovu: ['Ты сегодня огонь — он точно заметит', 'Сегодня ты особенно красивая. Это факт', 'Надень что-нибудь любимое — повод есть'],
    fert: ['Энергии много — потрать её на себя', 'Хорошие дни: всё получается'],
    calm: ['Лёгкие дни — самое время для планов', 'Всё спокойно, можно жить'],
  },
  him: {
    per: ['Чай, плед и обнимашки. Посуду — сам', 'Ей сегодня не до подвигов — возьми быт на себя'],
    pms: ['Будь нежнее и не спорь по мелочам', 'Шоколадка без повода сейчас работает лучше всего', 'Злится — обними, а не выясняй'],
    ovu: ['Она сегодня особенно красивая — скажи ей это', 'Не теряйся 😏'],
    fert: ['Хорошее время позвать её на свидание'],
    calm: ['Всё спокойно. Порадуй просто так'],
  },
};
const seed = (d) => [...d].reduce((s, c) => s + c.charCodeAt(0), 0);
// Тумблери: без «успокаивать» — у місячні й ПМС спокійні слова; без «дразнить» — овуляція як звичайні дні; без «подсказок» йому — нічого
function lineFor(m, side = her() ? 'her' : 'him') {
  const set = doc?.state.set || {};
  let ph = m.phase;
  if (side === 'him' && !set.hints) return '';
  if (side === 'her' && !set.soothe && (ph === 'per' || ph === 'pms')) return '';
  if (!set.tease && ph === 'ovu') ph = 'fert';
  const list = LINES[side][ph];
  return list ? list[seed(m.now) % list.length] : '';
}

// Йому заздалегідь (лише в застосунку — сервер дат не знає): за 1–2 дні до ПМС і до місячних. Під тумблером «Подсказки ему».
// У затримку toNext завжди 1 — тоді мовчимо; у ПМС toPms від'ємний — тоді лише про місячні
function aheadFor(m) {
  if (her() || !doc?.state.set.hints || !m || m.phase === 'late' || m.phase === 'per') return '';
  const when = (n) => (n === 1 ? 'Завтра' : `Через ${days(n)}`);
  if (m.phase === 'pms' && m.toNext >= 1 && m.toNext <= 2) return `${when(m.toNext)} у неё месячные — грелка и чай наготове`;
  if (m.phase !== 'pms' && m.toPms >= 1 && m.toPms <= 2) return `${when(m.toPms)} у неё ПМС — запасись шоколадкой и терпением`;
  return '';
}

// Їй — коли прогноз минув, а початку не відмічено (у застосунку, без пуша). Тост раз на день лише перші LATE_TOAST дні:
// далі щоденне «Начались?» тиснуло б — затримка буває й з інших причин; рядок у картці лишається, поки не відмічено
const LATE_TOAST = 5;
const lateNudge = (m) => her() && m?.phase === 'late';
let lastScreen = null;
const openToday = () => openDay(todayIso(), () => { if (lastScreen?.isConnected) renderCycle(lastScreen); });

const TITLE = {
  her: { per: 'Месячные', pms: 'Дни ПМС', ovu: 'Овуляция', fert: 'Окно зачатия', calm: 'Лёгкие дни', late: 'Задержка', none: 'Цикл не отмечен' },
  him: { per: 'У неё месячные', pms: 'У неё ПМС', ovu: 'У неё овуляция', fert: 'У неё окно зачатия', calm: 'У неё лёгкие дни', late: 'У неё задержка', none: 'Цикл не отмечен' },
};
function subFor(m) {
  if (m.phase === 'none') return her() ? 'Нажми в календаре на первый день последних месячных — остальное посчитается само' : 'Пусть она отметит первый день в календаре, или отметь сам';
  if (m.phase === 'late') return m.late <= 2 ? `Обычно цикл ${days(m.cycle)}, сегодня ${m.day}-й день` : `Месячные задерживаются на ${days(m.late)}`;
  if (m.phase === 'per') return m.toNext > 0 ? `${m.day}-й день · следующие через ${days(m.toNext)}` : `${m.day}-й день`;
  if (m.toPms > 0) return `ПМС через ${days(m.toPms)} · месячные через ${days(m.toNext)}`;
  return `Месячные через ${days(m.toNext)}`;
}

// Два записи: спільний (обидва) і особистий цієї сторони («Скрыть от него / от неё»), на екрані — разом.
// own.ok = false — особисте не прочиталось (старий сервер, без звʼязку, не той ключ): тоді його не перезаписуємо
export async function loadCycle() {
  const [r, o] = await Promise.all([get('cycle'), get('cycle/own').catch(() => null)]);
  let state = emptyCycle();
  let locked = false;
  if (r?.data) {
    if (r.data === LOCKED_TEXT) locked = true;
    else { try { state = normalize(JSON.parse(r.data)); } catch { locked = true; } }
  }
  let own = {};
  let ok = !!o;
  if (o?.data) {
    // Не відкривається ключем — як і спільний (ключ один): тоді, як і спільний, його можна лише замінити копією
    if (o.data === LOCKED_TEXT) ok = locked;
    else { try { own = normalize({ days: JSON.parse(o.data).days }).days; } catch { ok = locked; } }
  }
  doc = { state: locked ? state : joinOwn(state, own), rev: r?.rev || 0, locked, own: { rev: o?.rev || 0, ok } };
  changed();
  return doc;
}
// Розрахунок фаз — раз на стан і день: стан щоразу новий обʼєкт (зміни йдуть через копію), тож порівнюємо посилання
let memo = { st: null, day: '', m: null };
function modelOf(st) {
  const day = todayIso();
  if (memo.st !== st || memo.day !== day) memo = { st, day, m: model(st) };
  return memo.m;
}
export const cycleModel = () => (doc && !doc.locked && doc.state.periods.length ? modelOf(doc.state) : null);

// Записати зміну: fn(стан) → новий стан; чужий запис між нами (409) — перечитати й застосувати fn ще раз
async function change(fn, note) {
  if (!hasSecret()) { toast('🔒 Нужен ключ пары — открой Радовалку по полной ссылке'); return false; }
  // Три спроби: 409 може прийти окремо від особистого й від спільного запису
  for (let i = 0; i < 3; i += 1) {
    if (!doc) await loadCycle();
    const next = fn(doc.state);
    // Нічого не змінилось (уже відмічено) — ні запису, ні push
    if (JSON.stringify(next) === JSON.stringify(doc.state)) return 'same';
    const want = splitOwn(next);
    const have = splitOwn(doc.state);
    const ownChanged = JSON.stringify(want.own) !== JSON.stringify(have.own);
    if (ownChanged && !doc.own.ok) { toast('Скрытое сейчас не сохранить — нет связи или нужна новая версия'); return false; }
    try {
      // Спершу особисте: обірветься звʼязок між двома записами — день побуде у двох місцях, але не загубиться
      if (ownChanged) {
        const r = await send('cycle/own', 'PUT', { data: await seal(JSON.stringify({ days: want.own })), rev: doc.own.rev });
        doc.own = { rev: r.rev, ok: true };
      }
      if (JSON.stringify(want.shared) !== JSON.stringify(have.shared)) {
        const r = await send('cycle', 'PUT', { data: await seal(JSON.stringify(want.shared)), rev: doc.rev, note, schema: SCHEMA });
        doc.rev = r.rev;
      }
      doc = { ...doc, state: next, locked: false };
      changed();
      return true;
    } catch (e) {
      if (e.status === 409 && i < 2) { await loadCycle().catch(() => {}); continue; }
      if (e.status === 426) { toast('Есть новая версия — закрой Радовалку и открой снова'); return false; }
      toast(e.status ? 'Не сохранилось — попробуй ещё раз' : 'Не сохранилось — нет связи');
      return false;
    }
  }
  return false;
}

function ring(m) {
  const c = m.cycle;
  const p = (x) => `${(Math.max(0, Math.min(c, x)) / c * 360).toFixed(1)}deg`;
  const o = c - 14;
  const at = Math.min(m.day, c);
  return h('div', {
    class: 'cy-ring', style: `--a1:${p(m.len)};--a2:${p(o - 5)};--a3:${p(o - 1)};--a4:${p(o)};--a5:${p(o + 1)};--a6:${p(c - m.pms)};--at:${p(at - 0.5)}`,
    'aria-hidden': 'true',
  }, h('i', { class: 'cy-dot' }), h('span', {}, String(m.day || '–'), h('small', {}, m.day ? `из ${m.cycle}` : '')));
}

const SYM_LABEL = Object.fromEntries(SYMPTOMS);
const SYM_GROUPS = [
  ['Тело', ['pain', 'cramps', 'head', 'swell', 'tired', 'sleep', 'energy']],
  ['Настроение', ['tears', 'angry', 'happy']],
  ['Хочется', ['sweet', 'love', 'sex', 'belt']],
];
const SYM_SHORT = { sweet: 'Сладкого', love: 'Ласки', sex: 'Секса', belt: 'Ремня' };
function grid(m, base, onDay) {
  const first = new Date(base.getFullYear(), base.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(first.getFullYear(), first.getMonth(), 1 + i - lead);
    if (i >= 35 && d.getMonth() !== base.getMonth()) break;
    cells.push(d);
  }
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const kinds = cells.map((d) => (m ? kindOf(m, isoOf(d)) : ''));
  const chances = cells.map((d, i) => (m && (kinds[i] === 'fert' || kinds[i] === 'ovu') ? chanceOf(m, isoOf(d)) : ''));
  const band = (k) => (k === 'ovu' ? 'fert' : k);
  const now = todayIso();
  const notes = doc?.state.days || {};
  return h('div', { class: 'cy-grid', role: 'grid', 'aria-label': `${MONTHS[base.getMonth()]} ${base.getFullYear()}` },
    ...WD.map((w) => h('span', { class: 'cy-wd', 'aria-hidden': 'true' }, w)),
    ...cells.map((d, i) => {
      const k = kinds[i];
      const b = band(k);
      const s = i % 7 === 0 || band(kinds[i - 1]) !== b;
      const e = i % 7 === 6 || band(kinds[i + 1]) !== b;
      const id = isoOf(d);
      const cls = ['cy-d', k && `is-${k}`, chances[i] && `is-ch-${chances[i]}`, b && 'is-band', b && s && 'is-s', b && e && 'is-e',
        d.getMonth() !== base.getMonth() && 'is-out', id === now && 'is-today', notes[id]?.note && !notes[id].sym.length && 'has-note', notes[id]?.sym.length && 'has-mood', notes[id]?.sym.length > 1 && 'is-more', k === 'per' && notes[id]?.flow && `is-flow-${notes[id].flow}`]
        .filter(Boolean).join(' ');
      const mood = notes[id]?.sym || [];
      const label = `${dm(id)}${k ? `, ${{ per: 'месячные', fc: 'прогноз месячных', ovu: 'овуляция', fert: 'окно зачатия', pms: 'ПМС' }[k]}` : ''}${chances[i] ? `, шанс забеременеть ${CHANCE_WORD[chances[i]]}` : ''}${id === now ? ', сегодня' : ''}${k === 'per' && notes[id]?.flow ? `, ${['слабые', 'средние', 'обильные'][notes[id].flow - 1]}` : ''}${mood.length ? `, ${mood.map((x) => SYM_LABEL[x].toLowerCase()).join(', ')}` : ''}`;
      return h('button', { type: 'button', class: cls, 'aria-label': label, onclick: () => onDay(id) },
        // Є самопочуття — значок крупно, число дрібно над ним
        mood.length ? h('i', {}, h('small', { class: 'cy-dn' }, String(d.getDate())), h('span', { class: 'cy-mood', 'aria-hidden': 'true' }, cyIcon(mood[0])))
          : h('i', {}, String(d.getDate())));
    }));
}

// Легенда — зразки самих клітинок календаря (те самі кольори й позначки), підпис під кожним
const LEGEND = [['per', 'месячные', '3'], ['fert', 'окно зачатия', '12'], ['ovu', 'овуляция', '16'], ['pms', 'ПМС', '25'],
  ['fc', 'прогноз', '9'], ['today', 'сегодня', '8'], ['note', 'заметка', '5']];

export function renderCycle(screen) {
  const paint = (...body) => screen.replaceChildren(h('div', { class: 'cy-screen' }, ...body.filter(Boolean)));
  const head = h('div', { class: 'cy-head' }, h('h2', { class: 'title' }, 'Цикл'),
    h('span', { class: 'cy-head-acts' },
      h('button', { type: 'button', class: 'cy-gear', 'aria-label': 'Аналитика', onclick: () => openStats() }, cyIcon('chart')),
      h('button', { type: 'button', class: 'cy-gear', 'aria-label': 'Настройки цикла', onclick: () => openSettings(() => renderCycle(screen)) }, cyIcon('sliders'))));
  if (!doc) {
    paint(head, h('p', { class: 'mk-wait' }, 'Загружаю…'));
    loadCycle().then(() => { if (screen.isConnected) renderCycle(screen); }).catch(() => {
      if (screen.isConnected) paint(head, h('p', { class: 'mk-wait' }, 'Не загрузилось — нет связи'));
    });
    return;
  }
  // Ключ є, а дані не відкриваються (пару створили наново) — лишається відновити з файла
  if (doc.locked) {
    const own = hasSecret();
    paint(head, h('section', { class: 'cy-locked-box' },
      h('p', { class: 'cy-locked' }, own ? 'История не открывается ключом этого телефона. Если пару подключали заново — восстанови её из резервной копии' : LOCKED_TEXT),
      own ? backupBtn('restore', 'Восстановить из файла', () => restoreBackup(() => renderCycle(screen))) : null));
    return;
  }
  const m = doc.state.periods.length ? modelOf(doc.state) : null;
  const side = her() ? 'her' : 'him';
  const phase = m?.phase || 'none';
  if (!month) { const t = new Date(); month = new Date(t.getFullYear(), t.getMonth(), 1); }
  const redraw = () => renderCycle(screen);
  lastScreen = screen;

  const tip = m ? lineFor(m) : '';
  const ahead = aheadFor(m);
  const now = h('section', { class: `cy-now is-${phase}` },
    m ? ring(m) : h('div', { class: 'cy-ring is-empty', 'aria-hidden': 'true' }, cyIcon('flower')),
    h('div', { class: 'cy-now-text' },
      h('b', {}, phase === 'late' && m.late <= 2 ? (her() ? 'Ожидаются со дня на день' : 'У неё со дня на день') : TITLE[side][phase]),
      h('span', {}, m ? subFor(m) : subFor({ phase: 'none' })),
      tip ? h('em', {}, tip) : null,
      ahead ? h('p', { class: 'cy-ahead' }, cyIcon('hourglass'), ahead) : null,
      lateNudge(m) ? h('div', { class: 'cy-ahead cy-nudge' },
        h('span', {}, 'Если уже начались — отметь'),
        h('button', { type: 'button', class: 'btn cy-mark-soft', onclick: () => openDay(todayIso(), redraw) }, cyIcon('drop'), h('b', {}, 'Начались сегодня'))) : null));

  // Перегортання міняє лише заголовок і сітку — решта екрана (кільце, кнопки, історія) та сама, браузер не перемальовує все
  const title = h('b', {}, `${MONTHS[month.getMonth()]} ${month.getFullYear()}`);
  let monthGrid = grid(m, month, (d) => openDay(d, redraw));
  const shift = (n) => {
    month = new Date(month.getFullYear(), month.getMonth() + n, 1);
    title.textContent = `${MONTHS[month.getMonth()]} ${month.getFullYear()}`;
    const g = grid(m, month, (d) => openDay(d, redraw));
    monthGrid.replaceWith(g);
    monthGrid = g;
  };
  const cal = h('section', { class: 'cy-cal' },
    h('div', { class: 'cy-month' },
      h('button', { type: 'button', class: 'cy-arrow', 'aria-label': 'Прошлый месяц', onclick: () => shift(-1) }, '‹'),
      title,
      h('button', { type: 'button', class: 'cy-arrow', 'aria-label': 'Следующий месяц', onclick: () => shift(1) }, '›')),
    monthGrid,
    h('p', { class: 'cy-tap' }, her() ? 'Нажми на день — отметить начало и конец месячных или самочувствие' : 'Нажми на день — увидеть, что она отметила'),
    h('div', { class: 'cy-legend', 'aria-hidden': 'true' }, ...LEGEND.map(([k, t, n]) => h('span', { class: 'cy-key' },
      h('span', { class: `cy-key-d is-${k}` }, h('i', {}, n)), h('small', {}, t)))),
    h('p', { class: 'cy-chance-key' }, h('span', { class: 'cy-chance-bar', 'aria-hidden': 'true' }), 'Окно зачатия: чем темнее день, тем выше шанс забеременеть'));
  // Свайп по календарю — сусідній місяць
  let x0 = null;
  cal.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  cal.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 60) shift(dx < 0 ? 1 : -1);
  }, { passive: true });

  const today = todayIso();
  const acts = her() ? h('div', { class: 'cy-acts' },
    h('button', { type: 'button', class: 'btn cy-soft', onclick: () => openDay(today, redraw) }, 'Как ты сегодня?')) : null;

  const hist = m ? history(m).slice(0, 6) : [];
  const avg = m ? h('p', { class: 'cy-avg' }, `В среднем: цикл ${days(m.cycle)}, месячные ${days(m.len)}${m.known ? '' : ' (пока по умолчанию)'}`) : null;
  const histEl = hist.length ? h('section', { class: 'cy-hist' }, h('h3', {}, 'История'), avg,
    h('ul', {}, ...hist.map((r) => h('li', {},
      h('b', {}, span(r.s, r.e)), h('span', {}, r.open ? 'идут' : days(r.days)), h('span', {}, r.cycle ? `цикл ${r.cycle}` : ''))))) : null;

  paint(head, now, cal, acts, histEl, h('p', { class: 'cy-fine' }, 'Прогноз примерный — по прошлым циклам. Для защиты от беременности не подходит'));
}

// Шторка розділу: у заголовку свій значок замість емодзі
function cySheet(gameSheet, icon, title) {
  const sh = gameSheet({ icon: '', title, cls: 'cy-sheet' });
  sh.body.parentElement.querySelector('.duel-head h2').replaceChildren(cyIcon(icon), title);
  return sh;
}

// Шторка дня: відмітки місячних тапом (почались / закінчились / прибрати — за тим, що вже відмічено), самопочуття значками, замітка
const MARK = {
  start: ['drop', 'Начались'], from: ['drop', 'Начались'], end: ['check', 'Закончились'], drop: [null, 'Убрать эти месячные'],
};
async function openDay(d, done) {
  const { gameSheet } = await import('./games.js');
  const now = todayIso();
  const sh = cySheet(gameSheet, 'flower', cap1(dm(d)));
  const m = doc.state.periods.length ? modelOf(doc.state) : null;
  const k = m ? kindOf(m, d) : '';
  const ch = m ? chanceOf(m, d) : '';
  const cycleDay = m ? (() => { const st = m.periods.filter((p) => p.s <= d).pop(); return st ? between(st.s, d) + 1 : 0; })() : 0;
  const KIND = { per: 'месячные', fc: 'ожидаются месячные', ovu: 'овуляция (примерно)', fert: 'окно зачатия (примерно)', pms: 'дни ПМС' };
  sh.body.append(h('p', { class: 'cy-day-sub' }, [cycleDay ? `${cycleDay}-й день цикла` : '', KIND[k] || '', ch ? `шанс забеременеть ${CHANCE_WORD[ch]}` : ''].filter(Boolean).join(' · ') || 'Обычный день'));
  const rec = doc.state.days[d] || { sym: [], note: '' };
  const sym = new Set(rec.sym);
  const note = h('textarea', { class: 'cy-note', rows: '1', maxlength: '200', placeholder: 'Заметка (видите оба)', 'aria-label': 'Заметка', 'data-voice': '' });
  note.value = rec.note || '';
  let flow = rec.flow || 0;
  // «Скрыть от него / от неё» — самопочуття й замітка цього дня лише в цієї сторони; місячні й обильність лишаються спільними
  let own = !!rec.own;
  const hideBtn = doc.own.ok && her() ? h('button', {
    type: 'button', class: 'cy-switch cy-hide', role: 'switch', 'aria-checked': String(own), onclick: () => {
      own = !own;
      hideBtn.setAttribute('aria-checked', String(own));
      note.placeholder = own ? 'Заметка (только у тебя)' : 'Заметка (видите оба)';
    },
  }, h('span', {}, h('b', {}, her() ? 'Скрыть от него' : 'Скрыть от неё'), h('small', {}, 'Самочувствие и заметка — только у тебя')), h('i', { 'aria-hidden': 'true' })) : null;
  if (own) note.placeholder = 'Заметка (только у тебя)';
  const dayRec = () => ({ sym: SYMPTOMS.map(([key]) => key).filter((key) => sym.has(key)), note: note.value.trim(), flow: k === 'per' ? flow : 0, own });
  const btns = [];
  const busy = (on) => btns.forEach((b) => { b.disabled = on; });
  // Відмітка й самопочуття — одним записом; після — шторка закривається, у тості що вийшло
  const save = async (act) => {
    busy(true);
    const push = act === 'start' && d >= addDays(now, -1) && doc.state.set.hints ? 'start' : undefined;
    // Він самопочуття не веде — його відмітка місячних запис дня не чіпає
    const ok = await change((s) => { const s2 = act ? applyMark(s, d, act, DATA.side, now) : s; return her() ? setDay(s2, d, dayRec(), DATA.side) : s2; }, push);
    busy(false);
    if (!ok) return;
    sh.close();
    if (act) {
      // Щойно відмітила сама — привітання фази на сьогодні вже зайве, хай не перекриває тост відмітки
      try { localStorage.setItem(`radovalka:cycle-hi:${DATA.side}`, now); } catch { /* приватний режим */ }
      toast(markToast(act, d));
    }
    done?.();
  };
  const today = d === now ? 'сегодня' : 'в этот день';
  const { acts, p, len } = marksFor(doc.state, d, now);
  const marks = h('div', { class: 'cy-marks' });
  if (d > now) marks.append(h('p', { class: 'cy-day-sub' }, 'Будущий день — месячные отмечаются по факту'));
  if (p) marks.append(h('p', { class: 'cy-mark-info' }, p.open && p.end >= now ? `Идут с ${dm(p.s)}` : `Отмечены ${span(p.s, p.end)} · ${days(between(p.s, p.end) + 1)}`));
  const soft = h('div', { class: 'cy-mark-more' });
  acts.forEach((act, i) => {
    const [icon, label] = MARK[act];
    const text = act === 'drop' ? label : `${label} ${today}`;
    let hint = '';
    if (act === 'start') hint = `Обычно ${days(len)} — примерно до ${dm(addDays(d, len - 1))}`;
    else if (act === 'end') hint = `Получится ${days(between(p.s, d) + 1)}`;
    else if (act === 'from') hint = `Начало — ${dm(d)}, получится ${days(between(d, p.end < d ? d : p.end) + 1)}`;
    let armed = false;
    const b = h('button', {
      type: 'button', class: i === 0 ? 'btn cy-mark-go' : 'btn cy-mark-soft', onclick: () => {
        if (act === 'drop' && !armed) { armed = true; b.querySelector('b').textContent = `Точно убрать ${span(p.s, p.end)}?`; b.classList.add('is-armed'); return; }
        save(act);
      },
    }, icon ? cyIcon(icon) : null, h('span', {}, h('b', {}, text), i === 0 && hint ? h('small', {}, hint) : null));
    btns.push(b);
    if (i === 0) marks.append(b); else soft.append(b);
  });
  if (soft.childElementCount) marks.append(soft);
  // Самопочуття й замітки веде лише вона (так вирішив він): йому — її відмітки без правки, сам він відмічає хіба місячні
  if (!her()) {
    const view = herView(rec, k === 'per' ? rec.flow : 0);
    sh.body.append(marks, view || h('p', { class: 'cy-day-sub' }, d > now ? '' : 'Самочувствие она в этот день не отмечала'));
    return;
  }
  // Самопочуття групами; у «Хочется» — коротко, бо заголовок уже каже «хочется»
  const tile = (key) => {
    const b = h('button', {
      type: 'button', class: 'cy-tile', 'aria-pressed': String(sym.has(key)), 'aria-label': SYM_LABEL[key],
      onclick: () => { if (sym.has(key)) sym.delete(key); else sym.add(key); b.setAttribute('aria-pressed', String(sym.has(key))); },
    }, cyIcon(key), h('small', { 'aria-hidden': 'true' }, SYM_SHORT[key] || SYM_LABEL[key]));
    return b;
  };
  const tiles = SYM_GROUPS.map(([title, keys]) => h('section', { class: 'cy-group', 'aria-label': title },
    h('h3', {}, title), h('div', { class: 'cy-sym' }, ...keys.map(tile))));
  // Обильність — лише в дні місячних; тап по вибраній — зняти
  const FLOWS = [[1, 'Слабые'], [2, 'Средние'], [3, 'Обильные']];
  const flowRow = k === 'per' ? h('div', { class: 'cy-flow', role: 'group', 'aria-label': 'Обильность' }, ...FLOWS.map(([n, label]) => {
    const b = h('button', {
      type: 'button', class: 'cy-flow-btn', 'aria-pressed': String(flow === n), onclick: () => {
        flow = flow === n ? 0 : n;
        flowRow.querySelectorAll('.cy-flow-btn').forEach((x, i) => x.setAttribute('aria-pressed', String(flow === i + 1)));
      },
    }, h('span', { class: 'cy-flow-drops', 'aria-hidden': 'true' }, ...Array.from({ length: n }, () => cyIcon('flow'))), h('small', {}, label));
    return b;
  })) : null;
  const by = rec.by && (rec.sym.length || rec.note) ? h('p', { class: 'cy-by' }, rec.by === 'vin' ? 'Отметил он' : 'Отметила она') : null;
  const saveBtn = h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: () => save(null) }, 'Сохранить самочувствие');
  btns.push(saveBtn);
  sh.body.append(marks, ...(flowRow ? [h('p', { class: 'cy-label' }, 'Обильность'), flowRow] : []), ...tiles, note, ...(hideBtn ? [hideBtn] : []), ...(by ? [by] : []), saveBtn);
}

// Її запис дня для нього — лише перегляд: обильність, значки з назвами, замітка
function herView(rec, flow) {
  if (!rec.sym?.length && !rec.note && !flow) return null;
  return h('section', { class: 'cy-her-view' }, h('h3', {}, rec.by === 'vin' ? 'Отмечено тобой' : 'Она отметила'),
    flow ? h('p', { class: 'cy-her-flow' }, cyIcon('flow'), ['Слабые', 'Средние', 'Обильные'][flow - 1]) : null,
    rec.sym.length ? h('ul', { class: 'cy-her-sym' }, ...rec.sym.map((x) => h('li', {}, cyIcon(x), SYM_LABEL[x]))) : null,
    rec.note ? h('p', { class: 'cy-her-note' }, rec.note) : null);
}

// Тост після відмітки — що тепер відмічено (з прогнозом, поки ще йдуть)
function markToast(act, d) {
  if (act === 'drop') return 'Убрано';
  const m = modelOf(doc.state);
  const p = m.periods.find((x) => x.s <= d && d <= (x.fcEnd || x.end));
  if (!p) return 'Отмечено';
  if (act === 'end') return `Закончились ${dm(p.end)} · ${days(between(p.s, p.end) + 1)}`;
  return p.fcEnd ? `Начались ${dm(p.s)} · примерно до ${dm(p.fcEnd)}` : `Отмечено: ${span(p.s, p.end)} · ${days(between(p.s, p.end) + 1)}`;
}
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);

// «Аналитика» — окремий модуль, вантажиться лише на тап
async function openStats() {
  if (!doc || doc.locked) return;
  const [{ gameSheet }, { openAnalytics }] = await Promise.all([import('./games.js'), import('./cycleanalytics.js')]);
  const sh = cySheet(gameSheet, 'chart', 'Аналитика');
  openAnalytics(sh, doc.state, { dm, span, days, label: (k) => SYM_LABEL[k] });
}

const backupBtn = (icon, text, onclick) => h('button', { type: 'button', class: 'btn cy-mark-soft', onclick }, cyIcon(icon), h('b', {}, text));

// Резервна копія у файл: на Android — «Поделиться» (Диск, Telegram), інакше — завантаження в «Загрузки»
async function saveBackup() {
  if (!doc || doc.locked) return;
  const name = `radovalka-cycle-${todayIso()}.json`;
  const file = new File([backupOf(doc.state)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Цикл — резервная копия' });
      toast('Копия сохранена');
      return;
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Копия сохранена в «Загрузки»');
}

// Відновлення з файла: доливає до відміченого, нічого не стирає; дані, що не відкриваються ключем, — замінює
const countOf = (st) => ({ p: st.periods.length, d: Object.keys(st.days).length });
function restoreBackup(done) {
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    const b = f.size < 4e6 ? readBackup(await f.text().catch(() => '')) : null;
    if (!b) { toast('Это не резервная копия «Цикла»'); return; }
    const n = countOf(b.state);
    const first = b.state.periods[0]?.s;
    const what = `${b.saved ? `Копия от ${dm(b.saved)} ${b.saved.slice(0, 4)}. ` : ''}Месячных: ${n.p}${first ? ` (с ${first.slice(0, 4)} года)` : ''}${n.d ? `, дней с самочувствием: ${n.d}` : ''}`;
    // Свіжий стан із сервера: інакше злиття порівнюється зі старою копією в памʼяті й нічого не пише («уже есть»)
    try { await loadCycle(); } catch { toast('Не загрузилось — нет связи'); return; }
    const replace = doc.locked;
    const { ask } = await import('./ask.js');
    const yes = await ask({
      title: replace ? 'Заменить копией?' : 'Добавить из копии?',
      text: replace ? `Сейчас «Цикл» не открывается ключом этого телефона. ${what}` : `${what}. Уже отмеченное останется`,
      yes: replace ? 'Заменить' : 'Добавить', no: 'Отмена', danger: replace,
    });
    if (!yes) return;
    const before = replace ? { p: 0, d: 0 } : countOf(doc.state);
    const ok = await change((st) => mergeBackup(st, b.state));
    if (ok === 'same') toast('Всё из копии уже есть');
    else if (ok) {
      const after = countOf(doc.state);
      const dp = Math.max(0, after.p - before.p);
      const dd = Math.max(0, after.d - before.d);
      toast(`Добавлено из копии. ${[dp ? `Месячных: ${dp}` : '', dd ? `дней с самочувствием: ${dd}` : ''].filter(Boolean).join(', ') || 'Новых отметок не было'}`);
    }
    if (ok) done?.();
  });
  document.body.append(input);
  input.click();
}

// Налаштування: довжини (авто чи вручну), ПМС, тумблери тону
async function openSettings(done) {
  if (!doc || doc.locked) return;
  const { gameSheet } = await import('./games.js');
  const sh = cySheet(gameSheet, 'sliders', 'Настройки цикла');
  const s = { ...doc.state.set };
  const m = modelOf(doc.state);
  const step = (label, key, lo, hi, auto) => {
    const val = h('b', {});
    const show = () => { val.textContent = s[key] ? days(s[key]) : `авто · ${auto}`; };
    const btn = (t, d, aria) => h('button', {
      type: 'button', class: 'cy-step-btn', 'aria-label': aria, onclick: () => {
        const cur = s[key] || auto;
        const n = Math.max(lo, Math.min(hi, cur + d));
        s[key] = n;
        show();
      },
    }, t);
    show();
    return h('div', { class: 'cy-step' }, h('span', {}, label), btn('−', -1, `${label}: меньше`), val, btn('+', 1, `${label}: больше`),
      auto != null ? h('button', { type: 'button', class: 'cy-auto', onclick: () => { s[key] = 0; show(); } }, 'авто') : null);
  };
  const sw = (label, key, about) => {
    const b = h('button', { type: 'button', class: 'cy-switch', role: 'switch', 'aria-checked': String(s[key]), onclick: () => { s[key] = !s[key]; b.setAttribute('aria-checked', String(s[key])); } },
      h('span', {}, h('b', {}, label), h('small', {}, about)), h('i', { 'aria-hidden': 'true' }));
    return b;
  };
  const pmsStep = (() => {
    const val = h('b', {}, days(s.pms));
    const btn = (t, d, aria) => h('button', { type: 'button', class: 'cy-step-btn', 'aria-label': aria, onclick: () => { s.pms = Math.max(2, Math.min(10, s.pms + d)); val.textContent = days(s.pms); } }, t);
    return h('div', { class: 'cy-step' }, h('span', {}, 'ПМС'), btn('−', -1, 'ПМС: меньше'), val, btn('+', 1, 'ПМС: больше'));
  })();
  const save = h('button', {
    type: 'button', class: 'btn btn-primary duel-go', onclick: async () => {
      save.disabled = true;
      const ok = await change((st) => setSettings(st, s));
      save.disabled = false;
      if (ok) { sh.close(); done?.(); }
    },
  }, 'Сохранить');
  sh.body.append(
    step('Цикл', 'cycle', 20, 45, m.autoCycle),
    step('Месячные', 'period', 2, 10, m.autoLen),
    pmsStep,
    sw('Успокаивать в ПМС и месячные', 'soothe', 'Тёплые слова ей в эти дни'),
    sw('Дразнить в овуляцию', 'tease', 'Немного флирта в эти дни'),
    sw('Подсказки ему', 'hints', 'Как вести себя в каждую фазу и уведомление, когда начались'),
    h('p', { class: 'cy-fine' }, '«Авто» — по среднему из прошлых циклов. Настройки общие для обоих'),
    save,
    h('section', { class: 'cy-backup' }, h('h3', {}, 'Резервная копия'),
      h('div', { class: 'cy-backup-acts' },
        backupBtn('save', 'Сохранить копию в файл', () => saveBackup()),
        backupBtn('restore', 'Восстановить из файла', () => restoreBackup(() => { sh.close(); done?.(); }))),
      h('p', { class: 'cy-fine' }, 'Файл не зашифрован: в нём даты и самочувствие. Храни у себя, например на Google Диске')));
}

// Марки вкладки за фазою — тим самим лінійним стилем, що й інші вкладки (.fill — зафарбована частина)
const TAB_ICONS = { per: CY_PATHS.drop, pms: CY_PATHS.storm, ovu: CY_PATHS.flame, late: CY_PATHS.hourglass };

// Вкладка «Цикл» знизу (замість чипа в шапці): у місячні, ПМС, овуляцію й коли «ожидаются» марка — знак фази
// у її кольорі, в інші дні — календар із днем циклу. Нема даних — звичайна марка з краплею в календарі
let tabPlain = null;
export function paintCycleTab(tab) {
  if (!tab) return;
  const m = cycleModel();
  const svg = tab.querySelector('.stamp svg');
  tabPlain ??= svg.innerHTML;
  tab.querySelectorAll('.cy-tab-num, .cy-tab-care').forEach((x) => x.remove());
  tab.className = tab.className.replace(/\s*is-(ph|care)-?\w*/g, '');
  tab.classList.toggle('has-day', !!m);
  if (!m) { svg.innerHTML = tabPlain; tab.setAttribute('aria-label', 'Цикл'); return; }
  const p = m.phase;
  const icon = TAB_ICONS[p];
  svg.innerHTML = icon || CY_PATHS.cal;
  if (icon) tab.classList.add(`is-ph-${p}`);
  else tab.querySelector('.stamp').append(h('span', { class: 'cy-tab-num', 'aria-hidden': 'true' }, String(m.day)));
  const title = p === 'late' && m.late <= 2 ? (her() ? 'ожидаются со дня на день' : 'у неё со дня на день') : TITLE[her() ? 'her' : 'him'][p].toLowerCase();
  // Йому в окно зачатия — «!» і колір «увага» на марці: дітей поки не планують, тож обережніше
  const ch = her() ? '' : chanceOf(m, m.now);
  if (ch) {
    tab.classList.add('is-care', `is-care-${ch}`);
    tab.append(h('span', { class: 'cy-tab-care', 'aria-hidden': 'true' }, '!'));
  }
  tab.setAttribute('aria-label', `Цикл: ${title}, ${m.day}-й день${ch ? `, шанс забеременеть ${CHANCE_WORD[ch]}` : ''}`);
}

// Перше за день відкриття в «теплі» фази — тост зі словами фази (раз на добу на половину)
// open — перейти на вкладку «Цикл» (знає app.js): кнопка «Отметить» у тості про невідмічений початок
export function cycleHello({ open } = {}) {
  const m = cycleModel();
  const ahead = aheadFor(m);
  const late = lateNudge(m) && m.late <= LATE_TOAST;
  if (!m || (!ahead && !late && !['per', 'pms', 'ovu'].includes(m.phase))) return;
  const slot = `radovalka:cycle-hi:${DATA.side}`;
  try {
    if (localStorage.getItem(slot) === m.now) return;
    localStorage.setItem(slot, m.now);
  } catch { return; }
  if (ahead) { toast(`⏳ ${ahead}`, null, 6000); return; }
  if (late) {
    // Коротко: тост із кнопкою не переносить рядки (white-space: nowrap) — довгий текст виштовхне «Отметить» за екран 360 px
    toast('🩸 Месячные начались?', { label: 'Отметить', run: () => { open?.(); openToday(); } }, 8000);
    return;
  }
  const line = lineFor(m);
  if (line) toast(`${{ per: '🩸', pms: '🌧️', ovu: '🔥' }[m.phase]} ${line}`, null, 5000);
}

