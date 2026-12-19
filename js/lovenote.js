// «💌 Записка в букеті» до «🥰 Скучаю»: той, хто скучає, дописує пару слів (за бажанням, з тосту),
// другий бачить конверт, що падає першим серед квітів і лежить на купі, поки його не відкрили
import { who } from './data.js';
import { send } from './api.js';
import { h, toast, reduceMotion } from './ui.js';

const MAX = 200;
const SEEN = 'radovalka:love-note';
const LOVE = '🥰';

// Відправник: вікно з полем; at — час щойно поставленої «🥰»
export function writeLoveNote(at) {
  const toHer = who().partner === 'она';
  const prev = document.activeElement;
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const field = h('textarea', {
    class: 'love-note-field', maxlength: String(MAX), rows: '3', 'aria-label': 'Записка',
    placeholder: `Пару слов — ${toHer ? 'она найдёт' : 'он найдёт'} их среди цветов`,
  });
  const go = async () => {
    const note = field.value.trim();
    if (!note) { field.focus(); return; }
    close();
    try {
      await send('checkin/note', 'POST', { at, note });
      toast('💌 Записка в букете');
    } catch (e) {
      toast(e.status === 409 ? 'Букет уже сменился — есть отметка новее' : 'Не отправилось — нет связи');
    }
  };
  const box = h('div', {
    class: 'ask love-note-ask', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'love-note-title',
    onclick: (e) => { if (e.target === box) close(); },
  }, h('div', { class: 'ask-card' },
    h('span', { class: 'love-note-env', 'aria-hidden': 'true' }, '💌'),
    h('h2', { id: 'love-note-title', class: 'ask-title' }, 'Записка в букет'),
    field,
    h('div', { class: 'ask-btns' },
      h('button', { type: 'button', class: 'btn ask-no', onclick: close }, toHer ? 'Передумал' : 'Передумала'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: go }, 'Положить'))));
  document.body.append(box);
  document.addEventListener('keydown', onKey, true);
  field.focus();
}

// Отримувач: конверт є, поки на фоні квіти від другого, у його «🥰» є записка і її ще не відкривали тут
const seenAt = () => { try { return localStorage.getItem(SEEN) || ''; } catch { return ''; } };
let env = null;
export function loveNoteSync(c, wx) {
  const on = wx === 'love' && c.theirsMood === LOVE && !!c.theirsNote && !!c.theirs
    && new Date(c.theirs).toDateString() === new Date().toDateString() && seenAt() !== String(c.theirs);
  if (!on) { drop(); return; }
  if (env?.at === c.theirs) { env.text = c.theirsNote; return; }
  drop();
  show(c.theirs, c.theirsNote);
}

function drop() {
  if (!env) return;
  cancelAnimationFrame(env.raf);
  clearInterval(env.follow);
  env.el.remove();
  env = null;
}

// Верх купи під конвертом; погода ще не встигла — трохи вище низу екрана
async function topAt(x) {
  const w = await import('./weather.js');
  return w.weatherLoveTop?.(x) ?? innerHeight * 0.86;
}

function show(at, text) {
  const she = who().partner === 'она';
  const el = h('button', { type: 'button', class: 'love-note', 'aria-label': `Записка от ${she ? 'неё' : 'него'} — открыть` }, '💌');
  const me = { at, text, el, x: innerWidth * (0.3 + Math.random() * 0.4), y: -70, raf: 0, follow: 0 };
  env = me;
  el.addEventListener('click', () => openNote(me));
  document.body.append(el);
  const put = (y) => { me.y = y; el.style.transform = `translate(${me.x - 26}px, ${y - 44}px) rotate(${Math.sin(y / 60) * 8}deg)`; };
  // Ліг на купу — далі лише йде за її верхом (купа росте, зсипається), 3 рази на секунду, без кадрів
  const land = async () => {
    put(await topAt(me.x));
    el.classList.add('is-landed');
    me.follow = setInterval(async () => { if (env === me) put(await topAt(me.x)); }, 330);
  };
  if (reduceMotion) { land(); return; }
  put(me.y);
  let last = performance.now();
  let top = innerHeight * 0.86;
  topAt(me.x).then((v) => { top = v; });
  const step = (t) => {
    if (env !== me) return;
    const dt = Math.min(50, t - last);
    last = t;
    if (me.y + dt * 0.11 >= top) { land(); return; }
    put(me.y + dt * 0.11);
    me.raf = requestAnimationFrame(step);
  };
  // Першим серед квітів, але не в ту ж мить, що погода зʼявилась
  setTimeout(() => { if (env === me) me.raf = requestAnimationFrame((t) => { last = t; step(t); }); }, 900);
}

function openNote(me) {
  try { localStorage.setItem(SEEN, String(me.at)); } catch { /* приватне вікно — покажемо ще раз */ }
  const she = who().partner === 'она';
  drop();
  const prev = document.activeElement;
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const ok = h('button', { type: 'button', class: 'btn btn-primary', onclick: close }, '❤️');
  const box = h('div', {
    class: 'ask love-note-ask is-read', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'love-note-title',
    onclick: (e) => { if (e.target === box) close(); },
  }, h('div', { class: 'ask-card' },
    h('span', { class: 'love-note-env is-open', 'aria-hidden': 'true' }, '💌'),
    h('h2', { id: 'love-note-title', class: 'ask-title' }, `${she ? 'Она' : 'Он'} скучает`),
    h('p', { class: 'love-note-text' }, me.text),
    h('div', { class: 'ask-btns' }, ok)));
  document.body.append(box);
  document.addEventListener('keydown', onKey, true);
  ok.focus();
}
