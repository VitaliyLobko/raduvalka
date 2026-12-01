// Кнопки-звуки в дзвінку: натиснув — у обох звучить і пролітає анимація поверх відео. Звуки — записи Mixkit
// (sounds/call, обрізані й пережаті), поки не завантажились — синтез Web Audio; грає кожен телефон у себе,
// другому летить лише назва
import { soundOn, sampleBytes } from './sound.js';

export const SOUNDS = [
  { k: 'hearts', name: 'Сердечки', icon: '❤️', fly: ['❤️', '💗', '💕', '💖'] },
  { k: 'kiss', name: 'Поцелуй', icon: '💋', fly: ['💋', '💋', '💗'] },
  { k: 'bravo', name: 'Браво', icon: '👏', fly: ['👏', '👏', '✨'] },
  { k: 'hooray', name: 'Ура', icon: '🎉', fly: ['🎉', '🎊', '✨', '🎈'] },
  { k: 'rimshot', name: 'Ба-дум-тсс', icon: '🥁', fly: ['🥁', '😂'] },
  { k: 'fail', name: 'Провал', icon: '🎺', fly: ['🎺', '😩', '🤦'] },
  { k: 'boo', name: 'Фу!', icon: '👎', fly: ['👎', '🍅', '😒'] },
];

let ctx = null;
const audio = () => {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = new Ctx();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
};

function noise(a, sec) {
  const b = a.createBuffer(1, Math.round(a.sampleRate * sec), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource();
  s.buffer = b;
  return s;
}
// Тон із вигином висоти й огинаючою гучності
function tone(a, out, { t, f0, f1 = f0, dur, vol = 0.3, type = 'sine', attack = 0.005 }) {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}
// Сплеск шуму крізь фільтр (оплеск, шелест, тарілка)
function burst(a, out, { t, dur, freq, q = 1, type = 'bandpass', vol = 0.3 }) {
  const s = noise(a, dur + 0.02);
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t);
}

const PLAY = {
  hearts(a, out, t) {
    // Серцебиття: «тук-тук» двічі
    for (const s of [0, 0.75]) {
      tone(a, out, { t: t + s, f0: 90, f1: 45, dur: 0.16, vol: 0.7 });
      tone(a, out, { t: t + s + 0.2, f0: 75, f1: 40, dur: 0.14, vol: 0.5 });
    }
  },
  kiss(a, out, t) {
    tone(a, out, { t, f0: 700, f1: 1700, dur: 0.07, vol: 0.25, type: 'triangle' });
    burst(a, out, { t: t + 0.05, dur: 0.06, freq: 2600, q: 3, vol: 0.45 });
    tone(a, out, { t: t + 0.08, f0: 1200, f1: 500, dur: 0.05, vol: 0.2 });
  },
  bravo(a, out, t) {
    // Зал плескає: півсотні коротких сплесків, наростає й стихає
    for (let i = 0; i < 70; i++) {
      const at = Math.random() * 1.8;
      const k = Math.sin((Math.PI * at) / 1.8);
      burst(a, out, { t: t + at, dur: 0.03 + Math.random() * 0.03, freq: 900 + Math.random() * 1800, q: 0.9, vol: 0.12 + 0.25 * k });
    }
  },
  hooray(a, out, t) {
    // Дудка-язик: ковзання вгору з дрижанням, і хлопавки
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.35);
    const vib = a.createOscillator();
    vib.frequency.value = 14;
    const vg = a.createGain();
    vg.gain.value = 18;
    vib.connect(vg).connect(o.frequency);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.04);
    g.gain.setValueAtTime(0.16, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    o.connect(lp).connect(g).connect(out);
    o.start(t); vib.start(t);
    o.stop(t + 0.9); vib.stop(t + 0.9);
    for (const s of [0.05, 0.3, 0.55]) burst(a, out, { t: t + s, dur: 0.05, freq: 1800, q: 0.7, vol: 0.5 });
  },
  rimshot(a, out, t) {
    // «Ба-дум» — два удари барабана, «тсс» — тарілка
    tone(a, out, { t, f0: 210, f1: 120, dur: 0.18, vol: 0.6 });
    burst(a, out, { t, dur: 0.12, freq: 1800, q: 0.7, vol: 0.25 });
    tone(a, out, { t: t + 0.24, f0: 150, f1: 80, dur: 0.24, vol: 0.65 });
    burst(a, out, { t: t + 0.5, dur: 0.9, freq: 7000, type: 'highpass', vol: 0.22 });
  },
  boo(a, out, t) {
    // Зал гуде «у-у-у»: кілька низьких голосів трохи вроздріб, сповзають униз, і глухий шум натовпу
    for (const f of [150, 158, 171, 183]) {
      const o = a.createOscillator();
      o.type = 'sawtooth';
      const at = t + Math.random() * 0.12;
      o.frequency.setValueAtTime(f, at);
      o.frequency.linearRampToValueAtTime(f * 0.82, at + 1.6);
      const lp = a.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.09, at + 0.25);
      g.gain.setValueAtTime(0.09, at + 1.3);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
      o.connect(lp).connect(g).connect(out);
      o.start(at);
      o.stop(at + 1.85);
    }
    burst(a, out, { t, dur: 1.8, freq: 500, q: 0.6, type: 'lowpass', vol: 0.12 });
  },
  fail(a, out, t) {
    // Сумний тромбон «ва-ва-ва-ваа»: чотири ноти вниз, остання довга з дрижанням
    [[311, 0, 0.32], [294, 0.36, 0.32], [277, 0.72, 0.32], [262, 1.08, 0.9]].forEach(([f, s, d], i) => {
      const o = a.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t + s);
      if (i === 3) {
        const vib = a.createOscillator();
        vib.frequency.value = 6;
        const vg = a.createGain();
        vg.gain.value = 7;
        vib.connect(vg).connect(o.frequency);
        vib.start(t + s);
        vib.stop(t + s + d);
        o.frequency.linearRampToValueAtTime(f * 0.92, t + s + d);
      }
      const lp = a.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t + s);
      g.gain.exponentialRampToValueAtTime(0.2, t + s + 0.05);
      g.gain.setValueAtTime(0.2, t + s + d - 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + s + d);
      o.connect(lp).connect(g).connect(out);
      o.start(t + s);
      o.stop(t + s + d + 0.02);
    });
  },
};

// Записи — вихідні MP3, лише вкорочені: тут, як на стенді вибору, зрізаємо тишу на початку, граємо не довше MAX
// із згасанням FADE і вирівнюємо гучність по RMS. k → Promise<{ d, at, len, norm } | null>
const REC = new Map();
const WAIT_REC_MS = 1200;
const MAX = 2.5;
const FADE = 0.5;
function measure(d) {
  const ch = d.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  let i = 0;
  while (i < ch.length && Math.abs(ch[i]) < peak * 0.05) i++;
  const end = Math.min(ch.length, i + MAX * d.sampleRate);
  let sum = 0;
  for (let k = i; k < end; k++) sum += ch[k] * ch[k];
  const rms = Math.sqrt(sum / Math.max(1, end - i));
  return { d, at: Math.max(0, i / d.sampleRate - 0.01), len: Math.min(MAX, (end - i) / d.sampleRate), norm: Math.min(0.12 / (rms || 1), 0.9 / (peak || 1)) };
}
function recording(a, k) {
  if (!REC.has(k)) {
    const url = new URL(`../sounds/call/${k}.mp3`, import.meta.url).href;
    const p = sampleBytes(url).then((b) => a.decodeAudioData(b)).then(measure).catch(() => {
      REC.delete(k);
      return null;
    });
    REC.set(k, p);
  }
  return REC.get(k);
}
// Підтягнути всі записи заздалегідь (відкрили «Звуки» або прийшов перший звук)
export function preloadSounds() {
  try {
    const a = audio();
    for (const s of SOUNDS) recording(a, s.k);
  } catch { /* лишається синтез */ }
}

export async function playSound(k) {
  if (!soundOn() || !PLAY[k]) return;
  try {
    const a = audio();
    const r = await Promise.race([recording(a, k), new Promise((res) => setTimeout(() => res(null), WAIT_REC_MS))]);
    if (r) {
      const s = a.createBufferSource();
      s.buffer = r.d;
      const g = a.createGain();
      const t = a.currentTime + 0.02;
      g.gain.setValueAtTime(r.norm, t);
      if (r.len >= MAX) {
        g.gain.setValueAtTime(r.norm, t + r.len - FADE);
        g.gain.linearRampToValueAtTime(0, t + r.len);
      }
      s.connect(g).connect(a.destination);
      s.start(t, r.at, r.len);
      return;
    }
    const out = a.createGain();
    out.gain.value = 0.8;
    out.connect(a.destination);
    PLAY[k](a, out, a.currentTime + 0.02);
  } catch { /* без звуку — лишається анімація */ }
}

// Анімація: значки злітають знизу (або від місця тапу) і тануть; тихий режим — менше й без польоту
export function flyOver(host, k, at = null) {
  const s = SOUNDS.find((x) => x.k === k);
  if (!s || !host) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('div');
  layer.className = 'call-fly';
  layer.setAttribute('aria-hidden', 'true');
  const n = still ? 3 : k === 'bravo' || k === 'hooray' ? 14 : 10;
  for (let i = 0; i < n; i++) {
    const e = document.createElement('span');
    e.textContent = s.fly[i % s.fly.length];
    const x = at ? at.x + (Math.random() - 0.5) * 120 : 10 + Math.random() * 80;
    e.style.left = at ? `${x}px` : `${x}%`;
    e.style.top = at ? `${at.y}px` : '';
    e.style.setProperty('--dx', `${(Math.random() - 0.5) * 80}px`);
    e.style.setProperty('--s', String(0.8 + Math.random() * 0.9));
    e.style.animationDelay = `${Math.random() * 0.5}s`;
    e.style.animationDuration = `${1.6 + Math.random() * 0.9}s`;
    if (at) e.classList.add('is-at');
    layer.append(e);
  }
  host.append(layer);
  setTimeout(() => layer.remove(), 3400);
}
