// «Відкрий, коли…»: полиця конвертів на різні випадки
import { sfx, soundOn } from './sound.js';
import { DATA, who } from './data.js';
import { save, send } from './api.js';
import { mascotImg, petName, petFor, petLine } from './icons.js';
import { h, toast, cap, waxSeal, reduceMotion, signLine, ENV_POCKET, SAGITTARIUS_GLYPH } from './ui.js';
import { rich, scratchOf } from './rich.js';

// Скільки листів уже прочитано в кожному конверті: { hard: 1 } — зберігається на сервері
const seen = () => (DATA.mine.seen ||= {});

const left = (env) => Math.max(0, env.notes.length - (seen()[env.id] || 0));
const readCount = (env) => Math.min(env.notes.length, seen()[env.id] || 0);
const noteText = (note) => (typeof note === 'string' ? note : note.text || '');
// Нове — непрочитана записка, яку дописали в застосунку ({ id, text }); заготовки (рядки й заготовки з вкладенням, tpl) — ні
const fresh = (env) => env.notes.slice(seen()[env.id] || 0).some((n) => typeof n !== 'string' && !n.tpl);

// Сургучна крапка на марці «Конверты», поки в якомусь конверті лежить нова записка
export function markEnvelopes() {
  document.querySelector('.tab[data-tab="envelopes"]')?.classList.toggle('has-new', DATA.envelopes.some(fresh));
  paintHint();
}

// Натяк на «Письмах»: у конверті нова записка — курʼєр цього конверта кличе заглянути. ✕ — мовчить до наступної
const HINTS = ['В конверте «Открой, когда {l}» новое письмо. Заглянешь? 💌', 'Тсс… в «Открой, когда {l}» лежит что-то свежее 💌',
  'Конверт «Открой, когда {l}» потяжелел. Загляни 💌'];
const hintSlot = h('div', { class: 'env-hint-slot' });
let hintGo = null;
const hintOff = () => { try { return localStorage.getItem(`radovalka:env-hint:${DATA.side}`) || ''; } catch { return ''; } };
function paintHint() {
  const env = DATA.envelopes.find(fresh);
  const key = env ? `${env.id}:${env.notes.length}` : '';
  const own = env && look(env).mascot;
  const pet = DATA.mascots[own] ? own : petFor('push');
  if (!env || !pet || !hintGo || hintOff() === key) { hintSlot.replaceChildren(); delete hintSlot.dataset.key; return; }
  if (hintSlot.dataset.key === key) return;
  hintSlot.dataset.key = key;
  const seed = [...key].reduce((s, c) => s + c.charCodeAt(0), 0);
  const line = petLine(pet, 'envhint', HINTS[seed % HINTS.length], key).replaceAll('{l}', env.label);
  const hide = () => { try { localStorage.setItem(`radovalka:env-hint:${DATA.side}`, key); } catch { /* приватний режим */ } paintHint(); };
  hintSlot.replaceChildren(h('div', { class: 'env-hint' },
    h('button', { type: 'button', class: 'env-hint-go', onclick: () => hintGo('envelopes') },
      h('span', { class: 'mascot', 'aria-hidden': 'true', html: mascotImg(pet) }),
      h('span', { class: 'bubble' }, h('b', {}, `${petName(pet)}: `), line)),
    h('button', { type: 'button', class: 'env-hint-x', 'aria-label': 'Скрыть подсказку', onclick: hide }, '✕')));
}
export function envHint(go) { hintGo = go; paintHint(); return hintSlot; }

// Хто приносить конверт: основний кур'єр або варіант із env.looks [{ mascot, pose, line }].
// Міняється раз на добу (за місцевою датою), конверти — не всі разом
function look(env) {
  const own = { mascot: env.mascot, pose: env.pose, line: env.mascotLine };
  const all = [own, ...(env.looks || [])].filter((l) => DATA.mascots[l.mascot]);
  if (!all.length) return own;
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
  const salt = [...String(env.id)].reduce((s, c) => s + c.charCodeAt(0), 0);
  const pick = all[(day + salt) % all.length];
  return { ...pick, line: pick.line || env.mascotLine };
}

// say — ключ своєї репліки курʼєра в базі замість line
// Відкриває з одного конверта підряд (кожне наступне — менше ніж за годину): улюбленець жартома натякає лишити на потім.
// Нічого не забороняє. Реплики по черзі (лічильник у телефоні), «третє» — лише коли воно справді третє підряд
const BINGE_GAP = 3600 * 1000;
const BINGE = ['Ещё одно? Конверт худеет на глазах', 'Я курьер, а не диетолог, но может, одно оставим на завтра?',
  'Письма в конверте не портятся. Честно-честно', 'Оставь парочку на грустный день — для этого конверт и придуман',
  'Читаешь быстрее, чем я бегаю. А я бегаю быстро', 'Кто-то очень соскучился 💜', 'Ладно, несу следующее. Но я всё вижу 👀'];
const BINGE_THIRD = 'Это уже третье! Я столько за раз не носил ни разу';
function bingeLine(env, read) {
  const at = DATA.mine.seenAt?.[env.id] || {};
  let streak = 0;
  for (let i = read - 1, next = Date.now(); i >= 0 && at[i] && next - at[i] < BINGE_GAP; next = at[i], i -= 1) streak += 1;
  if (!streak) return null;
  if (streak === 2) return BINGE_THIRD;
  let n = 0;
  try { n = Number(localStorage.getItem('radovalka:binge-n')) || 0; localStorage.setItem('radovalka:binge-n', String(n + 1)); } catch { /* без сховища — перша */ }
  return BINGE[n % BINGE.length];
}

function courier(env, line, say) {
  const l = look(env);
  line = petLine(l.mascot, say, line);
  return h('div', { class: 'courier' },
    h('span', { class: 'mascot', html: mascotImg(l.mascot, l.pose) }),
    h('p', { class: 'bubble' }, h('b', {}, `${petName(l.mascot)}: `), line || l.line));
}

// Кишеня конверта: бічні й нижній клини зі згинами — як у великого конверта листа
const POCKET = '<svg viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden="true"><path class="me-pocket" d="M0 0 150 112 300 0V200H0z"/>'
  + '<path class="me-fold" d="M0 200 132 122M300 200 168 122"/></svg>';
// Три кольори паперу по черзі й легкий нахил — наче конверти розклали на столі
// Клапан — SVG: свій край зі згином і тінь, щоб не зливався з кишенею
const FLAP = '<svg viewBox="0 0 300 112" preserveAspectRatio="none" aria-hidden="true"><path class="me-flap-fill" d="M0 0H300L150 112Z"/>'
  + '<path class="me-flap-edge" d="M0 1 150 111 300 1"/></svg>';
const TINTS = ['--lavender', '--powder', '--cream'];
// Відтінок конверта за його номером; data-tint — для ночі (CSS фарбує за ним)
export const envTint = (i) => ({ 'data-tint': String(i % 3), tint: `--tint: var(${TINTS[i % TINTS.length]})` });
export const envPocket = () => h('span', { class: 'me-front', 'aria-hidden': 'true', html: POCKET });
export const miniEnv = (emoji, papers = 0) => h('span', { class: 'mini-env', 'aria-hidden': 'true' },
  h('span', { class: 'me-back' }),
  ...Array.from({ length: papers }, (_, k) => h('span', { class: 'me-paper', style: `--k: ${k}` })),
  envPocket(),
  h('span', { class: 'me-flap', html: FLAP }),
  h('span', { class: 'me-seal', html: waxSeal('') }, h('span', { class: 'me-emoji' }, emoji)));
const TILTS = [-2.5, 1.8, 1.2, -2];

export function renderEnvelopes(screen) {
  let opening = false;
  const cards = DATA.envelopes.map((env, i) => {
    const n = left(env);
    const isNew = fresh(env);
    const card = h('button', {
      type: 'button',
      class: `env-card${n ? '' : ' is-empty'}${isNew ? ' is-new' : ''}`,
      style: `${envTint(i).tint}; --tilt: ${TILTS[i % TILTS.length]}deg`,
      'data-tint': envTint(i)['data-tint'],
      'aria-label': `Открой, когда ${env.label}. ${n ? `Писем: ${n}` : 'Пусто'}${isNew ? '. Есть новое' : ''}`,
      onclick: () => {
        if (opening) return;
        // Тап — одразу великий конверт у читанні (міні на полиці вдруге не відкриваємо)
        opening = true;
        openCard(screen, env);
      },
    },
    miniEnv(env.emoji, Math.min(n, 3)),
    isNew ? h('span', { class: 'env-new', 'aria-hidden': 'true' }, 'новое') : null,
    h('span', { class: 'env-label' }, env.label));
    // Лічильник і «перечитать ✎» (рукописом, у тому ж рядку праворуч) — поза кнопкою конверта: кнопка в кнопці не можна;
    // тап по лічильнику відкриває конверт, як і раніше
    const done = readCount(env);
    return h('div', { class: `env-slot${n ? '' : ' is-empty'}` },
      card,
      h('p', { class: 'env-meta' },
        h('span', { onclick: () => card.click() }, n ? `${n} ${plural(n)}` : 'пусто'),
        done ? h('button', {
          type: 'button', class: 'env-reread', 'aria-label': `Перечитать прочитанные: ${done}`,
          onclick: () => { if (!opening) { opening = true; openReread(screen, env); } },
        }, `перечитать ${done}`) : null),
      env.signal && DATA.partnerPush ? h('span', { class: 'env-signal' }, `${cap(who().partner)} узнает, когда откроешь`) : null);
  });

  // На полиці — улюбленець-утішник (роль push), як у «Хотелках»
  const pet = petFor('push');
  screen.replaceChildren(...[
    // Заголовок говорить улюбленець; сам h2 — лише для екранного диктора (без улюбленця — видимий, як раніше)
    h('h2', { class: pet ? 'title visually-hidden' : 'title' }, 'Открой, когда…'),
    pet ? h('div', { class: 'courier want-courier env-courier' },
      h('span', { class: 'mascot', html: mascotImg(pet) }),
      h('p', { class: 'bubble' }, h('b', {}, `${petName(pet)}: `), h('span', { class: 'env-say' }, 'Открой, когда…'))) : null,
    h('div', { class: 'env-grid' }, ...cards),
  ].filter(Boolean));
  markEnvelopes();
}

function plural(n) {
  if (n % 10 === 1 && n % 100 !== 11) return 'письмо';
  if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return 'письма';
  return 'писем';
}

function openCard(screen, env) {
  const me = who();
  const n = left(env);
  let reader;
  let onClose = null;
  const close = () => { onClose?.(); reader.cleanup(); reader.remove(); renderEnvelopes(screen); };
  // «📖 Перечитать» — з порожнього конверта й з-під щойно відкритого листа: до списку прочитаних
  const rereadBtn = (count = true) => (readCount(env) ? h('button', {
    type: 'button', class: 'btn env-reread-btn',
    onclick: () => { onClose?.(); reader.cleanup(); reader.remove(); openReread(screen, env); },
  }, count ? `📖 Перечитать (${readCount(env)})` : '📖 Перечитать') : null);

  if (!n) {
    // Другому летить push «конверт порожній»; «узнает» — лише якщо йому справді є куди його надіслати
    const text = h('p', { class: 'letter-text' }, readCount(env) ? 'Новых записок пока нет ✍️' : 'Записок пока нет ✍️');
    reader = overlay(close,
      courier(env, 'Тут пока пусто.', 'envEmpty'),
      h('div', { class: 'letter letter-empty' }, text),
      h('div', { class: 'actions' }, ...[rereadBtn(), h('button', { type: 'button', class: 'btn btn-primary', onclick: close }, 'Хорошо')].filter(Boolean)));
    send(`envelopes/${env.id}/empty`, 'POST').then((r) => { if (r?.reaches) text.textContent = me.partnerKnows; }).catch(() => {});
    return;
  }

  const read = seen()[env.id] || 0;
  const binge = bingeLine(env, read);
  // Записка із заготовки — рядок; дописана в застосунку — { id, text }, і відправник побачить, що її відкрили
  const note = env.notes[read];
  const text = typeof note === 'string' ? note : note.text;
  // Прочитано — лише коли лист справді показали: з вкладенням — після того, як воно завантажилось
  const commit = () => {
    seen()[env.id] = read + 1;
    // Коли відкрила — відправник бачить у «Конвертах» «открыто в 14:32»
    const at = (DATA.mine.seenAt ||= {});
    (at[env.id] ||= {})[read] = Date.now();
    const saved = [save('mine', { seen: seen(), seenAt: at })];
    if (note.id) saved.push(save(`letters/${note.id}`, { opened: true }));
    // Останній лист — другому push «конверт опустел»; лише коли прочитане вже на сервері (він сам перевіряє, що пусто)
    if (read + 1 >= env.notes.length) Promise.all(saved).then(() => send(`envelopes/${env.id}/last`, 'POST')).catch(() => {});
    // Конверт-сигнал: другому push «відкрила»; тост — лише коли йому справді є куди його надіслати
    if (env.signal) {
      send(`envelopes/${env.id}/opened`, 'POST')
        .then((r) => { if (r?.reaches) toast(`${cap(me.partner)} узнает, что ты ${me.youOpened} этот конверт 💜`); })
        .catch(() => {});
    }
  };
  // Вкладення (фото, гифка, голос, пісня) — над текстом; модуль вантажиться лише для такого листа
  const slot = note.media ? h('div', { class: 'ea-slot' }, h('p', { class: 'ea-wait' }, 'Достаю из конверта…')) : null;
  // Картинки — над текстом (як листівка), голос і пісні — під ним: читаєш під музику
  const below = note.media ? h('div', { class: 'ea-slot ea-below' }) : null;
  let stopMedia = null;

  let liked = false;
  const heart = h('button', {
    type: 'button',
    class: 'btn btn-heart',
    'aria-pressed': 'false',
    onclick: () => {
      liked = !liked;
      if (note.id) { save(`letters/${note.id}`, { liked }); note.liked = liked; }
      heart.setAttribute('aria-pressed', String(liked));
      heart.replaceChildren(h('span', { class: 'heart', 'aria-hidden': 'true' }, liked ? '❤️' : '🤍'), liked ? 'Нравится' : 'Сердечко');
      // Сердечко бачить лише записка, дописана в застосунку; заготовка його нікуди не передає
      if (liked && note.id) toast(`${cap(me.partner)} увидит твоё ❤️`);
    },
  }, h('span', { class: 'heart', 'aria-hidden': 'true' }, '🤍'), 'Сердечко');

  // Великий конверт: сургуч злітає, клапан відкидається, лист виїжджає — тоді сама записка
  const big = reduceMotion ? null : h('div', { class: 'stage env-stage' },
    h('span', { class: 'envelope' },
      h('span', { class: 'env-back' }),
      h('span', { class: 'paper-peek' }),
      h('span', { class: 'env-front', html: ENV_POCKET }),
      h('span', { class: 'env-flap' }),
      h('span', { class: 'seal', 'aria-hidden': 'true', html: waxSeal(SAGITTARIUS_GLYPH) })));
  reader = overlay(close,
    big,
    courier(env, binge),
    h('article', { class: 'letter' },
      h('p', { class: 'letter-kind' }, `${env.emoji} Открой, когда ${env.label}`),
      slot,
      text ? h('p', { class: 'letter-text' }, ...rich(text, { id: note.id ?? null, onScratch: typeof note === 'string' ? null : scratchOf(note) })) : null,
      below,
      signLine(DATA.partnerSign, me.from)),
    h('div', { class: 'actions' },
      ...[heart, read ? rereadBtn(false) : null,
        h('button', { type: 'button', class: 'btn btn-primary', onclick: close }, 'Закрыть')].filter(Boolean)));

  // Шурхіт паперу — разом із тим, як злітає сургуч і відкидається клапан
  sfx('open', big ? 300 : 0);
  if (big) {
    const inner = reader.querySelector('.reader-inner');
    inner.classList.add('is-sealed');
    requestAnimationFrame(() => requestAnimationFrame(() => big.firstChild.classList.add('is-opening')));
    setTimeout(() => { big.remove(); inner.classList.remove('is-sealed'); reader.querySelector('.btn-primary')?.focus(); }, 1150);
  }

  onClose = () => stopMedia?.();
  if (!slot) { commit(); return; }
  // Не завантажилось (нема звʼязку) — лист лишається в конверті непрочитаним
  import('./envattach.js').then((ea) => ea.renderAttach(note, { split: true })).then((m) => {
    if (!reader.isConnected) { m.stop(); return; }
    stopMedia = m.stop;
    slot.replaceChildren(...[m.el].filter(Boolean));
    below.replaceChildren(...[m.sound].filter(Boolean));
    commit();
    // Пісня в листі — сама, коли конверт розкрився (анімація ~1,1 с); вимкнені «Звуки» — чекає ▶
    if (soundOn()) setTimeout(() => { if (reader.isConnected) m.autoplay?.(); }, 1200);
  }).catch(() => {
    if (!reader.isConnected) return;
    toast('Вложение не загрузилось — нет связи. Письмо осталось в конверте');
    close();
  });
}

// «📖 Перечитать»: уже відкриті листи цього конверта, свіжіші зверху; тап — лист цілком (без позначок «прочитано»)
function openReread(screen, env) {
  const done = env.notes.slice(0, readCount(env)).map((note, i) => ({ note, i })).reverse();
  let reader;
  const close = () => { reader.cleanup(); reader.remove(); renderEnvelopes(screen); };
  const preview = (note) => {
    const t = noteText(note).replace(/\s+/g, ' ').trim();
    const pic = note.media ? `${(note.media.k === 'multi' ? note.media.items : [note.media]).map((x) => MEDIA_ICON[x.k] || '📎').join('')} ` : '';
    return pic + (t.length > 90 ? `${t.slice(0, 90)}…` : t || 'вложение');
  };
  reader = overlay(close,
    h('article', { class: 'letter env-reread-list' },
      h('p', { class: 'letter-kind' }, `${env.emoji} Открой, когда ${env.label}`),
      h('h3', { class: 'env-reread-title' }, `Прочитанные · ${done.length}`),
      h('div', { class: 'env-reread-items' }, ...done.map(({ note }) => h('button', {
        type: 'button', class: 'env-reread-item',
        onclick: () => { reader.cleanup(); reader.remove(); readAgain(screen, env, note); },
      }, h('span', { class: 'env-reread-text' }, preview(note)), note.liked ? h('span', { 'aria-label': 'с сердечком' }, '❤️') : null)))),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: close }, 'Закрыть')));
}

const MEDIA_ICON = { photo: '📷', gif: '🎞', voice: '🎤', song: '🎵', link: '🎵' };

function readAgain(screen, env, note) {
  const me = who();
  let reader;
  let stop = null;
  const shut = () => { stop?.(); reader.cleanup(); reader.remove(); };
  const close = () => { shut(); renderEnvelopes(screen); };
  const text = noteText(note);
  const slot = note.media ? h('div', { class: 'ea-slot' }, h('p', { class: 'ea-wait' }, 'Достаю из конверта…')) : null;
  // Картинки — над текстом (як листівка), голос і пісні — під ним: читаєш під музику
  const below = note.media ? h('div', { class: 'ea-slot ea-below' }) : null;
  reader = overlay(close,
    h('article', { class: 'letter' },
      h('p', { class: 'letter-kind' }, `${env.emoji} Открой, когда ${env.label}`),
      slot,
      text ? h('p', { class: 'letter-text' }, ...rich(text, { id: note.id ?? null, onScratch: typeof note === 'string' ? null : scratchOf(note) })) : null,
      below,
      signLine(DATA.partnerSign, me.from)),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => { shut(); openReread(screen, env); } }, '← К списку'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: close }, 'Закрыть')));
  if (!slot) return;
  import('./envattach.js').then((ea) => ea.renderAttach(note, { split: true })).then((m) => {
    if (!reader.isConnected) { m.stop(); return; }
    stop = m.stop;
    slot.replaceChildren(...[m.el].filter(Boolean));
    below.replaceChildren(...[m.sound].filter(Boolean));
    if (soundOn()) m.autoplay?.();
  }).catch(() => { if (reader.isConnected) slot.replaceChildren(h('p', { class: 'ea-wait' }, 'Вложение не загрузилось — нет связи')); });
}

// Закривається тапом будь-де поза самим листом, реплікою, улюбленцем і кнопками, а також Esc
function overlay(close, ...children) {
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const reader = h('div', {
    class: 'reader',
    role: 'dialog',
    'aria-modal': 'true',
    onclick: (e) => { if (!e.target.closest('.letter, .bubble, .mascot, .btn')) close(); },
  }, h('div', { class: 'reader-inner' }, ...children));
  reader.cleanup = () => document.removeEventListener('keydown', onKey);
  document.addEventListener('keydown', onKey);
  document.body.append(reader);
  reader.querySelector('.btn-primary').focus();
  return reader;
}
