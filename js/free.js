// «🟢 Могу говорить»: до котрої я вільний для дзвінка (ставлю сам) і до котрої — другий (його кнопки дзвінка зеленіють)
import { DATA, who } from './data.js';
import { send } from './api.js';
import { h, toast, hhmm, dayMonth } from './ui.js';

const live = (t) => (t > Date.now() ? t : 0);
export const freeMe = () => live(DATA.free?.me || 0);
export const freeThem = () => live(DATA.free?.them || 0);

// Шапка чату: «до 18:30» біля стрілки, коли вільний я; зелений блок і підпис, коли вільний другий
export function paintFree(head = document.querySelector('.chat-head')) {
  if (!head) return;
  const me = freeMe();
  const them = freeThem();
  head.classList.toggle('is-me-free', !!me);
  const voice = head.querySelector('.chat-call.is-voice');
  if (voice) voice.setAttribute('aria-label', me ? `Позвонить голосом (ты можешь говорить до ${hhmm(me)})` : 'Позвонить голосом');
  const btn = head.querySelector('.chat-free-btn');
  if (btn) {
    btn.firstChild.textContent = me ? `до ${hhmm(me)}` : '';
    btn.setAttribute('aria-label', me ? `Могу говорить до ${hhmm(me)}: изменить или снять` : 'Могу говорить: выбрать, до какого времени');
  }
  head.classList.toggle('is-their-free', !!them);
  const note = head.querySelector('.chat-free-note');
  // Два короткі рядки всередині зеленого блоку, між 📹 і стрілкою
  if (note) note.replaceChildren(...(them ? [h('span', {}, who().partner === 'она' ? 'Свободна ' : 'Свободен '), h('span', {}, `до ${hhmm(them)}`)] : []));
}

// Коли другий востаннє заходив у Радовалку: коротко — в одній плашці з його відміткою (checkin.js), повністю — тапом
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA');
export const dayShort = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
function hereText() {
  const { at, on } = DATA.here || {};
  if (!at) return null;
  const she = who().partner === 'она';
  const [He, was] = she ? ['Она', 'была'] : ['Он', 'был'];
  if (on) return { on, text: 'сейчас тут', full: `${He} сейчас в Радовалке` };
  if (dayKey(at) === dayKey(Date.now())) return { text: `${was} в ${hhmm(at)}`, full: `${He} ${was} в Радовалке сегодня в ${hhmm(at)}` };
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (dayKey(at) === dayKey(y)) return { text: `${was} вчера`, full: `${He} ${was} в Радовалке вчера в ${hhmm(at)}` };
  return { text: `${was} ${dayShort(at)}`, full: `${He} ${was} в Радовалке ${dayMonth(at)} в ${hhmm(at)}` };
}
export function hereNote() {
  const t = hereText();
  return h('button', { type: 'button', class: `chat-here${t?.on ? ' is-on' : ''}`, hidden: !t, 'aria-label': t?.full || '', onclick: () => { const now = hereText(); if (now) toast(now.full); } }, t?.text || '');
}
let hereTimer = 0;
export function setHere(v) {
  DATA.here = v || null;
  clearTimeout(hereTimer);
  // Зв'язок зник — «сейчас тут» не висить вічно
  if (v?.on) hereTimer = setTimeout(() => setHere({ ...v, on: false }), 90e3);
  // Плашка буває і в шапці, і в розгорнутому блоці
  document.querySelectorAll('.chat-here').forEach((old) => {
    const fresh = hereNote();
    if (fresh.outerHTML !== old.outerHTML) old.replaceWith(fresh);
  });
}

let timer = 0;
// Нове значення (boot, pulse, мій вибір): перемалювати й перемалювати ще раз, коли час вийде
export function setFree(f) {
  DATA.free = { me: f?.me || 0, them: f?.them || 0 };
  clearTimeout(timer);
  const next = [DATA.free.me, DATA.free.them].filter((t) => t > Date.now()).sort((a, b) => a - b)[0];
  if (next) timer = setTimeout(() => setFree(DATA.free), next - Date.now() + 500);
  paintFree();
}

// until — до котрої (мс), 0 — зняти
export async function saveFree(until) {
  try {
    const r = await send('free', 'POST', { until });
    setFree({ ...DATA.free, me: r.until });
    toast(r.until ? `Видно, что можешь говорить до ${hhmm(r.until)}` : 'Отметка «Могу говорить» снята');
  } catch {
    toast('Не получилось — проверь связь');
  }
}
