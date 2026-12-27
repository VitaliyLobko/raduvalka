// «Наш плейлист»: пісні з листів обох — файлом і посиланням, плюс YouTube / YouTube Music і музика посиланнями з переписки.
// Свої — усі, отримані — лише вже відкриті (так віддає сервер і так бачить пошук). Текст листів зашифрований, тож посилання
// з переписки шукає телефон: спершу в уже завантаженому чаті, потім старші сторінки у фоні, поки шторка відкрита.
// Файл качається й розшифровується лише з тапу; YouTube грає тут же (youtube-nocookie). «Слушать подряд» — файли
import { send } from './api.js';
import { h } from './ui.js';
import { DATA } from './data.js';
import { chatMedia, feedReady, feedHasMore, loadOlderLetters } from './feed.js';
import { ytOf, otherOf, ytKnown, ytMeta, ytPlayer, stopMedia } from './medialink.js';

// Назва з тегу пісні — запамʼятовуємо після першого прослуховування, щоб наступного разу рядок одразу був з назвою
const TAGS = 'radovalka:songtags';
const tagKey = (s) => `${s.id}:${s.media?.f || 0}`;
const tags = () => { try { return JSON.parse(localStorage.getItem(TAGS)) || {}; } catch { return {}; } };
function rememberTag(key, name) {
  try {
    const all = tags();
    all[key] = name;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete all[k];
    localStorage.setItem(TAGS, JSON.stringify(all));
  } catch { /* приватне вікно — просто без памʼяті */ }
}

const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
const EMPTY = 'Пока песен нет. Отправь в чат ссылку из YouTube или YouTube Music — или приложи песню к письму: «＋ → В конверт», потом 🎵. Всё появится здесь.';

// Рядок плейлиста з пісні сервера чи посилання з переписки: file — файл у листі, tube — YouTube, out — інший сервіс
function fromServer(s, ea) {
  const a = s.media || {};
  const base = { id: s.id, mine: s.mine, at: s.at, opened: s.opened, liked: s.liked };
  if (a.k !== 'link') return { ...base, key: `f:${tagKey(s)}`, kind: 'file', s };
  const url = ea.songLink(a.url);
  const y = url && ytOf(url);
  if (y) return { ...base, key: `y:${y.id}`, kind: 'tube', url, y };
  return { ...base, key: `o:${url || tagKey(s)}`, kind: 'out', url, app: url ? ea.service(url) : null };
}
function fromChat(c) {
  const y = ytOf(c.url);
  if (y) return { ...c, key: `y:${y.id}`, kind: 'tube', y };
  const o = otherOf(c.url);
  // TikTok, Instagram — відео, не пісні
  return o?.[1] === '🎵' ? { ...c, key: `o:${c.url}`, kind: 'out', app: o[0] } : null;
}

export async function openPlaylist() {
  const ea = await import('./envattach.js');
  const list = h('div', { class: 'pl-list', 'aria-live': 'polite' }, h('p', { class: 'ea-wait' }, 'Собираю песни…'));
  const allBtn = h('button', { type: 'button', class: 'btn btn-primary pl-all', hidden: true }, '▶ Слушать подряд');
  const mixBtn = h('button', { type: 'button', class: 'btn pl-shuffle', hidden: true }, '🔀 Вперемешку');
  // Грає одна пісня: програвач — під її рядком на всю ширину, ▶ рядка тим часом схована
  let current = null;
  const stopCurrent = () => {
    if (!current) return;
    current.p?.stop();
    current.row.player.replaceChildren();
    current.row.slot.hidden = false;
    current = null;
  };
  const close = () => {
    stopCurrent();
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    sheet.remove();
  };
  const onKey = (e) => {
    if (e.key !== 'Escape' || [...document.querySelectorAll('[role=dialog]')].pop() !== sheet) return;
    e.stopPropagation();
    close();
  };
  const backdrop = h('div', { class: 'backdrop pl-shade', onclick: close });
  const sheet = h('div', { class: 'sheet pl-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Наш плейлист' },
    h('div', { class: 'write-head' },
      h('h2', {}, '🎵 Наш плейлист'),
      h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕')),
    h('div', { class: 'pl-btns' }, allBtn, mixBtn),
    list);
  document.body.append(backdrop, sheet);
  document.addEventListener('keydown', onKey, true);

  let songs;
  try {
    [songs] = await Promise.all([send('letters/songs', 'GET'), feedReady().catch(() => {})]);
  } catch {
    list.replaceChildren(h('p', { class: 'ea-wait' }, 'Нет связи — плейлист не загрузился'));
    return;
  }
  if (!sheet.isConnected) return;
  const server = songs.map((s) => fromServer(s, ea));

  const them = DATA.side === 'vona' ? 'от него' : 'от неё';
  const known = tags();
  // Рядки живуть усю шторку: нова сторінка листів лише додає свої, а той, що грає, не перестворюється
  const rows = new Map();
  let files = [];
  const play = async (e, next) => {
    const row = rows.get(e.key);
    stopCurrent();
    stopMedia();
    const mine = { row, p: null };
    current = mine;
    row.slot.hidden = true;
    if (e.kind === 'tube') {
      row.player.replaceChildren(ytPlayer(e.y, row.title.textContent));
      row.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    row.player.replaceChildren(h('span', { class: 'pl-wait' }, 'Загружаю…'));
    try {
      const p = await ea.renderAttach({ id: e.s.id, media: e.s.media }, { onEnd: next });
      // Поки качалось, вибрали іншу чи закрили — ця вже не потрібна
      if (current !== mine || !sheet.isConnected) { p.stop(); return; }
      mine.p = p;
      row.player.replaceChildren(p.el);
      p.play?.();
      p.tagged?.then((name) => {
        if (!name) return;
        row.title.textContent = name;
        rememberTag(tagKey(e.s), name);
      });
      row.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch {
      if (current !== mine) return;
      row.player.replaceChildren(h('span', { class: 'pl-wait' }, 'Не загрузилось — нажми ▶ ещё раз'));
      row.slot.hidden = false;
      current = null;
    }
  };
  // Черга: файли по черзі; кінець пісні вмикає наступну
  const playQueue = (q, i = 0) => { if (i < q.length) play(q[i], () => playQueue(q, i + 1)); };
  const mixed = () => { const q = [...files]; for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } return q; };

  function rowOf(e) {
    const a = e.s?.media || {};
    let title;
    let icon;
    let app = '';
    if (e.kind === 'tube') {
      app = e.y.music ? 'YouTube Music' : 'YouTube';
      title = ytKnown(e.y.id)?.t || (e.y.music ? 'Песня' : 'Видео');
      icon = h('img', { class: 'pl-thumb', src: `https://i.ytimg.com/vi/${e.y.id}/mqdefault.jpg`, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    } else if (e.kind === 'out') {
      title = `Песня в ${e.app || 'ссылке'}`;
      icon = h('span', { class: 'pl-icon', 'aria-hidden': 'true' }, '🔗');
    } else {
      title = known[tagKey(e.s)] || (e.mine && a.n) || 'Песня'; // ім'я файла — лише у своїх
      icon = h('span', { class: 'pl-icon', 'aria-hidden': 'true' }, '🎵');
    }
    const meta = [e.mine ? 'от тебя' : them, day(e.at), app, e.mine && !e.opened ? 'ещё не открыли' : '', e.liked ? '❤️' : '']
      .filter(Boolean).join(' · ');
    let btn = null;
    if (a.gone) btn = h('span', { class: 'pl-wait' }, 'файл удалён');
    else if (e.kind === 'out') btn = e.url ? h('a', { class: 'mk-chip pl-play', href: e.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Слушать по ссылке' }, '▶') : null;
    else btn = h('button', { type: 'button', class: 'mk-chip pl-play', 'aria-label': e.kind === 'tube' ? 'Смотреть' : 'Слушать', onclick: () => play(e) }, '▶');
    const slot = h('div', { class: 'pl-slot' }, btn);
    const player = h('div', { class: 'pl-player' });
    const titleEl = h('b', { class: 'pl-title' }, title);
    const el = h('div', { class: `pl-row${e.mine ? ' is-mine' : ''}` },
      icon,
      h('div', { class: 'pl-main' }, titleEl, h('small', { class: 'pl-meta' }, meta)),
      slot,
      player);
    if (e.kind === 'tube' && !ytKnown(e.y.id)) ytMeta(e.y.id).then((m) => { if (m) titleEl.textContent = m.t; });
    return { el, slot, player, title: titleEl };
  }

  const more = h('p', { class: 'pl-wait pl-more' }, 'Ищу песни в старых письмах…');
  // Свіже зверху; одна й та сама пісня — один раз (найновіший лист)
  function paint(done) {
    const seen = new Set();
    const all = [...server, ...chatMedia().map(fromChat).filter(Boolean)]
      .sort((x, y) => y.at - x.at)
      .filter((e) => (seen.has(e.key) ? false : seen.add(e.key)));
    const els = all.map((e) => {
      if (!rows.has(e.key)) rows.set(e.key, rowOf(e));
      return rows.get(e.key).el;
    });
    // Рядок, що став дублем новішого, — геть (з програвачем, якщо грав)
    const keep = new Set(els);
    if (current && !keep.has(current.row.el)) stopCurrent();
    for (const el of [...list.children]) if (!keep.has(el)) el.remove();
    // Нові — на своє місце між наявними: наявні не рухаються, тож вбудований плеєр не перезавантажується
    let at = list.firstChild;
    for (const el of els) {
      if (el === at) at = at.nextSibling;
      else list.insertBefore(el, at);
    }
    if (!els.length) list.append(done ? h('p', { class: 'pl-empty' }, EMPTY) : h('p', { class: 'ea-wait' }, 'Собираю песни…'));
    else if (!done) list.append(more);
    files = all.filter((e) => e.kind === 'file' && !e.s.media.gone);
    allBtn.hidden = files.length < 2;
    mixBtn.hidden = files.length < 2;
  }
  allBtn.onclick = () => playQueue(files);
  mixBtn.onclick = () => playQueue(mixed());

  paint(!feedHasMore());
  // Уся переписка — сторінками у фоні, як пошук; закрили шторку — зупиняємось
  try {
    while (sheet.isConnected && feedHasMore()) {
      await loadOlderLetters();
      if (sheet.isConnected) paint(!feedHasMore());
    }
  } catch { /* нема зв'язку — лишається те, що знайшлось */ }
  if (sheet.isConnected) paint(true);
}
