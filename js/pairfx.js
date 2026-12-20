// Парні реакції: один поставив 🥂🍷☕🤗, другий відповів тапом по ній — у обох коротка спільна анімація.
// 🥂 і 🍷 — намальовані келихи чокаються (бризки, іскри, «Дзынь!»), ☕ — чашки, 🤗 — два ведмедики обіймаються
import { h, toast, reduceMotion } from './ui.js';
import { sfx } from './sound.js';

export const PAIRED = ['🥂', '🍷', '☕', '🤗'];

const GLASS = (tint, wine) => `<svg viewBox="0 0 70 170" aria-hidden="true">
  <defs><linearGradient id="pf-l-${wine ? 'w' : 'c'}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${wine ? '#C2335A' : '#FFE9A8'}"/><stop offset="1" stop-color="${tint}"/></linearGradient>
  <clipPath id="pf-c-${wine ? 'w' : 'c'}">${wine ? '<path d="M10 10 Q35 4 60 10 Q66 62 35 82 Q4 62 10 10 Z"/>' : '<path d="M16 8 L54 8 L47 84 Q35 100 23 84 Z"/>'}</clipPath></defs>
  ${wine ? '<path d="M10 10 Q35 4 60 10 Q66 62 35 82 Q4 62 10 10 Z" fill="rgba(255,255,255,.12)"/>' : '<path d="M16 8 L54 8 L47 84 Q35 100 23 84 Z" fill="rgba(255,255,255,.12)"/>'}
  <g clip-path="url(#pf-c-${wine ? 'w' : 'c'})"><rect x="0" y="${wine ? 38 : 30}" width="70" height="80" fill="url(#pf-l-${wine ? 'w' : 'c'})"/>
    ${wine ? '' : '<circle cx="30" cy="70" r="2.2" fill="#fff" opacity=".8"/><circle cx="38" cy="58" r="1.6" fill="#fff" opacity=".8"/><circle cx="33" cy="46" r="1.2" fill="#fff" opacity=".8"/>'}</g>
  ${wine ? '<path d="M10 10 Q35 4 60 10 Q66 62 35 82 Q4 62 10 10 Z" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="2"/><path d="M35 82 L35 150" stroke="rgba(255,255,255,.9)" stroke-width="3" stroke-linecap="round"/>'
    : '<path d="M16 8 L54 8 L47 84 Q35 100 23 84 Z" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="2"/><path d="M35 94 L35 150" stroke="rgba(255,255,255,.9)" stroke-width="3" stroke-linecap="round"/>'}
  <ellipse cx="35" cy="154" rx="19" ry="5" fill="rgba(255,255,255,.25)" stroke="rgba(255,255,255,.9)" stroke-width="2"/></svg>`;

// Що летить назустріч: картинка, розмір, нахил при ударі, звук, текст і що сиплеться
const KINDS = {
  '🥂': { html: () => GLASS('#F2B33D', false), w: 72, h: 170, tilt: 14, sound: 'clink', word: 'Дзынь!', bits: ['✨', '💛'], drops: '#FFE07A' },
  '🍷': { html: () => GLASS('#7A1230', true), w: 72, h: 170, tilt: 14, sound: 'clink', word: 'Дзынь!', bits: ['✨', '❤️'], drops: '#E0466E' },
  '☕': { glyph: '☕', w: 88, h: 88, tilt: 10, sound: 'clink', word: 'Дзынь!', bits: ['☁️', '✨'], drops: '#C89A6A' },
  '🤗': { glyph: '🧸', w: 96, h: 96, tilt: -6, sound: 'chime', word: 'Обнимашки!', bits: ['❤️', '💕', '💗'], hug: true },
};

let busy = false;
// Програти анімацію пари; повтор — той самий виклик (тап по золотому значку)
export function pairFx(glyph) {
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
