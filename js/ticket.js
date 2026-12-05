// «🎫 Лотерея желаний»: хто дарує білет, пише 🎁 що зробить сам і 🙏 що зробить другий та скільки з 6 клітинок під 🎁.
// Другий стирає будь-які 3 клітинки: чого відкрилось більше, те й випало. Клітинку сервер відкриває, щойно її почали
// стирати; при 1:1 третя — «решающая» (стукіт серця). Випало — «Исполнено ✓» ставить той, кому виконали
import { who } from './data.js';
import { get, send } from './api.js';
import { h, toast, reduceMotion, cap } from './ui.js';
import { burst } from './fx.js';
import { sfx } from './sound.js';
import { gameSheet } from './games.js';

const CELLS = 6;
const PICK = 3;
const ICON = { g: '🎁', o: '🙏' };
// Шанс, що відкриється більше 🎁, коли їх n із 6, а стирають 3
const CHANCE = [0, 0, 20, 50, 80, 100, 100];
// Який білет — за тим, скільки під 🎁
const MOOD = ['', 'должок наверняка 😈', 'хитро 😏', 'честно ⚖️', 'щедро 😊', 'чистый подарок 🎁'];
const odds = (n) => `шанс подарка ${CHANCE[n]}% — ${MOOD[n]}`;
// Рівні заготовок — як у «🎲 Кубиках»; самі тексти — у секреті воркера (GET ticket/ideas)
const LEVELS = [['soft', '💗', 'Нежно'], ['hot', '🔥', 'Горячо'], ['fire', '🌶️', 'Огонь'], ['xxx', '🔞', 'Без запретов']];
const ideasCache = {};

const partner = () => who().partner;
const toThem = () => (partner() === 'она' ? 'ей' : 'ему');
const She = () => cap(partner());

// Збирання білета: два желания, скільки клітинок під 🎁, «Отправить»
export function openTicket() {
  let n = 3;
  let busy = false;
  let level = 'hot';
  let both = false;
  const sh = gameSheet({ icon: '🎫', title: 'Лотерея желаний', cls: 'tk-sheet' });
  // Ставка: заголовок «хто виграв → хто робить», поле, заготовки
  const field = (kind, label, ph) => {
    const input = h('input', { type: 'text', class: 'duel-own tk-input', maxlength: '80', placeholder: ph, 'aria-label': label });
    const chips = h('div', { class: 'tk-ideas' });
    input.addEventListener('input', () => sync());
    // Стрілка й затухання справа — видно, що заготовки гортаються; в кінці стрічки зникають
    const more = h('button', { type: 'button', class: 'tk-more', 'aria-label': 'Ещё варианты', onclick: (e) => { e.preventDefault(); chips.scrollBy({ left: chips.clientWidth * 0.7, behavior: 'smooth' }); } }, '›');
    const edge = () => { const on = chips.scrollWidth - chips.clientWidth - chips.scrollLeft > 4; chips.classList.toggle('is-more', on); more.hidden = !on; };
    chips.addEventListener('scroll', edge, { passive: true });
    const wrap = h('div', { class: 'tk-ideas-wrap' }, chips, more);
    return { input, chips, edge, el: h('label', { class: `tk-field tk-block is-${kind}` }, h('span', { class: 'tk-field-label' }, label), input, wrap) };
  };
  const gift = field('g', `🎁 Повезёт ${toThem()} → делаешь ты`, 'Своё или выбери ниже');
  const owe = field('o', `🙏 Повезёт тебе → делает ${partner()}`, 'Своё или выбери ниже');
  const levels = h('div', { class: 'tk-levels', role: 'group', 'aria-label': 'Заготовки' });
  const cells = h('div', { class: 'tk-mix', role: 'group', 'aria-label': 'Сколько клеток с подарком' });
  const oddsEl = h('p', { class: 'tk-odds' });
  const go = h('button', { type: 'button', class: 'btn btn-primary duel-go tk-send', onclick: submit }, `🎫 Отправить билет ${toThem()}`);
  function paint() {
    cells.replaceChildren(...Array.from({ length: CELLS }, (_, i) => h('button', {
      type: 'button', class: `tk-mix-cell${i < n ? ' is-gift' : ''}`, 'aria-label': `Подарков: ${Math.min(i + 1, CELLS - 1)}`,
      onclick: () => { n = Math.min(i + 1, CELLS - 1); paint(); },
    }, i < n ? ICON.g : ICON.o)));
    oddsEl.textContent = `🎁 ${n} · 🙏 ${CELLS - n}: ${odds(n)}`;
  }
  // Рівні: 🔞 — під замком, поки обоє не погодились (галочка в «Кубиках»)
  function paintLevels() {
    levels.replaceChildren(...LEVELS.map(([k, icon, name]) => h('button', {
      type: 'button', class: 'tk-level', 'aria-pressed': String(k === level), 'aria-label': name,
      onclick: () => {
        if (k === 'xxx' && !both) { toast('🔞 Откроется, когда согласитесь оба — галочка в «Кубиках»'); return; }
        if (k !== level) { level = k; paintLevels(); ideas(); }
      },
    }, k === 'xxx' && !both ? '🔒' : icon, h('span', {}, name))));
  }
  // Заготовки рівня — під обома полями; тап — вписати
  async function ideas() {
    const want = level;
    let list = ideasCache[want];
    if (!list) {
      try {
        const r = await get(`ticket/ideas?level=${want}`);
        both = !!(r.xxx?.me && r.xxx?.them);
        list = ideasCache[want] = r.ideas;
      } catch { list = []; }
    }
    if (want !== level || !sh.body.isConnected) return;
    const fill = (f, arr) => f.chips.replaceChildren(...arr.map((t) => h('button', { type: 'button', class: 'tk-idea', onclick: () => { f.input.value = t; sync(); } }, t)));
    fill(gift, list);
    fill(owe, [...list].reverse());
    gift.chips.scrollLeft = 0; owe.chips.scrollLeft = 0;
    gift.edge(); owe.edge();
    paintLevels();
  }
  function sync() { go.disabled = busy || !gift.input.value.trim() || !owe.input.value.trim(); }
  async function submit() {
    if (go.disabled) return;
    busy = true; sync();
    try {
      await send('ticket', 'POST', { gift: gift.input.value, owe: owe.input.value, gifts: n });
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      toast(`🎫 Билет у ${partner() === 'она' ? 'неё' : 'него'} в чате`);
      sh.close();
    } catch { toast('Не отправилось — нет связи'); busy = false; sync(); }
  }
  sh.body.append(
    h('p', { class: 'tk-about' }, `${She()} сотрёт 3 клетки из 6. Больше 🎁 — повезло ${toThem()}, больше 🙏 — тебе`),
    levels,
    gift.el, owe.el,
    h('div', { class: 'tk-block' }, h('span', { class: 'tk-field-label' }, 'Сколько клеток с 🎁 — твоя щедрость'), cells, oddsEl),
    go);
  paint(); paintLevels(); sync(); ideas();
}

// Хто виконує і для кого — з погляду цього телефона
const whoDoes = (t, kind) => ((kind === 'g') === t.mine ? 'делаешь ты' : `делает ${partner()}`);
// Підпис ставки через результат: кому повезло → хто робить
const stakeWho = (t, kind) => (t.mine
  ? (kind === 'g' ? `Повезёт ${toThem()} → делаешь ты` : `Повезёт тебе → делает ${partner()}`)
  : (kind === 'g' ? `Выиграешь → делает ${partner()}` : `Проиграешь → делаешь ты`));
// Що випало — з погляду цього телефона
const verdict = (t) => ((t.result === 'g') !== t.mine ? `🎉 Повезло тебе → ${whoDoes(t, t.result)}` : (t.mine ? `Повезло ${toThem()} → делаешь ты` : `Не повезло → делаешь ты`));
// Рядок ставки: значок, текст, а під ним — хто виграв і хто робить
const stakeRow = (t, kind) => h('div', { class: `tk-row is-${kind}` },
  h('span', { class: 'tk-row-ic', 'aria-hidden': 'true' }, ICON[kind]),
  h('span', { class: 'tk-row-main' }, h('span', { class: 'tk-row-text' }, wishOf(t, kind)), h('span', { class: 'tk-row-who' }, stakeWho(t, kind))));
const wishOf = (t, kind) => (kind === 'g' ? t.gift : t.owe);
// Ставить «Исполнено ✓» той, кому виконали
const getsIt = (t) => t.result && (t.result === 'g') !== t.mine;

// Шість клітинок дрібно — у картці в чаті: відкриті яскраво, решта (якщо відомі) — блідо
const miniCells = (t) => h('span', { class: 'tk-mini', 'aria-hidden': 'true' }, ...t.cells.map((c, i) => h('span', {
  class: `tk-mini-cell${t.open.includes(i) ? ' is-open' : ''}${c ? '' : ' is-foil'}`,
}, c ? ICON[c] : '')));

// Картка білета в чаті: шапка з шансом, ставки рядками «значок · що · хто», стан, кнопки.
// Тексти — за «👁» (18+, телефон можуть побачити інші)
export function ticketCard(n) {
  const t = n.ticket;
  const card = h('div', { class: 'duel-card tk-card' });
  let shown = false;
  let form = false;
  const did = (verb) => `${verb}${partner() === 'она' ? 'а' : ''}`;
  const btn = (cls, text, onclick, primary = false) => h('button', { type: 'button', class: `${primary ? 'duel-card-go' : 'tk-btn'} ${cls}`, onclick }, text);
  // Що на кону: результат, ставки чи заміна, яку запропонували
  const body = () => {
    if (!shown) return btn('tk-peek', t.result ? '👁 Что выпало' : '👁 Что на кону', () => { shown = true; paint(); });
    if (t.result) {
      return h('div', { class: `tk-win is-${t.result}` },
        h('span', { class: 'tk-win-text' }, `${ICON[t.result]} ${wishOf(t, t.result)}`),
        h('span', { class: 'tk-row-who' }, verdict(t)));
    }
    return h('div', { class: 'tk-rows' },
      stakeRow(t, 'g'),
      stakeRow(t, 'o'),
      t.counter && !t.declined ? h('div', { class: 'tk-counter' }, `🔄 Вместо: «${t.counter.owe}»`) : null);
  };
  // Стан одним рядком і кнопки — за тим, чий хід
  const state = () => {
    const P = She();
    if (t.declined) return [t.counter ? `🙅 Замена не принята — билет закрыт` : `🙅 ${t.mine ? `${P} ${partner() === 'она' ? 'отказалась' : 'отказался'}` : `Ты ${partner() === 'она' ? 'отказался' : 'отказалась'}`} от билета`,
      !t.mine ? [btn('tk-back', '🎫 Ответный билет', openTicket)] : []];
    if (t.done) return [`🔥 Было жарко${t.stars ? ` ${'★'.repeat(t.stars)}${'☆'.repeat(5 - t.stars)}` : ' ✓'}`, !t.mine ? [btn('tk-back', '🎫 Ответный билет', openTicket)] : []];
    if (t.result && getsIt(t)) {
      return [t.claimed ? '📩 Предъявлено. Когда исполнят — поставь звёзды' : 'Твой купон 😏 Предъяви здесь или на встрече',
        [btn('tk-claim', `📩 ${t.claimed ? 'Напомнить' : 'Предъявить'} ${toThem()}`, claim, true)], true];
    }
    if (t.result) return [t.claimed ? `📩 ${P} ${did('предъявил')} купон. Твой ход: исполни 😏` : `⏳ Ждём, когда ${partner()} предъявит. Исполняешь ты`,
      !t.mine ? [btn('tk-back', '🎫 Ответный билет', openTicket)] : []];
    if (t.counter) {
      return t.mine ? [`🔄 ${P} ${did('предложил')} замену`, [btn('tk-yes', '✅ Принять', () => answer(true), true), btn('tk-no', '❌ Нет', () => answer(false))]]
        : ['⏳ Ждём ответа на твою замену', []];
    }
    if (t.mine) return [`⏳ Ждём, когда ${partner()} сотрёт · ${t.open.length}/${PICK}`, []];
    return [t.open.length ? `Стёрто ${t.open.length}/${PICK}` : 'Сотри 3 клетки из 6 — кому повезёт?',
      [btn('tk-go', t.open.length ? '🪙 Стирать дальше' : '🪙 Стереть', () => scratchTicket(t, update), true),
        t.open.length ? null : btn('tk-decline', '🙅 Не подходит', () => { form = true; shown = true; paint(); })]];
  };
  // «Не подходит»: запропонувати заміну своєму 🙏 чи просто відмовитись
  const declineForm = () => {
    const input = h('input', { type: 'text', class: 'duel-own tk-counter-input', maxlength: '80', placeholder: 'Давай лучше… (вместо твоего 🙏)', 'aria-label': 'Своя замена' });
    const offer = btn('tk-offer', '🔄 Предложить', () => decline(input.value), true);
    offer.disabled = true;
    input.addEventListener('input', () => { offer.disabled = !input.value.trim(); });
    return h('div', { class: 'tk-form' }, input,
      h('div', { class: 'tk-actions' }, offer, btn('tk-refuse', '🙅 Просто отказаться', () => decline(''))),
      btn('tk-cancel', '← Назад', () => { form = false; paint(); }));
  };
  const paint = () => {
    const [text, acts = [], stars = false] = state();
    const turn = !t.declined && !t.done && ((!t.mine && !t.result && !t.counter) || (t.mine && t.counter) || getsIt(t));
    card.className = `duel-card tk-card${t.done || t.declined ? ' is-done' : turn ? ' is-turn' : ''}`;
    card.replaceChildren(...[
      h('div', { class: 'tk-card-top' },
        h('span', { class: 'duel-card-head' }, t.mine ? `🎫 Твой билет ${toThem()}` : `🎫 ${She()} дарит тебе билет`),
        h('span', { class: 'tk-chance', title: 'Шанс подарка' }, `🎁 ${CHANCE[t.gifts]}%`)),
      body(),
      miniCells(t),
      form ? declineForm() : h('p', { class: 'tk-status' }, text),
      !form && acts.filter(Boolean).length ? h('div', { class: 'tk-actions' }, ...acts.filter(Boolean)) : null,
      !form && stars ? h('div', { class: 'dice-stars tk-stars', role: 'group', 'aria-label': 'Было жарко — оцени' },
        h('span', { class: 'dice-stars-label' }, '🔥 Было жарко?'),
        ...[1, 2, 3, 4, 5].map((k) => h('button', { type: 'button', class: 'dice-star', 'aria-label': `${k} из 5`, onclick: (e) => done(e, k) }, '★'))) : null,
    ].filter(Boolean));
  };
  function update(nt) { Object.assign(t, nt); paint(); }
  // Запит із кнопки: вимкнути її на час запиту; успіх — оновити картку
  async function act(e, path, body, ok, fx) {
    const b = e?.currentTarget; if (b) b.disabled = true;
    try {
      const r = await send(`ticket/${path}`, 'POST', { id: t.id, ...body });
      form = false;
      update(r.ticket);
      if (fx) burst(card, fx, 10);
      if (ok) toast(ok);
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
    } catch { if (b) b.disabled = false; toast('Не получилось — нет связи'); }
  }
  const done = (e, stars) => act(e, 'done', { stars }, `🔥 ${'★'.repeat(stars)} — ${partner()} узнает`, '🔥');
  const claim = (e) => act(e, 'claim', {}, `📩 Отправлено — ${partner()} получит уведомление`, '💌');
  const answer = (ok) => act(null, 'answer', { ok }, ok ? '✅ Принято — можно стирать' : 'Билет закрыт', ok ? '✨' : null);
  const decline = (owe) => act(null, 'decline', { owe }, owe ? `🔄 Замена у ${partner() === 'она' ? 'неё' : 'него'}` : '🙅 Отказ отправлен', null);
  paint();
  return card;
}

// Екран стирання: 6 клітинок під золотом; клітинку сервер відкриває, щойно почали її терти
export function scratchTicket(t, onChange = () => {}) {
  const started = new Set(t.open);
  const anims = new Set();
  const play = (el, kf, opt) => { if (reduceMotion) return null; const a = el.animate(kf, opt); anims.add(a); a.finished.then(() => anims.delete(a), () => anims.delete(a)); return a; };
  const note = h('p', { class: 'tk-note' });
  const grid = h('div', { class: 'tk-grid' });
  const result = h('div', { class: 'tk-result', hidden: true });
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const view = h('div', { class: 'tk-view', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Лотерейный билет' },
    h('p', { class: 'tk-title' }, `🎫 Билет от ${partner() === 'она' ? 'неё' : 'него'}`),
    h('div', { class: 'tk-rows tk-view-stakes' }, stakeRow(t, 'g'), stakeRow(t, 'o')),
    h('p', { class: 'tk-count' }, `Под клетками 🎁 ×${t.gifts} · 🙏 ×${CELLS - t.gifts}: ${odds(t.gifts)}`),
    grid, note, result,
    h('button', { type: 'button', class: 'photo-view-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕'));
  function close() {
    anims.forEach((a) => a.cancel());
    document.removeEventListener('keydown', onKey);
    view.remove();
  }
  let over = false;
  // Що вже видно під золотом (дотерте), а не лише відоме серверу
  const seen = () => cells.map((c, k) => (c.shown ? t.cells[k] : null)).filter(Boolean);
  const say = () => {
    if (t.result) return;
    const left = PICK - started.size;
    note.textContent = left === PICK ? 'Сотри любые 3: больше 🎁 — выиграешь, больше 🙏 — проиграешь' : left > 0 ? `Осталось стереть: ${left}` : 'Дотри последнюю…';
  };
  // Клітинки: під золотом — значок (відомий, коли сервер відповів)
  const cells = Array.from({ length: CELLS }, (_, i) => {
    const under = h('span', { class: 'tk-under' }, t.cells[i] ? ICON[t.cells[i]] : '');
    const el = h('div', { class: `tk-cell${t.cells[i] ? ` is-${t.cells[i]}` : ''}` }, under);
    grid.append(el);
    return { el, under, foil: null, shown: t.open.includes(i) && !!t.cells[i] };
  });
  document.body.append(view);
  document.addEventListener('keydown', onKey);
  // Розмір клітинки — після того, як сітка стала на місце
  const cw = Math.floor(cells[0].el.getBoundingClientRect().width);
  const ch = Math.round(cw * 0.9);
  const dpr = Math.min(2, devicePixelRatio || 1);
  cells.forEach((c, i) => {
    c.el.style.height = `${ch}px`;
    if (!c.shown) c.foil = foil(i, cw, ch);
  });
  say();
  if (t.result) finish(false);

  function foil(i, W, H) {
    const c = h('canvas', { class: 'tk-foil', 'aria-label': `Клетка ${i + 1}: сотри` });
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    cells[i].el.append(c);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const gold = g.createLinearGradient(0, 0, W, H);
    [[0, '#A8761E'], [0.22, '#F3CF6A'], [0.4, '#C8952C'], [0.62, '#FBE08A'], [0.8, '#B9852A'], [1, '#E9C15A']].forEach(([o, col]) => gold.addColorStop(o, col));
    g.fillStyle = gold; g.fillRect(0, 0, W, H);
    for (let k = 0; k < W * H / 50; k += 1) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,248,210,.35)' : 'rgba(110,70,10,.22)'; g.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2); }
    g.font = `${Math.round(H / 2.6)}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(140,92,20,.35)'; g.fillText('?', W / 2, H / 2 + 1);
    g.fillStyle = 'rgba(255,240,190,.6)'; g.fillText('?', W / 2 - 1, H / 2);
    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = Math.max(22, W / 4.5);
    const probe = document.createElement('canvas'); probe.width = 24; probe.height = 24;
    const pg = probe.getContext('2d', { willReadFrequently: true });
    const cleared = () => { pg.clearRect(0, 0, 24, 24); pg.drawImage(c, 0, 0, 24, 24); const d = pg.getImageData(0, 0, 24, 24).data; let k = 0; for (let j = 3; j < d.length; j += 4) if (d[j] < 40) k += 1; return k / 576; };
    let last = null; let noisy = 0; let check = 0;
    const pt = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
    const rub = (e) => {
      const p = pt(e);
      g.beginPath(); g.moveTo(...(last || p)); g.lineTo(...p); g.stroke();
      last = p;
      const now = performance.now();
      if (now - noisy > 110) { noisy = now; sfx('line'); navigator.vibrate?.(4); }
      if (now - check > 250) { check = now; if (cleared() > 0.5) shown(i); }
    };
    c.addEventListener('pointerdown', (e) => {
      if (cells[i].shown || over) return;
      if (!started.has(i)) {
        if (started.size >= PICK) { toast('Только три клетки'); return; }
        started.add(i);
        say();
        open(i);
      }
      e.preventDefault(); c.setPointerCapture(e.pointerId); last = null; rub(e);
    });
    c.addEventListener('pointermove', (e) => { if (!cells[i].shown && c.hasPointerCapture(e.pointerId)) rub(e); });
    const up = () => { last = null; if (!cells[i].shown && cleared() > 0.5) shown(i); };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    return c;
  }

  // Сервер: що під клітинкою (і, на третій, — увесь розклад)
  async function open(i) {
    try {
      const r = await send('ticket/scratch', 'POST', { id: t.id, cell: i });
      Object.assign(t, r.ticket);
      onChange(r.ticket);
      cells.forEach((c, k) => { if (t.cells[k] && t.open.includes(k)) { c.under.textContent = ICON[t.cells[k]]; c.el.classList.add(`is-${t.cells[k]}`); } });
      if (cells[i].pending) shown(i);
    } catch (e) {
      started.delete(i); say();
      toast(e?.status === 409 ? 'Билет уже стёрт' : 'Нет связи — попробуй ещё раз');
    }
  }

  // Клітинку дотерли: золото тане; ще не знаємо, що під ним, — чекаємо відповіді
  function shown(i) {
    const c = cells[i];
    if (c.shown) return;
    if (!t.cells[i] || !t.open.includes(i)) { c.pending = true; return; }
    c.shown = true; c.pending = false;
    const f = c.foil; c.foil = null;
    const fade = play(f, [{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' });
    if (fade) fade.finished.then(() => f.remove(), () => f.remove()); else f.remove();
    play(c.under, [{ transform: 'scale(.6)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
    sfx('place'); navigator.vibrate?.(15);
    const vis = seen();
    if (t.result && vis.length >= PICK) { over = true; setTimeout(() => finish(true), 500); return; }
    // 1:1 — решающая: серце стукає, решта клітинок тремтить
    if (vis.length === 2 && vis.filter((x) => x === 'g').length === 1) {
      note.textContent = '💓 1:1 — решающая клетка';
      view.classList.add('is-decisive');
      sfx('heartbeat');
      navigator.vibrate?.([70, 110, 110, 400, 70, 110, 110]);
      cells.forEach((x) => { if (x.foil) play(x.el, [{ transform: 'rotate(0)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(0)' }], { duration: 380, iterations: 4 }); });
    } else say();
  }

  // Результат: решта клітинок проступає блідо, великий підсумок, «Ответный билет»
  function finish(fresh) {
    over = true;
    view.classList.remove('is-decisive');
    cells.forEach((c, k) => {
      c.under.textContent = ICON[t.cells[k]];
      c.el.classList.add(`is-${t.cells[k]}`);
      if (!t.open.includes(k)) c.el.classList.add('is-rest');
      if (c.foil) {
        const f = c.foil; c.foil = null;
        const fade = play(f, [{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' });
        if (fade) fade.finished.then(() => f.remove(), () => f.remove()); else f.remove();
      }
    });
    const win = t.result === 'g';
    note.textContent = '';
    result.hidden = false;
    result.replaceChildren(
      h('p', { class: `tk-verdict${win ? ' is-win' : ''}` }, win ? '🎁 Повезло!' : '🙏 Должок'),
      h('p', { class: 'tk-wish' }, wishOf(t, t.result)),
      h('p', { class: 'tk-who' }, `${cap(whoDoes(t, t.result))} · ${getsIt(t) ? `купон твой — предъяви ${toThem()}, когда захочешь 😏` : `купон у ${partner() === 'она' ? 'неё' : 'него'}`}`),
      h('div', { class: 'tk-acts' },
        h('button', { type: 'button', class: 'btn', onclick: () => { close(); openTicket(); } }, '🎫 Ответный билет'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => close() }, 'Закрыть')));
    if (fresh) {
      sfx('pair');
      burst(result, win ? '🎁' : '💌', 14);
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
    }
  }
}
