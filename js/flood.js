// Заливка екрана для сценок 🍾 🌊 ☕ 🥶: шар на весь екран, хвиля вгору й униз, дотик — одразу до фіналу
import { parts } from './fxparts.js';

export const rnd = (a, b) => a + Math.random() * (b - a);
// Плавний старт і плавна зупинка, без ривка швидкості на краях
export const smooth = (v) => { const x = Math.max(0, Math.min(1, v)); return x * x * x * (x * (x * 6 - 15) + 10); };
// Висота горбів хвилі
export const EDGE = 90;

export function canvasOf(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
// Горбистий верхній край, як у піни
export function bumps(g, w, h, step) {
  g.beginPath();
  g.rect(0, EDGE, w, h);
  for (let x = -20; x < w + 40; x += step) {
    const r = rnd(26, 48);
    g.moveTo(x + r, EDGE);
    g.arc(x, EDGE + rnd(-16, 14), r, 0, 6.284);
  }
  g.fill();
}

// slow — у скільки разів сценка повільніша за числа в ній (SLOW у fxlive.js)
export function screen(shape, slow, cls = '') {
  const W = innerWidth;
  const H = innerHeight;
  const layer = shape(`fx-parts fx-flood ${cls}`, 0, 0);
  const { part, move } = parts(layer);
  return {
    W, H, layer, part, move,
    dark: document.documentElement.hasAttribute('data-dark'),
    // Полотно чекає за нижнім краєм і піднімається на up. Одна крива з 60 точок: кілька відрізків з easing
    // гальмували б хвилю на кожному стику
    ride(canvas, up, [rise, full, fall, gone], sway, late = 0) {
      const s = part('fx-ridge', -20, H + 10, W + 40, canvas.height);
      s.append(canvas);
      const from = rise + late;
      const to = gone - late;
      move(s, Array.from({ length: 61 }, (_, i) => {
        const t = from + ((to - from) * i) / 60;
        const k = smooth((t - from) / (full - rise)) * (1 - smooth((t - fall + late) / (gone - fall)));
        return [t, `translate(${(sway * Math.sin((t - from) / 330) * Math.sin(Math.PI * k)).toFixed(1)}px, ${(-up * k).toFixed(1)}px)`];
      }), 'linear');
      return s;
    },
    say(text, top, on, off) {
      const s = part('fx-flood-say', 0, H * top, W, 120);
      s.textContent = text;
      move(s, [[on, 'scale(.3) rotate(-6deg)', 0], [on + 280, 'scale(1.12) rotate(2deg)', 1], [on + 420, 'none'], [off, 'none', 1], [off + 260, 'translateY(50px) scale(.9)', 0]], 'ease-out');
      return s;
    },
    // Поки чату не видно (open…shut), дотик не йде крізь шар, а перемотує сценку на end. also — ще шари тієї ж сценки
    show(open, shut, end, also = []) {
      const timers = [setTimeout(() => layer.classList.add('is-full'), open * slow), setTimeout(() => layer.classList.remove('is-full'), shut * slow)];
      layer.addEventListener('click', () => {
        layer.classList.remove('is-full');
        timers.forEach(clearTimeout);
        for (const a of [layer, ...also].flatMap((x) => x.getAnimations({ subtree: true }))) if (a.currentTime < end * slow) a.currentTime = end * slow;
      });
      document.body.append(layer);
    },
    // Прибрати все на last
    end(last, also = []) {
      layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: last - 200, fill: 'forwards' }).finished.finally(() => [layer, ...also].forEach((x) => x.remove()));
    },
  };
}
