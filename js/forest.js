// Його «Лес» (html.is-forest): живе поверх картини art/season/his-forest*.webp — полум'я, іскри й дим, місячна доріжка, ліхтарик у наметі, відсвіт вогнища
// (та сама картина, освітлена сильніше, мерехтить прозорістю), вудка з поплавком, зрідка сова, влітку світлячки, тихий тріск.
// Положення вогнища, поплавка й гілки сови — з dev/shaders/forest.frag (CSS-змінні в .fr-fx), міняти разом
import { h, reduceMotion, toast } from './ui.js';
import { crackle, hoot } from './sound.js';

const html = document.documentElement;
export const isForest = () => html.dataset.side === 'vin' && html.classList.contains('is-forest');
const quiet = () => reduceMotion || document.hidden || html.classList.contains('is-still') || html.classList.contains('is-covered');

const FLAME = (id, a, b, c) => `<svg viewBox="0 0 40 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient><filter id="${id}-b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.1"/></filter></defs><path d="M20 63C8 63 2 53 4 42C6 32 13 27 13 15C17 23 23 19 21 3C32 16 39 31 37 44C35 56 29 63 20 63Z" fill="url(#${id})" filter="url(#${id}-b)"/></svg>`;
const OWL = '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M8 10L12 2L16 9Q20 7 24 9L28 2L32 10Q37 18 36 30Q35 44 20 47Q5 44 4 30Q3 18 8 10Z" fill="#0B0D10"/><path d="M12 36Q20 41 28 36" stroke="#2A2420" stroke-width="1.4" fill="none"/><g class="fr-eyes"><circle cx="14" cy="19" r="4" fill="#FFC94A"/><circle cx="26" cy="19" r="4" fill="#FFC94A"/><circle cx="14" cy="19" r="1.8" fill="#120C04"/><circle cx="26" cy="19" r="1.8" fill="#120C04"/></g><path d="M18.5 24L20 28L21.5 24Z" fill="#3A2C1C"/></svg>';
const FLOAT = '<svg viewBox="0 0 10 22" aria-hidden="true"><path d="M5 0V5" stroke="#1A1A1A" stroke-width="1"/><ellipse cx="5" cy="9" rx="3.2" ry="4.2" fill="#E8372C"/><ellipse cx="5" cy="15" rx="3.2" ry="4.2" fill="#F2EEE6"/><ellipse cx="4" cy="8" rx="1" ry="1.8" fill="#FF8A70" opacity=".8"/></svg>';
// Вудка на рогатині: координати u/v картини (×1000, v — знизу), окремо телефон і широкий
const ROD = (b, f, t, p) => `<svg class="fr-rod" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
<path d="M${f[0]} ${1000 - 168}V${1000 - f[1]}M${f[0]} ${1000 - f[1]}l-12 -14M${f[0]} ${1000 - f[1]}l13 -13" stroke="#16100B" stroke-width="2.6" fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M${b[0]} ${1000 - b[1]}Q${(b[0] + t[0]) / 2} ${1000 - (b[1] + t[1]) / 2 - 18} ${t[0]} ${1000 - t[1]}" stroke="#120D09" stroke-width="2.2" fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M${b[0]} ${1000 - b[1]}Q${(b[0] + t[0]) / 2} ${1000 - (b[1] + t[1]) / 2 - 18} ${t[0]} ${1000 - t[1]}" stroke="#E89A55" stroke-width=".7" stroke-opacity=".45" fill="none" vector-effect="non-scaling-stroke"/>
<path d="M${t[0]} ${1000 - t[1]}Q${t[0] - 8} ${1000 - (t[1] + p[1]) / 2} ${p[0]} ${1000 - p[1] - 4}" stroke="#D8D4CC" stroke-width=".8" stroke-opacity=".45" fill="none" vector-effect="non-scaling-stroke"/></svg>`;

const vars = (el, o) => { for (const [k, v] of Object.entries(o)) el.style.setProperty(k, v); return el; };
const summer = () => [5, 6, 7].includes(new Date().getMonth());
// Зимовий ліс (html.is-frost ставить js/theme.js): озеро замерзло, падає сніг
const frost = () => html.classList.contains('is-frost');
// Ліхтарик у наметі: тап вмикає й гасить, памʼятається
const LAMP = 'radovalka:forest-lamp';
const lampOff = () => { try { return localStorage.getItem(LAMP) === '0'; } catch { return false; } };

// Шар у .ds-pic: відсвіт, вогнище з іскрами, вудка, поплавок, місце для сови, світлячки
export function forestLayer() {
  const sparks = Array.from({ length: 22 }, (_, i) => vars(h('i', i >= 12 ? { class: 'is-more' } : {}), {
    '--x': `${((Math.random() - 0.5) * 70).toFixed(1)}px`, '--h': (0.10 + Math.random() * 0.12).toFixed(3),
    '--t': `${(1.6 + Math.random() * 1.8).toFixed(2)}s`, '--delay': `${(-Math.random() * 3.4).toFixed(2)}s`,
  }));
  const flies = Array.from({ length: 9 }, () => vars(h('i', { class: 'fr-fly' }), {
    left: `${(30 + Math.random() * 62).toFixed(1)}%`, bottom: `${(17 + Math.random() * 22).toFixed(1)}%`,
    '--d': `${(8 + Math.random() * 7).toFixed(1)}s`, '--delay': `${(-Math.random() * 14).toFixed(1)}s`,
  }));
  const fx = h('span', { class: 'fr-fx' },
    h('span', { class: 'fr-lit' }),
    h('span', { class: 'fr-moonpath' }),
    h('span', { class: 'fr-door' }), h('span', { class: 'fr-door is-wide' }),
    h('span', { class: 'fr-rods', html: ROD([930, 165], [850, 247], [720, 360], [700, 300]) + ROD([940, 165], [880, 250], [790, 360], [775, 300]).replace('fr-rod', 'fr-rod is-wide') }),
    h('span', { class: 'fr-float' }, h('span', { class: 'fr-bob', html: FLOAT }), h('i', { class: 'fr-ring' })),
    h('span', { class: 'fr-fire' },
      h('span', { class: 'fr-glow' }),
      h('span', { class: 'fr-smoke' }, h('i'), h('i'), h('i'), h('i')),
      h('span', { class: 'fr-flame is-d', html: FLAME('fr-g4', '#A8220C', '#E8500F', '#FF8A2A') }),
      h('span', { class: 'fr-flame is-e', html: FLAME('fr-g5', '#A8220C', '#E8500F', '#FF8A2A') }),
      h('span', { class: 'fr-flame is-a', html: FLAME('fr-g1', '#B8260C', '#F05A12', '#FF9A2E') }),
      h('span', { class: 'fr-flame is-b', html: FLAME('fr-g2', '#E8520F', '#FF9A2A', '#FFD36A') }),
      h('span', { class: 'fr-flame is-c', html: FLAME('fr-g3', '#FFB43A', '#FFE08A', '#FFF8DA') }),
      h('span', { class: 'fr-sparks' }, ...sparks)),
    h('span', { class: 'fr-owl', html: OWL }),
    ...flies,
    h('span', { class: 'fr-snow' }));
  fx.classList.toggle('is-summer', summer());
  fx.classList.toggle('is-lamp-off', lampOff());
  requestAnimationFrame(moonPath);
  return fx;
}

// Місячна доріжка на воді — під Місяцем застосунку; яскравість — за освітленою часткою (у молодик нема)
export function moonPath() {
  const box = fx();
  const path = box?.querySelector('.fr-moonpath');
  const m = document.querySelector('.depth-vin .ds-moon-box');
  if (!path || !m || !isForest()) return;
  const r = box.getBoundingClientRect();
  const mr = m.getBoundingClientRect();
  if (!r.width || !mr.width) return;
  const u = (mr.left + mr.width / 2 - r.left) / r.width;
  const p = Number(m.dataset.phase) || 0;
  const lit = (1 - Math.cos(2 * Math.PI * p)) / 2;
  path.style.left = `${(u * 100).toFixed(2)}%`;
  path.style.opacity = u > 0.05 && u < 0.97 ? (0.15 + 0.6 * lit).toFixed(2) : '0';
}
addEventListener('resize', () => requestAnimationFrame(moonPath));

const fx = () => document.querySelector('.depth-vin .fr-fx');
const near = (el, x, y, pad) => { const r = el?.getBoundingClientRect(); return r && r.width && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; };

// Тап по вогнищу — підкинув дров: сніп іскор і хвилину вище полум'я; по поплавку, коли клює, — підсік
let stokeTimer = 0;
let bite = 0;
export function tapForest(x, y) {
  if (!isForest()) return false;
  const box = fx();
  if (!box) return false;
  // Сова на гілці — ухнула й полетіла
  const owlEl = box.classList.contains('has-owl') && !box.classList.contains('is-owl-off') && box.querySelector('.fr-owl');
  if (owlEl && near(owlEl, x, y, 24)) { owlAway(box); return true; }
  if (inTent(box, x, y)) { lamp(box); return true; }
  const float = box.querySelector('.fr-bob');
  if (near(float, x, y, 22)) {
    if (bite) { catchFish(box); return true; }
    ripple(box);
    return true;
  }
  const fire = box.querySelector('.fr-fire');
  if (!near(fire.querySelector('.fr-flame.is-a'), x, y, 34)) return splash(box, x, y);
  box.classList.add('is-stoked');
  clearTimeout(stokeTimer);
  stokeTimer = setTimeout(() => box.classList.remove('is-stoked'), 60000);
  if (!quiet()) burst(fire);
  return true;
}

function burst(fire) {
  const r = fire.querySelector('.fr-flame.is-a').getBoundingClientRect();
  const layer = h('div', { class: 'fr-burst', 'aria-hidden': 'true' });
  const x0 = r.left + r.width / 2;
  const y0 = r.top + r.height * 0.55;
  for (let i = 0; i < 26; i += 1) {
    const s = h('span');
    layer.append(s);
    const dx = (Math.random() - 0.5) * 120;
    const dy = 90 + Math.random() * 170;
    s.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
      { transform: `translate(${x0 + dx * 0.5}px, ${y0 - dy * 0.55}px) scale(.8)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x0 + dx}px, ${y0 - dy}px) scale(.3)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 1200, delay: Math.random() * 180, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'both' });
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 2800);
}

function ripple(box) {
  const ring = box.querySelector('.fr-ring');
  ring.classList.remove('is-on');
  void ring.offsetWidth;
  ring.classList.add('is-on');
}

// Тап по воді — кола від місця дотику
function splash(box, x, y) {
  const r = box.getBoundingClientRect();
  const u = (x - r.left) / r.width;
  const v = 1 - (y - r.top) / r.height;
  const wide = r.width > r.height;
  if (frost() || v < (wide ? 0.26 : 0.27) || v > (wide ? 0.49 : 0.46) || u < 0 || u > 1) return false;
  if (quiet()) return true;
  for (let i = 0; i < 2; i += 1) {
    const ring = h('i', { class: 'fr-wring' });
    ring.style.left = `${(u * 100).toFixed(2)}%`;
    ring.style.bottom = `${(v * 100).toFixed(2)}%`;
    ring.style.animationDelay = `${i * 0.35}s`;
    box.append(ring);
    setTimeout(() => ring.remove(), 2200);
  }
  return true;
}

// Намет у кадрі (u — частка ширини, v — знизу): передній торець, з dev/shaders/forest.frag (TENT)
function inTent(box, x, y) {
  const r = box.getBoundingClientRect();
  const u = (x - r.left) / r.width;
  const v = 1 - (y - r.top) / r.height;
  const [u0, u1] = r.width > r.height ? [0.09, 0.16] : [0.12, 0.34];
  return u >= u0 && u <= u1 && v >= 0.2 && v <= 0.3;
}

// Ліхтарик у наметі
function lamp(box) {
  const off = !box.classList.contains('is-lamp-off');
  box.classList.toggle('is-lamp-off', off);
  try { localStorage.setItem(LAMP, off ? '0' : '1'); } catch { /* приватний режим */ }
}

// Клює: поплавок смикається й пірнає; за 2,4 с не підсік — зійшла
export function nibble() {
  const box = fx();
  if (!isForest() || quiet() || !box || bite) return;
  box.classList.add('is-bite');
  ripple(box);
  bite = setTimeout(() => { box.classList.remove('is-bite'); bite = 0; }, 2400);
}
const FISH = ['карась', 'окунь', 'плотва', 'лещ', 'щучка', 'краснопёрка'];
function catchFish(box) {
  clearTimeout(bite);
  bite = 0;
  box.classList.remove('is-bite');
  ripple(box);
  const f = box.querySelector('.fr-bob').getBoundingClientRect();
  const fish = h('div', { class: 'fr-fish', 'aria-hidden': 'true', html: '<svg viewBox="0 0 40 20"><path d="M2 10Q12 0 26 6L38 1L34 10L38 19L26 14Q12 20 2 10Z" fill="#C9D2D8"/><circle cx="9" cy="9" r="1.4" fill="#10161A"/></svg>' });
  fish.style.transform = `translate(${f.left + f.width / 2 - 18}px, ${f.top}px)`;
  document.body.append(fish);
  fish.animate([
    { transform: `translate(${f.left - 18}px, ${f.top + 6}px) rotate(20deg)`, opacity: 0 },
    { transform: `translate(${f.left - 6}px, ${f.top - 70}px) rotate(-25deg)`, opacity: 1, offset: 0.45 },
    { transform: `translate(${f.left + 14}px, ${f.top + 4}px) rotate(-70deg)`, opacity: 0 },
  ], { duration: 1300, easing: 'ease-out', fill: 'both' });
  setTimeout(() => fish.remove(), 1400);
  toast(`🎣 Подсёк! ${FISH[Math.floor(Math.random() * FISH.length)]} — отпустил обратно`);
}

// Сова прилітає на гілку ялини, кліпає й крутить головою, потім зникає
let owlOn = false;
export function owl() {
  const box = fx();
  if (!isForest() || quiet() || owlOn || !box) return;
  owlOn = true;
  box.classList.add('has-owl');
  setTimeout(hoot, 1500);
  owlTimer = setTimeout(() => { box.classList.remove('has-owl', 'is-owl-off'); owlOn = false; }, 14000);
}
let owlTimer = 0;
// Сполохали: ухає й летить геть угору-праворуч
function owlAway(box) {
  hoot();
  box.classList.add('is-owl-off');
  clearTimeout(owlTimer);
  owlTimer = setTimeout(() => { box.classList.remove('has-owl', 'is-owl-off'); owlOn = false; }, 1600);
}

// Тріск — коли видно вогнище і нічого не звучить: голосове, кружок, дзвінок, погода настрою з вітром
const busy = () => document.body.classList.contains('is-recording') || document.body.classList.contains('is-calling')
  || !!document.querySelector('.is-playing, .is-rec') || /\bis-(snowstorm|storm-me|storm-them)\b/.test(html.className);
export function forestSound() {
  // Місяць застосунку з'являється пізніше за шар і рухається з фазою — доріжку підтягуємо тут же, раз на 1,5 с
  if (isForest() && !document.hidden) moonPath();
  crackle(isForest() && !document.hidden && !html.classList.contains('is-covered') && !busy(), summer(), frost());
}
document.addEventListener('visibilitychange', () => {
  forestSound();
  const box = fx();
  if (box && !document.hidden) { box.classList.toggle('is-summer', summer()); moonPath(); }
});
