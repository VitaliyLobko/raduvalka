// «Письмо запечатывается»: аркуш із вікна з'їжджає в конверт, клапан закривається, лягає сургуч, конверт відлітає.
// Лише transform/opacity (WAAPI). Дотик будь-де чи Esc — одразу кінець. Проміс — коли все скінчилось
import { h, reduceMotion, waxSeal, SAGITTARIUS_GLYPH } from './ui.js';
import { miniEnv } from './envelopes.js';
import { isStill } from './depth.js';

const FALL = 420;
const FLAP = 640;
const STAMP = 800;
const FLY = 900;
const END = 1250;

export const canSeal = () => !reduceMotion && !isStill() && !document.hidden;

// page — аркуш, з якого все починається; tint — стиль «--tint: …» і look: 'fest' | 'kraft' | ''; emoji — на сургучі;
// stay — конверт нікуди не летить, лишається на місці; onFly — мить, коли полетів (чи ліг сургуч)
export function sealFly({ page, text = '', tint = { tint: '', 'data-tint': '0' }, look = '', emoji = '', stay = false, onFly = null }) {
  if (!canSeal() || !page?.isConnected) { onFly?.(); return Promise.resolve(); }
  const from = page.getBoundingClientRect();
  const W = Math.min(280, innerWidth * 0.76);
  const H = W * 2 / 3;
  const left = (innerWidth - W) / 2;
  const top = Math.max(H * 0.45, innerHeight * 0.56 - H / 2);
  const env = miniEnv(emoji);
  if (!emoji) env.querySelector('.me-seal').innerHTML = waxSeal(SAGITTARIUS_GLYPH);
  const flap = env.querySelector('.me-flap');
  const seal = env.querySelector('.me-seal');
  const paper = h('div', { class: 'sf-paper', style: `width: ${from.width}px; height: ${Math.min(from.height, innerHeight)}px` }, h('p', {}, text.slice(0, 400)));
  env.querySelector('.me-back').after(h('span', { class: 'sf-clip' }, paper));
  const group = h('div', { class: 'sf-env', style: `left: ${left}px; top: ${top}px; width: ${W}px; ${tint.tint}`, 'data-tint': tint['data-tint'] }, env);
  const box = h('div', { class: `seal-fly${look ? ` is-${look}` : ''}${stay ? ' is-stay' : ''}`, 'aria-hidden': 'true' }, h('span', { class: 'sf-veil' }), group);
  document.body.append(box);
  const html = document.documentElement;
  html.classList.add('is-covered');

  const run = (el, frames, delay, duration, easing = 'ease-out') => el.animate(frames, { delay, duration, easing, fill: 'both' });
  const k = (W * 0.8) / from.width;
  const inX = W * 0.1;
  const up = -H * 0.42;
  run(box.firstChild, [{ opacity: 0 }, { opacity: 1 }], 0, 160);
  // Проявляється лише конверт: аркуш щільний з першого кадру, наче це той самий, на якому писали
  for (const el of [env.querySelector('.me-back'), env.querySelector('.me-front'), flap]) run(el, [{ opacity: 0 }, { opacity: 1 }], 0, 220);
  // Аркуш: з місця у вікні — над конверт, а тоді вниз, у кишеню
  run(paper, [
    { transform: `translate(${from.left - left}px, ${from.top - top}px) scale(1)`, easing: 'cubic-bezier(.4, 0, .3, 1)' },
    { transform: `translate(${inX}px, ${up}px) scale(${k})`, offset: 0.55, easing: 'cubic-bezier(.5, 0, .8, .6)' },
    { transform: `translate(${inX}px, ${H * 0.1}px) scale(${k})` },
  ], 0, FALL + 60, 'linear');
  run(flap, [{ transform: 'scaleY(-.9)' }, { transform: 'scaleY(0)' }], FALL, (FLAP - FALL) / 2, 'ease-in');
  run(seal, [{ opacity: 0, transform: 'scale(2.1) rotate(-14deg)' }, { opacity: 1, transform: 'scale(.92)', offset: 0.7 }, { opacity: 1, transform: 'none' }], FLAP, STAMP - FLAP, 'ease-in');
  flap.style.zIndex = '0';
  if (!stay) {
    run(group, [{ transform: 'none' }, { transform: 'translate(-14px, 6px) rotate(-3deg)', offset: 0.22 }, { transform: `translate(${innerWidth - left + 60}px, ${-H * 0.7}px) rotate(9deg)` }], FLY, END - FLY, 'ease-in');
    box.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], { delay: FLY + 60, duration: END - FLY - 60, fill: 'forwards' });
  }

  return new Promise((done) => {
    let flown = false;
    const fly = () => { if (!flown) { flown = true; onFly?.(); } };
    const timers = [
      // Клапан перевалив через верх — тепер він над аркушем
      setTimeout(() => {
        flap.style.zIndex = '';
        run(flap, [{ transform: 'scaleY(0)' }, { transform: 'none' }], 0, (FLAP - FALL) / 2);
      }, (FALL + FLAP) / 2),
      setTimeout(fly, stay ? FLAP : FLY),
      setTimeout(() => finish(), END),
    ];
    const onKey = (e) => { if (e.key === 'Escape') finish(); };
    function finish() {
      timers.forEach(clearTimeout);
      document.removeEventListener('keydown', onKey);
      box.remove();
      if (!document.querySelector('.sheet-write')) html.classList.remove('is-covered');
      fly();
      done();
    }
    box.addEventListener('pointerdown', finish);
    document.addEventListener('keydown', onKey);
  });
}
