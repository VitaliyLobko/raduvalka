// Парні реакції: один поставив 🥂🍷☕🤗, другий відповів тапом по ній — у обох коротка спільна анімація.
// 🥂🍷☕ — js/clink.js (наживо чи повтором), 🤗 — два ведмедики обіймаються
import { h, toast, reduceMotion } from './ui.js';
import { sfx } from './sound.js';

export const PAIRED = ['🥂', '🍷', '☕', '🤗'];
// Ці чокаються наживо (js/clink.js — тягнемо, лише коли знадобиться)
export const LIVE = ['🥂', '🍷', '☕'];

// Що летить назустріч: картинка, розмір, нахил при ударі, звук, текст і що сиплеться
const KINDS = {
  '🤗': { glyph: '🧸', w: 96, h: 96, tilt: -6, sound: 'chime', word: 'Обнимашки!', bits: ['❤️', '💕', '💗'], hug: true },
};

let busy = false;
// Програти анімацію пари; повтор — той самий виклик (тап по золотому значку)
export function pairFx(glyph) {
  if (LIVE.includes(glyph)) { import('./clink.js').then((m) => m.clinkFx(glyph)).catch(() => {}); return; }
  const k = KINDS[glyph];
  if (!k) return;
  if (reduceMotion) { sfx(k.sound); toast(`${glyph} ${k.word}`); return; }
  if (busy) return;
  busy = true;
  const layer = h('div', { class: 'pf-layer', 'aria-hidden': 'true' });
  const cx = innerWidth / 2;
  const cy = Math.min(innerHeight * 0.42, innerHeight - 220);
  const item = (side) => {
    const el = h('div', { class: `pf-item${k.glyph ? ' is-glyph' : ''}`, style: `width:${k.w}px;height:${k.h}px;left:${cx - k.w / 2}px;top:${cy - k.h / 2}px`, html: k.html ? k.html() : '' });
    if (k.glyph) el.append(h('span', { style: side > 0 ? 'display:inline-block;transform:scaleX(-1)' : '' }, k.glyph));
    return el;
  };
  const a = item(-1);
  const b = item(1);
  const word = h('p', { class: 'pf-word', style: `left:${cx}px;top:${cy - k.h / 2 - 34}px` }, k.word);
  layer.append(a, b, word);
  document.body.append(layer);
  // Підліт, удар (на 42 %), відскок і завмирання поруч
  const meet = k.hug ? k.w * 0.32 : k.w * 0.42;
  const far = Math.min(cx - k.w / 2 - 6, 150);
  const fly = (s) => [
    { transform: `translateX(${s * far}px) rotate(${s * -22}deg)`, opacity: 0 },
    { transform: `translateX(${s * (far * 0.6)}px) rotate(${s * -18}deg)`, opacity: 1, offset: 0.15 },
    { transform: `translateX(${s * meet}px) rotate(${s * k.tilt}deg)`, offset: 0.42, easing: 'ease-out' },
    { transform: `translateX(${s * (meet + (k.hug ? 4 : 16))}px) rotate(${s * (k.tilt * 0.4)}deg)`, offset: 0.55 },
    { transform: `translateX(${s * (meet + (k.hug ? 0 : 8))}px) rotate(${s * (k.tilt * 0.6)}deg)`, opacity: 1, offset: 0.85 },
    { transform: `translateX(${s * (meet + 8)}px) rotate(0deg)`, opacity: 0 },
  ];
  const DUR = 2600;
  a.animate(fly(-1), { duration: DUR, easing: 'ease-in-out', fill: 'forwards' });
  b.animate(fly(1), { duration: DUR, easing: 'ease-in-out', fill: 'forwards' });
  word.animate([{ opacity: 0, transform: 'translate(-50%, 10px) scale(.6)' }, { opacity: 0, offset: 0.4 }, { opacity: 1, transform: 'translate(-50%, 0) scale(1.1)', offset: 0.5 },
    { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.85 }, { opacity: 0, transform: 'translate(-50%, -8px) scale(1)' }], { duration: DUR, fill: 'forwards' });
  // У мить удару — бризки й іскри від точки зустрічі
  setTimeout(() => {
    sfx(k.sound);
    const top = k.hug ? cy - 10 : cy - k.h / 2 + 18;
    for (let i = 0; i < 16; i += 1) {
      const ang = -Math.PI / 2 + (i / 15 - 0.5) * Math.PI * 1.5;
      const dist = 60 + (i % 4) * 22;
      const bit = k.drops && i % 2 ? h('i', { class: 'pf-drop', style: `left:${cx}px;top:${top}px;background:${k.drops}` }) : h('b', { class: 'pf-bit', style: `left:${cx}px;top:${top}px` }, k.bits[i % k.bits.length]);
      layer.append(bit);
      bit.animate([{ transform: 'translate(-50%, -50%) scale(.4)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist + (k.hug ? -40 : 30)}px)) scale(1)`, opacity: 0 }],
      { duration: 900 + (i % 3) * 200, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
    }
  }, DUR * 0.42);
  setTimeout(() => { layer.remove(); busy = false; }, DUR + 100);
}
