// Вкладка «Картинки» в шторці «Гифка»: пошук картинок (Brave, через воркер), сітка превʼю, тап — картинку
// тягне воркер (wish-image), далі вона йде як звичайне фото (onFile → редактор фото з підписом)
import { get, postBlob } from './api.js';
import { h, toast } from './ui.js';

const PAGE = 12;
const cache = new Map();
const search = (q) => {
  const key = q.toLowerCase();
  if (!cache.has(key)) cache.set(key, get(`images?q=${encodeURIComponent(q)}`).catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
};
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

// Оригінал із сайту; сайт не віддав (заборона, завеликий) — превʼю з проксі Brave, менше, але завжди є
async function fetchPicture(p) {
  for (const url of [p.url, p.thumb]) {
    const blob = await postBlob('wish-image', { url }).catch(() => null);
    if (blob?.size && EXT[blob.type]) return new File([blob], `picture.${EXT[blob.type]}`, { type: blob.type });
  }
  return null;
}

export function imagePanel(onFile) {
  const input = h('input', { type: 'search', maxlength: '80', placeholder: 'Например, котик в пледе', 'aria-label': 'Найти картинку', enterkeyhint: 'search' });
  const form = h('form', { class: 'mk-gif-search', role: 'search' }, input, h('button', { type: 'submit', class: 'btn', 'aria-label': 'Искать' }, '🔎'));
  const grid = h('div', { class: 'mk-gifs mk-imgs' }, h('p', { class: 'mk-wait' }, 'Напиши, что найти, — картинка уйдёт как обычное фото.'));
  const more = h('button', { type: 'button', class: 'btn mk-more', hidden: true }, 'Ещё картинки');
  let list = [];
  let shown = 0;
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
  const page = () => {
    grid.append(...list.slice(shown, shown + PAGE).map(cell));
    shown = Math.min(list.length, shown + PAGE);
    more.hidden = shown >= list.length;
  };
  more.addEventListener('click', page);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    input.blur();
    if (!q) return;
    const my = ++seq;
    more.hidden = true;
    grid.replaceChildren(h('p', { class: 'mk-wait' }, 'Ищу картинки…'));
    try {
      const got = await search(q);
      if (my !== seq) return;
      list = Array.isArray(got) ? got : [];
    } catch (err) {
      if (my !== seq) return;
      grid.replaceChildren(h('p', { class: 'mk-wait' }, err.status === 503
        ? 'Поиск картинок ещё не подключён.'
        : 'Картинки не загрузились — попробуй ещё раз.'));
      return;
    }
    shown = 0;
    grid.replaceChildren();
    if (!list.length) { grid.append(h('p', { class: 'mk-wait' }, 'Ничего не нашлось — попробуй другие слова.')); return; }
    page();
  });

  return {
    el: h('div', { class: 'mk-gif-panel mk-img-panel' }, form, grid, more, h('p', { class: 'mk-giphy' }, 'Картинки из поиска Brave')),
  };
}
