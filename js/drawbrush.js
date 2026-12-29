// Пензлі «Рисунка»: перо (товщина від швидкості руки), маркер, блискітки, штампи. Лінія — [колір, товщина, точки, пензель]; без пензля — рівна, як до 0.7.360
const BASE = [7, 14, 28, 44];
// Справжній розмір; у файлі лишається звичайна товщина — стара Радовалка покаже рівну лінію
const SIZE = { pen: [11, 21, 38, 60], mark: [30, 56, 92, 140], glit: [15, 27, 48, 76], heart: [13, 22, 38, 60], star: [13, 22, 38, 60], snow: [14, 24, 40, 62] };
export const STAMPS = ['heart', 'star', 'snow'];
export const isBrush = (k) => Object.hasOwn(SIZE, k);
// Сліди незалежні один від одного — домальовуємо лише нове, не всю лінію щокадру
export const isTrail = (k) => k === 'glit' || STAMPS.includes(k);
const sizeOf = (kind, w) => SIZE[kind][Math.max(0, BASE.indexOf(w))];
const mix = (a, b, t) => a + (b - a) * t;
const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// ── Перо ──
// Вісь лінії — крізь середини відрізків
function spine(x, p, to) {
  x.beginPath();
  x.moveTo(p[0], p[1]);
  for (let i = 1; i < to - 1; i += 1) x.quadraticCurveTo(p[i * 3], p[i * 3 + 1], (p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 1] + p[i * 3 + 4]) / 2);
  x.lineTo(p[(to - 1) * 3] + (to < 2 ? 0.1 : 0), p[(to - 1) * 3 + 1]);
}
// Товщина 0…1 від швидкості (одиниць за мс) — у вікні навколо точки, щоб не тремтіла
const NEAR = 5;
function press(p, i, to) {
  let s = 0;
  let t = 0;
  for (let j = Math.max(1, i - NEAR); j <= Math.min(to - 1, i + NEAR); j += 1) { s += Math.hypot(p[j * 3] - p[j * 3 - 3], p[j * 3 + 1] - p[j * 3 - 2]); t += Math.max(1, p[j * 3 + 2]); }
  return 1.25 - 0.8 * Math.min(1, Math.max(0, ((t ? s / t : 0) - 0.25) / 2.2));
}
// Точки осі від сирої a до b (без b): [x, y, товщина, відстань від початку]
function walkPath(p, a, b, to, far) {
  const at = (i) => [p[i * 3], p[i * 3 + 1], press(p, i, to)];
  const mid = (u, v) => u.map((n, i) => (n + v[i]) / 2);
  let c = at(a);
  let from = a ? mid(at(a - 1), c) : c;
  if (a === 1) from = at(0);
  const out = [[...from, far]];
  for (let i = Math.max(1, a); i < b; i += 1) {
    if (i !== a) c = at(i);
    const end = i === to - 1 ? c : mid(c, at(i + 1));
    const n = Math.max(1, Math.ceil(Math.hypot(end[0] - from[0], end[1] - from[1]) / 7));
    for (let k = 1; k <= n; k += 1) {
      const t = k / n;
      const q = [0, 1, 2].map((j) => mix(mix(from[j], c[j], t), mix(c[j], end[j], t), t));
      far += Math.hypot(q[0] - out.at(-1)[0], q[1] - out.at(-1)[1]);
      out.push([...q, far]);
    }
    from = end;
  }
  return out;
}
// Контур шматка. total — довжина всієї лінії; Infinity — кінчик ще ведуть, він не звужується
function outline(f, q, w, soft, total) {
  const dot = (x, y, r) => { f.moveTo(x + r, y); f.arc(x, y, r, 0, 6.2832, true); };
  const n = q.length;
  if (n < 2) { dot(q[0][0], q[0][1], w * 0.6); return; }
  const left = [];
  const right = [];
  let was = null;
  q.forEach(([x, y, k, far], i) => {
    const a = q[Math.max(0, i - 1)];
    const b = q[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir = l ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : was || [1, 0];
    const r = w * k * mix(0.28, 1, Math.min(1, Math.min(far, total - far) / soft)) / 2;
    left.push([x - dir[1] * r, y + dir[0] * r]);
    right.push([x + dir[1] * r, y - dir[0] * r]);
    // Кінці, стики й круті повороти — кружком, інакше кут зі щербиною
    if (i === 0 || i === n - 1 || (was && was[0] * dir[0] + was[1] * dir[1] < 0.9)) dot(x, y, r);
    was = dir;
  });
  [...left, ...right.reverse()].forEach(([x, y], i) => (i ? f.lineTo(x, y) : f.moveTo(x, y)));
  f.closePath();
}
const CORE = 0.36;
const CHUNK = 60;
// st — для лінії, яку ще ведуть: готовий початок контуру не перераховуємо щокадру
function pen(x, p, w, color, dark, to, open, st) {
  const most = w * 2.6;
  const done = open && st ? (st.pen ||= { i: 0, far: 0, body: new Path2D(), core: new Path2D() }) : null;
  const both = (body, core, q, soft, total) => { outline(body, q, w, soft, total); if (dark) outline(core, q, w * CORE, soft, total); };
  if (done && to - NEAR - 2 - done.i > CHUNK) {
    const b = to - NEAR - 2;
    const q = walkPath(p, done.i, b, to, done.far);
    // Доки лінія коротка, її початок ще може змінитись
    if (q.at(-1)[3] * 0.3 > most) { both(done.body, done.core, q, most, Infinity); done.i = b; done.far = q.at(-1)[3]; }
  }
  const body = new Path2D(done?.body);
  const core = new Path2D(done?.core);
  const q = walkPath(p, done?.i || 0, to, to, done?.far || 0);
  const total = q.at(-1)[3];
  both(body, core, q, Math.min(most, total * 0.3) || 1, open ? Infinity : total);
  if (dark) {
    // Сяйво — по осі: контур удвічі довший і гальмує
    spine(x, p, to);
    x.lineCap = x.lineJoin = 'round';
    x.strokeStyle = color;
    for (const [e, a] of [[26, 0.07], [16, 0.12], [7, 0.25]]) { x.lineWidth = w * 0.7 + e; x.globalAlpha = a; x.stroke(); }
  }
  x.globalAlpha = 1;
  x.fillStyle = color;
  x.fill(body);
  if (dark) { x.globalAlpha = 0.75; x.fillStyle = '#fff'; x.fill(core); }
}

// ── Маркер ──
function mark(x, p, w, color, dark, to) {
  spine(x, p, to);
  x.lineCap = to < 3 ? 'square' : 'butt';
  x.lineJoin = 'round';
  x.lineWidth = w;
  x.strokeStyle = color;
  x.globalAlpha = dark ? 0.42 : 0.36;
  x.stroke();
}

// ── Штампи й блискітки ──
const shape = (draw) => { const f = new Path2D(); draw(f); return f; };
const burst = (n, q) => shape((f) => { for (let i = 0; i < n * 2; i += 1) { const a = i * Math.PI / n - Math.PI / 2; const r = i % 2 ? q : 1; f[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } f.closePath(); });
const HEART = shape((f) => { f.moveTo(0, 0.9); f.bezierCurveTo(-1.5, -0.1, -0.8, -1.15, 0, -0.4); f.bezierCurveTo(0.8, -1.15, 1.5, -0.1, 0, 0.9); });
const STAR = burst(5, 0.46);
const GLINT = burst(4, 0.17);
const SNOW = shape((f) => { for (let i = 0; i < 6; i += 1) { const a = i * Math.PI / 3; const at = (u, r) => [Math.cos(a) * r - Math.sin(a) * u, Math.sin(a) * r + Math.cos(a) * u]; f.moveTo(0, 0); f.lineTo(...at(0, 1)); f.moveTo(...at(-0.28, 0.85)); f.lineTo(...at(0, 0.56)); f.lineTo(...at(0.28, 0.85)); } });

function stamp(x, px, py, n, kind, r0, color, dark) {
  const r = r0 * (0.88 + rnd(n * 3 + px) * 0.34);
  x.save();
  x.translate(px, py);
  x.rotate((rnd(n + py) - 0.5) * 0.8);
  x.scale(r, r);
  x.lineCap = x.lineJoin = 'round';
  x.strokeStyle = x.fillStyle = color;
  const f = kind === 'heart' ? HEART : kind === 'star' ? STAR : SNOW;
  if (dark) { x.globalAlpha = 0.18; x.lineWidth = 0.7; x.stroke(f); }
  x.globalAlpha = 1;
  x.lineWidth = 0.16;
  if (kind !== 'snow') x.fill(f);
  x.stroke(f);
  x.restore();
}
function dust(x, px, py, n, w, color, dark) {
  const dot = (s, far, r, c, a) => { const t = rnd(s) * 6.2832; const d = Math.sqrt(rnd(s + 1)) * w * far; x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.arc(px + Math.cos(t) * d, py + Math.sin(t) * d, r, 0, 6.2832); x.fill(); };
  const s = n * 17 + px;
  dot(s, 0.25, w * 0.42, color, dark ? 0.09 : 0.07);
  for (let k = 1; k <= 4; k += 1) dot(s + k * 5.3, 0.72, 1.6 + rnd(s + k) * w * 0.09, rnd(s + k * 2.1) > 0.72 ? (dark ? '#fff' : '#F3C45A') : color, 0.5 + rnd(s + k * 3.7) * 0.5);
  if (n % 6 === 2) {
    x.save();
    x.translate(px + (rnd(s + 40) - 0.5) * w * 1.2, py + (rnd(s + 41) - 0.5) * w * 1.2);
    const r = w * (0.3 + rnd(s + 42) * 0.32);
    x.scale(r, r);
    x.globalAlpha = 1;
    x.fillStyle = dark ? '#fff' : '#E8A317';
    x.fill(GLINT);
    x.restore();
  }
}
// st — де зупинились: { i, left, n }; слід залежить лише від пройденого, тож показ і готовий рисунок однакові
function trail(x, p, w, kind, color, dark, to, st) {
  const gap = kind === 'glit' ? w * 0.26 : w * 2.35;
  const put = (a, b) => { if (kind === 'glit') dust(x, a, b, st.n, w, color, dark); else stamp(x, a, b, st.n, kind, w, color, dark); st.n += 1; };
  if (!st.n && to) { put(p[0], p[1]); st.i = 1; st.left = gap; }
  for (; st.i < to; st.i += 1) {
    const [ax, ay, bx, by] = [p[st.i * 3 - 3], p[st.i * 3 - 2], p[st.i * 3], p[st.i * 3 + 1]];
    const l = Math.hypot(bx - ax, by - ay);
    let at = st.left;
    for (; at <= l; at += gap) put(mix(ax, bx, at / l), mix(ay, by, at / l));
    st.left = at - l;
  }
}

export function brush(x, [, w, p, kind], color, dark, { to = p.length / 3, open = false, st = { i: 0, left: 0, n: 0 } } = {}) {
  if (to < 1) return;
  const size = sizeOf(kind, w);
  if (kind === 'pen') pen(x, p, size, color, dark, to, open, st);
  else if (kind === 'mark') mark(x, p, size, color, dark, to);
  else trail(x, p, size, kind, color, dark, to, st);
  x.globalAlpha = 1;
}

// Іскри, поки рисунок з'являється: [лінія, точка, x, y, розмір, фаза]
const SPARKS = 36;
export function sparksOf(s) {
  const all = [];
  s.forEach(([, w, p, kind], n) => {
    if (kind !== 'glit') return;
    const size = sizeOf(kind, w);
    let far = 0;
    for (let i = 0; i < p.length / 3; i += 1) {
      if (i) far += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]);
      if (i && far < size * 1.6) continue;
      far = 0;
      all.push([n, i, p[i * 3] + (rnd(i + n) - 0.5) * size, p[i * 3 + 1] + (rnd(i + n + 7) - 0.5) * size, 8 + size * 0.5, rnd(i * 3 + n) * 6.28]);
    }
  });
  const k = Math.max(1, all.length / SPARKS);
  return all.filter((_, i) => Math.floor(i / k) !== Math.floor((i - 1) / k));
}
export function drawSparks(x, sparks, line, to, now, dark) {
  x.fillStyle = dark ? '#fff' : '#FFC93C';
  for (const [n, i, px, py, size, phase] of sparks) {
    if (n > line || (n === line && i >= to)) continue;
    const g = Math.sin(now / 170 + phase);
    if (g <= 0) continue;
    x.save();
    x.translate(px, py);
    x.scale(size * g, size * g);
    x.globalAlpha = g;
    x.fill(GLINT);
    x.restore();
  }
  x.globalAlpha = 1;
}

// Зразок пензля на кнопці
export function swatch(canvas, kind, color, w, h) {
  const k = 3;
  if (canvas.width !== w * k) { canvas.width = w * k; canvas.height = h * k; }
  const x = canvas.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, canvas.width, canvas.height);
  const z = h / 90;
  x.setTransform(k * z, 0, 0, k * z, 0, 0);
  const wide = w / z;
  const one = STAMPS.includes(kind) && w === h;
  const n = 26;
  const p = one ? [wide / 2, 45, 0] : Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return kind === 'pen' ? [12 + (wide - 24) * t, 45 - 24 * Math.sin(t * 9.4), 5 + Math.round(9 * Math.abs(Math.sin(t * 9.4)))] : [16 + (wide - 32) * t, 45 + 12 * Math.sin(t * 6.28), 10];
  }).flat();
  brush(x, [0, one ? 28 : kind === 'pen' ? 14 : 7, p, kind], color, false);
}
