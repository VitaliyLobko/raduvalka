// Купон на зустріч з «🎫 Лотереи», «🔐 Сейфа» і «🔥 Совпадёт?» на весь екран: карта, чий хід, «Предъявить» і «Было жарко» (1–5).
// Лотерея: предʼявляє й оцінює той, кому виконують (mine — виконую я). «Совпадёт?»: купон спільний (both) — будь-хто
import { who } from './data.js';
import { send } from './api.js';
import { h, toast, reduceMotion } from './ui.js';
import { burst } from './fx.js';
import { hotCardFace } from './hotcard.js';

const her = () => (who().partner === 'она' ? 'ей' : 'ему');

// Чий хід — одним рядком
export function couponTip(c) {
  const p = who().partner;
  if (c.done) return c.stars ? `✓ Исполнено — 🔥${'★'.repeat(c.stars)}` : '✓ Исполнено';
  if (c.both) return c.claimed ? '📩 Предъявлен — исполняете вместе, потом поставьте звёзды' : 'Общий купон: предъявить может любой из вас';
  if (c.mine) return c.claimed ? `📩 ${p === 'она' ? 'Она предъявила' : 'Он предъявил'} купон. Твой ход: исполни 😏` : `⏳ Ждём, когда ${p} предъявит. Исполняешь ты`;
  return c.claimed ? `📩 Предъявлено. Ждём, когда ${p} исполнит, потом поставь звёзды` : 'Твой ход: предъяви купон здесь или на встрече 😏';
}

// Запит за джерелом купона
function call(c, act, stars) {
  if (c.src === 'hot') return send('hot/coupon', 'POST', { id: c.game, i: c.i, act, ...(stars ? { stars } : {}) }).then((r) => r.coupon);
  if (c.src === 'safe') return send(`safe/${act}`, 'POST', { id: c.id, ...(stars ? { stars } : {}) }).then((r) => ({ claimed: r.safe.claimed, done: r.safe.done, stars: r.safe.stars }));
  return send(`ticket/${act}`, 'POST', { id: c.id, ...(stars ? { stars } : {}) }).then((r) => ({ claimed: r.ticket.claimed, done: r.ticket.done, stars: r.ticket.stars }));
}

export function couponShow(c, onChange = () => {}) {
  const text = String(c.text || '').replace(/^(🔥|🎫|🔐)\s*/, '');
  const can = !c.done && (c.both || !c.mine);
  const tip = h('p', { class: 'cp-tip' }, couponTip(c));
  const face = hotCardFace({ level: c.level || 'hot', label: c.both ? 'ОБЩИЙ КУПОН' : 'КУПОН', text });
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const update = (res) => { Object.assign(c, res); tip.textContent = couponTip(c); onChange(c); document.dispatchEvent(new CustomEvent('radovalka:marked')); };
  const claim = can ? h('button', { type: 'button', class: 'btn btn-primary cp-claim', onclick: async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      update(await call(c, 'claim'));
      toast(`📩 Отправлено — ${who().partner} получит уведомление`);
      burst(layer, '💌', 10);
      btn.textContent = `📩 Напомнить ${her()}`;
    } catch (err) { toast(err?.status === 403 ? 'Этот купон предъявляешь не ты' : 'Не отправилось — нет связи'); }
    btn.disabled = false;
  } }, `📩 ${c.claimed ? 'Напомнить' : 'Предъявить'} ${her()}`) : null;
  const stars = can ? h('div', { class: 'dice-stars cp-stars', role: 'group', 'aria-label': 'Было жарко — оцени' },
    h('span', { class: 'dice-stars-label' }, '🔥 Было жарко?'),
    ...[1, 2, 3, 4, 5].map((k) => h('button', { type: 'button', class: 'dice-star', 'aria-label': `${k} из 5`, onclick: async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        update(await call(c, 'done', k));
        toast(`🔥 ${'★'.repeat(k)} — ${who().partner} узнает`);
        burst(layer, '🔥', 12);
        setTimeout(close, 600);
      } catch { btn.disabled = false; toast('Не отметилось — нет связи'); }
    } }, '★'))) : null;
  const layer = h('div', { class: 'cp-show', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Купон на встречу' },
    h('p', { class: 'cp-head' }, c.src === 'hot' ? '🔥 Обоим хочется' : '🎫 Купон из лотереи'),
    face, tip, stars, claim,
    h('button', { type: 'button', class: 'btn cp-close', onclick: () => close() }, 'Закрыть'));
  function close() {
    document.removeEventListener('keydown', onKey);
    layer.getAnimations().forEach((a) => a.cancel());
    layer.remove();
  }
  document.body.append(layer);
  document.addEventListener('keydown', onKey);
  if (!reduceMotion) face.animate([{ transform: 'rotateY(90deg) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'ease-out' });
}
