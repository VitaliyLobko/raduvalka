// Черга без зв'язку: лист, «Я в порядке», відповідь на ідею в «Планах» чи купон, що не пішли через мережу, лежать у телефоні й ідуть самі,
// поки Радовалка відкрита. Повтор безпечний: у листа id від телефона (cid), сервер не продублює
import { DATA } from './data.js';
import { send } from './api.js';
import { toast } from './ui.js';

const KEY = 'radovalka:outbox';
const DRAFT = 'radovalka:draft';
const TIMEOUT = 15000;
const BACKOFF = [15000, 30000, 60000, 120000];

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* приватне вікно — черга до закриття */ } };

export const newCid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

// Нема зв'язку — це помилка без HTTP-статусу (обрив, DNS, таймаут); 4xx/5xx — сервер відповів
const offline = (e) => !e?.status;

// Скільки листів цієї половини чекає (відмітки не рахуємо — вона в кнопці)
export const waiting = () => read().filter((x) => x.side === DATA.side && x.kind === 'letter').length;

// Відповіді на ідеї, що ще не пішли: plans.js накладає їх на збережений список
export const pendingVotes = () => read().filter((x) => x.side === DATA.side && x.kind === 'plan-vote').map((x) => ({ id: x.path.slice(6), vote: x.body.vote }));
const sameVote = (x, item) => item.kind === 'plan-vote' && x.kind === 'plan-vote' && x.path === item.path && x.side === item.side;

// Купон у черзі: предʼявлений без зв'язку і/або з оцінкою, що ще не пішла (after — доки її можна відмінити)
export function pendingCoupon(key) {
  const mine = read().filter((x) => x.kind === 'coupon' && x.key === key && x.side === DATA.side);
  if (!mine.length) return null;
  const claim = mine.find((x) => x.act === 'claim');
  const rate = mine.find((x) => x.act === 'done');
  const ans = mine.find((x) => x.act === 'answer');
  const nudge = mine.find((x) => x.act === 'nudge');
  return { ans: ans?.body.ans || null, ansAt: ans?.at || null, nudged: nudge?.at || null, claimed: claim ? new Date(claim.at).toISOString() : null, done: rate?.at || null, stars: rate?.body.stars || null, qid: rate?.qid, after: rate?.after || 0 };
}
const sameCoupon = (x, item) => item.kind === 'coupon' && x.kind === 'coupon' && x.key === item.key && x.act === item.act && x.side === item.side;

// Оцінка купона: лежить у черзі кілька секунд — стільки її можна відмінити
const UNDO_MS = 6000;
export function rateLater(key, path, body, stars) {
  const item = { qid: newCid(), kind: 'coupon', key, act: 'done', path, body, side: DATA.side, at: Date.now(), after: Date.now() + UNDO_MS, method: 'POST' };
  enqueue(item);
  return { qid: item.qid, after: item.after, stars };
}

// false — пізно: уже пішла або саме йде
export function undoRate(qid) {
  const list = read();
  if (sending === qid || !list.some((x) => x.qid === qid)) return false;
  write(list.filter((x) => x.qid !== qid));
  changed();
  return true;
}

// SOS: повтор того самого сигналу (той самий id) не дублює його в черзі
const sameSos = (x, item) => item.kind === 'sos' && x.kind === 'sos' && x.body?.id === item.body?.id;
export const sosWaits = (id) => read().some((x) => x.kind === 'sos' && x.body?.id === id);

// «Отбой», поки сигнал не дійшов: прибираємо його з черги; якщо він уже летить чи дійшов без відповіді — відбій піде слідом
export function recallSos(id) {
  write(read().filter((x) => x.qid === sending || !(x.kind === 'sos' && x.body?.id === id)));
  enqueue({ qid: newCid(), kind: 'sos-ok', path: `sos/${id}/ok`, side: DATA.side, at: Date.now(), method: 'POST' });
}

const changed = () => document.dispatchEvent(new CustomEvent('radovalka:outbox'));

function enqueue(item) {
  // Відмітка й «Люблю тебя» — лише останні: дві однакові з черги нічого не додають
  // Відповідь на ту саму ідею — теж лише остання (path у кожної свій)
  const list = read().filter((x) => !(['checkin', 'love'].includes(item.kind) && x.kind === item.kind && x.side === item.side) && !sameVote(x, item) && !sameCoupon(x, item) && !sameSos(x, item));
  write([...list, item]);
  changed();
  schedule(0);
}

// Відправити зараз; нема зв'язку — у чергу. Повертає відповідь сервера або { queued: true }
// extra — позначки для самої черги (купон: key, act)
export async function deliver(kind, path, body, method = 'POST', extra = {}) {
  const item = { qid: newCid(), kind, path, body: kind === 'letter' ? { ...body, cid: body.cid || newCid() } : body, side: DATA.side, at: Date.now(), method, ...extra };
  try {
    const r = await send(path, method, item.body, { timeout: TIMEOUT });
    // Стара відповідь на цю ідею в черзі вже не потрібна — не має перекрити свіжу
    if (kind === 'plan-vote') write(read().filter((x) => !sameVote(x, item)));
    if (kind === 'sos') write(read().filter((x) => !sameSos(x, item)));
    return r;
  } catch (e) {
    if (!offline(e)) throw e;
    enqueue(item);
    return { queued: true };
  }
}

// Сервер відмовив назавжди (4xx) — текст листа повертаємо в чернетку, мовчки не губимо
function giveBack(item) {
  const text = item.body?.text;
  if (item.kind === 'coupon') toast('Купон уже изменился — отметка не принята');
  if (item.kind !== 'letter' || !text) return;
  try {
    const cur = localStorage.getItem(DRAFT) || '';
    localStorage.setItem(DRAFT, cur.trim() ? `${cur}\n\n${text}` : text);
  } catch { /* без сховища — лише тост */ }
  toast('Письмо не приняли — текст вернулся в «Написать»');
}

let busy = false;
// Поки йшла відправка, попросили ще раз
let again = false;
// Що саме зараз летить — відміняти пізно
let sending = null;
let timer = null;
let tries = 0;

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => flush(), ms);
}

// Ще раз усе, що чекає, — по черзі; без зв'язку — пауза зростає. На navigator.onLine не дивимось:
// DNS ламається, коли телефон «онлайн»
// now — і те, що ще можна відмінити (застосунок ховають)
export async function flush(now = false) {
  if (!DATA.side) return;
  if (busy) { again = true; return; }
  busy = true;
  again = false;
  let sent = 0;
  let coupons = 0;
  let votes = 0;
  let matched = 0;
  try {
    for (const item of read().filter((x) => x.side === DATA.side && (now || !(x.after > Date.now())))) {
      // Відмінили, поки йшло попереднє
      if (!read().some((x) => x.qid === item.qid)) continue;
      sending = item.qid;
      try {
        const r = await send(item.path, item.method || 'POST', item.body, { timeout: TIMEOUT });
        if (item.kind === 'plan-vote') { votes++; if (r?.match) matched++; }
      } catch (e) {
        if (offline(e) || e.status >= 500) throw e;
        giveBack(item);
      }
      write(read().filter((x) => x.qid !== item.qid));
      if (item.kind === 'letter') sent++;
      if (item.kind === 'coupon') coupons++;
    }
    tries = 0;
    const later = read().filter((x) => x.side === DATA.side && x.after).map((x) => x.after);
    if (later.length) schedule(Math.max(0, Math.min(...later) - Date.now()));
  } catch {
    if (read().some((x) => x.side === DATA.side)) schedule(BACKOFF[Math.min(tries++, BACKOFF.length - 1)]);
  } finally {
    busy = false;
    sending = null;
    if (again) { again = false; schedule(0); }
    changed();
    if (sent) {
      toast(sent === 1 ? 'Письмо без связи ушло ✓' : `Письма без связи ушли ✓ (${sent})`);
      document.dispatchEvent(new CustomEvent('radovalka:sent'));
    }
    if (votes) document.dispatchEvent(new CustomEvent('radovalka:votes-sent', { detail: matched }));
    if (coupons) {
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      document.dispatchEvent(new CustomEvent('radovalka:coupons-sent'));
    }
  }
}

// Старт черги: одразу, при поверненні в застосунок і при «online» (не завадить, якщо спрацює)
export function startOutbox() {
  flush();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { tries = 0; flush(); } else if (read().some((x) => x.after)) flush(true);
  });
  window.addEventListener('online', () => { tries = 0; flush(); });
}
