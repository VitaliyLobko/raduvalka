// Бенгальський вогонь: у новорічні дні рисунок на темному аркуші веде вогник. Лише поки показ — на самому рисунку його нема
const rnd = (a, b) => a + Math.random() * (b - a);
const HUES = ['#FFF6D8', '#FFE08A', '#FFC04D'];
const RAYS = 54;
const REACH = 150;
// Промені міняються ~25 разів на секунду, не щокадру: так іскриться, а не рябить
const FLICK = 40;
const HOT = 26;

let glow = null;
function halo() {
  if (glow) return glow;
  glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const x = glow.getContext('2d');
  const g = x.createRadialGradient(64, 64, 1, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 244, 200, .95)'); g.addColorStop(0.14, 'rgba(255, 214, 110, .6)'); g.addColorStop(0.5, 'rgba(255, 160, 60, .16)'); g.addColorStop(1, 'rgba(255, 140, 40, 0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return glow;
}

export function sparkler() {
  let rays = [];
  let flick = 0;
  let embers = [];
  let last = 0;
  let heat = 0;
  let spot = null;
  const shuffle = () => {
    rays = HUES.map(() => new Path2D());
    for (let i = 0; i < RAYS; i += 1) {
      const f = rays[i % 3];
      const a = rnd(0, 6.283);
      const r0 = rnd(8, 40);
      const r1 = r0 + 24 + rnd(0, 1) ** 1.6 * 100;
      const at = (r, d) => [Math.cos(a) * r, Math.sin(a) * r + d];
      // Довгі іскри прогинаються донизу
      const drop = (r1 / 130) ** 2 * 16;
      const end = at(r1, drop);
      f.moveTo(...at(r0, 0));
      f.quadraticCurveTo(...at((r0 + r1) / 2, drop / 4), ...end);
      if (i % 4 === 0) for (let j = 0; j < 5; j += 1) { const b = a + j * 1.257; f.moveTo(...end); f.lineTo(end[0] + Math.cos(b) * 10, end[1] + Math.sin(b) * 10); }
    }
  };
  // tip — [x, y] кінчика або null (палець відірвано); p, to — лінія, яку ведуть
  return function draw(x, tip, p, to, now) {
    const dt = Math.min(60, now - (last || now));
    last = now;
    if (tip) spot = tip;
    heat = tip ? 1 : Math.max(0, heat - dt / 260);
    x.lineCap = 'round';
    // Свіжа лінія гаряча
    if (tip) {
      x.strokeStyle = '#FFF3C4';
      for (let i = Math.max(1, to - HOT); i < to; i += 1) {
        const h = 1 - (to - i) / HOT;
        x.globalAlpha = h * h * 0.6;
        x.lineWidth = 6 + 14 * h;
        x.beginPath(); x.moveTo(p[i * 3 - 3], p[i * 3 - 2]); x.lineTo(p[i * 3], p[i * 3 + 1]); x.stroke();
      }
      if (embers.length < 46) for (let i = Math.random() < dt / 22 ? 2 : 1; i > 0; i -= 1) embers.push({ x: tip[0] + rnd(-8, 8), y: tip[1], vx: rnd(-0.12, 0.12), vy: rnd(-0.12, 0.1), r: rnd(1.6, 4), t: 0, life: rnd(420, 900), c: HUES[Math.floor(rnd(0, 3))] });
    }
    embers = embers.filter((e) => e.t < e.life);
    for (const e of embers) {
      e.t += dt; e.vy += dt * 0.0005; e.x += e.vx * dt; e.y += e.vy * dt;
      x.globalAlpha = 1 - e.t / e.life;
      x.fillStyle = e.c;
      x.beginPath(); x.arc(e.x, e.y, e.r, 0, 6.283); x.fill();
    }
    if (heat > 0 && spot) {
      if (now - flick > FLICK || !rays.length) { shuffle(); flick = now; }
      x.save();
      x.translate(...spot);
      x.scale(0.55 + heat * 0.45, 0.55 + heat * 0.45);
      x.globalAlpha = heat;
      x.drawImage(halo(), -REACH, -REACH, REACH * 2, REACH * 2);
      rays.forEach((f, i) => { x.globalAlpha = heat * (0.95 - i * 0.18); x.strokeStyle = HUES[i]; x.lineWidth = 2.4 - i * 0.5; x.stroke(f); });
      x.globalAlpha = heat;
      x.fillStyle = '#fff';
      x.beginPath(); x.arc(0, 0, 9, 0, 6.283); x.fill();
      x.restore();
    }
    x.globalAlpha = 1;
  };
}
