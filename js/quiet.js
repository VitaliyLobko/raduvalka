// «🤫 Тихо»: утримання «Отправить» — над кнопкою «Отправить тихо», лист прийде без звуку й вібрації (не розбудить).
// Звичайний тап — як і був. ok() — чи зараз кнопка саме відправляє (у рядку вона ще й 🎤 для голосового)
import { h } from './ui.js';

const HOLD = 450;

function pop(btn, send) {
  const close = () => { shade.remove(); box.remove(); removeEventListener('resize', close); };
  const shade = h('div', { class: 'quiet-shade', onpointerdown: (e) => { e.preventDefault(); close(); } });
  const box = h('div', { class: 'quiet-pop', role: 'menu' },
    h('button', {
      type: 'button', class: 'quiet-go', role: 'menuitem',
      onclick: () => { close(); send(); },
    }, h('b', {}, '🤫 Отправить тихо'), h('small', {}, 'без звука и вибрации — не разбудит')));
  document.body.append(shade, box);
  // Над кнопкою, правим краєм до неї; не за край екрана
  const r = btn.getBoundingClientRect();
  const w = box.offsetWidth;
  box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
  box.style.top = `${Math.max(8, r.top - box.offsetHeight - 8)}px`;
  addEventListener('resize', close);
  box.querySelector('button').focus({ preventScroll: true });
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
  btn.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) cancel(); });
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  // Після утримання відпущений палець — не звичайна відправка
  btn.addEventListener('click', (e) => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  btn.addEventListener('contextmenu', (e) => { if (ok()) e.preventDefault(); });
}
