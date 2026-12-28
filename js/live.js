// Живе оновлення: поки Радовалку видно, раз на 15 с питаємо в сервера одну мітку змін; змінилась — дотягуємо свіже.
// Push будить одразу (повідомлення від service worker). Поки щось читають чи пишуть — чекаємо, щоб не збити
import { DATA } from './data.js';
import { get, send, isOffline } from './api.js';
import { closeRead } from './push.js';
import { loadSos } from './sos.js';
import { loadPlace } from './place.js';
import { bellArrived, bellAnswered } from './bell.js';
import { setSwap } from './swap.js';
import { arrowArrived, moonArrived } from './depth.js';
import { setFree, setHere } from './free.js';
import { duoArrived } from './duo.js';
import { pullSeen, pushSeen } from './seensync.js';

const EVERY = 15000;
// На вкладці «Письма» — частіше: реакція чи «Да, капитан!» від другого зʼявляються за кілька секунд
const FAST = 4000;
let last = 0;
// Посеред дзвінка чат не видно — не частимо (стан дзвінка call.js стежить сам)
const onChat = () => !!document.querySelector('.tab.is-active[data-tab="letter"]') && !document.body.classList.contains('is-calling');
function tick() {
  if (Date.now() - last >= (onChat() ? FAST : EVERY) - 300) check();
}
let seen = 0;
let sosSeen = 0;
let placeSeen;
let swapAt = 0;
let busy = false;
let waiting = false;
let refresh = () => {};
let started = false;
// Щось нове в чаті ще не бачили: перший рух у ньому (тап, клавіша, прокрутка) — прочитано, сповіщення на телефоні прибираємо.
// Саме рух: чат, відкритий на компʼютері без людини, нічого не прибирає
let unread = true;
function touched() {
  if (!unread || !onChat() || document.visibilityState !== 'visible' || isOffline()) return;
  unread = false;
  closeRead();
  send('push-seen', 'POST', {}).catch(() => { /* старий сервер чи нема зв'язку — сповіщення просто повисить */ });
}

// Шторка або поле з курсором — повна перемальовка зараз забрала б це з-під пальця
const inUse = () => !!(document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
  || document.querySelector('[role="dialog"]'));
// Курсор у «Написать…» чату (після відправки він там лишається): стрічка перемальовує лише свої рядки, поле не чіпає, —
// нове від другого показуємо одразу, а повне оновлення — коли поле відпустять
const typingInChat = () => document.activeElement?.matches('.cbar-text') && onChat() && !document.querySelector('[role="dialog"]');

// fresh — мітка змін щойно інша; стрічку поверх поля тягнемо раз на нову зміну, але й тоді, коли в мить зміни
// ще щось заважало (шторка мигнула) — feedDue памʼятає, доки не покажемо
let feedDue = false;
function run(fresh = false) {
  if (fresh) feedDue = true;
  if (inUse()) {
    waiting = true;
    if (feedDue && typingInChat()) {
      feedDue = false;
      import('./feed.js').then((m) => m.refreshFeed()).catch(() => {});
    }
    return;
  }
  waiting = false;
  feedDue = false;
  refresh();
}

export async function check() {
  if (busy || document.visibilityState !== 'visible' || isOffline() || document.body.classList.contains('is-booting')) return;
  busy = true;
  last = Date.now();
  try {
    // Мітку питаємо й тоді, коли оновлення чекає, — інакше «Нужна помощь» не дійшла б, поки відкрито лист
    const { v, partnerPush, sos, bell, swap, bellAns, arrow, arrowArt, call, free, duo, place, pop, moon, seenAt, clink, here, film } = await get('pulse?here=1');
    // «Была в 14:32» / «сейчас тут»; старий сервер поля не має
    if (here) setHere(here);
    // Інший мій пристрій щось уже бачив — врахувати до показу нового; своє бачене — на сервер
    await pullSeen(seenAt);
    pushSeen();
    if (partnerPush !== DATA.partnerPush) {
      DATA.partnerPush = partnerPush;
      document.dispatchEvent(new CustomEvent('radovalka:partner-push'));
    }
    // «Нужна помощь» малюємо одразу — навіть коли решта чекає, поки дочитають чи допишуть
    if (sos && sos !== sosSeen) { sosSeen = sos; loadSos(); }
    // «Где я»: старт, нова точка чи стоп — одразу (стоп теж міняє мітку, тож порівнюємо без перевірки на істинність)
    if (place !== undefined && place !== placeSeen) { const first = placeSeen === undefined; placeSeen = place; if (!first) loadPlace(); }
    // «🔔 Звоночек» — теж одразу
    if (bell) bellArrived(bell);
    // Відповідь на мій дзвоночок («Иду» / «Чуть позже»)
    if (bellAns) bellAnswered(bellAns);
    // Стріла Стрільця від другого — одразу
    if (arrow) arrowArrived(arrow, arrowArt);
    if (moon) moonArrived(moon);
    // Шарики, які другий лопнув у мій день народження
    if (pop?.at) import('./bday.js').then((m) => m.popArrived(pop)).catch(() => {});
    // «📹 Видеозвонок» від другого — одразу екран «Ответить / Отклонить»
    if (call) import('./call.js').then((m) => m.incoming(call)).catch(() => {});
    // «Чокнуться» наживо: другий уже з келихом — плашка; пішов — прибрати (старий сервер поля не має)
    if (clink || document.getElementById('clk-invite')) {
      Promise.all([import('./clink.js'), import('./feed.js')]).then(([c, f]) => c.clinkInvite(clink, f.clinkOpts)).catch(() => {});
    }
    // «Смотрим вместе»: йде сеанс — плашка з дверима туди (старий сервер поля не має)
    if (film || document.getElementById('film-pill')) import('./film.js').then((m) => m.filmPill(film)).catch(() => {});
    // «Могу говорить» — одразу (у мене й у другого); старий сервер поля не має
    // «🧩 Собираем вместе?» — картка одразу; старий сервер поля не має
    if (duo !== undefined) duoArrived(duo);
    if (free && (free.me !== DATA.free?.me || free.them !== DATA.free?.them)) setFree(free);
    // «Поменяться темами» — теж одразу; старий сервер поля не має
    if (swap !== undefined && (swap?.at || 0) !== swapAt) { swapAt = swap?.at || 0; setSwap(swap); }
    if (v && v !== seen) { seen = v; unread = true; run(true); } else if (waiting) run();
  } catch { /* старий сервер чи нема зв'язку — мовчки до наступного разу */ }
  busy = false;
}

// Мітка з boot — щоб зміни між стартом і першою перевіркою не загубились і не дали зайвого оновлення
export function startLive(onChange, since) {
  refresh = onChange;
  seen = since || 0;
  swapAt = DATA.swap?.at || 0;
  waiting = false;
  // start() буває вдруге (вхід після замка, інша половина) — таймер один
  if (started) return;
  started = true;
  setInterval(tick, FAST);
  document.addEventListener('visibilitychange', check);
  for (const e of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(e, touched, { capture: true, passive: true });
}
