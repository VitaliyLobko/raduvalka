// Розмітка листа, як у месенджерах: *жирний*, ~закреслений~, ||під стирашкою|| (код від домофона, сюрприз),
// =маркер=, °шепіт° (дрібно), ^крупно^.
// Мітки лежать у самому тексті (його шифрує телефон), тут — лише показ. Скрите не потрапляє в цитати, пошук,
// підказки ИИ і кнопки посилань: там замість нього 🪙 (plain)
import { h, toast, reduceMotion } from './ui.js';
import { sfx } from './sound.js';
import { send } from './api.js';

export const COIN = '🪙';
const SECRET = /\|\|(.+?)\|\|/g;
// * і ~ — як у WhatsApp: мітка притиснута до тексту, а зовні — не буква й не цифра (2*3*4 лишається як є)
const STYLE = /(^|[^\p{L}\p{N}*~=°^])([*~=°^])(?=\S)(.*?\S)\2(?=$|[^\p{L}\p{N}*~=°^])/gu;
const MAYBE = /[*~|=°^]/;
const TAG = { '*': 'b', '~': 's', '=': 'mark', '°': 'small', '^': 'big' };

function parseStyle(s) {
  const out = [];
  let last = 0;
  for (const m of s.matchAll(STYLE)) {
    // ^_^, *_* — смайлики, а не розмітка
    if (/^[\p{P}\p{S}\s]+$/u.test(m[3]) && !/\p{Extended_Pictographic}/u.test(m[3])) continue;
    const start = m.index + m[1].length;
    if (start > last) out.push({ t: 'text', v: s.slice(last, start) });
    out.push({ t: TAG[m[2]], kids: parseStyle(m[3]) });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}

// [{ t: 'text', v } | { t: 'b' | 's' | 'mark' | 'small' | 'big', kids } | { t: 'x', v }]
export function parse(text) {
  const s = String(text || '');
  const out = [];
  let last = 0;
  for (const m of s.matchAll(SECRET)) {
    if (m.index > last) out.push(...parseStyle(s.slice(last, m.index)));
    out.push({ t: 'x', v: m[1] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(...parseStyle(s.slice(last)));
  return out;
}

// Текст без міток; скрите — 🪙
export function plain(text) {
  const s = String(text || '');
  if (!MAYBE.test(s)) return s;
  const walk = (ts) => ts.map((x) => (x.t === 'text' ? x.v : x.t === 'x' ? COIN : walk(x.kids))).join('');
  return walk(parse(s));
}

// Що вже стерли на цьому телефоні: «<id листа>:<номер стирашки>» — відкрите лишається відкритим
const KEY = 'radovalka:scratched';
let opened = null;
const openSet = () => {
  if (!opened) { try { opened = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { opened = new Set(); } }
  return opened;
};
function remember(k) {
  const s = openSet();
  s.add(k);
  try { localStorage.setItem(KEY, JSON.stringify([...s].slice(-400))); } catch { /* приватне вікно — лише до перезапуску */ }
}

// Отриманий лист (чи записка конверта { id, text }): стерла — сказати серверу раз, відправник побачить «🪙 стёрла»
export const scratchOf = (l) => () => {
  if (!l?.id || l.tpl || l.scratched) return;
  l.scratched = Date.now();
  send(`letters/${l.id}`, 'PUT', { scratched: true }).catch(() => { l.scratched = null; });
};

// Вузли для показу. id — лист (щоб стерте лишалось стертим); mine — свій лист: скрите видно, на пунктирній підкладці.
// open — уже стерто (сервер памʼятає: стерла на іншому пристрої); onScratch — щойно стерли (сказати серверу).
// map — що зробити зі звичайним текстом (у стрічці — скоротити посилання)
export function rich(text, { id = null, mine = false, open = false, onScratch = null, map = (s) => s } = {}) {
  const s = String(text || '');
  if (!MAYBE.test(s)) return [map(s)];
  let n = 0;
  const walk = (ts) => ts.map((x) => {
    if (x.t === 'text') return map(x.v);
    if (x.t === 'x') {
      n += 1;
      const k = id != null ? `${id}:${n}` : null;
      return open && !mine ? openSecret(x.v, false) : secret(x.v, k, mine, onScratch);
    }
    return h(x.t === 'big' ? 'span' : x.t, { class: `rich-${x.t}` }, ...walk(x.kids));
  });
  return walk(parse(s));
}

// Відкрите скрите: тап — скопіювати (код не треба переписувати).
// quiet — щойно стерли: клік, що прийде слідом за пальцем, не копіює
function openSecret(v, mine, quiet = 0) {
  const born = performance.now();
  const copy = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (performance.now() - born < quiet) return;
    navigator.clipboard?.writeText(v).then(() => toast('Скопировано 📋'), () => {});
  };
  return h('span', {
    class: `rich-x is-open${mine ? ' is-mine' : ''}`, role: 'button', tabindex: '0', title: 'Скопировать',
    onclick: copy, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') copy(e); },
  }, v);
}

function secret(v, k, mine, onScratch) {
  if (mine || (k && openSet().has(k))) return openSecret(v, mine);
  // Сам текст — під золотом і невидимий (visibility: виділенням чи копіюванням його не дістати)
  const box = h('span', { class: 'rich-x is-shut', role: 'button', tabindex: '0', 'aria-label': 'Стирашка: потри пальцем, чтобы увидеть' },
    h('span', { class: 'rich-x-v', 'aria-hidden': 'true' }, v));
  const stop = (e) => e.stopPropagation();
  // Тап по пузирю навколо (розгорнути лист) — не з монетки
  box.addEventListener('click', (e) => { stop(e); e.preventDefault(); });
  let foil = null;
  let gone = false;
  const done = () => {
    if (gone) return;
    gone = true;
    if (k) remember(k);
    onScratch?.();
    sfx('pair');
    const fresh = openSecret(v, false, 600);
    fresh.classList.add('is-fresh');
    const old = foil?.c;
    if (old && !reduceMotion) {
      fresh.append(old);
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }).onfinish = () => old.remove();
    }
    box.replaceWith(fresh);
  };
  // З клавіатури (ноутбук) терти нічим — Enter відкриває
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } });
  box.addEventListener('pointerdown', (e) => {
    stop(e);
    if (!foil) foil = coat(box, done);
    foil.down(e);
  });
  return box;
}

// Золото поверх скритого: тремо — стирається; стерли більше половини — відкрито
function coat(box, done) {
  const r = box.getBoundingClientRect();
  const W = Math.max(8, r.width); const H = Math.max(8, r.height);
  const dpr = Math.min(2, devicePixelRatio || 1);
  const c = h('canvas', { class: 'rich-x-foil' });
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const gold = g.createLinearGradient(0, 0, W, H);
  [[0, '#A8761E'], [0.22, '#F3CF6A'], [0.45, '#C8952C'], [0.7, '#FBE08A'], [1, '#C99634']].forEach(([o, col]) => gold.addColorStop(o, col));
  g.fillStyle = gold;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 40; i += 1) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,248,210,.4)' : 'rgba(110,70,10,.25)'; g.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2); }
  box.append(c);
  box.classList.add('is-rubbing');
  g.globalCompositeOperation = 'destination-out';
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = Math.max(14, H * 0.7);
  const probe = document.createElement('canvas'); probe.width = 32; probe.height = 12;
  const pg = probe.getContext('2d', { willReadFrequently: true });
  const cleared = () => { pg.clearRect(0, 0, 32, 12); pg.drawImage(c, 0, 0, 32, 12); const d = pg.getImageData(0, 0, 32, 12).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) k += 1; return k / 384; };
  let last = null; let noisy = 0; let check = 0; let over = false;
  const pt = (e) => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * (W / b.width), (e.clientY - b.top) * (H / b.height)]; };
  const rub = (e) => {
    const p = pt(e);
    g.beginPath(); g.moveTo(...(last || p)); g.lineTo(...p); g.stroke();
    last = p;
    const now = performance.now();
    if (now - noisy > 110) { noisy = now; sfx('line'); if (navigator.vibrate) navigator.vibrate(4); }
    if (now - check > 200) { check = now; if (cleared() > 0.5) finish(); }
  };
  const finish = () => { if (!over) { over = true; done(); } };
  c.addEventListener('pointermove', (e) => { if (!over && c.hasPointerCapture(e.pointerId)) rub(e); });
  const up = () => { last = null; if (!over && cleared() > 0.5) finish(); };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
  return {
    c,
    down: (e) => {
      if (over) return;
      e.preventDefault();
      try { c.setPointerCapture(e.pointerId); } catch { /* палець уже відпущено */ }
      last = null;
      rub(e);
    },
  };
}
