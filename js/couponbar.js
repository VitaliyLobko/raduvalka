// «💌 Он предъявил купон» — плашка вгорі чату в того, хто виконує: не змахується, з кожним днем без відповіді неспокійніша.
// Без відповіді — спершу вузька смужка із заголовком, тап розгортає кнопки.
// «Исполню» — вузька смужка до «Исполнено ✓» другого; «При встрече» — спить до дня зустрічі (уже разом — «На днях», 3 дні); «Не сейчас» — тиждень тиші.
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

function draw() {
  if (!box) return;
  // Спершу свіжа пропозиція (доба), далі купони без відповіді, давніші пропозиції й обіцяне; серед рівних — найдавніший
  const rank = ({ c, look }) => (look.mode === 'offer' ? (Date.now() - c.at < DAY ? 0 : 2) : look.mode === 'ask' ? 1 : 3);
  const up = [...dueCoupons().map((c) => withPending(c)).filter((c) => !c.done)
    .map((c) => ({ c, look: lookOf(c, DATA.together?.meet) })).filter((x) => x.look),
  ...hotOffers().map((c) => ({ c: { ...c, src: 'offer', asked: c.at }, look: { mode: 'offer', grow: 0 } }))]
    .sort((a, b) => rank(a) - rank(b) || (a.c.asked || 0) - (b.c.asked || 0));
  const top = up[0];
  const p = who().partner;
  const sig = top ? JSON.stringify([idOf(top.c), top.look, up.length, wide, open, peek, nudgedLately(top.c), p, isTogether()]) : '';
  if (sig === shown && box.childElementCount === (top ? 1 : 0)) return;
  shown = sig;
  box.hidden = !top;
  if (!top) { box.replaceChildren(); return; }
  const { c, look } = top;
  const she = p === 'она';
  const more = up.length > 1 ? ` · ещё ${up.length - 1}` : '';
  if (look.mode === 'offer') { box.replaceChildren(offerCard(c, she, more)); return; }
  const strip = look.mode === 'strip' && wide !== idOf(c);
  const mini = !strip && open !== idOf(c) && wide !== idOf(c);
  const card = h('div', { class: `cdue-card${strip ? ' is-strip' : ''}${mini ? ' is-mini' : ''}`, 'data-grow': String(look.grow), role: 'group', 'aria-label': 'Предъявленный купон' });
  if (strip) {
    const done = nudgedLately(c);
    card.append(
      h('button', { type: 'button', class: 'cdue-title', onclick: () => { wide = idOf(c); draw(); } }, `${look.meet ? '💌 Встреча! Твой ход' : `💌 Ты обещал${she ? '' : 'а'}`}${more}`),
      h('button', { type: 'button', class: 'cdue-btn is-main', disabled: done, onclick: async (e) => { e.currentTarget.disabled = true; await nudgeCoupon(c); draw(); } }, done ? 'Напомнили ✓' : `Сделано — напомни ${she ? 'ей' : 'ему'}`),
    );
  } else {
    card.append(
      h('button', { type: 'button', class: 'cdue-title', 'aria-expanded': String(!mini), onclick: () => {
        open = mini ? idOf(c) : '';
        wide = '';
        // Розгорнутий «Я в порядке» й плашка з кнопками разом не влазять на малий екран
        if (mini) document.dispatchEvent(new CustomEvent('radovalka:fold-checkin'));
        draw();
      } }, `💌 ${she ? 'Она предъявила' : 'Он предъявил'} купон${mini ? more : ''}`),
      ...(mini ? [] : [h('p', { class: 'cdue-sub' }, h('button', { type: 'button', class: 'cdue-view', onclick: () => view(c) }, '👁 Посмотреть'), ` · делаешь ты 😏${more}`),
      h('div', { class: 'cdue-acts' }, ...answers().map(([ans, text]) => h('button', {
        type: 'button', class: `cdue-btn${ans === 'yes' ? ' is-main' : ''}`, onclick: async () => {
          card.querySelectorAll('.cdue-btn').forEach((b) => { b.disabled = true; });
          await answerCoupon(c, ans);
          wide = '';
          open = '';
          shown = '';
          draw();
        },
      }, text)))]),
    );
  }
  stubborn(card);
  box.replaceChildren(card);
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
