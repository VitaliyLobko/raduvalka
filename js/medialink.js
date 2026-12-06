// Посилання на відео й музику в чаті: YouTube / YouTube Music — карточка з обкладинкою, ▶ грає тут же у вбудованому
// плеєрі (youtube-nocookie, лише після тапу); Spotify, TikTok… — карточка, що відкриває застосунок.
// Назву й автора дає сам YouTube (oEmbed) телефону напряму — наш сервер посилань не бачить
import { h } from './ui.js';

const YT_ID = /^[\w-]{11}$/;
const URLS = /https?:\/\/[^\s<>"«»]+[^\s<>"«».,;:!?)\]]/gi;
// Не YouTube, але теж «показати в чаті», а не хотілка
const OTHER = [
  [/(^|\.)spotify\.(com|link)$/, 'Spotify', '🎵'],
  [/^music\.apple\.com$/, 'Apple Music', '🎵'],
  [/(^|\.)soundcloud\.com$/, 'SoundCloud', '🎵'],
  [/(^|\.)deezer\.(com|page\.link)$/, 'Deezer', '🎵'],
  [/(^|\.)tidal\.com$/, 'Tidal', '🎵'],
  [/(^|\.)tiktok\.com$/, 'TikTok', '🎬'],
];
const hostOf = (u) => u.hostname.replace(/^(www|m)\./, '');
const parse = (raw) => { try { const u = new URL(String(raw || '').trim()); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } };

// «1m30s», «90s», «90» — секунди старту
function startOf(u) {
  const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
  const s = m ? (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0) : 0;
  return s > 0 ? s : 0;
}

export function ytOf(raw) {
  const u = parse(raw);
  if (!u) return null;
  const host = hostOf(u);
  let id = null;
  if (host === 'youtu.be') [id] = u.pathname.slice(1).split('/');
  else if (['youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    id = u.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(u.pathname)?.[1];
  }
  if (!id || !YT_ID.test(id)) return null;
  return { id, music: host === 'music.youtube.com', start: startOf(u) };
}

export const otherOf = (raw) => {
  const u = parse(raw);
  if (!u) return null;
  const host = hostOf(u);
  if (host === 'instagram.com' && /^\/(reel|reels|p)\//.test(u.pathname)) return ['Instagram', '🎬'];
  return OTHER.find(([re]) => re.test(host))?.slice(1) || null;
};

// Цим діляться в чат, а не в хотілки
export const isMediaLink = (raw) => !!(ytOf(raw) || otherOf(raw));

// Без міток стеження (?si=, &feature=…), щоб у полі й у листі не було хвоста
export function cleanMediaLink(raw) {
  const u = parse(raw);
  if (!u) return String(raw || '').trim();
  ['si', 'feature', 'pp', 'utm_source', 'utm_medium', 'utm_campaign', 'igsh'].forEach((k) => u.searchParams.delete(k));
  return u.href;
}

// ── Назва й автор з YouTube: пам'ятаємо в телефоні, щоб не питати щоразу
const META = 'radovalka:yt-meta';
const asked = new Map();
// Читаємо з localStorage раз на сесію: карточок у чаті й рядків плейлиста багато, розбирати JSON на кожну — зайве
let metaMem = null;
const metaStore = () => {
  if (!metaMem) { try { metaMem = JSON.parse(localStorage.getItem(META) || '{}'); } catch { metaMem = {}; } }
  return metaMem;
};
// Уже відома назва — одразу, без «Видео» → назва (рядок не стрибає)
export const ytKnown = (id) => metaStore()[id] || null;
export function ytMeta(id) {
  const known = ytKnown(id);
  if (known) return Promise.resolve(known);
  if (!asked.has(id)) {
    asked.set(id, fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.title) return null;
        // «Виконавець - Topic» — так YouTube Music підписує автоматичні треки
        const m = { t: String(j.title).slice(0, 200), a: String(j.author_name || '').replace(/ - Topic$/, '').slice(0, 120) };
        const all = metaStore();
        all[id] = m;
        const keys = Object.keys(all);
        keys.slice(0, Math.max(0, keys.length - 300)).forEach((k) => { delete all[k]; });
        try { localStorage.setItem(META, JSON.stringify(all)); } catch { /* приватне вікно — лише на цю сесію */ }
        return m;
      })
      .catch(() => null));
  }
  return asked.get(id);
}

// ── Один плеєр на весь чат: запустили інший — попередній згортається
let playing = null;
export function stopMedia() { playing?.(); playing = null; }

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M17 14v4a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V8.5A1.5 1.5 0 0 1 6.5 7H10"/></svg>';
const stop = (e) => e.stopPropagation();

// Обкладинка: пісні — 320×180 без чорних смуг (на екрані 76px), відео — 480×360 на всю ширину бульбашки
export const ytThumb = (y) => `https://i.ytimg.com/vi/${y.id}/${y.music ? 'mqdefault' : 'hqdefault'}.jpg`;

function ytCard(url, y) {
  const app = y.music ? 'YouTube Music' : 'YouTube';
  const title = h('b', { class: 'ml-title' }, y.music ? 'Песня' : 'Видео');
  const by = h('small', { class: 'ml-by' }, app);
  const card = h('div', { class: `ml-card${y.music ? ' is-music' : ''}`, onclick: stop });
  const btn = h('button', {
    type: 'button', class: 'ml-btn', 'aria-label': `Смотреть: ${y.music ? 'песня' : 'видео'} в ${app}`,
    onclick: (e) => { stop(e); play(card, y, title.textContent); },
  }, h('span', { class: 'ml-stage' },
    h('img', { class: 'ml-thumb', src: ytThumb(y), alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }),
    h('span', { class: 'ml-play', html: PLAY })));
  const fold = h('button', { type: 'button', class: 'ml-fold', onclick: (e) => { stop(e); stopMedia(); } }, 'Свернуть');
  card.append(btn, h('div', { class: 'ml-info' },
    h('span', { class: 'ml-text' }, title, by),
    fold,
    h('a', { class: 'ml-open', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Открыть в ${app}`, title: `Открыть в ${app}`, onclick: stop, html: OUT })));
  const name = (m) => {
    if (!m) return;
    title.textContent = m.t;
    by.textContent = m.a ? `${m.a} · ${app}` : app;
    btn.setAttribute('aria-label', `Смотреть: ${m.t}`);
  };
  const known = ytKnown(y.id);
  if (known) name(known);
  else ytMeta(y.id).then(name);
  return card;
}

// Вбудований плеєр YouTube 16:9 — і в чаті, і в плейлисті
export function ytPlayer(y, name) {
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0' });
  if (y.start) q.set('start', String(y.start));
  return h('div', { class: 'ml-player' }, h('iframe', {
    class: 'ml-frame', src: `https://www.youtube-nocookie.com/embed/${y.id}?${q}`, title: name || 'YouTube',
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin',
  }));
}

function play(card, y, name) {
  stopMedia();
  const player = ytPlayer(y, name);
  card.prepend(player);
  card.classList.add('is-playing');
  playing = () => { player.remove(); card.classList.remove('is-playing'); };
}

function otherCard(url, [app, icon]) {
  return h('a', { class: 'ml-card ml-other', href: url, target: '_blank', rel: 'noopener noreferrer', onclick: stop },
    h('span', { class: 'ml-icon', 'aria-hidden': 'true' }, icon),
    h('span', { class: 'ml-text' }, h('b', { class: 'ml-title' }, icon === '🎵' ? 'Песня для тебя' : 'Видео для тебя'), h('small', { class: 'ml-by' }, `Открыть в ${app}`)));
}

// Карточка для посилання або null — тоді це звичайне посилання
export function mediaCard(url) {
  const y = ytOf(url);
  if (y) return ytCard(url, y);
  const o = otherOf(url);
  return o ? otherCard(url, o) : null;
}

// Коротко про перше таке посилання в тексті — для рядка «Написать»: картинка, що це, звідки; назва — коли прийде
export function mediaPeek(text) {
  const url = (String(text || '').match(URLS) || []).find(isMediaLink);
  if (!url) return null;
  const y = ytOf(url);
  if (y) {
    return { url, thumb: `https://i.ytimg.com/vi/${y.id}/default.jpg`, name: y.music ? 'Песня' : 'Видео', app: y.music ? 'YouTube Music' : 'YouTube', meta: ytMeta(y.id) };
  }
  const [app, icon] = otherOf(url);
  return { url, icon, name: icon === '🎵' ? 'Песня' : 'Видео', app, meta: null };
}

// Усі такі посилання в тексті, без повторів — для плейлиста
export const mediaUrls = (text) => [...new Set(String(text || '').match(URLS) || [])].filter(isMediaLink);

// Карточки для всіх таких посилань у тексті (до трьох) — у чаті й у шторці листа
export function mediaBlock(text) {
  const cards = [...new Set(String(text || '').match(URLS) || [])].slice(0, 3).map(mediaCard).filter(Boolean);
  return cards.length ? h('div', { class: 'feed-media' }, ...cards) : null;
}
