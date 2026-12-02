// «🔍 Найти в письмах»: шторка з рядком пошуку й списком знайденого; тап — чат догортає до листа, і він світиться.
// Шукаємо на телефоні (листи зашифровані): спершу в уже завантаженому, тим часом дотягуємо всю історію сторінками
import { h, cap, hhmm, dayMonth, dayMonthYear } from './ui.js';
import { who } from './data.js';
import { findInLetters, feedHasMore, loadOlderLetters, jumpToLetter } from './feed.js';

const SHOW_MAX = 100;
const AROUND = 36;

const fold = (s) => s.toLowerCase().replace(/ё/g, 'е');

function when(at) {
  const d = new Date(at);
  const t = new Date();
  if (d.toDateString() === t.toDateString()) return `сегодня, ${hhmm(at)}`;
  t.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return `вчера, ${hhmm(at)}`;
  return `${d.getFullYear() === new Date().getFullYear() ? dayMonth(at) : dayMonthYear(at)}, ${hhmm(at)}`;
}

// Шматок навколо першого збігу, слово — у <mark>; вузлами, не innerHTML: текст листа — не розмітка
function snippet(text, q) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const i = fold(flat).indexOf(fold(q.replace(/\s+/g, ' ').trim()));
  if (i < 0) return [flat.slice(0, AROUND * 2)];
  const n = q.replace(/\s+/g, ' ').trim().length;
  const from = Math.max(0, i - AROUND);
  const to = Math.min(flat.length, i + n + AROUND * 1.5);
  return [`${from ? '…' : ''}${flat.slice(from, i)}`, h('mark', {}, flat.slice(i, i + n)), `${flat.slice(i + n, to)}${to < flat.length ? '…' : ''}`];
}

export function openSearch() {
  document.querySelector('.search-sheet')?.remove();
  const partner = cap(who().partner);
  let closed = false;
  let timer = 0;
  let loading = feedHasMore();
  let failed = false;
  const input = h('input', {
    type: 'search', class: 'search-input', maxlength: '80', placeholder: 'Слово или фраза', 'aria-label': 'Что найти в письмах',
    enterkeyhint: 'search', autocomplete: 'off', oninput: () => { clearTimeout(timer); timer = setTimeout(paint, 200); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } },
  });
  const status = h('p', { class: 'search-status', 'aria-live': 'polite' });
  const list = h('ul', { class: 'search-list' });
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const backdrop = h('div', { class: 'backdrop', onclick: () => close() });
  const el = h('div', { class: 'sheet search-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Найти в письмах' },
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'duel-head' },
        h('h2', {}, '🔍 Найти в письмах'),
        h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕')),
      input, status, list));
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    el.remove();
    backdrop.remove();
    document.removeEventListener('keydown', onKey, true);
  }
  function paint() {
    if (closed) return;
    const q = input.value;
    const tail = loading ? ' Ищу и в старых письмах…' : failed ? ' Старые письма не загрузились — нет связи.' : '';
    if (q.trim().length < 2) {
      list.replaceChildren();
      status.textContent = `Напиши хотя бы две буквы.${tail}`;
      return;
    }
    const found = findInLetters(q);
    status.textContent = `${found.length ? `Найдено: ${found.length}${found.length > SHOW_MAX ? `, показываю ${SHOW_MAX} новых` : ''}.` : 'Ничего не нашлось.'}${tail}`;
    list.replaceChildren(...found.slice(0, SHOW_MAX).map((f) => h('li', {},
      h('button', {
        type: 'button', class: `search-hit${f.mine ? ' is-mine' : ''}`,
        onclick: () => { close(); setTimeout(() => jumpToLetter(f.key), 0); },
      },
        h('span', { class: 'search-hit-meta' }, `${f.mine ? 'Ты' : partner}${f.what ? ` · ${f.what}` : ''} · ${when(f.at)}`),
        h('span', { class: 'search-hit-text' }, ...snippet(f.text, q))))));
  }
  // Уся історія — сторінками у фоні; після кожної — оновити знайдене
  (async () => {
    try {
      while (!closed && feedHasMore()) {
        await loadOlderLetters();
        paint();
      }
    } catch {
      failed = true;
    }
    loading = false;
    paint();
  })();
  document.body.append(backdrop, el);
  document.addEventListener('keydown', onKey, true);
  paint();
  input.focus();
}
