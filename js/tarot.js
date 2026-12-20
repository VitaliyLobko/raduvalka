// «🔮 Таро страсти»: той, хто гадає, обирає розклад і рівень — сервер тасує колоду. Другий тягне карти з віяла
// (провести пальцем, відпустити на своїй, «Взять карту»), відкриває по одній і відповідає. Що під картою, не знає ніхто,
// поки її не відкрито: колода лишається на сервері. Купонів нема — це гадання
import { who } from './data.js';
import { get, send } from './api.js';
import { h, toast, reduceMotion, cap } from './ui.js';
import { sfx } from './sound.js';
import { burst } from './fx.js';
import { gameSheet } from './games.js';
import { polinaSays, polinaLine } from './polina.js';
import { arcName, LEVEL, REACT, spreadTitle, faceEl, backEl, placesOf, mySlot, slotPicked, myReact, theirReact } from './tarotart.js';

const LEVELS = [['classic', '🃏', 'Классика'], ['fun', '😜', 'Смешно'], ['soft', '💗', 'Нежно'], ['hot', '🔥', 'Горячо'], ['fire', '🌶️', 'Огонь'], ['xxx', '🔞', 'Без запретов']];
// Розклади для того, хто гадає: «на уме» — його власні думки
const SPREADS = [
  // Сезонний: сервер пропонує лише з 25.12 по 14.01, тоді він перший
  ['year', '🎄', 'Расклад на Новый год', '3 карты: что уходит, что придёт, совет на год'],
  ['evening', '🌙', 'Расклад на вечер', '3 карты: начало, главное, финал'],
  ['mind', '💭', 'Что у меня на уме', '3 карты: мысли, желание, тайна'],
  ['day', '☀️', 'Карта дня', 'Одна карта — что сулит день'],
  // Опис — з родом другого, у paint
  ['each', '🤝', 'Друг другу', ''],
];

// «Классика» — звичайне гадання за Уейтом: опис розкладів без вечора-пристрасті
const CLASSIC_ABOUT = { evening: '3 карты: прошлое, настоящее, будущее', mind: '3 карты: мысли, желание, тайна', day: 'Одна карта на сегодня' };

const partner = () => who().partner;
const ofThem = () => (partner() === 'она' ? 'неё' : 'него');
const She = () => cap(partner());
const did = (verb) => `${verb}${partner() === 'она' ? 'а' : ''}`;
const cardsWord = (n) => (n === 1 ? 'карту' : 'карты');
// Той, хто гадає: розклад, рівень і «Разложить»
export async function openTarot() {
  const sh = gameSheet({ icon: '🔮', title: 'Таро', cls: 'tk-sheet tr-sheet' });
  sh.body.append(polinaSays(h('p', { class: 'tr-sub' }, polinaLine('shuffle'))));
  let info;
  try { info = await get('tarot'); } catch { sh.body.replaceChildren(h('p', { class: 'tr-sub' }, 'Нет связи — попробуй позже')); return; }
  if (!sh.body.isConnected) return;
  const both = !!(info.xxx?.me && info.xxx?.them);
  const offered = SPREADS.filter(([k]) => info.spreads.includes(k));
  let spread = offered[0]?.[0];
  let level = 'classic';
  let busy = false;
  const spreadsEl = h('div', { class: 'tr-spreads', role: 'group', 'aria-label': 'Расклад' });
  const levels = h('div', { class: 'tk-levels', role: 'group', 'aria-label': 'Насколько откровенно' });
  const levelLabel = h('span', { class: 'tk-field-label tr-label' }, 'Какое гадание');
  const go = h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: submit }, `🔮 Разложить для ${ofThem()}`);
  function paint() {
    const classic = level === 'classic';
    spreadsEl.replaceChildren(...offered.map(([k, icon, title, about]) => h('button', {
      type: 'button', class: 'tr-spread-pick', 'aria-pressed': String(k === spread), onclick: () => { spread = k; paint(); },
    }, h('span', { class: 'tr-spread-ic', 'aria-hidden': 'true' }, icon), h('span', {}, h('b', {}, classic && k === 'evening' ? 'Три карты' : title),
      h('small', {}, k === 'each' ? `По карте: ты тянешь для ${ofThem()}, ${partner()} — для тебя` : classic ? CLASSIC_ABOUT[k] || about : about)))));
    go.textContent = spread === 'each' ? '🤝 Гадать друг другу' : `🔮 Разложить для ${ofThem()}`;
    // Рівні з текстами для цього розкладу (старий воркер без levels — усі)
    const have = LEVELS.filter(([k]) => !info.levels || info.levels[spread]?.includes(k));
    if (!have.some(([k]) => k === level)) level = have[0]?.[0] || 'classic';
    // Один рівень — вибирати нічого
    levelLabel.hidden = have.length < 2;
    levels.hidden = have.length < 2;
    // Шість рівнів в один ряд не влазять (слова рвуться) — тоді два ряди по три
    levels.style.gridTemplateColumns = `repeat(${have.length > 5 ? 3 : have.length}, minmax(0, 1fr))`;
    levels.replaceChildren(...have.map(([k, icon, name]) => h('button', {
      type: 'button', class: 'tk-level', 'aria-pressed': String(k === level), 'aria-label': name,
      onclick: () => {
        if (k === 'xxx' && !both) { toast('🔞 Откроется, когда согласитесь оба — галочка в «Кубиках»'); return; }
        level = k; paint();
      },
    }, k === 'xxx' && !both ? '🔒' : icon, h('span', {}, name))));
    go.disabled = busy || !spread;
  }
  async function submit() {
    if (go.disabled) return;
    busy = true; paint();
    try {
      const r = await send('tarot', 'POST', { spread, level });
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      sh.close();
      // «Друг другу»: свою карту для другого тягнеш одразу
      if (spread === 'each' && r?.tarot) playTarot(r.tarot);
      else toast(`🔮 Карты у ${ofThem()} в чате`);
    } catch { toast('Не отправилось — нет связи'); busy = false; paint(); }
  }
  sh.body.replaceChildren(
    polinaSays(h('p', { class: 'tk-about' }, h('b', { class: 'tr-quip' }, polinaLine('setup')), `Выбери расклад, ${partner()} вытянет карты из веера. Что выпадет, не знает никто`)),
    spreadsEl,
    levelLabel,
    levels,
    go,
    // Довідник: усі карти зі значеннями
    h('button', { type: 'button', class: 'tr-deck-link', onclick: () => { sh.close(); setTimeout(() => import('./tarotdeck.js').then((m) => m.openDeck()), 250); } }, '📖 Колода: что значит каждая карта'));
  paint();
}

// Віяло з сорочок (22 або 78) дугою від спільного центру внизу. Провести пальцем — карта під ним піднімається; тап по піднятій
// чи «Взять карту» — взяти. Зайняті місця порожні (геометрія віяла не зсувається)
const FAN_SPAN = 60;
const FAN_TOP = 34;
const FAN_PIVOT = 383;
function fanEl(FAN_N, taken, onLift, onTake) {
  const FAN_STEP = FAN_SPAN / (FAN_N - 1);
  let lifted = -1;
  const free = (i) => !taken().includes(i);
  const cards = Array.from({ length: FAN_N }, (_, i) => {
    const el = backEl('tr-in-fan');
    el.style.transform = `rotate(${(-FAN_SPAN / 2 + FAN_STEP * i).toFixed(2)}deg)`;
    return el;
  });
  const fan = h('div', { class: 'tr-fan', tabindex: '0', role: 'group', 'aria-label': 'Колода: стрелки — выбрать, Enter — взять' }, ...cards);
  function lift(i) {
    if (i === lifted) return;
    lifted = i;
    cards.forEach((c, k) => c.classList.toggle('is-lift', k === i));
    if (i >= 0) { sfx('tock'); navigator.vibrate?.(6); }
    onLift(i);
  }
  // Найближче вільне місце до кута під пальцем
  function nearest(e) {
    const r = fan.getBoundingClientRect();
    const deg = (Math.atan2(e.clientX - (r.left + r.width / 2), r.top + FAN_TOP + FAN_PIVOT - e.clientY) * 180) / Math.PI;
    const at = Math.round((deg + FAN_SPAN / 2) / FAN_STEP);
    for (let d = 0; d < FAN_N; d += 1) {
      for (const i of [at - d, at + d]) if (i >= 0 && i < FAN_N && free(i)) return i;
    }
    return -1;
  }
  let down = null;
  fan.addEventListener('pointerdown', (e) => {
    fan.setPointerCapture(e.pointerId);
    down = { x: e.clientX, was: lifted, moved: false };
    lift(nearest(e));
  });
  fan.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (Math.abs(e.clientX - down.x) > 6) down.moved = true;
    lift(nearest(e));
  });
  fan.addEventListener('pointerup', () => {
    // Тап по вже піднятій карті — взяти її
    if (down && !down.moved && down.was >= 0 && down.was === lifted) onTake(lifted);
    down = null;
  });
  fan.addEventListener('pointercancel', () => { down = null; });
  fan.addEventListener('keydown', (e) => {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (dir) {
      e.preventDefault();
      for (let i = (lifted < 0 ? (dir > 0 ? -1 : FAN_N) : lifted) + dir; i >= 0 && i < FAN_N; i += dir) if (free(i)) { lift(i); break; }
    } else if ((e.key === 'Enter' || e.key === ' ') && lifted >= 0) { e.preventDefault(); onTake(lifted); }
  });
  return {
    el: fan,
    lifted: () => lifted,
    // Після «взяли» — місце порожніє, підняту знімаємо
    paint: () => { cards.forEach((c, i) => { c.hidden = !free(i); }); lift(-1); },
    card: (i) => cards[i],
  };
}

// Екран розкладу — обом: тому, кому гадають, — віяло, «Открыть», реакція; тому, хто гадає, — що вже вийшло
export function playTarot(t, onChange = () => {}) {
  const anims = new Set();
  let stage = null;
  let focus = -1;
  const sh = gameSheet({
    icon: '🔮', title: spreadTitle(t), cls: 'tk-sheet tr-sheet',
    onClose: () => { anims.forEach((a) => a.cancel()); stage?.remove(); stage = null; },
  });
  const play = (el, kf, opt) => { if (reduceMotion || !el) return null; const a = el.animate(kf, opt); anims.add(a); a.finished.then(() => anims.delete(a), () => anims.delete(a)); return a; };
  const places = placesOf(t);
  const reader = () => !t.mine;
  const each = t.spread === 'each';
  const picking = () => (each ? !t.each?.me : reader() && t.taken.length < t.n);
  let busy = false;

  const sub = h('p', { class: 'tr-sub' });
  let quip = { mood: undefined, text: '' };
  const spreadEl = h('div', { class: `tr-spread is-n${t.n}` });
  const take = h('button', { type: 'button', class: 'btn btn-primary tr-take', disabled: true, onclick: () => pick(fan.lifted()) }, '🔮 Взять карту');
  const fan = fanEl(t.size || 22, () => t.taken, (i) => { take.disabled = busy || i < 0; }, (i) => pick(i));
  const hint = h('p', { class: 'tr-hint' }, 'Проведи пальцем по вееру и отпусти на своей карте');
  const reads = h('div', { class: 'tr-reads' });
  const act = h('div', { class: 'tr-act' });
  sh.body.append(polinaSays(sub), spreadEl, fan.el, hint, reads, act);

  const slots = () => [...spreadEl.querySelectorAll('.tr-place > .tr-card, .tr-place > .tr-slot')];
  function paint() {
    const k = t.cards.length;
    const now = each ? (picking() ? mySlot(t) : -1) : picking() ? t.taken.length : k < t.taken.length ? k : -1;
    // Реплика Поліни — під стан (тягнемо / чекаємо / відкрито); та сама, поки стан не зміниться
    const mood = picking() ? 'pick' : k >= t.n ? 'done' : each ? 'wait' : null;
    if (mood !== quip.mood) quip = { mood, text: mood ? polinaLine(mood) : '' };
    sub.replaceChildren(
      quip.text ? h('b', { class: 'tr-quip' }, quip.text) : '',
      each ? (picking() ? `Вытяни карту для ${ofThem()}` : k < t.n ? `Ждём, когда ${partner()} вытянет карту для тебя` : 'Карты сказали своё')
        : picking() ? `Вытяни ${t.n} ${cardsWord(t.n)}` : !reader() ? `Для ${ofThem()}` : k < t.n ? 'Тапни по карте, чтобы открыть' : 'Карты сказали своё',
      // «Классика» тепер єдина — плашка лише в старих страсних розкладах
      t.level === 'classic' || t.level === 'year' ? '' : h('span', { class: 'tr-lvl' }, LEVEL[t.level] || ''));
    // Повністю — одне тлумачення: щойно відкрите або те, на яке тапнули (карта чи рядок); решта — в один рядок
    const full = focus >= 0 && focus < k ? focus : k - 1;
    const show = (i) => () => { focus = i; paint(); };
    spreadEl.className = `tr-spread is-n${t.n}${k ? ' is-reading' : ''}`;
    // Наступну карту відкриває тап по ній самій (як кнопка «Открыть»); відкриту — показує її тлумачення
    const nextAt = (i) => !each && reader() && !picking() && i === k && i < t.taken.length;
    spreadEl.replaceChildren(...places.map((label, i) => h('div', {
      class: `tr-place${i === now ? ' is-now' : ''}${t.cards[i] && i === full && k > 1 ? ' is-full' : ''}${nextAt(i) ? ' is-next' : ''}`,
      onclick: t.cards[i] ? show(i) : nextAt(i) ? openNext : null,
      ...(nextAt(i) ? { role: 'button', tabindex: '0', 'aria-label': `Открыть «${label}»`, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNext(); } } } : {}),
    },
    t.cards[i] ? faceEl(t.cards[i].arc, '', t.cards[i].rev) : slotPicked(t, i) ? backEl(i === now && reader() ? 'is-glow' : '') : h('div', { class: 'tr-slot' }),
    h('small', {}, label))));
    fan.el.hidden = !picking();
    hint.hidden = !picking();
    if (picking()) fan.paint();
    // Тлумачення лише вибраної карти (за замовчуванням — останньої відкритої); інші — тапом по карті, щоб усе влізло в екран
    const c = t.cards[full];
    reads.replaceChildren(...(c ? [h('div', { class: 'tr-read' },
      h('small', {}, `${places[full]} · ${arcName(c.arc)}${c.rev ? ' · перевёрнутая' : ''}`), h('p', { class: c.text.length > 130 ? 'is-long' : null }, c.text))] : []));
    act.replaceChildren(...actions());
  }
  function actions() {
    const k = t.cards.length;
    if (picking()) return [take];
    if (each) return eachActions(k);
    if (reader() && k < t.n) return [h('button', { type: 'button', class: 'btn btn-primary', disabled: busy, onclick: openNext }, `🔮 Открыть «${places[k]}»`)];
    if (reader() && !t.react) {
      return [h('p', { class: 'tr-ask' }, 'Что скажешь картам?'),
        h('div', { class: 'tr-reacts' }, ...Object.entries(REACT).map(([r, text]) => h('button', { type: 'button', class: 'btn tr-react', disabled: busy, onclick: () => react(r) }, text)))];
    }
    if (reader()) {
      return [h('p', { class: 'tr-said' }, `Твой ответ: ${REACT[t.react]}`),
        h('div', { class: 'tr-reacts' },
          h('button', { type: 'button', class: 'btn', onclick: () => { sh.close(); openTarot(); } }, '🔮 Ответный расклад'),
          h('button', { type: 'button', class: 'btn btn-primary', onclick: () => sh.close() }, 'Закрыть'))];
    }
    // Той, хто гадає: стан і «Закрыть»
    const note = t.react ? `${She()} ${did('ответил')}: ${REACT[t.react]}`
      : k === t.n ? `${She()} ${did('открыл')} все карты — ждём ответа`
        : t.taken.length < t.n ? (t.taken.length ? `⏳ ${She()} тянет карты: ${t.taken.length} из ${t.n}` : `⏳ Ждём, когда ${partner()} вытянет ${cardsWord(t.n)}`)
          : `⏳ ${She()} открывает карты: ${k} из ${t.n}`;
    return [h('p', { class: 'tr-said' }, note), h('button', { type: 'button', class: 'btn btn-primary', onclick: () => sh.close() }, 'Закрыть')];
  }
  // «Друг другу»: чекаємо другого, потім відповідають обоє
  function eachActions(k) {
    const close = h('button', { type: 'button', class: 'btn btn-primary', onclick: () => sh.close() }, 'Закрыть');
    if (k < t.n) return [h('p', { class: 'tr-said' }, `⏳ Твоя карта для ${ofThem()} на столе. Ждём, когда ${partner()} вытянет карту для тебя`), close];
    const mine = myReact(t);
    const their = theirReact(t);
    if (!mine) {
      return [h('p', { class: 'tr-ask' }, 'Что скажешь картам?'),
        h('div', { class: 'tr-reacts' }, ...Object.entries(REACT).map(([r, text]) => h('button', { type: 'button', class: 'btn tr-react', disabled: busy, onclick: () => react(r) }, text)))];
    }
    return [h('p', { class: 'tr-said' }, `Твой ответ: ${REACT[mine]}${their ? ` · ${She()}: ${REACT[their]}` : ''}`), close];
  }
  async function call(path, body) {
    busy = true; act.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const r = await send(`tarot/${path}`, 'POST', { id: t.id, ...body });
      Object.assign(t, r.tarot);
      onChange(r.tarot);
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      return true;
    } catch (e) {
      toast(e?.status === 409 ? 'Карты уже разложены иначе — открой заново' : 'Нет связи — попробуй ещё раз');
      return false;
    } finally { busy = false; }
  }
  async function pick(i) {
    if (busy || i < 0 || !picking()) return;
    const from = fan.card(i);
    const to = slots()[each ? mySlot(t) : t.taken.length];
    // Карта летить з віяла на своє місце
    if (from && to) {
      const a = from.getBoundingClientRect(); const b = to.getBoundingClientRect();
      play(from, [{ translate: '0 -16px' }, { translate: `${b.left - a.left}px ${b.top - a.top}px`, scale: String(b.width / a.width), opacity: 0.4 }], { duration: 320, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
    sfx('tock');
    if (await call('pick', { i })) { paint(); if (each && t.cards.length === t.n) burst(spreadEl, '✨', 8); } else fan.paint();
  }
  async function openNext() {
    if (busy) return;
    const k = t.cards.length;
    const back = slots()[k];
    const flip = play(back, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: 220, easing: 'ease-in' });
    const ok = await call('open', {});
    focus = -1;
    await flip?.finished.catch(() => {});
    paint();
    if (!ok) return;
    const face = slots()[k];
    if (!(await reveal(face, t.cards[k].arc, t.cards[k].rev))) {
      play(face, [{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0)' }], { duration: 260, easing: 'ease-out' });
      sfx('spin');
      navigator.vibrate?.(12);
    }
    if (t.cards.length === t.n && sh.body.isConnected) burst(spreadEl, '✨', 8);
  }
  // Відкрита карта виринає зі свого місця крупно посеред екрана, трохи стоїть (тап — далі) і лягає назад.
  // false — без анімації (зменшений рух)
  async function reveal(slot, arc, rev = false) {
    if (reduceMotion || !slot) return false;
    const r = slot.getBoundingClientRect();
    const w = Math.round(Math.min(240, innerWidth * 0.66, (innerHeight - 120) * 0.6));
    const card = faceEl(arc, 'tr-big', rev);
    card.style.width = `${w}px`;
    card.style.borderRadius = `${Math.round(w * 0.1)}px`;
    let skip;
    const skipped = new Promise((ok) => { skip = ok; });
    const dim = h('div', { class: 'tr-stage-dim' });
    stage = h('div', { class: 'tr-stage', 'aria-hidden': 'true', onclick: () => skip() }, dim, card);
    document.body.append(stage);
    const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    await Promise.race([card.querySelector('img')?.decode().catch(() => {}), wait(600)]);
    if (!stage) return true;
    const c = card.getBoundingClientRect();
    const small = `translate(${r.left + r.width / 2 - (c.left + c.width / 2)}px, ${r.top + r.height / 2 - (c.top + c.height / 2)}px) scale(${r.width / c.width})`;
    slot.style.visibility = 'hidden';
    play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, fill: 'forwards' });
    const grow = play(card, [{ transform: `${small} rotateY(-90deg)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
    setTimeout(() => { sfx('spin'); navigator.vibrate?.(12); }, 180);
    await grow?.finished.catch(() => {});
    await Promise.race([skipped, wait(1700)]);
    if (!stage) return true;
    play(dim, [{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: 'forwards' });
    await play(card, [{ transform: 'none' }, { transform: small }], { duration: 420, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' })?.finished.catch(() => {});
    slot.style.visibility = '';
    stage?.remove();
    stage = null;
    return true;
  }
  async function react(r) {
    if (busy) return;
    if (await call('react', { r })) { paint(); burst(act, r === 'wow' ? '🙈' : r === 'maybe' ? '😏' : '🔮', 10); }
  }
  paint();
}
