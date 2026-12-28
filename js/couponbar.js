// «💌 Он предъявил купон» — плашка вгорі чату в того, хто виконує: не змахується, з кожним днем без відповіді неспокійніша.
// Без відповіді — спершу вузька смужка із заголовком, тап розгортає кнопки.
// «Исполню» — кружок 💌 у шапці чату (тап — смужки обіцяного) до «Исполнено ✓» другого; «При встрече» — спить до дня зустрічі (уже разом — «На днях», 3 дні); «Не сейчас» — тиждень тиші.
// Тексту купона (18+) тут нема — лише за «Посмотреть»
import { DATA, who } from './data.js';
import { get } from './api.js';
import { h, toast, reduceMotion } from './ui.js';
import { dueCoupons, hotOffers } from './feed.js';
import { withPending, answerCoupon, nudgeCoupon, nudgedLately, offerHot } from './couponact.js';

const DAY = 864e5;
const QUIET = 7 * DAY;
const MAX_GROW = 3;
const SOON = 3 * DAY;
// Дати зустрічі нема — спитати знову, щоб купон не заснув назавжди
const NO_DATE = 30 * DAY;
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA');
// Уже разом: день зустрічі настав, нової дати нема
export const isTogether = (meet = DATA.together?.meet, now = Date.now()) => !!meet && dayKey(now) >= meet;
const answers = () => [['yes', '🔥 Исполню'], isTogether() ? ['soon', '📅 На днях'] : ['meet', '📅 При встрече'], ['no', '🙈 Не сейчас']];
const grown = (days) => Math.max(0, Math.min(MAX_GROW, Math.floor(days)));

// Як купон висить зараз: ask — чекає відповіді, strip — обіцяно; null — спить
export function lookOf(c, meet, now = Date.now()) {
  const since = c.ansAt || 0;
  if (c.ans === 'no') return now - since < QUIET ? null : { mode: 'ask', grow: grown((now - since - QUIET) / DAY) };
  if (c.ans === 'soon') return now - since < SOON ? null : { mode: 'strip', grow: grown((now - since - SOON) / DAY) };
  if (c.ans === 'meet') {
    if (meet) return isTogether(meet, now) ? { mode: 'strip', grow: 1, meet: dayKey(since) < meet } : null;
    return now - since < NO_DATE ? null : { mode: 'ask', grow: 0 };
  }
  if (c.ans === 'yes') return { mode: 'strip', grow: grown((now - since) / DAY - 2) };
  return { mode: 'ask', grow: grown((now - (c.asked || Date.parse(c.claimed))) / DAY) };
}

let box = null;
let shown = '';
// Яку плашку розгорнуто до кнопок: щоразу спершу згорнута, щоб не забирати екран
let open = '';
// Смужку тапнули — розгорнуто назад у картку (змінити відповідь чи подивитись)
let wide = '';
// Обіцяне згорнуте в кружок 💌 біля дзвінків; тап показує смужки на місці плашки
let promOpen = false;
let prom = null;
const PROM_MAX = 3;
const idOf = (c) => `${c.src}:${c.id}`;

async function view(c) {
  try {
    const { list } = await get('dice?coupons=1');
    const full = list.find((x) => (x.src || 'dice') === c.src && String(x.id) === String(c.id));
    if (!full) { toast('Купон уже изменился'); return; }
    if (c.src === 'dice') (await import('./dice.js')).diceShow(full, () => {}, { id: full.id });
    else (await import('./coupon.js')).couponShow(full);
  } catch { toast('Не открылось — нет связи'); }
}

// «✨ Она предлагает попробовать»: на відміну від купона не росте, не хитається й не заважає — «може» ще не згода.
// Текст (18+) — лише за «Посмотреть»
let peek = { id: '', text: '' };
function offerCard(c, she, more) {
  const id = idOf(c);
  const mini = open !== id;
  const card = h('div', { class: `cdue-card is-offer${mini ? ' is-mini' : ''}`, 'data-grow': '0', role: 'group', 'aria-label': 'Предложение попробовать' },
    h('button', { type: 'button', class: 'cdue-title', 'aria-expanded': String(!mini), onclick: () => {
      open = mini ? id : '';
      peek = { id: '', text: '' };
      if (mini) document.dispatchEvent(new CustomEvent('radovalka:fold-checkin'));
      draw();
    } }, `✨ ${she ? 'Она' : 'Он'} предлагает…${mini ? more : ''}`));
  if (mini) return card;
  const show = async () => {
    try {
      const x = (await get('hot/matches')).list.find((y) => y.ask?.game === c.game && y.ask.i === c.i);
      if (!x) { toast('Уже изменилось'); return; }
      peek = { id, text: x.text };
      draw();
    } catch { toast('Не открылось — нет связи'); }
  };
  card.append(h('p', { class: 'cdue-sub' }, peek.id === id ? `«${peek.text}»` : h('button', { type: 'button', class: 'cdue-view', onclick: show }, '👁 Посмотреть, что'), more),
    h('div', { class: 'cdue-acts' }, ...[['yes', '🔥 Давай'], ['no', 'Пока нет']].map(([act, text]) => h('button', {
      type: 'button', class: `cdue-btn${act === 'yes' ? ' is-main' : ''}`, onclick: async () => {
        card.querySelectorAll('.cdue-btn').forEach((b) => { b.disabled = true; });
        await offerHot(c, act);
        shown = '';
        draw();
      },
    }, text))));
  return card;
}

// Спробували змахнути — відпружинює назад
function stubborn(card) {
  let x0 = null;
  let y0 = 0;
  let dx = 0;
  card.style.touchAction = 'pan-y';
  card.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; dx = 0; });
  card.addEventListener('pointermove', (e) => {
    if (x0 === null) return;
    const move = e.clientX - x0;
    if (Math.abs(move) < 8 || Math.abs(move) < Math.abs(e.clientY - y0)) return;
    dx = Math.sign(move) * Math.min(90, Math.abs(move) * 0.6);
    card.style.translate = `${dx}px 0`;
  });
  const back = () => {
    if (x0 === null) return;
    x0 = null;
    card.style.translate = '';
    if (Math.abs(dx) < 30) return;
    if (!reduceMotion) card.animate([{ translate: `${dx}px 0` }, { translate: `${-dx / 3}px 0` }, { translate: `${dx / 8}px 0` }, { translate: '0 0' }], { duration: 420, easing: 'ease-out' });
    toast('Не-а 😏 Сам не уйду');
  };
  card.addEventListener('pointerup', back);
  card.addEventListener('pointercancel', back);
  card.addEventListener('pointerleave', back);
  // Після протягування — не тап
  card.addEventListener('click', (e) => { if (Math.abs(dx) >= 8) { e.stopPropagation(); e.preventDefault(); dx = 0; } }, true);
}

// Кружок «Ты обещал»: скільки обіцяно — цифрою, давнє — похитується
function paintProm(list) {
  if (!prom) return;
  prom.hidden = !list.length;
  if (!list.length) return;
  const n = list.length;
  prom.dataset.grow = String(Math.max(...list.map((x) => x.look.grow)));
  prom.setAttribute('aria-expanded', String(promOpen));
  prom.setAttribute('aria-label', `Ты обещал${who().partner === 'она' ? '' : 'а'}: ${n}`);
  prom.lastChild.textContent = String(n);
}
export function promiseBtn() {
  prom = h('button', {
    type: 'button', class: 'chat-prom', hidden: true, 'aria-expanded': 'false',
    onclick: () => { promOpen = !promOpen; wide = ''; draw(); },
  }, h('span', { 'aria-hidden': 'true' }, '💌'), h('b', { 'aria-hidden': 'true' }));
  return prom;
}

function stripCard(c, look, she, more) {
  const done = nudgedLately(c);
  return h('div', { class: 'cdue-card is-strip', 'data-grow': String(look.grow), role: 'group', 'aria-label': 'Обещанный купон' },
    h('button', { type: 'button', class: 'cdue-title', onclick: () => { wide = idOf(c); draw(); } }, `${look.meet ? '💌 Встреча! Твой ход' : `💌 Ты обещал${she ? '' : 'а'}`}${more}`),
    h('button', { type: 'button', class: 'cdue-btn is-main', disabled: done, onclick: async (e) => { e.currentTarget.disabled = true; await nudgeCoupon(c); draw(); } }, done ? 'Напомнили ✓' : `Сделано — напомни ${she ? 'ей' : 'ему'}`));
}

function askCard(c, look, she, more) {
  const mini = open !== idOf(c) && wide !== idOf(c);
  return h('div', { class: `cdue-card${mini ? ' is-mini' : ''}`, 'data-grow': String(look.grow), role: 'group', 'aria-label': 'Предъявленный купон' },
    h('button', { type: 'button', class: 'cdue-title', 'aria-expanded': String(!mini), onclick: () => {
      open = mini ? idOf(c) : '';
      wide = '';
      // Розгорнутий «Я в порядке» й плашка з кнопками разом не влазять на малий екран
      if (mini) document.dispatchEvent(new CustomEvent('radovalka:fold-checkin'));
      draw();
    } }, `💌 ${she ? 'Она предъявила' : 'Он предъявил'} купон${mini ? more : ''}`),
    ...(mini ? [] : [h('p', { class: 'cdue-sub' }, h('button', { type: 'button', class: 'cdue-view', onclick: () => view(c) }, '👁 Посмотреть'), ` · делаешь ты 😏${more}`),
      h('div', { class: 'cdue-acts' }, ...answers().map(([ans, text]) => h('button', {
        type: 'button', class: `cdue-btn${ans === 'yes' ? ' is-main' : ''}`, onclick: async (e) => {
          e.currentTarget.parentElement.querySelectorAll('.cdue-btn').forEach((b) => { b.disabled = true; });
          await answerCoupon(c, ans);
          wide = '';
          open = '';
          promOpen = false;
          shown = '';
          draw();
        },
      }, text)))]));
}

function draw() {
  if (!box) return;
  // Спершу свіжа пропозиція (доба), далі купони без відповіді й давніші пропозиції; серед рівних — найдавніший
  const rank = ({ c, look }) => (look.mode === 'offer' ? (Date.now() - c.at < DAY ? 0 : 2) : 1);
  const all = [...dueCoupons().map((c) => withPending(c)).filter((c) => !c.done)
    .map((c) => ({ c, look: lookOf(c, DATA.together?.meet) })).filter((x) => x.look),
  ...hotOffers().map((c) => ({ c: { ...c, src: 'offer', asked: c.at }, look: { mode: 'offer', grow: 0 } }))]
    .sort((a, b) => rank(a) - rank(b) || (a.c.asked || 0) - (b.c.asked || 0));
  const promised = all.filter((x) => x.look.mode === 'strip');
  const up = all.filter((x) => x.look.mode !== 'strip');
  if (!promised.length) promOpen = false;
  paintProm(promised);
  // Змінюють відповідь на обіцяне — лише його картка
  const one = promOpen && promised.find((x) => wide === idOf(x.c));
  const list = one ? [one] : promOpen ? promised.slice(0, PROM_MAX) : up.slice(0, 1);
  const rest = one ? 0 : (promOpen ? promised : up).length - list.length;
  const p = who().partner;
  const sig = list.length ? JSON.stringify([list.map((x) => [idOf(x.c), x.look, nudgedLately(x.c)]), rest, wide, open, peek, p, isTogether()]) : '';
  if (sig === shown && box.childElementCount === list.length) return;
  shown = sig;
  box.hidden = !list.length;
  const she = p === 'она';
  box.replaceChildren(...list.map(({ c, look }, i) => {
    const more = rest && i === list.length - 1 ? ` · ещё ${rest}` : '';
    if (look.mode === 'offer') return offerCard(c, she, more);
    const card = look.mode === 'strip' && !one ? stripCard(c, look, she, more) : askCard(c, look, she, more);
    stubborn(card);
    return card;
  }));
}

export function couponBar() {
  box = h('div', { class: 'cdue', hidden: true });
  shown = '';
  draw();
  return box;
}
// Стрічка дотягнулась чи змінилась черга без зв'язку — звірити
document.addEventListener('radovalka:fresh', draw);
document.addEventListener('radovalka:outbox', draw);
