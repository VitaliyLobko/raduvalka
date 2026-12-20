// «Чокнуться» наживо: обоє тримають палець на своєму келиху чи чашці — між ними тягнеться золота нитка, потім дзвін.
// Сервер (clinkBeat у worker.js) вирішує, що тримають обоє, і каже, за скільки мс дзенькнути, — в обох разом.
// Без другого — «Чокнуться сейчас» (звичайна пара тапом). Картинки — dev/shaders/clink.frag
import { who } from './data.js';
import { send } from './api.js';
import { h, toast, cap, reduceMotion } from './ui.js';
import { sfx } from './sound.js';

const ART = new URL('../art/season/', import.meta.url).href;
// ratio — ширина до висоти картинки; h — висота на екрані; bowl, rim — частки картинки; gap — від середини до чаші
const KINDS = {
  '🥂': { me: 'ck-champ', them: 'ck-champ', ratio: 300 / 560, h: 272, bowl: [0.665, 0.36], rim: [0.893, 0.128], gap: 92, r: 50, drops: ['#FFE9A0', '#FFC94D'], up: 'поднимает бокал', bubbles: true },
  '🍷': { me: 'ck-wine', them: 'ck-wine', ratio: 340 / 560, h: 272, bowl: [0.64, 0.36], rim: [0.912, 0.135], gap: 94, r: 56, drops: ['#FF6E8E', '#FFC94D'], up: 'поднимает бокал' },
  '☕': { me: 'ck-cup-a', them: 'ck-cup-b', ratio: 440 / 380, h: 146, bowl: [0.575, 0.6], rim: [0.868, 0.33], gap: 86, r: 46, drops: ['#E2B27A', '#FFE9A0'], up: 'зовёт на кофе', steam: true },
};
export const LIVE = Object.keys(KINDS);

const STAGE_W = 360;
const STAGE_H = 330;
const BASE_Y = 296;
// Полотно більше за сцену, щоб спалах не обрізався її краєм
const PAD = 110;
let open = null;

const load = (name) => h('img', { src: `${ART}${name}.webp`, alt: '', draggable: 'false' });

// Сцена без мережі: келихи, полотно зі світлом, слово. Повертає ручки, якими керує відкритий екран чи повтор пари
function scene(glyph) {
  const k = KINDS[glyph];
  const w = k.h * k.ratio;
  const title = h('p', { class: 'clk-title' }, '');
  const sub = h('p', { class: 'clk-sub', 'aria-live': 'polite' }, '');
  const canvas = h('canvas', { class: 'clk-fx', 'aria-hidden': 'true' });
  const item = (side) => h('div', { class: `clk-item${side > 0 ? ' is-them' : ''}`, style: `width:${w}px;height:${k.h}px;left:${STAGE_W / 2}px;top:${BASE_Y - k.h}px` }, load(side > 0 ? k.them : k.me));
  const me = item(-1);
  const them = item(1);
  const stage = h('div', { class: 'clk-stage' }, me, them, canvas);
  const layer = h('div', { class: 'pf-layer clk', style: 'pointer-events:auto' }, title, stage, sub);
  const ctx = canvas.getContext('2d');
  // Стан: near 0…1 — зближення; meOn/themOn — світіння; ring — поділка кільця; link — нитка; hit — час удару
  const st = { meOn: 0, themOn: 0, wantMe: 0, wantThem: 0, seen: 0.34, wantSeen: 0.34, link: 0, hit: 0, near: 0, bits: [], puffs: [], t0: performance.now() };
  const scale = () => Math.min(innerWidth / STAGE_W, 1.35, (innerHeight - 250) / STAGE_H);
  function size() {
    const s = scale();
    const dpr = Math.min(devicePixelRatio || 1, 2) * s;
    stage.style.setProperty('--s', s);
    canvas.width = Math.round((STAGE_W + 2 * PAD) * dpr);
    canvas.height = Math.round((STAGE_H + 2 * PAD) * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
  }
  // Поза: side −1 мій, 1 — другого; точка картинки (частки) → координати сцени
  const pose = (side) => {
    const t = st.hit ? (performance.now() - st.hit) / 1000 : -1;
    const rest = k.gap * (1 - 0.16 * st.near);
    const rimX = (k.rim[0] - k.bowl[0]) * w;
    let gap = rest;
    let rot = 0;
    if (t >= 0) {
      // Відхід, удар на 0,22 с, пружний відскок
      const a6 = (6 * Math.PI) / 180; const touch = rimX * Math.cos(a6) + (0.94 - k.rim[1]) * k.h * Math.sin(a6) - 1;
      if (t < 0.12) { gap = rest + 14 * Math.sin((t / 0.12) * Math.PI / 2); rot = -3 * (t / 0.12); }
      else if (t < 0.22) { const u = (t - 0.12) / 0.1; gap = rest + 14 + (touch - rest - 14) * u * u; rot = -3 + 9 * u * u; }
      else { const u = t - 0.22; const ring = Math.exp(-u * 4.2); gap = touch + 2.5 * (1 - ring * Math.cos(u * 15)); rot = 6 - 1.5 * (1 - ring * Math.cos(u * 15)); }
    } else {
      const s = (performance.now() - st.t0) / 1000;
      rot = Math.sin(s * 1.3 + side) * 0.7;
    }
    return { gap, rot };
  };
  const at = (side, fx, fy, p) => {
    const a = (p.rot * Math.PI) / 180;
    const x = (fx - k.bowl[0]) * w;
    const y = (fy - 0.94) * k.h;
    const X = x * Math.cos(a) - y * Math.sin(a) - p.gap;
    const Y = x * Math.sin(a) + y * Math.cos(a) + BASE_Y - 0.06 * k.h;
    return [STAGE_W / 2 - side * X, Y];
  };
  const place = (el, side, p) => { el.style.transform = `translateX(${side * p.gap - (side < 0 ? k.bowl[0] : 1 - k.bowl[0]) * w}px) rotate(${-side * p.rot}deg)`; el.style.transformOrigin = `${(side < 0 ? k.bowl[0] : 1 - k.bowl[0]) * 100}% 94%`; };
  const glow = (x, y, r, a, c = '255,196,92') => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(0.45, `rgba(${c},${a * 0.34})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  };
  function thread(a, b, on) {
    const t = (performance.now() - st.t0) / 1000;
    const n = 26;
    const len = b[0] - a[0];
    const sag = 20 * (1 - 0.6 * st.near) + 3 * Math.sin(t * 2.1);
    const pt = (u) => [a[0] + len * u, a[1] + (b[1] - a[1]) * u + sag * 4 * u * (1 - u) + Math.sin(u * 9 - t * 4) * 1.6 * Math.sin(u * Math.PI)];
    const line = (from, to) => { ctx.beginPath(); for (let i = 0; i <= n; i += 1) { const q = pt(from + ((to - from) * i) / n); if (i) ctx.lineTo(...q); else ctx.moveTo(...q); } };
    const paint = (from, to) => {
      if (Math.abs(to - from) < 0.01) return;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [lw, c] of [[13, `rgba(255,176,60,${0.10 * on})`], [7, `rgba(255,196,84,${0.22 * on})`], [2.6, `rgba(255,226,150,${0.95 * on})`], [1.1, `rgba(255,252,236,${on})`]]) { ctx.lineWidth = lw; ctx.strokeStyle = c; line(from, to); ctx.stroke(); }
    };
    // Росте з обох вінець назустріч; поки тримає один — кінчик шукає другого
    const mine = Math.min(0.5, 0.5 * st.link + 0.16 * st.meOn * (1 - st.link));
    const its = Math.min(0.5, 0.5 * st.link + 0.16 * st.themOn * (1 - st.link));
    paint(0, mine); paint(1, 1 - its);
    if (st.meOn > 0.05 && st.link < 0.98) { const q = pt(mine); glow(q[0], q[1], 12, 0.8 * st.meOn); }
    if (st.themOn > 0.05 && st.link < 0.98) { const q = pt(1 - its); glow(q[0], q[1], 12, 0.8 * st.themOn); }
    for (let i = 0; i < 6; i += 1) {
      const u = (t * 0.32 + i / 6) % 1;
      const v = i % 2 ? u : 1 - u;
      if (v > mine && v < 1 - its) continue;
      const q = pt(v); glow(q[0], q[1], 7, 0.75 * on); ctx.fillStyle = 'rgba(255,255,244,.95)'; ctx.beginPath(); ctx.arc(q[0], q[1], 1.5, 0, 7); ctx.fill();
    }
  }
  function ringAt([x, y], on, seen, full) {
    const t = (performance.now() - st.t0) / 1000;
    const r = k.r + (on < 0.1 ? Math.sin(t * 2.6) * 2 : 0);
    ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(255,228,160,${0.30 * seen + 0.1})`;
    ctx.setLineDash(seen < 0.9 ? [3, 8] : []); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    if (full < 0.02) return;
    for (const [lw, a] of [[9, 0.16], [3, 0.95]]) { ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(255,216,110,${a * Math.min(1, full * 2)})`; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * full); ctx.stroke(); }
  }
  function burst(x, y) {
    for (let i = 0; i < 54; i += 1) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.9;
      const v = 70 + Math.random() * 230;
      st.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: i % 3 ? 1 + Math.random() * 1.4 : 1.8 + Math.random() * 1.9, c: i % 3 ? '#FFF1C2' : k.drops[i % 2], wet: !(i % 3), life: 0.7 + Math.random() * 0.8, t: 0 });
    }
  }
  let last = performance.now();
  let raf = 0;
  let struck = false;
  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const ease = (v, to, sp) => v + (to - v) * (1 - Math.exp(-dt * sp));
    st.meOn = ease(st.meOn, st.wantMe, 7); st.themOn = ease(st.themOn, st.wantThem, 7); st.seen = ease(st.seen, st.wantSeen, 5);
    const both = st.wantMe && st.wantThem ? 1 : 0;
    st.link = ease(st.link, both, both ? 3.4 : 9); st.near = ease(st.near, both, 1.6);
    const pa = pose(-1); const pb = pose(1);
    place(me, -1, pa); place(them, 1, pb);
    them.style.opacity = st.hit ? 1 : st.seen;
    ctx.clearRect(-PAD, -PAD, STAGE_W + 2 * PAD, STAGE_H + 2 * PAD);
    ctx.globalCompositeOperation = 'lighter';
    const bm = at(-1, ...k.bowl, pa); const bt = at(1, ...k.bowl, pb);
    const t = st.hit ? (now - st.hit) / 1000 : -1;
    glow(...bm, 92, 0.30 * st.meOn); glow(...bt, 92, 0.30 * st.themOn);
    if (t < 0) { ringAt(bm, st.meOn, 1, st.meOn); ringAt(bt, st.themOn, st.seen, st.themOn); }
    const ra = at(-1, ...k.rim, pa); const rb = at(1, ...k.rim, pb);
    if (t < 0.2) thread(ra, rb, Math.max(st.meOn, st.themOn));
    if (k.bubbles) bubbles(dt, pa, pb, t);
    if (k.steam) steam(dt, pa, pb);
    if (t >= 0.22) {
      const x = STAGE_W / 2; const y = (ra[1] + rb[1]) / 2;
      if (!struck) { struck = true; burst(x, y); }
      const u = t - 0.22;
      glow(x, y, 150, 0.85 * Math.exp(-u * 5), '255,226,160'); glow(x, y, 46, Math.exp(-u * 7), '255,252,240');
      for (const d of [0, 0.12]) { const q = u - d; if (q > 0 && q < 0.8) { ctx.lineWidth = 2.4 * (1 - q / 0.8); ctx.strokeStyle = `rgba(255,226,150,${0.6 * (1 - q / 0.8)})`; ctx.beginPath(); ctx.arc(x, y, 12 + q * 190, 0, 7); ctx.stroke(); } }
    }
    for (const b of st.bits) {
      b.t += dt; b.vy += (b.wet ? 420 : 170) * dt; b.vx *= 1 - 0.9 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const a = Math.max(0, 1 - b.t / b.life);
      ctx.globalAlpha = a; ctx.strokeStyle = b.c; ctx.lineWidth = b.r * 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.028, b.y - b.vy * 0.028); ctx.stroke(); ctx.globalAlpha = 1;
    }
    st.bits = st.bits.filter((b) => b.t < b.life);
    ctx.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(frame);
  }
  // Пухирці ланцюжками від дна до піни; після удару — густіше
  const chains = k.bubbles ? Array.from({ length: 22 }, (_, i) => ({ side: i % 2 ? 1 : -1, lane: ((i * 0.618) % 1) * 2 - 1, u: (i * 0.37) % 1, v: 0.20 + ((i * 0.53) % 1) * 0.22, r: 0.7 + ((i * 0.71) % 1) * 1.1 })) : [];
  function bubbles(dt, pa, pb, t) {
    for (const b of chains) {
      b.u += b.v * dt * (t > 0.2 ? 2.4 : 1); if (b.u > 1) b.u -= 1;
      const y = 0.60 - 0.37 * b.u;
      const half = 0.03 + 0.125 * Math.min(1, b.u * 1.5);
      const x = 0.60 + 0.085 * b.u + b.lane * half + Math.sin(b.u * 14 + b.lane * 5) * 0.006;
      const q = at(b.side, x, y, b.side < 0 ? pa : pb);
      const a = (b.side > 0 && !st.hit ? st.seen : 1) * Math.min(1, b.u * 6, (1 - b.u) * 9);
      ctx.fillStyle = `rgba(255,250,224,${0.85 * a})`; ctx.beginPath(); ctx.arc(q[0], q[1], b.r * (0.7 + b.u * 0.6), 0, 7); ctx.fill();
    }
  }
  // Пар: мʼякі клубки над кавою
  function steam(dt, pa, pb) {
    if (st.puffs.length < 26 && Math.random() < dt * 13) { const side = Math.random() < 0.5 ? -1 : 1; st.puffs.push({ side, x: 0.56 + (Math.random() - 0.5) * 0.3, t: 0, life: 2.2 + Math.random(), s: Math.random() * 6 }); }
    for (const p of st.puffs) {
      p.t += dt; const u = p.t / p.life;
      const q = at(p.side, p.x, 0.26, p.side < 0 ? pa : pb);
      const a = 0.12 * Math.sin(Math.min(1, u) * Math.PI) * (p.side > 0 && !st.hit ? st.seen : 1);
      glow(q[0] + Math.sin(p.s + p.t * 1.7) * 7 * u, q[1] - u * 92, 9 + u * 20, a, '255,244,232');
    }
    st.puffs = st.puffs.filter((p) => p.t < p.life);
  }
  const onSize = () => size();
  addEventListener('resize', onSize);
  return {
    layer, stage, me, title, sub, st,
    start() { size(); last = performance.now(); frame(); },
    hit() {
      st.hit = performance.now(); st.wantMe = 0; st.wantThem = 0;
      sfx('clink', 200);
      setTimeout(() => navigator.vibrate?.([24, 40, 14]), 220);
      setTimeout(() => { title.textContent = 'Дзынь!'; title.classList.add('is-ding'); }, 220);
      sub.textContent = '';
    },
    stop() { cancelAnimationFrame(raf); removeEventListener('resize', onSize); layer.remove(); },
  };
}

// Повтор пари чи перша поява в того, хто поставив: самі келихи, без пальця
let replaying = false;
export function clinkFx(glyph) {
  if (replaying || open) return;
  if (reduceMotion) { sfx('clink'); toast(`${glyph} Дзынь!`); return; }
  replaying = true;
  const s = scene(glyph);
  s.layer.classList.add('is-replay');
  s.st.seen = 1; s.st.wantSeen = 1;
  document.body.append(s.layer);
  const imgs = [...s.layer.querySelectorAll('img')].map((i) => i.decode().catch(() => {}));
  Promise.race([Promise.all(imgs), new Promise((r) => { setTimeout(r, 1500); })]).then(() => {
    s.start();
    setTimeout(() => s.hit(), 350);
    setTimeout(() => s.layer.classList.add('is-out'), 2600);
    setTimeout(() => { s.stop(); replaying = false; }, 2950);
  });
}

// key — l:<id> чи m:<id>; now — «Чокнуться сейчас» (лише в автора повідомлення); done(paired) — пара склалась
export function openClink({ key, glyph, now = null, done }) {
  if (open || !KINDS[glyph]) return;
  const k = KINDS[glyph];
  const partner = who().partner;
  const she = partner === 'она';
  const s = scene(glyph);
  const me = { on: false };
  let closed = false;
  let rang = false;
  let timer = 0;
  let flying = false;
  let dirty = false;
  let them = {};
  let idle = Date.now();
  const x = h('button', { type: 'button', class: 'sheet-close clk-x', 'aria-label': 'Закрыть', onclick: () => close() }, '✕');
  const nowBtn = now ? h('button', { type: 'button', class: 'clk-now', onclick: () => ring(null) }, 'Чокнуться сейчас') : null;
  const pad = h('button', { type: 'button', class: 'clk-pad', 'aria-label': glyph === '☕' ? 'Держи палец на своей чашке' : 'Держи палец на своём бокале' });
  s.stage.append(pad, h('span', { class: 'clk-who is-me' }, 'ты'), h('span', { class: 'clk-who is-them' }, partner));
  s.layer.setAttribute('role', 'dialog');
  s.layer.setAttribute('aria-label', 'Чокнуться');
  s.layer.append(x);
  if (nowBtn) s.layer.append(nowBtn);

  function paint() {
    if (rang) return;
    const both = me.on && them.on;
    s.st.wantMe = me.on ? 1 : 0;
    s.st.wantThem = them.on ? 1 : 0;
    s.st.wantSeen = them.here ? 1 : them.saw ? 0.55 : 0.34;
    s.title.textContent = both ? 'Вместе…' : 'Чокнёмся?';
    const mine = glyph === '☕' ? 'своей чашке' : 'своём бокале';
    s.sub.textContent = both ? 'Ещё чуть-чуть'
      : them.on ? `${cap(partner)} уже держит. Держи и ты`
        : me.on ? (them.here ? `${cap(partner)} здесь. Держи` : them.saw ? `${cap(partner)} видит приглашение. Держи` : `Держи. Ждём ${she ? 'её' : 'его'}`)
          : `Держи палец на ${mine}`;
    nowBtn?.classList.toggle('is-gone', !!both);
  }
  async function beat() {
    clearTimeout(timer);
    if (closed || rang) return;
    if (flying) { dirty = true; return; }
    if (document.visibilityState !== 'visible') return;
    // Пішли й забули екран відкритим — не питаємо сервер годинами
    if (me.on || them.here) idle = Date.now();
    if (Date.now() - idle > 90000) { close(); return; }
    flying = true;
    try {
      const r = await send('clink', 'POST', { key, on: me.on }, { timeout: 5000 });
      if (!closed && !rang) {
        if (r.paired) { them = { here: true, saw: true, on: true }; me.on = true; paint(); setTimeout(() => ring(r.paired), r.hitIn); rang = true; return; }
        them = r.them || {};
        paint();
      }
    } catch (e) {
      if (!closed && (e?.status === 409 || e?.status === 404)) { toast('Реакция уже другая'); close(); return; }
    } finally { flying = false; }
    timer = setTimeout(beat, dirty ? 0 : me.on ? 450 : 1000);
    dirty = false;
  }
  function hold(on) {
    if (rang || me.on === on) return;
    me.on = on;
    if (on) navigator.vibrate?.(12);
    paint();
    beat();
  }
  function ring(paired) {
    if (closed) return;
    rang = true;
    clearTimeout(timer);
    s.st.wantSeen = 1;
    nowBtn?.classList.add('is-gone');
    pad.remove();
    if (reduceMotion) { sfx('clink'); s.title.textContent = 'Дзынь!'; s.sub.textContent = ''; } else s.hit();
    if (paired) done?.(paired); else now?.();
    setTimeout(close, 2600);
  }
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onShow);
    document.removeEventListener('keydown', onKey);
    removeEventListener('blur', release);
    if (!rang) send('clink', 'POST', { key, off: true }, { keepalive: true }).catch(() => {});
    s.layer.classList.add('is-out');
        setTimeout(() => { s.stop(); open = null; }, 280);
  }
  const release = () => hold(false);
  const onShow = () => { if (document.visibilityState === 'visible') beat(); else release(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* палець уже прибрали */ } hold(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, release);
  // З клавіатури: пробіл чи Enter — тримати
  pad.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } });
  pad.addEventListener('keyup', release);
  s.layer.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', onShow);
  document.addEventListener('keydown', onKey);
  addEventListener('blur', release);
  document.getElementById('clk-invite')?.remove();
  open = { key };
  document.body.append(s.layer);
  paint();
  s.start();
  beat();
}

// Мітка з live.js: другий відкрив екран і чекає — плашка вгорі; тап — той самий екран тут
let shown = '';
export function clinkInvite(c, opts) {
  const old = document.getElementById('clk-invite');
  if (!c) { old?.remove(); return; }
  if (open || !KINDS[c.glyph] || document.querySelector('.lock, .welcome') || document.body.classList.contains('is-calling')) return;
  const id = `${c.key}:${c.at}`;
  if (id === shown) return;
  shown = id;
  old?.remove();
  send('clink', 'POST', { key: c.key, on: false, saw: true }).catch(() => {});
  const pill = h('div', { id: 'clk-invite', class: 'clk-invite', role: 'status' },
    h('img', { src: `${ART}${KINDS[c.glyph].them}.webp`, alt: '' }),
    h('span', {}, `${cap(who().partner)} ${KINDS[c.glyph].up}`),
    h('button', { type: 'button', class: 'clk-go', onclick: () => { pill.remove(); openClink({ key: c.key, glyph: c.glyph, ...opts(c) }); } }, 'Чокнуться'),
    h('button', { type: 'button', class: 'clk-no', 'aria-label': 'Закрыть', onclick: () => pill.remove() }, '✕'));
  document.body.append(pill);
  navigator.vibrate?.(30);
}
