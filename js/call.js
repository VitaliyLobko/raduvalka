// «📹 Видеозвонок» і «📞 Звонок» голосом: відео й голос ідуть між телефонами напряму (WebRTC), сервер лише передає опис
// зʼєднання, запечатаний секретом пари (seal.js), і будить другого push-ом. Напряму не вийшло (суворий мобільний
// інтернет) — через ретранслятор Cloudflare, коли його ключ заданий у воркері. Опис зʼєднання — один обмін: чекаємо,
// поки телефон збере свої адреси (кілька секунд), і відсилаємо все разом. Зв'язок обірвався (інша мережа) — той, хто
// дзвонив, збирає адреси наново й обмінюється ще раз; розмова триває
import { DATA, who } from './data.js';
import { get, send, getKey, isTestKey } from './api.js';
import { h, toast, cap, reduceMotion, VIDEO_ICON, PHONE_ICON } from './ui.js';
import { ringtone } from './sound.js';

// Стільки дзвонить, потім «не отвечает» (сервер тримає той самий строк)
const RING_MS = 45e3;
const GATHER_MS = 4000;
const RELAY_GATHER_MS = 9000;
// Сервер тримає дзвінок ще стільки після RING_MS: «Ответить» в останню секунду встигає
const RING_GRACE_MS = 10e3;
// Відповіли, а зображення так і нема — не зʼєдналися
const CONNECT_MS = 25e3;
// Ще не зʼєднались і зв'язок пропав — стільки чекаємо
const LOST_MS = 15e3;
// Посеред розмови: стільки пробуємо переподключитись, потім «Связь оборвалась»
const RECONNECT_MS = 40e3;
// Перша спроба переподключення — трохи згодом (коротке «прерывается» часто минає саме), далі — кожні 10 с
const RESTART_FIRST_MS = 2500;
const RESTART_EVERY_MS = 10e3;
// «Я тут» серверу: без нього завислий дзвінок закриється сам
const BEAT_MS = 20e3;
// Стільки розмови без дотиків — і кнопки ховаються, на екрані лише обличчя
const CALM_MS = 4000;
const SEEN = 'radovalka:call-seen';
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const VIDEO = (facing) => ({ facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } });
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];

// Значки кнопок: лінія 2 px, колір — від кнопки; вимкнене — той самий значок, перекреслений
const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const MIC = '<rect x="9" y="2.8" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>';
const CAM = '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.4 21 7.2v9.6l-5.5-3.2z"/>';
const SLASH = '<path d="M3.5 3.5 20.5 20.5"/>';
const ICONS = {
  mic: svg(MIC),
  micOff: svg(MIC + SLASH),
  cam: svg(CAM),
  camOff: svg(CAM + SLASH),
  flip: svg('<path d="M20 11.5A8 8 0 0 0 6.3 6.3L4 8.6M4 4v4.6h4.6M4 12.5a8 8 0 0 0 13.7 5.2L20 15.4M20 20v-4.6h-4.6"/>'),
  mask: svg('<path d="M4.5 13.5a7.5 7.5 0 0 0 15 0V4.5l-4.2 3.4a7.6 7.6 0 0 0-6.6 0L4.5 4.5z"/><path d="M9.3 13h.01M14.7 13h.01M10.5 16.2q1.5 1 3 0"/>'),
  noMask: svg('<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/>'),
  phone: PHONE_ICON,
};

let cur = null;

const gum = (c) => navigator.mediaDevices.getUserMedia(c);
const seenId = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const markSeen = (id) => { try { localStorage.setItem(SEEN, String(id)); } catch { /* приватне вікно */ } };
const ready = () => DATA.side && !document.body.classList.contains('is-booting') && !document.querySelector('.lock, .welcome, .pin-lock');
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const kindWord = (c) => (c.voice ? 'Звонок' : 'Видеозвонок');
const glyph = (c) => (c.voice ? '📞' : '📹');

// ── Екран: на весь телефон, відео другого — фоном, своє — віконцем у куті; без відео в другого — коло з іменем
function screen(c) {
  const partner = cap(who().partner);
  const remote = h('video', { class: 'call-remote', autoplay: true, playsinline: true });
  const self = h('video', { class: 'call-self is-front', autoplay: true, playsinline: true, hidden: true });
  self.muted = true;
  const status = h('p', { class: 'call-status', 'aria-live': 'polite' });
  const btn = (cls, icon, label, onclick) => h('button', { type: 'button', class: `call-btn ${cls}`, 'aria-label': label, onclick },
    h('span', { class: 'call-btn-ic', 'aria-hidden': 'true', html: icon }), h('span', { class: 'call-btn-label' }, label));
  const mic = btn('call-mic', ICONS.mic, 'Микрофон', () => toggleMic(c));
  const cam = btn('call-cam', ICONS.cam, 'Камера', () => toggleCam(c));
  const flip = btn('call-flip', ICONS.flip, 'Повернуть', () => flipCamera(c));
  const mask = btn('call-mask', ICONS.mask, 'Маски', () => toggleMasks(c));
  mask.setAttribute('aria-expanded', 'false');
  const masks = h('div', { class: 'call-masks', role: 'group', 'aria-label': 'Маски', hidden: true });
  const maskNote = h('p', { class: 'call-mask-note', 'aria-live': 'polite' });
  const hang = btn('call-end', ICONS.phone, 'Завершить', () => end(c, c.answered ? 'hangup' : (c.role === 'callee' ? 'decline' : 'cancel'), 'Звонок завершён'));
  const yes = btn('call-accept', ICONS.phone, 'Ответить', () => accept(c));
  const no = btn('call-end', ICONS.phone, 'Отклонить', () => decline(c));
  const ringIc = h('span', { class: 'call-ring-ic', 'aria-hidden': 'true', html: c.voice ? PHONE_ICON : VIDEO_ICON });
  const ringText = h('p', { class: 'call-ring-text' }, c.voice ? 'Звонок голосом' : 'Видеозвонок');
  const ring = h('div', { class: 'call-ring' }, ringIc, h('p', { class: 'call-ring-who' }, partner), ringText);
  // Маски поки що лише в нього (і в тестовій парі — обом): перевіряє на своєму телефоні, потім — обом
  const talk = h('div', { class: 'call-acts is-talk' }, mic, cam, ...(DATA.side === 'vin' || isTestKey(getKey()) ? [mask] : []), flip, hang);
  const el = h('div', { class: 'call', role: 'dialog', 'aria-label': kindWord(c) },
    // «Назад» на телефоні дзвінок не кладе — лише кнопка «Завершить»
    h('button', { type: 'button', class: 'sheet-close visually-hidden', tabindex: '-1', 'aria-hidden': 'true', onclick: () => {} }),
    remote, self,
    h('div', { class: 'call-top' }, h('p', { class: 'call-who' }, partner), status, maskNote),
    ring, masks, talk,
    h('div', { class: 'call-acts is-incoming' }, no, yes));
  // Тап по екрану — сховані кнопки повертаються (або ховаються одразу); натиснули кнопку — відлік наново
  el.addEventListener('click', (e) => {
    if (e.target.closest('button') || el.dataset.mode !== 'live') return;
    if (el.classList.contains('is-calm')) settle(c);
    else if (canCalm(c)) el.classList.add('is-calm');
  });
  talk.addEventListener('pointerdown', () => settle(c));
  masks.addEventListener('pointerdown', () => settle(c));
  // Своє віконце в розмові: тап — велике / маленьке, тягнути — у будь-який кут (прилипає до найближчого)
  self.addEventListener('click', (e) => { if (el.dataset.mode === 'live') e.stopPropagation(); });
  dragSelf(c, self, el);
  // Клас, не data-voice: data-voice — поля з кнопкою диктовки (voice.js загорнув би весь екран)
  if (c.voice) el.classList.add('is-voice');
  document.body.append(el);
  // Під екраном дзвінка застосунок не малюємо: сезонний фон і анімації даремно їли б батарею
  document.body.classList.add('is-calling');
  return { el, remote, self, status, mic, cam, flip, mask, masks, maskNote, ringIc, ringText };
}

// ── Своє віконце: кут, у якому воно стоїть, памʼятаємо між дзвінками ('rt' — праворуч угорі, 'lb' — ліворуч унизу…)
const CORNER = 'radovalka:self-corner';
const SELF_M = 14;
// Нижні кути — над кнопками розмови
const SELF_BOTTOM = 124;
const corner = () => { try { return localStorage.getItem(CORNER) || 'rt'; } catch { return 'rt'; } };

function placeSelf(c) {
  const { self, el } = c.ui;
  if (el.dataset.mode !== 'live') return;
  const big = el.classList.contains('is-self-big');
  const w = big ? 168 : 92;
  const hh = big ? 224 : 124;
  const k = corner();
  self.style.right = 'auto';
  self.style.left = `${k[0] === 'l' ? SELF_M : innerWidth - w - SELF_M}px`;
  self.style.top = `${k[1] === 't' ? SELF_M : innerHeight - hh - SELF_BOTTOM}px`;
  el.dataset.corner = k;
}

function dragSelf(c, self, el) {
  let at = null;
  self.addEventListener('pointerdown', (e) => {
    if (el.dataset.mode !== 'live') return;
    const r = self.getBoundingClientRect();
    at = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false };
    try { self.setPointerCapture(e.pointerId); } catch { /* палець уже відпустили */ }
    settle(c);
  });
  self.addEventListener('pointermove', (e) => {
    if (!at) return;
    const dx = e.clientX - at.x;
    const dy = e.clientY - at.y;
    if (!at.moved && Math.hypot(dx, dy) < 8) return;
    at.moved = true;
    self.classList.add('is-dragging');
    self.style.right = 'auto';
    self.style.left = `${at.l + dx}px`;
    self.style.top = `${at.t + dy}px`;
  });
  const up = () => {
    if (!at) return;
    const { moved } = at;
    at = null;
    self.classList.remove('is-dragging');
    if (moved) {
      const r = self.getBoundingClientRect();
      const k = (r.left + r.width / 2 < innerWidth / 2 ? 'l' : 'r') + (r.top + r.height / 2 < innerHeight / 2 ? 't' : 'b');
      try { localStorage.setItem(CORNER, k); } catch { /* приватне вікно */ }
    } else el.classList.toggle('is-self-big');
    placeSelf(c);
    settle(c);
  };
  self.addEventListener('pointerup', up);
  self.addEventListener('pointercancel', up);
}
addEventListener('resize', () => { if (cur && !cur.ended) placeSelf(cur); });

function setStatus(c, text) { if (c.ui) c.ui.status.textContent = text; }
function mode(c, m) { c.ui.el.dataset.mode = m; }

function later(c, fn, ms) { const t = setTimeout(fn, ms); c.timers.push(t); return t; }
function every(c, fn, ms) { const t = setInterval(fn, ms); c.timers.push(t); return t; }
function clearAll(c) { c.timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); c.timers = []; }

// Кнопки ховаються лише в розмові з відео другого і коли зв'язок у порядку
const canCalm = (c) => c.liveAt && !c.downAt && !c.ended && c.ui.el.dataset.novideo !== '1' && !c.ui.el.classList.contains('is-masking');
function settle(c) {
  clearTimeout(c.calmTimer);
  c.ui.el.classList.remove('is-calm');
  if (canCalm(c)) c.calmTimer = later(c, () => { if (canCalm(c)) c.ui.el.classList.add('is-calm'); }, CALM_MS);
}

function make(role, id = 0, voice = false) {
  const c = { role, id, voice, timers: [], answered: false, liveAt: 0, ended: false, stream: null, pc: null, dc: null, facing: 'user', lock: null,
    remoteStream: new MediaStream(), n: 0, handled: 0 };
  cur = c;
  c.ui = screen(c);
  // Перевірка (radovalka:call-debug=1): тест бачить дзвінок і може запустити переподключення посеред розмови
  try {
    if (localStorage.getItem('radovalka:call-debug') === '1') {
      window.radovalkaCall = { c, restart: () => { c.downAt = Date.now(); restart(c); } };
    }
  } catch { /* приватне вікно */ }
  if (!voice) keepAwake(c);
  return c;
}

// Екран не гасне, поки видно відео; голосовий дзвінок — як звичайний телефонний, екран може згаснути
function keepAwake(c) {
  if (c.lock || c.ended || document.visibilityState !== 'visible') return;
  navigator.wakeLock?.request('screen').then((l) => {
    if (c.ended) { l.release().catch(() => {}); return; }
    c.lock = l;
    l.addEventListener('release', () => { if (c.lock === l) c.lock = null; });
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (cur && !cur.ended && document.visibilityState === 'visible' && (!cur.voice || cur.stream?.getVideoTracks().length)) keepAwake(cur);
  if (cur && !cur.ended && cur.masker) syncVideo(cur);
});

// ── Камера й мікрофон: голосовий — лише мікрофон; камери нема чи не дозволили — теж лише голос
async function media(c) {
  if (c.voice) c.stream = await gum({ audio: AUDIO });
  else {
    try {
      c.stream = await gum({ audio: AUDIO, video: VIDEO('user') });
    } catch {
      c.stream = await gum({ audio: AUDIO });
    }
  }
  showSelf(c);
}

function showSelf(c) {
  const v = c.stream?.getVideoTracks()[0];
  const on = !!v && v.enabled;
  c.ui.self.hidden = !on;
  c.ui.flip.disabled = !v;
  c.ui.cam.setAttribute('aria-pressed', String(!on));
  c.ui.cam.querySelector('.call-btn-ic').innerHTML = on ? ICONS.cam : ICONS.camOff;
  c.ui.mask.disabled = !on;
  if (!on) closeMasks(c);
  syncVideo(c);
}

// Єдине місце, що вирішує, яка картинка йде другому і що в моєму віконці: з маскою — полотно з маскою, інакше камера
// як є. Камера вимкнена чи застосунок згорнуто (полотно тоді не малюється й застигло б) — теж камера як є
function syncVideo(c) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v) return;
  const masked = !!(c.masker?.key && v.enabled && v.readyState === 'live' && document.visibilityState === 'visible');
  const out = masked ? c.masker.track : v;
  const sender = videoTransceiver(c)?.sender;
  if (sender && sender.track !== out) sender.replaceTrack(out).catch(() => {});
  const view = masked ? c.masker.view : c.stream;
  if (c.ui.self.srcObject !== view) { c.ui.self.srcObject = view; c.ui.self.play?.().catch(() => {}); }
}

// ── Маски: «Маски» відкриває рядок вибору; модуль і рушій вантажаться лише тепер
function closeMasks(c) {
  c.ui.el.classList.remove('is-masking');
  c.ui.masks.hidden = true;
  c.ui.mask.setAttribute('aria-expanded', 'false');
}

async function toggleMasks(c) {
  const { el, masks, mask } = c.ui;
  if (el.classList.contains('is-masking')) { closeMasks(c); settle(c); return; }
  el.classList.add('is-masking');
  masks.hidden = false;
  mask.setAttribute('aria-expanded', 'true');
  settle(c);
  if (masks.childElementCount) return;
  let mod;
  try { mod = await import('./masks.js'); } catch { closeMasks(c); toast('Маски не открылись — проверь связь'); return; }
  if (c.ended || masks.childElementCount) return;
  const chip = (key, label, icon) => h('button', { type: 'button', class: 'call-mask-chip', 'data-mask': key, 'aria-label': label, 'aria-pressed': 'false', onclick: () => pickMask(c, mod, key) }, icon);
  masks.append(
    chip('', 'Без маски', h('span', { class: 'call-mask-none', 'aria-hidden': 'true', html: ICONS.noMask })),
    ...mod.MASKS.filter((m) => m.side === DATA.side).map((m) => chip(m.k, m.name, h('img', { src: mod.artUrl(m.icon), alt: '', draggable: 'false' }))));
  markMasks(c);
}

function markMasks(c) {
  c.ui.masks.querySelectorAll('.call-mask-chip').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mask || null) === (c.maskKey || null))));
  c.ui.mask.classList.toggle('is-on', !!c.maskKey);
}

const setMaskNote = (c, text) => { if (c.ui.maskNote.textContent !== text) c.ui.maskNote.textContent = text; };

async function pickMask(c, mod, key) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v || c.ended) return;
  c.maskKey = key || null;
  markMasks(c);
  if (!key) {
    c.masker?.stop();
    c.masker = null;
    setMaskNote(c, '');
    syncVideo(c);
    return;
  }
  if (!c.masker) {
    c.masker = mod.masker(v, c.ui.el);
    c.masker.onFace = (seen) => {
      const now = Date.now();
      if (seen) c.faceAt = now;
      setMaskNote(c, now - Math.max(c.faceAt || 0, c.maskAt || 0) > 2000 ? 'Лицо не видно — посмотри в камеру' : '');
    };
  }
  const mk = c.masker;
  c.maskAt = Date.now();
  const first = !mod.loaded?.();
  setMaskNote(c, first ? 'Загружаем маски — один раз…' : '');
  // Поки вантажиться — обрана маска на кнопці крутиться: видно, що натискання дійшло
  const chip = c.ui.masks.querySelector(`.call-mask-chip[data-mask="${key}"]`);
  chip?.classList.add('is-loading');
  try {
    await mk.set(key, (p) => setMaskNote(c, `Загружаем маски — один раз… ${Math.round(p * 100)}%`));
  } catch {
    chip?.classList.remove('is-loading');
    if (c.masker === mk) { mk.stop(); c.masker = null; }
    c.maskKey = null;
    markMasks(c);
    setMaskNote(c, '');
    syncVideo(c);
    toast('Маски не загрузились — проверь связь');
    return;
  }
  chip?.classList.remove('is-loading');
  if (c.masker !== mk || c.maskKey !== key || c.ended) return;
  c.maskAt = Date.now();
  setMaskNote(c, '');
  syncVideo(c);
}

async function iceServers() {
  try {
    const { iceServers: list } = await get('call/ice');
    return Array.isArray(list) && list.length ? list : STUN;
  } catch { return STUN; }
}

// Відео-«слот» у зʼєднанні є завжди, навіть без камери: увімкнув камеру посеред розмови — картинка просто пішла,
// без нового обміну описом
const videoTransceiver = (c) => c.pc?.getTransceivers().find((t) => (t.receiver.track?.kind === 'video') && !t.stopped);

async function peer(c) {
  const ice = await iceServers();
  c.relay = ice.some((s) => [].concat(s.urls || []).some((u) => /^turns?:/.test(u)));
  // radovalka:call-relay=1 (перевірка) — лише через ретранслятор, ніби напряму телефони не бачать одне одного
  let relayOnly = false;
  try { relayOnly = c.relay && localStorage.getItem('radovalka:call-relay') === '1'; } catch { /* приватне вікно */ }
  const pc = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: relayOnly ? 'relay' : 'all', bundlePolicy: 'max-bundle' });
  c.pc = pc;
  c.stream.getTracks().forEach((t) => pc.addTrack(t, c.stream));
  // Звук і відео другого — в один потік (доріжка, додана без потоку, інакше лишилась би без звуку)
  pc.ontrack = (e) => {
    if (!c.remoteStream.getTracks().includes(e.track)) c.remoteStream.addTrack(e.track);
    if (c.ui.remote.srcObject !== c.remoteStream) c.ui.remote.srcObject = c.remoteStream;
    c.ui.remote.play?.().catch(() => {});
  };
  pc.onconnectionstatechange = () => onState(c);
  pc.ondatachannel = (e) => wire(c, e.channel);
  return pc;
}

// Усі свої адреси зібрано (або минув строк) — далі опис зʼєднання вже повний. З ретранслятором чекаємо його адресу
// довше: саме вона рятує на суворому мобільному інтернеті, а приходить останньою. again — збір наново (переподключення):
// старе «зібрано» не рахується
function gathered(c, again = false) {
  const { pc } = c;
  if (!again && pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    let soon = 0;
    const done = () => {
      clearTimeout(t);
      clearTimeout(soon);
      pc.removeEventListener('icegatheringstatechange', check);
      pc.removeEventListener('icecandidate', onCand);
      res();
    };
    const check = () => { if (pc.iceGatheringState === 'complete') done(); };
    const onCand = (e) => { if (/ typ relay/.test(e.candidate?.candidate || '') && !soon) soon = setTimeout(done, 600); };
    const t = setTimeout(done, c.relay ? RELAY_GATHER_MS : GATHER_MS);
    pc.addEventListener('icegatheringstatechange', check);
    pc.addEventListener('icecandidate', onCand);
  });
}

// Сповіщення «звонит» у шторці телефона — геть, щойно відповіли, відхилили чи дзвінок скінчився
function closeRingNote() {
  navigator.serviceWorker?.ready.then((r) => r.getNotifications({ tag: 'call' }))
    .then((list) => list.forEach((n) => n.close())).catch(() => {});
}

// Канал керування між телефонами: «поклав трубку», «вимкнув / увімкнув камеру»
function wire(c, dc) {
  c.dc = dc;
  dc.onmessage = (e) => {
    let m = {};
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.bye) end(c, null, 'Звонок завершён', { quiet: true });
    if ('cam' in m) { c.remoteKnown = true; remoteCam(c, m); }
  };
  // Щойно канал відкрився — сказати другому, чи є в мене відео (нема — в нього замість чорного екрана коло з іменем)
  const hello = () => tell(c, camState(c));
  if (dc.readyState === 'open') hello();
  else dc.addEventListener('open', hello);
}
const camState = (c) => {
  const v = c.stream?.getVideoTracks()[0];
  return v ? { cam: v.enabled } : { cam: false, none: true };
};
const tell = (c, m) => { try { if (c.dc?.readyState === 'open') c.dc.send(JSON.stringify(m)); } catch { /* канал закрито */ } };

function remoteCam(c, m) {
  const { el, ringText, ringIc } = c.ui;
  if (m.cam) delete el.dataset.novideo;
  else el.dataset.novideo = '1';
  ringIc.innerHTML = m.cam || c.voice ? (c.voice ? PHONE_ICON : VIDEO_ICON) : ICONS.camOff;
  ringText.textContent = m.cam ? '' : c.voice && m.none ? 'Звонок голосом' : m.none ? 'Только звук — камеры нет' : 'Камера выключена';
  if (m.cam) keepAwake(c);
  settle(c);
}

function onState(c) {
  if (c.ended || !c.pc) return;
  const st = c.pc.connectionState;
  if (st === 'connected') {
    clearTimeout(c.lostTimer);
    clearTimeout(c.retryTimer);
    if (!c.liveAt) {
      c.liveAt = Date.now();
      clearTimeout(c.connectTimer);
      mode(c, 'live');
      placeSelf(c);
      // Голосовий: поки другий не сказав про камеру — одразу коло з іменем, а не чорний екран
      if (c.voice && !c.ui.el.dataset.novideo && !c.remoteKnown) remoteCam(c, { cam: false, none: true });
      navigator.vibrate?.(40);
      setStatus(c, clock(0));
      every(c, () => { if (!c.downAt) setStatus(c, clock(Date.now() - c.liveAt)); }, 1000);
      every(c, () => send('call/beat', 'POST', { id: c.id }).catch(() => {}), BEAT_MS);
    } else {
      setStatus(c, clock(Date.now() - c.liveAt));
      if (c.downAt) { c.downAt = 0; watch(c, 4000); navigator.vibrate?.(40); }
    }
    c.downAt = 0;
    settle(c);
  } else if (st === 'disconnected' || st === 'failed') {
    if (!c.liveAt) {
      // Ще не зʼєднались: «failed» — одразу кінець, «disconnected» — трохи чекаємо
      if (st === 'failed') { end(c, 'fail', 'Не получилось соединиться'); return; }
      clearTimeout(c.lostTimer);
      c.lostTimer = later(c, () => end(c, 'fail', 'Не получилось соединиться'), LOST_MS);
      return;
    }
    if (!c.downAt) {
      c.downAt = Date.now();
      setStatus(c, 'Связь прерывается… переподключаем');
      settle(c);
      c.lostTimer = later(c, () => end(c, 'lost', 'Связь оборвалась'), RECONNECT_MS);
      watch(c, 2000);
    }
    // Новий обмін починає той, хто дзвонив, — щоб обидва не почали одночасно
    if (c.role === 'caller') restartSoon(c, st === 'failed' ? 0 : RESTART_FIRST_MS);
  }
}

function restartSoon(c, ms) {
  if (c.retryTimer && ms) return;
  clearTimeout(c.retryTimer);
  c.retryTimer = later(c, () => { c.retryTimer = 0; restart(c); }, ms);
}

// Переподключення (той, хто дзвонив): адреси наново → новий опис → сервер; відповідь забере watch
async function restart(c) {
  if (c.ended || !c.downAt || c.restarting) return;
  c.restarting = true;
  c.n += 1;
  const n = c.n;
  try {
    const { pc } = c;
    if (pc.signalingState !== 'stable') await pc.setLocalDescription({ type: 'rollback' });
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: true }));
    await gathered(c, true);
    if (!c.ended && c.downAt && c.n === n) await send('call/restart', 'POST', { id: c.id, n, offer: JSON.stringify(pc.localDescription) });
  } catch { /* мережі ще нема — наступна спроба */ }
  c.restarting = false;
  if (!c.ended && c.downAt) restartSoon(c, RESTART_EVERY_MS);
}

// Той, кому дзвонили: прийшов новий опис — відповідаємо на нього
async function reanswer(c, ro) {
  c.handled = ro.n;
  try {
    await c.pc.setRemoteDescription(JSON.parse(ro.sdp));
    await c.pc.setLocalDescription(await c.pc.createAnswer());
    await gathered(c, true);
    const r = await send('call/reanswer', 'POST', { id: c.id, n: ro.n, answer: JSON.stringify(c.pc.localDescription) });
    if (!r?.ok) c.handled = ro.n - 1;
    else if (c.pc.connectionState === 'connected') onState(c);
  } catch { c.handled = ro.n - 1; }
}

// Сервер каже, що дзвінок уже не той (поклали, відхилили, закінчився строк), або приніс новий опис зʼєднання
function watch(c, ms) {
  clearInterval(c.watcher);
  c.watcher = every(c, async () => {
    if (c.ended || c.busy) return;
    c.busy = true;
    try {
      const { call } = await get('call');
      if (c.ended) return;
      if (!call || call.id !== c.id || call.state === 'end') {
        const declined = call?.id === c.id && call.reason === 'decline';
        end(c, null, declined ? `${cap(who().partner)} не может ответить` : 'Звонок завершён', { quiet: true });
        return;
      }
      if (c.role === 'caller' && call.state === 'live' && call.answer && !c.answered) await gotAnswer(c, call.answer);
      if (c.role === 'caller' && call.reanswer?.n === c.n && c.applied !== c.n && c.pc?.signalingState === 'have-local-offer') {
        c.applied = c.n;
        await c.pc.setRemoteDescription(JSON.parse(call.reanswer.sdp)).catch(() => { c.applied = 0; });
        // Зʼєднання й не встигло впасти до «failed» — стан не зміниться, тож «відновилось» кажемо самі
        if (c.pc.connectionState === 'connected') onState(c);
      }
      if (c.role === 'callee' && c.answered && call.reoffer?.n > c.handled) await reanswer(c, call.reoffer);
    } catch { /* нема зв'язку — наступного разу */ } finally { c.busy = false; }
  }, ms);
}

// ── Дзвоню я: voice — голосом, без камери (її можна ввімкнути вже в розмові)
export async function startCall({ voice = false } = {}) {
  if (cur) return;
  if (!ready()) return;
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) { toast('Этот браузер не умеет звонить'); return; }
  const c = make('caller', 0, voice);
  mode(c, 'call');
  setStatus(c, voice ? 'Включаем микрофон…' : 'Включаем камеру…');
  try { await media(c); } catch { end(c, null, noAccess(c)); return; }
  if (c.ended) return;
  try {
    const pc = await peer(c);
    wire(c, pc.createDataChannel('ctl'));
    if (!c.stream.getVideoTracks().length) pc.addTransceiver('video', { direction: 'sendrecv' });
    await pc.setLocalDescription(await pc.createOffer());
    setStatus(c, 'Звоним…');
    await gathered(c);
  } catch { end(c, null, 'Не получилось начать звонок'); return; }
  if (c.ended) return;
  let r;
  try {
    r = await send('call', 'POST', { offer: JSON.stringify(c.pc.localDescription), audio: voice });
  } catch { end(c, null, 'Звонок не ушёл — нет связи'); return; }
  // Подзвонили одночасно — його дзвінок уже чекає: не дзвонимо, а відповідаємо
  if (r.incoming) {
    c.pc.close();
    c.pc = null;
    c.role = 'callee';
    c.id = r.incoming.id;
    accept(c);
    return;
  }
  if (r.busy || !r.call) { end(c, null, 'Сейчас не получается — попробуй ещё раз'); return; }
  c.id = r.call.id;
  if (c.ended) { send('call/end', 'POST', { id: c.id, reason: 'cancel' }).catch(() => {}); return; }
  const partner = who().partner;
  setStatus(c, r.reaches ? 'Звоним…' : `Звоним… Уведомления у ${partner === 'она' ? 'неё' : 'него'} выключены — услышит, если Радовалка открыта`);
  watch(c, 1000);
  later(c, () => { if (!c.answered) end(c, 'timeout', `${cap(partner)} не отвечает`); }, RING_MS + RING_GRACE_MS);
}

const noAccess = (c) => (c.voice ? 'Нет доступа к микрофону — разреши его в настройках браузера'
  : 'Нет доступа к камере и микрофону — разреши их в настройках браузера');

async function gotAnswer(c, answer) {
  c.answered = true;
  setStatus(c, 'Соединяем…');
  try {
    await c.pc.setRemoteDescription(JSON.parse(answer));
  } catch { end(c, 'fail', 'Не получилось соединиться'); return; }
  watch(c, 4000);
  c.connectTimer = later(c, () => { if (!c.liveAt) end(c, 'fail', 'Не получилось соединиться'); }, CONNECT_MS);
}

// ── Дзвонять мені: pulse / boot / тап по сповіщенню приносять { id, at, audio }
export function incoming(ring) {
  if (!ring?.id || cur || !ready()) return;
  if (ring.id <= seenId()) return;
  if (!window.RTCPeerConnection) return;
  const c = make('callee', ring.id, !!ring.audio);
  markSeen(ring.id);
  mode(c, 'incoming');
  ringing(c);
  watch(c, 1500);
  later(c, () => { if (!c.answered) end(c, null, `Пропущенный ${c.voice ? 'звонок' : 'видеозвонок'}`, { quiet: true }); }, RING_MS + RING_GRACE_MS);
}

// Відкрили тапом по сповіщенню «звонит» — дзвінок, якщо він ще дзвонить
export async function checkIncoming() {
  try {
    const { call } = await get('call');
    if (call?.state === 'ring' && call.by !== DATA.side) incoming({ id: call.id, at: call.at, audio: call.audio });
    else if (call?.id && call.id > seenId()) toast('Звонок уже закончился');
  } catch { /* нема зв'язку */ }
}

// Дзвонить: вібрація й моя мелодія дзвінка (обрана в «Звуках») по колу, поки не відповіли
function ringing(c) {
  const once = () => { if (c.answered || c.ended) return; navigator.vibrate?.([400, 200, 400]); ringtone(); };
  once();
  c.ringTimer = every(c, once, 2600);
}
function stopRinging(c) { clearInterval(c.ringTimer); navigator.vibrate?.(0); }

async function accept(c) {
  if (c.answered || c.accepting) return;
  c.accepting = true;
  closeRingNote();
  stopRinging(c);
  mode(c, 'call');
  setStatus(c, c.voice ? 'Включаем микрофон…' : 'Включаем камеру…');
  if (!c.stream) {
    try { await media(c); } catch { decline(c, noAccess(c)); return; }
  }
  if (c.ended) return;
  let call;
  try { ({ call } = await get('call')); } catch { end(c, null, 'Нет связи'); return; }
  if (c.ended) return;
  if (!call || call.id !== c.id || call.state !== 'ring' || !call.offer) { end(c, null, 'Звонок уже закончился', { quiet: true }); return; }
  let offer;
  try { offer = JSON.parse(call.offer); } catch { end(c, 'fail', 'Звонок не открылся — открой Радовалку по полной ссылке'); return; }
  try {
    const pc = await peer(c);
    await pc.setRemoteDescription(offer);
    // Без своєї камери — відео-«слот» усе одно на відправку: увімкну камеру пізніше, і картинка піде
    if (!c.stream.getVideoTracks().length) { const tr = videoTransceiver(c); if (tr) tr.direction = 'sendrecv'; }
    await pc.setLocalDescription(await pc.createAnswer());
    setStatus(c, 'Соединяем…');
    await gathered(c);
  } catch { end(c, 'fail', 'Не получилось соединиться'); return; }
  if (c.ended) return;
  let r;
  try { r = await send('call/answer', 'POST', { id: c.id, answer: JSON.stringify(c.pc.localDescription) }); } catch { end(c, 'fail', 'Ответ не ушёл — нет связи'); return; }
  if (r.late) { end(c, null, 'Звонок уже закончился', { quiet: true }); return; }
  c.answered = true;
  watch(c, 4000);
  c.connectTimer = later(c, () => { if (!c.liveAt) end(c, 'fail', 'Не получилось соединиться'); }, CONNECT_MS);
}

function decline(c, text = '') {
  stopRinging(c);
  end(c, 'decline', text);
}

// ── Мікрофон і камера: вимкнути, не кладучи трубку
function toggleMic(c) {
  const tracks = c.stream?.getAudioTracks();
  if (!tracks?.length) return;
  const on = !tracks[0].enabled;
  tracks.forEach((t) => { t.enabled = on; });
  c.ui.mic.setAttribute('aria-pressed', String(!on));
  c.ui.mic.querySelector('.call-btn-ic').innerHTML = on ? ICONS.mic : ICONS.micOff;
}

async function toggleCam(c) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v) { await addCamera(c); return; }
  v.enabled = !v.enabled;
  showSelf(c);
  tell(c, { cam: v.enabled });
}

// Камери ще нема (голосовий дзвінок чи камера не дала себе ввімкнути на старті) — вмикаємо зараз
async function addCamera(c) {
  if (c.camBusy || !c.pc) return;
  c.camBusy = true;
  try {
    const [track] = (await gum({ video: VIDEO(c.facing) })).getVideoTracks();
    if (c.ended) { track.stop(); return; }
    await videoTransceiver(c)?.sender.replaceTrack(track);
    c.stream.addTrack(track);
    showSelf(c);
    tell(c, { cam: true });
    keepAwake(c);
  } catch { toast('Камера не включилась'); } finally { c.camBusy = false; }
}

async function flipCamera(c) {
  const old = c.stream?.getVideoTracks()[0];
  if (!old || c.flipping) return;
  c.flipping = true;
  const facing = c.facing === 'user' ? 'environment' : 'user';
  const enabled = old.enabled;
  const sender = videoTransceiver(c)?.sender;
  // Android дає лише одну камеру за раз — стару спершу відпускаємо
  old.stop();
  const swap = async (mode2) => {
    const [track] = (await gum({ video: VIDEO(mode2) })).getVideoTracks();
    track.enabled = enabled;
    // З маскою нова камера йде в полотно, другому — далі полотно
    c.masker?.source(track);
    if (!c.masker?.key) await sender?.replaceTrack(track);
    c.stream.removeTrack(old);
    c.stream.addTrack(track);
    if (!c.masker?.key) c.ui.self.srcObject = c.stream;
    c.ui.self.classList.toggle('is-front', mode2 === 'user');
    c.facing = mode2;
    syncVideo(c);
  };
  try { await swap(facing); } catch {
    toast('Другая камера не включилась');
    try { await swap(c.facing); } catch { c.stream.removeTrack(old); showSelf(c); tell(c, { cam: false }); }
  }
  c.flipping = false;
}

// ── Кінець: reason — що сказати серверу (null — не кажемо: вже знає), text — що показати
function end(c, reason, text, { quiet = false, keepalive = false } = {}) {
  if (c.ended) return;
  c.ended = true;
  stopRinging(c);
  clearAll(c);
  clearTimeout(c.lostTimer);
  if (c.role === 'callee') closeRingNote();
  const bye = reason === 'hangup' || reason === 'cancel';
  if (bye) tell(c, { bye: 1 });
  // Рядок у чаті зʼявляється, коли сервер його записав
  const marked = () => document.dispatchEvent(new CustomEvent('radovalka:marked'));
  // Обірвалось — скільки проговорили до обриву (сервер сам знає лише останнє «я тут»)
  const dur = reason === 'lost' && c.liveAt ? Math.round(((c.downAt || Date.now()) - c.liveAt) / 1000) : undefined;
  if (reason && c.id) send('call/end', 'POST', { id: c.id, reason, dur }, { keepalive }).then(marked, () => {});
  else setTimeout(marked, 1500);
  if (c.id) markSeen(c.id);
  c.masker?.stop();
  c.stream?.getTracks().forEach((t) => t.stop());
  // «Поклав трубку» має встигнути вийти каналом, перш ніж зʼєднання закриється
  const { pc } = c;
  setTimeout(() => { try { pc?.close(); } catch { /* уже закрито */ } }, bye && !keepalive ? 300 : 0);
  c.lock?.release?.().catch?.(() => {});
  const { el } = c.ui;
  el.classList.remove('is-calm');
  if (text) setStatus(c, text);
  mode(c, 'ended');
  if (!quiet && reason !== 'decline') navigator.vibrate?.(60);
  const gone = () => { el.remove(); if (cur === c) cur = null; if (!document.querySelector('.call')) document.body.classList.remove('is-calling'); };
  if (reduceMotion || !text) gone();
  else { el.classList.add('is-leaving'); setTimeout(gone, 1400); }
  if (text && !c.liveAt) toast(`${glyph(c)} ${text}`);
}

// Закрили вкладку посеред дзвінка — сервер закриє сам (beat), але спершу пробуємо сказати
addEventListener('pagehide', () => {
  if (cur && !cur.ended) end(cur, cur.answered ? 'hangup' : (cur.role === 'caller' ? 'cancel' : null), '', { keepalive: true });
});
