// Вкладення листа в конверт: одне фото чи гифка з підписом, голос (до хвилини), пісня файлом чи посиланням.
// Модуль вантажиться лише тоді, коли щось прикріплюють або відкривають конверт із вкладенням (лежить у кеші оболонки)
import { API, bearer, authFetch, retryAuth } from './api.js';
import { sealBody, sealFile, openBlob, openDeep } from './seal.js';
import { h, toast } from './ui.js';
import { media, gifFrame, gifOver, freeStyle, prepare, prepareError, sendError } from './memes.js';
import { openGifs } from './maker.js';
import { recType } from './voicemsg.js';
import { mediaCard, ytOf, stopMedia } from './medialink.js';

const VOICE_MAX = 60;
const SONG_MAX = 25 * 1024 * 1024;
const LABEL = 'Прикрепить';
// Що несуть байтами (R2), а що — лише описом
export const hasBytes = (a) => (Array.isArray(a) ? a.some(hasBytes) : ['photo', 'voice', 'song'].includes(a?.k));
// Скільки можна прикласти до одного листа (сервер теж тримає цю межу)
export const MAX_ATT = 6;
// Вкладення листа списком: кілька ({ k: 'multi', items }) чи одне (старий вигляд)
export const attachItems = (m) => (!m ? [] : m.k === 'multi' ? m.items || [] : [m]);

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Посилання на пісню: лише http(s) — і коли прикріплюють, і коли відкривають
export function songLink(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}
const SERVICES = [
  [/^music\.youtube\.com$/, 'YouTube Music'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)spotify\.(com|link)$/, 'Spotify'],
  [/^music\.apple\.com$/, 'Apple Music'],
  [/(^|\.)soundcloud\.com$/, 'SoundCloud'],
  [/(^|\.)deezer\.(com|page\.link)$/, 'Deezer'],
  [/(^|\.)tidal\.com$/, 'Tidal'],
];
export function service(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\.|^m\./, '');
    return SERVICES.find(([re]) => re.test(host))?.[1] || host;
  } catch { return ''; }
}

// Коротко, що прикріплено: для рядка у «Написать» і в надісланому
export function attachLine(a) {
  if (!a) return '';
  if (a.gone) return '📎 вложение удалено, чтобы освободить место';
  if (a.k === 'multi') return (a.items || []).map(attachLine).join(' · ');
  if (a.k === 'photo') return '📷 фото';
  if (a.k === 'gif') return '🎞 гифка';
  if (a.k === 'voice') return `🎤 голос · ${mmss(a.d || 0)}`;
  if (a.k === 'song') return `🎵 ${a.n || 'песня'}`; // лише плитка в «Написать» — у неї ім'я файла не видно
  if (a.k === 'link') return `🔗 песня · ${service(a.url)}`;
  return '📎 вложение';
}

// ── Вибір ──
// Фото з галереї — той самий редактор, що й для чату; «Отправить» стає «Прикрепить»
export async function pickPhoto(file, onAtt) {
  let blob;
  try { blob = await prepare(file); } catch (e) { toast(prepareError(e)); return; }
  const { photoEditor } = await import('./photoedit.js');
  photoEditor(blob, {
    label: LABEL,
    fail: sendError,
    send: async (out, cap) => onAtt({ k: 'photo', blob: out, t: out.type, cap: cap || null }),
  });
}

// Кілька фото з галереї одразу — без редактора, мініатюрами в лист (тап по мініатюрі — редактор). room — скільки ще влізе
export async function quickPhotos(files, room, onAtt) {
  const list = [...files].slice(0, Math.max(0, room));
  if (files.length > list.length) toast(`В одно письмо — не больше ${MAX_ATT} вложений`);
  for (const file of list) {
    try {
      const blob = await prepare(file);
      await onAtt({ k: 'photo', blob, t: blob.type, cap: null }, list.length);
    } catch (e) { toast(prepareError(e)); }
  }
}
// Уже прикладене (ще не відправлене) фото — знову в редактор: обрізати, наклейки, підпис; done(нове) — замість старого
export async function editPhoto(a, done) {
  const { photoEditor } = await import('./photoedit.js');
  photoEditor(a.blob, {
    label: 'Готово',
    fail: sendError,
    send: async (out, cap) => done({ ...a, blob: out, t: out.type, cap: cap || a.cap || null }),
  });
}

export function pickGif(onAtt) {
  openGifs(async (gif) => {
    const { gifEditor } = await import('./gifedit.js');
    gifEditor(gif, { label: LABEL, fail: sendError, send: async (cap, style, stick) => onAtt({ k: 'gif', gif, cap: cap || null, style, stick }) });
  }, { onImage: (file) => pickPhoto(file, onAtt) });
}

// Шторка поверх «Написать»: заголовок, ✕, тіло; onClose — прибрати мікрофон
function sheet(title, onClose) {
  const body = h('div', { class: 'duel-body ea-body' });
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const backdrop = h('div', { class: 'backdrop ea-backdrop', onclick: () => close() });
  const el = h('div', { class: 'sheet duel-sheet ea-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'duel-head' },
        h('h2', {}, title),
        h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕')),
      body));
  function close() {
    onClose?.();
    el.remove();
    backdrop.remove();
    document.removeEventListener('keydown', onKey, true);
  }
  document.body.append(backdrop, el);
  document.addEventListener('keydown', onKey, true);
  return { body, close };
}

// «🎵 Музыка»: голос, посилання чи файл
export function pickMusic(onAtt) {
  let stopMic = null;
  const sh = sheet('🎵 Музыкальное письмо', () => stopMic?.());
  const done = (a) => { onAtt(a); sh.close(); };
  const file = h('input', {
    type: 'file', accept: 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac', class: 'visually-hidden',
    onchange: (e) => {
      const [f] = e.target.files;
      e.target.value = '';
      if (!f) return;
      if (!f.size) { toast('Файл пустой'); return; }
      if (f.size > SONG_MAX) { toast('Песня больше 25 МБ — выбери файл поменьше'); return; }
      const t = /^audio\//.test(f.type) ? f.type : 'audio/mpeg';
      done({ k: 'song', blob: f, t, n: (f.name || 'песня').replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 120) });
    },
  });
  const row = (ic, title, sub, attrs, ...extra) => h(attrs.tag || 'button', { type: attrs.tag ? null : 'button', class: 'ea-choice', onclick: attrs.onclick },
    ...extra,
    h('span', { class: 'ea-choice-ic', 'aria-hidden': 'true' }, ic),
    h('span', { class: 'ea-choice-text' }, h('b', {}, title), h('small', {}, sub)));
  const menu = () => sh.body.replaceChildren(
    row('🎤', 'Записать голос', 'До минуты: скажи или спой', { onclick: () => { stopMic = recorder(sh.body, done, menu); } }),
    row('🔗', 'Ссылка на песню', 'YouTube, Spotify, Apple Music…', { onclick: () => linkForm(sh.body, done, menu) }),
    row('🎵', 'Файл с песней', 'MP3, M4A — до 25 МБ, сыграет прямо в письме', { tag: 'label' }, file));
  menu();
}

function linkForm(body, done, back) {
  const input = h('input', { type: 'url', class: 'ea-link-input', inputmode: 'url', placeholder: 'https://…', 'aria-label': 'Ссылка на песню', autocomplete: 'off' });
  const hint = h('p', { class: 'ea-hint' }, 'Скопируй ссылку в приложении с музыкой: «Поделиться» → «Копировать ссылку»');
  const take = h('button', { type: 'button', class: 'btn btn-primary' }, LABEL);
  const go = () => {
    const url = songLink(input.value);
    if (!url) { hint.textContent = 'Это не похоже на ссылку — нужна вида https://…'; hint.classList.add('is-bad'); input.focus(); return; }
    done({ k: 'link', url });
  };
  take.addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  body.replaceChildren(input, hint, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: back }, 'Назад'), take));
  input.focus();
}

// Запис голосу: велика кнопка, таймер до хвилини, прослухати, перезаписати, прикріпити. Повертає «вимкнути мікрофон»
// max — до скількох секунд (сервер тримає вкладення листа до 75 с)
function recorder(body, done, back, takeLabel = LABEL, max = VOICE_MAX) {
  let stream = null;
  let rec = null;
  let timer = 0;
  let t0 = 0;
  let got = null;
  let preview = null;
  const time = h('p', { class: 'ea-rec-time', 'aria-live': 'polite' }, `0:00 из ${mmss(max)}`);
  const big = h('button', { type: 'button', class: 'ea-rec', 'aria-label': 'Начать запись' }, h('span', { 'aria-hidden': 'true' }, '🎤'));
  const slot = h('div', { class: 'ea-rec-slot' });
  const take = h('button', { type: 'button', class: 'btn btn-primary', disabled: true }, takeLabel);
  const mic = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const stop = () => { clearInterval(timer); if (rec?.state === 'recording') rec.stop(); else mic(); };
  const start = async () => {
    preview?.stop();
    preview = null;
    got = null;
    slot.replaceChildren();
    take.disabled = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('no mic');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      time.textContent = 'Нет доступа к микрофону — разреши его Радовалке в настройках телефона';
      return;
    }
    if (!body.isConnected) { mic(); return; }
    const type = recType();
    rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => {
      mic();
      big.classList.remove('is-on');
      big.setAttribute('aria-label', 'Записать заново');
      const d = Math.max(1, Math.min(max, Math.round((Date.now() - t0) / 1000)));
      if (!parts.length || !body.isConnected) return;
      const blob = new Blob(parts, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] });
      got = { k: 'voice', blob, t: blob.type, d };
      time.textContent = `Записано ${mmss(d)} — послушай или запиши заново`;
      preview = player(blob, '🎤 Голос', d);
      slot.replaceChildren(preview.el);
      take.disabled = false;
    };
    rec.start(500);
    t0 = Date.now();
    big.classList.add('is-on');
    big.setAttribute('aria-label', 'Остановить запись');
    const tick = () => {
      const s = (Date.now() - t0) / 1000;
      time.textContent = `● ${mmss(s)} из ${mmss(max)}`;
      if (s >= max) stop();
    };
    tick();
    timer = setInterval(tick, 250);
  };
  big.addEventListener('click', () => (rec?.state === 'recording' ? stop() : start()));
  take.addEventListener('click', () => { if (got) { preview?.stop(); done(got); } });
  body.replaceChildren(big, time, slot,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => { stop(); preview?.stop(); back(); } }, 'Назад'), take));
  return () => { stop(); preview?.stop(); };
}

// ── Програвач: ▶/⏸, смуга перемотки, час. d — тривалість, якщо файл її не каже (запис із телефона) ──
// onEnd — дограла до кінця (плейлист вмикає наступну)
export function player(blob, title, d = 0, { onEnd, disc = false } = {}) {
  const url = URL.createObjectURL(blob);
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = url;
  const icon = h('span', { class: 'ea-disc-icon', 'aria-hidden': 'true' }, '▶');
  const btn = disc ? h('button', { type: 'button', class: 'ea-play ea-disc', 'aria-label': 'Слушать' }, icon) : h('button', { type: 'button', class: 'ea-play', 'aria-label': 'Слушать' }, '▶');
  const seek = h('input', { type: 'range', class: 'ea-seek', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Перемотка' });
  const time = h('span', { class: 'ea-time' }, d ? mmss(d) : '');
  const total = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : d);
  const paint = () => {
    const all = total();
    seek.value = String(all ? Math.round((audio.currentTime / all) * 1000) : 0);
    seek.style.setProperty('--p', `${seek.value / 10}%`);
    time.textContent = all ? `${mmss(audio.currentTime)} / ${mmss(all)}` : mmss(audio.currentTime);
  };
  btn.addEventListener('click', () => { if (audio.paused) audio.play().catch(() => toast('Не играет — попробуй ещё раз')); else audio.pause(); });
  const face = (on) => { (disc ? icon : btn).textContent = on ? '⏸' : '▶'; btn.setAttribute('aria-label', on ? 'Пауза' : 'Слушать'); el.classList.toggle('is-playing', on); };
  audio.addEventListener('play', () => face(true));
  audio.addEventListener('pause', () => face(false));
  audio.addEventListener('ended', () => { audio.currentTime = 0; paint(); onEnd?.(); });
  audio.addEventListener('timeupdate', paint);
  audio.addEventListener('loadedmetadata', paint);
  seek.addEventListener('input', () => { const all = total(); if (all) audio.currentTime = (seek.value / 1000) * all; paint(); });
  const el = h('div', { class: `ea-player${disc ? ' is-disc' : ''}` }, btn,
    h('div', { class: 'ea-player-main' }, h('b', { class: 'ea-player-title' }, title), disc ? h('small', { class: 'ea-player-sub' }) : null, seek, time));
  let ramp = 0;
  return {
    el,
    play: () => audio.play().catch(() => toast('Не играет — попробуй ещё раз')),
    // Сама, коли відкрила лист: гучність з нуля за ~1,5 с. Браузер не дав грати — тиша, лишається ▶
    fadeIn: () => {
      audio.volume = 0;
      audio.play().then(() => {
        const t0 = performance.now();
        const step = (now) => {
          audio.volume = Math.min(1, (now - t0) / 1500);
          if (audio.volume < 1 && !audio.paused) ramp = requestAnimationFrame(step);
        };
        ramp = requestAnimationFrame(step);
      }).catch(() => { audio.volume = 1; });
      audio.addEventListener('pause', () => { cancelAnimationFrame(ramp); audio.volume = 1; }, { once: true });
    },
    stop: () => { cancelAnimationFrame(ramp); audio.pause(); audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url); },
  };
}

// ── Плитка в «Написать»: мініатюра того, що прикріплено, ✕ — прибрати, тап — поправити (лише нове фото).
// row — id рядка на сервері: уже покладене фото тягнемо звідти й розшифровуємо ──
const TILE_IC = { photo: '📷', gif: '🎞️', voice: '🎤', song: '🎵', link: '🔗' };
const tileCap = (a) => (a.k === 'voice' ? mmss(a.d || 0) : a.k === 'song' ? a.n || 'песня' : a.k === 'link' ? service(a.url) : '');
export function attachTile(a, { onRemove, onOpen, row } = {}) {
  let url = null;
  const face = h('button', {
    type: 'button', class: `att-face is-${a.k}`, 'aria-label': onOpen ? `${attachLine(a)} — поправить` : attachLine(a),
    ...(onOpen ? { onclick: onOpen } : { tabindex: '-1' }),
  });
  const icon = () => face.replaceChildren(...[h('span', { class: 'att-ic', 'aria-hidden': 'true' }, TILE_IC[a.k] || '📎'),
    tileCap(a) ? h('span', { class: 'att-cap' }, tileCap(a)) : null].filter(Boolean));
  const gif = typeof a.gif === 'string' ? a.gif : a.gif?.url;
  if (a.k === 'photo' && a.blob) { url = URL.createObjectURL(a.blob); face.append(h('img', { src: url, alt: '' })); }
  else if (a.k === 'gif' && gif) face.append(media(gif, '', gif));
  else {
    icon();
    if (a.k === 'photo' && row) {
      bytesOf(row, a.t, a.f || 0).then((b) => {
        if (!b || !face.isConnected) return;
        url = URL.createObjectURL(b);
        face.replaceChildren(h('img', { src: url, alt: '' }));
      }).catch(() => { /* лишається значок */ });
    }
  }
  return h('div', { class: 'att-tile' }, face, h('button', {
    type: 'button', class: 'att-x', 'aria-label': 'Убрать вложение',
    onclick: () => { if (url) URL.revokeObjectURL(url); onRemove(); },
  }, '✕'));
}

// Опис для сервера: лише те, що він зберігає (підпис, назва й посилання шифрує sealBody)
export function mediaBody(a) {
  if (a.k === 'gif') return { k: 'gif', gif: a.gif.url, cap: a.cap || null, style: a.style || null, stick: a.stick || null };
  if (a.k === 'link') return { k: 'link', url: a.url };
  return { k: a.k, t: a.t, ...(a.d ? { d: a.d } : {}), ...(a.n ? { n: a.n } : {}), ...(a.cap ? { cap: a.cap } : {}) };
}

// Лист із байтами — одним запитом: 4 байти довжини ‖ JSON листа (зашифровані поля) ‖ байти (RAD1). Без черги:
// такий лист завеликий для телефона без звʼязку — краще чесно сказати «не пішло»
// a — одне вкладення чи список: файли йдуть підряд, у кожного в описі len — скільки його байтів
export async function sendAttached(letter, a, onProgress) {
  const list = Array.isArray(a) ? a : [a];
  const files = await Promise.all(list.map((x) => (hasBytes(x) ? sealFile(x.blob) : null)));
  const plain = { ...letter, media: list.map((x, i) => ({ ...mediaBody(x), ...(files[i] ? { len: files[i].size } : {}) })) };
  const sealed = await sealBody('letters/attach', plain);
  const json = new TextEncoder().encode(JSON.stringify(sealed));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, json.byteLength);
  const body = new Blob([len, json, ...files.filter(Boolean)], { type: 'application/octet-stream' });
  const up = () => new Promise((ok, no) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/api/letters/attach`);
    xhr.setRequestHeader('authorization', `Bearer ${bearer()}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let j = null;
      try { j = JSON.parse(xhr.responseText); } catch { /* не JSON */ }
      if (xhr.status < 300 && j) ok(j);
      else no(Object.assign(new Error(`api ${xhr.status}`), { status: xhr.status, code: j?.error, side: j?.side }));
    };
    xhr.onerror = () => no(new Error('net'));
    xhr.send(body);
  });
  // Пристрій відключили — ще раз із ключем
  const out = await retryAuth(up);
  return openDeep(out);
}
export function attachError(e) {
  if (e?.status === 429) return 'На сегодня лимит файлов исчерпан — попробуй завтра';
  if (e?.status === 413) return 'Слишком большой файл — каждый до 25 МБ, все вместе до 60 МБ';
  if (e?.status === 400 && e.code === 'media') return `В одно письмо — не больше ${MAX_ATT} вложений`;
  if (e?.status === 507) return 'Хранилище файлов заполнено — удали старые файлы из переписки или приложи ссылку';
  if (e?.status === 415) return 'Такой файл не подходит — нужна песня MP3 или M4A';
  if (e?.status) return `Сервер не принял (код ${e.status}${e.code ? `, ${e.code}` : ''}). Попробуй ещё раз`;
  return 'Нет связи — письмо с вложением не ушло. Попробуй ещё раз, когда появится интернет';
}

// ── Відкриття конверта: вкладення над текстом. Кидає помилку, якщо не завантажилось (конверт лишається запечатаним);
// стерте (місце в сховищі) — лише напис ──
async function bytesOf(id, t, f) {
  const res = await authFetch(`${API}/api/letters/${id}/file${f ? `?f=${f}` : ''}`);
  if (res.status === 404) return null;
  if (!res.ok) throw Object.assign(new Error(`api ${res.status}`), { status: res.status });
  const plain = await openBlob(await res.blob());
  return new Blob([plain], { type: t || 'application/octet-stream' });
}
const gone = () => ({ el: h('p', { class: 'ea-gone' }, attachLine({ gone: true })), stop: () => {} });
// Кілька вкладень — стовпчиком у тому порядку, як прикладали: фото, гифки, голос, пісні
export async function renderAttach(note, opts = {}) {
  const m = note.media;
  if (!m || m.gone) return gone();
  return renderList(note.id, m.k === 'multi' ? m.items : [m], opts);
}
// Список вкладень: уже покладені (байти з сервера за id рядка) і щойно прикладені (a.blob — ще в телефоні)
export async function renderList(id, list, opts = {}) {
  if (opts.split) return renderSplit(id, list, opts);
  const parts = await Promise.all(list.map((x) => renderOne(id, x, opts)));
  const stop = () => parts.forEach((x) => x.stop());
  // Перша пісня-файл — сама, плавно (посилання YouTube/Spotify так не вміють — там ▶ у застосунку)
  const autoplay = () => parts[list.findIndex((x) => x?.k === 'song')]?.fadeIn?.();
  if (parts.length === 1) return parts[0];
  return { el: h('div', { class: 'ea-multi' }, ...parts.map((x) => x.el)), stop, autoplay };
}
const pack = (els) => (!els.length ? null : els.length === 1 ? els[0] : h('div', { class: 'ea-multi' }, ...els));
// Як у листі (split): картинки (фото, гифки) — над текстом і одразу, щойно скачались; звук (голос, пісні) — під ним,
// догружається окремо: на його місці «догружается», потім програвач. Не догрузився — пише про це, картинки лишаються
async function renderSplit(id, list, opts) {
  const isSnd = (x) => SOUND.includes(x?.k);
  const pics = await Promise.all(list.filter((x) => !isSnd(x)).map((x) => renderOne(id, x, opts)));
  const sounds = list.filter(isSnd);
  let snd = [];
  let stopped = false;
  const holder = sounds.length ? h('div', { class: 'ea-sound-wait' }, h('p', { class: 'ea-wait' }, sounds.some((x) => x.k === 'song') ? '🎵 Песня догружается…' : '🎤 Догружается…')) : null;
  const ready = !sounds.length ? Promise.resolve([]) : Promise.all(sounds.map((x) => renderOne(id, x, opts))).then((p) => {
    snd = p;
    if (stopped) p.forEach((x) => x.stop());
    else holder.replaceChildren(pack(p.map((x) => x.el)));
    return p;
  }).catch(() => {
    holder.replaceChildren(h('p', { class: 'ea-gone' }, '🎵 Не догрузилось — нет связи. Открой письмо ещё раз позже'));
    return [];
  });
  return {
    el: pack(pics.map((x) => x.el)),
    sound: holder,
    stop: () => { stopped = true; pics.forEach((x) => x.stop()); snd.forEach((x) => x.stop()); },
    // Перша пісня-файл — сама, плавно, коли догрузилась і лист ще відкритий
    autoplay: () => ready.then((p) => { if (!stopped) p[sounds.findIndex((x) => x.k === 'song')]?.fadeIn?.(); }),
  };
}
const SOUND = ['voice', 'song', 'link'];
async function renderOne(id, a, opts) {
  if (!a || a.gone) return gone();
  if (a.k === 'gif') {
    const g = typeof a.gif === 'string' ? a.gif : a.gif?.url;
    const el = media(g, 'Гифка в письме', g);
    const free = a.cap && freeStyle(a.style);
    return {
      el: h('div', { class: 'ea-gif' }, gifOver(el, a.cap, a.style, a.stick) || gifFrame(el), !free && a.cap ? h('p', { class: 'ea-cap' }, a.cap) : null),
      stop: () => {},
    };
  }
  if (a.k === 'link') {
    const url = songLink(a.url);
    if (!url) return { el: h('p', { class: 'ea-gone' }, '🔗 Ссылка на песню не открылась'), stop: () => {} };
    // YouTube / YouTube Music — та сама картка, що в чаті: ▶ грає тут же, у листі; решта — відкриває застосунок
    if (ytOf(url)) return { el: h('div', { class: 'ea-yt' }, mediaCard(url)), stop: stopMedia };
    return {
      el: h('a', { class: 'ea-song-link', href: url, target: '_blank', rel: 'noopener noreferrer' },
        h('span', { class: 'ea-song-play', 'aria-hidden': 'true' }, '▶'),
        h('span', { class: 'ea-choice-text' }, h('b', {}, 'Песня для тебя'), h('small', {}, `Слушать в ${service(url)}`))),
      stop: () => {},
    };
  }
  const blob = a.blob || await bytesOf(id, a.t, a.f);
  if (!blob) return gone();
  if (a.k === 'photo') {
    const url = URL.createObjectURL(blob);
    return {
      // Полароїд по формі фото (ширина рамки — з пропорції знімка, --ar): нахил — свій у кожного листа; вузьке фото — з розмитими полями з самого себе
      el: h('figure', { class: `ea-photo is-t${[...`${id}${a.f || 0}`].reduce((n, c) => n + c.charCodeAt(0), 0) % 5}` },
        h('span', { class: 'ea-pic' }, h('img', { class: 'ea-pic-blur', src: url, alt: '', 'aria-hidden': 'true' }), h('img', { class: 'ea-pic-main', src: url, alt: 'Фото в письме', onload: (e) => { const i = e.currentTarget; i.closest('.ea-photo')?.style.setProperty('--ar', String(i.naturalWidth / i.naturalHeight || 1)); } })),
        a.cap ? h('figcaption', { class: 'ea-cap' }, a.cap) : null),
      stop: () => URL.revokeObjectURL(url),
    };
  }
  if (a.k === 'voice') return player(blob, '🎤 Голосовое письмо', a.d || 0, opts);
  // Песня: спершу «Песня для тебя», а коли прочитали тег — «Исполнитель — Название» з самого файла
  const p = player(blob, 'Песня для тебя', a.d || 0, { ...opts, disc: true });
  p.tagged = import('./songtag.js').then((m) => m.songTag(blob)).then((t) => {
    if (t?.title) {
      p.el.querySelector('.ea-player-title').textContent = t.title;
      p.el.querySelector('.ea-player-sub').textContent = t.artist;
    } else if (t?.artist) p.el.querySelector('.ea-player-sub').textContent = t.artist;
    return t ? (t.title && t.artist ? `${t.artist} — ${t.title}` : t.title || '') : '';
  }).catch(() => '');
  return p;
}
