// «🤫 Тихо»: утримання «Отправить» — над кнопкою «Отправить тихо», лист прийде без сповіщення (не розбудить).
// Звичайний тап — як і був. ok() — чи зараз кнопка саме відправляє (у рядку вона ще й 🎤 для голосового)
import { h } from './ui.js';

const HOLD = 450;

// Фокус лишається в полі тексту: інакше на телефоні ховається клавіатура й увесь екран стрибає
const keep = (e) => e.preventDefault();

function pop(btn, send) {
  const w0 = innerWidth;
  const place = () => {
    // Над кнопкою, правим краєм до неї; не за край екрана. Клавіатура виїхала чи сховалась — їдемо за кнопкою
    const r = btn.getBoundingClientRect();
    const w = box.offsetWidth;
    box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
    box.style.top = `${Math.max(8, r.top - box.offsetHeight - 8)}px`;
  };
  // Поворот екрана — закриваємо; зміна лише висоти (клавіатура) — переставляємо
  const onResize = () => { if (innerWidth !== w0) close(); else place(); };
  const close = () => { shade.remove(); box.remove(); removeEventListener('resize', onResize); visualViewport?.removeEventListener('resize', onResize); };
  const shade = h('div', { class: 'quiet-shade', onpointerdown: (e) => { e.preventDefault(); close(); }, onmousedown: keep });
  const box = h('div', { class: 'quiet-pop', role: 'menu' },
    h('button', {
      type: 'button', class: 'quiet-go', role: 'menuitem', onmousedown: keep,
      onclick: () => { close(); send(); },
    }, h('b', {}, '🤫 Отправить тихо'), h('small', {}, 'без уведомления — не разбудит')));
  document.body.append(shade, box);
  place();
  addEventListener('resize', onResize);
  visualViewport?.addEventListener('resize', onResize);
}

export function quietHold(btn, { ok = () => true, send }) {
  let timer = 0;
  let fired = false;
  let x0 = 0;
  let y0 = 0;
  const cancel = () => clearTimeout(timer);
  btn.addEventListener('pointerdown', (e) => {
    fired = false;
    if (e.button || !ok()) return;
    x0 = e.clientX;
    y0 = e.clientY;
    cancel();
    timer = setTimeout(() => { fired = true; navigator.vibrate?.(15); pop(btn, send); }, HOLD);
  });
  let moved = false;
  btn.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) { moved = true; cancel(); } });
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  // Пальцем: дотик забираємо собі — Android не вмикає свої жести довгого натискання (виділення, меню), які знімають
  // фокус із поля, ховають клавіатуру й зсувають екран. Тоді click сам не прийде — звичайний тап відправляємо тут
  let owned = false;
  btn.addEventListener('touchstart', (e) => {
    owned = e.touches.length === 1 && ok();
    moved = false;
    if (owned) e.preventDefault();
  }, { passive: false });
  btn.addEventListener('touchend', (e) => {
    if (!owned) return;
    owned = false;
    e.preventDefault();
    cancel();
    if (fired) { fired = false; return; }
    if (!moved) btn.click();
  }, { passive: false });
  btn.addEventListener('touchcancel', () => { owned = false; cancel(); });
  // Після утримання відпущений палець — не звичайна відправка
  btn.addEventListener('click', (e) => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  btn.addEventListener('contextmenu', (e) => { if (ok()) e.preventDefault(); });
}
