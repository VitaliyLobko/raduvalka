// Картка «🔐 Сейфа» в чаті: хто кому сховав, хід взлому, кнопки за тим, чий хід. Сам сейф (js/safe.js) — лише на тап.
// Ставки — за «👁» (18+, телефон можуть побачити інші)
import { who } from './data.js';
import { send } from './api.js';
import { h, toast, cap } from './ui.js';
import { burst } from './fx.js';

const partner = () => who().partner;
const toThem = () => (partner() === 'она' ? 'ей' : 'ему');
const did = (verb) => `${verb}${partner() === 'она' ? 'а' : ''}`;
// Купон отримує: відкрив — той, хто ламав; ні — той, хто ховав
const getsIt = (s) => !!s.result && ((s.result === 'win') !== s.mine);
const game = (fn) => import('./safe.js').then(fn).catch(() => toast('Не открылось — обнови Радовалку'));

export function safeCard(n) {
  const s = n.safe;
  const card = h('div', { class: 'duel-card tk-card sf-card' });
  let shown = false;
  const btn = (cls, text, onclick, primary = false) => h('button', { type: 'button', class: `${primary ? 'duel-card-go' : 'tk-btn'} ${cls}`, onclick }, text);
  const update = (ns) => { Object.assign(s, ns); paint(); };
  const view = () => game((m) => m.crackSafe(s, update));
  const again = () => btn('sf-back', '🔐 Ответный сейф', () => game((m) => m.openSafe()));
  // Що на кону: обидві ставки, після кінця — те, що випало
  const body = () => {
    if (!shown) return btn('tk-peek', s.result ? '👁 Что выпало' : '👁 Что на кону', () => { shown = true; paint(); });
    if (s.result) {
      const win = s.result === 'win';
      return h('div', { class: `tk-win is-${win ? 'g' : 'o'}` },
        h('span', { class: 'tk-win-text' }, `${win ? '🔓' : '🔐'} ${win ? s.win : s.lose}`),
        h('span', { class: 'tk-row-who' }, getsIt(s) ? `Делает ${partner()} · купон твой` : 'Делаешь ты'));
    }
    const row = (kind, text, whoDoes) => h('div', { class: `tk-row is-${kind}` },
      h('span', { class: 'tk-row-ic', 'aria-hidden': 'true' }, kind === 'g' ? '🔓' : '🔐'),
      h('span', { class: 'tk-row-main' }, h('span', { class: 'tk-row-text' }, text), h('span', { class: 'tk-row-who' }, whoDoes)));
    return h('div', { class: 'tk-rows' },
      row('g', s.win, s.mine ? 'Откроет → делаешь ты' : `Откроешь → делает ${partner()}`),
      row('o', s.lose, s.mine ? `Не успеет → делает ${partner()}` : 'Не успеешь → делаешь ты'));
  };
  // Стан одним рядком і кнопки
  const state = () => {
    const P = cap(partner());
    const k = s.guesses.length;
    if (s.done) return [`🔥 Было жарко${s.stars ? ` ${'★'.repeat(s.stars)}${'☆'.repeat(5 - s.stars)}` : ' ✓'}`, !s.mine ? [again()] : []];
    if (s.result && getsIt(s)) {
      return [s.claimed ? '📩 Предъявлено. Когда исполнят — поставь звёзды' : 'Твой купон 😏 Предъяви здесь или на встрече',
        [btn('tk-claim', `📩 ${s.claimed ? 'Напомнить' : 'Предъявить'} ${toThem()}`, claim, true), btn('sf-look', '👀 Сейф', view)], true];
    }
    if (s.result) {
      const head = s.result === 'win' ? `🔓 ${s.mine ? `${P} ${did('открыл')} сейф` : 'Сейф открыт'}` : `🔐 ${s.mine ? 'Сейф устоял' : 'Не хватило попыток'}`;
      return [`${head}. ${s.claimed ? `${P} ${did('предъявил')} купон — исполни 😏` : 'Исполняешь ты'}`, [btn('sf-look', '👀 Сейф', view), !s.mine ? again() : null]];
    }
    if (s.mine) return [k ? `⏳ ${P} подбирает код: ${k} из ${s.tries}` : `⏳ Ждём, когда ${partner()} начнёт подбирать`, [btn('sf-look', '👀 Сейф', view)]];
    return [k ? `Попытка ${k + 1} из ${s.tries}` : `Подбери код из 4 картинок · попыток ${s.tries}`,
      [btn('sf-go', k ? '🔓 Подбирать дальше' : '🔓 Взламывать', view, true)]];
  };
  const pipsBar = () => h('span', { class: 'sf-mini', 'aria-hidden': 'true' },
    ...Array.from({ length: s.tries }, (_, i) => h('span', { class: `sf-mini-i${i < s.guesses.length ? ' is-used' : ''}${s.result === 'win' && i === s.guesses.length - 1 ? ' is-win' : ''}` })));
  function paint() {
    const [text, acts = [], stars = false] = state();
    const turn = !s.done && ((!s.mine && !s.result) || getsIt(s));
    card.className = `duel-card tk-card sf-card${s.done ? ' is-done' : turn ? ' is-turn' : ''}`;
    card.replaceChildren(...[
      h('div', { class: 'tk-card-top' },
        h('span', { class: 'duel-card-head' }, s.mine ? `🔐 Твой сейф для ${partner() === 'она' ? 'неё' : 'него'}` : `🔐 ${cap(partner())} ${did('спрятал')} для тебя сейф`)),
      body(),
      pipsBar(),
      h('p', { class: 'tk-status' }, text),
      acts.filter(Boolean).length ? h('div', { class: 'tk-actions' }, ...acts.filter(Boolean)) : null,
      stars ? h('div', { class: 'dice-stars tk-stars', role: 'group', 'aria-label': 'Было жарко — оцени' },
        h('span', { class: 'dice-stars-label' }, '🔥 Было жарко?'),
        ...[1, 2, 3, 4, 5].map((v) => h('button', { type: 'button', class: 'dice-star', 'aria-label': `${v} из 5`, onclick: (e) => done(e, v) }, '★'))) : null,
    ].filter(Boolean));
  }
  async function act(e, path, body, ok, fx) {
    const b = e?.currentTarget; if (b) b.disabled = true;
    try {
      const r = await send(`safe/${path}`, 'POST', { id: s.id, ...body });
      update(r.safe);
      if (fx) burst(card, fx, 10);
      if (ok) toast(ok);
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
    } catch { if (b) b.disabled = false; toast('Не получилось — нет связи'); }
  }
  const done = (e, stars) => act(e, 'done', { stars }, `🔥 ${'★'.repeat(stars)} — ${partner()} узнает`, '🔥');
  const claim = (e) => act(e, 'claim', {}, `📩 Отправлено — ${partner()} получит уведомление`, '💌');
  paint();
  return card;
}
