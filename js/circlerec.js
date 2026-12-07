// Відеокружок з фронталки: круглий видошукач, ● — почати / зупинити (до хвилини), далі перегляд — ➤ надіслати чи 🗑 переписати.
// Файл іде як голосове: шифрується на телефоні, на сервері — лише байти й позначка c: 1 (files.js)
import { h, toast } from './ui.js';

const MAX_S = 60;
const TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const recType = () => TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || '';
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const FLIP = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/></svg>';
const SEND = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l16-8-6 16-3-7-7-1z"/></svg>';
const R = 47;
const POSTER = 160;
// Обкладинка — кадр з камери на початку запису, маленький квадрат: у чаті видно, що там, ще до тапу.
// Малюємо сирий кадр (дзеркалить лише CSS видошукача) — такий самий, як у записаному відео
function grab(view) {
  const w = view.videoWidth;
  const hh = view.videoHeight;
  if (!w || !hh) return '';
  const s = Math.min(w, hh);
  const c = document.createElement('canvas');
  c.width = POSTER;
  c.height = POSTER;
  c.getContext('2d').drawImage(view, (w - s) / 2, (hh - s) / 2, s, s, 0, 0, POSTER, POSTER);
  const webp = c.toDataURL('image/webp', 0.6);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.65);
}
const LEN = 2 * Math.PI * R;

export const canCircle = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && recType());

// re — відповідь (цитата), sent — після відправки (як у фото й файлів)
export function recordCircle({ re = null, sent = null } = {}) {
  if (document.querySelector('.crec')) return;
  let facing = 'user';
  let stream = null;
  let rec = null;
  let chunks = [];
  let t0 = 0;
  let timer = 0;
  let take = null;
  let url = null;
  let poster = '';
  let posterAt = 0;

  const view = h('video', { class: 'crec-view is-mirror', muted: true, playsinline: true, autoplay: true });
  view.muted = true;
  const ring = h('span', { class: 'crec-ring', 'aria-hidden': 'true', html: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}"/></svg>` });
  const time = h('p', { class: 'crec-time', 'aria-live': 'polite' }, `0:00 / ${mmss(MAX_S)}`);
  const hint = h('p', { class: 'crec-hint' }, 'Нажми ● — и говори. До минуты');
  const shot = h('button', { type: 'button', class: 'crec-shot', 'aria-label': 'Начать запись', onclick: () => (rec ? stop() : start()) });
  const flip = h('button', { type: 'button', class: 'crec-side', 'aria-label': 'Другая камера', html: FLIP, onclick: () => { facing = facing === 'user' ? 'environment' : 'user'; open(); } });
  const redo = h('button', { type: 'button', class: 'crec-side', 'aria-label': 'Переснять', html: TRASH, hidden: true, onclick: () => again() });
  const go = h('button', { type: 'button', class: 'crec-go', 'aria-label': 'Отправить кружочек', html: SEND, hidden: true, onclick: () => send() });
  const x = h('button', { type: 'button', class: 'sheet-close crec-x', 'aria-label': 'Закрыть', onclick: () => close() }, '✕');
  const el = h('div', { class: 'crec', role: 'dialog', 'aria-label': 'Кружочек' },
    x,
    h('div', { class: 'crec-circle' }, view, ring),
    time, hint,
    h('div', { class: 'crec-row' }, redo, flip, shot, go));
  document.body.append(el);
  const arc = ring.querySelector('circle');
  arc.style.strokeDasharray = `${LEN}`;
  arc.style.strokeDashoffset = `${LEN}`;

  async function open() {
    stream?.getTracks().forEach((t) => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 480 }, height: { ideal: 480 }, aspectRatio: { ideal: 1 }, frameRate: { ideal: 30, max: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (e) {
      toast(e?.name === 'NotAllowedError' ? 'Нет доступа к камере — разреши его в настройках браузера' : 'Камера не включилась');
      close();
      return;
    }
    if (!el.isConnected) { stream.getTracks().forEach((t) => t.stop()); return; }
    view.srcObject = stream;
    view.classList.toggle('is-mirror', facing === 'user');
    view.play().catch(() => {});
  }

  function start() {
    if (!stream) return;
    chunks = [];
    const type = recType();
    try {
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 });
    } catch {
      toast('Запись видео здесь не поддерживается');
      return;
    }
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = done;
    rec.start(1000);
    t0 = performance.now();
    poster = '';
    posterAt = setTimeout(() => { if (rec) poster = grab(view); }, 400);
    el.classList.add('is-rec');
    shot.setAttribute('aria-label', 'Остановить запись');
    flip.hidden = true;
    hint.textContent = 'Ещё раз ● — стоп';
    navigator.vibrate?.(20);
    const tick = () => {
      const s = (performance.now() - t0) / 1000;
      time.textContent = `${mmss(s)} / ${mmss(MAX_S)}`;
      arc.style.strokeDashoffset = `${LEN * (1 - Math.min(1, s / MAX_S))}`;
      if (s >= MAX_S) stop();
      else timer = requestAnimationFrame(tick);
    };
    timer = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(timer);
    if (rec?.state === 'recording') rec.stop();
  }

  // Запис готовий — показуємо його в тому ж колі, зі звуком і по колу; камеру гасимо
  function done() {
    const raw = (performance.now() - t0) / 1000;
    const secs = Math.max(1, Math.round(raw));
    const type = (rec.mimeType || recType()).split(';')[0] || 'video/webm';
    rec = null;
    el.classList.remove('is-rec');
    // Випадковий подвійний тап — не запис
    if (raw < 0.7 || !chunks.length) { again(); return; }
    clearTimeout(posterAt);
    take = { blob: new Blob(chunks, { type }), secs, type, poster: poster || grab(view) };
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    url = URL.createObjectURL(take.blob);
    view.srcObject = null;
    view.src = url;
    view.loop = true;
    view.muted = false;
    view.classList.remove('is-mirror');
    view.play().catch(() => {});
    el.classList.add('is-review');
    time.textContent = mmss(secs);
    hint.textContent = 'Так увидит адресат';
    shot.hidden = true;
    redo.hidden = false;
    go.hidden = false;
  }

  function again() {
    take = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
    view.removeAttribute('src');
    view.loop = false;
    view.muted = true;
    el.classList.remove('is-review');
    arc.style.strokeDashoffset = `${LEN}`;
    time.textContent = `0:00 / ${mmss(MAX_S)}`;
    hint.textContent = 'Нажми ● — и говори. До минуты';
    shot.hidden = false;
    shot.setAttribute('aria-label', 'Начать запись');
    redo.hidden = true;
    go.hidden = true;
    flip.hidden = false;
    open();
  }

  async function send() {
    if (!take) return;
    const { blob, secs, type, poster: p } = take;
    close();
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const file = new File([blob], `Кружочек · ${mmss(secs)}.${ext}`, { type });
    const { sendFile } = await import('./files.js');
    sendFile(file, sent, re, null, { d: secs, p });
  }

  function close() {
    cancelAnimationFrame(timer);
    clearTimeout(posterAt);
    if (rec?.state === 'recording') { rec.onstop = null; rec.stop(); }
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    view.pause();
    if (url) URL.revokeObjectURL(url);
    el.remove();
  }

  open();
}
