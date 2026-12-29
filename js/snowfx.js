// Снежок летить: у того, кому кинули, — шльоп на екран, сповзає грудками, стирається пальцем; у того, хто кинув, — злітає вгору.
// Полотно не ловить дотиків: під снігом усе натискається
import { sfx, soundOn } from './sound.js';
import { snowLump, snowBall, seeded } from './snowball.js';

const FLY = 620;
const HOLD = 750;
const SLIDE = 4300;
const STEP = 420;
const BALL = 62;
const WIPE = 42;
const STRIP = 4;
const MAX = 4;
// Поки на екрані вікно, дзвінок чи тривога — сніжок чекає, але не довше за хвилину
const BUSY = '[aria-modal="true"], .sheet, .backdrop, .call:not(.is-mini)';
const WAIT = 60000;

const ease = (t) => 1 - (1 - t) ** 2;
const mix = (a, b, t) => a + (b - a) * t;
const ratio = () => Math.min(1.5, window.devicePixelRatio || 1);

// Тінь — раз у саму картинку: filter на весь екран щокадру телефону заважкий
function shaded(pic) {
  const c = document.createElement('canvas');
  c.width = pic.width;
  c.height = pic.height;
  const g = c.getContext('2d');
  const dark = document.documentElement.hasAttribute('data-dark');
  g.shadowColor = dark ? 'rgba(0, 0, 0, .55)' : 'rgba(50, 62, 120, .45)';
  g.shadowBlur = 14 * ratio();
  g.shadowOffsetY = 7 * ratio();
  g.drawImage(pic, 0, 0);
  return c;
}
let ball = null;
const ballPic = () => (ball ||= shaded(snowBall(80, 76, BALL, 160, 170, ratio())));

// Клякса: купа посередині, короткі грудки врізнобіч, крихти довкола
function splatPic(k, seed) {
  const R = seeded(seed);
  const s = 330 * k;
  const c = s / 2;
  const d = [];
  for (let i = 0; i < 26; i += 1) { const a = R() * 6.28; const q = Math.sqrt(R()) * 62 * k; d.push([c + Math.cos(a) * q, c + Math.sin(a) * q * 0.92, (24 + R() * 22) * k]); }
  for (let i = 0; i < 17; i += 1) {
    const a = i / 17 * 6.28 + R() * 0.25;
    const len = (78 + R() * 50) * k;
    for (let j = 0; j < 5; j += 1) { const q = len * (0.6 + j * 0.084); const b = a + (R() - 0.5) * 0.16; d.push([c + Math.cos(b) * q, c + Math.sin(b) * q * 0.95, (19 - j * 2.6) * k * (0.65 + R() * 0.55)]); }
    if (R() < 0.75) d.push([c + Math.cos(a) * len * 1.15, c + Math.sin(a) * len * 1.1, (4 + R() * 7) * k]);
  }
  return { pic: shaded(snowLump(d, s, s, ratio(), seed)), size: s };
}

let canvas = null;
let x = null;
let raf = 0;
let W = 0;
let H = 0;
const throws = [];

function open() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'snow-fx';
  canvas.setAttribute('aria-hidden', 'true');
  x = canvas.getContext('2d');
  size();
  document.body.append(canvas);
  addEventListener('resize', size);
  document.addEventListener('pointerdown', touch, { capture: true, passive: true });
  document.addEventListener('pointermove', touch, { capture: true, passive: true });
  document.addEventListener('touchmove', touches, { capture: true, passive: true });
  raf = requestAnimationFrame(frame);
}
function shut() {
  cancelAnimationFrame(raf);
  canvas?.remove();
  canvas = null;
  removeEventListener('resize', size);
  document.removeEventListener('pointerdown', touch, true);
  document.removeEventListener('pointermove', touch, true);
  document.removeEventListener('touchmove', touches, true);
}
function size() {
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * ratio());
  canvas.height = Math.round(H * ratio());
  x.setTransform(ratio(), 0, 0, ratio(), 0, 0);
}

// Наскільки з'їхала смужка кляксы: краї й середина — по-різному, тож сніг сповзає грудками
const slip = (t, sx, now) => {
  const u = Math.max(0, now - t.hit - HOLD) / SLIDE;
  return u <= 0 ? 0 : u * u * (H * 0.5 + 46 * Math.sin(sx * 0.03 + t.phase) + 18 * Math.sin(sx * 0.075 + t.phase * 2));
};

// Палець стирає сніг там, де він є зараз; гортання забирає pointermove — тоді його шле touchmove
function wipe(px, py, from) {
  const now = performance.now();
  for (const t of throws) {
    if (!t.hit || t.mine) continue;
    const g = t.pic.getContext('2d');
    const at = (ax, ay) => { const lx = ax - (t.x - t.size / 2); return [lx, ay - (t.y - t.size / 2) - slip(t, lx, now)]; };
    const q = t.pic.width / t.size;
    g.save();
    g.setTransform(q, 0, 0, q, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round';
    g.lineWidth = WIPE;
    g.beginPath();
    g.moveTo(...at(...(from || [px, py])));
    const [ex, ey] = at(px, py);
    g.lineTo(ex + 0.1, ey);
    g.stroke();
    g.restore();
  }
}
let last = null;
const drag = (px, py, start) => {
  const now = performance.now();
  if (start || !last || now - last.t > 120) last = null;
  wipe(px, py, last && [last.x, last.y]);
  last = { x: px, y: py, t: now };
};
function touch(e) { if (e.type === 'pointerdown' || e.pressure > 0 || e.buttons) drag(e.clientX, e.clientY, e.type === 'pointerdown'); }
function touches(e) { const f = e.touches[0]; if (f) drag(f.clientX, f.clientY, false); }

function crumbs(t, n, power) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * 6.28;
    const v = power * (0.3 + Math.random());
    t.bits.push({ x: t.x + Math.cos(a) * 40 * t.k, y: t.y + Math.sin(a) * 40 * t.k, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 0.9 + Math.random() * 3.4, t: performance.now() });
  }
}

function drawBall(px, py, r, turn) {
  x.save();
  x.translate(px, py);
  x.rotate(turn);
  x.scale(r / BALL, r / BALL);
  x.drawImage(ballPic(), -80, -76, 160, 170);
  x.restore();
}

function frame(now) {
  x.clearRect(0, 0, W, H);
  for (let i = throws.length - 1; i >= 0; i -= 1) if (step(throws[i], now)) throws.splice(i, 1);
  if (!throws.length) { shut(); return; }
  raf = requestAnimationFrame(frame);
}

// true — сніжок скінчився
function step(t, now) {
  const age = now - t.at;
  if (age < 0) return false;
  if (t.mine) {
    const u = age / 760;
    if (u >= 1) return true;
    const e = u * u * 0.4 + u * 0.6;
    x.globalAlpha = Math.min(1, (1 - u) * 5);
    drawBall(mix(t.fx, t.x, e), mix(t.fy, -70, e) - Math.sin(u * 3.14) * 30, mix(32, 62, Math.sin(u * 3.14)) * (1 - u * 0.55), u * 5);
    x.globalAlpha = 1;
    return false;
  }
  if (!t.hit) {
    const u = age / FLY;
    if (u < 1) {
      const e = u ** 1.5;
      drawBall(mix(t.fx, t.x, e), mix(t.fy, t.y, e) - Math.sin(u * 3.14) * H * 0.12, mix(13, BALL * t.k * 1.1, e * e), u * 4);
      return false;
    }
    t.hit = now;
    crumbs(t, 42, 330);
    if (!t.quiet) { sfx('snowhit', 0, 'them'); if (soundOn()) navigator.vibrate?.(45); }
    document.querySelector('.feed')?.animate([{ transform: 'translate(0, 0)' }, { transform: 'translate(3px, 6px)' }, { transform: 'translate(-3px, -3px)' }, { transform: 'translate(2px, 1px)' }, { transform: 'translate(0, 0)' }], { duration: 260 });
  }
  const life = now - t.hit;
  const alpha = Math.min(1, Math.max(0, (HOLD + SLIDE - life) / 900));
  const pop = life < 170 ? mix(0.55, 1.07, ease(life / 110 > 1 ? 1 : life / 110)) : mix(1.07, 1, Math.min(1, (life - 170) / 120));
  const s = t.size;
  x.globalAlpha = alpha;
  if (life < HOLD) x.drawImage(t.pic, t.x - s * pop / 2, t.y - s * pop / 2, s * pop, s * pop);
  else {
    const q = t.pic.width / s;
    const left = Math.round((t.x - s / 2) * q);
    const top = (t.y - s / 2) * q;
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    for (let sx = 0; sx < t.pic.width; sx += STRIP) x.drawImage(t.pic, sx, 0, STRIP, t.pic.height, left + sx, Math.round(top + slip(t, sx / q, now) * q), STRIP, t.pic.height);
    x.restore();
    if (Math.random() < 0.25 && alpha > 0.6) t.bits.push({ x: t.x + (Math.random() - 0.5) * s * 0.55, y: t.y + s * 0.3 + slip(t, s / 2, now), vx: 0, vy: 20, r: 1 + Math.random() * 3, t: now });
  }
  x.fillStyle = '#F4F8FF';
  x.beginPath();
  t.bits = t.bits.filter((b) => {
    const a = (now - b.t) / 1000;
    const px = b.x + b.vx * a;
    const py = b.y + b.vy * a + 420 * a * a;
    if (py > H + 10) return false;
    x.moveTo(px + b.r, py); x.arc(px, py, b.r, 0, 7);
    return true;
  });
  x.fill();
  x.globalAlpha = 1;
  return life > HOLD + SLIDE;
}

// el — пузир повідомлення; mine — кинув я
export async function throwSnow(el, { mine = false, count = 1, quiet = false } = {}) {
  const till = Date.now() + WAIT;
  // Поки чекали, стрічка могла перезібрати рядок — беремо його новий вузол
  const key = el.closest('.feed-row')?.dataset.key;
  const alive = () => { if (!el.isConnected && key) el = document.querySelector(`.feed-row[data-key="${CSS.escape(key)}"] .feed-bubble`) || el; return el.isConnected; };
  while (!mine && document.querySelector(BUSY)) {
    if (Date.now() > till) return;
    await new Promise((ok) => { setTimeout(ok, 700); });
  }
  if (!alive() || document.visibilityState !== 'visible') return;
  open();
  const r = (el.querySelector('.snow-ball') || el).getBoundingClientRect();
  const now = performance.now();
  const k = Math.min(1.35, W / 360, H / 560);
  for (let i = 0; i < count && throws.length < MAX; i += 1) {
    const t = { mine, quiet, k, at: now + i * STEP, hit: 0, bits: [], phase: Math.random() * 6.28, fx: r.left + r.width / 2, fy: r.top + r.height / 2, x: W * (0.5 + (Math.random() - 0.5) * (count > 1 ? 0.4 : 0.16)), y: H * (0.42 + (Math.random() - 0.5) * 0.12) };
    if (!mine) { t.fx = -20; t.fy = H * 0.82; Object.assign(t, splatPic(k, 1 + Math.floor(Math.random() * 1e6))); }
    throws.push(t);
  }
}
