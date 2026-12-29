// Рисунок від руки: формат і малювання (екран — draw.js, картка в чаті — drawcard.js).
// Дані: { v: 1, dark, bg, s: [[колір, товщина, [x, y, dt, …], пензель]] } — аркуш W×H, dt — мс від попередньої точки; колір −1 — гумка
import { sparkler } from './drawfire.js';
import { brush, isBrush, isTrail, sparksOf, drawSparks } from './drawbrush.js';

export const W = 800;
export const H = 1000;
export const COLORS = {
  light: ['#4A2545', '#D6336C', '#E8A317', '#2F9E63', '#3B7DD8', '#8B5CF6'],
  dark: ['#FFFFFF', '#FF5C9A', '#FFD24A', '#5BE3A0', '#6CC4FF', '#B79BFF'],
};
export const WIDTHS = [7, 14, 28, 44];
// На склі пальцем — ширше, ніж олівцем
export const LINE_K = 1.3;
const GLASS_KIND = ['lights', 'aurora', 'photo'];
const PAPER = { light: '#FFFDF8', dark: '#170F2B' };
const REPLAY_MS = 5500;
const GAP_MS = 140;
const SHINE_MS = 1400;
const FIRE_MS = 900;

// Чуже може бути зіпсоване — лишаємо тільки те, що вміємо намалювати
export function cleanDrawing(d) {
  if (d?.v !== 1 || !Array.isArray(d.s)) throw new Error('drawing');
  const s = d.s.filter((x) => Array.isArray(x) && x[0] >= -1 && x[0] < COLORS.light.length && x[1] > 0 && x[1] <= 200 && Array.isArray(x[2]) && x[2].length >= 3 && x[2].every(Number.isFinite)).map(([c, w, p, k]) => (c >= 0 && isBrush(k) ? [c, w, p, k] : [c, w, p]));
  const bg = /^data:image\/(jpeg|webp|png);base64,/.test(d.bg || '') ? d.bg : null;
  const glass = GLASS_KIND.includes(d.glass) && (d.glass !== 'photo' || bg) ? d.glass : '';
  return { v: 1, dark: d.dark ? 1 : 0, glass, bg, s };
}

const loadBg = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };

// Одна лінія цілком, крізь середини відрізків — без кутів. to — скільки точок уже є
function trace(x, pts, to) {
  x.beginPath();
  x.moveTo(pts[0], pts[1]);
  if (to < 2) { x.lineTo(pts[0] + 0.1, pts[1]); return; }
  for (let i = 1; i < to - 1; i += 1) {
    const a = i * 3;
    x.quadraticCurveTo(pts[a], pts[a + 1], (pts[a] + pts[a + 3]) / 2, (pts[a + 1] + pts[a + 4]) / 2);
  }
  x.lineTo(pts[(to - 1) * 3], pts[(to - 1) * 3 + 1]);
}
function ink(x, s, dark, to = s[2].length / 3, more = {}) {
  const [color, w, pts, kind] = s;
  if (to < 1) return;
  if (kind) { brush(x, s, COLORS[dark ? 'dark' : 'light'][color], dark, { ...more, to }); return; }
  trace(x, pts, to);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const pass = (width, style, alpha = 1) => { x.lineWidth = width; x.strokeStyle = style; x.globalAlpha = alpha; x.stroke(); };
  if (color < 0) { x.globalCompositeOperation = 'destination-out'; pass(w, '#000'); x.globalCompositeOperation = 'source-over'; } else if (!dark) pass(w, COLORS.light[color]);
  else {
    // Світіння — кількома широкими прозорими проходами: shadowBlur на телефоні гальмує
    const c = COLORS.dark[color];
    pass(w + 26, c, 0.07); pass(w + 16, c, 0.12); pass(w + 7, c, 0.25); pass(w, c); pass(w * 0.35, '#fff', 0.75);
  }
  x.globalAlpha = 1;
}

// На склі лінія — слід: суцільна маска (extra — ширше, для берега інею); гумка стирає маску, тобто морозить
function trackIn(x, [color, w, pts], extra = 0, to = pts.length / 3) {
  if (to < 1) return;
  trace(x, pts, to);
  x.lineCap = x.lineJoin = 'round';
  x.strokeStyle = '#fff';
  const was = x.globalCompositeOperation;
  if (color < 0) x.globalCompositeOperation = 'destination-out';
  x.lineWidth = w * LINE_K + extra;
  x.stroke();
  x.globalCompositeOperation = was;
}

// Полотно рисунка: готові лінії — окремим шаром, щоб кожен кадр малювати лише ту, що ведуть
export function painter(canvas) {
  const x = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const l = layer.getContext('2d');
  let d = { dark: 0, bg: null, s: [] };
  let bg = null;
  // Скло: вікно з інеєм (drawglass.js), другий шар — берег сліду, краплі й мороз
  let pane = null;
  let glassy = null;
  const rim = document.createElement('canvas');
  const e = rim.getContext('2d');
  let born = [];
  let frozen = 1;
  let live = null;
  // Блискітки й штампи: де зупинився кожен слід; іскри — лише поки показ
  let walk = new WeakMap();
  const steps = (s) => { if (!walk.has(s)) walk.set(s, { i: 0, left: 0, n: 0 }); return walk.get(s); };
  // Лягає одразу на готовий шар: гумка й сліди
  const direct = (s) => s[0] < 0 || (!pane && isTrail(s[3]));
  let sparks = [];
  let shown = [0, 0];
  let fire = null;
  let raf = 0;
  const flat = () => {
    if (pane) {
      const drops = glassy.dropsAt(d.s, (n) => (born[n] === undefined ? 0 : born[n]), performance.now());
      const v = live && live.s[0] >= 0 ? live : null;
      pane(x, { mask: layer, rim, frozen, drops, live: v && ((c, extra) => trackIn(c, v.s, extra, v.to)) });
      if (drops.some((q) => q.t < 1) && !api.playing) later();
      return;
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = d.dark ? PAPER.dark : PAPER.light;
    x.fillRect(0, 0, canvas.width, canvas.height);
    if (bg) {
      const k = Math.max(canvas.width / bg.naturalWidth, canvas.height / bg.naturalHeight);
      x.drawImage(bg, (canvas.width - bg.naturalWidth * k) / 2, (canvas.height - bg.naturalHeight * k) / 2, bg.naturalWidth * k, bg.naturalHeight * k);
      if (d.dark) { x.fillStyle = 'rgba(16, 9, 32, .5)'; x.fillRect(0, 0, canvas.width, canvas.height); }
    }
    x.drawImage(layer, 0, 0);
    if (live) { x.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); ink(x, live.s, d.dark, live.to, { open: true, st: steps(live.s) }); }
    if (sparks.length) { x.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); drawSparks(x, sparks, shown[0], shown[1], performance.now(), d.dark); }
    if (fire) {
      const [i, to] = shown;
      const s = d.s[i];
      const on = s && s[0] >= 0 && to > 0;
      x.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      fire(x, on ? [s[2][to * 3 - 3], s[2][to * 3 - 2]] : null, on ? s[2] : null, to, performance.now());
    }
  };
  const later = () => { raf ||= requestAnimationFrame(() => { raf = 0; flat(); }); };
  const scale = () => { l.setTransform(layer.width / W, 0, 0, layer.height / H, 0, 0); e.setTransform(layer.width / W, 0, 0, layer.height / H, 0, 0); };
  const lay = (s, to) => { if (pane) { trackIn(l, s, 0, to); trackIn(e, s, s[0] < 0 ? -6 : 9, to); } else ink(l, s, d.dark, to, isTrail(s[3]) ? { st: steps(s) } : {}); };
  const glaze = async () => {
    if (!d.glass) return null;
    glassy ||= await import('./drawglass.js');
    return glassy.glassPane(d.glass, bg, canvas.width, canvas.height, W);
  };
  // Картинки їдуть мережею: спрацьовує лише останній вибір
  let turn = 0;
  const all = (n = d.s.length) => {
    walk = new WeakMap();
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, layer.width, layer.height);
    e.setTransform(1, 0, 0, 1, 0, 0);
    e.clearRect(0, 0, rim.width, rim.height);
    scale();
    d.s.slice(0, n).forEach((s) => lay(s));
  };
  let timer = 0;
  const api = {
    size(cssW, dpr = Math.min(2, window.devicePixelRatio || 1)) {
      const w = Math.max(1, Math.round(cssW * dpr));
      if (canvas.width === w) return;
      canvas.width = w; canvas.height = Math.round(w * H / W);
      layer.width = canvas.width; layer.height = canvas.height;
      rim.width = canvas.width; rim.height = canvas.height;
      if (d.glass) { const my = ++turn; glaze().then((g) => { if (my !== turn) return; pane = g; all(); flat(); }); }
      else { all(); flat(); }
    },
    // blank — поки лише чистий аркуш (далі буде показ)
    async set(next, blank = false) {
      const my = ++turn;
      const src = next.bg || null;
      const img = src ? await loadBg(src).catch(() => null) : null;
      if (my !== turn) return;
      d = next; bg = img;
      const g = await glaze();
      if (my !== turn) return;
      pane = g; born = []; frozen = blank ? 0 : 1; all(blank ? 0 : undefined); if (blank) born = d.s.map(() => Infinity); flat();
    },
    // Лінія, яку ведуть зараз; гумку видно лише на шарі, тож вона стирає одразу
    drag(s) { if (direct(s)) { lay(s); live = null; } else live = { s }; later(); },
    commit(s) { live = null; lay(s); born[d.s.indexOf(s)] = performance.now(); later(); },
    redraw() { live = null; sparks = []; fire = null; born = []; frozen = 1; all(); flat(); },
    stop() { cancelAnimationFrame(timer); timer = 0; if (live || api.playing) { api.playing = false; live = null; sparks = []; fire = null; born = []; frozen = 1; all(); flat(); } },
    playing: false,
    // Програти, як малювали: паузи між лініями короткі, довгий рисунок — швидше, разом не довше REPLAY_MS
    // flame — лінію веде бенгальський вогонь (лише темний аркуш)
    play(done = () => {}, flame = false) {
      cancelAnimationFrame(timer);
      const times = d.s.map(([, , p]) => { let t = 0; const at = []; for (let i = 0; i < p.length; i += 3) { t += Math.min(120, Math.max(0, p[i + 2])); at.push(t); } return at; });
      const sum = times.reduce((n, a) => n + a.at(-1) + GAP_MS, 0) || 1;
      const k = Math.max(1, sum / REPLAY_MS);
      const cold = pane ? glassy.FREEZE_MS : 0;
      let last = 0; let i = 0; let from = 0; const t0 = performance.now() + cold;
      born = d.s.map(() => Infinity); frozen = pane ? 0 : 1;
      sparks = pane ? [] : sparksOf(d.s); shown = [0, 0];
      fire = flame && d.dark && !pane ? sparkler() : null;
      let tail = Math.max(sparks.length ? SHINE_MS : 0, fire ? FIRE_MS : 0);
      api.playing = true; live = null; all(0); flat();
      const step = (now) => {
        if (now < t0) { frozen = Math.max(0, 1 - (t0 - now) / cold); flat(); timer = requestAnimationFrame(step); return; }
        frozen = 1;
        const t = Math.max(0, now - t0) * k;
        while (i < d.s.length && t >= from + times[i].at(-1)) { lay(d.s[i]); born[i] = now; from += times[i].at(-1) + GAP_MS; i += 1; live = null; }
        // Домальовано — блискітки ще трохи іскрять
        if (i >= d.s.length && tail) { tail = Math.max(0, tail - (now - last)); last = now; shown = [i, 0]; flat(); timer = requestAnimationFrame(step); return; }
        last = now;
        if (i >= d.s.length) { sparks = []; fire = null; api.playing = false; live = null; flat(); done(); return; }
        const to = times[i].filter((a) => a <= t - from).length;
        shown = [i, to];
        if (direct(d.s[i])) { if (to) lay(d.s[i], to); live = null; } else live = to ? { s: d.s[i], to } : null;
        flat();
        timer = requestAnimationFrame(step);
      };
      timer = requestAnimationFrame(step);
    },
  };
  return api;
}

// Готова картинка — «Сохранить»
export async function drawingBlob(d) {
  const c = document.createElement('canvas');
  const p = painter(c);
  p.size(W, 1.5);
  await p.set(d);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', 0.93));
}
