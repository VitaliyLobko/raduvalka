// Мороз на склі (її зима): з країв екрана виростають крижані пера, тримаються пів хвилини й тануть; під пальцем протають одразу.
// Малює js/frostwork.js — в окремому потоці, щоб сторінка цього не відчувала. Дотиків не перехоплює
import { h } from './ui.js';

const HOLD = 34000;
let cv = null; let send = null; let on = false;
const pause = () => document.hidden || document.documentElement.classList.contains('is-covered') || ['is-recording', 'is-calling'].some((c) => document.body.classList.contains(c));
const touch = (e) => { if (e.type === 'pointerdown' || e.buttons || e.pointerType === 'touch') send?.('melt', [e.clientX, e.clientY, e.type === 'pointerdown']); };

async function start() {
  cv = h('canvas', { class: 'frost', 'aria-hidden': 'true' });
  document.querySelector('.depth-root').append(cv);
  if (cv.transferControlToOffscreen && window.Worker) {
    const w = new Worker(new URL('./frostwork.js', import.meta.url), { type: 'module' });
    const off = cv.transferControlToOffscreen();
    w.onerror = () => { send = null; cv.remove(); };
    w.postMessage({ cv: off }, [off]);
    send = (what, v) => w.postMessage({ do: what, v });
  } else {
    const e = (await import('./frostwork.js')).engine(cv);
    send = (what, v) => e[what](v);
  }
}

export async function grow(alive) {
  if (on || pause()) return;
  on = true;
  if (!cv) await start();
  if (!send) return;
  cv.style.transition = 'none'; cv.style.opacity = '1'; cv.style.display = 'block';
  // Росте під написами й картками, а знизу — від панелі вкладок: читати й натискати не заважає
  const h1 = document.querySelector('.tabs')?.getBoundingClientRect().top || innerHeight;
  cv.style.width = `${innerWidth}px`; cv.style.height = `${h1}px`;
  send('grow', { w: innerWidth, h: h1, k: Math.min(devicePixelRatio, 2), night: 'dark' in document.documentElement.dataset });
  addEventListener('pointerdown', touch, { passive: true, capture: true });
  addEventListener('pointermove', touch, { passive: true, capture: true });
  // Тримається пів хвилини; вікно поверх, дзвінок, інша тема чи поворот екрана — сходить швидко
  const size = innerWidth; const end = performance.now() + HOLD;
  const early = await new Promise((ok) => { const t = setInterval(() => { const cut = !alive() || pause() || innerWidth !== size; if (cut || performance.now() > end) { clearInterval(t); ok(cut); } }, 400); });
  cv.style.transition = `opacity ${early ? 0.6 : 6}s ease-in`; cv.style.opacity = '0';
  setTimeout(() => {
    removeEventListener('pointerdown', touch, { capture: true }); removeEventListener('pointermove', touch, { capture: true });
    cv.style.display = 'none'; send?.('clear'); on = false;
  }, 6200);
}
