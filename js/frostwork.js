// Креслить памороззю пера по краях (js/frost.js): гілка росте від краю всередину, з неї — бічні під 60°, з тих — голки.
// Усе пораховано наперед і розкладено за часом; кадри йдуть лише поки щось росте чи тане
const rnd = (a, b) => a + Math.random() * (b - a);
const later = typeof requestAnimationFrame === 'function' ? (f) => requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16);
const GROW = 6500;

export function engine(cv) {
  const g = cv.getContext('2d');
  let lines = []; let next = 0; let t0 = 0; let holes = []; let busy = false; let tone = null;

  // Одне перо: відрізки [час, x1, y1, x2, y2, товщина, прозорість]
  function fern(x, y, a, len, born, depth, bend, w) {
    const step = depth ? 3.2 : 4.6; const n = Math.max(2, Math.round(len / step)); let side = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i += 1) {
      const p = i / n; const nx = x + Math.cos(a) * step; const ny = y + Math.sin(a) * step; const at = born + p * len * 26;
      lines.push([at, x, y, nx, ny, Math.max(0.35, w * (1 - p * 0.75)), 0.85 - depth * 0.16]);
      x = nx; y = ny; a += bend + rnd(-0.03, 0.03);
      if (depth < 2 && i > 0) { const l = len * (depth ? 0.34 : 0.42) * (1 - p) * rnd(0.6, 1.15); if (l > 4) { fern(x, y, a + side * 1.04, l, at, depth + 1, bend * 0.6, w * 0.6); side = -side; } }
    }
  }
  function frame(now) {
    const t = now - t0;
    // Ріст: спершу голубий підбій — на світлому тлі біле без нього губиться
    let i = next; while (i < lines.length && lines[i][0] <= t) i += 1;
    for (const [c, dw, k] of tone) {
      for (let q = 0.2; q < 1; q += 0.16) {
        g.strokeStyle = `rgba(${c},${(q * k).toFixed(2)})`; g.beginPath(); let any = false; let lw = 0;
        for (let j = next; j < i; j += 1) { const l = lines[j]; if (Math.abs(l[6] - q) > 0.08) continue; g.moveTo(l[1], l[2]); g.lineTo(l[3], l[4]); lw = Math.max(lw, l[5]); any = true; }
        if (any) { g.lineWidth = lw + dw; g.stroke(); }
      }
    }
    next = i;
    // Протаювання: коло ширшає, з нього інколи збігає крапля
    if (holes.length) {
      g.globalCompositeOperation = 'destination-out';
      holes = holes.filter((o) => {
        const p = Math.min(1, (now - o.at) / o.ms);
        if (o.drop) { const y = o.y + o.drop * p; g.fillStyle = 'rgba(0,0,0,.9)'; g.beginPath(); g.arc(o.x + Math.sin(y / 9) * 1.2, y, 2.6, 0, 7); g.fill(); return p < 1; }
        const r = o.r * (0.35 + 0.65 * p); const s = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, r); s.addColorStop(0, 'rgba(0,0,0,.5)'); s.addColorStop(0.65, 'rgba(0,0,0,.28)'); s.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = s; g.beginPath(); g.arc(o.x, o.y, r, 0, 7); g.fill(); return p < 1;
      });
      g.globalCompositeOperation = 'source-over';
    }
    if (next < lines.length || holes.length) later(frame); else busy = false;
  }
  const wake = () => { if (!busy) { busy = true; later(frame); } };

  return {
    grow({ w, h, k, night }) {
      cv.width = Math.round(w * k); cv.height = Math.round(h * k); g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = 'round';
      tone = night ? [['120,150,240', 1.6, 0.22], ['226,236,255', 0, 0.8]] : [['104,132,212', 1.5, 0.34], ['255,255,255', 0, 1]];
      lines = []; next = 0; holes = [];
      const big = Math.min(1.7, Math.max(1, w / 520)); const cx = w / 2; const cy = h / 2;
      // Густо й довго в кутах, до середини боків сходить нанівець; угорі й унизу — самі кути
      const seed = (x, y, inward, near) => { if (near < 0.05 || Math.random() > 0.35 + near) return; fern(x, y, inward + rnd(-0.4, 0.4), (16 + 104 * near ** 1.5) * big * rnd(0.6, 1.1), rnd(0, 1500) + (1 - near) * 1400, 0, rnd(-0.022, 0.022), 1.5); };
      const toward = (x, y) => Math.atan2(cy - y, cx - x);
      for (let y = 0; y <= h; y += 15 * big) { const near = Math.abs(y - cy) / cy; for (const x of [-2, w + 2]) seed(x, y, toward(x, y) * 0.5 + (x < 0 ? 0 : Math.PI * (toward(x, y) < 0 ? -0.5 : 0.5)), 0.12 + 0.88 * near ** 1.7); }
      for (let x = 0; x <= w; x += 15 * big) { const near = Math.abs(x - cx) / cx; for (const y of [-2, h + 2]) seed(x, y, toward(x, y), near ** 2.2 * 0.9); }
      const last = lines.reduce((m, l) => Math.max(m, l[0]), 1); for (const l of lines) l[0] *= GROW / last;
      lines.sort((a, b) => a[0] - b[0]);
      t0 = performance.now(); wake();
    },
    melt([x, y, tap]) {
      const now = performance.now();
      holes.push({ x, y, at: now, ms: tap ? 700 : 260, r: tap ? 44 : 30 });
      if (tap) for (let i = 0; i < 2; i += 1) if (Math.random() < 0.7) holes.push({ x: x + rnd(-20, 20), y: y + 18, at: now + 500, ms: rnd(900, 1800), drop: rnd(40, 130) });
      wake();
    },
    clear() { lines = []; next = 0; holes = []; g.clearRect(0, 0, 1e5, 1e5); },
  };
}

// У потоці: перше повідомлення — полотно, далі { do, v }
if (typeof document === 'undefined') {
  let e = null;
  onmessage = ({ data }) => { if (data.cv) e = engine(data.cv); else e?.[data.do](data.v); };
}
