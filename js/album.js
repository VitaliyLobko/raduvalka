// «🎞 Наши билеты»: памʼять про зроблені плани. «Сделали ✓» рве квиток навпіл: кожен пише на своїй половинці,
// чужу видно, коли написали обоє (сервер: planMem). Тут альбом (openAlbum) і один квиток (openTicket)
import { h, toast, cap, dayMonth, reduceMotion } from './ui.js';
import { who } from './data.js';
import { get } from './api.js';
import { burst } from './fx.js';
import { sfx } from './sound.js';
import { openBlob } from './seal.js';
import { ask } from './ask.js';
import { prepare, prepareError, sendError, toBase64 } from './memes.js';
import { catOf, donePlans, saveMem, backToPlans } from './plans.js';

const MAX_SIDE = 1080;
const THUMB = 320;
const TEXT_MAX = 200;
const she = () => who().partner === 'она';
const They = () => cap(who().partner);
const word = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many);
const label = (p) => [p.mem?.no ? `№ ${p.mem.no}` : '', p.mem?.day ? dayMonth(p.mem.day) : ''].filter(Boolean).join(' · ') || 'из первых планов';
// Квиток із «Смотрим вместе»: скільки дивились, оцінки й чим реагували
const glyphOf = (p) => (p.mem?.film ? '🍿' : catOf(p.cat)[1]);
const filmLen = (min) => [min >= 60 ? `${Math.floor(min / 60)} ч` : '', min % 60 || !min ? `${Math.max(1, min % 60)} мин` : ''].filter(Boolean).join(' ');
function filmLine(f, p) {
  const { me, them, wrote } = f.stars;
  const marks = me && them ? `ты ${me} ★ · ${who().partner} ${them} ★` : me ? `ты ${me} ★${wrote ? '' : ` · ${who().partner} ещё думает`}` : '';
  const rx = Object.entries(f.rx).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, n]) => `${e} ${n}`).join('  ');
  return h('p', { class: 'tk2-film' }, f.title && f.title !== p.title ? h('span', {}, `«${f.title}»`) : null, h('b', {}, `🎬 ${filmLen(f.min)}${marks ? ` · ${marks}` : ''}`), rx ? h('span', {}, rx) : null);
}
const isGold = (p) => !!p.mem?.no && p.mem.no % 10 === 0;

// Фото: версія в адресі — раз завантажене лишається в кеші браузера; розшифроване — лише в памʼяті
const photos = new Map();
function photoUrl(p, small) {
  const key = `${p.id}:${p.mem.img}:${small}`;
  if (!photos.has(key)) {
    const job = (async () => {
      const { type, data } = await get(`plans/${p.id}/photo?v=${p.mem.img}${small ? '&small=1' : ''}`);
      const blob = await openBlob(await (await fetch(`data:${type};base64,${data}`)).blob());
      return URL.createObjectURL(blob);
    })();
    photos.set(key, job);
    job.catch(() => photos.delete(key));
  }
  return photos.get(key);
}
const seen = new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); e.target.load?.(); }
}, { rootMargin: '300px' });
// Без фото (чи поки вантажиться) — значок плану
function picture(p, cls, small = false) {
  const box = h('div', { class: cls }, h('span', { 'aria-hidden': 'true' }, glyphOf(p)));
  if (p.mem?.img) {
    box.load = () => photoUrl(p, small).then(async (src) => {
      const img = h('img', { src, alt: `Фото: ${p.title}` });
      // Без ключа пари тут шифротекст — не відкриється, лишається значок
      await img.decode();
      box.replaceChildren(img);
    }).catch(() => {});
    seen.observe(box);
  }
  return box;
}

// Вікно на весь екран; repaint кличемо, коли «Планы» дотягнули нове
function screenOf(cls, title, paint) {
  const onKey = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.alb')].pop() === box) close(); };
  const onPlans = () => paint(body);
  const close = () => { document.removeEventListener('keydown', onKey); document.removeEventListener('radovalka:plans', onPlans); box.remove(); };
  const body = h('div', { class: 'alb-body' });
  const box = h('div', { class: `alb ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('button', { type: 'button', class: 'sheet-close alb-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕'), body);
  document.addEventListener('keydown', onKey);
  document.addEventListener('radovalka:plans', onPlans);
  document.body.append(box);
  paint(body);
  return { box, close };
}

function albumRow(p, i) {
  const m = p.mem;
  const line = (name, text) => h('span', { class: 'alb-line' }, h('u', {}, `${name}: `), text);
  const lines = m?.open && (m.mine || m.theirs) ? [m.mine ? line('Ты', m.mine) : null, m.theirs ? line(They(), m.theirs) : null]
    : [h('span', { class: 'alb-line is-wait' }, m?.mine ? `🔒 Ждём ${she() ? 'её' : 'его'} половинку` : m?.wrote ? `✍️ ${They()} уже ${she() ? 'написала' : 'написал'}. А ты?` : '✍️ Записать, чем запомнилось')];
  return h('li', {}, h('button', { type: 'button', class: `alb-row${isGold(p) ? ' is-gold' : ''}`, style: `rotate: ${[-0.8, 0.7, -0.4, 0.9][i % 4]}deg`, onclick: () => openTicket(p) },
    picture(p, 'alb-thumb', true),
    h('span', { class: 'alb-info' }, h('small', {}, label(p)), h('b', {}, p.title), ...lines.filter(Boolean))));
}

export function openAlbum() {
  if (document.querySelector('.alb.is-album')) return;
  let shown = '';
  screenOf('is-album', 'Наши билеты', (body) => {
    const list = donePlans().sort((a, b) => (b.mem?.no || 0) - (a.mem?.no || 0) || (b.matched || 0) - (a.matched || 0));
    const sig = JSON.stringify(list);
    if (sig === shown) return;
    shown = sig;
    const n = list.length;
    body.replaceChildren(...[
      h('h2', {}, 'Наши билеты'),
      h('p', { class: 'alb-sub' }, n ? `${n} ${word(n, 'план, который случился', 'плана, которые случились', 'планов, которые случились')}` : 'Здесь будут планы, которые случились'),
      n > 2 ? h('button', { type: 'button', class: 'alb-btn is-line', onclick: () => { sfx('note'); openTicket(list[Math.floor(Math.random() * n)]); } }, '🎲 Достать билет наугад') : null,
      h('ul', { class: 'alb-list' }, ...list.map(albumRow)),
    ].filter(Boolean));
  });
}

const half = (cls, name, ...body) => h('div', { class: `tk2-half ${cls}` }, h('small', {}, name), ...body);

// Квиток рветься: дві половинки роз'їжджаються; далі — своя половинка для запису
function tearStage(p, next, later) {
  const piece = (cls, ...body) => h('div', { class: `tear-piece ${cls}` }, ...body);
  const a = piece('is-l', h('small', {}, label(p)), h('b', {}, p.title), h('small', {}, 'половинка твоя'));
  const b = piece('is-r', h('small', {}, `№ ${p.mem.no}`), h('span', { 'aria-hidden': 'true' }, glyphOf(p)), h('small', {}, `половинка ${she() ? 'её' : 'его'}`));
  if (!reduceMotion) {
    const go = { duration: 900, delay: 350, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'backwards' };
    a.animate([{ transform: 'none' }, { transform: 'translate(-5px, 6px) rotate(-7deg)' }], go);
    b.animate([{ transform: 'none' }, { transform: 'translate(5px, 14px) rotate(7deg)' }], go);
  }
  setTimeout(() => sfx('tear'), reduceMotion ? 0 : 350);
  return [h('h2', {}, 'Было! 🎉'), h('p', { class: 'alb-sub' }, `Половинка тебе, половинка ${she() ? 'ей' : 'ему'}`),
    h('div', { class: `tear${isGold(p) ? ' is-gold' : ''}` }, a, b),
    h('button', { type: 'button', class: 'alb-btn', onclick: next }, 'Записать на своей половинке'),
    h('button', { type: 'button', class: 'alb-btn is-line', onclick: later }, 'Потом')];
}

export function openTicket(first, { tear = false } = {}) {
  let p = first;
  let tearing = tear;
  let busy = false;
  let draft = '';
  let shown = '';
  let wasOpen = !!p.mem?.open;
  let win = null;

  const pickPhoto = () => {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    win.box.append(input);
    input.addEventListener('change', async () => {
      const file = input.files[0];
      input.remove();
      if (!file || busy) return;
      let blob;
      let thumb;
      try { blob = await prepare(file, MAX_SIDE, false); thumb = await prepare(blob, THUMB, false); } catch (e) { toast(prepareError(e)); return; }
      busy = true;
      toast('Фото уходит…');
      try {
        await saveMem(p.id, 'photo', 'PUT', { type: blob.type, data: await toBase64(blob), small: await toBase64(thumb) });
        toast('Фото на билете 📷');
      } catch (e) { toast(sendError(e)); }
      busy = false;
      again();
    });
    input.click();
  };
  const dropPhoto = async () => {
    if (busy || !await ask({ title: 'Убрать фото с билета?', text: 'Оно пропадёт у вас обоих', yes: 'Убрать', no: 'Оставить' })) return;
    busy = true;
    try { await saveMem(p.id, 'photo', 'DELETE'); } catch { toast('Не получилось — нет связи'); }
    busy = false;
    again();
  };
  const save = async (btn) => {
    const text = draft.trim();
    if (!text) { win.box.querySelector('textarea')?.focus(); return; }
    if (busy) return;
    busy = true;
    btn.disabled = true;
    try {
      const mem = await saveMem(p.id, 'mem', 'PUT', { text });
      draft = '';
      if (!mem.open) toast(`Записано. Откроется, когда напишет ${who().partner} 🔒`);
    } catch (e) { toast(e?.status === 409 ? 'Билет уже склеен' : 'Не сохранилось — нет связи'); btn.disabled = false; }
    busy = false;
    again();
  };
  function again() { if (win?.box.isConnected) paint(win.box.querySelector('.alb-body')); }

  function paint(body) {
    p = donePlans().find((x) => x.id === p.id) || p;
    const m = p.mem || {};
    const sig = JSON.stringify([p, tearing]);
    if (sig === shown) return;
    shown = sig;
    if (tearing) {
      body.replaceChildren(...tearStage(p, () => { tearing = false; again(); body.querySelector('textarea')?.focus(); }, () => win.close()));
      return;
    }
    const typing = document.activeElement?.matches?.('.tk2-field');
    const field = m.mine ? null : h('textarea', { class: 'tk2-field', maxlength: TEXT_MAX, rows: 4, placeholder: 'Чем запомнилось?', 'aria-label': 'Чем запомнилось', oninput: (e) => { draft = e.target.value; } });
    if (field) field.value = draft;
    const mine = half('is-l', 'Ты', field || h('p', {}, m.mine));
    const theirs = m.theirs ? half('is-r', They(), h('p', {}, m.theirs))
      : m.wrote ? half('is-r', `${They()} уже ${she() ? 'написала' : 'написал'}`, h('p', { class: 'is-blur', 'aria-hidden': 'true' }, 'Эти слова пока под замком'))
        : half('is-r', They(), h('p', { class: 'is-none' }, m.open && m.mine ? 'так и не дописано' : `ещё не ${she() ? 'написала' : 'написал'}`));
    const halves = h('div', { class: 'tk2-halves' }, mine, theirs);
    const glued = m.open && m.mine && m.theirs;
    const saveBtn = field ? h('button', { type: 'button', class: 'alb-btn', onclick: () => save(saveBtn) }, m.wrote ? 'Склеить билет' : 'Записать') : null;
    body.replaceChildren(...[
      h('h2', {}, p.title),
      h('p', { class: 'alb-sub' }, label(p)),
      h('div', { class: `tk2${isGold(p) ? ' is-gold' : ''}` }, picture(p, 'tk2-pic'), m.day ? h('span', { class: 'tk2-stamp', 'aria-hidden': 'true' }, 'БЫЛО') : null, halves),
      m.film ? filmLine(m.film, p) : null,
      field && m.wrote && !m.open ? h('p', { class: 'alb-sub' }, `${she() ? 'Её' : 'Его'} слова откроются, когда напишешь свои 🔒`) : null,
      saveBtn,
      h('div', { class: 'tk2-tools' },
        h('button', { type: 'button', onclick: pickPhoto }, m.img ? '📷 Другое фото' : '📷 Добавить фото'),
        m.img ? h('button', { type: 'button', onclick: dropPhoto }, 'Убрать фото') : null,
        h('button', { type: 'button', onclick: () => { win.close(); backToPlans(p); } }, '↩ Вернуть в планы')),
    ].filter(Boolean));
    if (typing) field?.focus();
    // Щойно склеївся на очах — половинки з'їжджаються
    if (glued && !wasOpen) {
      sfx('match');
      burst(halves, '💞', 12);
      if (!reduceMotion) {
        const go = { duration: 700, easing: 'cubic-bezier(.3, 1.4, .5, 1)' };
        mine.animate([{ transform: 'translateX(-26px) rotate(-6deg)' }, { transform: 'none' }], go);
        theirs.animate([{ transform: 'translateX(26px) rotate(6deg)' }, { transform: 'none' }], go);
      }
    }
    wasOpen = !!m.open;
  }
  win = screenOf('is-ticket', p.title, paint);
}
