// Рисунок у чаті: аркуш, що вперше малюється на очах, «ещё раз» і перегляд на весь екран. Іде звичайним файлом (files.js)
import { h, toast, reduceMotion, LINE_IC } from './ui.js';
import { API, authFetch } from './api.js';
import { openBlob } from './seal.js';
import { newYear } from './icons.js';

export const DRAW_TYPE = 'application/x-rad-draw';
export const isDraw = (m) => m?.file?.t === DRAW_TYPE;

// Файл — як прийшов (зашифрований) — у кеші телефона: переписка не тягне його щозапуску
const CACHE = 'draw-radovalka';
const CACHE_MAX = 60;
const ready = new Map();
export function drawingOf(m) {
  if (!ready.has(m.id)) ready.set(m.id, load(m.id).catch((e) => { ready.delete(m.id); throw e; }));
  return ready.get(m.id);
}
async function load(id) {
  const url = `${API}/api/memes/${id}/file`;
  const cache = self.caches ? await caches.open(CACHE).catch(() => null) : null;
  let res = await cache?.match(url).catch(() => null);
  if (!res) {
    res = await authFetch(url, { cache: 'no-store' });
    if (!res.ok) throw Object.assign(new Error(`api ${res.status}`), { status: res.status });
    if (cache) {
      const copy = res.clone();
      cache.put(url, copy).then(async () => { const keys = await cache.keys(); await Promise.all(keys.slice(0, Math.max(0, keys.length - CACHE_MAX)).map((k) => cache.delete(k))); }).catch(() => {});
    }
  }
  const [{ cleanDrawing }, blob] = await Promise.all([import('./drawink.js'), res.blob().then(openBlob)]);
  return cleanDrawing(JSON.parse(await blob.text()));
}

// Чиї рисунки вже програлись на цьому телефоні
const SEEN = 'radovalka:draw-seen';
const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { return []; } };
const markSeen = (id) => { try { localStorage.setItem(SEEN, JSON.stringify([...seen().filter((x) => x !== id), id].slice(-80))); } catch { /* приватне вікно */ } };

let io = null;
const onSight = new WeakMap();
function watch(el, fn) {
  io ||= new IntersectionObserver((list) => list.forEach(({ target, intersectionRatio, isIntersecting }) => {
    if (isIntersecting) onSight.get(target)?.(intersectionRatio);
  }), { rootMargin: '200px 0px', threshold: [0, 0.99] });
  onSight.set(el, fn);
  io.observe(el);
}

// Поки рисунок малюється, стрічка може перезібрати рядок (зняти «новое», прочитане) — картка лишається та сама, показ не рветься
const showing = new Map();

export function drawCard(m) {
  if (!m.gone && showing.has(m.id)) return showing.get(m.id);
  if (m.gone) return h('p', { class: 'meme-gone' }, '✏️ Рисунок удалён, чтобы освободить место');
  const canvas = h('canvas', { class: 'doodle-pic', width: '4', height: '5', role: 'img', 'aria-label': 'Рисунок от руки' });
  const again = h('button', { type: 'button', class: 'doodle-again', disabled: true }, h('span', { 'aria-hidden': 'true', html: LINE_IC.again }), h('span', { class: 'doodle-word' }, 'ещё раз'));
  const open = h('button', { type: 'button', class: 'doodle-open', 'aria-label': 'Открыть рисунок на весь экран' }, canvas);
  const card = h('div', { class: 'doodle-card' }, open, again);
  let p = null;
  let busy = false;
  const word = (t) => { again.lastChild.textContent = t; };
  const rest = () => { showing.delete(m.id); word('ещё раз'); };
  const play = () => { showing.set(m.id, card); word('рисует…'); p.play(rest, newYear() && !reduceMotion); };
  const start = async () => {
    if (p || busy) return;
    busy = true;
    try {
      const [{ painter }, d] = await Promise.all([import('./drawink.js'), drawingOf(m)]);
      const t = painter(canvas);
      t.size(canvas.clientWidth || 180);
      card.classList.toggle('is-dark', !!d.dark && !d.glass);
      card.classList.toggle('is-glass', !!d.glass);
      const show = !m.mine && !reduceMotion && !seen().includes(m.id);
      await t.set(d, show);
      p = t;
      again.disabled = false;
      card.classList.add('is-ready');
      word('ещё раз');
      // Чужий, ще не бачений — малюється на очах, щойно його видно цілком (і не під відкритим вікном)
      if (show) {
        const go = () => {
          if (!card.isConnected) return;
          if (seen().includes(m.id)) { if (!showing.has(m.id)) p.redraw(); return; }
          const r = canvas.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (document.visibilityState !== 'visible' || !card.contains(at)) { setTimeout(go, 700); return; }
          markSeen(m.id);
          play();
        };
        go();
      }
    } catch (e) {
      word(e?.status === 404 ? 'рисунка уже нет' : 'не загрузился — нажми');
      again.disabled = e?.status === 404;
    } finally { busy = false; }
  };
  again.addEventListener('click', (e) => { e.stopPropagation(); if (p) play(); else start(); });
  open.addEventListener('click', (e) => { e.stopPropagation(); if (p) { markSeen(m.id); p.stop(); p.redraw(); rest(); showDrawing(m); } else start(); });
  watch(open, start);
  return card;
}

const showDrawing = async (m) => viewDrawing(await drawingOf(m), m.id.slice(-6));
// live — одразу малюється на очах, flame — з бенгальським вогнем (проби з «Отладки»)
export async function viewDrawing(d, name, live = false, flame = newYear() && !reduceMotion) {
  const { painter, drawingBlob } = await import('./drawink.js');
  const canvas = h('canvas', { class: 'doodle-full', role: 'img', 'aria-label': 'Рисунок от руки' });
  const p = painter(canvas);
  // Скло можна протерти пальцем: лише на цьому екрані, «Ещё раз» — знову замерзає
  let mine = null;
  const own = () => (now = { ...d, s: [...d.s] });
  let now = null;
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 800, (e.clientY - r.top) / r.height * 1000, 0]; };
  if (d.glass) {
    canvas.classList.add('is-glass');
    canvas.addEventListener('click', (e) => e.stopPropagation());
    canvas.addEventListener('pointerdown', (e) => { if (p.playing || mine) return; canvas.setPointerCapture?.(e.pointerId); mine = [0, 46, spot(e)]; now.s.push(mine); p.drag(mine); });
    canvas.addEventListener('pointermove', (e) => { if (!mine) return; (e.getCoalescedEvents?.() || [e]).forEach((q) => mine[2].push(...spot(q))); p.drag(mine); });
    const up = () => { if (mine) p.commit(mine); mine = null; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  }
  const close = () => { p.stop(); view.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const act = (text, run) => h('button', { type: 'button', class: 'feed-full-save', onclick: (e) => { e.stopPropagation(); run(e.currentTarget); } }, text);
  const view = h('div', { class: 'photo-view feed-full', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Рисунок', onclick: close },
    h('div', { class: 'feed-full-frame' }, canvas),
    d.glass ? h('p', { class: 'doodle-wipe' }, 'Стекло можно протереть пальцем') : null,
    h('div', { class: 'feed-full-acts' }, act('↻ Ещё раз', async () => { mine = null; if (d.glass) await p.set(own(), true); p.play(undefined, flame); }), act('⬇ Сохранить', async () => {
      try {
        const url = URL.createObjectURL(await drawingBlob(d));
        const a = h('a', { href: url, download: `radovalka-risunok-${name}.jpg`, hidden: true });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch { toast('Не сохранилось'); }
    })),
    h('button', { type: 'button', class: 'photo-view-close', 'aria-label': 'Закрыть' }, '✕'));
  document.addEventListener('keydown', onKey);
  document.body.append(view);
  p.size(canvas.clientWidth);
  await p.set(own(), live);
  if (!view.isConnected) return;
  if (live) p.play(undefined, flame);
  view.querySelector('.photo-view-close').focus();
}
