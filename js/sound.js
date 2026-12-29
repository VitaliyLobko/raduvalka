// Звуки Радовалки. Мелодію грає справжній інструмент — записи FluidR3 GM (CC BY 3.0, sounds/CREDITS.md);
// шурхоти, стуки, сплески й іскри-дзвіночки — синтез Web Audio, однакові для всіх.
// Усі ноти з однієї пентатоніки ре-мажор, тож будь-які два звуки поспіль звучать разом. Тихо, з легким відлунням.
// Кожен обирає свій інструмент у «О Радовалке». Моє (відправила, сходила) — моїм інструментом,
// те, що прийшло від другого (лист, його хід), — його.
// Браузер дає звук лише після першого дотику до сторінки — до того мовчимо. Вимикач — у «О Радовалке»
const OFF = 'radovalka:sound-off';
export function soundOn() { try { return localStorage.getItem(OFF) !== '1'; } catch { return true; } }
export function setSound(on) {
  try { if (on) localStorage.removeItem(OFF); else localStorage.setItem(OFF, '1'); } catch { /* приватне вікно */ }
}

// Інструменти: назва і «на чому грає» (для підпису про другого)
export const INSTRUMENTS = {
  kalimba: { name: 'Калимба', on: 'на калимбе' },
  harp: { name: 'Арфа', on: 'на арфе' },
  flute: { name: 'Флейта', on: 'на флейте' },
  violin: { name: 'Скрипка', on: 'на скрипке' },
  cello: { name: 'Виолончель', on: 'на виолончели' },
  bass: { name: 'Контрабас', on: 'на контрабасе' },
  bells: { name: 'Колокольчики', on: 'на колокольчиках' },
  musicbox: { name: 'Шкатулка', on: 'на музыкальной шкатулке' },
  celesta: { name: 'Челеста', on: 'на челесте' },
  vibes: { name: 'Вибрафон', on: 'на вибрафоне' },
  marimba: { name: 'Маримба', on: 'на маримбе' },
  piano: { name: 'Рояль', on: 'на рояле' },
  guitar: { name: 'Гитара', on: 'на гитаре' },
  harmonica: { name: 'Гармошка', on: 'на губной гармошке' },
  ocarina: { name: 'Окарина', on: 'на окарине' },
  panflute: { name: 'Панфлейта', on: 'на панфлейте' },
  steeldrum: { name: 'Стил-драм', on: 'на стил-драме' },
  koto: { name: 'Кото', on: 'на кото' },
};
// Поки ніхто не обирав: у нього контрабас, у неї дзвіночки
export const DEFAULT_INSTRUMENT = { vin: 'bass', vona: 'bells' };
// Сімейства для вибору в «Звуках»
export const INSTRUMENT_FAMILIES = [
  ['Звонкие', ['bells', 'musicbox', 'celesta', 'vibes']],
  ['Щипковые', ['kalimba', 'harp', 'guitar', 'koto']],
  ['Духовые', ['flute', 'panflute', 'ocarina', 'harmonica']],
  ['Струнные и рояль', ['violin', 'cello', 'piano']],
  ['Ритм и низы', ['marimba', 'steeldrum', 'bass']],
];
// Прибрані інструменти → найсхожий із тих, що лишились (вибір міг лишитись на сервері чи в телефоні)
const RETIRED = { accordion: 'harmonica' };
// Ключ, який можна грати: прибраний — на заміну, невідомий — fallback
export const instrumentKey = (k, fallback) => {
  const r = RETIRED[k] ?? k;
  return Object.hasOwn(INSTRUMENTS, r ?? '') ? r : fallback;
};
const INSTR = 'radovalka:instrument';
const known = (k) => instrumentKey(k, 'kalimba');
export function myInstrument() { try { return known(localStorage.getItem(INSTR)); } catch { return 'kalimba'; } }
export function setMyInstrument(k) {
  try { localStorage.setItem(INSTR, known(k)); } catch { /* приватне вікно */ }
  loadBank(known(k));
}
let theirs = 'kalimba';
export const partnerInstrument = () => theirs;
export function setPartnerInstrument(k) { theirs = known(k); loadBank(theirs); }

// Ноти: D4 … F7 (пентатоніка D E F# A B)
const N = {
  D4: 293.66, A4: 440, B4: 493.88, D5: 587.33, E5: 659.25, F5: 739.99, A5: 880, B5: 987.77,
  D6: 1174.66, E6: 1318.51, F6: 1479.98, A6: 1760, B6: 1975.53, D7: 2349.32, E7: 2637.02, F7: 2959.96, A7: 3520,
};
// «Happy Birthday» (мелодія — суспільне надбання) у соль-мажорі, 3/4: [нота, долі]. Лише тут ноти поза пентатонікою (G, C)
const G5 = 783.99;
const C6 = 1046.5;
const SONG = [
  [N.D5, 0.75], [N.D5, 0.25], [N.E5, 1], [N.D5, 1], [G5, 1], [N.F5, 2],
  [N.D5, 0.75], [N.D5, 0.25], [N.E5, 1], [N.D5, 1], [N.A5, 1], [G5, 2],
  [N.D5, 0.75], [N.D5, 0.25], [N.D6, 1], [N.B5, 1], [G5, 1], [N.F5, 1], [N.E5, 2],
  [C6, 0.75], [C6, 0.25], [N.B5, 1], [G5, 1], [N.A5, 1], [G5, 3],
];
const SONG_BEAT = 0.34;
// Скільки звучить пісня, мс (з хвостом останньої ноти)
export const SONG_MS = Math.round(SONG.reduce((s, [, b]) => s + b, 0) * SONG_BEAT * 1000 + 700);

let ctx = null;
let out = null;
let dry = null;
let noiseBuf = null;
const touched = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
function audio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || !touched()) return null;
  ctx = new Ctx({ latencyHint: 'interactive' });
  // Майстер → компресор (щоб акорди не хрипіли) → вихід; паралельно — коротке відлуння
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  out = ctx.createGain();
  out.gain.value = 0.55;
  const echo = ctx.createDelay(0.5);
  echo.delayTime.value = 0.16;
  const fb = ctx.createGain();
  fb.gain.value = 0.28;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;
  const wet = ctx.createGain();
  wet.gain.value = 0.2;
  out.connect(comp);
  out.connect(echo);
  echo.connect(tone).connect(fb).connect(echo);
  tone.connect(wet).connect(comp);
  // Сухий вихід без відлуння: контрабас (у низу відлуння лише каламутить)
  dry = ctx.createGain();
  dry.gain.value = 0.55;
  dry.connect(comp);
  comp.connect(ctx.destination);
  // Шум на секунду — один на всі шурхоти й сплески
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  idle(() => { loadBank(myInstrument()); loadBank(theirs); loadFx(); }).catch(() => {});
  return ctx;
}
// У вільну мить (не пізніше ніж за 1 с): перший дотик часто відкриває меню, і 22 записи, розпаковані й обрізані разом,
// гальмували б шторку
function idle(fn) {
  return new Promise((res, rej) => {
    const go = () => { try { res(fn()); } catch (e) { rej(e); } };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1000 });
    else setTimeout(go, 30);
  });
}
// Перший дотик — будимо звук заздалегідь (і тягнемо записи), щоб перший сигнал не запізнився
// Створення рушія — помітна пауза, тож не в самому дотику (той часто відкриває меню), а слідом, у вільну мить. Звук,
// потрібний одразу, створить рушій сам (run → audio)
addEventListener('pointerdown', () => {
  if (!soundOn()) return;
  if (ctx) audio();
  else idle(audio).catch(() => {});
}, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ctx) ctx.resume().catch(() => {}); });

// Обвідна: швидкий вступ і експоненційне згасання
function env(g, t, peak, len, attack = 0.004) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
}
function osc(type, f, t, peak, len, { attack, to = 0, dest = out } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  env(g, t, peak, len, attack);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + len + 0.03);
}
// Шум через смугу, що їде від from до to: шурхіт, сплеск, рисочка олівцем
function noise(t, len, from, to, { v = 0.1, q = 1.2, type = 'bandpass', attack = 0.01, dest = out } = {}) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = ctx.createGain();
  env(g, t, v, len, attack);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 0.5);
  s.stop(t + len + 0.03);
}

// Запасна калімба (синтез) — лише поки записи ще вантажаться при першому запуску
function pluck(f, t, v = 0.22, len = 0.9) {
  const L = len * 0.7;
  osc('sine', f, t, v * 0.9, L, { attack: 0.002 });
  osc('triangle', f, t, v * 0.3, L * 0.45, { attack: 0.002 });
  osc('sine', f * 5.9, t, v * 0.1, 0.045, { attack: 0.001 });
  osc('sine', 240, t, v * 0.35, 0.07, { to: 120, attack: 0.002 });
}
// Скляний дзвіночок: негармонічні обертони, довгий хвіст
function bell(f, t, v = 0.12, len = 1.6) {
  osc('sine', f, t, v, len);
  osc('sine', f * 2.76, t, v * 0.35, len * 0.5);
  osc('sine', f * 5.4, t, v * 0.12, len * 0.25);
}

// Записи: по 4 опорні ноти (E, A, D, G♭ — між ними не більше 3 півтонів), решта — зсувом швидкості найближчої.
// oct — регістр інструмента відносно мелодії; len — у скільки разів нота довша за задану, min/max — межі в с;
// gain — вирівнювання гучності з рештою
const SAMPLED = {
  kalimba: { oct: 0, len: 1.2, min: 0.35, max: 1.4, gain: 1.1 },
  harp: { oct: 0, len: 1.5, min: 0.7, max: 1.8, gain: 2 },
  flute: { oct: 0, len: 0.8, min: 0.45, max: 0.9, gain: 0.6 },
  violin: { oct: 0, len: 0.8, min: 0.45, max: 0.9, gain: 1.4 },
  cello: { oct: -1, len: 0.9, min: 0.5, max: 1, gain: 1.45 },
  bass: { oct: -3, len: 1, min: 0.4, max: 1.1, gain: 1.4, dry: true },
  // Дзвіночки на октаву вище — у динаміку телефона тихі короткі нотки губились: гучніше
  bells: { oct: 1, len: 1.6, min: 0.6, max: 2, gain: 1.3 },
  // Щипкові й ударні — з хвостом, як калімба й арфа; духові й язичкові — тягнуться, як флейта
  musicbox: { oct: 1, len: 1.5, min: 0.6, max: 1.8, gain: 1.1 },
  celesta: { oct: 0, len: 1.4, min: 0.6, max: 1.6, gain: 0.66 },
  vibes: { oct: 0, len: 1.5, min: 0.6, max: 1.8, gain: 0.74 },
  marimba: { oct: 0, len: 1, min: 0.4, max: 1.2, gain: 0.63 },
  piano: { oct: 0, len: 1.3, min: 0.5, max: 1.6, gain: 1.05 },
  guitar: { oct: -1, len: 1.3, min: 0.5, max: 1.6, gain: 1.03 },
  harmonica: { oct: 0, len: 0.8, min: 0.45, max: 0.9, gain: 0.71 },
  ocarina: { oct: 0, len: 0.8, min: 0.45, max: 0.9, gain: 0.53 },
  panflute: { oct: 0, len: 0.8, min: 0.45, max: 0.9, gain: 0.57 },
  steeldrum: { oct: 0, len: 1.2, min: 0.45, max: 1.4, gain: 1.12 },
  koto: { oct: 0, len: 1.3, min: 0.5, max: 1.6, gain: 1.5 },
};
const ANCHORS = [['E', 5, 659.25], ['A', 5, 880], ['D', 6, 1174.66], ['Gb', 6, 1479.98]];
// Файли не змінюються (нова запис — нова назва), тож лежать у власному кеші: другий раз — без мережі
const SND_CACHE = 'snd-radovalka';
export async function sampleBytes(url) {
  const cache = self.caches ? await caches.open(SND_CACHE).catch(() => null) : null;
  const hit = await cache?.match(url).catch(() => null);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url);
  if (!r.ok) throw new Error(`sample ${r.status}`);
  cache?.put(url, r.clone()).catch(() => {});
  return r.arrayBuffer();
}
// MP3 починається з тиші кодувальника — зрізаємо до першого звуку, щоб нота не запізнювалась за анімацією
function trimmed(buf) {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i += 1) peak = Math.max(peak, Math.abs(d[i]));
  let s = 0;
  while (s < d.length && Math.abs(d[s]) < peak * 0.02) s += 1;
  const cut = ctx.createBuffer(buf.numberOfChannels, Math.max(1, d.length - s), buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c += 1) cut.copyToChannel(buf.getChannelData(c).subarray(s), c);
  return { buf: cut, norm: peak ? 1 / peak : 1 };
}
// k → null (вантажиться) | [{ f, buf, norm }]; loading — k → Promise, поки записи в дорозі
const bank = new Map();
const loading = new Map();
function loadBank(k, again = false) {
  if (!SAMPLED[k] || bank.has(k) || !ctx) return;
  bank.set(k, null);
  const o = SAMPLED[k].oct;
  const p = Promise.all(ANCHORS.map(async ([n, octave, f]) => {
    const url = new URL(`../sounds/${k}/${n}${octave + o}.mp3`, import.meta.url).href;
    const decoded = await ctx.decodeAudioData(await sampleBytes(url));
    // Зріз тиші — цикл по всьому запису; по одному в вільну мить
    return idle(() => ({ f: f * 2 ** o, ...trimmed(decoded) }));
  })).then((list) => { bank.set(k, list); loading.delete(k); }, (e) => {
    // Збій мережі — ще одна спроба за 2 с; далі — при наступному звуці
    bank.delete(k);
    loading.delete(k);
    if (!again) setTimeout(() => loadBank(k, true), 2000);
    throw e;
  });
  p.catch(() => {});
  loading.set(k, p);
}
// Скільки чекати записи інструмента для звуку, що вже попросили: довше — звук уже не до місця, пропускаємо
const WAIT_SAMPLES_MS = 3000;
export const samplesReady = (k) => !!bank.get(k);

// Шуми — записи Kenney (CC0, sounds/fx): папір, картон, дерево, удари. Ім'я → null (вантажиться) | { buf, norm }
const FX = ['envelope-open', 'envelope-send', 'card-flip', 'wood-knock', 'chip-clack', 'pen-line', 'punch', 'metal-crash',
  'bloop', 'paper-rustle', 'cloth', 'reel-tick', 'cookie-crack', 'paper-slip'];
const fx = new Map();
function loadFx() {
  for (const n of FX) {
    if (fx.has(n)) continue;
    fx.set(n, null);
    const url = new URL(`../sounds/fx/${n}.ogg`, import.meta.url).href;
    sampleBytes(url).then((b) => ctx.decodeAudioData(b)).then((d) => idle(() => fx.set(n, trimmed(d)))).catch(() => fx.delete(n));
  }
}
export const fxReady = () => FX.every((n) => fx.get(n));
// Зіграти запис-шум (пік v, висота ледь гуляє — щоб повтори не були однаковими); false — нема, грає синтез
function rec(n, t, v) {
  const r = fx.get(n);
  if (!r) { if (!fx.has(n)) loadFx(); return false; }
  const s = ctx.createBufferSource();
  s.buffer = r.buf;
  s.playbackRate.value = 0.96 + Math.random() * 0.08;
  const g = ctx.createGain();
  g.gain.value = v * r.norm;
  s.connect(g).connect(out);
  s.start(t);
  return true;
}
function sampleVoice(k, list) {
  const p = SAMPLED[k];
  return (f, t, v = 0.22, len = 0.9) => {
    const F = f * 2 ** p.oct;
    const a = list.reduce((best, x) => (Math.abs(Math.log(F / x.f)) < Math.abs(Math.log(F / best.f)) ? x : best));
    const L = Math.min(p.max, Math.max(p.min, len * p.len));
    const rel = Math.min(0.25, L * 0.4);
    const s = ctx.createBufferSource();
    s.buffer = a.buf;
    s.playbackRate.value = F / a.f;
    const g = ctx.createGain();
    const peak = v * p.gain * a.norm;
    g.gain.setValueAtTime(peak, t);
    g.gain.setValueAtTime(peak, t + L - rel);
    g.gain.exponentialRampToValueAtTime(0.0001, t + L);
    s.connect(g).connect(p.dry ? dry : out);
    s.start(t);
    s.stop(t + L + 0.02);
  };
}
// Живе виконання: ледь нерівний час (±6 мс) і сила (±8 %), щоб запис не звучав як машина
const human = (I) => (f, t, v = 0.22, len = 0.9) => I(f, Math.max(t, ctx.currentTime) + (Math.random() - 0.5) * 0.012, v * (0.92 + Math.random() * 0.16), len);
// Голос інструмента: запис; поки не завантажився — запасна калімба (а запис тим часом вантажиться)
function voiceOf(k) {
  const list = bank.get(k);
  if (list) return human(sampleVoice(k, list));
  loadBank(k);
  return pluck;
}
// Без скляних іскор зверху: низьким вони чужі
const NO_SPARKLE = new Set(['cello', 'bass']);
const quiet = () => {};

// Глухий удар з падінням висоти: дерев'яна фішка, падіння, вибух
const thump = (t, f0, f1, len, v) => osc('sine', f0, t, v, len, { to: f1, attack: 0.002 });

// Барабан: моменти, коли рядок проїхав, — та сама крива, що в анімації plans.js: cubic-bezier(.12, .78, .18, 1).
// Частіше ніж раз на 45 мс вухо клаці не розрізняє — такі злипаються в один
let spinRows = 35;
let spinMs = 3200;
function spinTicks(t, tick) {
  const bz = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let last = -1;
  for (let k = 1, s = 0; k <= spinRows; k += 1) {
    while (s < 1 && bz(0.78, 1, s) < k / spinRows) s += 0.002;
    const ms = bz(0.12, 0.18, s) * spinMs;
    if (ms - last >= 45) { tick(t + ms / 1000); last = ms; }
  }
}

// I(f, t, v, len) — нота інструментом; B — іскри-дзвіночки зверху (у низьких — тиша).
// Фрази мають ритм і наголос: легкі підходи, довга нота-приземлення
const SOUNDS = {
  // Кубики 18+: повільне серцебиття «тук-ТУК», поки котяться (кілька ударів поспіль)
  heartbeat: (t) => { for (let k = 0; k < 3; k += 1) { thump(t + k * 0.62, 90, 55, 0.12, 0.42); thump(t + k * 0.62 + 0.17, 85, 50, 0.16, 0.34); } },
  // Лист прийшов: «напевчик» — угору, вище й лагідно сідає на третю, довшу
  letter: (t, I) => { I(N.D6, t, 0.12, 0.3); I(N.A6, t + 0.12, 0.12, 0.3); I(N.F6, t + 0.24, 0.15, 0.9); },
  // Пішов: «пірʼїнка» — легкий шурх угору й одна тиха нотка
  sent: (t, I) => { noise(t, 0.16, 1200, 4800, { v: 0.07, q: 0.7 }); I(N.A6, t + 0.05, 0.1, 0.35); },
  // Твій хід: «тук-тук» у двері й нотка
  turn: (t, I) => {
    rec('wood-knock', t, 0.26) || thump(t, 520, 240, 0.09, 0.3);
    rec('wood-knock', t + 0.16, 0.2) || thump(t + 0.16, 520, 240, 0.09, 0.24);
    I(N.A5, t + 0.32, 0.08, 0.5);
  },
  // Карточка перевертається: тихий клац картону
  flip: (t) => rec('card-flip', t, 0.08) || noise(t, 0.07, 1800, 4200, { v: 0.08, q: 1.5, attack: 0.002 }),
  // Пара: коротке «та-дам»
  pair: (t, I) => { I(N.A5, t, 0.12, 0.25); I(N.D6, t + 0.11, 0.17, 0.9); },
  // Не пара: мʼяко вниз, дві ноти
  miss: (t, I) => { I(N.A5, t, 0.1, 0.25); I(N.F5, t + 0.13, 0.11, 0.5); },
  // Хрестик/нулик: дерев'яний тук і нотка
  place: (t, I) => { rec('wood-knock', t, 0.4) || thump(t, 520, 240, 0.09, 0.32); I(N.A5, t + 0.01, 0.1, 0.4); },
  // Фішка «Четыре в ряд»: стук об дно й тиха нотка (без свисту падіння)
  drop: (t, I) => { rec('chip-clack', t, 0.6) || thump(t, 380, 150, 0.12, 0.4); I(N.D5, t, 0.07, 0.3); },
  // «🎲 Кубики»: кості стукають об стіл і затихають
  dice: (t) => [0, 0.09, 0.16, 0.3, 0.41, 0.55].forEach((d, i) => rec('wood-knock', t + d, 0.32 - i * 0.04) || thump(t + d, 640 - i * 30, 300, 0.05, 0.26 - i * 0.03)),
  // Новий рік: удар годинника перед північчю — глухий стук молоточка і низький дзвін, що довго тане
  chime: (t) => { thump(t, 150, 110, 0.1, 0.22); bell(196, t, 0.2, 2.8); bell(392.5, t + 0.003, 0.05, 1.5); },
  // Парна реакція: келихи чи чашки чокнулись — два тонкі скляні дзвіночки майже разом
  clink: (t) => { bell(1568, t, 0.09, 1.1); bell(2093, t + 0.014, 0.07, 0.9); bell(2637, t + 0.03, 0.035, 0.6); },
  // Сніжок: свист польоту і м'який шльоп
  snowfly: (t) => noise(t, 0.5, 500, 2400, { v: 0.05, q: 0.9, attack: 0.2 }),
  snowhit: (t) => { noise(t, 0.16, 2600, 500, { v: 0.2, q: 0.6, attack: 0.002 }); thump(t, 170, 60, 0.13, 0.4); noise(t + 0.09, 0.3, 3800, 1500, { v: 0.04, q: 0.7 }); },
  // Рисочка: тихе клацання
  line: (t) => noise(t, 0.035, 3000, 5200, { v: 0.08, q: 3, attack: 0.001 }),
  // «Раз, два, три»: тихі удари, третій вищий
  tick: (t, I) => I(N.A5, t, 0.12, 0.3),
  tock: (t, I) => I(N.D6, t, 0.14, 0.4),
  // Руки відкрились: хлоп
  reveal: (t) => noise(t, 0.06, 900, 400, { v: 0.2, q: 0.6, type: 'lowpass', attack: 0.002 }),
  // Перемога: його фанфара (~6 с) — швидкий вступ угору, урочиста мелодія, переможний хід донизу,
  // гучний фінальний акорд і зоряний фінал
  win: (t, I, B) => {
    // 1. Швидкий фанфарний вступ
    I(N.D5, t,        0.17, 0.22);
    I(N.F5, t + 0.09, 0.18, 0.22);
    I(N.A5, t + 0.18, 0.19, 0.30);
    I(N.D6, t + 0.30, 0.21, 0.65);

    // 2. Урочиста мелодія
    I(N.A5, t + 0.79, 0.17, 0.25);
    I(N.B5, t + 1.04, 0.18, 0.25);
    I(N.D6, t + 1.29, 0.20, 0.40);
    I(N.F6, t + 1.69, 0.21, 0.75);

    // 3. Переможний хід
    I(N.E6, t + 2.49, 0.17, 0.25);
    I(N.D6, t + 2.74, 0.18, 0.25);
    I(N.B5, t + 2.99, 0.19, 0.30);
    I(N.A5, t + 3.29, 0.20, 0.65);

    // 4. Фінальний акорд
    I(N.D6, t + 4.04, 0.26, 1.8);
    I(N.F6, t + 4.04, 0.24, 1.8);
    I(N.A6, t + 4.04, 0.23, 1.8);
    I(N.D5, t + 4.04, 0.21, 1.8);

    // 5. Зоряний фінал
    [N.D7, N.F7, N.A7, N.D7, N.A6].forEach((f, i) => B(f, t + 4.24 + i * 0.13, 0.055, 0.7));
  },
  // Програш: «ну, нічого» — донизу, зависає й лагідно сідає на тоніку: втішно, не сумно
  lose: (t, I) => { I(N.A5, t, 0.12, 0.3); I(N.F5, t + 0.18, 0.12, 0.3); I(N.E5, t + 0.36, 0.12, 0.6); I(N.D5, t + 0.66, 0.13, 1.1); },
  // Нічия: туди-сюди
  draw: (t, I) => { I(N.D6, t, 0.14, 0.3); I(N.A5, t + 0.14, 0.13, 0.3); I(N.D6, t + 0.28, 0.15, 0.7); },
  // Морський бій: постріл летить (свист), сплеск, влучання (бум), потопив (бульки донизу), записка (дзвіночки)
  shot: (t) => noise(t, 0.4, 3200, 800, { v: 0.045, q: 9 }),
  // Мимо: три краплі
  splash: (t) => [0, 0.09, 0.2].forEach((d, i) => osc('sine', 900 - i * 120, t + d, 0.07, 0.07, { to: 1500 - i * 150, attack: 0.002 })),
  hit: (t) => { thump(t, 120, 38, 0.45, 0.5); noise(t, 0.5, 900, 120, { v: 0.22, q: 0.5, type: 'lowpass', attack: 0.002 }); },
  // Потопив: буль-буль донизу
  sunk: (t) => [0, 0.12, 0.22, 0.34, 0.44].forEach((d, i) => osc('sine', 500 - i * 40, t + d, 0.07, 0.09, { to: 260 - i * 20, attack: 0.002 })),
  note: (t) => { rec('paper-rustle', t, 0.25); bell(N.A6, t + 0.08, 0.08); bell(N.D7, t + 0.2, 0.07); bell(N.F7, t + 0.32, 0.05); },
  // Реакція: тихе клацання — чути щоразу, але не набридає
  tear: (t) => { for (let k = 0; k < 9; k += 1) noise(t + k * 0.045, 0.05, 1500 + k * 260, 4200 + k * 200, { v: 0.16, q: 0.7, attack: 0.002 }); },
  react: (t) => noise(t, 0.035, 3000, 5200, { v: 0.09, q: 3, attack: 0.001 }),
  // Сердечка: «тук-тук» серця й тиха нотка
  love: (t, I) => { thump(t, 95, 60, 0.12, 0.32); thump(t + 0.18, 95, 60, 0.14, 0.26); I(N.D6, t + 0.42, 0.08, 0.6); },
  // Конверт відкрили: лише шурхіт паперу
  open: (t) => rec('envelope-open', t, 0.3) || noise(t, 0.28, 400, 1900, { v: 0.07, q: 0.8 }),
  // Дзвіночок: три удари (вхідний) — і один тихий, коли кличеш сам
  bell: (t) => [0, 0.32, 0.64].forEach((d) => { osc('sine', 1320, t + d, 0.28, 1.4, { attack: 0.01 }); osc('sine', 2640, t + d, 0.1, 0.8); osc('sine', 3960, t + d, 0.05, 0.5); }),
  ring: (t) => { osc('sine', 1320, t, 0.14, 1.1, { attack: 0.01 }); osc('sine', 2640, t, 0.05, 0.6); },
  // Задули свічки — видих; шарик луснув
  // День народження: пісенька твоїм інструментом, у кінці — іскри
  bday: (t, I, B) => {
    let at = t;
    SONG.forEach(([f, beats]) => { I(f, at, beats < 1 ? 0.14 : 0.17, beats * SONG_BEAT * 1.1); at += beats * SONG_BEAT; });
    [N.D6, N.A6, N.D7].forEach((f, i) => B(f, at - 0.9 + i * 0.14, 0.04, 1.2));
  },
  blow: (t) => { noise(t, 0.42, 900, 2600, { v: 0.16, q: 0.6, attack: 0.09 }); noise(t + 0.1, 0.3, 500, 1400, { v: 0.1, q: 0.7, attack: 0.05 }); },
  pop: (t) => { noise(t, 0.05, 2400, 700, { v: 0.32, q: 0.5, attack: 0.001 }); thump(t, 420, 130, 0.07, 0.4); },
  // Тиква регоче: сім «ха» голосом (пилка крізь форманти «а») із придихом, тон сповзає вниз
  laugh: (t) => {
    const mouth = ctx.createGain();
    mouth.gain.value = 1.5;
    [[760, 7, 1], [1180, 8, 0.6], [2500, 9, 0.28]].forEach(([f, q, v]) => {
      const b = ctx.createBiquadFilter(); const g = ctx.createGain();
      b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v;
      mouth.connect(b).connect(g).connect(out);
    });
    for (let i = 0; i < 7; i += 1) {
      const at = t + i * 0.235; const f = 205 - i * 11 + (i % 2) * 8; const v = 0.5 - i * 0.035;
      noise(at, 0.09, 1500, 1000, { v: 0.05, q: 0.9 });
      osc('sawtooth', f * 1.1, at + 0.045, v, 0.17, { attack: 0.02, to: f * 0.86, dest: mouth });
    }
  },
  // Печенька з'явилась: тихе «дзинь-дзинь»; золота — мерехтіння з чотирьох іскор угору
  cookieIn: (t) => { bell(N.A6, t, 0.06, 1); bell(N.D7, t + 0.13, 0.05, 1.2); },
  goldIn: (t) => [N.D7, N.F7, N.A6, N.E7].forEach((f, i) => bell(f, t + i * 0.1, 0.05, 1.3)),
  // Розломили: хрусь, папірець вислизає — і «та-дам» інструментом
  cookie: (t, I) => { rec('cookie-crack', t, 0.5) || noise(t, 0.08, 2600, 1200, { v: 0.2, q: 0.8, attack: 0.002 }); rec('paper-slip', t + 0.16, 0.18); I(N.A5, t + 0.3, 0.12, 0.3); I(N.D6, t + 0.42, 0.16, 1); },
  // Золота: хрусь, папірець і арпеджіо вгору з довгою вершиною, зорепад іскор
  gold: (t, I, B) => { rec('cookie-crack', t, 0.55) || noise(t, 0.08, 2600, 1200, { v: 0.2, q: 0.8, attack: 0.002 }); rec('paper-slip', t + 0.16, 0.18);
    I(N.D6, t + 0.3, 0.13, 0.3); I(N.F6, t + 0.38, 0.14, 0.3); I(N.A6, t + 0.46, 0.15, 0.35); I(N.D7, t + 0.56, 0.19, 1.4);
    [N.F7, N.A6, N.E7, N.D7, N.B6].forEach((f, i) => B(f, t + 0.7 + i * 0.09, 0.04, 0.9));
  },
  // Барабан «Планов»: клац на кожен проїханий рядок, з уповільненням
  spin: (t) => spinTicks(t, (at) => rec('reel-tick', at, 0.16) || osc('square', 1800, at, 0.02, 0.012, { attack: 0.001 })),
  // Барабан став: «та-дам» і іскра
  pick: (t, I, B) => { I(N.A5, t, 0.13, 0.3); I(N.D6, t + 0.11, 0.18, 1.2); B(N.A6, t + 0.24, 0.05); },
  // SOS у того, кого кличуть: двотонова сирена «ві-у» чотири рази, сухо (без відлуння), не музика
  sos: (t) => { for (let i = 0; i < 4; i += 1) { osc('square', 960, t + i * 0.5, 0.09, 0.24, { attack: 0.005, dest: dry }); osc('square', 720, t + i * 0.5 + 0.25, 0.09, 0.24, { attack: 0.005, dest: dry }); } },
  // Голос за ідею: ❤️ — легкий підскок угору; ✕ і ⏳ — картка м'яко ковзнула вбік
  like: (t, I) => { rec('envelope-send', t, 0.14); I(N.D6, t + 0.04, 0.11, 0.3); I(N.A6, t + 0.12, 0.13, 0.6); },
  pass: (t) => rec('envelope-send', t, 0.2) || noise(t, 0.2, 1600, 700, { v: 0.06, q: 0.9 }),
  // Збіг планів: обидва хочуть — розкотистий акорд угору, довга вершина й іскри-сердечка
  match: (t, I, B) => {
    I(N.D6, t, 0.12, 0.3); I(N.F6, t + 0.08, 0.13, 0.3); I(N.A6, t + 0.16, 0.15, 0.4);
    I(N.D7, t + 0.28, 0.19, 1.5); I(N.A6, t + 0.28, 0.1, 1.3); I(N.F6, t + 0.29, 0.08, 1.3);
    [N.A6, N.D7, N.F7].forEach((f, i) => B(f, t + 0.5 + i * 0.12, 0.045, 1));
  },
};
export const SOUND_NAMES = Object.keys(SOUNDS);
// З чого звук (для пульта «Отладки»): inst — є ноти інструмента (функція бере I), rec — є запис-шум
const RECORDED = new Set(['turn', 'flip', 'place', 'drop', 'dice', 'note', 'open',
  'spin', 'cookie', 'gold', 'like', 'pass']);
export const soundParts = (n) => ({ inst: SOUNDS[n].length > 1, rec: RECORDED.has(n) });

function play(name, delay, instrument) {
  if (SOUNDS[name]) run(SOUNDS[name], delay, instrument);
}
// Будь-яка фраза fn(t, I, B) заданим інструментом — і звичайні звуки, і варіанти з лабораторії
function run(fn, delay, instrument) {
  if (!soundOn() || document.visibilityState !== 'visible') return;
  try {
    if (!audio()) return;
    const k = known(instrument);
    // Записи інструмента ще не доїхали (перший тап по ньому) — чекаємо їх, а не граємо запасним синтезатором:
    // інакше з першого разу звучить «якийсь інший» інструмент
    if (SAMPLED[k] && !bank.get(k) && fn.length > 1) {
      loadBank(k);
      const t0 = performance.now();
      loading.get(k)?.then(() => {
        const late = performance.now() - t0;
        if (late < WAIT_SAMPLES_MS) run(fn, Math.max(0, delay - late), instrument);
      }, () => {});
      return;
    }
    fn(ctx.currentTime + 0.02 + delay / 1000, voiceOf(k), NO_SPARKLE.has(k) ? quiet : bell);
  } catch { /* без звуку — не біда */ }
}

// sfx('pair') — зіграти; delay — у мс (щоб звук ліг на анімацію); from — 'them', коли це прийшло від другого
// (звучить його інструментом). Без дотику, у фоні чи вимкнено — тиша
export function sfx(name, delay = 0, from = 'me') {
  play(name, delay, (from === 'them') !== swapped ? theirs : myInstrument());
}
// «Играть за двоих» (Отладка): поки граю за неї, «моє» — її ходи, тож інструменти міняються місцями
let swapped = false;
export function swapInstruments(on) { swapped = !!on; }
// Будь-який звук заданим інструментом — для «Отладки», свій вибір не міняє
export const playAs = (name, instrument) => play(name, 0, instrument);
// Оберт барабана «Планов»: rows рядків за ms (у «Отладці» — стандартні 35 рядків за 3,2 с)
export function sfxSpin(rows, ms) {
  spinRows = rows;
  spinMs = ms;
  sfx('spin');
  spinRows = 35;
  spinMs = 3200;
}
// Послухати інструмент у налаштуваннях: «твій хід» і пара
// Тривога SOS у того, кого кличуть: грає й при вимкнених звуках Радовалки (вибір «Звуки» — про розваги, не про біду).
// Потрібні лише дотик до сторінки раніше (так вимагає браузер) і відкритий екран
export function sosAlarm() {
  if (document.visibilityState !== 'visible') return;
  try { if (audio()) SOUNDS.sos(ctx.currentTime + 0.02); } catch { /* без звуку — лишається вібрація */ }
}
// Дощ у грозі «⛈️ Злюсь»: тихе рівне шурхотіння без раскатів — високий шерех крапель і глухий низ, гучність ходить
// повільними поривами. Наростає й стихає м'яко. Лише зі звуками й на відкритому екрані: rainSound(true) повторюють
// (storm.js), коли щось змінилось, — сам вирішує, грати чи замовкнути. Свій шум на 4 с: секундний повторювався б на слух
let rain = null;
let rainBuf = null;
export function rainSound(want) {
  if (!want || !soundOn() || document.visibilityState !== 'visible') { rainStop(); return; }
  if (rain) return;
  try {
    if (!audio()) return;
    if (!rainBuf) {
      rainBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const d = rainBuf.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t);
    master.gain.exponentialRampToValueAtTime(1, t + 2.5);
    master.connect(dry);
    const layer = (type, f, q, v, offset) => {
      const s = ctx.createBufferSource();
      s.buffer = rainBuf;
      s.loop = true;
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = v;
      s.connect(fl).connect(g).connect(master);
      s.start(t, offset);
      return [s, g];
    };
    // Тихіше вдвічі з гаком (12.12: «дождь потише, а то шумно»)
    const [hiss, hg] = layer('bandpass', 3200, 0.5, 0.024, 0);
    const [body] = layer('lowpass', 520, 0.6, 0.02, 2);
    // Пориви: шерех то густішає, то рідшає (раз на ~12 с)
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const depth = ctx.createGain();
    depth.gain.value = 0.008;
    lfo.connect(depth).connect(hg.gain);
    lfo.start(t);
    rain = { master, nodes: [hiss, body, lfo] };
  } catch { rain = null; }
}
// Для тестів: чи шумить зараз дощ
export const rainOn = () => !!rain;
function rainStop() {
  if (!rain || !ctx) return;
  const { master, nodes } = rain;
  rain = null;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
  master.gain.exponentialRampToValueAtTime(0.0001, t + 1);
  nodes.forEach((n) => n.stop(t + 1.05));
}

// Вітер у хуртовині «🥶 Замерзаю» (weather.js): тихий рівний шум без виття — смуга шуму, що поволі ходить вгору-вниз,
// і глухий низ; тихіше за дощ. Як і дощ: лише зі звуками й на відкритому екрані, windSound(true) повторюють
let wind = null;
let windBuf = null;
export function windSound(want) {
  if (!want || !soundOn() || document.visibilityState !== 'visible') { windStop(); return; }
  if (wind) return;
  try {
    if (!audio()) return;
    if (!windBuf) {
      windBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const d = windBuf.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t);
    master.gain.exponentialRampToValueAtTime(1, t + 3);
    master.connect(dry);
    const src = (offset) => {
      const s = ctx.createBufferSource();
      s.buffer = windBuf;
      s.loop = true;
      s.start(t, offset);
      return s;
    };
    // Свист вітру: вузька смуга 500–900 Гц, що повільно пливе (раз на ~10 с)
    const air = src(0);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 700;
    band.Q.value = 1.4;
    const ag = ctx.createGain();
    ag.gain.value = 0.016;
    air.connect(band).connect(ag).connect(master);
    const sweep = ctx.createOscillator();
    sweep.frequency.value = 0.1;
    const sd = ctx.createGain();
    sd.gain.value = 200;
    sweep.connect(sd).connect(band.frequency);
    // Подих: гучність хвилями, повільніше за свист — пориви
    const puff = ctx.createOscillator();
    puff.frequency.value = 0.07;
    const pd = ctx.createGain();
    pd.gain.value = 0.007;
    puff.connect(pd).connect(ag.gain);
    // Глухий низ
    const low = src(2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const lg = ctx.createGain();
    lg.gain.value = 0.014;
    low.connect(lp).connect(lg).connect(master);
    sweep.start(t);
    puff.start(t);
    wind = { master, nodes: [air, low, sweep, puff] };
  } catch { wind = null; }
}
// Для тестів: чи шумить зараз вітер
export const windOn = () => !!wind;
function windStop() {
  if (!wind || !ctx) return;
  const { master, nodes } = wind;
  wind = null;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
  master.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  nodes.forEach((n) => n.stop(t + 1.25));
}

// Шурхіт пелюсток (weather.js 💐): квіти котяться купою — тихий шелест; level 0..1 — скільки й як швидко котиться.
// Кличуть часто (раз на ~120 мс); замовкло на ~1,5 с — джерело зупиняємо. Лише зі звуками й на відкритому екрані
let rust = null;
let rustBuf = null;
export function rustle(level) {
  if (!soundOn() || document.visibilityState !== 'visible') level = 0;
  if (!rust) {
    if (level <= 0.02) return;
    try {
      if (!audio()) return;
      if (!rustBuf) {
        rustBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = rustBuf.getChannelData(0);
        for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
      }
      const s = ctx.createBufferSource();
      s.buffer = rustBuf;
      s.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 4200;
      band.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(band).connect(g).connect(dry);
      s.start();
      rust = { s, g, quiet: 0 };
    } catch { rust = null; return; }
  }
  const t = ctx.currentTime;
  rust.g.gain.setTargetAtTime(Math.min(1, level) * 0.045, t, 0.08);
  if (level > 0.02) rust.quiet = 0;
  else if (++rust.quiet > 12) rustleStop();
}
export function rustleStop() {
  if (!rust || !ctx) return;
  const t = ctx.currentTime;
  rust.g.gain.setTargetAtTime(0, t, 0.05);
  rust.s.stop(t + 0.3);
  rust = null;
}
// Для тестів: чи шелестить
export const rustleOn = () => !!rust;

// Тріск вогнища в його «Лесе»: тихий низький гул і рідкі клацання вуглинок (шум, без записів)
let crack = null;
export function crackleStop() {
  if (!crack || !ctx) return;
  clearTimeout(crack.timer);
  clearTimeout(crack.lap);
  clearTimeout(crack.cri);
  const t = ctx.currentTime;
  crack.g.gain.setTargetAtTime(0, t, 0.08);
  crack.s.stop(t + 0.5);
  crack = null;
}
// summer — ще й цвіркуни; поверх тріску — тихий плескіт хвилі об берег; winter — озеро замерзло: замість хвилі зрідка «співає» лід
export function crackle(want, summer = false, winter = false) {
  if (!want || !soundOn() || document.visibilityState !== 'visible') { crackleStop(); return; }
  if (crack) { crack.summer = summer; crack.winter = winter; return; }
  try {
    if (!audio()) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + 2);
    g.connect(dry);
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const hum = ctx.createGain();
    hum.gain.value = 0.03;
    s.connect(lp).connect(hum).connect(g);
    s.start(t);
    crack = { s, g, timer: 0, lap: 0, cri: 0, summer, winter };
    const pop = () => {
      if (!crack) return;
      const at = ctx.currentTime + 0.01;
      // Інколи — дрібна черга з 2–3 клацань, як сира гілка
      const n = Math.random() < 0.25 ? 3 : 1;
      for (let i = 0; i < n; i += 1) {
        noise(at + i * (0.025 + Math.random() * 0.06), 0.01 + Math.random() * 0.025, 1600 + Math.random() * 2600, 700 + Math.random() * 1200,
          { v: 0.025 + Math.random() * 0.045, q: 1.3, attack: 0.001, dest: g });
      }
      crack.timer = setTimeout(pop, 140 + Math.random() * 1100);
    };
    pop();
    // Хвиля набігає й відходить: шум крізь фільтр, що закривається
    const lap = () => {
      if (!crack) return;
      if (crack.winter) {
        // Лід тріщить: дзвінкий свист, що ковзає вниз, і глухий відгук
        if (Math.random() < 0.3) {
          const at = ctx.currentTime + 0.02;
          osc('sine', 1500 + Math.random() * 600, at, 0.012, 0.45, { attack: 0.003, to: 260, dest: g });
          noise(at, 0.08, 180, 90, { v: 0.05, q: 0.8, attack: 0.002, dest: g });
        }
        crack.lap = setTimeout(lap, 4000 + Math.random() * 6000);
        return;
      }
      const t0 = ctx.currentTime + 0.02;
      const len = 1.3 + Math.random() * 1.1;
      const w = ctx.createBufferSource();
      w.buffer = noiseBuf;
      w.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(700, t0);
      f.frequency.exponentialRampToValueAtTime(260, t0 + len);
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0.0001, t0);
      lg.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.03, t0 + len * 0.35);
      lg.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      w.connect(f).connect(lg).connect(g);
      w.start(t0, Math.random() * 0.5);
      w.stop(t0 + len + 0.05);
      crack.lap = setTimeout(lap, 2400 + Math.random() * 3600);
    };
    crack.lap = setTimeout(lap, 900);
    // Цвіркун: три короткі ціви, тихо
    const chirp = () => {
      if (!crack) return;
      if (crack.summer) {
        const at = ctx.currentTime + 0.02;
        const f0 = 4300 + Math.random() * 250;
        for (let i = 0; i < 3; i += 1) osc('sine', f0, at + i * 0.05, 0.007, 0.03, { attack: 0.004, dest: g });
      }
      crack.cri = setTimeout(chirp, 650 + Math.random() * 1100);
    };
    chirp();
  } catch {
    crack = null;
  }
}
export const crackleOn = () => !!crack;

// Її море: глухий гул далеко й хвилі — кожна накочується, шипить по піску й відходить.
// next() — за скільки мс почнеться наступна хвиля на картині (js/sea.js): звук іде разом із нею
let surf = null;
let surfBuf = null;
export function surfStop() {
  if (!surf || !ctx) return;
  clearTimeout(surf.timer);
  const t = ctx.currentTime;
  surf.g.gain.cancelScheduledValues(t);
  surf.g.gain.setTargetAtTime(0, t, 0.25);
  surf.s.stop(t + 1.5);
  surf = null;
}
export function surfSound(want, next = () => 0) {
  if (!want || !soundOn() || document.visibilityState !== 'visible') { surfStop(); return; }
  if (surf) return;
  try {
    if (!audio()) return;
    if (!surfBuf) {
      surfBuf = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
      const d = surfBuf.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + 3);
    g.connect(dry);
    const src = (type, f, q) => {
      const s = ctx.createBufferSource(); s.buffer = surfBuf; s.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const v = ctx.createGain(); v.gain.value = 0.0001;
      s.connect(fl).connect(v).connect(g);
      return { s, fl, v: v.gain };
    };
    const far = src('lowpass', 300, 0.4); far.v.value = 0.022; far.s.start(t);
    surf = { g, s: far.s, timer: 0 };
    const wave = () => {
      if (!surf) return;
      const at = ctx.currentTime + 0.02; const loud = 0.75 + Math.random() * 0.5;
      // Накочується: нижче й гучніше, фільтр розкривається
      const roll = src('lowpass', 260, 0.5);
      roll.fl.frequency.setValueAtTime(260, at); roll.fl.frequency.exponentialRampToValueAtTime(1100, at + 2.9); roll.fl.frequency.exponentialRampToValueAtTime(320, at + 6);
      roll.v.setValueAtTime(0.0001, at); roll.v.exponentialRampToValueAtTime(0.05 * loud, at + 2.7); roll.v.exponentialRampToValueAtTime(0.0001, at + 6.2);
      roll.s.start(at, Math.random() * 4); roll.s.stop(at + 6.3);
      // Шипить піною по піску, поки відходить
      const hiss = src('bandpass', 3000, 0.45);
      hiss.fl.frequency.setValueAtTime(2200, at + 2.2); hiss.fl.frequency.exponentialRampToValueAtTime(4600, at + 6.6);
      hiss.v.setValueAtTime(0.0001, at + 1.9); hiss.v.exponentialRampToValueAtTime(0.014 * loud, at + 3.4); hiss.v.exponentialRampToValueAtTime(0.0001, at + 7);
      hiss.s.start(at + 1.9, Math.random() * 4); hiss.s.stop(at + 7.1);
      surf.timer = setTimeout(wave, Math.max(4000, next()));
    };
    surf.timer = setTimeout(wave, next());
  } catch { surf = null; }
}
// Для тестів: чи шумить море
export const surfOn = () => !!surf;

// Пальник повітряної кулі: глухий рев полум'я
export function burner(delay = 0, ms = 0.8) {
  try {
    if (!soundOn() || !audio()) return;
    const at = ctx.currentTime + 0.02 + delay;
    for (const [f, v, len] of [[420, 0.11, ms * 1.25], [1300, 0.03, ms]]) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 0.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.07); g.gain.setValueAtTime(v, at + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      s.connect(fl).connect(g).connect(out);
      s.start(at); s.stop(at + len + 0.03);
    }
  } catch { /* без звуку */ }
}

// Сова: «у-ху… ху-ху-у» — низький свист із ковзанням униз
export function hoot() {
  if (!soundOn() || document.visibilityState !== 'visible') return;
  try {
    if (!audio()) return;
    const t = ctx.currentTime + 0.05;
    const one = (at, len, v = 0.06) => {
      osc('sine', 420, at, v, len, { attack: 0.07, to: 365 });
      osc('sine', 840, at, v * 0.15, len * 0.7, { attack: 0.07, to: 730 });
    };
    one(t, 0.42);
    one(t + 0.62, 0.2, 0.045);
    one(t + 0.9, 0.62);
  } catch { /* без звуку */ }
}

// Послухати інструмент: лише «лист» (три ноти) — так другий чує мої листи; без стуків і шурхотів
export function preview(instrument) {
  play('letter', 0, instrument);
}

// Мелодія дзвінка: кожен обирає собі — її чую я, коли дзвонять мені. Записаний інструмент, ноти з тієї ж пентатоніки;
// фраза коротша за 2,6 с — проміжок між повторами в call.js. [нота, коли, довжина]
export const RINGS = {
  marimba: { name: 'Маримба', inst: 'marimba', notes: [['D6', 0], ['A5', 0.13], ['D6', 0.26], ['A5', 0.39], ['F6', 0.62, 0.6], ['D6', 0.9, 0.7]] },
  bells: { name: 'Колокольчики', inst: 'bells', notes: [['A5', 0], ['D6', 0.18], ['F6', 0.36], ['A6', 0.54, 1]] },
  harp: { name: 'Арфа', inst: 'harp', notes: [['D5', 0], ['F5', 0.09], ['A5', 0.18], ['D6', 0.27], ['F6', 0.36], ['A6', 0.45, 1.2]] },
  musicbox: { name: 'Шкатулка', inst: 'musicbox', notes: [['F6', 0], ['E6', 0.22], ['D6', 0.44], ['A5', 0.66], ['B5', 0.95], ['A5', 1.17, 0.9]] },
  guitar: { name: 'Гитара', inst: 'guitar', notes: [['D5', 0], ['A5', 0.16], ['F5', 0.32], ['A5', 0.48], ['D6', 0.7, 1]] },
  vibes: { name: 'Вибрафон', inst: 'vibes', notes: [['B5', 0], ['A5', 0.2], ['F5', 0.4], ['A5', 0.6, 0.9]] },
};
const RING = 'radovalka:ring';
const DEFAULT_RING = 'marimba';
export function myRing() {
  try { const k = localStorage.getItem(RING); return RINGS[k] ? k : DEFAULT_RING; } catch { return DEFAULT_RING; }
}
export function setMyRing(k) {
  try { localStorage.setItem(RING, RINGS[k] ? k : DEFAULT_RING); } catch { /* приватне вікно */ }
}
// Зіграти мелодію раз: k — свою (дзвонять) чи будь-яку (послухати в налаштуваннях)
export function ringtone(k = myRing()) {
  const r = RINGS[k] || RINGS[DEFAULT_RING];
  run((t, I) => r.notes.forEach(([n, at, len = 0.45]) => I(N[n], t + at, 0.26, len)), 0, r.inst);
}

// Гудок у трубці, поки дзвоню: рівна нота 425 Гц на секунду, як у звичайному телефоні
export function ringback() {
  run((t) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 425;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.03);
    g.gain.setValueAtTime(0.06, t + 0.97);
    g.gain.linearRampToValueAtTime(0, t + 1);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 1.05);
  }, 0);
}

// Лабораторія звуків (dev/soundlab.html): ті самі цеглинки, щоб пробувати нові фрази поруч зі старими
export const LAB = { N, SOUNDS, osc, noise, bell, thump, rec: (...a) => rec(...a), run: (fn, instrument, delay = 0) => run(fn, delay, instrument) };
