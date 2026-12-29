// Рисунок від руки: формат і малювання (екран — draw.js, картка в чаті — drawcard.js).
// Дані: { v: 1, dark, bg, s: [[колір, товщина, [x, y, dt, …]]] } — аркуш W×H, dt — мс від попередньої точки; колір −1 — гумка
export const W = 800;
export const H = 1000;
export const COLORS = {
  light: ['#4A2545', '#D6336C', '#E8A317', '#2F9E63', '#3B7DD8', '#8B5CF6'],
  dark: ['#FFFFFF', '#FF5C9A', '#FFD24A', '#5BE3A0', '#6CC4FF', '#B79BFF'],
};
export const WIDTHS = [7, 14, 28];
const PAPER = { light: '#FFFDF8', dark: '#170F2B' };
const REPLAY_MS = 5500;
const GAP_MS = 140;

// Чуже може бути зіпсоване — лишаємо тільки те, що вміємо намалювати
export function cleanDrawing(d) {
  if (d?.v !== 1 || !Array.isArray(d.s)) throw new Error('drawing');
  const s = d.s.filter((x) => Array.isArray(x) && x[0] >= -1 && x[0] < COLORS.light.length && x[1] > 0 && x[1] <= 200 && Array.isArray(x[2]) && x[2].length >= 3 && x[2].every(Number.isFinite));
  return { v: 1, dark: d.dark ? 1 : 0, bg: /^data:image\/(jpeg|webp|png);base64,/.test(d.bg || '') ? d.bg : null, s };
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
function ink(x, [color, w, pts], dark, to = pts.length / 3) {
  if (to < 1) return;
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

// Полотно рисунка: готові лінії — окремим шаром, щоб кожен кадр малювати лише ту, що ведуть
export function painter(canvas) {
  const x = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const l = layer.getContext('2d');
  let d = { dark: 0, bg: null, s: [] };
  let bg = null;
  let live = null;
  let raf = 0;
  const flat = () => {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = d.dark ? PAPER.dark : PAPER.light;
    x.fillRect(0, 0, canvas.width, canvas.height);
    if (bg) {
      const k = Math.max(canvas.width / bg.naturalWidth, canvas.height / bg.naturalHeight);
      x.drawImage(bg, (canvas.width - bg.naturalWidth * k) / 2, (canvas.height - bg.naturalHeight * k) / 2, bg.naturalWidth * k, bg.naturalHeight * k);
      if (d.dark) { x.fillStyle = 'rgba(16, 9, 32, .5)'; x.fillRect(0, 0, canvas.width, canvas.height); }
    }
    x.drawImage(layer, 0, 0);
    if (live) { x.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); ink(x, live.s, d.dark, live.to); }
  };
  const later = () => { raf ||= requestAnimationFrame(() => { raf = 0; flat(); }); };
  const scale = () => l.setTransform(layer.width / W, 0, 0, layer.height / H, 0, 0);
  const all = (n = d.s.length) => {
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, layer.width, layer.height);
    scale();
    d.s.slice(0, n).forEach((s) => ink(l, s, d.dark));
  };
  let timer = 0;
  const api = {
    size(cssW, dpr = Math.min(2, window.devicePixelRatio || 1)) {
      const w = Math.max(1, Math.round(cssW * dpr));
      if (canvas.width === w) return;
      canvas.width = w; canvas.height = Math.round(w * H / W);
      layer.width = canvas.width; layer.height = canvas.height;
      all(); flat();
    },
    // blank — поки лише чистий аркуш (далі буде показ)
    async set(next, blank = false) {
      const src = next.bg || null;
      const img = src ? await loadBg(src).catch(() => null) : null;
      d = next; bg = img; all(blank ? 0 : undefined); flat();
    },
    // Лінія, яку ведуть зараз; гумку видно лише на шарі, тож вона стирає одразу
    drag(s) { if (s[0] < 0) { ink(l, s, 0); live = null; } else live = { s }; later(); },
    commit(s) { live = null; ink(l, s, d.dark); later(); },
    redraw() { live = null; all(); flat(); },
    stop() { cancelAnimationFrame(timer); timer = 0; if (live || api.playing) { api.playing = false; live = null; all(); flat(); } },
    playing: false,
    // Програти, як малювали: паузи між лініями короткі, довгий рисунок — швидше, разом не довше REPLAY_MS
    play(done = () => {}) {
      cancelAnimationFrame(timer);
      const times = d.s.map(([, , p]) => { let t = 0; const at = []; for (let i = 0; i < p.length; i += 3) { t += Math.min(120, Math.max(0, p[i + 2])); at.push(t); } return at; });
      const sum = times.reduce((n, a) => n + a.at(-1) + GAP_MS, 0) || 1;
      const k = Math.max(1, sum / REPLAY_MS);
      let i = 0; let from = 0; const t0 = performance.now();
      api.playing = true; live = null; all(0); flat();
      const step = (now) => {
        const t = Math.max(0, now - t0) * k;
        while (i < d.s.length && t >= from + times[i].at(-1)) { ink(l, d.s[i], d.dark); from += times[i].at(-1) + GAP_MS; i += 1; live = null; }
        if (i >= d.s.length) { api.playing = false; live = null; flat(); done(); return; }
        const to = times[i].filter((a) => a <= t - from).length;
        if (d.s[i][0] < 0) { if (to) ink(l, d.s[i], 0, to); live = null; } else live = to ? { s: d.s[i], to } : null;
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
