// «Планы»: ідеї, куди піти й як провести час. Кожен гортає й ставить ❤️ чи ✕ сам;
// чужу відповідь сервер не віддає — видно лише збіг, коли обоє ❤️. Колесо обирає з наших планів
import { DATA, who } from './data.js';
import { get, send } from './api.js';
import { mascotImg, petName, petFor, petLine, petTail } from './icons.js';
import { h, toast, cap, reduceMotion, ribbon, dayMonth } from './ui.js';
import { HOT_LEVELS, MATCH } from './hotcard.js';
import { learned, learn, nudge, hintBar } from './swipehint.js';
import { burst } from './fx.js';
import { sfx, sfxSpin } from './sound.js';
import { flashConstellation, writeDecor } from './depth.js';
import { swipeable } from './feed.js';
import { chipLabel, chipFestive } from './together.js';
import { check as checkLive } from './live.js';
import { ask, petNote } from './ask.js';
import { deliver, pendingVotes } from './outbox.js';
import { isTogether } from './couponbar.js';
import { ticketEl, openWhen, inviteActs, isInvite, isPast, liveWhen, whenText, LASTS } from './planticket.js';
import { withPending as withQueue, offerHot, doerOf, doerText, doerMark } from './couponact.js';

export const CATS = [
  ['date', '💞', 'Свидание'],
  ['culture', '🎭', 'Культура'],
  ['active', '🏃', 'Активное'],
  ['trip', '🧳', 'Поездка'],
  ['home', '🏠', 'Дома вдвоём'],
  ['family', '👨‍👩‍👧', 'С друзьями и семьёй'],
  ['holidays', '🎉', 'Праздники'],
  ['dreams', '🌟', 'Мечты и цели'],
  ['pets', '🐾', 'С питомцами'],
  ['love', '🍓', 'Нежность'],
  ['distance', '💌', 'На расстоянии'],
  ['nature', '🌲', 'Природа'],
  ['food', '🍝', 'Вкусное'],
  ['craft', '🎨', 'Творчество'],
  ['other', '✨', 'Другое'],
];
// Порядок тем у виборі: вдвох, вибратися, з кимось, велике, інше
const CAT_ORDER = ['date', 'home', 'love', 'distance', 'culture', 'active', 'nature', 'trip', 'food', 'family', 'pets', 'holidays', 'dreams', 'craft', 'other'];
export const catOf = (key) => CATS.find(([k]) => k === key) || CATS[CATS.length - 1];

const WHEEL_MAX = 12;
const SPIN_MS = 3200;

let view = 'deck';
// Обрані на цьому телефоні теми колеса (кілька одразу); null — ще не обирали, тоді всі
let wheelCats = null;
// Які теми вже траплялись на цьому телефоні (нові — обираються самі) і чи взяли теми з власного запрошення
const wheelSeen = new Set();
let wheelSynced = false;
// Запрошення, теми якого вже поставлено в мої (його/її теми — одразу обрані, я додаю свої)
let wheelInvAt = 0;
// Барабан зараз крутиться — живе оновлення не перемальовує, щоб не зупинити його на півдорозі
let spinning = false;
// Покликав і чекаю «Готов» — питаємо сервер частіше (раз на 2 с, не довше 10 хв), щоб барабан закрутився одразу
const WAIT_EVERY = 2000;
const WAIT_FOR = 10 * 60 * 1000;
let waitTimer = null;
function watchReady(screen) {
  if (waitTimer) return;
  const until = Date.now() + WAIT_FOR;
  waitTimer = setInterval(() => {
    const waiting = view === 'wheel' && alive(screen) && data?.invite?.by === DATA.side;
    if (!waiting || Date.now() > until) { clearInterval(waitTimer); waitTimer = null; return; }
    checkLive();
  }, WAIT_EVERY);
}
let data = null;
// Розгорнуті списки («Сделали», «Мои идеи ждут ответа», «Отложенные»): перемальовка екрана не має їх згортати
const unfolded = new Set();

function fold(key, summary, ...children) {
  const el = h('details', { class: 'plan-wait' }, h('summary', {}, summary), ...children);
  el.open = unfolded.has(key);
  el.addEventListener('toggle', () => { if (el.open) unfolded.add(key); else unfolded.delete(key); });
  return el;
}

// Полиця, як у «Хотелках»: плитки однакової висоти в ряд, гортаються вбік. Легка для телефона: будуємо порціями
// (наступна — коли видно передостанню); збоку — затемнення й «›», у кінці стрічки зникають
const PORTION = 8;
// Де стояла полиця й скільки плиток збудовано — перемальовка екрана не має відкидати на початок
const spots = new Map();
function shelf(key, items, row) {
  const line = h('div', { class: 'plan-shelf' });
  const next = h('button', { type: 'button', class: 'plan-shelf-next', 'aria-label': 'Листать дальше', hidden: items.length < 2,
    onclick: () => line.scrollBy({ left: line.clientWidth * 0.7, behavior: reduceMotion ? 'auto' : 'smooth' }) }, '›');
  const end = new IntersectionObserver((list) => {
    for (const e of list) {
      if (e.target === line.lastElementChild && line.childElementCount === items.length) next.disabled = e.isIntersecting && e.intersectionRatio > 0.9;
      if (e.isIntersecting && line.childElementCount < items.length) grow();
    }
  }, { root: line, threshold: [0, 0.95] });
  const grow = (n = line.childElementCount + PORTION) => {
    end.disconnect();
    line.append(...items.slice(line.childElementCount, n).map(row));
    for (const el of [...line.children].slice(-2)) end.observe(el);
  };
  const was = spots.get(key);
  grow(was?.n);
  if (was) requestAnimationFrame(() => { line.scrollLeft = was.x; });
  let timer = 0;
  line.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = setTimeout(() => spots.set(key, { x: line.scrollLeft, n: line.childElementCount }), 150);
  }, { passive: true });
  return h('div', { class: 'plan-shelf-box' }, line, next, h('i', { class: 'plan-shelf-fade', 'aria-hidden': 'true' }));
}
// Згорнутий розділ плиток не будує зовсім — лише коли розгорнуть
function lazyFold(key, summary, make) {
  const el = fold(key, summary);
  const fill = () => { if (el.open && el.children.length < 2) el.append(make()); };
  el.addEventListener('toggle', fill);
  fill();
  return el;
}

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Екран міг змінитись, поки йшла відповідь сервера (інша вкладка чи закрита шторка), — тоді не малюємо
const alive = (screen) => screen.isConnected && !!screen.querySelector(':scope > .plan-screen');

// Які збіги вже бачили на цьому телефоні — щоб позначити нові; лише зручність, не обовʼязкове.
// Набір id, а не одна мітка часу: свій свіжий збіг не має гасити ранніші, яких ще не бачили
const seenKey = () => `radovalka:plans-seen-ids:${DATA.side}`;
const legacyKey = () => `radovalka:plans-seen:${DATA.side}`;
function seenIds() {
  try {
    const raw = localStorage.getItem(seenKey());
    if (raw) return new Set(JSON.parse(raw));
    // Перехід зі старої мітки часу: усе, що збіглося до неї, вже бачили
    const before = Number(localStorage.getItem(legacyKey())) || 0;
    return new Set((data?.ours || []).filter((p) => (p.matched || 0) <= before).map((p) => p.id));
  } catch {
    return new Set();
  }
}
function markSeen(ids) {
  try {
    const all = seenIds();
    ids.forEach((id) => all.add(id));
    // Лише ті, що ще є у «Наших планах», — щоб список не ріс вічно
    const live = new Set((data?.ours || []).map((p) => p.id));
    localStorage.setItem(seenKey(), JSON.stringify([...all].filter((id) => live.has(id))));
  } catch { /* приватний режим — позначка просто не запамʼятається */ }
}
function freshMatches() {
  const seen = seenIds();
  return (data?.ours || []).filter((p) => !p.done && !seen.has(p.id));
}

// Лічильник локальних змін: відповідь GET, що пішла до голосу чи нової ідеї, старіша за екран — її пропускаємо
let gen = 0;
let busy = 0;
async function mutate(path, method, body) {
  gen += 1;
  busy += 1;
  try {
    return await send(path, method, body);
  } finally {
    busy -= 1;
    gen += 1;
  }
}

// Відповідь на ідею: нема звʼязку — чекає в черзі телефона й піде сама ({ queued: true })
async function castVote(id, v) {
  gen += 1;
  busy += 1;
  try {
    const r = await deliver('plan-vote', `plans/${id}`, { vote: v }, 'PUT');
    if (r.queued) toast('Нет связи — ответ уйдёт сам, когда появится');
    return r;
  } finally {
    busy -= 1;
    gen += 1;
  }
}

// Відповіді з черги — поверх списку із сервера чи з кешу: оцінена без звʼязку ідея не вертається в колоду
function withPending(d) {
  for (const { id, vote: v } of pendingVotes()) {
    const p = [...d.deck, ...d.later, ...d.mine].find((x) => x.id === id);
    if (!p) continue;
    for (const k of ['deck', 'later', 'mine']) d[k] = d[k].filter((x) => x.id !== id);
    if (v === 0) d.later.unshift(p);
    if (v === 1) d.mine.unshift(p);
  }
  return d;
}

document.addEventListener('radovalka:votes-sent', (e) => {
  loadPlans().then(markPlans).catch(() => {});
  if (e.detail) toast('Совпало! 💞 Загляни в «Наши планы»');
});

// Живе оновлення: на «Наугад» перемальовуємо, коли змінилось (покликали, «Готов» — барабан докрутиться сам).
// Інші вкладки не чіпаємо — там можуть саме гортати картку
export async function refreshPlans(screen) {
  const before = JSON.stringify(data);
  await loadPlans();
  markPlans();
  if (view === 'wheel' && !spinning && alive(screen) && JSON.stringify(data) !== before) renderPlans(screen);
  // «Наши планы» — лише коли змінилась дата: другий покликав, погодився чи передумав
  if (view === 'ours' && alive(screen) && datesOf(data) !== datesOf(JSON.parse(before))) renderPlans(screen);
}
const datesOf = (d) => JSON.stringify((d?.ours || []).map((p) => [p.id, p.when, p.done, p.mem]));
// «🎞 Наши билеты» (js/album.js): зроблені плани, запис на половинці, повернення в плани
// Плани, з яких можна почати «Смотрим вместе» (js/film.js)
const FILMY = /кино(?!лог)|фильм|сериал|мультик|кіно(?!лог)|фільм|серіал/i;
export const isFilmy = (p) => FILMY.test(`${p.title} ${p.note || ''}`);
export const filmPlans = () => (data?.ours || []).filter((p) => !p.done && isFilmy(p));
export const openFilmOf = (p) => import('./film.js').then((m) => m.openFilm({ plan: p })).catch(() => toast('Не загрузилось — нет связи'));
export const donePlans = () => (data?.ours || []).filter((p) => p.done);
export async function saveMem(id, path, method, body) {
  const { mem } = await mutate(`plans/${id}/${path}`, method, body);
  const p = data?.ours.find((x) => x.id === id);
  if (p) p.mem = mem;
  repaintOurs();
  return mem;
}
export function backToPlans(p) { const screen = document.querySelector('.plan-screen')?.parentElement; return screen ? setDone(screen, p, false) : null; }
function repaintOurs() { const screen = document.querySelector('.plan-screen')?.parentElement; if (view === 'ours' && screen && alive(screen)) renderPlans(screen); }
// Нагадуємо, поки другий чекає або квиток свіжий (тиждень)
const halfWaits = (p) => p.mem && !p.mem.mine && !p.mem.open && (p.mem.wrote || Date.now() - (p.mem.day || 0) < 7 * 864e5);
const album = () => import('./album.js').catch(() => { toast('Не загрузилось — нет связи'); return null; });
document.addEventListener('radovalka:plan-when', (e) => {
  const { id, when } = e.detail || {};
  const screen = document.querySelector('.plan-screen')?.parentElement;
  const p = data?.ours.find((x) => x.id === id);
  if (p) { gen += 1; p.when = when; }
  if (view === 'ours' && screen && alive(screen)) { if (id) renderPlans(screen); else reload(screen); }
});

export async function loadPlans() {
  const before = gen;
  const fresh = await get('plans');
  if (before === gen && !busy) data = withPending(fresh);
  document.dispatchEvent(new Event('radovalka:plans'));
  return data;
}

// Додати ідеї в «мої», не дублюючи тих, що вже прийшли з сервера
// 🍓 одним дотиком: план «Заняться любовью» — одразу другому (push «предложил план»), без форми
function loveBtn(screen) {
  const btn = h('button', {
    type: 'button', class: 'btn plan-love', 'aria-label': 'Предложить: заняться любовью',
    onclick: async () => {
      btn.disabled = true;
      try {
        const r = await mutate('plans', 'POST', { title: 'Заняться любовью', cat: 'love' });
        burst(btn, '🍓', 8);
        if (!addNew(screen, r)) toast(`${cap(who().partner)} увидит 🍓 — если тоже ❤️, будет совпадение`);
        if (alive(screen)) renderPlans(screen);
      } catch {
        btn.disabled = false;
        toast('Не отправилось — нет связи');
      }
    },
  }, '🍓');
  return btn;
}

// Відповідь на нову ідею. Другий уже пропонував таку саму — одразу збіг; вона вже спільна — кажемо, де шукати.
// true — збіг (тост уже показано), false — чекає відповіді
function addNew(screen, r) {
  if (!r.match) { addMine([r]); return false; }
  if (data && !data.ours.some((x) => x.id === r.idea.id)) data.ours.unshift(r.idea);
  if (data) for (const k of ['deck', 'later', 'mine']) data[k] = data[k].filter((x) => x.id !== r.idea.id);
  if (r.dup) toast('Это уже есть в «Наших планах» 💞');
  else {
    markSeen([r.idea.id]);
    celebrate(r.idea);
  }
  return true;
}

function addMine(list) {
  if (!data) return;
  const have = new Set(data.mine.map((x) => x.id));
  data.mine = [...list.filter((x) => !have.has(x.id)), ...data.mine];
}

// Крапка: є ідеї від другої половини без моєї відповіді або новий збіг
export function markPlans() {
  const fresh = !!data && (data.deck.length > 0 || freshMatches().length > 0);
  document.querySelector('.tab[data-tab="plans"]')?.classList.toggle('has-new', fresh);
}

// Що робить вкладка — один рядок під перемикачем
const ABOUT = {
  deck: () => '❤️ хочу, ⏳ потом, ✕ нет. Совпало у обоих — попадёт в «Наши планы».',
  ours: () => 'Только то, что вы оба отметили ❤️.',
  wheel: () => 'Не можете выбрать? Барабан выберет одно из «Наших планов».',
};

export function renderPlans(screen) {
  // Купони — наперед, поки відкриті «Идеи»: у «Наших планах» блок уже готовий
  if (!dice) loadCoupons().catch(() => {});
  const me = who();
  const pet = petFor('box');
  const counts = data ? { deck: data.deck.length, ours: data.ours.filter((p) => !p.done).length } : {};

  const seg = h('div', { class: 'mk-chips mk-kind plan-seg', role: 'radiogroup', 'aria-label': 'Раздел планов' },
    ...[['deck', 'Идеи'], ['ours', 'Наши планы'], ['wheel', 'Наугад']].map(([v, label]) => h('button', {
      type: 'button', role: 'radio', class: 'mk-chip', 'aria-checked': String(view === v),
      onclick: () => { view = v; renderPlans(screen); },
    }, label, counts[v] ? h('span', { class: 'plan-count' }, String(counts[v])) : null)));

  // «Вместе» — праворуч від заголовка, в одному рядку: місце під барабан і колоду
  const head = [h('div', { class: 'plan-head' }, h('h2', { class: 'title' }, 'Планы'), togetherCard()), seg,
    h('p', { class: 'plan-about' }, ABOUT[view](me.partner))];
  const paint = (...body) => screen.replaceChildren(h('div', { class: 'plan-screen' }, ...head, ...body.filter(Boolean)));

  if (!data) {
    const retry = () => {
      paint(h('p', { class: 'mk-wait' }, 'Загружаю…'));
      // Купони — разом із планами, щоб блок не підʼїжджав зверху вже після списку
      Promise.all([loadPlans(), view === 'ours' ? loadCoupons().catch(() => {}) : null])
        .then(() => { if (alive(screen)) renderPlans(screen); markPlans(); })
        .catch(() => {
          if (!alive(screen)) return;
          paint(h('p', { class: 'mk-wait' }, 'Не загрузилось — нет связи.'),
            h('button', { type: 'button', class: 'btn plan-wide', onclick: retry }, 'Попробовать ещё'));
        });
    };
    retry();
    return;
  }

  if (view === 'ours') paint(...oursView(screen, me, pet));
  else if (view === 'wheel') paint(...wheelView(screen, me, pet));
  else paint(...deckView(screen, me, pet));
  markPlans();
}

// Свіжі дані з сервера й перемальовка, якщо екран ще наш
function reload(screen) {
  loadPlans()
    .then(() => { markPlans(); if (alive(screen)) renderPlans(screen); })
    .catch(() => toast('Список не обновился — нет связи'));
}

function courier(pet, text) {
  if (!pet) return null;
  // Підказки — з цікавим поглядом, якщо таке фото є; святкова поза лишається для «Совпадение!»
  const pose = DATA.mascots[pet]?.poses.look ? 'look' : 'festive';
  return h('div', { class: 'courier plan-courier' },
    h('span', { class: 'mascot', html: mascotImg(pet, pose) }),
    h('p', { class: 'bubble' }, h('b', {}, `${petName(pet)}: `), text));
}

// ── Идеи ───────────────────────────────────────────────────────────────────

function deckView(screen, me, pet) {
  const idea = data.deck[0];
  const fresh = freshMatches();
  const banner = fresh.length ? h('button', {
    type: 'button', class: 'plan-banner', onclick: () => { view = 'ours'; renderPlans(screen); },
  }, `🎉 ${fresh.length > 1 ? `Новые совпадения: ${fresh.length}` : 'Новое совпадение'} — посмотреть`) : null;
  const tools = h('div', { class: 'plan-tools' },
    loveBtn(screen),
    h('button', { type: 'button', class: 'btn', onclick: () => editIdea(screen) }, '+ Своя идея'),
    h('button', { type: 'button', class: 'btn btn-primary', onclick: () => askIdeas(screen) }, '✨ Подкинуть идеи'));

  if (!idea) {
    return [banner,
      courier(pet, data.mine.length
        ? petLine(pet, 'deckDone', `Все идеи ${me.partner === 'она' ? 'от неё' : 'от него'} разобраны. Предложи ещё — вдруг совпадёт 😉`, 'deck')
        : petLine(pet, 'deckEmpty', 'Тут пусто. Добавь, куда хочется сходить или поехать, — или попроси меня подкинуть идей.', 'deck')),
      tools, waitingList(screen, me), laterList(screen, me)];
  }

  const card = ideaCard(idea, me);
  if (popNext) { card.classList.add('is-next'); popNext = false; }
  // Під кружком — підпис: три відповіді, їх треба розрізняти не лише за значком
  const voteBtn = (v, label, text) => h('button', {
    type: 'button', class: `plan-vote plan-vote-${v === 1 ? 'yes' : v === 0 ? 'later' : 'no'}`, 'aria-label': label,
    onclick: () => vote(screen, idea, v, card),
  }, h('span', { class: 'plan-vote-icon', 'aria-hidden': 'true' }, text), h('small', { class: 'plan-vote-label' }, label.toLowerCase()));
  // Улюбленець визирає з кута картки — без зайвої висоти, колода лишається на один екран
  if (pet) card.append(h('span', { class: 'mascot plan-card-pet', 'aria-hidden': 'true', html: mascotImg(pet, DATA.mascots[pet]?.poses.look ? 'look' : 'main') }));
  const lean = swipe(card, (v) => vote(screen, idea, v, card));
  // Поки жодного разу не змахнули — картка разок хитається: ✕ ліворуч, ❤️ праворуч
  nudge('plans', card, [() => lean(-60), () => lean(0), () => lean(60), () => lean(0)]);

  return [banner,
    h('div', { class: `plan-deck${data.deck.length > 1 ? ' has-more' : ''}` }, card),
    h('div', { class: 'plan-votes' }, voteBtn(-1, 'Нет', '✕'), voteBtn(0, 'Потом', '⏳'), voteBtn(1, 'Хочу', '❤️')),
    learned('plans') ? null : hintBar('plan-swipe-hint', 'потом', 'хочу'),
    data.deck.length > 1 ? h('p', { class: 'hint plan-hint' }, `Ещё ${data.deck.length - 1} после этой.`) : null,
    tools, waitingList(screen, me), laterList(screen, me)];
}

// Картка ідеї: великий значок теми, назва від руки, подробиці; foot — рядок унизу
function cardBody(p, extra = '', foot = null) {
  const [, emoji, label] = catOf(p.cat);
  return h('article', { class: `plan-card plan-cat-${p.cat} ${extra}`.trim() },
    h('span', { class: 'plan-card-emoji', 'aria-hidden': 'true' }, emoji),
    h('span', { class: 'plan-card-cat' }, label),
    h('h3', { class: 'plan-card-title' }, p.title),
    p.note ? h('p', { class: 'plan-card-note' }, p.note) : null,
    foot ? h('p', { class: 'plan-card-from' }, foot) : null);
}

function ideaCard(idea, me) {
  const she = me.partner === 'она';
  const from = idea.ai ? `✨ ${me.partner} ${she ? 'попросила' : 'попросил'} помощника` : `${she ? 'Предложила' : 'Предложил'} ${me.partner}`;
  return cardBody(idea, '', idea.own ? 'Твоя идея' : from);
}

// Перетягнути картку вбік — те саме, що натиснути ✕ чи ❤️; вертикальне гортання сторінки не заважає
function swipe(card, onVote) {
  let x0 = null;
  let dx = 0;
  const lean = (x) => {
    card.style.transform = x ? `translateX(${x}px) rotate(${x / 18}deg)` : '';
    card.dataset.lean = x > 40 ? 'yes' : x < -40 ? 'no' : '';
  };
  card.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    x0 = e.clientX;
    dx = 0;
    card.setPointerCapture(e.pointerId);
    card.classList.add('is-drag');
  });
  card.addEventListener('pointermove', (e) => {
    if (x0 == null) return;
    dx = e.clientX - x0;
    lean(dx);
  });
  const end = () => {
    if (x0 == null) return;
    x0 = null;
    card.classList.remove('is-drag');
    if (Math.abs(dx) > 90) { learn('plans'); onVote(dx > 0 ? 1 : 0); } else lean(0);
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', () => { dx = 0; end(); });
  return lean;
}

let voting = false;
// Після голосу наступна картка «вистрибує» — лише тоді, а не при кожному фоновому перемалюванні
let popNext = false;
async function vote(screen, idea, v, card) {
  if (voting) return;
  voting = true;
  gen += 1;
  if (v === 1) burst(card);
  sfx(v === 1 ? 'like' : 'pass');
  popNext = true;
  card.classList.add('is-gone');
  card.style.transform = v === -1 ? 'translateY(40%) scale(.8)' : `translateX(${v ? 130 : -130}%) rotate(${v ? 16 : -16}deg)`;
  card.dataset.lean = v === 1 ? 'yes' : v === 0 ? 'no' : 'never';
  if (!reduceMotion) await wait(240);
  // За id, а не за обʼєктом: фонове оновлення могло вже підмінити списки свіжими копіями
  data.deck = data.deck.filter((x) => x.id !== idea.id);
  if (v === 0 && data.later) data.later = [idea, ...data.later.filter((x) => x.id !== idea.id)];
  // ⏳ — улюбленець підказує, куди поділась ідея
  if (v === 0) petNote('Отложено ⏳ Найдёшь внизу, в «Отложенных».', 'look', 'later');
  voting = false;
  if (alive(screen)) renderPlans(screen);
  try {
    const r = await castVote(idea.id, v);
    if (r.match && r.idea) {
      if (!data.ours.some((p) => p.id === r.idea.id)) data.ours.unshift(r.idea);
      markSeen([r.idea.id]);
      if (alive(screen)) {
        renderPlans(screen);
        celebrate(r.idea);
      }
    }
  } catch (e) {
    if (e.status === 404) {
      // Автор встиг прибрати ідею — повертати картку нікуди
      toast('Эту идею уже убрали');
      reload(screen);
    } else {
      if (!data.deck.some((x) => x.id === idea.id)) data.deck.unshift(idea);
      if (data.later) data.later = data.later.filter((x) => x.id !== idea.id);
      if (alive(screen)) renderPlans(screen);
      toast(e.status ? 'Не сохранилось — попробуй ещё раз' : 'Не сохранилось — нет связи');
    }
  }
  markPlans();
}

// Збіг: улюбленець радіє разом із вами
function celebrate(idea) {
  // Збіг — і ваше сузірʼя на фоні спалахує
  flashConstellation();
  sfx('match');
  const pet = petFor('box');
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const ok = h('button', { type: 'button', class: 'btn btn-primary', onclick: close }, 'Ура!');
  const box = h('div', { class: 'plan-match', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Совпадение', onclick: (e) => { if (e.target === box) close(); } },
    h('div', { class: 'plan-match-hearts', 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, (_, i) => h('i', { style: `--i:${i}` }, '❤️'))),
    h('div', { class: 'plan-match-card' },
      pet ? h('span', { class: 'mascot', html: mascotImg(pet, 'festive') }) : null,
      h('h2', {}, 'Совпадение!'),
      h('p', { class: 'plan-match-title' }, `${catOf(idea.cat)[1]} ${idea.title}`),
      h('p', { class: 'plan-match-line' }, pet ? `${petName(pet)}: ${petTail(pet, 'match', 'вы оба этого хотите! Теперь это в «Наших планах» 💞', idea.id)}` :'Вы оба этого хотите — это теперь в «Наших планах» 💞'),
      ok));
  document.body.append(box);
  document.addEventListener('keydown', onKey);
  ok.focus();
}

// Мої ❤️, на які друга половина не відповіла «так». Чи бачила, чи відклала, чи «нет» — невідомо, і це навмисно
function waitingList(screen, me) {
  if (!data.mine.length) return null;
  return fold('wait', `Мои идеи ждут ответа · ${data.mine.length}`,
    h('p', { class: 'hint' }, `${cap(me.partner)} видит их у себя. Тоже ❤️ — будет совпадение. Ответы «нет» и «потом» остаются в секрете.`),
    h('ul', { class: 'plan-list' }, ...data.mine.map((p) => waitRow(screen, p))));
}

// Мої ⏳: захотілось — ❤️, і ідея знову в грі; зовсім ні — ✕ чи змах уліво. Другий не дізнається ні про ⏳, ні про ✕
function laterList(screen, me) {
  if (!data.later?.length) return null;
  return fold('later', `Отложенные · ${data.later.length}`,
    h('p', { class: 'hint' }, 'Захотелось — ❤️, совсем нет — ✕ или смахни влево.'),
    h('ul', { class: 'plan-list' }, ...data.later.map((p) => laterRow(screen, p))));
}

function laterRow(screen, p) {
  const no = h('button', {
    type: 'button', class: 'plan-row-btn', 'aria-label': `Убрать насовсем «${p.title}»`, onclick: () => dismiss(screen, p),
  }, '✕');
  const yes = h('button', {
    type: 'button', class: 'plan-row-btn plan-row-yes', 'aria-label': `Хочу: «${p.title}»`,
    onclick: (e) => revive(screen, p, e.currentTarget),
  }, '❤️');
  const row = planRow(p, h('span', { class: 'plan-row-acts' }, no, yes), 'div');
  const li = h('li', { class: 'plan-swipe' }, row);
  // Передумали в питанні — рядок, що виїхав, повертається перемальовкою
  swipeable(li, row, { canRight: () => false, fold: false, onLeft: async () => { await dismiss(screen, p); if (alive(screen)) renderPlans(screen); } });
  return li;
}

async function dismiss(screen, p) {
  if (!await ask({ title: `Убрать «${p.title}» насовсем?`, text: 'Больше не покажу. Вернуть уже не получится.', yes: 'Убрать', say: 'forever' })) return;
  gen += 1;
  try {
    await castVote(p.id, -1);
    data.later = data.later.filter((x) => x.id !== p.id);
    if (alive(screen)) renderPlans(screen);
  } catch (e) {
    if (e.status === 404) { toast('Эту идею уже убрали'); reload(screen); } else toast('Не сохранилось — нет связи');
  }
}

async function revive(screen, p, btn) {
  btn.disabled = true;
  burst(btn);
  sfx('like');
  gen += 1;
  try {
    const r = await castVote(p.id, 1);
    data.later = data.later.filter((x) => x.id !== p.id);
    if (r.match && r.idea) {
      if (!data.ours.some((x) => x.id === r.idea.id)) data.ours.unshift(r.idea);
      markSeen([r.idea.id]);
      if (alive(screen)) { renderPlans(screen); celebrate(r.idea); }
    } else {
      if (!data.mine.some((x) => x.id === p.id)) data.mine.unshift(p);
      if (alive(screen)) renderPlans(screen);
      if (!r.queued) toast(`❤️ — если ${who().partner} тоже захочет, будет совпадение`);
    }
  } catch (e) {
    btn.disabled = false;
    if (e.status === 404) { toast('Эту идею уже убрали'); reload(screen); } else toast('Не сохранилось — нет связи');
  }
  markPlans();
}

// Своя ідея, що чекає: змах уліво — прибрати (як ✕, з тим самим питанням); чужу прибрати не можна
function waitRow(screen, p) {
  const btn = p.own ? h('button', {
    type: 'button', class: 'plan-row-btn', 'aria-label': `Убрать «${p.title}»`, onclick: () => removeIdea(screen, p),
  }, '✕') : null;
  if (!p.own) return planRow(p, null);
  const row = planRow(p, btn, 'div');
  const li = h('li', { class: 'plan-swipe' }, row);
  // Передумали в питанні — картка, що вилетіла, повертається перемальовкою
  swipeable(li, row, { canRight: () => false, fold: false, onLeft: async () => { await removeIdea(screen, p); if (alive(screen)) renderPlans(screen); } });
  return li;
}

function planRow(p, action, tag = 'li', extra = null) {
  const [, emoji] = catOf(p.cat);
  return h(tag, { class: `plan-row${p.done ? ' is-done' : ''}` },
    h('span', { class: 'plan-row-emoji', 'aria-hidden': 'true' }, emoji),
    h('span', { class: 'plan-row-text' },
      h('span', { class: 'plan-row-title' }, p.title),
      p.note ? h('span', { class: 'plan-row-note' }, p.note) : null, extra),
    action);
}

async function removeIdea(screen, p) {
  if (!await ask({ title: `Убрать идею «${p.title}»?`, text: 'Она пропадёт у вас обоих.', yes: 'Убрать', say: 'removeIdea' })) return;
  try {
    await mutate(`plans/${p.id}`, 'DELETE');
    data.mine = data.mine.filter((x) => x.id !== p.id);
    if (alive(screen)) renderPlans(screen);
  } catch (e) {
    if (e.status === 409) {
      toast('Уже совпало — теперь это ваш общий план 💞');
      reload(screen);
    } else toast('Не удалилось — нет связи');
  }
}

// ── Наши планы ────────────────────────────────────────────────────────────

// Купони з «Кубиков» — плани на зустріч: невиконані зверху «Наших планов», виконані — у колекції. Вантажиться окремо;
// тексти 18+ на спільному екрані, тож згорнуто, поки не розгорнуть (памʼятає цей телефон)
const OPEN_COUPONS = 'radovalka:open-coupons';
// Купони тримаємо між перемальовками: блок одразу зі збереженого, без зникання на час запиту
let dice = null;
let diceLoad = null;
function loadCoupons() {
  diceLoad ||= get('dice?coupons=1').then((info) => { dice = info; return info; }).finally(() => { diceLoad = null; });
  return diceLoad;
}
// Купон із черги пішов — обидва блоки перечитати (запит, що вже летів, міг бачити старе)
let reloadCoupons = () => {};
let reloadMatches = () => {};
document.addEventListener('radovalka:coupons-sent', async () => {
  await Promise.allSettled([diceLoad, hotLoad]);
  reloadCoupons();
  reloadMatches();
});
function couponsBlock(screen) {
  const box = h('section', { class: 'plan-coupons', hidden: true });
  let hidden = true;
  try { hidden = localStorage.getItem(OPEN_COUPONS) !== '1'; } catch { /* приватне вікно */ }
  const setHidden = (v) => { try { localStorage.setItem(OPEN_COUPONS, v ? '0' : '1'); } catch { /* приватне вікно */ } hidden = v; paint(); };
  let shown = '';
  const paint = () => {
    const list = dice?.list || [];
    box.hidden = !list.length;
    if (!list.length) { box.replaceChildren(); return; }
    const partner = who().partner;
    // src у кубикових немає — для черги це 'dice'
    const seen = list.map((raw) => ({ ...withQueue({ ...raw, src: raw.src || 'dice' }), raw }));
    const openOnes = seen.filter((c) => !c.done);
    const done = seen.filter((c) => c.done);
    // Хто кому — у заголовку полиці; на плитці — чий хід (у колекції — хто кому робив)
    // Коротко — плитка вузька; повна відповідь другого — у самому купоні
    const answered = { yes: '🔥 Обещано', meet: '📅 При встрече', soon: '📅 На днях', no: '🙈 Не сейчас' };
    const theirMove = `⏳ ${partner === 'она' ? 'Её' : 'Его'} ход`;
    const stateOf = (c) => ({
      me: c.claimed ? '👉 Твой ход: исполни' : theirMove,
      them: c.claimed ? answered[c.ans] || theirMove : '👉 Твой ход: предъяви',
      both: '👉 Любой из вас',
    }[doerOf(c)]);
    // Своя полиця для кожного напрямку; те, де хід мій, — першими
    const myTurn = (c) => (doerOf(c) === 'me') === !!c.claimed;
    const byDoer = (items) => ['them', 'me', 'both'].flatMap((d) => {
      const some = items.filter((c) => doerOf(c) === d).sort((a, b) => myTurn(b) - myTurn(a));
      return some.length ? [h('h3', { class: `plan-dir is-${d}`, 'aria-label': `${doerText(some[0])}: ${some.length}` }, doerMark(some[0]), `· ${some.length}`), shelf(`coupons-${d}`, some, row)] : [];
    });
    // Купони «🎫 Лотереи», «🔐 Сейфа» й «🔥 Совпадёт?» — свій екран (свої запити); кубикові — повтор кидка
    const row = (c) => h('button', { type: 'button', class: `plan-coupon${c.done ? ' is-done' : ''}`, onclick: async () => {
      const after = () => { if (alive(screen)) renderPlans(screen); };
      if (c.src === 'hot' || c.src === 'ticket' || c.src === 'safe') { (await import('./coupon.js')).couponShow(c.raw, after); return; }
      const { diceShow } = await import('./dice.js');
      diceShow(c.raw, after, { id: c.id });
    } },
      c.icons?.length ? h('span', { class: 'plan-coupon-dice', 'aria-hidden': 'true' }, ...c.icons.map((ic) => h('i', {}, ic))) : null,
      h('span', { class: 'plan-coupon-what' }, c.text),
      h('small', {}, ...(c.done ? [doerMark(c), h('b', { class: 'plan-coupon-stars' }, c.stars ? ` 🔥${'★'.repeat(c.stars)}` : ' ✓')] : [stateOf(c)])));
    box.replaceChildren(
      h('button', { type: 'button', class: 'plan-coupons-head', 'aria-expanded': String(!hidden), onclick: () => setHidden(!hidden) },
        h('b', {}, `🎲 ${isTogether() ? 'Наши купоны' : 'Купоны на встречу'}${openOnes.length ? ` · ${openOnes.length}` : ''}`), h('span', { class: 'plan-coupons-hide', 'aria-hidden': 'true' }, hidden ? '▾' : '▴')),
      ...(hidden ? [] : [
      ...(openOnes.length ? byDoer(openOnes) : [h('p', { class: 'hint' }, 'Все купоны исполнены 🔥 Бросай новые в «Играх» → «Для двоих» → «Кубики»')]),
      ...(done.length ? [lazyFold('coupons-done', `💌 Наша коллекция · ${done.length}`, () => shelf('coupons-done', done, row))] : [])]));
  };
  if (dice) { shown = JSON.stringify(dice); paint(); }
  // Свіже з сервера — перемальовуємо, лише якщо щось змінилось
  reloadCoupons = () => loadCoupons().then(() => {
    if (!box.isConnected) return;
    const now = JSON.stringify(dice);
    if (now !== shown) { shown = now; paint(); }
  }).catch(() => {});
  reloadCoupons();
  return box;
}

// «🔥 Наши совпадения»: усе, що збіглось у «🔥 Совпадёт?», з усіх ігор — по рівнях, спершу «Обоим хочется».
// 18+ на спільному екрані, тож згорнуто, поки не розгорнуть (памʼятає цей телефон); рівні — кожен своєю «шторкою».
// Купон предʼявляють і оцінюють у «Купонах на встречу», тут — «ждёт встречи» чи «было ★★★».
// «Можно попробовать» (один «да», другий «може») купоном стає, коли запропонували й другий сказав «Давай»
const OPEN_MATCHES = 'radovalka:open-matches';
let hotHits = null;
let hotLoad = null;
// Яку плитку збігів відкрито під полицею
let hitOpen = '';
function loadMatches() {
  hotLoad ||= get('hot/matches').then((r) => { hotHits = r.list || []; return hotHits; }).finally(() => { hotLoad = null; });
  return hotLoad;
}
function matchesBlock(screen) {
  const box = h('section', { class: 'plan-coupons plan-matches', hidden: true });
  let open = false;
  try { open = localStorage.getItem(OPEN_MATCHES) === '1'; } catch { /* приватне вікно */ }
  const toggle = () => {
    open = !open;
    try { localStorage.setItem(OPEN_MATCHES, open ? '1' : '0'); } catch { /* приватне вікно */ }
    paint();
  };
  // Те саме питання могло дати кілька купонів: хоч один не виконано — чекає; виконані — найсвіжіша оцінка
  const status = (x) => {
    const cps = (x.cps || []).map((c) => withQueue({ ...c, src: 'hot' }));
    const was = cps.filter((c) => c.done).sort((a, b) => b.done - a.done)[0];
    return [was ? `было ${was.stars ? '★'.repeat(was.stars) : '✓'}` : '', cps.some((c) => !c.done) ? (was ? 'ждёт снова' : 'ждёт встречи') : ''].filter(Boolean).join(' · ');
  };
  const she = who().partner === 'она';
  const asked = (x) => ({ sent: '💌 Ждём ответа', got: `👉 ${she ? 'Она' : 'Он'} предлагает`, no: '🙈 Не сейчас' }[x.ask?.state] || (x.can ? '💌 Предложить' : ''));
  // Під полицею: увесь текст, коли збіглось і що з цим можна зробити
  const detail = (x) => {
    const acts = x.ask?.state === 'got' ? [['yes', '🔥 Давай'], ['no', 'Пока нет']] : x.can ? [['ask', '💌 Предложить']] : [];
    const note = x.ask?.state === 'got' ? `${she ? 'Она предлагает' : 'Он предлагает'} попробовать`
      : x.ask?.state === 'sent' ? `Ты ${DATA.side === 'vin' ? 'предложил' : 'предложила'} — ждём ответа`
        : x.ask?.state === 'no' ? 'Пока не сейчас. Предложить снова можно через месяц' : '';
    const btns = acts.map(([act, label]) => h('button', { type: 'button', class: `cdue-btn${act === 'no' ? '' : ' is-main'}`, onclick: async () => {
      btns.forEach((b) => { b.disabled = true; });
      await offerHot(act === 'ask' ? x : x.ask, act);
      reloadMatches();
      reloadCoupons();
      btns.forEach((b) => { b.disabled = false; });
    } }, label));
    return h('div', { class: 'plan-hit-more' },
      h('small', {}, `${MATCH[x.m][0]} ${MATCH[x.m][1]} · ${dayMonth(x.at)}${x.times > 1 ? ` · совпало ${x.times} ${x.times % 10 >= 2 && x.times % 10 <= 4 && (x.times % 100 < 12 || x.times % 100 > 14) ? 'раза' : 'раз'}` : ''}`),
      h('p', {}, x.text),
      note ? h('small', {}, note) : null,
      btns.length ? h('div', { class: 'cdue-acts' }, ...btns) : null);
  };
  const hitShelf = (lvl, items) => {
    const slot = h('div', { class: 'plan-hit-slot', 'aria-live': 'polite' });
    const root = h('div', {});
    const pick = () => {
      const x = items.find((y) => y.id === hitOpen);
      slot.replaceChildren(...(x ? [detail(x)] : []));
      for (const t of root.querySelectorAll('.plan-hit')) { t.classList.toggle('is-open', t.dataset.id === hitOpen); t.setAttribute('aria-expanded', String(t.dataset.id === hitOpen)); }
    };
    const row = (x) => h('button', { type: 'button', class: `plan-coupon plan-hit${x.id === hitOpen ? ' is-open' : ''}`, 'data-id': x.id, 'aria-expanded': String(x.id === hitOpen), onclick: () => { hitOpen = hitOpen === x.id ? '' : x.id; pick(); } },
      h('span', { class: 'plan-coupon-what' }, x.text),
      h('small', {}, `${MATCH[x.m][0]} ${MATCH[x.m][1]}`),
      asked(x) || status(x) ? h('small', { class: 'plan-coupon-stars' }, asked(x) || status(x)) : null);
    root.append(shelf(`match-${lvl}`, items, row), slot);
    pick();
    return root;
  };
  const paint = () => {
    const list = hotHits || [];
    box.hidden = !list.length;
    if (!list.length) { box.replaceChildren(); return; }
    const head = h('button', { type: 'button', class: 'plan-coupons-head', 'aria-expanded': String(open), onclick: toggle },
      h('b', {}, `🔥 Наши совпадения · ${list.length}`), h('span', { class: 'plan-coupons-hide', 'aria-hidden': 'true' }, open ? '▴' : '▾'));
    if (!open) { box.replaceChildren(head); return; }
    // Те, що чекає моєї відповіді, — першим
    const byBest = (a, b) => ((b.ask?.state === 'got') - (a.ask?.state === 'got')) || (b.m - a.m) || (b.at - a.at);
    box.replaceChildren(head, ...HOT_LEVELS.map(([lvl, icon, name]) => {
      const mine = list.filter((x) => x.level === lvl).sort(byBest);
      return mine.length ? lazyFold(`match-${lvl}`, `${icon} ${name} · ${mine.length}`, () => hitShelf(lvl, mine)) : null;
    }).filter(Boolean));
  };
  let shown = '';
  if (hotHits) { shown = JSON.stringify(hotHits); paint(); }
  reloadMatches = () => loadMatches().then(() => {
    if (!box.isConnected) return;
    const now = JSON.stringify(hotHits);
    if (now !== shown) { shown = now; paint(); }
  }).catch(() => {});
  reloadMatches();
  return box;
}

function oursView(screen, me, pet) {
  const fresh = new Set(freshMatches().map((p) => p.id));
  markSeen(data.ours.map((p) => p.id));
  // Обраний колесом («Идём!») — угорі
  const nextId = data.next?.id;
  // Білетами вгорі: запрошення мені, найближче домовлене й те, що вже минуло («сделали?»); решта — рядками:
  // спершу з датою, далі без неї, наприкінці — «когда встретимся»
  const all = data.ours.filter((p) => !p.done).map((p) => ({ ...p, when: liveWhen(p.when) }));
  const invites = all.filter((p) => isInvite(p.when)).sort((a, b) => a.when.at - b.when.at);
  const past = all.filter((p) => isPast(p.when)).sort((a, b) => b.when.at - a.when.at).slice(0, 1);
  const soon = all.filter((p) => p.when?.ok && p.when.at && p.when.at + LASTS > Date.now()).sort((a, b) => a.when.at - b.when.at).slice(0, 1);
  const top = [...invites, ...soon, ...past];
  const rank = (p) => (p.when?.at ? 0 : p.when?.meet ? 2 : 1);
  const open = all.filter((p) => !top.includes(p)).sort((a, b) => rank(a) - rank(b) || (a.when?.at || 0) - (b.when?.at || 0) || (b.id === nextId) - (a.id === nextId));
  const tickets = top.map((p) => {
    const emoji = catOf(p.cat)[1];
    if (isInvite(p.when)) return ticketEl(p, emoji, { top: `💌 ${me.partner === 'она' ? 'Она' : 'Он'} зовёт тебя`, acts: inviteActs(p) });
    if (isPast(p.when)) {
      return ticketEl(p, emoji, { top: '✨ Сделали?', acts: [
        h('button', { type: 'button', class: 'is-main', onclick: (e) => { burst(e.currentTarget, '🎉', 10); setDone(screen, p, true); } }, 'Сделали ✓'),
        h('button', { type: 'button', onclick: () => openWhen(p) }, 'Новая дата')] });
    }
    return ticketEl(p, emoji, { top: '🎟 Ближайшее', onTap: () => openWhen(p), acts: isFilmy(p) ? [h('button', { type: 'button', class: 'is-main', onclick: () => openFilmOf(p) }, '🍿 Смотрим вместе')] : [] });
  });
  const chip = (p) => h('button', { type: 'button', class: `plan-when${p.when ? ' is-set' : ''}`, onclick: () => openWhen(p) },
    ...[!p.when ? '📅 Когда?' : p.when.meet ? (isTogether() ? '💞 вы рядом!' : '💞 когда встретимся') : [whenText(p.when.at, true), p.when.ok ? null : h('small', {}, 'ждём ответ')]].flat().filter(Boolean));
  const done = data.ours.filter((p) => p.done);
  const filmBtn = (p) => (isFilmy(p) ? h('button', { type: 'button', class: 'plan-when', onclick: () => openFilmOf(p) }, '🍿 Смотрим') : null);
  const doneBtn = (p) => h('button', {
    type: 'button', class: 'plan-done', onclick: () => setDone(screen, p, true),
  }, 'сделали ✓');

  const coupons = couponsBlock(screen);
  const matches = matchesBlock(screen);
  if (!data.ours.length) {
    return [coupons, matches, courier(pet, 'Пока совпадений нет. Отмечай идеи — когда вы оба ❤️ одно и то же, оно появится здесь.'),
      h('button', { type: 'button', class: 'btn btn-primary plan-wide', onclick: () => { view = 'deck'; renderPlans(screen); } }, 'К идеям')];
  }
  return [
    coupons,
    matches,
    ...tickets,
    all.length >= 2 ? h('button', { type: 'button', class: 'btn btn-primary plan-wide', onclick: () => { view = 'wheel'; renderPlans(screen); } }, data.spin ? '🎰 Что выпало' : '🎰 Выбрать наугад') : null,
    open.length
      ? h('ul', { class: 'plan-list' }, ...open.map((p) => {
        const row = swipeRow(screen, p, doneBtn(p), chip(p), filmBtn(p));
        if (fresh.has(p.id)) row.firstChild.append(h('span', { class: 'plan-new' }, 'новое'));
        if (p.id === nextId) row.firstChild.append(h('span', { class: 'plan-new plan-go' }, '🎡 идём'));
        return row;
      }))
      : top.length ? null : h('p', { class: 'mk-wait' }, 'Всё, что совпало, уже сделано 🎉 В «Идеях» найдутся новые.'),
    done.length ? h('button', { type: 'button', class: 'plan-album', onclick: () => album().then((m) => m?.openAlbum()) },
      h('span', { 'aria-hidden': 'true' }, '🎞'), h('b', {}, `Наши билеты · ${done.length}`),
      done.some(halfWaits) ? h('small', {}, 'твоя половинка ждёт') : null) : null,
  ];
}

// Спільний план: змах вправо — «сделали» (з конфеті); повернути — з квитка в альбомі
function swipeRow(screen, p, action, extra = null, more = null) {
  const row = planRow(p, action, 'div', extra);
  if (more) extra.after(more);
  const li = h('li', { class: 'plan-swipe' }, row);
  swipeable(li, row, { onRight: () => { burst(row, '🎉', 8); setDone(screen, p, true); } });
  return li;
}

async function setDone(screen, p, done) {
  const prev = p.done;
  // Шукаємо за id у поточних даних — після фонового оновлення p може бути старою копією
  const mark = (value) => { const cur = data.ours.find((x) => x.id === p.id); if (cur) { cur.done = value; cur.when = value ? null : p.when; } };
  mark(done);
  renderPlans(screen);
  try {
    const r = await mutate(`plans/${p.id}`, 'PUT', { done });
    if (!done) return;
    const cur = data.ours.find((x) => x.id === p.id);
    if (cur) cur.mem = r.mem || null;
    const m = await album();
    if (m && cur?.mem) m.openTicket(cur, { tear: !cur.mem.mine }); else toast('Ура! Отмечено ✓');
  } catch {
    mark(prev);
    if (alive(screen)) renderPlans(screen);
    toast('Не сохранилось — нет связи');
  }
}

// ── Колесо «что сегодня» ──────────────────────────────────────────────────

const PICK_LINES = [
  'Барабан сказал — значит, так тому и быть 🎰',
  'Решено! Осталось выбрать день 📅',
  'Отличный выбор — моя лапа за! 🐾',
  'Вот и план. Не забудьте мне потом всё рассказать 😉',
];
const PET_LINES = ['Это и про меня! Без меня не начинайте 🐾', 'Ура, я тоже участвую! Уже жду 🐾'];

// «Вместе» — у «Планах» угорі: зустріч — теж план. Значок планет той самий, що був у шапці; тап — шторка «Вместе»
function togetherCard() {
  const festive = chipFestive();
  const planets = document.querySelector('#together-chip .chip-planets')?.cloneNode(true);
  return h('button', {
    type: 'button', class: `plan-together${festive ? ' is-festive' : ''}`, 'aria-label': `Вместе: ${chipLabel()}`,
    onclick: () => document.dispatchEvent(new Event('radovalka:open-together')),
  }, planets || h('span', { 'aria-hidden': 'true' }, '🪐'), h('span', { class: 'plan-together-text' }, chipLabel(), festive ? ' 🎉' : ''), h('span', { class: 'plan-together-go', 'aria-hidden': 'true' }, '›'));
}

// Колесо вдвох: один кличе «Крутим?» зі своїми темами, другий обирає свої й тисне «Готов» — тоді крутить сервер.
// У колесо — теми, обрані обома. Одне обертання на день на двох, результат обовʼязковий
function wheelView(screen, me, pet) {
  const open = data.ours.filter((p) => !p.done);
  const cats = CATS.filter(([k]) => open.some((p) => p.cat === k));
  const inv = data.invite;
  const iCalled = inv?.by === DATA.side;
  const theyCalled = !!inv && !iCalled;
  const she = me.partner === 'она';
  // Теми, яких ще не бачили (зʼявились нові спільні плани), — одразу обрані; зняті людиною — лишаються знятими
  wheelCats ||= new Set();
  for (const [k] of cats) if (!wheelSeen.has(k)) { wheelSeen.add(k); wheelCats.add(k); }
  // Покликав — показуємо надіслані теми; їх можна змінити, поки другий не натиснув «Готов» (запрошення тихо оновиться)
  if (iCalled && !wheelSynced) { wheelCats = new Set(inv.cats.length ? inv.cats : cats.map(([k]) => k)); wheelSynced = true; }
  if (!iCalled) wheelSynced = false;
  // Покликали мене: у барабані теми обох — його/її вже обрані й не знімаються, свої додаю зверху
  const theirAll = theyCalled && !inv.cats.length;
  const theirs = new Set(theyCalled ? (theirAll ? cats.map(([k]) => k) : inv.cats) : []);
  if (theyCalled && wheelInvAt !== inv.at) { wheelCats = new Set(theirs); wheelInvAt = inv.at; }
  for (const k of theirs) wheelCats.add(k);
  const myCats = wheelCats;

  if (open.length < 2 && !data.spin) {
    return [courier(pet, 'Барабану нужно хотя бы два общих плана. Отмечай идеи — каждое совпадение попадёт сюда.'),
      h('button', { type: 'button', class: 'btn btn-primary plan-wide', onclick: () => { view = 'deck'; renderPlans(screen); } }, 'К идеям')];
  }

  // Що на колесі: сьогоднішні сектори з сервера; інакше — превʼю з обраних тем (покликали — перетин з його/її)
  const byId = new Map(data.ours.map((p) => [p.id, p]));
  const preview = () => {
    const want = [...myCats];
    const inWant = open.filter((p) => want.includes(p.cat));
    const pool = inWant.length ? inWant : open;
    return pool.length > WHEEL_MAX ? [...pool].sort(() => Math.random() - 0.5).slice(0, WHEEL_MAX) : pool;
  };
  let slots = (data.spin?.slots || []).map((id) => byId.get(id)).filter(Boolean);
  if (!slots.length) {
    const picked = data.spin && byId.get(data.spin.id);
    slots = picked ? [picked, ...preview().filter((p) => p.id !== picked.id)].slice(0, WHEEL_MAX) : preview();
  }
  const reel = makeReel(slots);
  const result = h('div', { class: 'plan-pick', 'aria-live': 'polite' });
  const spinTo = async (id) => {
    const i = slots.findIndex((p) => p.id === id);
    if (i < 0) return;
    spinning = true;
    try { await reel.spin(i); } finally { spinning = false; }
    if (reel.el.isConnected) { sfx('pick'); showPick(result, slots[i], data.spin); }
  };
  // Барабан і кнопка під ним (замість маточини колеса)
  const wheel = (hub) => h('div', { class: 'plan-reel-box' }, reel.el, hub);
  const seenKey = `radovalka:wheel-seen:${DATA.side}`;
  const markSeen = (at) => { try { localStorage.setItem(seenKey, String(at)); } catch { /* приватне вікно */ } };

  // ── Останнє обертання: колесо стоїть на результаті; хто бачить уперше — у нього воно прокрутиться.
  // Нове запрошення (від будь-кого) — важливіше за старий результат
  if (data.spin && !inv) {
    let seen = '';
    try { seen = localStorage.getItem(seenKey) || ''; } catch { /* приватне вікно */ }
    markSeen(data.spin.at);
    // «Ещё раз?» — знову кличемо другого (крутимо вдвох скільки завгодно)
    const hub = h('button', {
      type: 'button', class: 'plan-hub plan-hub-again',
      onclick: async () => {
        hub.disabled = true;
        try {
          const r = await mutate('plans/invite', 'POST', { cats: [...wheelCats] });
          data.invite = r.invite;
          renderPlans(screen);
          toast(r.reaches ? `${cap(me.partner)} получит приглашение 💜` : `${cap(me.partner)} увидит, когда откроет «Планы»`);
        } catch (e) {
          hub.disabled = false;
          if (e.status === 409) { reload(screen); return; }
          toast('Не отправилось — нет связи');
        }
      },
    }, 'Ещё раз?');
    if (seen !== String(data.spin.at) && !reduceMotion) {
      reel.set(0);
      requestAnimationFrame(() => requestAnimationFrame(() => spinTo(data.spin.id)));
    } else {
      reel.set(Math.max(0, slots.findIndex((p) => p.id === data.spin.id)));
      const p = byId.get(data.spin.id);
      if (p) showPick(result, p, data.spin);
      else result.append(h('p', { class: 'hint plan-hint' }, 'Барабан уже крутили. Захотите ещё — жмите «Ещё раз?».'));
    }
    return [wheel(hub), result];
  }

  reel.set(0);
  // Теми — кілька одразу; зняли всі — колесо бере всі. Покликали з усіма темами — обирати нічого
  const whose = she ? 'её' : 'его';
  const chips = cats.length > 1 && !theirAll ? h('div', { class: 'mk-chips mk-row plan-filter', role: 'group', 'aria-label': 'Темы' },
    ...cats.map(([k, emoji, label]) => h('button', {
      type: 'button', class: `mk-chip${theirs.has(k) ? ' is-theirs' : ''}`,
      'aria-pressed': String(myCats.has(k)), 'aria-checked': String(myCats.has(k)),
      onclick: async () => {
        if (theirs.has(k)) { toast(`Это ${whose} тема — она останется в барабане`); return; }
        if (wheelCats.has(k)) wheelCats.delete(k); else wheelCats.add(k);
        renderPlans(screen);
        // Уже покликали — оновлюємо теми в запрошенні (без нового push)
        if (iCalled) {
          try { const r = await mutate('plans/invite', 'POST', { cats: [...wheelCats] }); data.invite = r.invite; } catch { toast('Темы не обновились — нет связи'); }
        }
      },
    }, `${emoji} ${label}`, theirs.has(k) ? h('small', { class: 'plan-their' }, whose) : null))) : null;

  let hub;
  let note;
  if (theyCalled) {
    // Покликали мене: обираю свої теми — «Готов», і крутить сервер
    hub = h('button', {
      type: 'button', class: 'plan-hub',
      onclick: async () => {
        hub.disabled = true;
        let r;
        try {
          r = await mutate('plans/spin', 'POST', { cats: [...wheelCats] });
        } catch (e) {
          hub.disabled = false;
          toast(e.status === 409 ? 'Приглашение уже не действует' : 'Барабан не крутится — нет связи');
          if (e.status === 409) reload(screen);
          return;
        }
        data.spin = r.spin;
        data.invite = null;
        data.next = { id: r.spin.id, by: r.spin.by, at: r.spin.at };
        // Перемалювання з тими самими секторами, що зберіг сервер, — і колесо крутиться (ще «не бачили»)
        renderPlans(screen);
      },
    }, 'Готов!');
    note = courier(pet, petTail(pet, 'wheelInvited', theirAll
      ? `${cap(me.partner)} зовёт крутить — в барабане все темы. Жми «Готов»!`
      : `${cap(me.partner)} зовёт крутить! ${cap(whose)} темы уже отмечены — добавь свои и жми «Готов».`, inv.at));
  } else if (iCalled) {
    hub = h('button', { type: 'button', class: 'plan-hub', disabled: true }, 'Ждём…');
    watchReady(screen);
    note = h('div', {},
      courier(pet, petTail(pet, 'wheelCalled', `Позвали ${she ? 'её' : 'его'}! ${cap(me.partner)} ${she ? 'будет готова' : 'будет готов'} — и барабан закрутится у обоих 🎰`, inv.at)),
      h('button', {
        type: 'button', class: 'btn plan-wide',
        onclick: async () => {
          try { await mutate('plans/invite', 'DELETE'); data.invite = null; renderPlans(screen); } catch { toast('Не получилось — нет связи'); }
        },
      }, 'Отменить приглашение'));
  } else {
    hub = h('button', {
      type: 'button', class: 'plan-hub',
      onclick: async () => {
        hub.disabled = true;
        try {
          const r = await mutate('plans/invite', 'POST', { cats: [...wheelCats] });
          data.invite = r.invite;
          renderPlans(screen);
          toast(r.reaches ? `${cap(me.partner)} получит приглашение 💜` : `${cap(me.partner)} увидит, когда откроет «Планы»`);
        } catch (e) {
          hub.disabled = false;
          if (e.status === 409) { reload(screen); return; }
          toast('Не отправилось — нет связи');
        }
      },
    }, 'Крутим?');
    note = h('p', { class: 'hint plan-hint' }, `Выбери темы и позови — ${me.partner} отметит свои, и барабан закрутится для вас обоих.`);
  }

  if (chips) ribbon(chips);
  // Що робити — над колесом, щоб не сховалось під меню
  return [chips, h('div', { class: 'plan-note' }, note), wheel(hub),
    open.length > WHEEL_MAX ? h('p', { class: 'hint plan-hint' }, `На барабане до ${WHEEL_MAX} планов — каждый раз другие.`) : null,
    result];
}

function showPick(box, p, spin) {
  const pet = p.cat === 'pets' ? pick(Object.keys(DATA.mascots)) || petFor('box') : petFor('box');
  // Хто крутив: я — «решено»; другий — «он покрутил / она покрутила» (рід — за його/її половиною)
  // Крутили вдвох (spin.with); старі обертання — один
  // Улюбленець — над карткою, інакше на телефоні його ховає нижнє меню
  box.replaceChildren(
    courier(pet, p.cat === 'pets' ? petLine(pet, 'petsPlan', pick(PET_LINES)) : petLine(pet, 'pick', pick(PICK_LINES), spin?.id ?? p.id)),
    cardBody(p, 'plan-pick-card'),
    h('p', { class: 'hint plan-hint' }, spin?.with
      ? 'Барабан выбрал для вас двоих — план уже первым в «Наших планах». Ещё раз — снова вдвоём.'
      : 'Решено — план уже первым в «Наших планах» у вас обоих.'));
}

// Тап по сповіщенню «Колесо выбрало» — одразу «Наши планы»
export function showOurs() { view = 'ours'; }
export function showWheel() { view = 'wheel'; }
export function showDeck() { view = 'deck'; }

// Барабан: смужка з назвами (повторена кілька разів), у віконці видно три рядки — посередині обраний.
// spin(i) — прокрутка з кількох обертів до плану i; set(i) — одразу на ньому
const REEL_ROW = 52;
const REEL_REPS = 9;
function makeReel(slots) {
  const n = slots.length;
  const strip = h('ul', { class: 'reel-strip' }, ...Array.from({ length: n * REEL_REPS }, (_, j) => {
    const p = slots[j % n];
    return h('li', {}, h('span', { class: 'reel-emoji', 'aria-hidden': 'true' }, catOf(p.cat)[1]), h('span', { class: 'reel-title' }, p.title));
  }));
  const el = h('div', { class: 'plan-reel', role: 'img', 'aria-label': `Барабан: ${slots.map((p) => p.title).join(', ')}` }, strip);
  const at = (k, ms = 0) => {
    strip.style.transition = ms ? `transform ${ms}ms cubic-bezier(.12, .78, .18, 1)` : 'none';
    strip.style.transform = `translateY(${(1 - k) * REEL_ROW}px)`;
  };
  return {
    el,
    set: (i) => at(n + i),
    spin: async (i) => {
      at(i % n);
      void strip.offsetHeight;
      if (reduceMotion) { at(n + i); return; }
      requestAnimationFrame(() => at((REEL_REPS - 2) * n + i, SPIN_MS));
      // Клац на кожен проїханий рядок, у такт з анімацією
      sfxSpin((REEL_REPS - 2) * n + i - (i % n), SPIN_MS);
      await wait(SPIN_MS + 60);
    },
  };
}

// ── Шторки: своя ідея і «Подкинуть идеи» ───────────────────────────────────

function catChips(current, choose) {
  const box = h('div', { class: 'plan-cats', role: 'radiogroup', 'aria-label': 'Тема' });
  const chip = (k) => {
    const [, emoji, label] = catOf(k);
    return h('button', {
      type: 'button', role: 'radio', class: 'plan-cat', 'data-k': k, 'aria-checked': String(current() === k),
      onclick: () => {
        choose(k);
        box.querySelectorAll('.plan-cat').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.k === k)));
      },
    }, h('span', { class: 'plan-cat-ic', 'aria-hidden': 'true' }, emoji), label);
  };
  box.append(...CAT_ORDER.map(chip));
  return box;
}

// Шторка з формою; після закриття (будь-яким способом) перемальовуємо екран — список міг змінитись
// craft — заголовок для повноекранного вигляду (фон, як у листів), інакше звичайна шторка
function openSheet(screen, label, { craft = '' }, ...content) {
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    sheet.remove();
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    if (alive(screen)) renderPlans(screen);
  };
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const x = h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕');
  const sheet = h('div', { class: `sheet sheet-maker${craft ? ' sheet-full sheet-craft' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
    craft ? writeDecor() : x,
    h('div', { class: 'sheet-inner plan-form' }, craft ? h('div', { class: 'write-head' }, h('h2', {}, craft), x) : null, ...content));
  stack(backdrop, sheet);
  document.addEventListener('keydown', onKey);
  return { close };
}

// Шторка поверх шторки (форма поверх «Планов» у шторці): кожна наступна — вище за попередню разом із затемненням
function stack(backdrop, sheet) {
  const z = 20 + 2 * document.querySelectorAll('.sheet').length;
  backdrop.style.zIndex = String(z);
  sheet.style.zIndex = String(z + 1);
  document.body.append(backdrop, sheet);
}

function editIdea(screen) {
  const me = who();
  let cat = 'date';
  const title = h('input', { type: 'text', class: 'craft-line', maxlength: '120', placeholder: 'Куда или что сделаем', 'aria-label': 'Идея' });
  const note = h('input', { type: 'text', class: 'craft-line is-small', maxlength: '300', placeholder: 'Подробности', 'aria-label': 'Подробности' });
  const saveBtn = h('button', { type: 'button', class: 'btn btn-primary' }, 'Предложить');
  // Пишеш прямо на квитку; обрана тема стає на корінець
  const stub = h('div', { class: 'tkt-r', 'aria-hidden': 'true' });
  const drawStub = () => { const [, emoji, label] = catOf(cat); stub.replaceChildren(h('i', {}, emoji), h('span', {}, label)); };
  drawStub();
  const { close } = openSheet(screen, 'Новая идея', { craft: 'Идея' },
    h('div', { class: 'tkt craft-paper idea-tkt' }, h('div', { class: 'tkt-l' }, title, note), stub),
    h('div', { class: 'craft-paper craft-card' },
      catChips(() => cat, (k) => { cat = k; drawStub(); }),
      h('p', { class: 'plan-sheet-note' }, `${cap(me.partner)} увидит её у себя и ответит ❤️, ⏳ или ✕. Что ответит — узнаешь, только если совпадёт.`)),
    h('div', { class: 'sheet-actions' }, saveBtn));
  saveBtn.addEventListener('click', async () => {
    if (!title.value.trim()) { title.focus(); return; }
    saveBtn.disabled = true;
    let r;
    try {
      r = await mutate('plans', 'POST', { title: title.value, note: note.value, cat });
    } catch {
      saveBtn.disabled = false;
      toast('Не сохранилось — нет связи');
      return;
    }
    close();
    if (!addNew(screen, r)) toast(r.dup ? 'Такая идея уже ждёт ответа' : `Готово — ${me.partner} увидит её в колоде`);
    if (alive(screen)) renderPlans(screen);
  });
}

const AI_ERRORS = {
  503: 'Помощник сейчас недоступен — попробуй позже.',
  502: 'Не придумалось — попробуй ещё раз или другую тему.',
};

// «✨ Подкинуть идеи»: по 3 пропозиції (спершу із заздалегідь написаного запасу, потім ШІ); у колоду — лише ті, що ❤️.
// Обрані йдуть тихо (без push другому) — вони й так зʼявляться в його/її колоді
function askIdeas(screen) {
  const me = who();
  let cat = 'date';
  const shown = [];
  const hint = h('input', { type: 'text', maxlength: '120', placeholder: 'Пожелание: зимой, недорого, рядом с домом…', 'aria-label': 'Пожелание' });
  const status = h('p', { class: 'plan-sheet-note', 'aria-live': 'polite' });
  const goBtn = h('button', { type: 'button', class: 'btn btn-primary plan-wide' }, '✨ Придумать');
  const out = h('div', { class: 'plan-ai-out' });
  openSheet(screen, 'Подкинуть идеи', {},
    h('h2', {}, 'Подкинуть идеи'),
    catChips(() => cat, (k) => { cat = k; shown.length = 0; goBtn.textContent = '✨ Придумать'; }),
    hint, goBtn, status, out);

  // ❤️ — у колоду; ще тап по ✓ — передумали: ідея прибирається
  const pickCard = (idea) => {
    let saved = null;
    let fixed = false;
    const like = h('button', {
      type: 'button', class: 'plan-vote plan-vote-yes plan-ai-like', 'aria-label': `Хочу: ${idea.title}`, 'aria-pressed': 'false',
      onclick: async () => {
        like.disabled = true;
        try {
          if (saved) {
            await mutate(`plans/${saved.id}`, 'DELETE');
            if (data) data.mine = data.mine.filter((x) => x.id !== saved.id);
            saved = null;
            like.textContent = '❤️';
            like.classList.remove('is-on');
          } else {
            const r = await mutate('plans', 'POST', { ...idea, ai: true });
            const hit = addNew(screen, r);
            // Збіг чи давніша моя така сама — повторний тап її не прибирає: це вже не щойно додана
            fixed = hit || !!r.dup;
            if (!fixed) saved = r;
            else if (!hit) toast('Такая идея уже ждёт ответа');
            like.textContent = '✓';
            like.classList.add('is-on');
            burst(like, '❤️', 6);
          }
          like.setAttribute('aria-pressed', String(!!saved || fixed));
        } catch (e) {
          toast(e.status === 409 ? 'Уже совпало — теперь это ваш общий план 💞' : 'Не сохранилось — нет связи');
        } finally {
          like.disabled = fixed;
        }
      },
    }, '❤️');
    return h('div', { class: 'plan-ai-card' }, cardBody({ ...idea, id: '' }, 'plan-ai-body'), like);
  };

  goBtn.addEventListener('click', async () => {
    goBtn.disabled = true;
    status.textContent = 'Подбираю…';
    try {
      const { ideas } = await mutate('plan-ideas', 'POST', { cat, hint: hint.value, skip: shown });
      ideas.forEach((x) => shown.push(x.title));
      status.textContent = `Отметь ❤️ то, что хочется, — попадёт в колоду, и ${me.partner} увидит.`;
      out.replaceChildren(...ideas.map(pickCard));
      goBtn.textContent = '🎲 Ещё варианты';
      out.scrollIntoView?.({ block: 'nearest' });
    } catch (e) {
      status.textContent = AI_ERRORS[e.status] || 'Нет связи — попробуй ещё раз.';
    } finally {
      goBtn.disabled = false;
    }
  });
}
