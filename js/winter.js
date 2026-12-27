// Її зима без свята: з ялинки від тапу осипається сніг (потім намітає знов), узліссям пробігає лисичка й мишкує —
// пірнає носом у замет (тап — пірнає чи вистрибує), краї екрана часом беруться памороззю (js/frost.js)
import { h } from './ui.js';
import { foxTail, foxBody, foxFore, foxHind, foxHead, foxSnow, foxMound } from './foxart.js';
import { calm, isNewYear, rnd } from './nysky.js';
import { loop } from './skylife.js';
import { sfx } from './sound.js';
import { after, arc, burstOn } from './water.js';

const html = document.documentElement;
export const isFrosty = () => html.dataset.side === 'vona' && html.classList.contains('is-winter') && !['is-newyear', 'is-love', 'is-bday'].some((c) => html.classList.contains(c));
// Лисичка бігає і в Новий рік
const isFoxy = () => isFrosty() || (html.dataset.side === 'vona' && isNewYear());
const wide = () => innerWidth >= innerHeight;
const part = (cls, art) => h('i', { class: cls, html: art });
const swing = (el, frames, duration, time, extra = {}) => el.animate(frames.map((transform) => ({ transform })), { duration, iterations: Math.max(1, Math.round(time / duration)), easing: 'ease-in-out', ...extra });

// Ялинка: дві картини — гола й під снігом; сніг просто гасне, а грудки й курява падають окремо
const cap = h('i', { class: 'wfir-snow' });
const tree = h('span', { class: 'wfir-in' }, h('i', { class: 'wfir-bare' }), cap);
export const winterFir = h('span', { class: 'wfir' }, tree);
let bare = false;
// Намітає вісьмома сходинками: довга плавна зміна тримала б відеокарту зайнятою весь час
function regrow(k = 1) {
  if (k > 8) { bare = false; return; }
  setTimeout(() => { cap.style.opacity = (k / 8).toFixed(2); regrow(k + 1); }, k === 1 ? 14000 : 3500);
}
function shake() {
  sfx('pick');
  const s = bare ? 0.6 : 1;
  tree.animate([0, -1.7, 1.5, -1.1, 0.8, -0.4, 0].map((a) => ({ transform: `rotate(${(a * s).toFixed(2)}deg)` })), { duration: 1500, easing: 'ease-in-out' });
  const n = bare ? 7 : 26; const T = 1700;
  // Грудки: з гілок донизу, розгоняючись; унизу — дрібний розсип
  burstOn(winterFir, 'b', n, () => {
    const t = Math.sqrt(rnd(0.05, 1)); const x = 120 + rnd(-88, 88) * t; const y = 26 + 200 * t; const down = 256 + rnd(-6, 8) - y; const from = rnd(0, 0.3); const life = 0.28 + 0.34 * Math.sqrt(down / 230); const size = rnd(0.5, 1.5);
    const at = (q, o) => ({ offset: from + life * q, opacity: o, transform: `translate(${(x + (x - 120) * 0.1 * q).toFixed(1)}px, ${(y + down * q * q).toFixed(1)}px) scale(${(size * (1 - 0.25 * q)).toFixed(2)})` });
    return [{ ...at(0, 0), offset: 0 }, ...(from > 0.01 ? [at(0, 0)] : []), at(0.12, 1), at(0.4, 1), at(0.7, 1), at(1, 0.9), { ...at(1, 0), offset: Math.min(0.99, from + life + 0.06) }, { ...at(1, 0), offset: 1 }];
  }, T, 0, 'is-lump');
  if (bare) return;
  bare = true;
  // Курява: м'які хмарки сповзають по гілках і розходяться внизу
  burstOn(winterFir, 'u', 7, (i) => {
    const t = [0.3, 0.55, 0.75, 0.95, 1, 1, 1][i]; const x = 120 + [4, -22, 30, -50, 58, -8, 20][i]; const y = 26 + 200 * t; const k = 0.5 + t * 0.7;
    const at = (o, dy, s, offset) => ({ offset, opacity: o, transform: `translate(${(x + (x - 120) * 0.25 * offset).toFixed(1)}px, ${(y + dy).toFixed(1)}px) scale(${(s * k).toFixed(2)})` });
    return [at(0, 0, 0.3, 0), at(0.85, 18, 0.8, 0.25), at(0.5, 38, 1.2, 0.6), at(0, 46, 1.5, 1)];
  }, 1900, 120);
  after(160, () => { cap.style.opacity = '0'; });
  regrow();
}

// Лисичка
const legs = { foreFar: part('fx-fore is-far', foxFore), hindFar: part('fx-hind is-far', foxHind), hind: part('fx-hind', foxHind), fore: part('fx-fore', foxFore) };
const tail = part('fx-tail', foxTail);
const snowy = part('fx-snow', foxSnow);
const head = h('span', { class: 'fx-head' }, part('', foxHead), snowy);
const body = h('span', { class: 'fx-body' }, legs.foreFar, legs.hindFar, tail, part('', foxBody), legs.hind, legs.fore, head);
const mound = part('fx-mound', foxMound);
const face = h('span', { class: 'fx-face' }, h('i', { class: 'fx-shade' }), h('span', { class: 'fx-clip' }, body), mound);
const fox = h('span', { class: 'wfox' }, face);
const lane = h('span', { class: 'wfox-lane', 'aria-hidden': 'true' }, fox);
export const foxLane = lane;
// Що робить зараз: '' — немає, 'go' — біжить, 'air' — стрибає, 'down' — під снігом; poke() будить від тапу
let state = ''; let poke = null;
const nap = (ms) => new Promise((ok) => { const t = setTimeout(() => { poke = null; ok(false); }, ms); poke = () => { clearTimeout(t); poke = null; ok(true); }; });
const width = () => fox.offsetWidth || 90;
let pos = 0;
const stand = (x) => { pos = x; fox.style.transform = `translateX(${x.toFixed(1)}px)`; };

// Риссю до точки; true — тапнули дорогою, стала там, де була
async function trot(to, speed) {
  const from = pos; const w = width(); const ms = (Math.abs(to - from) / (w * speed)) * 1000; const beat = 560 / speed;
  state = 'go';
  const run = [fox.animate([{ transform: `translateX(${from.toFixed(1)}px)` }, { transform: `translateX(${to.toFixed(1)}px)` }], { duration: ms, fill: 'forwards' }),
    swing(legs.fore, ['rotate(26deg)', 'rotate(-30deg)', 'rotate(26deg)'], beat, ms), swing(legs.hindFar, ['rotate(22deg)', 'rotate(-28deg)', 'rotate(22deg)'], beat, ms),
    swing(legs.foreFar, ['rotate(-30deg)', 'rotate(26deg)', 'rotate(-30deg)'], beat, ms), swing(legs.hind, ['rotate(-28deg)', 'rotate(22deg)', 'rotate(-28deg)'], beat, ms),
    swing(body, ['none', 'translateY(-4%)', 'none'], beat / 2, ms), swing(tail, ['rotate(-5deg)', 'rotate(8deg)', 'rotate(-5deg)'], beat * 1.5, ms), swing(head, ['none', 'rotate(3deg)', 'none'], beat, ms)];
  const hit = await nap(ms);
  stand(hit ? from + (to - from) * Math.min(1, run[0].currentTime / ms) : to);
  run.forEach((a) => a.cancel());
  return hit;
}
// Сніг з-під лапок і морди
function spray(n, k) {
  const w = width(); const x = w * 0.62;
  burstOn(face, 'b', n, () => arc(x + rnd(-10, 10), w * 0.52, rnd(-26, 26) * k, rnd(8, 26) * k, rnd(0.6, 1.5), rnd(0.55, 0.98)), 900);
}
const JUMP = 820;
const DOWN = 'translate(20%, 34%) rotate(86deg)';
async function dive() {
  state = 'air';
  body.animate([{ transform: 'none', easing: 'ease-in-out' }, { transform: 'translate(-4%, 7%) rotate(-5deg)', offset: 0.2, easing: 'cubic-bezier(.2, .7, .5, 1)' }, { transform: 'translate(6%, -52%) rotate(-24deg)', offset: 0.48, easing: 'ease-in-out' },
    { transform: 'translate(15%, -56%) rotate(38deg)', offset: 0.66, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { transform: DOWN }], { duration: JUMP, fill: 'forwards' });
  legs.fore.animate([{ transform: 'none' }, { transform: 'rotate(-58deg)', offset: 0.5 }, { transform: 'rotate(-70deg)' }], { duration: JUMP });
  legs.hind.animate([{ transform: 'none' }, { transform: 'rotate(40deg)', offset: 0.5 }, { transform: 'rotate(26deg)' }], { duration: JUMP });
  await nap(JUMP - 60);
  fox.classList.add('is-down');
  spray(16, 1);
  state = 'down';
  // Хвіст угорі, лапи дриґають
  const wag = [swing(tail, ['rotate(-14deg)', 'rotate(16deg)', 'rotate(-14deg)'], 520, 9000), swing(legs.hind, ['rotate(20deg)', 'rotate(-16deg)', 'rotate(20deg)'], 380, 9000), swing(legs.hindFar, ['rotate(-16deg)', 'rotate(20deg)', 'rotate(-16deg)'], 380, 9000)];
  const hit = await nap(rnd(3200, 5200));
  state = 'air';
  spray(hit ? 22 : 14, hit ? 1.25 : 0.9);
  snowy.style.opacity = '1';
  fox.classList.remove('is-down');
  wag.forEach((a) => a.cancel());
  body.getAnimations().forEach((a) => a.cancel());
  body.animate([{ transform: DOWN }, { transform: `translate(8%, -${hit ? 46 : 26}%) rotate(8deg)`, offset: 0.5 }, { transform: 'translate(0, 3%)', offset: 0.85 }, { transform: 'none' }], { duration: hit ? 520 : 760, easing: 'ease-out' });
  await nap(hit ? 540 : 800);
  // Обтрушується
  swing(head, ['none', 'rotate(-9deg)', 'rotate(8deg)', 'none'], 210, hit ? 420 : 840); swing(tail, ['none', 'rotate(10deg)', 'rotate(-10deg)', 'none'], 260, 780);
  await nap(hit ? 420 : 1100);
  after(1600, () => { snowy.style.opacity = '0'; });
  return hit;
}
export async function foxRun() {
  if (state || !isFoxy() || calm() || !lane.offsetWidth) return;
  // Заєць ще скаче — перечекати, а не пропустити вихід: він вибігає на 7-й секунді, якраз перед нею
  if (document.querySelector('.hare')) { setTimeout(foxRun, 2000); return; }
  state = 'go';
  const w = width(); const W = lane.offsetWidth; const back = Math.random() < 0.5;
  // У Новий рік — між домиком (.331) і саньми (.318): домик позаду, сани попереду
  const feast = isNewYear() && !wide();
  lane.style.bottom = `calc(var(--ih) * ${(feast ? rnd(0.32, 0.329) : rnd(0.285, isNewYear() ? 0.315 : 0.325)).toFixed(3)})`;
  face.style.transform = back ? 'scaleX(-1)' : '';
  fox.classList.add('is-out');
  stand(back ? W + 10 : -w - 10); const out = back ? -w - 10 : W + 10;
  // Мишкує на відкритому, правіше ялинки (у Новий рік — ще й лівіше саней)
  let hit = await trot(W * (feast ? rnd(0.42, 0.48) : rnd(wide() ? 0.3 : 0.44, 0.64)) - w / 2, 0.95);
  if (!hit) {
    state = 'go';
    swing(head, ['none', 'rotate(-10deg)', 'rotate(7deg)', 'rotate(7deg)', 'none'], 1500, 1500); swing(tail, ['none', 'rotate(7deg)', 'none'], 750, 1500);
    await nap(1500);
  }
  hit = await dive();
  while (await trot(out, hit ? 2.3 : 1.05)) hit = await dive();
  fox.classList.remove('is-out');
  state = '';
}

const within = (el, x, y, m) => { const r = el.getBoundingClientRect(); return r.width && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; };
// Тап: 'fox' | 'fir' | ''. По ялинці — лише всередині її трикутника
export function tapWinter(x, y) {
  if (!isFoxy() || calm()) return '';
  if (state && within(fox, x, y, 8)) { if (state !== 'air') { sfx('pick'); poke?.(); } return 'fox'; }
  if (!isFrosty()) return '';
  const r = winterFir.getBoundingClientRect();
  if (!r.width || y < r.top + 10 || y > r.bottom - 24) return '';
  if (Math.abs(x - r.left - r.width / 2) > 10 + ((y - r.top) / r.height) * r.width * 0.46) return '';
  shake();
  return 'fir';
}

export const frostNow = () => (isFrosty() && !calm() ? import('./frost.js').then((m) => m.grow(isFrosty)).catch(() => {}) : null);
export function winterLoop() {
  loop(foxRun, 15000, 35000, 0.7);
  loop(frostNow, 24000, 120000, 0.5);
}
