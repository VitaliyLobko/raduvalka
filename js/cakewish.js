// Ритуал торта в день народження: пісенька (раз на день), «Загадай желание…», задути свічки — подути в телефон чи тапнути,
// «Сбудется ✨», салют; святковий лист, що прийшов сьогодні, — конвертом з-під торта. Мікрофон лише міряє гучність:
// нічого не пише й не надсилає, закривається на кожному виході. Лише transform/opacity
import { h, reduceMotion, toast } from './ui.js';
import { sfx, soundOn, SONG_MS, samplesReady, myInstrument } from './sound.js';
import { WICKS, cakeOut, balloonsGo } from './bday.js';
import { rocket, rnd } from './nysky.js';
import { festiveToday, openFromFeed } from './feed.js';
import { bdayPhotos } from './bdaycollage.js';

const html = document.documentElement;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const hisDay = () => html.classList.contains('is-hisday');
// Чий день: у нього — is-hisday; «мій» — коли народився той, у кого телефон
const mineDay = () => (html.dataset.side === 'vin') === hisDay();
const SONG_DAY = 'radovalka:cake-song';
// Задуваємо спереду назад (WICKS — задні першими)
const ORDER = [4, 2, 3, 0, 1];
// Подув: гучніше за тишу кімнати в 2,5 раза (і не тихіше MIN_RMS), шум, а не голос (FLAT), довше HOLD мс.
// Сила понад поріг накопичується: кожні STEP — ще одна свічка, тож сильний подув гасить усі за мить, слабкий — одну-дві
const MIN_RMS = 0.035;
const FLAT = 0.08;
const HOLD = 60;
const STEP = 0.012;
const LISTEN_MS = 40000;

let cur = null;

// Мікрофон без шумодава й автогучності (вони вирізають саме подув); свій AudioContext, не на динамік.
// onLevel(rms, flat, dt) щокадру; повертає stop() або null — тоді лишається тап
async function openMic(onLevel) {
  if (!navigator.mediaDevices?.getUserMedia || document.body.classList.contains('is-calling')) return null;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { return null; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let ac;
  try {
    ac = new Ctx();
    await ac.resume().catch(() => {});
  } catch { stream.getTracks().forEach((t) => t.stop()); return null; }
  const an = ac.createAnalyser();
  an.fftSize = 1024;
  an.smoothingTimeConstant = 0.2;
  ac.createMediaStreamSource(stream).connect(an);
  const wave = new Float32Array(an.fftSize);
  const spec = new Float32Array(an.frequencyBinCount);
  const hz = ac.sampleRate / an.fftSize;
  const lo = Math.max(1, Math.round(150 / hz));
  const hi = Math.round(3000 / hz);
  let raf = 0;
  let last = performance.now();
  const tick = (now) => {
    an.getFloatTimeDomainData(wave);
    let sum = 0;
    for (let i = 0; i < wave.length; i += 1) sum += wave[i] * wave[i];
    an.getFloatFrequencyData(spec);
    // Рівність спектра: шум подуву рівний (ближче до 1), голос — гребінка гармонік (близько 0)
    let lg = 0;
    let ar = 0;
    for (let i = lo; i < hi; i += 1) { const p = 10 ** (spec[i] / 10) + 1e-12; lg += Math.log(p); ar += p; }
    const n = hi - lo;
    onLevel(Math.sqrt(sum / wave.length), Math.exp(lg / n) / (ar / n), Math.min(100, now - last));
    last = now;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    ac.close().catch(() => {});
  };
}

// demo — проба з «Отладки»: пісенька щоразу, рівень мікрофона на екрані, конверт-зразок
export function cakeWish({ demo = false } = {}) {
  if (cur) return;
  const mine = mineDay();
  const whom = hisDay() ? 'него' : 'неё';
  const flames = WICKS.map(([x, y], i) => {
    const w = h('i', { class: 'cw-wick' }, h('b', { class: 'cw-flame' }));
    w.style.cssText = `left:${x}%;bottom:${y}%;--i:${i};--k:${[0.8, 1.15, 1, 0.9, 1.2][i]}`;
    return w;
  });
  const cake = h('button', { type: 'button', class: `cw-cake${hisDay() ? ' is-his' : ''}`, 'aria-label': 'Задуть свечи' }, ...flames);
  const cap = h('p', { class: 'cw-cap', 'aria-live': 'polite' });
  const hint = h('p', { class: 'cw-hint' });
  const sky = h('span', { class: 'ny-sky cw-sky', 'aria-hidden': 'true' });
  const letter = h('button', { type: 'button', class: 'cw-letter', hidden: true },
    h('span', { class: 'cw-letter-pic', 'aria-hidden': 'true' }, '💌'),
    h('span', { class: 'cw-letter-text' }, h('b', {}, 'Тебе письмо 🎉'), h('span', {}, 'Открыть')));
  const meter = demo ? h('div', { class: 'cw-meter', 'aria-hidden': 'true' }, h('i', { class: 'cw-meter-bar' }), h('i', { class: 'cw-meter-thr' }), h('span')) : null;
  const shut = h('button', { type: 'button', class: 'cw-close', 'aria-label': 'Закрыть' }, '✕');
  const el = h('div', { class: 'cw-stage', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Торт со свечами' },
    sky, shut, cap, h('div', { class: 'cw-table' }, letter, cake), hint, meter);
  document.body.append(el);
  cur = el;
  // Над тортом висять «Наше фото» й улюбленці під гірляндою (альбом порожній — без них)
  bdayPhotos().then((p) => { if (p && cur === el) { el.insertBefore(p, cap); el.classList.add('has-photos'); } }).catch(() => {});

  // start (чекаємо тап: без дотику браузер не дасть звуку) → song → wish → blow → done
  let phase = 'start';
  let closed = false;
  let stopMic = null;
  let out = 0;

  const say = (text, sub = '') => {
    cap.textContent = text;
    hint.textContent = sub;
    if (reduceMotion) return;
    cap.getAnimations().forEach((a) => a.cancel());
    cap.animate([{ opacity: 0, transform: 'translateY(10px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.3,1)' });
  };
  const alive = () => !closed && phase !== 'done';

  function close() {
    if (closed) return;
    closed = true;
    stopMic?.();
    stopMic = null;
    document.removeEventListener('visibilitychange', onHide);
    document.removeEventListener('keydown', onKey);
    // Задули — свічки на фоні теж ще трохи не горять
    if (phase === 'done') cakeOut(6000);
    el.classList.add('is-gone');
    setTimeout(() => el.remove(), 360);
    cur = null;
    // Після торта — шарики з побажаннями
    balloonsGo();
  }
  const onHide = () => { if (document.hidden) close(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('visibilitychange', onHide);
  document.addEventListener('keydown', onKey);
  shut.addEventListener('click', close);

  function puff(w) {
    if (reduceMotion) return;
    const r = w.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top;
    for (let k = 0; k < 3; k += 1) {
      const s = h('b', { class: 'cw-smoke' });
      const dx = rnd(-18, 18);
      s.animate([{ opacity: 0, transform: `translate(${x}px, ${y}px) scale(.3)` }, { opacity: 0.55, offset: 0.2 },
        { opacity: 0, transform: `translate(${x + dx}px, ${y - rnd(50, 90)}px) scale(1.8)` }], { duration: 1500, delay: k * 170, fill: 'both', easing: 'ease-out' });
      sky.append(s);
      setTimeout(() => s.remove(), 1500 + k * 170);
    }
  }
  function snuff(i) {
    const w = flames[i];
    if (!alive() || w.classList.contains('is-out')) return;
    w.classList.add('is-out');
    puff(w);
    out += 1;
    if (out === flames.length) finish();
  }
  const snuffNext = () => { const i = ORDER.find((k) => !flames[k].classList.contains('is-out')); if (i != null) snuff(i); };

  async function finish() {
    phase = 'done';
    stopMic?.();
    stopMic = null;
    cakeOut(60000);
    cake.style.removeProperty('--lean');
    // Шурхіт подуву — лише тепер: мікрофон уже закритий і не почує динамік
    sfx('blow');
    say('Сбудется ✨');
    if (!reduceMotion) {
      const r = cake.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const fit = (a) => Math.min(innerWidth - 50, Math.max(50, a));
      [[x, 0.24, 500], [x - innerWidth * 0.28, 0.16, 900], [x + innerWidth * 0.26, 0.14, 1300], [x, 0.09, 1800]]
        .forEach(([a, b, d]) => rocket(sky, fit(a), innerHeight * b, d));
    }
    const l = demo ? { demo: true } : festiveToday();
    if (!l) {
      await wait(reduceMotion ? 2400 : 4800);
      close();
      return;
    }
    await wait(1600);
    if (closed) return;
    showLetter(l);
  }

  // Святковий лист — конверт виїжджає з-під торта; тап — та сама шторка, що з чату
  function showLetter(l) {
    letter.hidden = false;
    hint.textContent = mine ? 'А под тортом — письмо для тебя' : 'А под тортом — письмо';
    sfx('letter', 0, 'them');
    if (!reduceMotion) letter.animate([{ opacity: 0, transform: 'translateY(-130%) scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'backwards' });
    letter.addEventListener('click', () => {
      close();
      setTimeout(() => {
        if (l.demo) toast('Здесь откроется праздничное письмо');
        else if (!openFromFeed(l)) toast('Письмо ждёт в «Письмах»');
      }, 380);
    });
  }

  // Подув: поріг — від тиші кімнати за першу третину секунди; полум'я хилиться від сили
  let base = 0;
  let nBase = 0;
  let held = 0;
  let force = 0;
  let lean = 0;
  let t0 = 0;
  function onLevel(rms, flat, dt) {
    if (!alive()) return;
    const now = performance.now();
    if (now - t0 < 350) { base += rms; nBase += 1; return; }
    const thr = Math.max(MIN_RMS, (base / Math.max(1, nBase)) * 2.5);
    const blowing = rms > thr && flat > FLAT;
    held = blowing ? held + dt : 0;
    const want = Math.round(Math.min(1, rms / thr) * (blowing ? 34 : 10));
    if (Math.abs(want - lean) >= 2) { lean = want; cake.style.setProperty('--lean', lean); }
    if (held >= HOLD) {
      force += ((rms - thr) * dt) / 1000;
      while (force >= STEP && alive()) { force -= STEP; snuffNext(); }
    }
    if (meter) {
      meter.firstChild.style.transform = `scaleX(${Math.min(1, rms / 0.5).toFixed(3)})`;
      meter.children[1].style.left = `${Math.min(100, (thr / 0.5) * 100).toFixed(1)}%`;
      meter.lastChild.textContent = `громкость ${rms.toFixed(3)} · порог ${thr.toFixed(3)} · шум ${flat.toFixed(2)}${blowing ? ' · ДУЕШЬ' : ''}`;
    }
  }

  async function listen() {
    phase = 'blow';
    let asked = false;
    try { asked = (await navigator.permissions?.query({ name: 'microphone' }))?.state === 'prompt'; } catch { /* Safari без microphone */ }
    if (!alive()) return;
    say('Подуй на свечи', asked ? 'Разреши микрофон: он только слышит, как ты дуешь' : 'или тапни по торту');
    const stop = await openMic(onLevel);
    if (!alive()) { stop?.(); return; }
    if (!stop) { hint.textContent = 'Тапни по торту — и свечи погаснут'; return; }
    stopMic = stop;
    t0 = performance.now();
    if (asked) hint.textContent = 'или тапни по торту';
    // Довго не дмухали — мікрофон закриваємо, лишається тап
    setTimeout(() => {
      if (stopMic !== stop || !alive()) return;
      stop();
      stopMic = null;
      hint.textContent = 'Тапни по торту — и свечи погаснут';
    }, LISTEN_MS);
  }

  async function song() {
    phase = 'song';
    say(mine ? 'С днём рождения!' : `Сегодня ${hisDay() ? 'его' : 'её'} день 🎂`);
    let ms = 2600;
    const day = new Date().toDateString();
    let first = demo;
    try { first = first || localStorage.getItem(SONG_DAY) !== day; localStorage.setItem(SONG_DAY, day); } catch { /* приватне вікно */ }
    if (first && soundOn()) {
      sfx('bday');
      // Записи інструмента ще в дорозі — пісня почнеться трохи пізніше
      ms = SONG_MS + (samplesReady(myInstrument()) ? 0 : 3000);
    }
    await wait(ms);
    if (!alive()) return;
    phase = 'wish';
    cake.classList.add('is-hush');
    say(mine ? 'Загадай желание…' : `Загадай желание для ${whom}…`);
    await wait(3400);
    if (!alive()) return;
    cake.classList.remove('is-hush');
    listen();
  }

  // Тап по торту: на старті — почати (дотик відмикає звук), далі — задути всі свічки разом
  cake.addEventListener('click', () => {
    if (phase === 'start') { song(); return; }
    if (!alive()) return;
    ORDER.forEach((k, j) => setTimeout(() => snuff(k), j * 90));
  });

  if (!reduceMotion) cake.animate([{ opacity: 0, transform: 'translateY(40px) scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)' });
  // Відкрили тапом — дотик уже був, одразу пісенька; сам у день народження — чекаємо тап по торту
  if (navigator.userActivation?.isActive || demo) song();
  else say(mine ? 'С днём рождения!' : `Сегодня ${hisDay() ? 'его' : 'её'} день 🎂`, 'Тапни по торту');
}
