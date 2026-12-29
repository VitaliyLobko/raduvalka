// Екран «Рисунок»: світлий чи темний аркуш, фото під ним, кольори, товщина, гумка, скасування; чернетка лишається в телефоні
import { DATA, who } from './data.js';
import { h, toast, LINE_IC, lineIcon } from './ui.js';
import { writeDecor } from './depth.js';
import { painter, cleanDrawing, COLORS, WIDTHS, W, H } from './drawink.js';
import { DRAW_TYPE } from './drawcard.js';
import { STAMPS, swatch } from './drawbrush.js';
import { GLASS, viewUrl } from './drawglass.js';
import { snowSeason } from './snowball.js';

const IC = {
  rub: lineIcon('<path d="m4 15 9-10 7 6-8 9H8z"/><path d="m8.5 10 7 6M6 20h14"/>'),
  undo: lineIcon('<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.5 5.500 0 0 1 0 11H9"/>'),
  moon: lineIcon('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'),
};
const FLAKE = lineIcon('<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500M4 11l3.300-.9-.9-3.300M20 13l-3.300.9.9 3.300M20 11l-3.300-.9.9-3.300M4 13l3.300.9-.9 3.300"/>');
const UP = lineIcon('<path d="m6 15 6-6 6 6"/>');
const KINDS = [['pen', 'Перо'], ['mark', 'Маркер'], ['glit', 'Блёстки'], ['stamp', 'Штампы']];
const STAMP_NAMES = ['Сердечки', 'Звёзды', 'Снежинки'];
const NAMES = ['Тёмный', 'Розовый', 'Жёлтый', 'Зелёный', 'Голубой', 'Фиолетовый'];
const draftKey = () => `radovalka:draw-draft:${DATA.side}`;
// Точку ближче не беремо: менше даних, а лінія та сама
const STEP = 3;

// Фото під аркуш: обрізане по центру під W×H
export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image();
    i.src = url;
    await i.decode();
    const c = h('canvas', { width: String(W), height: String(H) });
    const k = Math.max(W / i.naturalWidth, H / i.naturalHeight);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, W, H);
    x.drawImage(i, (W - i.naturalWidth * k) / 2, (H - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

export async function openDraw({ sent, re = null } = {}) {
  if (document.querySelector('.doodle-sheet')) return;
  let d = { v: 1, dark: 0, bg: null, s: [] };
  try { d = cleanDrawing(JSON.parse(localStorage.getItem(draftKey()))); } catch { /* чернетки нема */ }
  let color = 1;
  let width = 1;
  let rub = false;
  let kind = 'pen';
  let figure = 'heart';
  let undone = [];
  let stroke = null;
  let pid = null;
  let lastT = 0;
  let sending = false;

  const canvas = h('canvas', { class: 'doodle-pad', 'aria-label': 'Лист для рисунка' });
  const p = painter(canvas);
  const go = h('button', { type: 'button', class: 'btn btn-primary' }, `Отправить ${who().toWhom}`);
  const btn = (label, icon, run) => h('button', { type: 'button', class: 'doodle-tool', 'aria-label': label, title: label, html: icon, onclick: run });
  const dots = COLORS.light.map((c, i) => h('button', { type: 'button', class: 'doodle-color', role: 'radio', 'aria-label': NAMES[i], onclick: () => { color = i; rub = false; paint(); } }));
  const sizes = WIDTHS.map((w, i) => h('button', { type: 'button', class: 'doodle-tool doodle-size', role: 'radio', 'aria-label': ['Тонкая', 'Средняя', 'Толстая', 'Очень толстая'][i], onclick: () => { width = i; paint(); } }, h('i', { style: `--d:${6 + i * 5}px` })));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try { d.bg = await shrinkPhoto(f); if (d.glass) d.glass = 'photo'; await p.set(d); keep(); paint(); } catch { toast('Это фото не открылось'); }
  } });
  const photo = btn('Фото под рисунок', LINE_IC.gallery, async () => { if (!d.bg) { file.click(); return; } d.bg = null; await p.set(d); keep(); paint(); toast('Фото убрано'); });
  const moon = btn('Тёмный лист', IC.moon, async () => { if (d.glass) { d.glass = ''; d.dark = 1; } else d.dark = d.dark ? 0 : 1; await p.set(d); keep(); paint(); });
  // Скло: замість кольорів — що за вікном; темний аркуш лишаємо для тих, у кого ще стара Радовалка
  const pickGlass = async (k) => { d.glass = k; if (k) d.dark = 1; keep(); paint(); await p.set(d); };
  const flake = snowSeason() || d.glass ? btn('Замёрзшее стекло', FLAKE, async () => { if (d.glass) { d.dark = 0; await pickGlass(''); } else await pickGlass('lights'); }) : null;
  const views = GLASS.map(([k, name]) => h('button', { type: 'button', class: `doodle-view${k === 'photo' ? ' is-photo' : ''}`, role: 'radio', style: k === 'photo' ? null : `--v:url(${viewUrl(k)})`, onclick: () => { if (k === 'photo' && (!d.bg || d.glass === 'photo')) file.click(); else pickGlass(k); } }, name));
  const eraser = btn('Ластик', IC.rub, () => { rub = !rub; paint(); });
  const undo = btn('Отменить последнюю линию', IC.undo, () => { if (stroke || !d.s.length) return; undone.push(d.s.pop()); p.redraw(); keep(); paint(); });
  const redo = btn('Вернуть линию', IC.undo, () => { if (stroke || !undone.length) return; d.s.push(undone.pop()); p.redraw(); keep(); paint(); });
  redo.classList.add('is-redo');
  // Пензель: одна кнопка в ряду, решта — в панелі над кольорами
  const hand = () => (kind === 'stamp' ? figure : kind);
  const sample = h('canvas', { 'aria-hidden': 'true' });
  const brushBtn = h('button', { type: 'button', class: 'doodle-brush', 'aria-label': 'Кисть и толщина', title: 'Кисть и толщина', 'aria-expanded': 'false', onclick: () => { fold(!panel.hidden); paint(); } }, sample, h('span', { 'aria-hidden': 'true', html: UP }));
  const kinds = KINDS.map(([k, name]) => h('button', { type: 'button', class: 'doodle-kind', role: 'radio', onclick: () => { kind = k; rub = false; paint(); } }, h('canvas', { 'aria-hidden': 'true' }), name));
  const figures = STAMPS.map((k, i) => h('button', { type: 'button', class: 'doodle-tool doodle-figure', role: 'radio', 'aria-label': STAMP_NAMES[i], onclick: () => { figure = k; paint(); } }, h('canvas', { 'aria-hidden': 'true' })));
  const kindRow = h('div', { class: 'doodle-kinds', role: 'radiogroup', 'aria-label': 'Кисть' }, ...kinds);
  const figureRow = h('div', { class: 'doodle-sizes', role: 'radiogroup', 'aria-label': 'Штамп' }, ...figures);
  const panel = h('div', { class: 'craft-paper doodle-panel', hidden: true }, kindRow,
    h('div', { class: 'doodle-pair' }, figureRow, h('div', { class: 'doodle-sizes', role: 'radiogroup', 'aria-label': 'Толщина' }, ...sizes)));
  const fold = (shut) => { panel.hidden = shut; brushBtn.setAttribute('aria-expanded', String(!shut)); };
  const samples = () => {
    const c = COLORS.light[color];
    swatch(sample, d.glass ? 'pen' : hand(), c, 38, 30);
    if (panel.hidden && panel.dataset.c) return;
    panel.dataset.c = '1';
    kinds.forEach((b, i) => swatch(b.firstChild, i === 3 ? figure : KINDS[i][0], c, 56, 32));
    figures.forEach((b, i) => swatch(b.firstChild, STAMPS[i], c, 28, 28));
  };

  // Чернетка: з фото може не влізти в сховище — тоді без нього
  let keepT = 0;
  const keepNow = () => {
    clearTimeout(keepT); keepT = 0;
    try {
      if (!d.s.length && !d.bg) { localStorage.removeItem(draftKey()); return; }
      try { localStorage.setItem(draftKey(), JSON.stringify(d)); } catch { localStorage.setItem(draftKey(), JSON.stringify({ ...d, bg: null })); }
    } catch { /* сховище недоступне */ }
  };
  const keep = () => { clearTimeout(keepT); keepT = setTimeout(keepNow, 400); };

  const paint = () => {
    const pal = d.dark ? COLORS.dark : COLORS.light;
    dots.forEach((b, i) => { b.style.setProperty('--c', pal[i]); b.setAttribute('aria-checked', String(!rub && i === color)); });
    dots[0].setAttribute('aria-label', d.dark ? 'Белый' : NAMES[0]);
    sizes.forEach((b, i) => b.setAttribute('aria-checked', String(i === width)));
    moon.setAttribute('aria-pressed', String(!!d.dark && !d.glass));
    flake?.setAttribute('aria-pressed', String(!!d.glass));
    views.forEach((b, i) => b.setAttribute('aria-checked', String(GLASS[i][0] === d.glass)));
    colorRow.hidden = !!d.glass;
    viewRow.hidden = !d.glass;
    photo.hidden = !!d.glass;
    eraser.setAttribute('aria-pressed', String(rub));
    photo.setAttribute('aria-pressed', String(!!d.bg));
    photo.setAttribute('aria-label', d.bg ? 'Убрать фото' : 'Фото под рисунок');
    undo.disabled = !d.s.length;
    redo.disabled = !undone.length;
    kinds.forEach((b, i) => b.setAttribute('aria-checked', String(!rub && KINDS[i][0] === kind)));
    figures.forEach((b, i) => b.setAttribute('aria-checked', String(STAMPS[i] === figure)));
    kindRow.hidden = !!d.glass;
    figureRow.hidden = !!d.glass || kind !== 'stamp';
    samples();
    go.disabled = sending || !d.s.some((s) => s[0] >= 0);
  };

  const add = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = Math.round((e.clientX - r.left) / r.width * W);
    const y = Math.round((e.clientY - r.top) / r.height * H);
    const pts = stroke[2];
    const n = pts.length;
    if (n && Math.hypot(x - pts[n - 3], y - pts[n - 2]) < STEP) return;
    const t = e.timeStamp || performance.now();
    pts.push(x, y, n ? Math.max(0, Math.min(500, Math.round(t - lastT))) : 0);
    lastT = t;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (pid !== null || sending || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    fold(true);
    pid = e.pointerId;
    canvas.setPointerCapture?.(pid);
    stroke = [rub ? -1 : color, WIDTHS[width] * (rub ? 2.4 : 1), []];
    // На склі слід один — від пальця; якщо скло зняти, це буде перо
    if (!rub) stroke.push(d.glass ? 'pen' : hand());
    add(e);
    p.drag(stroke);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid || !stroke) return;
    const more = e.getCoalescedEvents?.() || [];
    (more.length ? more : [e]).forEach(add);
    p.drag(stroke);
  });
  const end = (e) => {
    if (e.pointerId !== pid || !stroke) return;
    d.s.push(stroke);
    undone = [];
    p.commit(stroke);
    stroke = null;
    pid = null;
    keep();
    paint();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const colorRow = h('div', { class: 'craft-paper doodle-row', role: 'radiogroup', 'aria-label': 'Цвет' }, ...dots);
  const viewRow = h('div', { class: 'craft-paper doodle-row doodle-views', role: 'radiogroup', 'aria-label': 'Что за окном', hidden: true }, ...views);
  const pad = h('div', { class: 'doodle-room' }, canvas);
  const fit = () => {
    const w = Math.floor(Math.min(pad.clientWidth, pad.clientHeight * W / H));
    if (w < 1) return;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${Math.round(w * H / W)}px`;
    p.size(w);
  };
  const ro = new ResizeObserver(fit);
  const close = () => { if (sheet.isConnected) keepNow(); ro.disconnect(); sheet.remove(); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); };
  const onKey = (e) => {
    if (e.key === 'Escape') { if (panel.hidden) close(); else fold(true); }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); (e.shiftKey ? redo : undo).click(); }
  };
  const onHide = () => { if (document.visibilityState === 'hidden') keepNow(); };
  go.addEventListener('click', async () => {
    if (go.disabled) return;
    sending = true;
    paint();
    keepNow();
    const { sendFile } = await import('./files.js');
    const ok = await sendFile(new File([JSON.stringify(d)], 'Рисунок', { type: DRAW_TYPE }), sent, re);
    sending = false;
    if (!ok) { paint(); return; }
    d = { v: 1, dark: 0, bg: null, s: [] };
    close();
  });
  const sheet = h('div', { class: 'sheet sheet-full sheet-craft doodle-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Рисунок' },
    writeDecor(),
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'write-head' }, h('h2', {}, 'Рисунок'), h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕')),
      pad,
      h('div', { class: 'doodle-tools' }, panel, colorRow, viewRow,
        h('div', { class: 'craft-paper doodle-row' }, brushBtn, photo, moon, flake, eraser, undo, redo, file)),
      h('div', { class: 'sheet-actions' }, go)));
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);
  document.body.append(sheet);
  paint();
  await p.set(d);
  fit();
  ro.observe(pad);
}
