// Мемчики: вибір гифки (пошук російською, популярне, недавні, теми, підбір під настрій)
// і помічник підпису для шторки «що надсилаю» — варіанти від ШІ одразу, настрій чипами
import { send, get } from './api.js';
import { h, toast, ribbon, LINE_IC } from './ui.js';
import { DATA } from './data.js';
import { imagePanel } from './imagepick.js';
import { envPocket } from './envelopes.js';
import { writeDecor } from './depth.js';


const RECENT_KEY = 'radovalka:gifs-recent';
const recentGifs = () => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; }
};
// Надіслану гифку — у «Недавние» (лише на цьому телефоні)
export function rememberGif(g) {
  try {
    const list = [{ id: g.id, preview: g.preview, url: g.url, title: g.title }, ...recentGifs().filter((x) => x.url !== g.url)].slice(0, 24);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* без сховища — просто без «Недавних» */ }
}

// Настрій підпису: повод і тон разом — тап по плитці, і одразу варіанти. Утро / Привет / Ночь — одна плитка за часом доби
const timeMood = () => {
  const hr = new Date().getHours();
  if (hr >= 5 && hr < 12) return { ic: '☀️', label: 'Утро', situation: 'доброе утро', funny: 45, bold: 15, qs: ['good morning', 'morning coffee', 'wake up sunshine'] };
  if (hr >= 20 || hr < 5) return { ic: '🌙', label: 'Ночь', situation: 'спокойной ночи', funny: 20, bold: 5, qs: ['good night', 'sweet dreams', 'goodnight kiss'] };
  return { ic: '👋', label: 'Привет', situation: 'просто привет посреди дня', funny: 45, bold: 20, qs: ['hello wave', 'hey you', 'thinking of you'] };
};
const captionMoods = () => [
  { ic: '🥰', label: 'Нежно', situation: 'сказать что-то нежное, просто порадовать', funny: 25, bold: 10, qs: ['couple cuddle', 'forehead kiss', 'i love you so much'] },
  { ic: '😂', label: 'Смешно', situation: 'рассмешить', funny: 90, bold: 40, qs: ['funny reaction', 'laughing so hard', 'epic fail'] },
  { ic: '😜', label: 'Дразнить', situation: 'подразнить', funny: 70, bold: 80, qs: ['sassy wink', 'teasing you', 'smirk side eye'] },
  { ic: '🥺', label: 'Скучаю', situation: 'скучаю', funny: 25, bold: 10, qs: ['miss you', 'long distance love', 'waiting for you'] },
  { ic: '😏', label: 'Флирт', situation: 'пофлиртовать', funny: 55, bold: 70, passion: 60, qs: ['flirty wink', 'blowing kiss', 'biting lip'] },
  { ic: '🔥', label: 'Страсть', situation: 'сказать, как хочется к тебе', funny: 15, bold: 60, passion: 90, qs: ['passionate kiss', 'i want you', 'make out'] },
  { ic: '💪', label: 'Держись', situation: 'у получателя тяжёлый день — поддержать', funny: 35, bold: 15, qs: ['you got this', 'i believe in you', 'sending love'] },
  timeMood(),
  { ic: '🙏', label: 'Мириться', situation: 'помириться после ссоры: мягко, с теплом и лёгким юмором, без упрёков', funny: 35, bold: 5, qs: ['im sorry', 'forgive me', 'kiss and make up'] },
  { ic: '🎉', label: 'Поздравить', situation: 'поздравить, порадоваться успеху получателя, сказать, что гордишься', funny: 50, bold: 25, qs: ['congratulations', 'proud of you', 'happy dance'] },
];
// У гифок ще «Обнимаю» — обійми там найчастіші; разом зі «Своё» — рівно 12 плиток
const gifMoods = () => {
  const list = captionMoods();
  list.splice(8, 0, { ic: '🤗', label: 'Обнимаю', situation: 'обнять на расстоянии', funny: 30, bold: 10, qs: ['big hug', 'virtual hug', 'couple hug'] });
  return list;
};

// Помічник підпису (однаковий на фото й гифці): сітка настроїв, тап — одразу варіанти на місці сітки,
// Поле підпису на фото й гифці: росте до 3 рядків, щоб довгий підпис було видно й можна було правити.
// Підпис — один рядок: Enter надсилає (обробник у редакторі), переноси з вставленого тексту — пробілами
const AREA_VALUE = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
export function captionField() {
  const el = h('textarea', {
    class: 'ph-caption', rows: '1', 'data-voice': true, maxlength: '300', enterkeyhint: 'send',
    placeholder: 'Подпись…', 'aria-label': 'Подпись',
  });
  const grow = () => {
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  };
  // Варіант з помічника чи ↶ ставлять value кодом — поле теж має підрости
  Object.defineProperty(el, 'value', {
    get: () => AREA_VALUE.get.call(el),
    set: (v) => { AREA_VALUE.set.call(el, v); grow(); },
  });
  el.addEventListener('input', () => {
    if (el.value.includes('\n')) el.value = el.value.replace(/\s*\n\s*/g, ' ');
    grow();
  });
  el.addEventListener('focus', grow);
  return el;
}

// «‹» — назад до настроїв, «🎲 Ещё» — нові. «✎ Своё» — свій повод у полі над варіантами.
// about — що відомо про картинку (назва гифки); image() — зменшене фото { b64, type } для моделі із зором; onPick — підпис змінився
export function captionHelper(field, { about = '', image = null, onPick }) {
  let mood = null;
  let seq = 0;
  const title = h('span', { class: 'cap-res-title' });
  const own = h('input', {
    type: 'text', maxlength: '200', enterkeyhint: 'go', class: 'cap-own',
    placeholder: 'Свой повод или что на фото', 'aria-label': 'Свой повод или что на фото',
  });
  own.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } });
  const again = h('button', { type: 'button', class: 'mk-chip mk-ai-go cap-again', onclick: () => ask() });
  const list = h('div', { class: 'cap-list', 'aria-live': 'polite' });
  const grid = h('div', { class: 'cap-grid', role: 'group', 'aria-label': 'Настроение подписи' });
  const res = h('div', { class: 'cap-res', hidden: true },
    h('div', { class: 'cap-res-head' },
      h('button', { type: 'button', class: 'cap-back', 'aria-label': 'К настроениям', onclick: () => show(false) }, '‹'),
      title, own, again),
    list);
  // Назад до сітки — відповідь, що ще йде, вже не показуємо
  function show(on) {
    if (!on) seq += 1;
    grid.hidden = on;
    res.hidden = !on;
  }
  const open = (m) => {
    mood = m;
    title.hidden = !m;
    own.hidden = !!m;
    title.textContent = m ? `${m.ic} ${m.label}` : '';
    again.textContent = m ? '🎲 Ещё' : '✨';
    again.setAttribute('aria-label', m ? 'Ещё варианты' : 'Придумать');
    again.disabled = false;
    list.replaceChildren();
    show(true);
    if (m) ask();
    else own.focus();
  };
  const tile = (label, onclick) => h('button', { type: 'button', class: 'cap-tile', onclick }, label);
  grid.append(...captionMoods().map((m) => tile(m.label, () => open(m))), tile('Своё', () => open(null)));
  ribbon(grid);

  // Фото ШІ роздивляється один раз, у фоні, щойно відкрився редактор: опис іде в усі настрої, «Ещё» і «Своё».
  // Не роздивився — як раніше, фото їде в кожному запиті
  let seen = null;
  const look = () => (seen ||= image
    ? image().then((img) => (img ? send('meme-ideas', 'POST', { kind: 'photo-desc', image: img.b64, type: img.type }) : null))
      .then((r) => String(r?.desc || '')).catch(() => '')
    : Promise.resolve(''));
  if (image) setTimeout(look, 300);

  async function ask() {
    const mine = own.value.trim();
    if (!mood && !mine) { own.focus(); return; }
    const n = ++seq;
    const m = mood || { funny: 45, bold: 25 };
    list.replaceChildren(h('p', { class: 'mk-wait' }, 'Придумываю подписи…'));
    again.disabled = true;
    try {
      const desc = await look();
      const img = !desc && image ? await image().catch(() => null) : null;
      const { captions } = await send('meme-ideas', 'POST', {
        kind: 'photo', situation: mood ? m.situation : mine, funny: m.funny, bold: m.bold, passion: m.passion || 0,
        desc: [desc, about].filter(Boolean).join('. '),
        ...(img ? { image: img.b64, type: img.type } : {}),
      });
      if (n !== seq) return;
      if (!captions?.length) throw new Error('empty');
      list.replaceChildren(...captions.map((c) => h('button', {
        type: 'button', class: 'cap-capt', 'aria-pressed': 'false',
        onclick: (e) => {
          field.value = c;
          list.querySelectorAll('.cap-capt').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          onPick();
        },
      }, c)));
      list.scrollTop = 0;
    } catch {
      if (n === seq) list.replaceChildren(h('p', { class: 'mk-wait' }, 'Не придумалось — нажми ещё раз'));
    } finally {
      if (n === seq) again.disabled = false;
    }
  }
  return { el: h('div', { class: 'cap-assist' }, grid, res) };
}

// Шторка вибору гифки; onGif(gif) — обрали. onImage(file) — є вкладка «Картинки» (лише в чаті й коли на сервері
// є ключ пошуку): обрану картинку віддаємо файлом, як фото з галереї
const modeBtn = (icon, label, onclick) => h('button', { type: 'button', class: 'mk-chip gif-mode', onclick }, h('span', { class: 'gif-ic', 'aria-hidden': 'true', html: LINE_IC[icon] }), label);
export function openGifs(onGif, { onImage } = {}) {
  const close = () => { sheet.remove(); backdrop.remove(); };
  const panel = gifPanel((g) => { close(); onGif(g); });
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const title = h('h2', {}, 'Гифка');
  // Угорі — самі гифки на аркуші, унизу під великим пальцем — вибір і пошук
  const page = h('div', { class: 'craft-paper gif-page' }, panel.list);
  const card = h('div', { class: 'craft-paper gif-card' }, panel.dock);
  const sheet = h('div', { class: 'sheet sheet-maker sheet-full sheet-craft sheet-gifs', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Гифка' },
    writeDecor(),
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'write-head' }, title, h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕')),
      page, h('div', { class: 'gif-dock' }, envPocket(), card)));
  if (onImage && DATA.images) {
    let pics = null;
    const show = (pic) => {
      // Панель картинок — з першим переходом до неї
      if (pic && !pics) {
        pics = imagePanel((file) => { close(); onImage(file); });
        pics.tools.append(modeBtn('gif', 'Гифки', () => show(false)));
        page.append(pics.list);
        card.append(pics.dock);
      }
      panel.list.hidden = panel.dock.hidden = pic;
      if (pics) pics.list.hidden = pics.dock.hidden = !pic;
      page.scrollTop = 0;
      title.textContent = pic ? 'Картинка' : 'Гифка';
      sheet.setAttribute('aria-label', title.textContent);
    };
    panel.tools.append(modeBtn('gallery', 'Картинки', () => show(true)));
  }
  document.body.append(backdrop, sheet);
  panel.start();
}

// ⭐ Улюблені гифки — на сервері, свої в кожного; null — ще не тягнули (тягнемо раз, коли вперше відкрили шторку)
let favs = null;
const isFav = (g) => !!favs?.some((x) => x.url === g.url);

const PER = 4; // з кожного пошуку суміші — по 4, разом 12
// Той самий пошук удруге — з тих, що ще не показували: запамʼятовуємо, докуди догортали (по кожному запиту),
// і починаємо далі; дійшли до кінця — знову з початку. Порядок у сторінці щоразу інший
const GIF_START = 'radovalka:gif-start';
const starts = () => { try { return JSON.parse(localStorage.getItem(GIF_START)) || {}; } catch { return {}; } };
const startOf = (key) => Number(starts()[key]) || 0;
// Глибше сервер не гортає (worker gifSearch): по одному запиту до 1000; суміш настрою — три запити, утричі більше
const GIF_MAX = 1000;
function seenTo(key, next, max = GIF_MAX) {
  const all = starts();
  all[key] = next + 12 > max ? 0 : next;
  const keys = Object.keys(all);
  if (keys.length > 60) delete all[keys[0]];
  try { localStorage.setItem(GIF_START, JSON.stringify(all)); } catch { /* приватний режим — щоразу з початку */ }
}
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const gifCache = new Map();
async function gifPage(params) {
  const key = new URLSearchParams(params).toString();
  if (!gifCache.has(key)) gifCache.set(key, get(`gifs?${key}`).catch((e) => { gifCache.delete(key); throw e; }));
  return gifCache.get(key);
}
// Почергово з кількох списків, без повторів: перший, другий, третій, знову перший…
function mix(lists) {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i += 1) {
    lists.forEach((l) => { const g = l[i]; if (g && !seen.has(g.id)) { seen.add(g.id); out.push(g); } });
  }
  return out;
}

// Сітка гифок: настрої плиткою, пошук російською, недавні, популярне, ідеї ШІ під настрій
function gifPanel(done) {
  // Плитка настрою → одразу суміш із трьох різних пошуків (без очікування ШІ); ШІ — лише за «✨ Придумать»
  const MOODS = gifMoods();
  let source = { mood: MOODS[3] };
  // Під який настрій просити ШІ: останній обраний; пошук своїми словами — під ці слова
  let moodFor = MOODS[3];
  let words = '';
  // Номер запиту до ШІ: інший настрій чи пошук, поки ШІ думав, — його відповідь уже не до речі
  let ask = 0;
  let offset = 0;
  let ai = [];
  const grid = h('div', { class: 'mk-gifs' });
  const more = h('button', { type: 'button', class: 'btn mk-more', hidden: true }, 'Ещё гифки');
  const moods = h('div', { class: 'cap-grid mk-gif-moods', role: 'radiogroup', 'aria-label': 'Настроение' });
  // Одразу під плитками один рядок: «✨ Придумать» та ідеї ШІ першими (щоб їх було видно), далі недавні й популярне
  const aiRow = h('div', { class: 'mk-chips mk-gif-chips mk-ai-row', role: 'radiogroup', 'aria-label': 'Ещё гифки' });
  ribbon(moods);
  ribbon(aiRow);
  const tools = h('div', { class: 'gif-tools' }, aiRow);
  const input = h('input', { type: 'search', maxlength: '80', placeholder: 'Найти своими словами', 'aria-label': 'Найти гифку', enterkeyhint: 'search' });
  const form = h('form', { class: 'mk-gif-search', role: 'search' }, input, h('button', { type: 'submit', class: 'btn', 'aria-label': 'Искать', html: LINE_IC.search }));
  const icon = (k) => h('span', { class: 'gif-ic', 'aria-hidden': 'true', html: LINE_IC[k] });
  const aiGo = h('button', { type: 'button', class: 'mk-chip mk-ai-go' });
  const aiSay = (text) => aiGo.replaceChildren(icon('spark'), text);
  aiSay('Придумать');

  const keyOf = (s) => (s.mood ? `m:${s.mood.label}` : s.favs ? 'favs' : s.recent ? 'recent' : s.trending ? 'trending' : `q:${s.q}`);
  const pick = (src) => {
    source = src;
    offset = src.favs || src.recent ? 0 : startOf(keyOf(src));
    if (src.fromChip || !src.q) input.value = '';
    draw();
    load(false);
  };
  const draw = () => {
    const now = keyOf(source);
    const tile = (label, on, onclick) => h('button', { type: 'button', role: 'radio', class: 'cap-tile', 'aria-checked': String(on), onclick }, label);
    moods.replaceChildren(...MOODS.map((m) => tile(m.label, now === `m:${m.label}`, () => {
      ai = []; ask += 1; moodFor = m; aiSay('Придумать'); pick({ mood: m });
    })), tile('Популярное', now === 'trending', () => pick({ trending: true })), tile('Своё', !!source.q && !source.ai, () => input.focus()));
    const chip = (label, src, cls = 'mk-chip') => h('button', {
      type: 'button', role: 'radio', class: cls, 'aria-checked': String(now === keyOf(src)), onclick: () => pick(src),
    }, ...[label].flat());
    aiRow.replaceChildren(
      aiGo,
      ...ai.map((x) => chip(x.label, { q: x.q, fromChip: true, ai: true }, 'mk-chip mk-ai-idea')),
      ...(favs?.length ? [chip([icon('star'), 'Избранное'], { favs: true })] : []),
      ...(recentGifs().length ? [chip([icon('later'), 'Недавние'], { recent: true })] : []),
    );
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    input.blur();
    if (!q) return;
    const my = ++ask;
    moodFor = null;
    words = q;
    // Російською GIPHY шукає слабко: спершу ШІ перекладає слова в 3 англійські запити, гифки — сумішшю, як у плитки.
    // ШІ не відповів за 6 с — шукаємо як є
    if (/[а-яёіїєґ]/i.test(q)) {
      source = { q };
      seq += 1;
      draw();
      more.hidden = true;
      grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Ищу гифки…'));
      const qs = await Promise.race([
        send('meme-ideas', 'POST', { kind: 'gif-words', situation: q })
          .then((r) => (r?.queries || []).map((x) => x.q).filter(Boolean), () => []),
        new Promise((ok) => { setTimeout(() => ok([]), 6000); }),
      ]);
      if (my !== ask) return;
      if (qs.length) { pick({ q, qs }); return; }
    }
    pick({ q });
  });
  // ШІ: 6 інших запитів саме під обраний настрій (чи під пошук своїми словами)
  aiGo.addEventListener('click', async () => {
    const m = moodFor;
    const my = ++ask;
    const situation = m ? m.situation : words || 'просто так, порадовать';
    aiGo.disabled = true;
    aiSay('Подбираю…');
    try {
      const { queries } = await send('meme-ideas', 'POST', { kind: 'gif', situation, funny: m?.funny ?? 50, bold: m?.bold ?? 20, passion: m?.passion || 0 });
      if (!queries?.length) throw new Error('empty');
      if (my === ask) {
        ai = queries.slice(0, 6);
        pick({ q: ai[0].q, fromChip: true, ai: true });
        aiRow.scrollLeft = 0;
      }
    } catch {
      toast('Не получилось подобрать — попробуй ещё раз');
    }
    aiGo.disabled = false;
    aiSay(ai.length ? 'Ещё идеи' : 'Придумать');
  });

  let seq = 0;
  const load = async (append) => {
    const my = ++seq;
    // Поки вантажиться — «Ещё» сховано: подвійний тап чи стара тема не загублять сторінку
    more.hidden = true;
    if (!append) grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Ищу гифки…'));
    let list;
    let full;
    try {
      if (source.favs) { list = offset ? [] : (favs || []); full = false; }
      else if (source.recent) { list = offset ? [] : recentGifs(); full = false; }
      else if (source.mood || source.qs) {
        // Один пошук не відповів — беремо інші; не відповів жоден — помилка, як і для звичайного пошуку
        const got = await Promise.allSettled((source.qs || source.mood.qs).map((q) => gifPage({ q, offset: offset / 3, limit: PER })));
        if (got.every((r) => r.status === 'rejected')) throw got[0].reason;
        const pages = got.map((r) => (r.status === 'fulfilled' ? r.value : []));
        list = mix(pages);
        full = pages.some((p) => p.length >= PER);
      } else {
        list = await gifPage(source.trending ? { trending: 1, offset } : { q: source.q, offset });
        full = list.length === 12;
      }
    } catch (e) {
      if (my !== seq) return;
      if (append) {
        // Уже завантажені гифки лишаються, наступну сторінку можна попросити ще раз
        offset -= 12;
        more.hidden = false;
        toast('Не загрузилось — попробуй ещё раз');
        return;
      }
      grid.replaceChildren(h('p', { class: 'mk-wait' }, e.status === 503
        ? 'Поиск гифок ещё не подключён — можно прислать картинку из галереи.'
        : 'Гифки не загрузились — попробуй ещё раз.'));
      return;
    }
    if (my !== seq) return;
    // Почали з місця, де минулого разу зупинились, а там уже порожньо — з початку
    if (!append && !list.length && offset > 0 && !source.favs && !source.recent) { offset = 0; seenTo(keyOf(source), 0); load(false); return; }
    if (!source.favs && !source.recent) list = shuffle([...list]);
    // Сервер добирає сторінку з наступної пачки — та сама гифка могла вже бути вище
    if (append) { const have = new Set([...grid.querySelectorAll('.mk-gif-star')].map((s) => s.gif?.url)); list = list.filter((g) => !have.has(g.url)); }
    // Гифка й зірочка — сусіди в комірці: кнопка в кнопці не можна
    const tiles = list.map((g) => {
      const star = h('button', { type: 'button', class: 'mk-gif-star', onclick: () => toggleFav(g, star) });
      paintStar(star, isFav(g));
      star.gif = g;
      return h('span', { class: 'mk-gif-cell' }, h('button', {
        type: 'button', class: 'mk-gif', 'aria-label': g.title ? `Гифка: ${g.title}` : 'Выбрать эту гифку', onclick: () => done(g),
      }, h('img', { src: g.preview, alt: '', loading: 'lazy', decoding: 'async' })), star);
    });
    if (!append) grid.closest('.gif-page')?.scrollTo(0, 0);
    if (append) grid.append(...tiles);
    else grid.replaceChildren(...tiles);
    more.hidden = !full;
    const max = source.mood || source.qs ? GIF_MAX * 3 : GIF_MAX;
    // Далі за стелю — та сама сторінка; кнопки «Ещё» нема
    if (full && offset + 24 > max) { full = false; more.hidden = true; }
    if (!source.favs && !source.recent) seenTo(keyOf(source), full ? offset + 12 : 0, max);
    if (!list.length && !append) grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Ничего не нашлось — попробуй другое слово.'));
  };
  more.addEventListener('click', () => { offset += 12; load(true); });

  // Зірочка: одразу на екрані, сервер наздоганяє; не вийшло — повертаємо як було
  const paintStar = (star, on) => {
    star.textContent = on ? '★' : '☆';
    star.setAttribute('aria-pressed', String(on));
    star.setAttribute('aria-label', on ? 'Убрать из избранного' : 'В избранное');
  };
  const toggleFav = async (g, star) => {
    const on = !isFav(g);
    const before = favs || [];
    const item = { id: g.id, preview: g.preview, url: g.url, title: g.title, w: g.w, h: g.h };
    favs = on ? [item, ...before.filter((x) => x.url !== g.url)].slice(0, 60) : before.filter((x) => x.url !== g.url);
    paintStar(star, on);
    draw();
    try {
      const got = await send('gif-favs', 'PUT', { gif: item, on });
      if (Array.isArray(got)) favs = got;
    } catch {
      favs = before;
      paintStar(star, !on);
      draw();
      toast('Не сохранилось — нет связи');
    }
  };
  // Список тягнемо раз за сесію; прийшов — чип «⭐ Избранное» і зірочки на вже показаних гифках
  const loadFavs = () => get('gif-favs').then((l) => {
    favs = Array.isArray(l) ? l : [];
    draw();
    grid.querySelectorAll('.mk-gif-star').forEach((s) => paintStar(s, isFav(s.gif)));
  }, () => {});

  return {
    list: h('div', { class: 'gif-list' }, grid, more, h('p', { class: 'mk-giphy' }, 'Powered by GIPHY и KLIPY')),
    dock: h('div', { class: 'mk-gif-panel' }, moods, tools, form),
    tools,
    start() {
      offset = startOf(keyOf(source));
      draw();
      // Типовий настрій — не перший у стрічці: підвозимо його на видне місце
      // (після кадру: стрічка саме переїжджає у свою обгортку й скидає прокрутку)
      requestAnimationFrame(() => {
        const on = moods.querySelector('[aria-checked="true"]');
        if (on) moods.scrollLeft += on.getBoundingClientRect().left - moods.getBoundingClientRect().left - 60;
      });
      load(false);
      if (!favs) loadFavs();
    },
  };
}
