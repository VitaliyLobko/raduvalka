// «👌 Я в порядке»: один тап — другому push «всё хорошо», а на «Письмах» у нього видно, коли відмітились.
// Лише свіже (до двох діб) і без лічильника «давно не отмечался» — щоб кнопка не ставала обовʼязком
import { DATA, who } from './data.js';
import { h, toast, cap, ribbon, hhmm, dayMonth } from './ui.js';
import { deliver, waiting } from './outbox.js';
import { send, mineInlineOn } from './api.js';
import { burst } from './fx.js';
import { sosSlider, sosShown } from './sos.js';
import { stormKp } from './theme.js';
import { wxNow } from './realwx.js';
import { hereNote, dayShort } from './free.js';

const FRESH = 48 * 3600 * 1000;
const isToday = (ms) => new Date(ms).toDateString() === new Date().toDateString();

function when(ms) {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return `сегодня в ${hhmm(ms)}`;
  if (d.toDateString() === yesterday.toDateString()) return `вчера в ${hhmm(ms)}`;
  // Давніше тижня день тижня вже плутає — дата
  if (Date.now() - ms > 6 * 86400000) return dayMonth(d);
  // «в воскресенье, 10:14» — повністю й у правильному відмінку, а не «вс в 10:14»
  return `${['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'][d.getDay()]}, ${hhmm(ms)}`;
}

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
// Лінія пульсу, як на кардіомоніторі: бліда лінія і яскравий відрізок, що біжить по ній.
// Відрізок — «віконце», що їде вбік, з яскравою лінією всередині, яка їде назад і стоїть на місці: лише зсуви,
// їх рахує відеокарта. Анімація штриха SVG перемальовувалась щокадру й тримала процесор зайнятим (замір 18.11)
const LINE = '<polyline points="0,9 11,9 14,7 17,9 20,9 22,1 25,15 28,9 32,9 35,6 38,9 44,9"/>';
const PULSE = `<svg class="pulse-base" viewBox="0 0 44 16" aria-hidden="true">${LINE}</svg>`
  + `<span class="pulse-win" aria-hidden="true"><span class="pulse-in"><svg class="pulse-run" viewBox="0 0 44 16">${LINE}</svg></span></span>`;

// Давня відмітка — сіра рівна лінія: видно, що блок живий, але без докору
const FLAT = '<svg class="pulse-base" viewBox="0 0 44 16" aria-hidden="true"><polyline points="0,9 44,9"/></svg>';

// Настрій до відмітки — довге натискання на 👌 (як реакції в чаті); слово — за родом того, хто відмітився
const MOODS = {
  '😊': ['хорошо', 'хорошо'], '😴': ['устал', 'устала'], '🤒': ['приболел', 'приболела'], '😔': ['грустно', 'грустно'],
  '🥰': ['скучает', 'скучает'], '🤯': ['завал', 'завал'], '🤗': ['обнимашки', 'обнимашки'], '😤': ['злится', 'злится'],
  '🥶': ['замёрз', 'замёрзла'], '🥵': ['жарко', 'жарко'], '🙃': ['ну такое', 'ну такое'], '🍓': ['игривый', 'игривая'],
  // Уже не пропонується (злили з 😴), але давні відмітки з ним показуємо як було
  '🥱': ['устал', 'устала'],
  // «Злюсь»: гроза, поки не зніме іншою відміткою
  '⛈️': ['злится', 'злится'],
};
// Що пропонувати; не влазять в рядок — у відповіді гортаються стрічкою, у виборі настрою — вбік
// Слово настрою для чату: female — про неї
export const moodWord = (emoji, female) => MOODS[emoji]?.[female ? 1 : 0] || '';
const PICK = ['😊', '😴', '🤒', '😔', '🥰', '🍓', '🤯', '🤗', '😤', '🥶', '🥵', '🙃'];
const STORM = '⛈️';
// Гроза — лише в довгому натисканні на 👌, останньою; у відповіді на «как ты?» її нема
const MOOD_PICK = [...PICK, STORM];
const iAmHe = () => DATA.side === 'vin';
const lettersWord = (n) => {
  const d = n % 10;
  const t = n % 100;
  return d === 1 && t !== 11 ? 'письмо' : d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'письма' : 'писем';
};

// Відмітку другого побачили на екрані — сказати серверу один раз, у нього зʼявиться «увидела ✓»
const SEEN = 'radovalka:checkin-seen';
function markSeen(at) {
  if (!at || document.hidden) return;
  try {
    if (localStorage.getItem(`${SEEN}:${DATA.side}`) === String(at)) return;
    localStorage.setItem(`${SEEN}:${DATA.side}`, String(at));
  } catch { /* без сховища — скажемо ще раз, сервер повтор ігнорує */ }
  send('checkin/seen', 'POST', { at }).catch(() => {});
}

let lastTheirs = null;
let flashUntil = 0;

// Кружок у шапці чату: своя погода «☁️ +3°» і магнітна буря значком «🧲7» на краю; тап — шторка з прогнозом.
// Погоди нема, а буря є — кружок самої бурі
const GEO_WORDS = ['', '', '', '', '', 'слабая', 'умеренная', 'сильная', 'очень сильная', 'экстремальная'];
export function skyBtn() {
  const w = wxNow();
  const k = stormKp();
  const n = k >= 5 ? Math.min(9, Math.round(k)) : 0;
  const geo = n ? `Магнитная буря: ${n} из 9 — ${GEO_WORDS[n]}` : '';
  return h('button', {
    type: 'button', class: 'chat-sky', hidden: !w && !n,
    'aria-label': [w ? `У тебя ${w.temp}, ${w.word}. Прогноз` : '', geo].filter(Boolean).join('. '), 'aria-haspopup': w ? 'dialog' : 'false',
    onclick: () => (w ? import('./wxcard.js').then((m) => m.openWxCard(geo)).catch(() => toast('Прогноз не открылся — нет связи'))
      : toast(`🧲 ${geo}. Чем сильнее, тем ярче сияние`)),
  }, ...(w || n ? [h('span', { class: 'chat-sky-ic' }, w ? w.icon : '🧲'), h('span', { class: 'chat-sky-t' }, w ? w.temp : String(n)),
    w && n ? h('b', { class: 'chat-sky-geo' }, `🧲${n}`) : null].filter(Boolean) : []));
}
const paintSky = () => document.querySelector('.chat-sky')?.replaceWith(skyBtn());
// Дрібний рядок над кнопками: відмітка другого (свіжість — кольором пульсу), моя відмітка, сповіщення, черга
function statusLine() {
  const me = who();
  const c = DATA.checkins || {};
  const at = c.theirs;
  const she = me.partner === 'она';
  const n = waiting();
  markSeen(at);
  // Свіжа відмітка прийшла, поки застосунок відкритий, — пігулка на мить підсвічується (і в блоці, і в шапці)
  if (at && lastTheirs && at !== lastTheirs) flashUntil = Date.now() + 1500;
  if (at) lastTheirs = at;
  const fresh = at && Date.now() - at <= FRESH;
  // Сьогодні — пульс біжить; учора — блідий і спокійний; давніше — сіра рівна лінія
  const age = !at ? 'none' : isToday(at) ? 'today' : fresh ? 'old' : 'stale';
  // Моя відмітка коротко в рядку з його — «Ты 08:12 ✓»; видно весь день, навіть коли він відмітився пізніше:
  // по ній видно, коли я сам писав, що все гаразд
  const short = mineInlineOn();
  const mineToday = c.mine && isToday(c.mine);
  const seenWord = c.mineSeen ? `${she ? 'она увидела' : 'он увидел'}` : `${she ? 'она' : 'он'} ещё не ${she ? 'видела' : 'видел'}`;
  const mineShort = short && mineToday ? h('button', {
    type: 'button', class: 'checkin-mine is-short', 'aria-label': `Твоя отметка в ${hhmm(c.mine)}: ${seenWord}`,
    onclick: () => toast(`👌 Твоя отметка в ${hhmm(c.mine)} — ${seenWord}`),
  }, `Ты ${MOODS[c.mineMood] ? `${c.mineMood} ` : ''}${hhmm(c.mine)}`, c.mineSeen ? h('b', { 'aria-hidden': 'true' }, ' ✓') : null) : null;
  return h('div', { class: `checkin-status${short ? ' is-short' : ''}` },
    // Коротко «вчера» / «21 дек», а повністю — тапом
    h('span', { class: `checkin-theirs is-${age}${Date.now() < flashUntil ? ' is-fresh' : ''}`,
      onclick: (e) => { if (at && !e.target.closest('.chat-here')) toast(`👌 ${she ? 'Она отметилась' : 'Он отметился'} ${isToday(at) ? `сегодня в ${hhmm(at)}` : when(at)}`); } },
      h('span', { class: 'checkin-pulse', html: fresh ? PULSE : FLAT }),
      // Коротко: «Он 👌», а з настроєм — його значок замість 👌 і слово поруч (у згорнутому слово ховається)
      fresh ? h('b', { 'aria-label': `${she ? 'Она' : 'Он'} в порядке` }, h('span', { class: 'checkin-who' }, `${she ? 'Она' : 'Он'} `), MOODS[c.theirsMood] ? c.theirsMood : '👌',
        MOODS[c.theirsMood] ? h('span', { class: 'checkin-moodword' }, ` ${MOODS[c.theirsMood][she ? 1 : 0]}`) : null)
        : h('span', {}, at ? (she ? 'Отмечалась' : 'Отмечался') : 'Отметок пока не было'),
      // «сегодня в» у згорнутому рядку ховається — лишається час
      at ? h('span', { class: 'checkin-when' }, ...(isToday(at) ? [h('span', { class: 'checkin-day' }, 'сегодня в '), hhmm(at)] : [new Date(at).toDateString() === new Date(Date.now() - 864e5).toDateString() ? 'вчера' : dayShort(at)])) : null,
      hereNote()),
    // На пробу: «уведомления выключены» — значком 🔕 одразу за його пігулкою, повний текст — тапом
    short && DATA.partnerPush === false ? h('button', {
      type: 'button', class: 'checkin-nopush is-icon', 'aria-label': `У ${she ? 'неё' : 'него'} выключены уведомления`,
      onclick: () => toast(`🔕 У ${she ? 'неё' : 'него'} выключены уведомления: ${she ? 'она' : 'он'} увидит, только когда откроет Радовалку`),
    }, '🔕') : null,
    loveOffChip(),
    mineShort,
    // Спитали «как ты?» — відповісти одним тапом смайликом (це й відмітка «в порядке» з настроєм)
    c.asked ? h('span', { class: 'checkin-asked' }, `💬 ${she ? 'Она' : 'Он'} спрашивает, как ты:`, answerRow()) : null,
    // Моя сьогоднішня відмітка і чи її вже побачили
    !short && mineToday ? h('span', { class: 'checkin-mine' },
      `👌 ты в ${hhmm(c.mine)}${MOODS[c.mineMood] ? ` ${c.mineMood}` : ''}`,
      c.mineSeen ? h('b', {}, ` · ${she ? 'увидела' : 'увидел'} ✓`) : null) : null,
    !short && DATA.partnerPush === false ? h('span', { class: 'checkin-nopush' }, `🔕 У ${she ? 'неё' : 'него'} выключены уведомления`) : null,
    n ? h('span', { class: 'checkin-wait' }, `📮 Ждёт связи: ${n === 1 ? 'одно письмо' : `${n} ${n < 5 ? 'письма' : 'писем'}`}`) : null);
}

// Значок «Как ты?»: залита хмаринка кольором пульсу з білим знаком питання
const ASK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="ask-cloud" d="M12 3C6.8 3 3 6.4 3 10.6c0 2.3 1.2 4.4 3.1 5.8L5.3 20l4.1-2.2c.8.2 1.7.3 2.6.3 5.2 0 9-3.4 9-7.5S17.2 3 12 3z"/><path class="ask-q" d="M9.6 8.2a2.5 2.5 0 0 1 4.9.7c0 1.6-2.4 2-2.4 3.4"/><circle class="ask-dot" cx="12.1" cy="15" r="1.2"/></svg>';

// Відповідь на «как ты?» смайликами: один рядок, а не влазять — стрічкою, як усі стрічки застосунку
function answerRow() {
  const row = h('div', { class: 'checkin-answer' }, ...PICK.map((e) => h('button', {
    type: 'button', class: 'react-opt', 'aria-label': `Ответить: ${e}`,
    onclick: (ev) => { burst(ev.currentTarget, e, 8); row.querySelectorAll('button').forEach((b) => { b.disabled = true; }); checkIn(e); },
  }, e)));
  ribbon(row);
  return row;
}

// «Как ты?»: другому push, у якому «👌 Я в порядке» — одним тапом, не відкриваючи застосунок
function askBtn(she) {
  const btn = h('button', {
    type: 'button', class: 'checkin-ask', 'aria-label': `Спросить, как ${she ? 'она' : 'он'}`, title: 'Как ты?',
    onclick: async () => {
      btn.disabled = true;
      const asked = iAmHe() ? 'Спросил' : 'Спросила';
      try {
        const r = await send('checkin/ask', 'POST', {});
        // Пішло — хмаринка підстрибує
        if (!r.again) { btn.classList.remove('is-sent'); void btn.offsetWidth; btn.classList.add('is-sent'); document.dispatchEvent(new CustomEvent('radovalka:marked')); }
        if (r.again) toast(`Уже ${asked.toLowerCase()} — ${she ? 'она' : 'он'} ответит одним тапом`);
        else if (!r.reaches) toast(`У ${she ? 'неё' : 'него'} выключены уведомления — увидит, когда откроет Радовалку`);
        else toast(`${asked} 🫶 ${cap(she ? 'она' : 'он')} ответит одним тапом`);
      } catch {
        toast('Не получилось — нет связи');
      }
      btn.disabled = false;
    },
  }, h('span', { class: 'ask-icon', html: ASK }));
  return btn;
}

// Довге натискання на 👌 — вибрати настрій; після нього клік не має ще й відмітити без настрою
function holdForMood(btn) {
  let timer = 0;
  let held = false;
  btn.classList.add('is-hold');
  btn.addEventListener('pointerdown', () => {
    held = false;
    clearTimeout(timer);
    timer = setTimeout(() => { held = true; navigator.vibrate?.(15); openMoods(btn); }, 450);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => clearTimeout(timer));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', (e) => { if (held) { held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  return btn;
}

function openMoods(btn) {
  document.querySelector('.react-layer')?.remove();
  const r = btn.getBoundingClientRect();
  const close = () => layer.remove();
  // Палець, що щойно відпустили після довгого натискання, теж «клацає» — перші пів секунди ні шар, ні смайлики не реагують
  const opened = Date.now();
  const fresh = () => Date.now() - opened < 500;
  const pick = h('div', { class: 'react-pick mood-pick', role: 'menu', 'aria-label': 'Как ты?' },
    ...MOOD_PICK.map((e) => h('button', {
      type: 'button', role: 'menuitem', class: `react-opt${e === STORM ? ' is-storm' : ''}`,
      'aria-label': e === STORM ? '⛈️ Злюсь — гроза, пока не снимешь' : e,
      onclick: (ev) => { ev.stopPropagation(); if (fresh()) return; burst(ev.currentTarget, e, 8); close(); btn.disabled = true; btn.classList.add('is-beat'); checkIn(e); },
    }, e)));
  const layer = h('div', { class: 'react-layer', onclick: () => { if (!fresh()) close(); } }, pick);
  document.body.append(layer);
  // Android на довге натискання ще й виділяє текст під пальцем — прибрати, якщо встиг
  getSelection()?.removeAllRanges();
  setTimeout(() => getSelection()?.removeAllRanges(), 120);
  const w = pick.offsetWidth;
  pick.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  // Над кнопкою цілком (у вікні два рядки) — щоб палець не опинився на смайлику; нема місця згори — під кнопкою
  const ph = pick.offsetHeight;
  pick.style.top = `${r.top > ph + 16 ? r.top - ph - 8 : r.bottom + 8}px`;
}

const OK_LABEL = () => `Я в порядке: один тап, и ${who().partner} узнает, что всё хорошо. Подержи — добавить настроение`;

// 👌 «Я в порядке»: та сама кнопка в блоці й у шапці
function okBtn(cls) {
  // У грозі на кнопці — ⛈️: тап знімає грозу звичайною відміткою
  const storm = !!DATA.checkins?.mineStorm;
  const btn = h('button', {
    type: 'button', class: `ok-btn ${cls}${storm ? ' is-storm' : ''}`,
    'aria-label': storm ? `Ты злишься ⛈️ Тап — снять грозу и отметить «Я в порядке»` : OK_LABEL(),
    onclick: () => { btn.disabled = true; btn.classList.add('is-beat'); checkIn(); },
  }, h('span', { class: 'ok-face', 'aria-hidden': 'true' }, storm ? STORM : '👌'));
  return holdForMood(btn);
}

// ❤️ «Люблю тебя»: один тап — другому push і рядок «💞 Люблю тебя!» у чаті (те саме сердечко, що у «Вместе»)
function loveBtn() {
  const partner = who().partner;
  const btn = h('button', {
    type: 'button', class: 'love-btn', 'aria-label': `Люблю тебя: один тап, и ${partner} узнает`, title: 'Люблю тебя',
    onclick: async () => {
      btn.disabled = true;
      btn.classList.add('is-beat');
      burst(btn, '❤️', 8);
      try {
        const r = await deliver('love', 'together/heart', { quick: true });
        if (r.queued) toast('Нет связи. «Люблю тебя» уйдёт само, когда будет интернет');
        else if (r.again) toast('Уже летит ❤️ Следующее можно через полминуты');
        else if (!r.reaches) toast(`Отправлено ❤️ ${cap(partner)} увидит, когда откроет Радовалку`);
        else toast(`${cap(partner)} узнает ❤️`);
        if (!r.queued && !r.again) document.dispatchEvent(new CustomEvent('radovalka:marked'));
      } catch {
        toast('Не получилось — попробуй ещё раз');
      }
      // Дати серцю добитись
      setTimeout(() => { btn.disabled = false; btn.classList.remove('is-beat'); }, 700);
    },
  }, h('span', { class: 'checkin-heart', html: `<i class="ch-beat">${HEART}</i>` }));
  return btn;
}

// Підказка про настрій — один раз, після першої звичайної відмітки
const MOOD_TIP = 'radovalka:mood-tip';
function moodTip() {
  try {
    if (localStorage.getItem(MOOD_TIP)) return '';
    localStorage.setItem(MOOD_TIP, '1');
    return ' Подержи 👌, чтобы добавить настроение';
  } catch { return ''; }
}

// Кнопка на «Письмах» і ярлик з іконки (?do=checkin) — одне й те саме
export async function checkIn(mood = null) {
  const at = Date.now();
  const partner = who().partner;
  const was = DATA.checkins?.mineStorm || null;
  const storm = mood === STORM;
  // Нова відмітка: «увидела ✓» ще нема, «как ты?» уже відповіли; гроза — з першої «⛈️», інша відмітка її знімає
  DATA.checkins = {
    ...DATA.checkins, mine: at, mineMood: mood, mineSeen: false, asked: null, mineStorm: storm ? was || at : null,
    // Гроза минула — зонтик складено
    ...(storm ? {} : { mineUmbrella: null }),
    // Зняв грозу — веселка одразу, не чекаючи сервера
    ...(was && !storm ? { rainbow: { at, by: DATA.side } } : {}),
  };
  stormSync();
  const tip = mood ? '' : moodTip();
  try {
    const r = await deliver('checkin', 'checkin', mood ? { at, mood } : { at });
    // Рядок «Я в порядке» у чаті — одразу, не чекаючи живого оновлення
    if (!r.queued) document.dispatchEvent(new CustomEvent('radovalka:marked'));
    if (r.queued) toast(`Нет связи. Отметка уйдёт сама, когда будет интернет, — с временем ${hhmm(at)}`);
    else if (storm && !was) toast(`⛈️ Гроза. ${cap(partner)} не сможет позвонить, а ${iAmHe() ? 'её' : 'его'} письма подождут. Снять — тап по ⛈️`);
    else if (was && !storm) toast(`🌤 Гроза прошла${r.held ? `. Пока она шла, пришло ${r.held} ${lettersWord(r.held)}` : ''}`);
    else if (mood === LOVE) toast(`💐 ${cap(partner)} увидит цветы`, { label: '💌 Записка', run: () => import('./lovenote.js').then((m) => m.writeLoveNote(r.at || at)) }, 6000);
    else if (WEATHER[mood]) toast(`${{ snow: '🌨 Метель', heat: '☀️ Жара', mind: '🌪 Вихрь мыслей' }[WEATHER[mood]]} у вас обоих до твоей следующей отметки. ${cap(partner)} ${r.sent ? 'узнает сразу' : 'увидит, когда откроет Радовалку'}`);
    else if (r.sent) toast(`${cap(partner)} узнает 👌${tip}`);
    else if (!r.reaches) toast(`Отмечено. ${cap(who().partner)} увидит, когда откроет Радовалку`);
    else toast(`Отмечено 👌${tip}`);
  } catch {
    toast('Не получилось — попробуй ещё раз');
  }
  // Дати значку дограти, потім перемалювати рядок
  setTimeout(paint, 700);
}

// Над заголовком «Писем»: рядок стану, під ним в один ряд «Я в порядке» і повзунок «Нужна помощь».
// Згорнутий блок переїжджає в шапку: ❤ 👌 ❓ 🆘 ˅ праворуч від «Радовалки», стан — рядком під нею. Кожен телефон пам'ятає своє
const FOLD = 'radovalka:checkin-folded';
const isFolded = () => { try { return localStorage.getItem(FOLD) === '1'; } catch { return false; } };
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
const UNFOLD = 'Развернуть: «Я в порядке» и «Нужна помощь»';

// Поки на екрані картка SOS, блок сам згорнутий — інакше на малому телефоні «Написать…» їде під вкладки.
// Розгорнула вручну — до кінця цього SOS лишається розгорнутим
let sosOpened = false;
const sosOn = sosShown;
const theRow = () => document.querySelector('.checkin-row');

function paintFold(row = theRow()) {
  if (!row) return;
  const on = isFolded() || (sosOn() && !sosOpened);
  row.classList.toggle('is-folded', on);
  const fold = row.querySelector('.checkin-fold');
  fold?.setAttribute('aria-expanded', String(!on));
  fold?.setAttribute('aria-label', on ? UNFOLD : 'Свернуть в шапку');
  paintTop(row);
}

function setFold(on) {
  if (!on && sosOn()) sosOpened = true;
  try { localStorage.setItem(FOLD, on ? '1' : '0'); } catch { /* приватне вікно — просто не запам'ятає */ }
  paintFold();
}

// Розгорнули плашку купона — шапка звільняє для неї місце
document.addEventListener('radovalka:fold-checkin', () => setFold(true));

// Шапка: заповнена, поки блок згорнутий (клас .has-checkin на .top) — розгорнутий не дублює стан і кнопки.
// Блок однаковий на всіх вкладках
function paintTop(row = theRow()) {
  const box = document.getElementById('top-checkin');
  const status = document.getElementById('top-status');
  if (!box || !status) return;
  const on = !!row?.classList.contains('is-folded');
  // Клас, а не body:has(...): :has на body змушував перераховувати стилі всієї сторінки на кожній вставці (гальмувало «Написать…»)
  document.querySelector('.top')?.classList.toggle('has-checkin', on);
  if (!on) { box.replaceChildren(); status.replaceChildren(); return; }
  status.replaceChildren(statusLine());
  const toSos = () => {
    setFold(false);
    theRow()?.querySelector('.sos-thumb')?.focus();
  };
  box.replaceChildren(
    loveBtn(),
    // Другий спитав «как ты?» — крапка на 👌: відповідь — тап по ньому
    okBtn(`top-ok${DATA.checkins?.asked ? ' is-asked' : ''}`),
    // «Как ты?» — значком одразу праворуч від 👌
    askBtn(who().partner === 'она'),
    // 🆘 у шапці лише розгортає: сигнал іде тільки повзунком, щоб не натиснути випадково
    h('button', { type: 'button', class: 'top-sos', 'aria-label': 'Нужна помощь — открыть ползунок', onclick: toSos }, '🆘'),
    h('button', { type: 'button', class: 'top-fold', html: CHEVRON, 'aria-expanded': 'false', 'aria-label': UNFOLD, onclick: () => setFold(false) }));
}

// «⛈️ Злюсь» — плашка під шапкою чату: у того, хто злиться, — що він увімкнув; у другого — що не можна і що буде з листом
const since = (ms) => (isToday(ms) ? hhmm(ms) : `${dayMonth(ms)}, ${hhmm(ms)}`);
export function stormNote() {
  const c = DATA.checkins || {};
  const she = who().partner === 'она';
  const box = h('div', { class: 'storm-note', role: 'status' });
  if (c.theirsStorm) {
    box.append(h('p', {},
      `⛈️ ${she ? 'Она злится' : 'Он злится'} · с ${since(c.theirsStorm)}`,
      h('small', {}, 'Позвонить нельзя. Письмо можно написать — придёт, когда гроза пройдёт'),
      c.theirsUmbrella
        ? h('small', { class: 'storm-umb-on' }, `☂️ Ты держишь над ${she ? 'ней' : 'ним'} зонтик · с ${since(c.theirsUmbrella)}`)
        : umbrellaBtn(she)));
    if (c.theirsUmbrella) umbrellaOn(box.lastChild, c.theirsUmbrella);
  }
  if (c.mineStorm) {
    box.append(h('p', {},
      `⛈️ Ты злишься · с ${since(c.mineStorm)}`,
      h('small', {}, `${she ? 'Она не может' : 'Он не может'} позвонить, ${she ? 'её' : 'его'} письма придут, когда гроза пройдёт. Снять — тап по ⛈️`),
      c.mineUmbrella ? h('small', { class: 'storm-umb-on' }, `☂️ ${she ? 'Она держит' : 'Он держит'} над тобой зонтик · с ${since(c.mineUmbrella)}`) : ''));
    if (c.mineUmbrella) umbrellaOn(box.lastChild, c.mineUmbrella);
  }
  box.hidden = !box.childElementCount;
  return box;
}

// Гроза в когось із двох: фон (окремий модуль — вантажиться лише в грозу), сірі кнопки дзвінка, плашка, «Написать…»
// Зонтик над плашкою: рожево-лавандовий купол, ручка-гачок
const UMB = '<svg viewBox="0 0 100 92" aria-hidden="true">'
  + '<defs><linearGradient id="umb-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7B8D2"/><stop offset="1" stop-color="#C9B6F2"/></linearGradient></defs>'
  + '<g class="umb-top"><path d="M50 3V9" stroke="#F1E6D6" stroke-width="2.6" stroke-linecap="round"/>'
  + '<path d="M5 46C9 22 28 8 50 8S91 22 95 46Q84 38 72.5 46Q61 38 50 46Q39 38 27.5 46Q16 38 5 46Z" fill="url(#umb-g)"/>'
  + '<path d="M50 9Q38 24 27.5 46M50 9V46M50 9Q62 24 72.5 46" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.3"/></g>'
  + '<path d="M50 46V80Q50 88 42.5 88Q36 88 35.5 81.5" fill="none" stroke="#F1E6D6" stroke-width="3.4" stroke-linecap="round"/></svg>';
let umbSeen = 0;
function umbrellaOn(p, at) {
  p.classList.add('has-umb');
  const el = h('i', { class: `storm-note-umb${at !== umbSeen ? ' is-opening' : ''}`, html: UMB });
  umbSeen = at;
  p.append(el);
}

// «☂️ Подержать зонтик»: другому без push і звуку — над ним у грозі тихо зʼявиться зонтик. Раз за грозу
function umbrellaBtn(she) {
  const btn = h('button', {
    type: 'button', class: 'storm-umb',
    onclick: async () => {
      btn.disabled = true;
      try {
        const r = await send('checkin/umbrella', 'POST', {});
        if (r.storm === false) { toast(`Гроза уже прошла — ${she ? 'можно ей' : 'можно ему'} звонить и писать`); return; }
        DATA.checkins = { ...DATA.checkins, theirsUmbrella: r.at };
        stormSync();
        if (!r.again) toast(`☂️ Держишь зонтик. ${she ? 'Она увидит' : 'Он увидит'} его над собой, когда откроет Радовалку`);
      } catch {
        toast('Не получилось — нет связи');
      } finally {
        btn.disabled = false;
      }
    },
  }, '☂️ Подержать зонтик');
  return btn;
}

// Після грози — веселка до кінця дня: гроза сьогодні минула, а нової нема
let stormKey = '';
let bowTimer = 0;
let noteOn = false;
// Погода від настрою: свіжіша з двох сьогоднішніх відміток 🥶/🥵/🤯 — до наступної відмітки того, хто поставив; гроза важливіша.
// «🥰 Скучаю» — так само: квіти й сердечка, поки той, хто поставив, не відмітиться інакше (з 0.7.254; раніше — до кінця дня)
const LOVE = '🥰';
const WEATHER = { '🥶': 'snow', '🥵': 'heat', '🤯': 'mind', [LOVE]: 'love' };
// Квіти, прибрані кнопкою «💐 ✕», — час тієї відмітки «🥰»: нова «🥰» знову з квітами
const LOVE_OFF = 'radovalka:love-off';
const loveOff = () => { try { return localStorage.getItem(LOVE_OFF) || ''; } catch { return ''; } };
const weatherMarks = (c) => [[c.mine, c.mineMood], [c.theirs, c.theirsMood]]
  .filter(([at, mood]) => at && WEATHER[mood] && isToday(at)).sort((a, b) => b[0] - a[0]);
const weatherOf = (c) => {
  if (c.mineStorm || c.theirsStorm) return '';
  const off = loveOff();
  const [top] = weatherMarks(c).filter(([at, mood]) => !(mood === LOVE && String(at) === off));
  return top ? WEATHER[top[1]] : '';
};
function loveOffNow() {
  const [top] = weatherMarks(DATA.checkins || {});
  if (top?.[1] !== LOVE) return;
  try { localStorage.setItem(LOVE_OFF, String(top[0])); } catch { /* приватне вікно */ }
  stormSync();
}
// «💐 ✕» за пігулкою, поки йдуть квіти: прибрати їх у себе до наступної «🥰»
function loveOffChip() {
  if (weatherOf(DATA.checkins || {}) !== 'love') return null;
  return h('button', {
    type: 'button', class: 'checkin-loveoff', title: 'Убрать цветы', 'aria-label': 'Убрать цветы',
    onclick: () => { document.querySelectorAll('.checkin-loveoff').forEach((b) => b.remove()); loveOffNow(); },
  }, '💐✕');
}
const bowOn = (c) => !c.mineStorm && !c.theirsStorm && !!c.rainbow && isToday(c.rainbow.at) && !weatherOf(c);
function stormSync() {
  const c = DATA.checkins || {};
  const html = document.documentElement;
  html.classList.toggle('is-storm-them', !!c.theirsStorm);
  html.classList.toggle('is-storm-me', !!c.mineStorm);
  const bow = bowOn(c);
  const wx = weatherOf(c);
  const sky = `${c.mineStorm || ''}|${c.theirsStorm || ''}`;
  const key = `${sky}|${bow ? 1 : ''}|${wx}`;
  document.querySelector('.storm-note')?.replaceWith(stormNote());
  // Конверт із запискою в букеті — від того, чиї квіти; текст міг прийти й без зміни погоди
  if (wx === 'love' || noteOn) import('./lovenote.js').then((m) => { noteOn = wx === 'love'; m.loveNoteSync(c, wx); }).catch(() => {});
  if (key === stormKey) return;
  const on = !!(c.mineStorm || c.theirsStorm);
  const was = /[^|]/.test(stormKey);
  const changed = !stormKey.startsWith(`${sky}|`);
  stormKey = key;
  if (on || bow || was) import('./storm.js').then((m) => { m.storm(on); m.rainbow(bow); }).catch(() => {});
  if (wx || was) import('./weather.js').then((m) => m.weather(wx)).catch(() => {});
  // Опівночі веселка й погода йдуть самі, навіть якщо застосунок увесь час відкритий
  clearTimeout(bowTimer);
  if (bow || wx) {
    const midnight = new Date();
    midnight.setHours(24, 0, 1, 0);
    bowTimer = setTimeout(stormSync, midnight.getTime() - Date.now());
  }
  if (changed) document.dispatchEvent(new CustomEvent('radovalka:storm'));
}
// Після проби в «Отладке» — знову як насправді
export function stormRestore() {
  const c = DATA.checkins || {};
  import('./storm.js').then((m) => { m.storm(!!(c.mineStorm || c.theirsStorm)); m.rainbow(bowOn(c)); }).catch(() => {});
  import('./weather.js').then((m) => m.weather(weatherOf(c))).catch(() => {});
  stormKey = '';
  stormSync();
}

export function checkinRow() {
  stormSync();
  const row = h('div', { class: 'checkin-row' });
  const fold = h('button', { type: 'button', class: 'checkin-fold', html: CHEVRON, onclick: () => setFold(true) });
  // «Как ты?» — у ряду кнопок, між «Я в порядке» і повзунком SOS
  row.append(statusLine(), h('div', { class: 'checkin-strip' }, loveBtn(), okBtn('checkin-btn'), askBtn(who().partner === 'она'), sosSlider(), fold));
  paintFold(row);
  return row;
}

document.addEventListener('radovalka:sos', () => { if (!sosOn()) sosOpened = false; paintFold(); });

// Перемалювати стан і кнопку; повзунок не чіпаємо — його можуть саме тягнути
export function paint() {
  stormSync();
  const row = theRow();
  if (!row) return;
  row.querySelector('.checkin-status').replaceWith(statusLine());
  row.querySelector('.checkin-btn').replaceWith(okBtn('checkin-btn'));
  paintTop(row);
}

document.addEventListener('radovalka:outbox', paint);
document.addEventListener('radovalka:partner-push', paint);
document.addEventListener('radovalka:geostorm', paintSky);
document.addEventListener('radovalka:wx', paintSky);
