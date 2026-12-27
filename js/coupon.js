// Купон на зустріч з «🎫 Лотереи», «🔐 Сейфа» і «🔥 Совпадёт?» на весь екран: карта, чий хід, «Предъявить» і «Было жарко» (1–5).
// Лотерея: предʼявляє й оцінює той, кому виконують (mine — виконую я). «Совпадёт?»: купон спільний (both) — будь-хто
import { who } from './data.js';
import { h, reduceMotion } from './ui.js';
import { burst } from './fx.js';
import { hotCardFace } from './hotcard.js';
import { withPending, claimCoupon, claimLabel, claimOff, rateBox, answerText, doerOf, doerMark } from './couponact.js';

const HEAD = { hot: '🔥 Обоим хочется', ticket: '🎫 Купон из лотереи', safe: '🔐 Купон из сейфа' };

// Чий хід — одним рядком
export function couponTip(c) {
  const p = who().partner;
  if (c.done) return c.stars ? `✓ Исполнено — 🔥${'★'.repeat(c.stars)}` : '✓ Исполнено';
  if (c.both && !c.claimed) return 'Общий купон: предъявить может любой из вас';
  if (c.mine || c.due) return c.claimed ? `📩 ${p === 'она' ? 'Она предъявила' : 'Он предъявил'} купон. Твой ход: исполни 😏` : `⏳ Ждём, когда ${p} предъявит. Исполняешь ты`;
  return c.claimed ? `${answerText(c) || '📩 Предъявлено'}. Ждём, когда ${p} исполнит, потом отметь «Исполнено»` : 'Твой ход: предъяви купон здесь или на встрече 😏';
}

export function couponShow(c, onChange = () => {}) {
  const text = String(c.text || '').replace(/^(🔥|🎫|🔐)\s*/, '');
  const can = !c.done && !c.due && (c.both || !c.mine);
  const tip = h('p', { class: 'cp-tip' }, couponTip(withPending(c)));
  const face = hotCardFace({ level: c.level || 'hot', label: doerOf(c) === 'both' ? 'ОБЩИЙ КУПОН' : 'КУПОН', text });
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const claim = can ? h('button', { type: 'button', class: 'btn btn-primary cp-claim', onclick: async () => {
    claim.disabled = true;
    const at = await claimCoupon(c);
    if (at) { c.claimed = at; burst(layer, '💌', 10); onChange(c); }
    paint();
  } }) : null;
  const stars = can ? rateBox(c, { cls: 'cp-stars', onChange: (k) => { if (k) burst(layer, '🔥', 12); paint(); onChange(c); } }) : null;
  // Чий хід і кнопка — разом із тим, що чекає в черзі
  function paint() {
    const v = withPending(c);
    tip.textContent = couponTip(v);
    if (!claim) return;
    claim.hidden = !!v.done;
    claim.textContent = claimLabel(v);
    claim.disabled = claimOff(v);
  }
  paint();
  const layer = h('div', { class: 'cp-show', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Купон на встречу' },
    h('p', { class: 'cp-head' }, HEAD[c.src]), doerMark(c),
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
