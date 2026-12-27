// «💞 Совпадёт?»: 10 питань із двома варіантами. Хто кинув виклик — відповідає одразу, другий — коли зручно;
// відповіді другого не видно, поки не відповіли обидва. Питання — ключі з набору нижче; своє — { q, a, b } (шифрується)
import { who } from './data.js';
import { get, send } from './api.js';
import { h, toast, cap, reduceMotion } from './ui.js';
import { burst } from './fx.js';
import { sfx } from './sound.js';
import { gameSheet } from './games.js';
import { SAME_TOPICS, N, POLL, qOf, sawEnd, markSeen, verdict, gen } from './samefeed.js';
let open = null;

// past — дограна гра з чату: показуємо саме її (відповіді можна передивитися), поки не натиснуть «Сыграть ещё»
export async function openSame(past = null) {
  if (open) return;
  const sh = gameSheet({ icon: '💞', title: 'Совпадёт?', cls: 'same-sheet', onClose: () => { clearInterval(open?.timer); open = null; } });
  open = { body: sh.body, state: '', busy: false, timer: 0, gameId: null, past: past?.done ? past : null };
  if (open.past) result(open.past);
  else {
    sh.body.append(h('p', { class: 'hint duel-hint' }, 'Загружаю…'));
    await refresh(true);
  }
  // Поки відкрито — питаємо сервер: відповіді другого відкриваються самі
  if (open) open.timer = setInterval(() => { if (open && !open.busy && document.visibilityState === 'visible') refresh(); }, POLL);
}

async function refresh(first = false) {
  let r;
  try { r = await get('same'); } catch {
    if (first && open) open.body.replaceChildren(h('p', { class: 'hint duel-hint' }, 'Нет связи — игра откроется, когда появится интернет'));
    return;
  }
  if (!open || open.busy || open.past) return;
  const state = JSON.stringify(r);
  if (state === open.state) return;
  open.state = state;
  // Догране, чого ще не бачив, — спершу підсумок; щойно дограну на екрані лишаємо
  const last = r.last && (!sawEnd(r.last) || r.last.id === open.gameId) ? r.last : null;
  show(r.same || last);
}

function show(g) {
  open.gameId = g ? g.id : null;
  if (!g) { open.body.replaceChildren(...setup()); return; }
  if (g.done) { result(g); return; }
  if (!g.me) { answer(g.qs, (ans) => reply(g, ans)); return; }
  waiting(g);
}

// Відповіді по одному питанню: велике питання, дві великі кнопки, «Назад»
function answer(qs, onDone, back = null) {
  const ans = [];
  const body = open.body;
  const step = () => {
    const i = ans.length;
    if (i === qs.length) { onDone(ans); return; }
    const [q, a, b] = qOf(qs[i]);
    const pick = (v) => { ans.push(v); step(); };
    const card = h('div', { class: 'same-q' },
      h('p', { class: 'same-progress' }, ...qs.map((_, k) => h('i', { class: k < i ? 'is-done' : k === i ? 'is-now' : '' })), h('span', {}, `${i + 1} из ${qs.length}`)),
      h('p', { class: 'same-q-text' }, q),
      h('div', { class: 'same-opts' },
        h('button', { type: 'button', class: 'same-opt', 'data-v': '0', onclick: () => pick(0) }, a),
        h('button', { type: 'button', class: 'same-opt', 'data-v': '1', onclick: () => pick(1) }, b)));
    const prev = i > 0 ? () => { ans.pop(); step(); } : back;
    body.replaceChildren(card, prev ? h('button', { type: 'button', class: 'duel-cancel', onclick: prev }, '← Назад') : null);
    if (!reduceMotion) card.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  };
  step();
}

const sending = () => open.body.replaceChildren(h('p', { class: 'hint duel-hint' }, 'Отправляю…'));

async function reply(g, ans) {
  if (!open) return;
  open.busy = true;
  sending();
  let r;
  try { r = await send('same/answer', 'POST', { id: g.id, ans }); } catch (e) {
    if (!open) return;
    open.busy = false;
    if (e.status === 409) { toast('Эта игра уже закончилась или отменена'); open.state = ''; refresh(); return; }
    toast('Ответы не ушли — нет связи');
    open.body.replaceChildren(h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: () => reply(g, ans) }, 'Отправить ещё раз'));
    return;
  }
  if (!open) return;
  open.busy = false;
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  open.state = '';
  show(r.same);
}

// Свої відповіді пішли, чекаємо другого; скасувати може будь-хто
function waiting(g) {
  open.body.replaceChildren(
    h('div', { class: 'duel-arena same-wait' },
      h('p', { class: 'same-big' }, '🤫'),
      h('p', { class: 'duel-status' }, `Твои ответы ушли. Ждём ${gen()} — откроются, когда ответите оба`)),
    ...paged(g),
    h('div', { class: 'duel-act' }, h('button', { type: 'button', class: 'duel-cancel', onclick: () => cancel(g) }, 'Отменить игру')));
}

// Рядки питань: моя відповідь і (коли відкрито) — другого; збіг — золотим. from/to — сторінка
function rows(g, from = 0, to = g.qs.length) {
  return h('ol', { class: 'same-rows', start: String(from + 1) }, ...g.qs.slice(from, to).map((q, k) => {
    const i = from + k;
    const [text, a, b] = qOf(q);
    const opt = (v) => (v === 0 ? a : b);
    const hit = g.done && g.me[i] === g.them[i];
    return h('li', { class: `same-row${g.done ? (hit ? ' is-hit' : ' is-miss') : ''}` },
      h('span', { class: 'same-row-q' }, text),
      h('span', { class: 'same-row-a' },
        h('span', { class: 'same-chip' }, h('small', {}, 'Ты'), opt(g.me[i])),
        g.done ? h('span', { class: 'same-chip' }, h('small', {}, cap(who().partner)), opt(g.them[i])) : null,
        g.done ? h('span', { class: 'same-mark', 'aria-label': hit ? 'Совпало' : 'Не совпало' }, hit ? '💞' : '≠') : null));
  }));
}

// Більше 5 питань — сторінками по 5 (усе на один екран): перемикач «1–5 · 6–10», на ньому — скільки збіглося
const PER = 5;
function paged(g) {
  if (g.qs.length <= PER) return [rows(g)];
  const box = h('div', { class: 'same-page' });
  const pages = Array.from({ length: Math.ceil(g.qs.length / PER) }, (_, i) => [i * PER, Math.min((i + 1) * PER, g.qs.length)]);
  const label = ([from, to]) => {
    const hits = g.done ? g.me.slice(from, to).filter((x, k) => x === g.them[from + k]).length : 0;
    return `${from + 1}–${to}${hits ? ` · 💞${hits}` : ''}`;
  };
  const tabs = h('div', { class: 'same-pager', role: 'tablist', 'aria-label': 'Вопросы' }, ...pages.map((p, i) => h('button', {
    type: 'button', class: 'mk-chip', role: 'tab', 'aria-selected': String(i === 0), onclick: () => show1(i),
  }, label(p))));
  function show1(i) {
    tabs.querySelectorAll('button').forEach((x, k) => x.setAttribute('aria-selected', String(k === i)));
    box.replaceChildren(rows(g, ...pages[i]));
  }
  show1(0);
  return [tabs, box];
}

// «Сыграть ещё»: якщо вже йде інша гра — вона, інакше вибір питань
function again() {
  open.past = null;
  open.gameId = null;
  open.state = '';
  open.body.replaceChildren(h('p', { class: 'hint duel-hint' }, 'Загружаю…'));
  refresh(true);
}

function result(g) {
  const fresh = !sawEnd(g);
  const big = h('p', { class: 'same-score' }, h('small', {}, 'Совпало'), h('b', {}, String(g.hits)), ` из ${g.qs.length}`);
  const list = paged(g);
  open.body.replaceChildren(
    h('div', { class: 'duel-arena same-result' }, big, h('p', { class: 'duel-status is-final' }, verdict(g.hits, g.qs.length))),
    ...list,
    h('div', { class: 'duel-act' }, h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: again }, 'Сыграть ещё')));
  if (fresh) {
    if (!reduceMotion) {
      big.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' });
      [...open.body.querySelectorAll('.same-row')].forEach((li, i) => li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 300 + i * 120, easing: 'ease-out', fill: 'backwards' }));
    }
    if (g.hits >= 3) burst(big, '💞', g.hits * 3);
    sfx(g.hits ? 'win' : 'lose', 250);
    markSeen(g);
  }
}

// Новий виклик: з кожної теми хоч одне питання (решта — другі з випадкових тем), «Другие вопросы»,
// своє питання замість останнього, потім — свої відповіді
const mix = (list) => [...list].sort(() => Math.random() - 0.5);
function setup() {
  const shuffle = () => {
    const pools = SAME_TOPICS.map(([, , qs]) => mix(Object.keys(qs)));
    const out = pools.map((p) => p[0]);
    for (const p of mix(pools)) if (out.length < N && p[1]) out.push(p[1]);
    return mix(out).slice(0, N);
  };
  let picked = shuffle();
  const list = h('ol', { class: 'same-list' });
  const q = h('input', { type: 'text', class: 'duel-own', maxlength: '80', placeholder: 'Свой вопрос (можно пропустить)', 'aria-label': 'Свой вопрос' });
  const a = h('input', { type: 'text', class: 'duel-own', maxlength: '24', placeholder: 'Вариант 1', 'aria-label': 'Первый вариант' });
  const b = h('input', { type: 'text', class: 'duel-own', maxlength: '24', placeholder: 'Вариант 2', 'aria-label': 'Второй вариант' });
  const clean = (x) => x.value.replace(/\s+/g, ' ').trim();
  const own = () => (clean(q) && clean(a) && clean(b) ? { q: clean(q), a: clean(a), b: clean(b) } : null);
  const qs = () => (own() ? [...picked.slice(0, N - 1), own()] : picked);
  const go = h('button', { type: 'button', class: 'btn btn-primary duel-go' }, 'Ответить на вопросы');
  const paint = () => {
    list.replaceChildren(...qs().map((x) => h('li', {}, qOf(x)[0])));
    // Почали своє питання — кнопка чекає, поки є обидва варіанти
    go.disabled = !!(clean(q) || clean(a) || clean(b)) && !own();
  };
  for (const x of [q, a, b]) x.addEventListener('input', paint);
  const reroll = h('button', { type: 'button', class: 'mk-chip same-reroll', onclick: () => { picked = shuffle(); paint(); } }, '🔄 Другие вопросы');
  go.addEventListener('click', () => {
    if (go.disabled) return;
    const list5 = qs();
    answer(list5, (ans) => start(list5, ans), () => { open.body.replaceChildren(...view); });
  });
  paint();
  const block = (title, ...kids) => h('section', { class: 'duel-block' }, h('h3', { class: 'duel-block-title' }, title), ...kids);
  const view = [
    block('Вопросы', list, reroll),
    block('Свой вопрос вместо последнего', q, h('div', { class: 'same-own-opts' }, a, b)),
    h('p', { class: 'hint duel-hint' }, `Сначала твои ответы, потом — ${gen()}. Откроются, когда ответите оба.`),
    go,
  ];
  return view;
}

async function start(qs, ans) {
  if (!open) return;
  open.busy = true;
  sending();
  try {
    const r = await send('same', 'POST', { qs, ans });
    open.busy = false;
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
    toast(r.reaches ? `💞 Вопросы улетели — ${who().partner} получит уведомление` : `💞 Вопросы улетели — ${who().partner} увидит в чате`);
    if (open) { open.state = ''; await refresh(); }
  } catch (e) {
    if (!open) return;
    open.busy = false;
    if (e.status === 409) { toast('Игра уже идёт — сначала доиграйте'); open.state = ''; refresh(); return; }
    toast('Вопросы не ушли — нет связи');
    open.body.replaceChildren(h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: () => start(qs, ans) }, 'Отправить ещё раз'));
  }
}

async function cancel(g) {
  try { await send('same/cancel', 'POST', { id: g.id }); } catch { toast('Не отменилось — нет связи'); return; }
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  toast('Игра отменена');
  if (open) { open.state = ''; open.gameId = null; open.body.replaceChildren(...setup()); }
}
