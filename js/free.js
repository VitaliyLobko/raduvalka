// «🟢 Могу говорить»: до котрої я вільний для дзвінка (ставлю сам) і до котрої — другий (його кнопки дзвінка зеленіють)
import { DATA, who } from './data.js';
import { send } from './api.js';
import { h, toast, hhmm, cap } from './ui.js';

const live = (t) => (t > Date.now() ? t : 0);
export const freeMe = () => live(DATA.free?.me || 0);
export const freeThem = () => live(DATA.free?.them || 0);

// Шапка чату: зелена крапка на 📞, коли вільний я; зелені кнопки й підпис, коли вільний другий
export function paintFree(head = document.querySelector('.chat-head')) {
  if (!head) return;
  const me = freeMe();
  const them = freeThem();
  head.classList.toggle('is-me-free', !!me);
  const voice = head.querySelector('.chat-call.is-voice');
  if (voice) voice.setAttribute('aria-label', me ? `Позвонить голосом (ты можешь говорить до ${hhmm(me)})` : 'Позвонить голосом');
  const btn = head.querySelector('.chat-free-btn');
  if (btn) {
    btn.replaceChildren(h('span', { class: 'chat-free-label' }, me ? `до ${hhmm(me)} ✕` : 'Могу говорить'));
    btn.setAttribute('aria-label', me ? `Снять отметку «Могу говорить до ${hhmm(me)}»` : 'Могу говорить: выбрать, до какого времени');
    btn.setAttribute('aria-haspopup', me ? 'false' : 'menu');
  }
  head.classList.toggle('is-their-free', !!them);
  const note = head.querySelector('.chat-free-note');
  // Два рядки: «Он может говорить» / «до 18:30» — щоб поруч із кнопками не розсипалось по слову
  if (note) note.replaceChildren(...(them ? [h('span', {}, `${cap(who().partner)} может говорить `), h('span', {}, `до ${hhmm(them)}`)] : []));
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
