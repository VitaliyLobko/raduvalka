// «🎟 Билет»: дата спільного плану. Один кличе («Когда?»), другий відповідає «Иду!» чи «Другой день»; поки не згоден — це лише запрошення.
// Тут сам білет, шторка «Когда?» і смужка вгорі чату (запрошення мені та план на сьогодні); список — plans.js
import { DATA, who } from './data.js';
import { send } from './api.js';
import { h, toast, cap, dayMonth, hhmm } from './ui.js';
import { burst } from './fx.js';
import { sfx } from './sound.js';
import { planTickets, setTickets, refreshFeed } from './feed.js';
import { isTogether } from './couponbar.js';
import { catOf } from './plans.js';

const HOUR = 3600e3;
const DAY = 864e5;
// Скільки після початку план ще «триває», а не «минув»
export const LASTS = 2 * HOUR;
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA');
const dayDiff = (t) => Math.round((Date.parse(dayKey(t)) - Date.parse(dayKey(Date.now()))) / DAY);
const WD = new Intl.DateTimeFormat('ru', { weekday: 'short' });
const word = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many);
const she = () => who().partner === 'она';

export const isInvite = (w) => !!w?.at && !w.ok && !w.mine && w.at > Date.now();
export const isPast = (w) => !!w?.at && w.ok && w.at + LASTS < Date.now();
// Без відповіді й час минув — ніби дати й не було
export const liveWhen = (w) => (w && (w.meet || w.ok || w.at > Date.now()) ? w : null);

// short — для вузького рядка: «завтра» без числа
export function whenText(at, short = false) {
  const n = dayDiff(at);
  const day = n === 0 ? 'сегодня' : n === 1 ? (short ? 'завтра' : `завтра, ${dayMonth(at)}`) : `${WD.format(at)}, ${dayMonth(at)}`;
  return `${day} · ${hhmm(at)}`;
}
function leftOf(at) {
  const ms = at - Date.now();
  if (ms <= 0) return ['🎉', 'уже сейчас'];
  const n = dayDiff(at);
  if (n > 0) return [String(n), word(n, 'день', 'дня', 'дней')];
  const min = Math.ceil(ms / 60e3);
  if (min < 100) return [String(min), word(min, 'минута', 'минуты', 'минут')];
  const hours = Math.round(min / 60);
  return [String(hours), word(hours, 'час', 'часа', 'часов')];
}

// Білет: корінець праворуч — скільки лишилось; acts — кнопки знизу
export function ticketEl(p, emoji, { top = '', sub = '', acts = [], onTap = null } = {}) {
  const w = p.when;
  const [n, unit] = isInvite(w) ? [emoji, 'вдвоём'] : isPast(w) ? ['✨', 'прошло'] : leftOf(w.at);
  const body = [h('small', {}, top), h('span', { class: 'tkt-title' }, p.title), h('b', {}, sub || whenText(w.at))];
  return h('div', { class: `tkt${isInvite(w) ? ' is-invite' : ''}`, role: 'group', 'aria-label': `${top}: ${p.title}, ${whenText(w.at)}` },
    onTap ? h('button', { type: 'button', class: 'tkt-l', 'aria-label': `${p.title}: изменить дату`, onclick: onTap }, ...body) : h('div', { class: 'tkt-l' }, ...body),
    h('div', { class: 'tkt-r', 'aria-hidden': 'true' }, h('i', {}, n), h('span', {}, unit)),
    acts.length ? h('div', { class: 'tkt-acts' }, ...acts) : null);
}

// Змінилась дата: «Планы» і чат беруть нове з події, щоб не чекати мережу вдруге
function changed(id, when) {
  document.dispatchEvent(new CustomEvent('radovalka:plan-when', { detail: { id, when } }));
  refreshFeed();
}
async function put(id, body) {
  try {
    const r = await send(`plans/${id}`, 'PUT', body);
    changed(id, r.when);
    return r;
  } catch (e) {
    if (e?.status === 409) { toast('План уже изменился — посмотри ещё раз'); document.dispatchEvent(new CustomEvent('radovalka:plan-when', { detail: {} })); refreshFeed(); } else toast('Не сохранилось — нет связи');
    return null;
  }
}

export function inviteActs(p) {
  const go = h('button', { type: 'button', class: 'is-main', onclick: async () => {
    go.disabled = true;
    burst(go, '🥰', 10);
    sfx('gold');
    if (await put(p.id, { go: true, at: p.when.at })) toast(`🎟 Договорились — ${whenText(p.when.at)}`); else go.disabled = false;
  } }, 'Иду! 🥰');
  return [go, h('button', { type: 'button', onclick: () => openWhen(p) }, 'Другой день')];
}

// Швидкі варіанти: сьогодні ввечері (поки не пізно), завтра, найближча субота
function quick() {
  const at = (days, hh) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hh, 0, 0, 0); return d.getTime(); };
  const now = new Date();
  const sat = (6 - now.getDay() + 7) % 7;
  const tonight = now.getHours() < 18 ? 19 : now.getHours() < 20 ? 21 : 0;
  return [
    tonight ? ['Сегодня вечером', at(0, tonight)] : null,
    ['Завтра', at(1, 19)],
    [sat > 1 ? 'В субботу' : 'В следующую субботу', at(sat > 1 ? sat : sat + 7, 19)],
  ].filter(Boolean);
}

export function openWhen(p) {
  const w = liveWhen(p.when);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', onKey); sheet.remove(); backdrop.remove(); };
  let busy = false;
  const choose = async (when) => {
    if (busy) return;
    busy = true;
    const r = await put(p.id, { when });
    busy = false;
    if (!r) return;
    close();
    const them = cap(who().partner);
    toast(when === null ? 'Дата убрана' : when === 'meet' ? '💞 Отложено до встречи' : r.when?.ok ? '🎟 Договорились!' : `🎟 ${them} получит приглашение`);
  };
  const other = async () => {
    const { pickDateTime } = await import('./picker.js');
    const t = await pickDateTime({ value: w?.at || Math.ceil((Date.now() + DAY) / HOUR) * HOUR, min: Date.now(), max: Date.now() + 365 * DAY, title: 'Когда', past: 'уже прошло' });
    if (t && t <= Date.now() + 60e3) toast('Это время уже прошло'); else if (t) choose(t);
  };
  const opt = (label, small, run, cls = '') => h('button', { type: 'button', class: `when-opt${cls}`, onclick: run }, label, small ? h('small', {}, small) : null);
  const backdrop = h('div', { class: 'backdrop when-back', onclick: close });
  const sheet = h('div', { class: 'sheet sheet-maker when-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Когда: ${p.title}` },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
    h('div', { class: 'sheet-inner' },
      h('h2', {}, p.title),
      h('p', { class: 'when-ask' }, w?.at ? `Сейчас: ${whenText(w.at)}` : 'Когда?'),
      h('div', { class: 'when-grid' },
        ...quick().map(([label, at]) => opt(label, `${dayDiff(at) ? `${WD.format(at)}, ${dayMonth(at)}, ` : ''}${hhmm(at)}`, () => choose(at))),
        opt('Выбрать день…', 'и время', other),
        isTogether() || w?.meet ? null : opt('💞 Когда встретимся', 'без даты, будет ждать вас', () => choose('meet'), ' is-wide'),
        w ? opt('Убрать дату', '', () => choose(null), ' is-wide is-off') : null),
      h('p', { class: 'plan-sheet-note' }, `${cap(who().partner)} получит билет и ответит: «Иду!» или «Другой день».`)));
  document.body.append(backdrop, sheet);
  document.addEventListener('keydown', onKey);
}

// ── Смужка вгорі чату: запрошення мені або план на сьогодні; тап розгортає білет
let box = null;
let shown = '';
let open = '';
let clock = 0;
function draw() {
  if (!box) return;
  const list = planTickets().filter((p) => isInvite(p.when) || (p.when.ok && !isPast(p.when)));
  const p = list[0];
  const left = p ? leftOf(p.when.at) : null;
  const sig = p ? JSON.stringify([p, list.length, open, left, DATA.side]) : '';
  if (sig === shown && box.childElementCount === (p ? 1 : 0)) return;
  shown = sig;
  box.hidden = !p;
  if (!p) { box.replaceChildren(); return; }
  const inv = isInvite(p.when);
  const wide = open === p.id;
  const top = inv ? `💌 ${she() ? 'Она зовёт' : 'Он зовёт'} тебя` : '🔔 Сегодня';
  const more = list.length > 1 ? ` · ещё ${list.length - 1}` : '';
  const line = h('button', { type: 'button', class: 'tkbar-btn', 'aria-expanded': String(wide), onclick: () => { open = wide ? '' : p.id; draw(); } },
    h('span', { class: 'tkbar-ico', 'aria-hidden': 'true' }, inv ? '💌' : '🎟'),
    h('span', { class: 'tkbar-text' }, h('small', {}, inv ? `${she() ? 'Она' : 'Он'} зовёт · ${whenText(p.when.at)}${more}` : `Сегодня в ${hhmm(p.when.at)}${p.when.waits ? ` · ${she() ? 'она' : 'он'} уже ждёт 🥰` : ''}${more}`), h('span', {}, p.title)),
    h('span', { class: 'tkbar-left' }, inv ? '›' : p.when.at > Date.now() ? left.join(' ') : left[1]));
  if (!wide) { box.replaceChildren(line); return; }
  const wait = h('button', { type: 'button', class: 'is-main', disabled: p.when.wait, onclick: async () => {
    wait.disabled = true;
    burst(wait, '🥰', 10);
    if (await put(p.id, { wait: true })) toast(`${cap(who().partner)} узнает, что ты ждёшь 🥰`); else wait.disabled = false;
  } }, p.when.wait ? 'Весточка ушла ✓' : 'Уже жду 🥰');
  const acts = inv ? inviteActs(p) : [wait,
    isTogether() ? null : h('button', { type: 'button', onclick: () => import('./call.js').then((m) => m.startCall({ voice: false })) }, '📹 Позвонить')].filter(Boolean);
  const t = ticketEl(p, catOf(p.cat)[1], { top, sub: inv ? '' : `в ${hhmm(p.when.at)} · ${p.when.waits ? `${she() ? 'она' : 'он'} уже ждёт 🥰` : 'вы оба идёте'}`, acts });
  t.append(h('button', { type: 'button', class: 'tkt-fold', 'aria-label': 'Свернуть', onclick: () => { open = ''; draw(); } }, '⌃'));
  box.replaceChildren(t);
}
export function ticketBar() {
  box = h('div', { class: 'tkbar', hidden: true });
  shown = '';
  draw();
  clearInterval(clock);
  clock = setInterval(() => { if (!document.hidden && box?.isConnected) draw(); }, 30e3);
  return box;
}
document.addEventListener('radovalka:fresh', draw);
document.addEventListener('radovalka:plan-when', (e) => {
  const { id, when } = e.detail || {};
  if (!id) return;
  const cur = planTickets().find((p) => p.id === id);
  // Відповів — запрошення лишається в чаті, лише якщо це сьогодні
  if (cur) setTickets(planTickets().map((p) => (p.id === id ? { ...p, when } : p)).filter((p) => p.when && p.when.at && (isInvite(p.when) || (p.when.ok && dayDiff(p.when.at) === 0))));
  draw();
});
