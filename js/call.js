// «📹 Видеозвонок» і «📞 Звонок» голосом: відео й голос ідуть між телефонами напряму (WebRTC), сервер лише передає опис
// зʼєднання, запечатаний секретом пари (seal.js), і будить другого push-ом. Напряму не вийшло (суворий мобільний
// інтернет) — через ретранслятор Cloudflare, коли його ключ заданий у воркері. Опис зʼєднання — один обмін: чекаємо,
// поки телефон збере свої адреси (кілька секунд), і відсилаємо все разом. Зв'язок обірвався (інша мережа) — той, хто
// дзвонив, збирає адреси наново й обмінюється ще раз; розмова триває
import { DATA, who } from './data.js';
import { get, send, getKey, dialerOn, dialerTokExtra, markDialerTried } from './api.js';
import { getSecret } from './seal.js';
import { h, toast, cap, reduceMotion, VIDEO_ICON, PHONE_ICON } from './ui.js';
import { ringtone, ringback } from './sound.js';
import { fxIconUrl } from './fx-icons.js';
import { loudBoost } from './loudboost.js';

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
const DOUBLE_TAP_MS = 320;
const CALM_MS = 4000;
const SEEN = 'radovalka:call-seen';
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
// «Громко» — гучний динамік, інакше — динамік біля вуха, як у телефоні. Chrome на Android показує їх «мікрофонами»
// (Speakerphone, Headset earpiece): який мікрофон узяли, туди й іде звук. Нема їх (інший телефон, навушники) —
// «Громко» лише підсилює голос другого. Придушення луни завжди ввімкнене (без нього другий чув себе).
// Вибір памʼятаємо в телефоні; ще не обирали — голосом у вухо, з відео гучно
const LOUD_KEY = 'radovalka:call-loud';
const loudPref = (voice) => { try { const v = localStorage.getItem(LOUD_KEY); return v ? v === '1' : !voice; } catch { return !voice; } };
// ponytail: назви пристроїв на око (Chrome Android); на її телефоні інші — перемикання лишиться підсиленням
async function routes() {
  const ins = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  const sp = ins.find((d) => /speaker/i.test(d.label));
  const ear = ins.find((d) => /earpiece/i.test(d.label));
  return sp && ear ? { sp: sp.deviceId, ear: ear.deviceId } : null;
}
const routeAudio = (c) => (c.routes ? { ...AUDIO, deviceId: { exact: c.loud ? c.routes.sp : c.routes.ear } } : AUDIO);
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
  mask: svg('<path d="M10 3.5 11.6 8.4 16.5 10 11.6 11.6 10 16.5 8.4 11.6 3.5 10 8.4 8.4z"/><path d="M18 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM18 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4L16 5.5l1.4-.6z"/>'),
  blur: svg('<circle cx="12" cy="12" r="8.5" stroke-dasharray="2 2.6"/><circle cx="12" cy="12" r="4.5"/>'),
  photo: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5L20 17"/>'),
  noMask: svg('<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/>'),
  loud: svg('<path d="M4 9.5v5h3.5l4.5 4V5.5l-4.5 4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.4a8 8 0 0 1 0 11.2"/>'),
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
  // «Повернуть» — кружечок у куті свого віконця (ходить разом із ним), у ряду місце для «Громко»
  const flip = h('button', { type: 'button', class: 'call-flip', 'aria-label': 'Повернуть камеру', html: ICONS.flip, onclick: () => flipCamera(c) });
  const mask = btn('call-mask', ICONS.mask, 'Эффекты', () => toggleMasks(c));
  mask.setAttribute('aria-expanded', 'false');
  const masks = h('div', { class: 'call-masks', role: 'group', 'aria-label': 'Эффекты', hidden: true });
  const maskNote = h('p', { class: 'call-mask-note', 'aria-live': 'polite' });
  const hang = btn('call-end', ICONS.phone, 'Завершить', () => end(c, c.answered ? 'hangup' : (c.role === 'callee' ? 'decline' : 'cancel'), 'Звонок завершён'));
  const yes = btn('call-accept', ICONS.phone, 'Ответить', () => accept(c));
  const loud = btn('call-loud', ICONS.loud, 'Громко', async () => {
    // Кілька тапів поспіль узяли б кілька мікрофонів
    loud.disabled = true;
    try { await toggleLoud(c); } finally { loud.disabled = false; }
  });
  loud.setAttribute('aria-label', 'Громкая связь');
  loud.setAttribute('aria-pressed', 'false');
  const no = btn('call-end', ICONS.phone, 'Отклонить', () => decline(c));
  const ringIc = h('span', { class: 'call-ring-ic', 'aria-hidden': 'true', html: c.voice ? PHONE_ICON : VIDEO_ICON });
  const ringText = h('p', { class: 'call-ring-text' }, c.voice ? 'Звонок голосом' : 'Видеозвонок');
  const ring = h('div', { class: 'call-ring' }, ringIc, h('p', { class: 'call-ring-who' }, partner), ringText);
  const talk = h('div', { class: 'call-acts is-talk' }, mic, loud, cam, mask, hang);
  const el = h('div', { class: 'call', role: 'dialog', 'aria-label': kindWord(c) },
    // «Назад» на телефоні дзвінок не кладе — лише кнопка «Завершить»
    h('button', { type: 'button', class: 'sheet-close visually-hidden', tabindex: '-1', 'aria-hidden': 'true', onclick: () => {} }),
    remote, self, flip,
    h('div', { class: 'call-top' }, h('p', { class: 'call-who' }, partner), status, maskNote),
    ring, masks, talk,
    h('div', { class: 'call-acts is-incoming' }, no, yes));
  // Тап по екрану — сховані кнопки повертаються (або ховаються одразу); натиснули кнопку — відлік наново.
  // Чекаємо мить: якщо це подвійний тап (сердечка), кнопки не блимають
  el.addEventListener('click', (e) => {
    if (e.target.closest('button') || el.dataset.mode !== 'live') return;
    if (c.skipTap) { c.skipTap = false; return; }
    clearTimeout(c.tapTimer);
    c.tapTimer = setTimeout(() => {
      if (c.ended || el.dataset.mode !== 'live') return;
      if (el.classList.contains('is-calm')) settle(c);
      else if (canCalm(c)) el.classList.add('is-calm');
    }, DOUBLE_TAP_MS);
  });
  talk.addEventListener('pointerdown', () => settle(c));
  // Подвійний тап по відео — сердечка злітають у обох (у мене — з місця тапу)
  el.addEventListener('pointerup', (e) => {
    if (el.dataset.mode !== 'live' || e.target.closest('button, .call-self, .call-masks')) return;
    const t = { x: e.clientX, y: e.clientY, at: Date.now() };
    const was = c.lastTap;
    c.lastTap = t;
    if (was && t.at - was.at < DOUBLE_TAP_MS && Math.hypot(t.x - was.x, t.y - was.y) < 50) {
      c.lastTap = null;
      clearTimeout(c.tapTimer);
      c.skipTap = true;
      sendSound(c, 'hearts', { x: t.x, y: t.y });
    }
  });
  masks.addEventListener('pointerdown', () => settle(c));
  // Своє віконце в розмові: тап — велике / маленьке, тягнути — у будь-який кут (прилипає до найближчого)
  self.addEventListener('click', (e) => { if (el.dataset.mode === 'live') e.stopPropagation(); });
  dragSelf(c, self, el);
  // Клас, не data-voice: data-voice — поля з кнопкою диктовки (voice.js загорнув би весь екран)
  if (c.voice) el.classList.add('is-voice');
  document.body.append(el);
  // Під екраном дзвінка застосунок не малюємо: сезонний фон і анімації даремно їли б батарею
  document.body.classList.add('is-calling');
  return { el, remote, self, status, mic, cam, flip, mask, masks, maskNote, ringIc, ringText, loud };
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
  followFlip(c);
}

// «Повернуть» — у правому верхньому куті свого віконця
function placeFlip(c) {
  const { self, flip } = c.ui;
  if (self.hidden || flip.hidden) return;
  const r = self.getBoundingClientRect();
  flip.style.left = `${r.right - 40}px`;
  flip.style.top = `${r.top + 4}px`;
}
// Поки віконце їде (перехід ~0,22 с) — кілька кадрів слідом, потім стоп: без вічного rAF
function followFlip(c, ms = 320) {
  const until = performance.now() + ms;
  const step = () => { if (c.ended || !c.ui) return; placeFlip(c); if (performance.now() < until) requestAnimationFrame(step); };
  requestAnimationFrame(step);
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
    placeFlip(c);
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
function mode(c, m) { c.ui.el.dataset.mode = m; followFlip(c, 400); }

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
  c.loud = loudPref(voice);
  c.ui = screen(c);
  paintLoud(c);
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
  // Повернулись у застосунок — рушій звуку будимо; поки спить, другому йде мікрофон як є
  if (cur && !cur.ended && cur.voicer) { syncAudio(cur); cur.voicer.resume().then(() => syncAudio(cur)); }
  if (cur && !cur.ended && cur.boost) cur.boost.resume().then(() => syncLoud(cur));
});

// ── Камера й мікрофон: голосовий — лише мікрофон; камери нема чи не дозволили — теж лише голос
async function media(c) {
  const audio = AUDIO;
  if (c.voice) c.stream = await gum({ audio });
  else {
    try {
      c.stream = await gum({ audio, video: VIDEO('user') });
    } catch {
      c.stream = await gum({ audio });
    }
  }
  c.routes = await routes().catch(() => null);
  const want = routeAudio(c).deviceId?.exact;
  if (want && c.stream.getAudioTracks()[0]?.getSettings().deviceId !== want) await swapMic(c);
  showSelf(c);
}

function showSelf(c) {
  const v = c.stream?.getVideoTracks()[0];
  const on = !!v && v.enabled;
  c.ui.self.hidden = !on;
  c.ui.flip.disabled = !v;
  // Камера вимкнена (дзвінок голосом) — «Повернуть» ні до чого
  c.ui.flip.hidden = !on;
  followFlip(c);
  c.ui.cam.setAttribute('aria-pressed', String(!on));
  c.ui.cam.querySelector('.call-btn-ic').innerHTML = on ? ICONS.cam : ICONS.camOff;
  c.ui.mask.disabled = !fxTabs(c).length;
  if (c.ui.mask.disabled) closeMasks(c);
  else if (c.fxMod && !c.ui.masks.hidden) drawFx(c);
  syncVideo(c);
}

// Єдине місце, що вирішує, яка картинка йде другому і що в моєму віконці: з маскою чи фоном — полотно, інакше камера
// як є. Камера вимкнена — теж камера як є. Застосунок згорнуто — лишаємо полотно: воно застигає на останньому кадрі
// з ефектом, і другий не бачить справжньої кімнати
function syncVideo(c) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v) return;
  const masked = !!(c.masker?.on() && v.enabled && v.readyState === 'live');
  const out = masked ? c.masker.track : v;
  const sender = videoTransceiver(c)?.sender;
  if (sender && sender.track !== out) sender.replaceTrack(out).catch(() => {});
  const view = masked ? c.masker.view : c.stream;
  if (c.ui.self.srcObject !== view) { c.ui.self.srcObject = view; c.ui.self.play?.().catch(() => {}); }
}

// ── Ефекти: «Эффекты» відкриває панель вибору (маски й фони); модуль і рушій вантажаться лише тепер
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
  if (c.fxMod) { drawFx(c); return; }
  let mods;
  try { mods = await Promise.all([import('./masks.js'), import('./voicefx.js'), import('./callfx.js')]); } catch { closeMasks(c); toast('Эффекты не открылись — проверь связь'); return; }
  if (c.ended || c.fxMod) return;
  [c.fxMod, c.voiceMod, c.sfxMod] = mods;
  drawFx(c);
}

const hasCam = (c) => !!c.stream?.getVideoTracks()[0]?.enabled;
// Які вкладки є зараз: маски й фони — лише з увімкненою камерою (у голосовому дзвінку — лише звук)
const fxTabs = (c) => [...(hasCam(c) ? ['masks', 'bg'] : []), 'voice', 'sfx'];
const TAB_NAMES = { masks: 'Маски', bg: 'Фоны', voice: 'Голос', sfx: 'Звуки' };

const fxChip = (data, label, icon, onclick) => h('button', { type: 'button', class: 'call-mask-chip', ...data, 'aria-label': label, 'aria-pressed': 'false', onclick }, icon);
const fxImg = (src, cls = '') => h('img', { src, alt: '', draggable: 'false', class: cls });
const fxIcon = (html) => h('span', { class: 'call-mask-none', 'aria-hidden': 'true', html });
const fxEmoji = (e) => h('span', { class: 'call-fx-emoji', 'aria-hidden': 'true' }, e);
// Свій значок, якщо намальований; інакше — емодзі
const fxPic = (k, e) => (fxIconUrl(k) ? fxImg(fxIconUrl(k)) : fxEmoji(e));

function drawFx(c) {
  const mod = c.fxMod;
  const { masks } = c.ui;
  masks.replaceChildren();
  const tabs = fxTabs(c);
  if (!tabs.includes(c.fxTab)) [c.fxTab] = tabs;
  const tab = (k) => h('button', { type: 'button', class: 'call-fx-tab', role: 'tab', 'aria-selected': String(c.fxTab === k), onclick: () => { c.fxTab = k; drawFx(c); } }, TAB_NAMES[k]);
  if (tabs.length > 1) masks.append(h('div', { class: 'call-fx-tabs', role: 'tablist', style: `--n: ${tabs.length}` }, ...tabs.map(tab)));
  const grid = h('div', { class: 'call-fx-grid' });
  const strip = (small) => {
    grid.classList.add('is-strip');
    grid.classList.toggle('is-small', !!small);
    grid.querySelectorAll('.call-mask-chip').forEach((b) => b.append(h('span', { class: 'call-fx-name', 'aria-hidden': 'true' }, b.getAttribute('aria-label'))));
  };
  if (c.fxTab === 'voice') {
    grid.append(
      fxChip({ 'data-vfx': '' }, 'Свой голос', fxIcon(ICONS.noMask), () => pickVoice(c, '')),
      ...c.voiceMod.VOICES.map((v) => fxChip({ 'data-vfx': v.k }, v.name, fxPic(v.k, v.icon), () => pickVoice(c, v.k))));
    strip(true);
  } else if (c.fxTab === 'sfx') {
    c.sfxMod.preloadSounds();
    grid.append(...c.sfxMod.SOUNDS.map((x) => {
      const b = fxChip({ 'data-sfx': x.k }, x.name, fxPic(x.k, x.icon), () => sendSound(c, x.k));
      b.removeAttribute('aria-pressed');
      return b;
    }));
    strip(true);
  } else if (c.fxTab === 'masks') {
    grid.append(
      fxChip({ 'data-mask': '' }, 'Без маски', fxIcon(ICONS.noMask), () => pickMask(c, mod, '')),
      ...mod.MASKS.filter((m) => m.side === DATA.side).map((m) => fxChip({ 'data-mask': m.k }, m.name, fxImg(mod.artUrl(m.icon)), () => pickMask(c, mod, m.k))));
  } else {
    const photo = savedPhoto() || photoCv?.toDataURL('image/jpeg', 0.6);
    grid.append(
      fxChip({ 'data-bg': '' }, 'Без фона', fxIcon(ICONS.noMask), () => pickBg(c, mod, '')),
      fxChip({ 'data-bg': 'blur' }, 'Размытие', fxIcon(ICONS.blur), () => pickBg(c, mod, 'blur')),
      ...mod.BACKDROPS.map((b) => fxChip({ 'data-bg': b.k }, b.name, fxImg(mod.backdropUrl(b.k), 'is-bg'), () => pickBg(c, mod, b.k))),
      ...(photo ? [fxChip({ 'data-bg': 'photo' }, 'Своё фото', fxImg(photo, 'is-bg'), () => pickBg(c, mod, 'photo'))] : []),
      fxChip({ 'data-bg': 'pick' }, photo ? 'Другое фото' : 'Своё фото', fxIcon(ICONS.photo), () => choosePhoto(c, mod)));
    // Фони — стрічкою, що гортається пальцем: картка з назвою під нею
    strip(false);
  }
  masks.append(grid);
  // Колір волосся — окремим рядом під масками: поєднується з будь-якою маскою й фоном
  if (c.fxTab === 'masks' && mod.HAIRS) {
    const swatch = (k, name, color, onclick) => h('button', { type: 'button', class: 'call-hair-chip', 'data-hair': k, 'aria-label': name, 'aria-pressed': 'false', style: `--c: ${color}`, onclick });
    masks.append(h('div', { class: 'call-hair-row', role: 'group', 'aria-label': 'Цвет волос' },
      h('span', { class: 'call-hair-label', 'aria-hidden': 'true' }, 'Волосы'),
      swatch('', 'Свои волосы', 'transparent', () => pickHair(c, mod, '')),
      ...mod.HAIRS.map((x) => swatch(x.k, x.name, x.c, () => pickHair(c, mod, x.k)))));
  }
  if (c.fxTab === 'bg' && mod.CREDITS) masks.append(h('p', { class: 'call-fx-credit' }, mod.CREDITS));
  markMasks(c);
  // Обраний фон — посередині стрічки, щоб його було видно одразу
  const on = grid.classList.contains('is-strip') && grid.querySelector('[aria-pressed="true"]');
  if (on) grid.scrollLeft = on.offsetLeft - (grid.clientWidth - on.offsetWidth) / 2;
}

function markMasks(c) {
  c.ui.masks.querySelectorAll('[data-mask]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mask || null) === (c.maskKey || null))));
  c.ui.masks.querySelectorAll('[data-bg]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.bg || null) === (c.bgKey || null))));
  c.ui.masks.querySelectorAll('[data-hair]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.hair || null) === (c.hairKey || null))));
  c.ui.masks.querySelectorAll('[data-vfx]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.vfx || null) === (c.voiceKey || null))));
  c.ui.mask.classList.toggle('is-on', !!(c.maskKey || c.bgKey || c.hairKey || c.voiceKey));
}

const setMaskNote = (c, text) => { if (c.ui.maskNote.textContent !== text) c.ui.maskNote.textContent = text; };

// Полотно ефектів — одне на дзвінок; ні маски, ні фону — зупиняємо, другому знову йде камера як є
function ensureMasker(c, mod, v) {
  if (!c.masker) {
    c.masker = mod.masker(v, c.ui.el);
    c.masker.onFace = (seen) => {
      const now = Date.now();
      if (seen) c.faceAt = now;
      setMaskNote(c, now - Math.max(c.faceAt || 0, c.maskAt || 0) > 2000 ? 'Лицо не видно — посмотри в камеру' : '');
    };
  }
  return c.masker;
}
function dropMasker(c) {
  if (c.masker && !c.masker.on()) { c.masker.stop(); c.masker = null; }
}

// Спільне для маски й фону: поки вантажиться — обрана кнопка крутиться, вгорі відсотки першого завантаження
async function loadFx(c, mod, chipSel, word, run) {
  const first = !mod.loaded?.();
  setMaskNote(c, first ? `Загружаем ${word} — один раз…` : '');
  const chip = c.ui.masks.querySelector(chipSel);
  chip?.classList.add('is-loading');
  try {
    await run((p) => setMaskNote(c, `Загружаем ${word} — один раз… ${Math.round(p * 100)}%`));
    return true;
  } catch {
    toast(`${word[0].toUpperCase()}${word.slice(1)} не загрузились — проверь связь`);
    return false;
  } finally {
    chip?.classList.remove('is-loading');
    setMaskNote(c, '');
  }
}

async function pickMask(c, mod, key) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v || c.ended) return;
  c.maskKey = key || null;
  markMasks(c);
  if (!key) {
    c.masker?.set(null);
    dropMasker(c);
    setMaskNote(c, '');
    syncVideo(c);
    return;
  }
  const mk = ensureMasker(c, mod, v);
  c.maskAt = Date.now();
  const ok = await loadFx(c, mod, `[data-mask="${key}"]`, 'маски', (onP) => mk.set(key, onP));
  if (c.masker !== mk || c.ended) return;
  if (!ok) {
    if (c.maskKey === key) { c.maskKey = null; mk.set(null); dropMasker(c); markMasks(c); }
  } else if (c.maskKey === key) c.maskAt = Date.now();
  syncVideo(c);
}

async function pickBg(c, mod, key) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v || c.ended) return;
  c.bgKey = key || null;
  markMasks(c);
  if (!key) {
    c.masker?.setBg(null);
    dropMasker(c);
    syncVideo(c);
    return;
  }
  const mk = ensureMasker(c, mod, v);
  const ok = await loadFx(c, mod, `[data-bg="${key}"]`, 'фоны', async (onP) => mk.setBg(key, key === 'photo' ? await photoCanvas() : null, onP));
  if (c.masker !== mk || c.ended) return;
  if (!ok && c.bgKey === key) { c.bgKey = null; mk.setBg(null); dropMasker(c); markMasks(c); }
  syncVideo(c);
}

async function pickHair(c, mod, key) {
  const v = c.stream?.getVideoTracks()[0];
  if (!v || c.ended) return;
  c.hairKey = key || null;
  markMasks(c);
  if (!key) {
    c.masker?.setHair(null);
    dropMasker(c);
    syncVideo(c);
    return;
  }
  const mk = ensureMasker(c, mod, v);
  const ok = await loadFx(c, mod, `[data-hair="${key}"]`, 'краски', (onP) => mk.setHair(key, onP));
  if (c.masker !== mk || c.ended) return;
  if (!ok && c.hairKey === key) { c.hairKey = null; mk.setHair(null); dropMasker(c); markMasks(c); }
  syncVideo(c);
}

// ── Голос: обробка мікрофона на телефоні; другому йде вже оброблена доріжка
async function pickVoice(c, key) {
  const mic = c.stream?.getAudioTracks()[0];
  if (!mic || c.ended) return;
  c.voiceKey = key || null;
  markMasks(c);
  if (!key) {
    c.voicer?.stop();
    c.voicer = null;
    syncAudio(c);
    return;
  }
  if (!c.voicer) {
    c.voicer = c.voiceMod.voicer(mic);
    c.voicer.onstate = () => syncAudio(c);
  }
  const vc = c.voicer;
  try {
    await vc.set(key);
  } catch {
    if (c.voicer === vc) { vc.stop(); c.voicer = null; }
    if (c.voiceKey === key) { c.voiceKey = null; markMasks(c); }
    toast('Этот голос на телефоне не включился');
  }
  syncAudio(c);
}

// Єдине місце, що вирішує, який звук іде другому: з голосом — оброблений, але лише поки рушій звуку справді
// працює (телефон міг його приспати — тоді мікрофон як є, щоб дзвінок не замовк)
function syncAudio(c) {
  const mic = c.stream?.getAudioTracks()[0];
  if (!mic || !c.pc) return;
  const out = c.voicer?.live() ? c.voicer.track : mic;
  const sender = c.pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio' && !t.stopped)?.sender;
  if (sender && sender.track !== out) sender.replaceTrack(out).catch(() => {});
}

// ── Кнопки-звуки: у мене — одразу, другому — назва каналом дзвінка; часто тиснути не дає
function sendSound(c, k, at = null) {
  const now = Date.now();
  if (now - (c.sfxAt || 0) < 450 || c.ended) return;
  c.sfxAt = now;
  showSound(c, k, at);
  tell(c, { sfx: k });
}
async function showSound(c, k, at = null) {
  if (!c.sfxMod) c.sfxMod = await import('./callfx.js').catch(() => null);
  if (!c.sfxMod || c.ended) return;
  c.sfxMod.playSound(k);
  c.sfxMod.flyOver(c.ui.el, k, at);
}

// Своє фото на фон: лишається лише в цьому телефоні (зменшене до кадру), на сервер не йде
const PHOTO = 'radovalka:call-bg-photo';
const savedPhoto = () => { try { return localStorage.getItem(PHOTO); } catch { return null; } };
let photoCv = null;
async function photoCanvas() {
  if (photoCv) return photoCv;
  const src = savedPhoto();
  if (!src) throw new Error('photo');
  const img = new Image();
  img.src = src;
  await img.decode();
  photoCv = coverCanvas(img, img.naturalWidth, img.naturalHeight);
  return photoCv;
}
function coverCanvas(img, iw, ih) {
  const cv = document.createElement('canvas');
  cv.width = 640;
  cv.height = 480;
  const k = Math.max(640 / iw, 480 / ih);
  cv.getContext('2d').drawImage(img, (640 - iw * k) / 2, (480 - ih * k) / 2, iw * k, ih * k);
  return cv;
}
function choosePhoto(c, mod) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file || c.ended) return;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      photoCv = coverCanvas(bmp, bmp.width, bmp.height);
      bmp.close?.();
    } catch { toast('Это фото не открылось — попробуй другое'); return; }
    try { localStorage.setItem(PHOTO, photoCv.toDataURL('image/jpeg', 0.82)); } catch { /* не влізло — фото лише на цей дзвінок */ }
    if (c.fxMod && c.fxTab === 'bg') drawFx(c);
    pickBg(c, mod, 'photo');
  }, { once: true });
  c.ui.el.append(input);
  input.click();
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
    if (e.track.kind === 'audio') syncLoud(c);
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
    // Кнопка-звук від другого (старий застосунок цього ключа просто не знає); надто часто — пропускаємо
    if (typeof m.sfx === 'string' && /^[a-z]{2,12}$/.test(m.sfx) && Date.now() - (c.sfxIn || 0) > 300) {
      c.sfxIn = Date.now();
      showSound(c, m.sfx);
    }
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
      // Відповіли в «Звонилці» чи на іншому пристрої
      if (c.role === 'callee' && call.state === 'live' && !c.answered && !c.accepting) { end(c, null, 'Ответили в другом приложении', { quiet: true }); return; }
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

// ── «Звонилка» — Android-застосунок для дзвінків: дзвонить і відповідає вона. Ключ із секретом
// лишається на телефоні: намір іде лише цьому застосунку. Нема його (або старий, без go) — Chrome відкриє ?do=nodialer, і resumeCall продовжить тут
// Для тестів: справжній перехід на intent:// у браузері без Android нікуди не веде
export const nav = { go: (url) => { location.href = url; } };
export function openDialer(call, id) {
  const key = [getKey(), getSecret()].filter(Boolean).join('.');
  markDialerTried();
  nav.go(`intent://go#Intent;scheme=raduvalka-call;package=ua.vitaliylobko.raduvalka.call;S.key=${key};${dialerTokExtra()}${call ? `S.call=${call};` : ''}${id ? `S.id=${id};` : ''}S.browser_fallback_url=${encodeURIComponent(`${location.origin}${location.pathname}?do=nodialer&call=${call || ''}`)};end`);
}

export async function resumeCall(call) {
  // Сторінка завантажилась наново — PIN-замок може питати
  for (let i = 0; i < 80 && !ready(); i++) await new Promise((r) => { setTimeout(r, 500); });
  if (call === 'voice' || call === 'video') startCall({ voice: call === 'voice' });
  // Цей вхідний уже позначений баченим — показати ще раз
  else if (call === 'answer') { markSeen(0); checkIncoming(); }
}

// ── Дзвоню я: voice — голосом, без камери (її можна ввімкнути вже в розмові)
export async function startCall({ voice = false } = {}) {
  if (cur) return;
  if (!ready()) return;
  if (dialerOn()) { openDialer(voice ? 'voice' : 'video'); return; }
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
  ringingOut(c);
  later(c, () => { if (!c.answered) end(c, 'timeout', `${cap(partner)} не отвечает`); }, RING_MS + RING_GRACE_MS);
}

const noAccess = (c) => (c.voice ? 'Нет доступа к микрофону — разреши его в настройках браузера'
  : 'Нет доступа к камере и микрофону — разреши их в настройках браузера');

async function gotAnswer(c, answer) {
  c.answered = true;
  stopRinging(c);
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
// Дзвоню я: гудки в трубці, поки другий не відповів
function ringingOut(c) {
  const once = () => { if (!c.answered && !c.ended) ringback(); };
  once();
  c.ringTimer = every(c, once, 4000);
}
function stopRinging(c) { clearInterval(c.ringTimer); navigator.vibrate?.(0); }

async function accept(c) {
  if (c.answered || c.accepting) return;
  if (dialerOn()) { end(c, null, 'Отвечаем в «Звонилке»', { quiet: true }); openDialer('answer', c.id); return; }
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

// ── Гучний звук: голос другого грає через підсилення, а відео в цей час без звуку. Рушій звуку приспаний
// (телефон згорнуто) — звук знову з відео, щоб другого було чути
function syncLoud(c) {
  const far = c.remoteStream?.getAudioTracks()[0];
  const boost = c.loud && !c.routes;
  if (c.boost && (!boost || c.ended || c.boost.input !== far)) { c.boost.stop(); c.boost = null; }
  if (boost && far && !c.ended && !c.boost) {
    try { c.boost = loudBoost(far); c.boost.resume().then(() => syncLoud(c)); } catch { c.boost = null; }
  }
  c.ui.remote.muted = !!c.boost?.live();
}
function paintLoud(c) {
  c.ui.loud.setAttribute('aria-pressed', String(!!c.loud));
  c.ui.loud.classList.toggle('is-on', !!c.loud);
}
async function toggleLoud(c) {
  const on = !c.loud;
  const remember = (v) => { try { localStorage.setItem(LOUD_KEY, v ? '1' : '0'); } catch { /* лише на цей дзвінок */ } };
  remember(on);
  c.loud = on;
  paintLoud(c);
  if (c.routes && !(await swapMic(c))) { c.loud = !on; remember(!on); paintLoud(c); }
  syncLoud(c);
}
// Мікрофон наново — з тим динаміком, що треба. Старий гасимо спершу: поки він живий, Chrome не перемикає звук.
// Голос-ефект — наново на новому. Не вийшло — мікрофон як був, щоб розмова не замовкла
async function swapMic(c) {
  const old = c.stream?.getAudioTracks()[0];
  if (!old || c.ended) return false;
  const enabled = old.enabled;
  c.voicer?.stop();
  c.voicer = null;
  old.stop();
  let t;
  let ok = true;
  try {
    [t] = (await gum({ audio: routeAudio(c) })).getAudioTracks();
  } catch {
    ok = false;
    [t] = await gum({ audio: AUDIO }).then((s) => s.getAudioTracks(), () => []);
    toast(t ? 'Не получилось переключить звук' : 'Микрофон пропал — перезвони');
  }
  c.stream.removeTrack(old);
  if (!t) return false;
  if (c.ended) { t.stop(); return false; }
  t.enabled = enabled;
  c.stream.addTrack(t);
  if (c.voiceKey) await pickVoice(c, c.voiceKey);
  syncAudio(c);
  return ok;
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
    // З маскою чи фоном нова камера йде в полотно, другому — далі полотно
    c.masker?.source(track);
    if (!c.masker?.on()) await sender?.replaceTrack(track);
    c.stream.removeTrack(old);
    c.stream.addTrack(track);
    if (!c.masker?.on()) c.ui.self.srcObject = c.stream;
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
// Скільки прийшло через ретранслятор (TURN): пари, де свій кандидат — relay, і лише отримане. Cloudflare рахує те,
// що віддає цьому телефону, — так два телефони не рахують ті самі байти двічі
export function relayUsage(stats) {
  let relay = false;
  let rx = 0;
  stats.forEach((s) => {
    if (s.type !== 'candidate-pair' || stats.get(s.localCandidateId)?.candidateType !== 'relay') return;
    if (s.bytesReceived || s.bytesSent) relay = true;
    rx += s.bytesReceived || 0;
  });
  return { relay, rx };
}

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
  c.voicer?.stop();
  c.boost?.stop();
  c.boost = null;
  c.stream?.getTracks().forEach((t) => t.stop());
  // «Поклав трубку» має встигнути вийти каналом, перш ніж зʼєднання закриється. Статистику (скільки йшло
  // через ретранслятор) читаємо до закриття — не довше пів секунди
  const { pc } = c;
  const stats = c.liveAt && pc ? pc.getStats().catch(() => null) : null;
  if (stats) {
    const secs = Math.round(((c.downAt || Date.now()) - c.liveAt) / 1000);
    stats.then((st) => { if (st) send('call/usage', 'POST', { secs, ...relayUsage(st) }, { keepalive: true }).catch(() => {}); });
  }
  setTimeout(() => {
    Promise.race([stats, new Promise((r) => { setTimeout(r, 500); })])
      .finally(() => { try { pc?.close(); } catch { /* уже закрито */ } });
  }, bye && !keepalive ? 300 : 0);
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
