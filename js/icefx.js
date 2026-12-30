// Мороз на весь екран для 🥶: іній сходиться від країв, на склі виводять «Бр-р-р!», потім воно відтає й стікає краплями.
// Викликає fxlive.js, числа — база (× SLOW там)
import { screen, canvasOf, rnd } from './flood.js';

export const LAST = 6000;
const FULL = 2500;
const THAW = 4300;
const FROST = new URL('../art/season/glass-frost.webp', import.meta.url).href;

// Крижане перо: гілка з бічними голками під 60°. Лінії складаємо в paths за товщиною — і малюємо трьома штрихами
function feather(paths, d, x, y, a, len) {
  if (len < 7 || !paths[d]) return;
  const n = Math.max(3, Math.round(len / 13));
  const cx = Math.cos(a) * len;
  const cy = Math.sin(a) * len;
  paths[d].moveTo(x, y);
  paths[d].lineTo(x + cx, y + cy);
  for (let i = 1; i < n; i += 1) for (const side of [-1, 1]) feather(paths, d + 1, x + (cx * i) / n, y + (cy * i) / n, a + side * 1.05, len * 0.4 * (1 - i / n) + 3);
}
const glass = (w, h, dark) => canvasOf(w, h, (g) => {
  const fill = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  const [mid, edge] = dark ? ['#3F668F', '#7FA5C9'] : ['#8FBBE0', '#C4E0F4'];
  fill.addColorStop(0, mid);
  fill.addColorStop(1, edge);
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  const paths = [new Path2D(), new Path2D(), new Path2D()];
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * 6.283 + rnd(-0.1, 0.1);
    feather(paths, 0, w / 2 + Math.cos(a) * w * 0.62, h / 2 + Math.sin(a) * h * 0.58, a + Math.PI + rnd(-0.35, 0.35), rnd(150, 300));
  }
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.globalAlpha = dark ? 0.6 : 0.85;
  paths.forEach((path, d) => { g.lineWidth = 3 * 0.6 ** d; g.stroke(path); });
});
// Те саме скло з порожньою серединою: стискаючись, воно «наростає» від країв
const hollow = (w, h, from) => canvasOf(w, h, (g) => {
  g.drawImage(from, 0, 0);
  const r = Math.hypot(w, h) / 2;
  const cut = g.createRadialGradient(w / 2, h / 2, r * 0.34, w / 2, h / 2, r * 0.66);
  cut.addColorStop(0, '#000');
  cut.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = cut;
  g.fillRect(0, 0, w, h);
});

export function iceOver({ shape, slow }) {
  const s = screen(shape, slow, 'fx-ice');
  const { W, H, dark, part, move } = s;
  const sheet = glass(W, H, dark);
  const rim = part('ic-rim', 0, 0, W, H);
  rim.append(hollow(W, H, sheet));
  move(rim, [[350, 'scale(2)', 0], [600, 'scale(1.75)', 1], [1900, 'none', 1], [THAW + 100, 'none', 1], [LAST - 250, 'scale(2.1)', 0]], 'ease-out');
  const pane = part('ic-pane', 0, 0, W, H);
  pane.append(sheet);
  // Справжня паморозь (та сама, що в «Рисунке») — щойно завантажиться; без мережі лишаються намальовані пера
  const img = new Image();
  img.onload = () => {
    const g = sheet.getContext('2d');
    const k = Math.max(W / img.width, H / img.height);
    g.globalAlpha = dark ? 0.18 : 0.3;
    g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
  };
  img.src = FROST;
  move(pane, [[1650, 'scale(1.12)', 0], [FULL, 'none', 1], [THAW, 'none', 1], [THAW + 1000, 'none', 0]], 'ease-in-out');

  // Напис пальцем по інею
  const word = part('ic-word', 0, H * 0.36, W, 120);
  word.textContent = 'Бр-р-р!';
  word.animate([{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], { duration: 700, delay: FULL, easing: 'ease-in-out', fill: 'both' });
  move(word, [[FULL - 10, 'none', 0], [FULL, 'none', 1], ...Array.from({ length: 12 }, (_, i) => [FULL + 750 + i * 60, `translateX(${i % 2 ? 3 : -3}px)`]), [FULL + 1500, 'none', 1], [THAW, 'none', 1], [THAW + 700, 'translateY(26px) scale(1, 1.12)', 0]], 'linear');

  // Відтає: краплі стікають склом
  for (let i = 0; i < 16; i += 1) {
    const size = rnd(8, 17);
    const d = part('ic-drop', ((i + rnd(0.1, 0.9)) / 16) * W, rnd(0.05, 0.6) * H, size, size * 1.15);
    const t = THAW + rnd(0, 500);
    const far = rnd(0.2, 0.42) * H;
    move(d, [[t, 'scale(.3)', 0], [t + 180, 'none', 1], [t + 420, `translateY(${far * 0.12}px)`, 1, 'ease-in'], [Math.min(t + 1150, LAST - 120), `translateY(${far}px) scale(.85, 1.25)`, 1], [LAST - 50, `translateY(${far * 1.06}px) scale(.7, 1.2)`, 0]], 'ease-in-out');
  }
  s.show(FULL - 400, THAW + 400, THAW);
  s.end(LAST);
}
