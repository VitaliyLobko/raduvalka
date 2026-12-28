// «🍿 Смотрим вместе»: фільм — на телевізорі в кожного свій, а тут спільний відлік, час, смайлики, пауза й титри.
// Сеанс один на двох, лежить на сервері (filmRoute у worker.js): питаємо раз на 1–2 с, час рахуємо за годинником сервера.
// Відеорозмова — віконцем «Звонилки» поверх: праворуч унизу лишаємо йому місце
import { h, toast, cap, reduceMotion } from './ui.js';
import { DATA, who } from './data.js';
import { get, send } from './api.js';
import { sfx } from './sound.js';
import { burst } from './fx.js';
import { ask } from './ask.js';
import { loadPlans, filmPlans, donePlans } from './plans.js';

const RX = ['😂', '😱', '🥹', '❤️', '🍿'];
const WHY = { tea: ['☕', 'За чаем'], minute: ['🚻', 'Минутку'], busy: ['📞', 'Отвлекли'], talk: ['💬', 'Обсудим'] };
const DIM_MS = 25e3;
const she = () => who().partner === 'она';
const They = () => cap(who().partner);
const Ready = (mine) => ((mine ? DATA.side === 'vona' : she()) ? 'готова' : 'готов');
const btn = (text, onclick, cls = '', attrs = {}) => h('button', { type: 'button', class: `film-btn ${cls}`.trim(), onclick, ...attrs }, text);
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const gap = (ms) => {
  const s = Math.round(Math.abs(ms) / 1000);
  return [s >= 60 ? `${Math.floor(s / 60)} мин` : '', s % 60 || s < 60 ? `${s % 60} с` : ''].filter(Boolean).join(' ');
};
export const lengthText = (ms) => {
  const min = Math.max(1, Math.round(ms / 60e3));
  return [min >= 60 ? `${Math.floor(min / 60)} ч` : '', min % 60 ? `${min % 60} мин` : ''].filter(Boolean).join(' ');
};
const httpUrl = (s) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
// «Поделиться» в кінотеатрах дає «Смотрите „Один дома“ … https://…» — розбираємо на назву й посилання
export function parseShare(text) {
  const raw = String(text || '');
  const m = /https?:\/\/[^\s<>"«»]+/.exec(raw);
  const rest = (m ? raw.replace(m[0], ' ') : raw).replace(/\s+/g, ' ').trim();
  const quoted = /[«"„“]([^»"”“]{2,80})[»"”“]/.exec(rest);
  return { link: m ? httpUrl(m[0].replace(/[).,;!]+$/, '')) : null, title: (quoted ? quoted[1] : rest).slice(0, 80) };
}

let ui = null;

// ── Плашка «сеанс іде» поверх Радовалки (js/live.js питає пульс); закрита — не вертається до нового стану
let hidden = '';
export function filmPill(film) {
  const old = document.getElementById('film-pill');
  const key = film ? `${film.id}:${film.state === 'lobby' ? 'lobby' : 'on'}` : '';
  if (!film || ui || key === hidden || document.querySelector('.lock, .welcome, .recap') || document.body.classList.contains('is-calling')) { old?.remove(); return; }
  if (old?.dataset.key === key) return;
  old?.remove();
  const text = film.state === 'lobby' && !film.mine ? `${They()} зовёт смотреть «${film.title}»` : `«${film.title}» — ${film.state === 'lobby' ? 'собираетесь' : 'вы смотрите'}`;
  document.body.append(h('div', { id: 'film-pill', class: 'film-pill', role: 'status', 'data-key': key },
    h('i', { 'aria-hidden': 'true' }, '🍿'), h('span', {}, text),
    h('button', { type: 'button', class: 'clk-go', onclick: () => openFilm() }, film.state === 'lobby' && !film.mine ? 'Иду!' : 'Открыть'),
    h('button', { type: 'button', class: 'clk-no', 'aria-label': 'Скрыть', onclick: () => { hidden = key; document.getElementById('film-pill')?.remove(); } }, '✕')));
}

// «Играть вместе» у «Звонилке»: сеанс іде — одразу він, а не список ігор
export async function resumeFilm() {
  const { film } = await get('film');
  if (!film || film.state === 'end') return false;
  openFilm();
  return true;
}

export function openFilm({ plan = null } = {}) {
  if (ui) return;
  document.getElementById('film-pill')?.remove();
  let film = null;
  let talk = false;
  let known = false;
  let rx = [];
  let best = { rtt: Infinity, off: 0, at: 0 };
  let shown = '';
  let poll = 0;
  let asking = false;
  let fails = 0;
  let touched = Date.now();
  let lock = null;
  let count = 0;
  let mode = '';
  let delta = 0;
  let starting = !!plan;
  let shiftSeen = 0;
  const draft = { title: plan?.title || '', link: '', plan: plan?.id || null };

  const now = () => Date.now() + best.off;
  const pos = () => film.base + (film.state === 'run' ? Math.max(0, now() - film.start) : 0);

  const body = h('div', { class: 'film-body' });
  const sky = h('div', { class: 'film-sky', 'aria-hidden': 'true' });
  const box = h('div', { class: 'film', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Смотрим вместе' },
    h('button', { type: 'button', class: 'sheet-close film-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕'), body, sky);

  // ── Мережа
  function take(r, sent, gen) {
    const t = Date.now();
    const rtt = t - sent;
    // Годинник — з найшвидшої відповіді; за 5 хв міряємо наново
    if (rtt <= best.rtt || t - best.at > 300e3) best = { rtt, off: r.now + rtt / 2 - t, at: t };
    talk = r.talk;
    known = true;
    fails = 0;
    const was = film;
    const same = was && r.film?.id === was.id;
    if (!same) { rx = []; mode = ''; shiftSeen = r.film?.shift?.at || 0; }
    film = r.film;
    if (film) {
      const at = film.rxn - film.rx.length;
      const add = film.rx.slice(Math.max(0, rx.length - at));
      // Відповідь на давніше питання могла прийти пізніше — своє вже домалювали
      if (at <= rx.length) { rx.push(...add); if (same) for (const [mine, e] of add) if (!mine) fly(e, false); }
      // Титри минулого фільму не збивають форму нового
      if (film.state !== 'end') starting = false;
      if (film.shift && film.shift.at !== shiftSeen) {
        shiftSeen = film.shift.at;
        if (!film.shift.mine) toast(`${They()} ${she() ? 'сдвинула' : 'сдвинул'} время на ${gap(film.shift.d)}: сверься с телевизором`, null, 7000);
      }
      if (was && film.state !== was.state) { wake(); if (film.state === 'pause' && !film.pause?.mine) { sfx('chime'); navigator.vibrate?.([60, 60, 60]); } }
    } else if (was) toast('Сеанс отменён');
    paint();
    return gen;
  }
  let gen = 0;
  async function act(name, data = {}) {
    gen += 1;
    const sent = Date.now();
    const path = name ? `film/${name}` : 'film';
    try {
      const r = await send(path, 'POST', { id: film?.id, rxn: rx.length, ...data }, { timeout: 12e3 });
      if (ui === box) take(r, sent);
      return r;
    } catch (e) {
      if (ui !== box) return null;
      if (e?.status === 409) { ask1(); return null; }
      toast('Не дошло — нет связи');
      return null;
    }
  }
  async function ask1() {
    if (asking || ui !== box) return;
    asking = true;
    const mine = gen;
    const sent = Date.now();
    try {
      const r = await get(`film?rxn=${rx.length}`);
      // Поки питали, щось натиснули — відповідь застаріла
      if (ui === box && mine === gen) take(r, sent);
    } catch { fails += 1; if (ui === box && fails === 3) paint(); }
    asking = false;
    plan1();
  }
  const pace = () => (!film ? 3000 : film.state === 'end' ? 4000 : film.state === 'run' && film.start < now() ? 1600 : 1000);
  function plan1() {
    clearTimeout(poll);
    if (ui === box && !document.hidden) poll = setTimeout(ask1, Math.min(8000, pace() * (1 + fails)));
  }

  // ── Екран не гасне (сам лише притухає), поки йде сеанс
  const awake = async () => {
    if (lock || document.hidden || ui !== box) return;
    try { const l = await navigator.wakeLock.request('screen'); if (ui !== box) l.release(); else { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } } catch { /* старий браузер чи заряд на нулі */ }
  };
  const onSee = () => { if (!document.hidden) { wake(); awake(); ask1(); } };
  function wake() { touched = Date.now(); box.classList.remove('is-dim'); }
  // Перший дотик до притухлого екрана лише вмикає його — кнопку під пальцем не тиснемо
  const onTouch = (e) => {
    if (box.classList.contains('is-dim')) { e.preventDefault(); e.stopPropagation(); eat = Date.now() + 600; }
    wake();
  };
  let eat = 0;
  const onClick = (e) => { if (Date.now() < eat) { eat = 0; e.preventDefault(); e.stopPropagation(); } };

  // ── Десять разів на секунду (текст — лише коли змінився): час, відлік, притухання
  function tick() {
    if (ui !== box) return;
    if (!film) return;
    const t = box.querySelector('.film-time');
    if (t) { const text = clock(pos() + (mode === 'shift' ? delta : 0)); if (t.textContent !== text) t.textContent = text; }
    const left = film.state === 'run' ? film.start - now() : 0;
    const n = left > 0 ? Math.ceil(left / 1000) : 0;
    if (n !== count) {
      count = n;
      const big = box.querySelector('.film-count');
      if (big) { big.textContent = n > 3 ? '…' : String(n); if (n <= 3 && !reduceMotion) big.animate([{ transform: 'scale(1.35)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], 350); }
      if (n > 0 && n <= 3) { sfx('note'); navigator.vibrate?.(40); }
      if (!n && film.state === 'run') { sfx('chime'); navigator.vibrate?.(160); go = Date.now() + 1500; paint(); setTimeout(paint, 1550); }
    }
    if (film.state === 'run' && !n && !mode && Date.now() - touched > DIM_MS) box.classList.add('is-dim');
  }
  let go = 0;

  // Смайлик злітає над місцем віконця розмови
  function fly(e, mine) {
    if (sky.childElementCount > 14) return;
    const el = h('span', { class: mine ? 'is-mine' : '' }, e);
    sky.append(el);
    const x = Math.random() * 50 - 25;
    const a = el.animate(reduceMotion ? [{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }]
      : [{ transform: 'translate(0, 20px) scale(.5)', opacity: 0 }, { transform: `translate(${x}px, -60px) scale(1.15)`, opacity: 1, offset: 0.25 }, { transform: `translate(${-x}px, -46vh) scale(.9)`, opacity: 0 }],
      { duration: 2600, easing: 'ease-out' });
    a.onfinish = () => el.remove();
  }
  let last = 0;
  function react(e) {
    if (Date.now() - last < 350) return;
    last = Date.now();
    fly(e, true);
    act('rx', { e });
  }

  // ── Екрани
  const state = (mine, text, cls = '') => h('div', { class: `film-st ${cls}` }, h('small', {}, mine ? 'Ты' : They()), h('b', {}, text));
  const two = (a, b) => h('div', { class: 'film-two', 'aria-live': 'polite' }, a, b);
  const tip = (title, text) => h('div', { class: 'film-tip' }, h('b', {}, title), text);

  function startView() {
    const title = h('input', { class: 'film-field', type: 'text', maxlength: 80, placeholder: 'Название фильма', 'aria-label': 'Название фильма', autocomplete: 'off' });
    const link = h('input', { class: 'film-field', type: 'text', maxlength: 2000, inputmode: 'url', placeholder: 'Ссылка, если есть', 'aria-label': 'Ссылка на фильм', autocomplete: 'off' });
    title.value = draft.title;
    link.value = draft.link;
    const share = (field) => () => {
      const got = parseShare(field.value);
      if (got.link) {
        link.value = got.link;
        if (field === title || !title.value.trim()) title.value = got.title;
      }
      draft.title = title.value;
      draft.link = link.value;
    };
    title.addEventListener('input', share(title));
    link.addEventListener('input', share(link));
    const goBtn = btn('Позвать 🍿', async () => {
      const name = title.value.trim();
      const url = link.value.trim();
      if (!name) { title.focus(); toast('Как называется фильм?'); return; }
      if (url && !httpUrl(url)) { link.focus(); toast('Ссылка должна начинаться с https://'); return; }
      goBtn.disabled = true;
      const r = await act('', { title: name, link: url || null, plan: draft.plan });
      if (r?.film && !r.film.mine) toast(`${They()} уже ${she() ? 'позвала' : 'позвал'} — ты в том же сеансе`);
      if (!r) goBtn.disabled = false;
    });
    const plans = filmPlans().slice(0, 3);
    return [h('h2', {}, 'Смотрим вместе 🍿'), h('p', { class: 'film-sub' }, 'Фильм — на телевизоре или ноутбуке у каждого, а здесь общий отсчёт, время и смайлики'),
      title, link, h('p', { class: 'film-note' }, 'Можно вставить всё, что даёт «Поделиться» в кинотеатре: название и ссылка разберутся сами'),
      plans.length ? h('div', { class: 'film-chips' }, ...plans.map((p) => h('button', { type: 'button', onclick: () => { title.value = p.title; draft.title = p.title; draft.plan = p.id; title.focus(); } }, `🎟 ${p.title}`))) : null,
      goBtn];
  }

  function linkRow() {
    const url = httpUrl(film.link);
    const edit = h('button', { type: 'button', onclick: () => { mode = 'link'; paint(); box.querySelector('.film-field')?.focus(); } }, url ? '✎ Другая' : '🔗 Добавить ссылку на фильм');
    if (!url) return h('div', { class: 'film-links' }, edit);
    const pass = async () => {
      if (navigator.share) { try { await navigator.share({ title: film.title, url }); } catch { /* передумали */ } return; }
      try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { toast('Не скопировалось'); }
    };
    return h('div', { class: 'film-links' }, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, '🔗 Открыть'), h('button', { type: 'button', onclick: pass }, '↗ Переслать'), edit);
  }
  function linkView() {
    const field = h('input', { class: 'film-field', type: 'text', maxlength: 2000, inputmode: 'url', placeholder: 'https://…', 'aria-label': 'Ссылка на фильм', autocomplete: 'off' });
    field.value = httpUrl(film.link) || '';
    const save = async () => {
      const raw = field.value.trim();
      const url = raw ? parseShare(raw).link : null;
      if (raw && !url) { toast('Ссылка должна начинаться с https://'); return; }
      mode = '';
      if (await act('link', { link: url })) toast(url ? 'Ссылка у вас обоих' : 'Ссылка убрана');
    };
    return [h('h2', {}, film.title), h('p', { class: 'film-sub' }, 'Ссылка на фильм — увидите вы оба'), field, btn('Сохранить', save), btn('Назад', () => { mode = ''; paint(); }, 'is-line')];
  }

  function lobbyView() {
    const { me, them } = film.ready;
    return [h('h2', {}, film.title), h('p', { class: 'film-sub' }, 'Открой фильм на телевизоре и поставь на начало'), linkRow(),
      two(state(true, me ? `${Ready(true)} ✓` : 'ищешь фильм…', me ? 'is-ok' : ''), state(false, them ? `${Ready(false)} ✓` : film.here ? 'ищет фильм…' : `ещё не ${she() ? 'пришла' : 'пришёл'}`, them ? 'is-ok' : '')),
      tip('🎧 Чтобы не слышать фильм дважды', 'Надень наушники или выключи микрофон в окошке звонка'),
      h('div', { class: 'film-low' },
        me ? h('p', { class: 'film-note' }, `Жмёт ${who().partner} — и пойдёт отсчёт`) : null,
        btn(me ? 'Ещё не всё' : `Я ${Ready(true)} ✓`, () => act('ready', { on: !me }), me ? 'is-line' : ''),
        talk ? null : btn('📹 Видеозвонок', () => import('./call.js').then((m) => m.startCall({ voice: false })), 'is-line'),
        h('button', { type: 'button', class: 'film-link', onclick: cancel }, 'Отменить сеанс'))];
  }
  const cancel = async () => { if (await ask({ title: 'Отменить сеанс?', yes: 'Отменить', no: 'Остаёмся' })) act('end'); };
  const finish = async () => { if (await ask({ title: 'Фильм закончился?', text: 'Время остановится у вас обоих, и пойдут титры', yes: 'Да, титры', no: 'Ещё смотрим', danger: false })) act('end'); };

  function countView() {
    return [h('h2', {}, film.title), h('p', { class: 'film-sub' }, film.base ? `Палец на «играть». Начнёте с ${clock(film.base)}` : 'Палец на «играть» в фильме'),
      h('div', { class: 'film-count', 'aria-live': 'assertive' }, count > 3 || !count ? '…' : String(count)), h('p', { class: 'film-big' }, 'На «Поехали!» жмите оба ▶'),
      h('div', { class: 'film-low' }, btn('Стоп, подожди', () => act('pause'), 'is-line'))];
  }

  function runView() {
    if (Date.now() < go) return [h('h2', {}, film.title), h('div', { class: 'film-count is-go' }, 'Поехали!'), h('p', { class: 'film-big' }, 'Жми ▶')];
    return [h('h2', {}, film.title), h('div', { class: 'film-time' }, clock(pos())), h('p', { class: 'film-sub' }, h('span', {}, 'столько должно быть на телевизоре'), h('span', { class: 'film-wake' }, 'Коснись — вернутся кнопки')),
      two(state(true, 'смотришь ▶', 'is-ok'), state(false, film.here ? 'смотрит ▶' : 'экран погашен', film.here ? 'is-ok' : '')),
      h('div', { class: 'film-low' }, h('div', { class: 'film-rx' }, ...RX.map((e) => h('button', { type: 'button', 'aria-label': `Отправить ${e}`, onclick: () => react(e) }, e))),
        btn('⏸ Пауза', () => act('pause')), btn('Другое время', () => { mode = 'shift'; delta = 0; paint(); }, 'is-line'),
        h('button', { type: 'button', class: 'film-link', onclick: finish }, 'Фильм закончился'))];
  }

  function pauseView() {
    const { me, them } = film.ready;
    const { mine, why } = film.pause || {};
    const reason = why && WHY[why];
    return [h('h2', {}, film.title), h('div', { class: 'film-time is-pause' }, clock(pos())), h('p', { class: 'film-sub' }, 'на этой минуте фильм должен стоять'),
      two(state(true, me ? `${Ready(true)} ✓` : mine ? 'на паузе ⏸' : 'поставь ⏸', me ? 'is-ok' : mine ? '' : 'is-hot'), state(false, them ? `${Ready(false)} ✓` : mine ? 'ставит паузу ⏸' : 'на паузе ⏸', them ? 'is-ok' : '')),
      mine ? h('div', { class: 'film-chips' }, ...Object.entries(WHY).map(([k, [e, text]]) => h('button', { type: 'button', 'aria-pressed': String(k === why), onclick: () => act('pause', { why: k }) }, `${e} ${text}`)))
        : tip(reason ? `${reason[0]} «${reason[1]}»` : `⏸ ${They()} ${she() ? 'нажала' : 'нажал'} «Пауза»`, 'Когда готовы оба, снова пойдёт отсчёт'),
      h('div', { class: 'film-low' },
        btn(me ? 'Подожди, не готов'.replace('готов', Ready(true)) : mine ? `Я ${Ready(true)}, дальше ▶` : 'Я на паузе ✓', () => act('ready', { on: !me }), me ? 'is-line' : ''),
        btn('Другое время', () => { mode = 'shift'; delta = 0; paint(); }, 'is-line'),
        h('button', { type: 'button', class: 'film-link', onclick: finish }, 'Фильм закончился'))];
  }

  function shiftView() {
    const say = h('p', { class: 'film-sub', 'aria-live': 'polite' });
    const both = btn('Сдвинуть время у обоих', () => { const d = delta; mode = ''; delta = 0; act('shift', { d }); });
    const show = () => {
      delta = Math.max(-pos(), delta);
      say.textContent = !delta ? 'Сделай, как на твоём телевизоре' : delta < 0 ? `Ты отстаёшь на ${gap(delta)}. Перемотай вперёд или сдвинь время у обоих` : `Ты впереди на ${gap(delta)}. Перемотай назад или сдвинь время у обоих`;
      both.disabled = !delta;
      tick();
    };
    const step = (s, text) => h('button', { type: 'button', onclick: () => { delta += s * 1000; show(); } }, text);
    const out = [h('h2', {}, 'Сколько у тебя?'), h('div', { class: 'film-time' }, clock(pos() + delta)), say,
      h('div', { class: 'film-steps' }, step(-60, '−1 мин'), step(-10, '−10 с'), step(-1, '−1 с'), step(60, '+1 мин'), step(10, '+10 с'), step(1, '+1 с')),
      h('div', { class: 'film-low' }, both, btn('Перемотаю сам'.replace('сам', DATA.side === 'vona' ? 'сама' : 'сам'), () => { mode = ''; delta = 0; paint(); }, 'is-line'))];
    setTimeout(show);
    return out;
  }

  // Титри: смайлики поруч у часі — один рядок
  function moments() {
    const out = [];
    for (const [mine, e, p] of rx) {
      const cur = out.at(-1);
      if (cur && p - cur.p <= 20 && p >= cur.p) { (mine ? cur.me : cur.them).push(e); cur.n += 1; } else out.push({ p, n: 1, me: mine ? [e] : [], them: mine ? [] : [e] });
    }
    const both = (x) => (x.me.length && x.them.length ? 1 : 0);
    return out.sort((a, b) => both(b) - both(a) || b.n - a.n).slice(0, 4).sort((a, b) => a.p - b.p);
  }
  const uniq = (l) => [...new Set(l)].slice(0, 3).join('');
  function momentText({ me, them }) {
    if (me.length && them.length) return uniq(me) === uniq(them) ? `${uniq(me)} оба сразу` : `ты ${uniq(me)}, ${who().partner} ${uniq(them)}`;
    return me.length ? `ты ${uniq(me)}` : `${who().partner} ${uniq(them)}`;
  }
  let naming = false;
  async function toAlbum(e) {
    if (naming) return;
    naming = true;
    e.currentTarget.disabled = true;
    const r = await act('ticket');
    if (r?.film?.ticket) {
      try {
        await loadPlans();
        const p = donePlans().find((x) => x.id === r.film.ticket);
        const m = await import('./album.js');
        close();
        if (p) m.openTicket(p, { tear: !p.mem?.mine }); else m.openAlbum();
      } catch { toast('Билет в альбоме 🎞'); }
    }
    naming = false;
    shown = '';
    if (ui === box) paint();
  }
  function endView() {
    const { me, them, wrote } = film.stars;
    const list = moments();
    const open = !!(me && them);
    const row = h('div', { class: 'film-stars', role: 'group', 'aria-label': 'Твоя оценка' }, ...[1, 2, 3, 4, 5].map((n) => h('button', {
      type: 'button', class: n <= me ? 'is-on' : '', disabled: open, 'aria-label': `${n} из 5`, 'aria-pressed': String(n === me), onclick: () => { sfx('note'); act('stars', { n }); } }, '★')));
    const verdict = open ? (me === them ? `Оба по ${me} ★ 💞` : `Ты ${me} ★, ${who().partner} ${them} ★`)
      : me ? `Откроется, когда оценит ${who().partner} 🔒` : wrote ? `${They()} уже ${she() ? 'решила' : 'решил'} 🔒 А ты?` : 'Сколько звёзд?';
    return [h('h2', {}, 'Титры 🎬'), h('p', { class: 'film-sub' }, `«${film.title}» · ${lengthText(film.base)} рядом`),
      list.length ? h('ul', { class: 'film-list' }, ...list.map((x) => h('li', {}, h('b', {}, clock(x.p * 1000)), ` ${momentText(x)}`))) : h('p', { class: 'film-note' }, 'Смотрели молча. Тоже хорошо'),
      h('p', { class: 'film-big' }, verdict), row,
      h('div', { class: 'film-low' }, btn(film.ticket ? '🎞 Билет в альбоме' : '🎟 Билет — в альбом', toAlbum), btn('Другой фильм', () => { starting = true; draft.title = ''; draft.link = ''; draft.plan = null; paint(); }, 'is-line'))];
  }

  let revealed = false;
  function paint() {
    if (ui !== box) return;
    const counting = film?.state === 'run' && film.start > now();
    const view = !known ? 'wait' : !film || starting ? 'start' : mode === 'link' && film.state === 'lobby' ? 'link' : mode === 'shift' && ['run', 'pause'].includes(film.state) ? 'shift' : counting ? 'count' : film.state;
    const sig = JSON.stringify(['start', 'link', 'shift'].includes(view) ? [view] : [view, talk, fails > 2, [film?.title, film?.link, film?.ready, film?.here, film?.pause, film?.stars, film?.ticket, film?.base, view === 'end' ? rx.length : 0, Date.now() < go]]);
    if (sig === shown) return;
    shown = sig;
    box.dataset.view = view;
    // Перемальовка не забирає фокус із клавіатури: повертаємо на ту саму за рахунком кнопку
    const at = [...body.querySelectorAll('button, a')].indexOf(document.activeElement);
    box.classList.toggle('is-talk', talk);
    const views = { wait: () => [h('p', { class: 'film-big' }, 'Гашу свет…')], start: startView, link: linkView, shift: shiftView, count: countView, lobby: lobbyView, run: runView, pause: pauseView, end: endView };
    body.replaceChildren(...views[view]().filter(Boolean), ...(fails > 2 ? [h('p', { class: 'film-off', role: 'status' }, 'Нет связи. Время идёт дальше')] : []));
    if (at >= 0 && !['start', 'link'].includes(view)) body.querySelectorAll('button, a')[at]?.focus({ preventScroll: true });
    if (view === 'end' && film.stars.me && film.stars.them && !revealed) { revealed = true; sfx('match'); burst(body.querySelector('.film-stars'), '⭐', 10); }
    if (view !== 'end') revealed = false;
  }

  function close() {
    if (ui !== box) return;
    ui = null;
    clearTimeout(poll);
    clearInterval(timer);
    lock?.release().catch(() => {});
    lock = null;
    document.removeEventListener('visibilitychange', onSee);
    document.removeEventListener('keydown', onKey);
    box.remove();
  }
  const onKey = (e) => {
    wake();
    if (e.key !== 'Escape' || [...document.querySelectorAll('[role="dialog"]')].pop() !== box) return;
    if (mode) { mode = ''; delta = 0; paint(); } else close();
  };
  ui = box;
  document.body.append(box);
  document.addEventListener('visibilitychange', onSee);
  document.addEventListener('keydown', onKey);
  box.addEventListener('pointerdown', onTouch, true);
  box.addEventListener('click', onClick, true);
  const timer = setInterval(tick, 100);
  paint();
  awake();
  // Плани — для підказок на старті
  loadPlans().catch(() => {}).then(() => { if (ui === box && box.dataset.view === 'start' && !draft.title && !draft.link) { shown = ''; paint(); } });
  ask1();
}
