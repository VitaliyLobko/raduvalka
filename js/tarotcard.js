// Картка «🔮 Таро» в чаті: хто кому розклав, мініатюри місць, стан і кнопка за тим, чий хід. Тексти — лише на екрані розкладу
import { who } from './data.js';
import { h, toast, cap } from './ui.js';
import { LEVEL, REACT, spreadTitle, tarotHead, faceEl, backEl, slotPicked, myReact, theirReact } from './tarotart.js';
import { polinaSays } from './polina.js';

const partner = () => who().partner;
const did = (verb) => `${verb}${partner() === 'она' ? 'а' : ''}`;
const game = (fn) => import('./tarot.js').then(fn).catch(() => toast('Не открылось — обнови Радовалку'));

export function tarotCard(n) {
  const t = n.tarot;
  const card = h('div', { class: 'duel-card tk-card tr-feed' });
  const update = (nt) => { Object.assign(t, nt); paint(); };
  const view = () => game((m) => m.playTarot(t, update));
  const btn = (text, primary = false) => h('button', { type: 'button', class: primary ? 'duel-card-go' : 'tk-btn', onclick: view }, text);
  function state() {
    const k = t.cards.length;
    if (t.spread === 'each') return eachState(k);
    const P = cap(partner());
    if (!t.mine) {
      if (t.taken.length < t.n) return [t.taken.length ? `Вытянуто ${t.taken.length} из ${t.n}` : `${spreadTitle(t)} · ${LEVEL[t.level] || ''}`, btn(t.taken.length ? '🔮 Тянуть дальше' : '🔮 Тянуть карты', true)];
      if (k < t.n) return ['Карты на столе — открывай по одной', btn('🔮 Открыть', true)];
      if (!t.react) return ['Все карты открыты — что скажешь?', btn('🔮 Ответить', true)];
      return [`Твой ответ: ${REACT[t.react]}`, btn('👀 Расклад')];
    }
    if (t.react) return [`${P}: ${REACT[t.react]}`, btn('👀 Расклад')];
    if (k === t.n) return [`${P} ${did('открыл')} все карты`, btn('👀 Расклад')];
    if (t.taken.length < t.n) return [t.taken.length ? `⏳ ${P} тянет карты: ${t.taken.length} из ${t.n}` : `⏳ Ждём, когда ${partner()} вытянет карты`, btn('👀 Расклад')];
    return [`⏳ ${P} открывает карты: ${k} из ${t.n}`, btn('👀 Расклад')];
  }
  // «Друг другу»: спершу кожен тягне карту для другого, потім обоє відповідають
  function eachState(k) {
    const them = partner() === 'она' ? 'неё' : 'него';
    if (!t.each?.me) return [`Вытяни карту для ${them}`, btn('🔮 Тянуть', true)];
    if (k < t.n) return [`⏳ Ждём, когда ${partner()} вытянет карту для тебя`, btn('👀 Расклад')];
    const mine = myReact(t);
    const their = theirReact(t);
    if (!mine) return ['Обе карты открыты — что скажешь?', btn('🔮 Ответить', true)];
    return [their ? `${cap(partner())}: ${REACT[their]}` : `Твой ответ: ${REACT[mine]}`, btn('👀 Расклад')];
  }
  // Мініатюри: відкрита — лице, взята — сорочка, вільне місце — пунктир
  const minis = () => h('div', { class: 'tr-minis', 'aria-hidden': 'true' },
    ...Array.from({ length: t.n }, (_, i) => (t.cards[i] ? faceEl(t.cards[i].arc, 'is-mini', t.cards[i].rev) : slotPicked(t, i) ? backEl('is-mini') : h('div', { class: 'tr-slot is-mini' }))));
  function paint() {
    const [text, go] = state();
    const each = t.spread === 'each';
    const turn = each ? !t.each?.me || (t.cards.length === t.n && !myReact(t)) : !t.mine && !t.react;
    const done = each ? myReact(t) && theirReact(t) : t.react;
    card.className = `duel-card tk-card tr-feed${turn ? ' is-turn' : done ? ' is-done' : ''}`;
    card.replaceChildren(
      h('div', { class: 'tk-card-top' }, t.mine ? h('span', { class: 'duel-card-head' }, tarotHead(t)) : polinaSays(h('span', { class: 'duel-card-head' }, tarotHead(t)), true)),
      minis(),
      h('p', { class: 'tk-status' }, text),
      h('div', { class: 'tk-actions' }, go));
  }
  paint();
  return card;
}
