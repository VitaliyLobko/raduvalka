// Ігри на двох з «🎲 Игры»: камінь-ножиці до двох перемог, хрестики-нолики, «Четыре в ряд» і морський бій; ставка — «На что играем».
// Камінь-ножиці: хід другого відкривається, коли сходили обидва; хрестики — по черзі, кожен хід видно
import { DATA, who } from './data.js';
import { get, send, getAltKey } from './api.js';
import { h, toast, cap, reduceMotion, ribbon } from './ui.js';
import { writeDecor } from './depth.js';
import { burst, boardWin, boardLose, boardDraw } from './fx.js';
import { sfx, swapInstruments } from './sound.js';
import { petFileImg } from './icons.js';
import { placer, seaEl, shipEl, miniShip, cellOf, markShot, markSunk, markAround, markLast, noteBadge, fxFly, fxShot, fxMiss, fxHit, fxSink, fxSwap, bsFinal, noteReveal, pause, SHOT, WORLD } from './battle.js';
import { petTip, MOVES, GLYPH, PRESETS, POLL, GAMES, GRIDS, gridOf, mySex, otherSex, sexOf, symSvg, sym, gen, isBoard, isBs, kindOf, gameName, seenRounds, sawEnd, markSeen, duelResult, wishDone, BEAT } from './duelfeed.js';
// «🎁 На желание» під підсумком: переможець пише желание, той, хто програв, бачить його і відмічає «Исполнено ✓»
function wishBox(g) {
  if (g.preset !== 'wish' || !g.done) return null;
  const box = h('div', { class: 'duel-wish' });
  const state = (text) => h('p', { class: 'duel-wish-state' }, text);
  const paint = (w) => {
    if (w) {
      box.replaceChildren(h('p', { class: 'duel-wish-text' }, `🎁 ${w.text}`),
        w.done ? state('Исполнено ✓') : w.mine ? state(`Ждёт, когда ${who().partner} исполнит`)
          : h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: async (e) => {
            const btn = e.currentTarget; btn.disabled = true;
            const r = await wishDone(g.id);
            if (r) { g.wish = r; paint(r); burst(box, '🎁', 10); } else btn.disabled = false;
          } }, 'Исполнено ✓'));
      return;
    }
    if (!g.done.won) { box.replaceChildren(state(`🎁 Ждём, что ${who().partner} загадает`)); return; }
    const input = h('textarea', { class: 'duel-own duel-wish-input', maxlength: '300', rows: '2', placeholder: 'Твоё желание…', 'aria-label': 'Твоё желание' });
    const go = h('button', { type: 'button', class: 'btn btn-primary duel-go', disabled: true }, '🎁 Загадать');
    input.addEventListener('input', () => { go.disabled = !input.value.trim(); });
    go.addEventListener('click', async () => {
      const text = input.value.replace(/\s+/g, ' ').trim();
      if (!text) return;
      go.disabled = true;
      if (open) open.busy = true;
      try {
        const r = await dsend('duel/wish', 'POST', { id: g.id, text });
        g.wish = r.wish;
        document.dispatchEvent(new CustomEvent('radovalka:marked'));
        toast(`🎁 Желание улетело — ${who().partner} увидит в чате`);
        paint(r.wish);
      } catch (e) {
        go.disabled = false;
        toast(e.status ? 'Не получилось — эта игра уже не на желание' : 'Желание не ушло — нет связи');
      }
      if (open) { open.busy = false; open.state = ''; }
    });
    box.replaceChildren(input, go);
  };
  paint(g.wish);
  return box;
}

let open = null;

// game — з плитки «Игры»: яку гру пропонувати, коли зараз нічого не йде
// Налагодження «Играть за двоих» (лише в нього, де збережено обидва ключі): гра перемальовується з її боку,
// її ходи йдуть її ключем. DATA.side підмінюємо лише поки відкрита гра — закрив чи повернувся, і все назад
let actAs = null;
const asOpt = () => (actAs ? { key: actAs.key } : {});
export const dsend = async (path, method, body) => {
  const r = await send(path, method, body, asOpt());
  // «За двоих»: щойно сходив — за мить (хай догра анімація) гра сама перевернеться на того, чия черга
  if (bothOn() && ['duel', 'duel/move', 'duel/fleet'].includes(path)) setTimeout(() => { if (open && !open.busy) refresh(); }, 1600);
  return r;
};
const canActBoth = () => { try { return localStorage.getItem('radovalka:debug-both') === '1'; } catch { return false; } };
// Режим «за двоих» доступний лише з його половини, де збережено обидва ключі
const bothOn = () => canActBoth() && !!getAltKey() && (actAs?.real || DATA.side) === 'vin';
// Гра чекає ходу другого: не мій хід на полі / я вже показав руку / розставив флот, а другий ще ні
const waitingOther = (g) => !!g && !g.done && (g.myMove != null || (g.game === 'bs' && !g.ready && g.fleet));
function playAs(on) {
  if (on && !actAs) { actAs = { key: getAltKey(), real: DATA.side }; DATA.side = DATA.side === 'vin' ? 'vona' : 'vin'; }
  if (!on && actAs) { DATA.side = actAs.real; actAs = null; }
  swapInstruments(!!actAs);
}

export async function openDuel({ game = 'rps' } = {}) {
  if (open) return;
  let asMark = null;
  if (!GAMES[game]) game = 'rps';
  const body = h('div', { class: 'duel-body' });
  const title = h('h2', {}, gameName(game));
  const close = () => {
    clearInterval(open?.timer);
    placing(null);
    const was = actAs;
    playAs(false);
    open = null;
    // Грав «за неё» — чат під шторкою міг перемалюватися з її боку; повертаємо свій
    if (was) document.dispatchEvent(new CustomEvent('radovalka:marked'));
    el.remove();
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const el = h('div', { class: 'sheet duel-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': GAMES[game].name },
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'duel-head' },
        title,
        // «За двоих»: позначка, за кого зараз хід (гра перевертається сама)
        DATA.side === 'vin' && canActBoth() && getAltKey() ? (asMark = h('span', { class: 'duel-as' }, '🪐 за себя')) : null,
        h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕')),
      body));
  // kind — яку гру показуємо: ту, що йде, або обрану плиткою; заголовок шторки — за нею
  const setKind = (kind) => {
    open.kind = kind;
    title.textContent = gameName(kind);
    el.setAttribute('aria-label', GAMES[kind].name);
  };
  open = { el, body, close, state: '', busy: false, timer: 0, gameId: null, kind: game, setKind, flip: () => { if (asMark) asMark.textContent = actAs ? '🎭 за неё' : '🪐 за себя'; } };
  document.body.append(backdrop, el);
  document.addEventListener('keydown', onKey);
  body.append(h('p', { class: 'hint duel-hint' }, 'Загружаю…'));
  await refresh(true);
  // Поки відкрито — питаємо сервер часто: хід другого й розкриття приходять самі
  if (open) open.timer = setInterval(() => { if (open && !open.busy && document.visibilityState === 'visible') refresh(); }, POLL);
}

async function refresh(first = false, flipped = false) {
  let r;
  try { r = await get(`duel?game=${open.kind}`, asOpt()); } catch {
    if (first && open) { open.body.replaceChildren(h('p', { class: 'hint duel-hint' }, 'Нет связи — игра откроется, когда появится интернет')); }
    return;
  }
  if (!open || open.busy) return;
  // «За двоих»: черга другого — граємо за нього (раз за виклик, щоб не крутитись, коли чекають обоє)
  if (bothOn() && !flipped && waitingOther(r.duel)) {
    playAs(!actAs);
    open.state = '';
    open.flip?.();
    return refresh(first, true);
  }
  const state = JSON.stringify(r);
  if (state === open.state) return;
  open.state = state;
  // Дограна гра, якої я ще не бачив до кінця, — спершу її розкриття; щойно дограна на екрані — лишається підсумок
  const last = r.last && (!sawEnd(r.last) || r.last.id === open.gameId) ? r.last : null;
  show(r.duel || last, !r.duel && !last);
}

// Розстановка флоту — на папері з прикрасами, як інші редактори; решта гри — звичайна шторка. null — розстановку прибрано
let placed = null;
function placing(fleet) {
  placed?.shut();
  placed = fleet;
  const el = open?.el;
  if (!el) return;
  el.classList.toggle('sheet-craft', !!fleet);
  el.classList.toggle('is-placing', !!fleet);
  el.querySelector(':scope > .write-decor')?.remove();
  if (fleet) { el.prepend(writeDecor()); el.scrollTop = 0; }
}

// g — гра (чинна чи щойно дограна) або null; fresh — одразу «новий спор»
async function show(g, fresh) {
  const { body } = open;
  placing(null);
  open.gameId = fresh || !g ? null : g.id;
  if (fresh || !g) { open.bsShown = null; open.setKind(open.kind); body.replaceChildren(...setup()); return; }
  // «Сыграть ещё» після неї — та сама гра
  open.setKind(kindOf(g));
  if (isBoard(g)) { showBoard(g); return; }
  if (isBs(g)) { showBs(g); return; }
  const seen = g.done && sawEnd(g) ? g.rounds.length : seenRounds(g);
  const stage = h('div', { class: 'duel-stage' });
  const status = h('p', { class: 'duel-status' });
  const scoreEl = h('p', { class: 'duel-score' });
  const paintScore = (s) => scoreEl.replaceChildren(
    h('span', {}, cap(who().partner)), h('b', {}, String(s.them)), h('span', { class: 'duel-colon' }, ':'), h('b', {}, String(s.me)), h('span', {}, 'Ты'));
  const history = h('div', { class: 'duel-history', 'aria-label': 'Раунды' });
  // Раунд: номер, ходи (другий · я) і чий — словом
  const paintHistory = (n) => history.replaceChildren(...g.rounds.slice(0, n).map((r, i) => h('span', {
    class: `duel-past${r.win ? ` is-${r.win}` : ''}`, title: `Раунд ${i + 1}`,
  }, h('small', {}, String(i + 1)), `${GLYPH[r.them]} ${GLYPH[r.me]}`, h('small', {}, r.win === 'me' ? 'твой' : r.win ? gen() : 'ничья'))));
  const act = h('div', { class: 'duel-act' });
  // Арена: рахунок, руки одна проти одної, що сталося; під нею — розіграні раунди
  body.replaceChildren(h('div', { class: 'duel-arena' }, scoreEl, stage, status), history, act);

  // Новий розіграний раунд — розкриваємо останній, рахунок до нього — без нього
  const fresh1 = g.rounds.length > seen;
  if (fresh1) {
    const r = g.rounds[g.rounds.length - 1];
    const before = { me: g.score.me - (r.win === 'me' ? 1 : 0), them: g.score.them - (r.win === 'them' ? 1 : 0) };
    paintScore(before);
    paintHistory(g.rounds.length - 1);
    open.busy = true;
    await reveal(stage, status, r);
    open.busy = false;
    if (!open) return;
    markSeen(g);
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
  } else {
    // Свій обраний хід — одразу на моєму боці; у другого ❔, поки раунд не відкрито (сходив чи ні — каже текст)
    stage.replaceChildren(...hands(g.done ? GLYPH[g.rounds.at(-1).them] : '❔', g.done ? GLYPH[g.rounds.at(-1).me] : g.myMove ? GLYPH[g.myMove] : '✊'));
    const r = g.rounds.at(-1);
    if (g.done && r?.win) {
      const [them, me] = stage.children;
      (r.win === 'me' ? me : them).classList.add('is-win');
      (r.win === 'me' ? them : me).classList.add('is-lose');
    }
  }
  paintScore(g.score);
  paintHistory(g.rounds.length);

  if (g.done) {
    status.textContent = duelResult(g);
    status.classList.add('is-final');
    if (fresh1) { burst(stage, g.done.won ? '🎉' : '💪', 12); sfx(g.done.won ? 'win' : 'lose'); }
    act.replaceChildren(...doneActs(g));
    return;
  }
  if (g.myMove) {
    if (!fresh1) status.textContent = `Ждём ${gen()} ход…`;
    else status.textContent += ` Твой ход — ${GLYPH[g.myMove]}. Ждём ${gen()}…`;
    act.replaceChildren(h('button', { type: 'button', class: 'duel-cancel', onclick: () => cancel(g) }, 'Отменить игру'));
    return;
  }
  if (!fresh1) status.textContent = g.theirMoved ? `${cap(who().partner)} уже ${who().partner === 'она' ? 'сходила' : 'сходил'} — твой ход` : `Раунд ${g.rounds.length + 1} — твой ход`;
  act.replaceChildren(...[movesRow((m) => move(g, m)), petTip('rps', g)].filter(Boolean));
}

// Під дограною грою: желание (якщо грали на нього) і «Сыграть ещё» — та сама гра; поруч із желанием кнопка тихіша
function doneActs(g) {
  const wish = wishBox(g);
  return [wish, h('button', { type: 'button', class: `btn ${wish ? '' : 'btn-primary '}duel-go`, onclick: () => show(null, true) }, 'Сыграть ещё')].filter(Boolean);
}

// Я — праворуч, як свої повідомлення в чаті й рахунок «Она 0 : 1 Ты»
const hands = (them, me) => {
  const t = h('div', { class: 'duel-hand is-them' }, h('span', { class: 'duel-glyph' }, them), h('span', { class: 'duel-who' }, cap(who().partner)));
  const m = h('div', { class: 'duel-hand is-me' }, h('span', { class: 'duel-glyph' }, me), h('span', { class: 'duel-who' }, 'Ты'));
  return [t, m];
};

// «Камень, ножницы, бумага — раз, два, три!»: кулаки тричі підстрибують, потім — справжні ходи
async function reveal(stage, status, r) {
  const [them, me] = hands('✊', '✊');
  stage.replaceChildren(them, me);
  status.textContent = 'Раз, два, три…';
  if (reduceMotion) sfx('tock');
  else {
    const bob = [{ transform: 'translateY(0)' }, { transform: 'translateY(-22px)', offset: 0.45 }, { transform: 'translateY(0)' }];
    for (let i = 0; i < 3; i += 1) {
      sfx(i < 2 ? 'tick' : 'tock', 150);
      // eslint-disable-next-line no-await-in-loop
      await Promise.all([them, me].map((x) => x.querySelector('.duel-glyph').animate(bob, { duration: 340, easing: 'ease-in-out' }).finished.catch(() => {})));
    }
  }
  sfx('reveal');
  them.querySelector('.duel-glyph').textContent = GLYPH[r.them];
  me.querySelector('.duel-glyph').textContent = GLYPH[r.me];
  if (r.win) (r.win === 'me' ? me : them).classList.add('is-win');
  if (r.win) (r.win === 'me' ? them : me).classList.add('is-lose');
  if (!reduceMotion) {
    [them, me].forEach((x) => x.querySelector('.duel-glyph').animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.25)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }));
  }
  const winMove = r.win === 'me' ? r.me : r.them;
  status.textContent = !r.win ? 'Ничья — ещё раунд!'
    : `${BEAT[winMove]} — ${r.win === 'me' ? 'раунд твой!' : `раунд ${gen()}.`}`;
  await new Promise((done) => setTimeout(done, reduceMotion ? 300 : 900));
}

function movesRow(onPick, picked = null) {
  const row = h('div', { class: 'duel-moves', role: 'group', 'aria-label': 'Твой ход' });
  for (const [k, g, label] of MOVES) {
    row.append(h('button', {
      type: 'button', class: 'duel-move', 'aria-pressed': String(picked === k), 'data-move': k,
      onclick: () => {
        row.querySelectorAll('.duel-move').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.move === k)));
        onPick(k);
      },
    }, h('span', { class: 'duel-move-glyph', 'aria-hidden': 'true' }, g), h('span', {}, label)));
  }
  return row;
}

// Ставка одним рядком: стрічка готових, остання — «Своя…»: замість стрічки поле, «Список» вертає назад
function stakeCard({ own, sync, get, set }) {
  own.className = 'craft-line is-small';
  own.placeholder = 'Своя ставка…';
  const chips = h('div', { class: 'mk-chips', role: 'radiogroup', 'aria-label': 'На что играем' });
  const paint = () => chips.querySelectorAll('[data-k]').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.k === get())));
  const list = h('div', { class: 'bs-stake-list' }, chips);
  const mine = h('div', { class: 'bs-stake-own', hidden: true }, own,
    h('button', { type: 'button', class: 'bs-link', onclick: () => { own.value = ''; swap(false); choose('free'); } }, 'Список'));
  const swap = (on) => { list.hidden = on; mine.hidden = !on; };
  const choose = (k) => { set(k); paint(); sync(); };
  chips.append(...Object.entries(PRESETS).map(([k, p]) => h('button', {
    type: 'button', class: 'mk-chip', role: 'radio', 'aria-checked': String(k === get()), 'aria-label': p.label, 'data-k': k, onclick: () => choose(k),
  }, `${p.icon} ${p.short}`)),
  h('button', { type: 'button', class: 'mk-chip', onclick: () => { swap(true); choose(null); own.focus(); } }, 'Своя…'));
  ribbon(chips);
  return h('div', { class: 'craft-paper craft-card bs-stake' }, list, mine);
}

// Нова гра (тієї, що в open.kind): на що граємо (готове чи своє, спершу «Просто так») і одразу свій перший хід
function setup() {
  let preset = 'free';
  let mv = null;
  const { kind } = open;
  const own = h('input', { type: 'text', class: 'duel-own', maxlength: '60', placeholder: 'Или своя ставка…', 'aria-label': 'Своя ставка' });
  const go = h('button', { type: 'button', class: 'btn btn-primary duel-go', disabled: true }, 'Позвать играть');
  const topic = () => (preset ? PRESETS[preset].label : own.value.replace(/\s+/g, ' ').trim());
  const sync = () => { go.disabled = !topic() || (!mv && !fleet && kind !== 'mm'); };
  const fleet = kind === 'bs' ? placer(DATA.side) : null;
  const chips = h('div', { class: 'duel-topics', role: 'radiogroup', 'aria-label': 'На что играем' },
    ...Object.entries(PRESETS).map(([k, p]) => h('button', {
      type: 'button', class: 'duel-topic-tile', role: 'radio', 'aria-checked': String(k === preset), 'aria-label': p.label, 'data-k': k,
      onclick: () => {
        preset = preset === k ? null : k;
        if (preset) own.value = '';
        chips.querySelectorAll('.duel-topic-tile').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.k === preset)));
        sync();
      },
    }, h('span', { class: 'duel-topic-icon', 'aria-hidden': 'true' }, p.icon), h('span', {}, p.short))));
  own.addEventListener('input', () => {
    if (own.value.trim() && preset) { preset = null; chips.querySelectorAll('.duel-topic-tile').forEach((c) => c.setAttribute('aria-checked', 'false')); }
    sync();
  });
  go.addEventListener('click', async () => {
    if (go.disabled) return;
    go.disabled = true;
    try {
      const r = await dsend('duel', 'POST', { preset: preset || undefined, topic: preset ? undefined : topic(), move: mv || undefined, fleet: fleet?.fleet(), game: kind === 'rps' ? undefined : kind });
      markSeen(r.duel);
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      toast(`${GAMES[kind].icon} Позвали играть — ${who().partner} ${r.reaches ? 'получит уведомление' : 'увидит в чате'}`);
      if (open) { open.state = ''; await refresh(); }
    } catch (e) {
      go.disabled = false;
      if (e.status === 409) { toast('Эта игра уже идёт — сначала доиграйте её'); if (open) { open.state = ''; refresh(); } return; }
      toast('Не ушло — нет связи');
    }
  });
  // Блоки по порядку: на що граємо → твій хід → покликати
  const block = (title, ...kids) => h('section', { class: 'duel-block' }, h('h3', { class: 'duel-block-title' }, title), ...kids);
  const HINT = {
    rps: 'До двух побед. Ходы откроются, когда сходите оба.',
    ttt: ['Ты — ', sym(mySex()), `, твой ход первый. Ничья — новая партия, начинает ${who().partner}.`],
    c4: ['Ты — ', sym(mySex()), `, твой ход первый. Нужно четыре в ряд, можно и наискосок. Ничья — новая партия, начинает ${who().partner}.`],
    db: ['Ты — ', sym(mySex()), ', твой ход первый. Проводите черты по очереди: замкнёшь клетку — она твоя, и ходишь ещё. У кого больше клеток, тот и победил.'],
    mm: `16 карточек с нашими питомцами, 8 пар. За ход открываешь две: совпали — пара твоя, и ходишь ещё. Начинаешь ты, а ${who().partner} увидит открытые тобой карточки.`,
    bs: 'Попал — стреляешь ещё. Твой выстрел первый.',
  };
  const hint = h('p', { class: 'hint duel-hint' }, ...[HINT[kind]].flat());
  const pick = h('div', { class: 'duel-pick' });
  // Перший хід: камінь-ножиці — рука, хрестики — клітинка на маленькому полі, «Четыре в ряд» — нижній ряд (стовпчик)
  const paintPick = () => {
    if (kind === 'rps') { pick.replaceChildren(movesRow((k) => { mv = k; sync(); })); return; }
    const grid = GRIDS[kind];
    const pickGrid = grid.drop ? { ...grid, h: 1 } : grid;
    const empty = '.'.repeat(grid.dots ? dotsEdges(grid) : pickGrid.w * pickGrid.h);
    const bd = boardEl(pickGrid, 'Первый ход', ' is-pick');
    const put = (i) => {
      mv = String(i);
      bd.replaceChildren(...cells(pickGrid, empty.split('').map((c, j) => (j === i ? 'x' : c)).join(''), { mine: 'x', play: true, onPick: put, boxes: grid.dots ? '.'.repeat(grid.w * grid.h) : '' }));
      land(pickGrid, bd, i);
      sync();
    };
    bd.replaceChildren(...cells(pickGrid, empty, { mine: 'x', play: true, onPick: put }));
    pick.replaceChildren(bd);
  };
  if (fleet) {
    sync();
    placing(fleet);
    return [stakeCard({ own, sync, get: () => preset, set: (k) => { preset = k; } }), fleet.board, fleet.card, hint, go];
  }
  if (kind === 'mm') { sync(); return [block('На что играем', chips, own), hint, go]; }
  paintPick();
  return [
    block('На что играем', chips, own),
    block('Твой ход', pick),
    hint,
    go,
  ];
}

// ── Ігри на полі: «❌⭕ Крестики-нолики» 3×3 і «🔴🟡 Четыре в ряд» 7×6 (тап по стовпчику — фішка падає донизу).
// Одна партія; хто покликав — x і ходить першим; нічия — нова партія, починає інший
const wait = (ms) => new Promise((done) => setTimeout(done, reduceMotion ? Math.min(ms, 300) : ms));
// Фішка падає з-над поля у свою клітинку (лише transform), наприкінці легенько підскакує
const fall = (el, row) => {
  if (reduceMotion || !el) return;
  el.animate([{ transform: `translateY(${-(row + 1) * 112}%)` }, { transform: 'translateY(0)', offset: 0.75 }, { transform: 'translateY(-12%)', offset: 0.88 }, { transform: 'translateY(0)' }],
    { duration: 300 + row * 45, easing: 'ease-in' });
};
// Новий хід на полі: у «Четыре в ряд» — падіння, у хрестиках — знак прорисовується лінією (CSS .is-draw)
const land = (grid, board, i, from = 'me') => {
  if (grid.dots) sfx('line', 0, from);
  else if (grid.drop) sfx('drop', reduceMotion ? 0 : Math.max(0, (300 + Math.floor(i / grid.w) * 45) * 0.75 - 170), from);
  else sfx('place', 0, from);
  if (grid.dots) {
    // Рисочка простягається від точки до точки, а в клітинках, які вона замкнула, знак прорисовується
    pieceAt(grid, board, i)?.classList.add('is-new');
    edgeBoxes(grid, i).forEach((b) => board.querySelector(`[data-b="${b}"] .gsym`)?.classList.add('is-draw'));
    return;
  }
  const piece = board.children[i]?.firstElementChild;
  if (grid.drop) fall(piece, Math.floor(i / grid.w)); else piece?.classList.add('is-draw');
};
// Елемент ходу на полі: клітинка, а в точках — рисочка
const pieceAt = (grid, board, i) => (grid.dots ? board.querySelector(`[data-e="${i}"]`) : board.children[i]);
// Точки: ребра — спершу горизонтальні (h+1 рядів по w), далі вертикальні (h рядів по w+1), як на сервері
const dotsEdges = (grid) => (grid.h + 1) * grid.w + grid.h * (grid.w + 1);
function boxEdges(grid, r, c) {
  const v = (grid.h + 1) * grid.w + r * (grid.w + 1) + c;
  return [r * grid.w + c, (r + 1) * grid.w + c, v, v + 1];
}
// Клітинки обабіч рисочки
function edgeBoxes(grid, e) {
  const H = (grid.h + 1) * grid.w;
  const out = [];
  if (e < H) {
    const r = Math.floor(e / grid.w);
    const c = e % grid.w;
    if (r > 0) out.push((r - 1) * grid.w + c);
    if (r < grid.h) out.push(r * grid.w + c);
  } else {
    const r = Math.floor((e - H) / (grid.w + 1));
    const c = (e - H) % (grid.w + 1);
    if (c > 0) out.push(r * grid.w + c - 1);
    if (c < grid.w) out.push(r * grid.w + c);
  }
  return out;
}
// Мій хід у точках одразу на полі: рисочка й клітинки, які вона замкнула (вони мої)
function dotsPut(grid, bd, boxes, e, mark) {
  const b = [...bd];
  b[e] = mark;
  const x = [...boxes];
  for (const i of edgeBoxes(grid, e)) if (x[i] === '.' && boxEdges(grid, Math.floor(i / grid.w), i % grid.w).every((k) => b[k] !== '.')) x[i] = mark;
  return [b.join(''), x.join('')];
}
// Поле точок: сітка (2h+1)×(2w+1) — точки, рисочки-кнопки між ними і клітинки зі знаком того, хто замкнув
function dotCells(grid, bd, { mine, boxes = '', play = false, onPick = null } = {}) {
  const H = (grid.h + 1) * grid.w;
  const out = [];
  for (let R = 0; R <= 2 * grid.h; R += 1) {
    for (let C = 0; C <= 2 * grid.w; C += 1) {
      const r = Math.floor(R / 2);
      const c = Math.floor(C / 2);
      if (R % 2 === 0 && C % 2 === 0) { out.push(h('i', { class: 'db-dot', 'aria-hidden': 'true' })); continue; }
      if (R % 2 === 1 && C % 2 === 1) {
        const i = r * grid.w + c;
        const o = boxes[i] || '.';
        out.push(h('span', { class: `db-box${o === '.' ? '' : ` is-${o === mine ? 'me' : 'them'} is-${sexOf(o, mine)}`}`, 'data-b': String(i) }, o === '.' ? '' : sym(sexOf(o, mine), ' cell-piece')));
        continue;
      }
      const flat = R % 2 === 0;
      const e = flat ? r * grid.w + c : H + r * (grid.w + 1) + c;
      const v = bd[e] || '.';
      out.push(h('button', {
        type: 'button',
        class: `db-edge ${flat ? 'is-h' : 'is-v'}${v === '.' ? '' : ` is-on is-${sexOf(v, mine)}`}`,
        'data-e': String(e),
        'aria-label': `${flat ? 'Черта по горизонтали' : 'Черта по вертикали'} ${e + 1}${v === '.' ? '' : ', проведена'}`,
        disabled: !play || v !== '.',
        onclick: onPick ? () => onPick(e) : null,
      }, h('i')));
    }
  }
  return out;
}
// Куди ляже хід: клітинка або найнижча вільна у стовпчику (-1 — нікуди)
function cellFor(grid, bd, move) {
  if (grid.dots) return bd[move] === '.' ? move : -1;
  if (!grid.drop) return bd[move] === '.' ? move : -1;
  for (let r = grid.h - 1; r >= 0; r -= 1) if (bd[r * grid.w + move] === '.') return r * grid.w + move;
  return -1;
}

function cells(grid, bd, { mine, line = null, play = false, onPick = null, boxes = '' } = {}) {
  if (grid.dots) return dotCells(grid, bd, { mine, boxes, play, onPick });
  return [...bd].map((c, i) => {
    const col = i % grid.w;
    // Хрестики — вільна клітинка; «Четыре в ряд» — будь-яка клітинка неповного стовпчика
    const open = grid.drop ? bd[col] === '.' : c === '.';
    const what = c === '.' ? '' : `: ${c === mine ? 'твой' : gen()} знак`;
    return h('button', {
      type: 'button',
      class: `ttt-cell${line?.includes(i) ? ' is-line' : ''}${c !== '.' ? ` is-${c === mine ? 'me' : 'them'}` : ''}`,
      'data-i': String(i),
      'aria-label': grid.drop ? `Столбец ${col + 1}, ряд ${grid.h - Math.floor(i / grid.w)}${what}` : `Клетка ${i + 1}${what}`,
      disabled: !play || !open,
      onclick: onPick ? () => onPick(grid.drop ? col : i) : null,
    }, c === '.' ? '' : sym(sexOf(c, mine), ' cell-piece'));
  });
}
// Перекреслення переможного ряду: лінія від першої до останньої клітинки, промальовується (fresh) або одразу
function strike(board, line, fresh, won) {
  if (!line?.length) return;
  const a = board.children[line[0]];
  const b = board.children[line.at(-1)];
  if (!a || !b) return;
  const box = board.getBoundingClientRect();
  const ca = a.getBoundingClientRect();
  const cb = b.getBoundingClientRect();
  const pt = (r) => [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2];
  const [x1, y1] = pt(ca);
  const [x2, y2] = pt(cb);
  // Трохи за межі крайніх клітинок — як рукою
  const k = 0.32;
  const dx = (x2 - x1) * k / Math.max(1, line.length - 1);
  const dy = (y2 - y1) * k / Math.max(1, line.length - 1);
  board.querySelector('.ttt-strike')?.remove();
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', `ttt-strike${won ? ' is-won' : ''}${fresh && !reduceMotion ? ' is-fresh' : ''}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  svg.innerHTML = `<line x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 + dx}" y2="${y2 + dy}" pathLength="1"/>`;
  board.append(svg);
}
const boardEl = (grid, label, cls = '') => h('div', { class: `ttt-board is-${grid.kind}${cls}`, role: 'group', 'aria-label': label });

async function showBoard(g) {
  const { body } = open;
  const grid = gridOf(g);
  if (grid.memo) { showMemo(g); return; }
  const seen = g.done && sawEnd(g) ? g.n : seenRounds(g);
  const mine = g.mark;
  const legend = h('p', { class: 'ttt-legend' },
    h('span', { class: 'ttt-who' }, `${cap(who().partner)} `, sym(otherSex()), grid.dots ? h('b', { class: 'db-count' }, String(g.score.them)) : ''),
    h('span', { class: 'ttt-vs' }, grid.dots ? ':' : 'vs'),
    h('span', { class: 'ttt-who' }, grid.dots ? h('b', { class: 'db-count' }, String(g.score.me)) : '', 'Ты ', sym(mySex())));
  const board = boardEl(grid, 'Поле');
  const status = h('p', { class: 'duel-status' });
  const history = h('div', { class: 'duel-history', 'aria-label': 'Партии' });
  const act = h('div', { class: 'duel-act' });
  const tip = h('div', { class: 'bs-tip' });
  const paintHistory = (k) => history.replaceChildren(...g.rounds.slice(0, k).map((r, i) => h('span', { class: 'duel-past', title: `Партия ${i + 1}` },
    h('small', {}, `Партия ${i + 1}`), 'ничья')));
  body.replaceChildren(h('div', { class: 'duel-arena' }, legend, board, status, tip), history, act);

  const fresh = g.n > seen;
  open.busy = true;
  // Нічия, якої ще не бачив: спершу повне поле минулої партії, потім — нова
  const drew = fresh && g.rounds.length > 0 && seen < (grid.dots ? dotsEdges(grid) : grid.w * grid.h) * g.rounds.length;
  if (drew) {
    const prev = g.rounds.at(-1);
    board.replaceChildren(...cells(grid, prev.board, { mine, boxes: prev.boxes || '' }));
    paintHistory(g.rounds.length - 1);
    status.textContent = 'Ничья!';
    if (!reduceMotion) boardDraw(board, symSvg('he'), symSvg('she'));
    await wait(reduceMotion ? 1400 : 2400);
    if (!open) return;
    status.textContent = `Новая партия — ${prev.first === 'me' ? `начинает ${who().partner}` : 'начинаешь ты'}`;
    await wait(1000);
    if (!open) return;
  }
  open.busy = false;
  paintHistory(g.rounds.length);
  const play = !g.done && g.turn === 'me';
  board.replaceChildren(...cells(grid, g.board, { mine, play, boxes: g.boxes || '', onPick: (m) => boardMove(g, m, board) }));
  if (fresh && g.lastBy === 'them' && g.lastCell !== null) { land(grid, board, g.lastCell, 'them'); if (play) sfx('turn', 550, 'them'); }
  // Куди щойно сходив другий — тонке кільце (свіжий хід — ще й спалахує)
  if (!g.done && g.lastBy === 'them' && g.lastCell !== null) pieceAt(grid, board, g.lastCell)?.classList.add('is-last', ...(fresh ? ['is-last-new'] : []));
  if (g.done) {
    if (fresh) await wait(grid.drop ? 700 : 450);
    if (!open) return;
    (g.line || []).forEach((i, k) => {
      const c = board.children[i];
      c.classList.add('is-line');
      if (fresh && !reduceMotion) c.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 420, delay: k * 140, easing: 'ease-in-out' });
    });
    strike(board, g.line, fresh, g.done.won);
    status.textContent = duelResult(g);
    status.classList.add('is-final');
    if (fresh) { if (g.done.won) boardWin(board, symSvg(mySex()), mySex()); else boardLose(board, symSvg(otherSex()), otherSex()); }
    act.replaceChildren(...doneActs(g));
  } else {
    // Точки: щойно замкнув клітинку — ходиш ще
    const again = grid.dots && play && g.lastBy === 'me';
    status.replaceChildren(`${drew ? 'Новая партия. ' : ''}${again ? 'Клетка твоя! Ходи ещё ' : play ? `Твой ход — ${grid.verb} ` : `Ждём ${gen()} ход…`}`, play ? sym(mySex()) : '');
    tip.replaceChildren(...[play ? petTip(grid.kind, g) : null].filter(Boolean));
    act.replaceChildren(...[h('button', { type: 'button', class: 'duel-cancel', onclick: () => cancel(g) }, 'Отменить игру')].filter(Boolean));
  }
  if (fresh || (g.done && !sawEnd(g))) {
    markSeen(g);
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
  }
}

// ── «🐾 Найди пару»: карточки сорочкою вгору (лапка), тап — перевертається; лице дає сервер.
// Пара минулого ходу, якої я ще не бачив, показується ~2 с і перевертається назад — запам'ятати
const PAW = '<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="26" rx="8.5" ry="7.2"/><circle cx="10.5" cy="16" r="3.8"/><circle cx="16.5" cy="9.8" r="3.8"/><circle cx="23.5" cy="9.8" r="3.8"/><circle cx="29.5" cy="16" r="3.8"/></svg>';
function memoCards(g, up, { play = false, onPick = null } = {}) {
  return [...g.board].map((c, i) => {
    const face = g.faces?.[i] || null;
    const found = c !== '.';
    const who2 = found ? ` is-found is-${c === g.mark ? 'me' : 'them'} is-${sexOf(c, g.mark)}` : '';
    return h('button', {
      type: 'button',
      class: `mm-card${up.has(i) && face ? ' is-up' : ''}${who2}`,
      'data-i': String(i),
      'aria-label': found ? `Карточка ${i + 1}: пара ${c === g.mark ? 'твоя' : gen()}` : `Карточка ${i + 1}${up.has(i) && face ? ', открыта' : ''}`,
      disabled: !play || found || !!g.open?.includes(i),
      onclick: onPick ? () => onPick(i) : null,
    }, h('span', { class: 'mm-in' },
      h('span', { class: 'mm-back', html: PAW }),
      h('span', { class: 'mm-face', html: face ? petFileImg(face) : '' })),
    found ? sym(sexOf(c, g.mark), ' mm-badge') : null);
  });
}

async function showMemo(g) {
  const { body } = open;
  const grid = gridOf(g);
  const seen = g.done && sawEnd(g) ? g.n : seenRounds(g);
  const fresh = g.n > seen;
  const legend = h('p', { class: 'ttt-legend' },
    h('span', { class: 'ttt-who' }, `${cap(who().partner)} `, sym(otherSex()), h('b', { class: 'db-count' }, String(g.score.them))),
    h('span', { class: 'ttt-vs' }, ':'),
    h('span', { class: 'ttt-who' }, h('b', { class: 'db-count' }, String(g.score.me)), 'Ты ', sym(mySex())));
  const board = boardEl(grid, 'Карточки');
  const status = h('p', { class: 'duel-status' });
  const tip = h('div', { class: 'bs-tip' });
  const act = h('div', { class: 'duel-act' });
  const history = h('div', { class: 'duel-history', 'aria-label': 'Партии' }, ...g.rounds.map((r, i) => h('span', { class: 'duel-past', title: `Партия ${i + 1}` },
    h('small', {}, `Партия ${i + 1}`), 'ничья')));
  body.replaceChildren(h('div', { class: 'duel-arena' }, legend, board, status, tip), history, act);
  const play = !g.done && g.turn === 'me';
  const flash = g.flash && !g.open?.length && !g.done ? g.flash : null;
  // Що відкрито зараз; чужу невгадану пару, яку я вже бачив, не показуємо знову
  const up = new Set(g.faces.map((f, i) => (f ? i : -1)).filter((i) => i >= 0));
  if (flash && !flash.hit && !fresh) flash.cells.forEach((i) => up.delete(i));
  // Те, що вже лежало відкритим на екрані, лишається відкритим без анімації, нове — перевертається
  const before = open.memo?.id === g.id ? open.memo.up : new Set();
  const pick = (i) => memoMove(g, i, board);
  board.replaceChildren(...memoCards(g, new Set([...up].filter((i) => before.has(i))), { play, onPick: pick }));
  open.memo = { id: g.id, up };
  if ([...up].some((i) => !before.has(i))) sfx('flip');
  requestAnimationFrame(() => up.forEach((i) => board.querySelector(`[data-i="${i}"]`)?.classList.add('is-up')));
  const newRound = g.rounds.length > 0 && !g.n && fresh;
  if (g.done) {
    status.textContent = duelResult(g);
    status.classList.add('is-final');
    if (fresh) {
      await wait(500);
      if (!open) return;
      if (g.done.won) boardWin(board, symSvg(mySex()), mySex()); else boardLose(board, symSvg(otherSex()), otherSex());
    }
    act.replaceChildren(...doneActs(g));
  } else {
    const mine = flash?.by === 'me';
    const text = g.open?.length === 1 && play ? 'Открой вторую карточку'
      : flash?.hit && mine && fresh ? 'Пара твоя! Открывай ещё'
        : flash && !flash.hit && mine && fresh ? `Не совпало. Теперь ход ${gen()}`
          : flash && !flash.hit && !mine && fresh && play ? 'Мимо! Запоминай — и твой ход'
            : play ? `Твой ход — ${grid.verb}` : `Ждём ${gen()} ход…`;
    status.replaceChildren(`${newRound ? 'Ничья — новая раскладка. ' : ''}${text} `, play ? sym(mySex()) : '');
    tip.replaceChildren(...[play && !g.open?.length ? petTip(grid.kind, g) : null].filter(Boolean));
    act.replaceChildren(h('button', { type: 'button', class: 'duel-cancel', onclick: () => cancel(g) }, 'Отменить игру'));
  }
  const by = flash?.by === 'them' ? 'them' : 'me';
  if (flash?.hit && fresh) { flash.cells.forEach((i) => board.querySelector(`[data-i="${i}"]`)?.classList.add('is-pair')); if (!g.done) sfx('pair', 380, by); }
  if (flash && !flash.hit && fresh && !g.done) { sfx('miss', 480, by); if (play) sfx('turn', 2300, 'them'); }
  if (fresh || (g.done && !sawEnd(g))) {
    markSeen(g);
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
  }
  // Невгадана пара: подивились — і назад сорочкою (поки тримаємо, тапати не можна)
  if (flash && !flash.hit && fresh) {
    open.busy = true;
    await wait(1900);
    if (!open || open.memo?.id !== g.id) return;
    sfx('flip');
    flash.cells.forEach((i) => { board.querySelector(`[data-i="${i}"]`)?.classList.remove('is-up'); open.memo.up.delete(i); });
    open.busy = false;
  }
}

async function memoMove(g, i, board) {
  if (!open || open.busy) return;
  open.busy = true;
  board.querySelector(`[data-i="${i}"]`)?.classList.add('is-lift');
  let r;
  try { r = await dsend('duel/move', 'POST', { id: g.id, move: String(i) }); } catch (e) {
    if (!open) return;
    open.busy = false;
    if (e.status === 409 || e.status === 400) {
      if (e.code === 'gone') toast('Эта игра уже закончилась или отменена');
      open.state = '';
      refresh();
      return;
    }
    board.querySelector(`[data-i="${i}"]`)?.classList.remove('is-lift');
    toast('Ход не ушёл — нет связи');
    return;
  }
  if (!open) return;
  open.busy = false;
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  open.state = '';
  show(r.duel, false);
}

// Хід на полі: фішка одразу на місці (і падає), сервер підтверджує; поле застаріло — перечитуємо
async function boardMove(g, m, board) {
  if (!open || open.busy) return;
  const grid = gridOf(g);
  const i = cellFor(grid, g.board, m);
  if (i < 0) return;
  open.busy = true;
  const bd = [...g.board];
  bd[i] = g.mark;
  const [edges, boxes] = grid.dots ? dotsPut(grid, g.board, g.boxes || '', i, g.mark) : [bd.join(''), ''];
  board.replaceChildren(...cells(grid, edges, { mine: g.mark, boxes }));
  land(grid, board, i);
  let r;
  try { r = await dsend('duel/move', 'POST', { id: g.id, move: String(m) }); } catch (e) {
    if (!open) return;
    open.busy = false;
    // Поле застаріло (другий уже сходив, клітинка зайнята) — просто перечитуємо
    if (e.status === 409 || e.status === 400) {
      if (e.code === 'gone') toast('Эта игра уже закончилась или отменена');
      open.state = '';
      refresh();
      return;
    }
    board.replaceChildren(...cells(grid, g.board, { mine: g.mark, play: true, boxes: g.boxes || '', onPick: (x) => boardMove(g, x, board) }));
    toast('Ход не ушёл — нет связи');
    return;
  }
  if (!open) return;
  open.busy = false;
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  open.state = '';
  show(r.duel, false);
}

// ── «🚢 Морской бой»: два поля — «Моё» (маленьке, мій світ: мої кораблі й постріли другого) і чуже (велике, світ другого:
// тап — постріл). Постріли, яких ще не бачив, програються по черзі: значок прилітає, мимо — сплеск чи іскри, влучив — спалах,
// потопив — тоне чи розсипається, і записка з нього
const otherSide = () => (DATA.side === 'vin' ? 'vona' : 'vin');
const byMe = (he, she) => (DATA.side === 'vin' ? he : she);
const theyDid = (he, she) => (who().partner === 'она' ? she : he);
const section = (title, ...kids) => h('section', { class: 'duel-block' }, h('h3', { class: 'duel-block-title' }, title), ...kids);

// Мене покликали: ставлю свій флот (з записками) — і бій починається, першим стріляє той, хто покликав
function bsAccept(g) {
  const fleet = placer(DATA.side);
  const go = h('button', { type: 'button', class: 'btn btn-primary duel-go' }, 'Готово — в бой!');
  go.addEventListener('click', async () => {
    if (!open || open.busy) return;
    go.disabled = true;
    open.busy = true;
    let r;
    try { r = await dsend('duel/fleet', 'POST', { id: g.id, fleet: fleet.fleet() }); } catch (e) {
      if (!open) return;
      open.busy = false;
      go.disabled = false;
      if (e.status === 409) { toast('Эта игра уже закончилась или отменена'); open.state = ''; refresh(); return; }
      toast(e.status === 400 ? 'Расстановка не подошла — нажми «Расставить»' : 'Не ушло — нет связи');
      return;
    }
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
    toast(`🚢 Флот на месте — первый выстрел за ${theyDid('ним', 'ней')}`);
    if (!open) return;
    open.busy = false;
    open.state = '';
    show(r.duel, false);
  });
  placing(fleet);
  open.body.replaceChildren(
    h('p', { class: 'hint duel-hint' }, `${cap(who().partner)} ${theyDid('позвал', 'позвала')} в бой: расставь ${WORLD[DATA.side].ships}. Первый выстрел за ${theyDid('ним', 'ней')}, попал — стреляешь ещё.`),
    fleet.board, fleet.card, go,
    h('button', { type: 'button', class: 'duel-cancel', onclick: () => cancel(g) }, 'Отменить игру'));
}

// Екран бою: угорі — «Моё» (маленьке, мої кораблики й постріли другого) і рахунок, під ними — великий напис, чий хід,
// і велике чуже поле (тап — постріл). Свіжі постріли програються: снаряд летить через екран, мимо — кільця, влучив — вогник,
// потопив — кораблик тоне, а записка вилітає конвертиком
async function showBs(g) {
  // Те саме, що вже на екрані (опитування після власного пострілу), — не перемальовуємо: інакше зникнуть записка й фінал
  const shown = [DATA.side, g.id, g.n, !!g.done, !!g.ready, !!g.needFleet].join(':');
  if (open.bsShown === shown) return;
  open.bsShown = shown;
  if (g.needFleet) { bsAccept(g); return; }
  const me = DATA.side;
  const them = otherSide();
  const seen = g.done && sawEnd(g) ? g.n : Math.min(seenRounds(g), g.n);
  const play = !g.done && g.turn === 'me';
  const mine = seaEl(me, { label: WORLD[me].mine, cls: ' is-mine' });
  const theirs = seaEl(them, { label: WORLD[them].their, cls: ' is-theirs', onCell: play ? (c) => bsShoot(g, c, theirs) : null });
  const myShips = (g.fleet || []).map((s) => { const el = shipEl(me, s.cells); mine.append(el); return { cells: s.cells, el }; });
  const status = h('p', { class: 'duel-status bs-status', 'aria-live': 'polite' });
  const score = h('div', { class: 'bs-score' });
  const found = h('div', { class: 'bs-found' });
  const stage = h('div', { class: `bs-stage${play ? ' is-aim' : ''}` }, theirs);
  const act = h('div', { class: 'duel-act' });
  // Порада улюбленця — одразу під «Твой ход», над полем другого (унизу її не було видно)
  const tip = h('div', { class: 'bs-tip' });
  open.body.replaceChildren(
    h('div', { class: 'duel-arena bs-arena' },
      h('div', { class: 'bs-top' }, h('div', { class: 'bs-mine' }, h('p', { class: 'bs-label' }, WORLD[me].mine), mine), h('div', { class: 'bs-side' }, h('p', { class: 'bs-label' }, 'Потоплено'), score)),
      status,
      tip,
      h('p', { class: 'bs-label is-big' }, WORLD[them].their), stage),
    act);

  // Напис ходу: mode — me (стріляю я), wait (чекаю), shot (програються постріли), final; новий режим — плавно перемикається
  const setStatus = (text, mode) => {
    status.textContent = text;
    status.dataset.mode = mode;
    if (open.bsMode && open.bsMode !== mode) fxSwap(status);
    open.bsMode = mode;
  };
  const count = { me: 0, them: 0 };
  const notes = [];
  // Довжини потоплених кораблів: у рахунку видно, які саме пішли на дно (3, 2, 2, 1), а які ще плавають
  const sunkLen = { me: [], them: [] };
  const pips = (lens, world) => {
    const left = [...lens];
    return h('span', { class: `bs-pips is-${world}`, 'aria-hidden': 'true' }, ...[3, 2, 2, 1].map((len) => {
      const k = left.indexOf(len);
      if (k >= 0) left.splice(k, 1);
      return h('i', { class: `is-l${len}${k >= 0 ? ' is-on' : ''}`, html: miniShip(world, len) });
    }));
  };
  const paintScore = () => score.replaceChildren(
    h('p', { class: 'bs-score-row', 'aria-label': `Ты потопил(а) ${count.me} из 4` }, h('span', {}, 'ты'), pips(sunkLen.me, them)),
    h('p', { class: 'bs-score-row', 'aria-label': `${cap(who().partner)}: ${count.them} из 4` }, h('span', {}, who().partner), pips(sunkLen.them, me)),
    // Знайдені записки — тут же, поруч зі своїм полем: ні гру не зсувають, ні вниз не ховаються
    found);
  // Записки — 4 місця з самого початку (по одному на корабель): знайдена 💌 відкривається тапом, ще схована — блідий ✉
  // (сервер каже лише скільки їх), решта — порожні місця; нічого не зсувається, коли записку знайдено
  const readNote = (t) => noteReveal(stage, t, them);
  const paintFound = () => {
    const total = Math.min(4, Math.max(g.notes || 0, notes.length));
    found.replaceChildren(h('p', { class: 'bs-found-title' }, 'Записки'), h('p', { class: 'bs-envs' },
      ...notes.map((t, i) => h('button', { type: 'button', class: 'bs-env-btn', 'aria-label': `Прочитать записку ${i + 1}`, onclick: () => readNote(t) }, '💌')),
      ...Array.from({ length: total - notes.length }, () => h('span', { class: 'bs-env-btn is-hidden', 'aria-label': 'Ещё не найдена' }, '✉️')),
      ...Array.from({ length: 4 - total }, () => h('span', { class: 'bs-env-btn is-empty', 'aria-hidden': 'true' }))));
  };
  // Один постріл на поле; anim — з польотом, рухом і паузою (новий), інакше — одразу (уже бачений)
  async function apply(s, anim) {
    const board = s.by === 'me' ? theirs : mine;
    const world = s.by === 'me' ? them : me;
    const cell = cellOf(board, s.c);
    if (anim) await fxFly(s.by === 'me' ? mine : theirs, cell, SHOT[s.by === 'me' ? me : them]);
    const mark = markShot(board, s.c, s.hit);
    markLast(board, s.c);
    if (anim) { fxShot(mark); if (s.hit) fxHit(cell, world); else fxMiss(cell, world); }
    if (!s.sunk) { if (anim) await pause(s.hit ? 550 : 700); return; }
    const ship = s.by === 'me' ? g.sunk.find((x) => x.cells.includes(s.c)) : myShips.find((x) => x.cells.includes(s.c));
    count[s.by] += 1;
    if (ship) sunkLen[s.by].push(ship.cells.length);
    paintScore();
    if (!ship) return;
    const el = s.by === 'me' ? shipEl(them, ship.cells) : ship.el;
    if (s.by === 'me') { theirs.append(el); if (ship.note) { notes.push(ship.note); noteBadge(el); el.querySelector('.bs-ship-note').onclick = () => readNote(ship.note); } }
    if (s.by === 'me') markAround(board, ship.cells);
    if (!anim) { el.classList.add('is-sunk'); markSunk(board, ship.cells); return; }
    await pause(300);
    await fxSink(el, world, board, ship.cells);
    if (s.by === 'me' && ship.note) { noteReveal(stage, ship.note, them, el); paintFound(); await pause(1900); }
  }
  for (const s of g.shots.slice(0, seen)) apply(s, false);
  paintScore();
  paintFound();
  const fresh = g.shots.slice(seen);
  if (fresh.length) {
    open.busy = true;
    setStatus(fresh[0].by === 'me' ? 'Залп!' : `${cap(who().partner)} стреляет…`, 'shot');
    // Багато непобачених пострілів — рухом лише останні три, решта одразу
    const quick = Math.max(0, fresh.length - 3);
    for (const [i, s] of fresh.entries()) {
      // eslint-disable-next-line no-await-in-loop
      await apply(s, i >= quick);
      if (!open) return;
      paintScore();
    }
    open.busy = false;
  }
  const last = g.shots.at(-1);
  if (!g.done && play && fresh.length && last?.by === 'them' && !last.hit) sfx('turn', 200, 'them');
  if (g.done) {
    // Кінець: решта чужого флоту — привидами, без записок
    (g.rest || []).forEach((s) => theirs.append(shipEl(them, s.cells, ' is-ghost')));
    setStatus(duelResult(g), 'final');
    status.classList.add('is-final');
    if (fresh.length) bsFinal(stage, them, !!g.done.won);
    // Знайдені записки — лише конвертиками в «Потоплено» (тап — читати), окремим списком не дублюємо
    act.replaceChildren(...doneActs(g));
  } else {
    if (!g.ready) setStatus(`Ждём, когда ${who().partner} расставит кораблики…`, 'wait');
    else if (play) setStatus(last?.by === 'me' && last.hit ? `${last.sunk ? byMe('Потопил', 'Потопила') : byMe('Попал', 'Попала')}! Стреляй ещё ${SHOT[me]}` : `Твой ход — стреляй ${SHOT[me]}`, 'me');
    else setStatus(last?.by === 'them' && last.hit ? `${cap(who().partner)} ${theyDid('попал', 'попала')} и стреляет ещё…` : `Ждём ${gen()} ход…`, 'wait');
    tip.replaceChildren(...[play ? petTip('bs', g) : null].filter(Boolean));
    act.replaceChildren(h('button', { type: 'button', class: 'duel-cancel', onclick: () => cancel(g) }, 'Отменить игру'));
  }
  if (fresh.length || (g.done && !sawEnd(g))) {
    markSeen(g);
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
  }
}

// Постріл: клітинка підсвічується, сервер відповідає — і постріл програється на полі
async function bsShoot(g, c, board) {
  if (!open || open.busy) return;
  open.busy = true;
  board.querySelectorAll('.bs-cell').forEach((b) => { b.disabled = true; });
  cellOf(board, c)?.classList.add('is-aim');
  let r;
  try { r = await dsend('duel/move', 'POST', { id: g.id, move: String(c) }); } catch (e) {
    if (!open) return;
    open.busy = false;
    open.state = '';
    open.bsShown = null;
    if (e.status === 409 || e.status === 400) {
      if (e.code === 'gone') toast('Эта игра уже закончилась или отменена');
      refresh();
      return;
    }
    toast('Выстрел не ушёл — нет связи');
    show(g, false);
    return;
  }
  if (!open) return;
  open.busy = false;
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  open.state = '';
  show(r.duel, false);
}

async function move(g, m) {
  if (!open || open.busy) return;
  open.busy = true;
  open.body.querySelectorAll('.duel-move').forEach((b) => { b.disabled = true; });
  let r;
  try { r = await dsend('duel/move', 'POST', { id: g.id, move: m }); } catch (e) {
    if (!open) return;
    open.busy = false;
    if (e.status === 409) { toast('Эта игра уже закончилась или отменена'); open.state = ''; refresh(); return; }
    open.body.querySelectorAll('.duel-move').forEach((b) => { b.disabled = false; });
    toast('Ход не ушёл — нет связи');
    return;
  }
  if (!open) return;
  open.busy = false;
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  open.state = '';
  show(r.duel, false);
}

async function cancel(g) {
  try { await dsend('duel/cancel', 'POST', { id: g.id }); } catch { toast('Не отменилось — нет связи'); return; }
  document.dispatchEvent(new CustomEvent('radovalka:marked'));
  toast('Игра отменена');
  if (open) { open.state = ''; show(null, true); }
}
