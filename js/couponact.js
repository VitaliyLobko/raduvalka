// Дії з купоном (кубики, лотерея, сейф, «Совпадёт?») однакові на картках чату, на весь екран і в «Планах»:
// «Предъявить» — раз на добу й через чергу без зв'язку; зірки чекають кілька секунд — їх можна відмінити
import { DATA, who } from './data.js';
import { sexMark } from './circle.js';
import { refreshFeed } from './feed.js';
import { h, toast, hideToast } from './ui.js';
import { send } from './api.js';
import { deliver, rateLater, undoRate, pendingCoupon } from './outbox.js';

const DAY = 864e5;
const her = () => (who().partner === 'она' ? 'ей' : 'ему');

// hot — спільний купон: гра + номер питання; решта — id
const keyOf = (c) => (c.src === 'hot' ? `hot:${c.game}:${c.i}` : `${c.src}:${c.id}`);

function requestOf(c, act, stars) {
  const rate = stars ? { stars } : {};
  if (c.src === 'hot') return ['hot/coupon', { id: c.game, i: c.i, act, ...rate }];
  if (c.src === 'dice') return [act === 'claim' ? 'dice/claim' : 'duel/wish-done', { id: c.id, ...rate }];
  return [`${c.src}/${act}`, { id: c.id, ...rate }];
}

// Купон разом із тим, що ще лежить у черзі телефона
export function withPending(c) {
  const p = pendingCoupon(keyOf(c));
  return p ? { ...c, claimed: p.claimed || c.claimed, done: p.done || c.done, stars: p.stars || c.stars, ans: p.ans || c.ans, ansAt: p.ansAt || c.ansAt, nudged: p.nudged || c.nudged } : c;
}

const claimedLately = (c) => !!c.claimed && Date.now() - Date.parse(c.claimed) < DAY;
export const claimLabel = (c) => (claimedLately(c) ? '📩 Напомнить можно завтра' : `📩 ${c.claimed ? 'Напомнить' : 'Предъявить'} ${her()}`);
export const claimOff = claimedLately;

// Предʼявити: повертає час для картки або null, якщо сервер відмовив
export async function claimCoupon(c) {
  const [path, body] = requestOf(c, 'claim');
  try {
    const r = await deliver('coupon', path, body, 'POST', { key: keyOf(c), act: 'claim' });
    toast(r?.queued ? '📩 Связи нет — уйдёт само, когда появится' : `📩 Отправлено — ${who().partner} получит уведомление`);
    if (!r?.queued) document.dispatchEvent(new CustomEvent('radovalka:marked'));
    return new Date().toISOString();
  } catch (e) {
    toast(e?.status === 403 ? 'Этот купон предъявляешь не ты' : 'Не получилось — купон уже изменился');
    return null;
  }
}

// Той, хто виконує: відповідь на предʼявлений купон або «сделано — напомни отметить»
async function tell(c, act, extra, ok) {
  try {
    const r = await deliver('coupon', 'coupon', { src: c.src, id: c.src === 'hot' ? c.game : c.id, i: c.i, act, ...extra }, 'POST', { key: keyOf(c), act });
    toast(r?.queued ? 'Связи нет — уйдёт само, когда появится' : ok);
  } catch { toast('Купон уже изменился'); }
  // Плашка — зі свіжої стрічки (і коли купон уже виконано)
  await refreshFeed();
}
const ANSWERED = { yes: '🔥 Обещание принято', meet: '📅 Напомним в день встречи', soon: '📅 Напомним через 3 дня', no: '🙈 Спросим через неделю' };
export const answerCoupon = (c, ans) => tell(c, 'answer', { ans }, ANSWERED[ans]);
export const nudgeCoupon = (c) => tell(c, 'nudge', {}, `📣 ${who().partner === 'она' ? 'Она' : 'Он'} получит уведомление`);
// «Можно попробовать»: ask — предложить, yes / no — відповісти. Без черги: відповідь має сенс лише зараз. Повертає стан або null
export async function offerHot(c, act) {
  let state = null;
  try {
    ({ state } = await send('hot/offer', 'POST', { id: c.game, i: c.i, act }));
    toast({ sent: `💌 Отправлено — ${who().partner} увидит в чате`, yes: '🔥 Теперь это ваш купон — он в «Планах»', no: 'Хорошо, не сейчас' }[state]);
  } catch (e) { toast(e?.status ? 'Уже изменилось — посмотри ещё раз' : 'Не отправилось — нет связи'); }
  refreshFeed();
  return state;
}
export const nudgedLately = (c) => !!c.nudged && Date.now() - c.nudged < DAY;
// Хто виконує: me — я другому, them — другий мені, both — спільний, поки ніхто не предʼявив
export const doerOf = (c) => (c.mine || c.due ? 'me' : !c.both || c.due === false ? 'them' : 'both');
export function doerText(c) {
  const she = who().partner === 'она';
  return { me: `Ты делаешь ${her()}`, them: `${she ? 'Она' : 'Он'} делает тебе`, both: 'Общие — для двоих' }[doerOf(c)];
}
// Те саме значками: хто робить → кому
export function doerMark(c) {
  const d = doerOf(c);
  const they = DATA.side === 'vin' ? 'vona' : 'vin';
  const [from, to] = d === 'them' ? [they, DATA.side] : [DATA.side, they];
  return h('span', { class: `cdir is-${d}`, 'aria-hidden': 'true' }, sexMark(from), h('i', {}, d === 'both' ? '+' : '→'), sexMark(to));
}
// Тому, хто предʼявив: що відповів другий
export function answerText(c) {
  const she = who().partner === 'она';
  return { yes: `🔥 ${she ? 'Она обещала' : 'Он обещал'} исполнить`, meet: '📅 Ответ: при встрече', soon: '📅 Ответ: на днях', no: '🙈 Ответ: не сейчас' }[c.ans] || '';
}

// «Было жарко?» — п'ять зірок; після тапу — оцінка й «Отменить», поки вона не пішла. onChange(зірки, true — без зірок, null — відмінили)
export function rateBox(c, { cls = '', onChange = () => {} } = {}) {
  const box = h('div', { class: `dice-stars ${cls}`.trim(), role: 'group', 'aria-label': 'Было жарко — оцени' });
  const key = keyOf(c);
  const was = pendingCoupon(key);
  let given = was?.done ? was : null;
  let timer = null;
  const rate = (k) => {
    const [path, body] = requestOf(c, 'done', k);
    // Плашка «Отправлено» накрила б «Отменить»
    hideToast();
    given = rateLater(key, path, body, k);
    draw();
    onChange(k || true);
  };
  const undo = () => {
    if (!undoRate(given.qid)) { toast('Оценка уже ушла'); draw(); return; }
    given = null;
    draw();
    onChange(null);
  };
  function draw() {
    clearTimeout(timer);
    if (!given) {
      box.replaceChildren(h('span', { class: 'dice-stars-label' }, '🔥 Было жарко?'),
        ...[1, 2, 3, 4, 5].map((k) => h('button', { type: 'button', class: 'dice-star', 'aria-label': `${k} из 5`, onclick: () => rate(k) }, '★')),
        h('button', { type: 'button', class: 'dice-undo dice-done', onclick: () => rate(null) }, 'Исполнено ✓'));
      return;
    }
    const waits = pendingCoupon(key)?.qid === given.qid;
    const left = given.after - Date.now();
    const late = left < -3000;
    box.replaceChildren(h('span', { class: 'dice-given' }, given.stars ? `🔥 ${'★'.repeat(given.stars)}${'☆'.repeat(5 - given.stars)}` : '🔥 Исполнено'),
      waits && left > 0 ? h('button', { type: 'button', class: 'dice-undo', onclick: undo }, 'Отменить')
        : h('span', { class: 'dice-stars-label' }, waits && late ? 'уйдёт, когда появится связь' : '✓'));
    // Вікно відміни минуло — прибрати кнопку; ще за мить — сказати, якщо зв'язку нема
    if (waits && !late) timer = setTimeout(draw, left > 0 ? left + 30 : left + 3100);
  }
  draw();
  return box;
}
