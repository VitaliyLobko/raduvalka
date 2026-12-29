// Вкладка «Картинки» в шторці «Гифка»: пошук картинок — Pixabay прямо з телефона, інакше через воркер (Brave / Openverse),
// сітка превʼю, тап — картинка скачується, далі вона йде як звичайне фото (onFile → редактор).
// «Найти в Google» — Google Картинки в браузері; звідти «Поделиться → Радовалка» (приймає share_target)
import { get, send, postBlob } from './api.js';
import { h, toast, LINE_IC } from './ui.js';
import { DATA } from './data.js';

const FULL = 20; // повна сторінка (Pixabay, Openverse) — може бути ще
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
const BY = { pixabay: 'Картинки с Pixabay', openverse: 'Свободные фото из Openverse', brave: 'Картинки из поиска Brave' };
const cyr = (q) => /[а-яёіїєґ]/i.test(q);
const googleUrl = (q) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`;
const PX_THUMB = /^https:\/\/(cdn\.)?pixabay\.com\//;

// Pixabay воркер не пускає (адреси Cloudflare для нього — «Russia No Access»), тож шукає телефон сам ключем з boot.
// Правила API: показувати, що картинки з Pixabay, картинку скачувати до себе (не посилання); сторінка за межами — 400
async function pixabay(q, page) {
  const api = new URL('https://pixabay.com/api/');
  api.search = new URLSearchParams({ key: DATA.pxKey, q, lang: cyr(q) ? 'ru' : 'en', image_type: 'all', safesearch: 'true', per_page: String(FULL), page: String(page) });
  const res = await fetch(api, { signal: AbortSignal.timeout(10000) });
  if (res.status === 400 && page > 1) return [];
  if (!res.ok) throw new Error(`pixabay ${res.status}`);
  const { hits = [] } = await res.json();
  return hits.map((r) => ({
    id: `p${Number(r?.id) || 0}`,
    thumb: String(r?.webformatURL || r?.previewURL || ''),
    url: String(r?.largeImageURL || r?.webformatURL || ''),
    title: String(r?.tags || '').trim().slice(0, 80),
    by: 'pixabay',
  })).filter((r) => PX_THUMB.test(r.thumb) && PX_THUMB.test(r.url));
}

// Видача живе до кінця сесії (Pixabay просить кешувати — повторний запит тих самих слів у мережу не йде)
const cache = new Map();
const search = (q, page) => {
  const key = `${q.toLowerCase()}|${page}`;
  if (!cache.has(key)) {
    const go = DATA.images === 'pixabay' && DATA.pxKey ? pixabay(q, page) : get(`images?q=${encodeURIComponent(q)}&page=${page}`);
    cache.set(key, go.catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
};

// Openverse шукає лише англійською: російські слова — у запит ШІ (той самий, що для гифок); ШІ мовчить 6 с — як є.
// Pixabay і Brave розуміють російську — шукаємо як написано
async function english(q) {
  if (!cyr(q) || DATA.images !== 'openverse') return q;
  const qs = await Promise.race([
    send('meme-ideas', 'POST', { kind: 'gif-words', situation: q }).then((r) => (r?.queries || []).map((x) => x.q).filter(Boolean), () => []),
    new Promise((ok) => { setTimeout(() => ok([]), 6000); }),
  ]);
  return qs[0] || q;
}

// Оригінал із сайту; сайт не віддав (заборона, завеликий) — превʼю з сервера пошуку, менше, але завжди є.
// Pixabay — телефон качає сам (CORS дозволено, воркер туди не пускають); решту тягне воркер (wish-image)
const direct = (url) => fetch(url, { signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.blob() : null));
async function fetchPicture(p) {
  for (const url of [p.url, p.thumb]) {
    const blob = await (p.by === 'pixabay' ? direct(url) : postBlob('wish-image', { url })).catch(() => null);
    if (blob?.size && EXT[blob.type]) return new File([blob], `picture.${EXT[blob.type]}`, { type: blob.type });
  }
  return null;
}

export function imagePanel(onFile) {
  const input = h('input', { type: 'search', maxlength: '80', placeholder: 'Например, котик в пледе', 'aria-label': 'Найти картинку', enterkeyhint: 'search' });
  const form = h('form', { class: 'mk-gif-search', role: 'search' }, input, h('button', { type: 'submit', class: 'btn', 'aria-label': 'Искать', html: LINE_IC.search }));
  const google = h('a', { class: 'mk-chip mk-google', href: googleUrl(''), target: '_blank', rel: 'noopener noreferrer' }, 'Найти в Google');
  const tools = h('div', { class: 'gif-tools' }, google);
  const googleHint = h('p', { class: 'mk-google-hint' }, 'Там зажми картинку → «Поделиться» → Радовалка');
  input.addEventListener('input', () => { google.href = googleUrl(input.value.trim()); });
  const grid = h('div', { class: 'mk-gifs mk-imgs' }, h('p', { class: 'mk-wait' }, 'Напиши, что найти, — картинка уйдёт как обычное фото.'));
  const more = h('button', { type: 'button', class: 'btn mk-more', hidden: true }, 'Ещё картинки');
  const by = h('p', { class: 'mk-giphy' });
  let words = '';
  let page = 1;
  let seq = 0;
  let busy = false;

  const take = async (p, btn) => {
    if (busy) return;
    busy = true;
    btn.classList.add('is-busy');
    btn.setAttribute('aria-busy', 'true');
    const file = await fetchPicture(p);
    busy = false;
    btn.classList.remove('is-busy');
    btn.removeAttribute('aria-busy');
    if (!file) { toast('Эта картинка не скачивается — выбери другую'); return; }
    onFile(file);
  };
  const cell = (p) => {
    const btn = h('button', { type: 'button', class: 'mk-gif', 'aria-label': p.title ? `Картинка: ${p.title}` : 'Выбрать эту картинку' },
      h('img', { src: p.thumb, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }));
    btn.addEventListener('click', () => take(p, btn));
    return h('span', { class: 'mk-gif-cell' }, btn);
  };

  const load = async (append) => {
    const my = ++seq;
    more.hidden = true;
    if (!append) grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Ищу картинки…'));
    let list;
    try {
      list = await search(words, page);
      if (!Array.isArray(list)) list = [];
    } catch {
      if (my !== seq) return;
      if (append) { page -= 1; more.hidden = false; toast('Не загрузилось — попробуй ещё раз'); return; }
      grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Картинки не загрузились — попробуй ещё раз или найди в Google.'));
      return;
    }
    if (my !== seq) return;
    if (!append) grid.replaceChildren();
    if (!list.length && !append) { grid.append(h('p', { class: 'mk-wait' }, 'Ничего не нашлось — попробуй другие слова или найди в Google.')); return; }
    grid.append(...list.map(cell));
    by.textContent = BY[list[0]?.by] || '';
    more.hidden = list.length < FULL;
  };
  more.addEventListener('click', () => { page += 1; load(true); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    input.blur();
    if (!q) return;
    const my = ++seq;
    more.hidden = true;
    grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Ищу картинки…'));
    const w = await english(q);
    if (my !== seq) return;
    words = w;
    page = 1;
    load(false);
  });

  return {
    list: h('div', { class: 'gif-list' }, grid, more, by),
    dock: h('div', { class: 'mk-gif-panel mk-img-panel' }, tools, googleHint, form),
    tools,
  };
}
