// «Нужна помощь»: провести повзунок → сигнал іде одразу, місце й голос (до 30 с) доганяють окремо.
// У другого — червона картка вгорі «Писем» з картою й голосом; у того, хто натиснув, — «увидел» і «Отбой»
import { DATA, who } from './data.js';
import { get, send, getBlob, placeOn, dialerPlaces } from './api.js';
import { h, toast, cap, hhmm, LINE_IC } from './ui.js';
import { deliver, newCid, recallSos, sosWaits } from './outbox.js';
import { hasSecret, seal } from './seal.js';
import { sosAlarm } from './sound.js';
import { recType } from './voicemsg.js';

const REC_MAX = 30;
// Місце, поки відкрита шторка: не частіше ніж раз на 30 с, лише якщо зсунулись на 25 м, і не довше 30 хв (GPS їсть батарею)
const PLACE_EVERY = 30_000;
const PLACE_MOVE = 25;
const PLACE_FOR = 30 * 60_000;
const PLACE_RETRY = 10_000;
// Відстань між двома точками в метрах (гаверсинус)
export function metres(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const ago = (ms) => {
  const min = Math.round((Date.now() - ms) / 60000);
  return min < 1 ? 'только что' : min < 60 ? `${min} мин назад` : `в ${hhmm(ms)}`;
};
export const mapUrl = (s) => `https://www.google.com/maps?q=${s.lat},${s.lon}`;
// Місце шифрується одним рядком loc (JSON) — телефон його вже розшифрував; старі сигнали — відкриті lat/lon
function place(s) {
  if (s.lat != null || !s.loc) return s;
  try { const p = JSON.parse(s.loc); return { ...s, lat: p.lat ?? null, lon: p.lon ?? null, acc: p.acc ?? null }; } catch { return s; }
}
const pressed = (p) => (p === 'он' ? 'Он нажал' : 'Она нажала');

// «Отбой» другого — новина на годину: далі (або після «Понятно») картка зникає, хоч сервер тримає сигнал добу
const OK_SHOW = 3600 * 1000;
const OK_CLOSED = 'radovalka:sos-ok-closed';
const okClosed = (s) => { try { return localStorage.getItem(OK_CLOSED) === s.id; } catch { return false; } };
const okLive = (s) => Date.now() - s.ok < OK_SHOW && !okClosed(s);
// Чи є зараз картка SOS угорі «Писем» (від цього згортається блок «Я в порядке»)
export const sosShown = () => {
  const { theirs, mine } = DATA.sos || {};
  return !!((theirs && (!theirs.ok || okLive(theirs))) || (mine && !mine.ok));
};
let okTimer = 0;

export async function loadSos() {
  try {
    DATA.sos = await get('sos');
  } catch { /* нема зв'язку — лишаємо, що було */ }
  paintSos();
  // Картка «делится местом» могла намалюватись раніше за SOS — хай перевірить, чи вона не зайва
  document.dispatchEvent(new Event('radovalka:sos'));
}

// Повзунок поруч із «Я в порядке»: тягнути кружечок управо до кінця. Відпустив раніше — повертається
export function sosSlider(onDone = openSos) {
  const thumb = h('button', { type: 'button', class: 'sos-thumb', 'aria-label': 'Нужна помощь: провести вправо или нажать Enter' }, '🆘');
  const label = h('span', { class: 'sos-label' }, 'Нужна помощь →');
  const track = h('div', { class: 'sos-slider' }, label, thumb);
  let start = null;
  let max = 0;
  let x = 0;
  const set = (v) => { x = v; thumb.style.transform = `translateX(${v}px)`; track.style.setProperty('--p', String(max ? v / max : 0)); };
  const reset = () => { start = null; track.classList.remove('is-drag'); set(0); };
  thumb.addEventListener('pointerdown', (e) => {
    start = e.clientX - x;
    max = track.clientWidth - thumb.offsetWidth - 8;
    track.classList.add('is-drag');
    thumb.setPointerCapture(e.pointerId);
  });
  thumb.addEventListener('pointermove', (e) => { if (start != null) set(Math.max(0, Math.min(max, e.clientX - start))); });
  thumb.addEventListener('pointerup', () => {
    if (start == null) return;
    const done = x >= max * 0.9;
    const tapped = x < 6;
    reset();
    if (done) onDone();
    else if (tapped) hint();
  });
  // Просто тапнули — кружок трохи проїжджає вправо й вертається, підказка замість напису. Сигнал не йде
  let hintTimer = 0;
  const hint = () => {
    track.classList.remove('is-nudge');
    void track.offsetWidth;
    track.classList.add('is-nudge');
    label.textContent = 'Проведи вправо →';
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { label.textContent = 'Нужна помощь →'; track.classList.remove('is-nudge'); }, 2200);
  };
  thumb.addEventListener('pointercancel', reset);
  thumb.addEventListener('contextmenu', (e) => e.preventDefault());
  // З клавіатури випадково не натиснеш — Enter
  thumb.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); onDone(); } });
  thumb.addEventListener('click', (e) => e.preventDefault());
  return track;
}

// Рядок стану у шторці SOS: значок, текст, дрібний підпис, праворуч — ✓ чи час
function sosLine(icon, text) {
  const title = h('span', {}, text);
  const sub = h('small', { hidden: true });
  const end = h('b');
  const el = h('div', { class: 'sos-line' }, h('span', { class: 'sos-ic', 'aria-hidden': 'true', html: LINE_IC[icon] }), h('div', { class: 'sos-txt' }, title, sub), end);
  // state: '' | 'ok' | 'bad' | 'rec'
  const set = (state, t, small = '', right = state === 'ok' ? '✓' : '') => {
    el.className = `sos-line${state ? ` is-${state}` : ''}`;
    title.textContent = t;
    sub.hidden = !small;
    sub.textContent = small;
    end.textContent = right;
  };
  return { el, set };
}
const blob64 = (blob) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(',')[1] || '');
  fr.onerror = rej;
  fr.readAsDataURL(blob);
});

// Сигнал пішов — далі шторка: стан сигналу, місце, запис голосу, дзвінок
export async function openSos() {
  const me = who();
  const id = newCid();
  const at = Date.now();
  const lineSignal = sosLine('signal', 'Отправляю сигнал…');
  const linePlace = sosLine('pin', 'Ищу, где ты…');
  const lineVoice = sosLine('mic', 'Включаю микрофон…');
  lineSignal.el.setAttribute('role', 'status');
  const bar = h('i', { class: 'sos-bar', hidden: true });
  lineVoice.el.querySelector('.sos-txt').append(bar);
  const big = (cls, icon, text) => h('button', { type: 'button', class: `sos-big ${cls}` }, h('span', { 'aria-hidden': 'true', html: LINE_IC[icon] }), text);
  const callBtn = big('is-call', 'tel', `Позвонить ${me.toWhom}`);
  const againBtn = big('is-again', 'again', 'Отправить ещё раз');
  againBtn.hidden = true;
  const stopBtn = h('button', { type: 'button', class: 'btn btn-primary', disabled: true }, 'Отправить голосовое');
  const okBtn = h('button', { type: 'button', class: 'btn' }, 'Отбой: всё хорошо');
  const closeBtn = h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть' }, '✕');
  const backdrop = h('div', { class: 'backdrop' });
  const sheet = h('div', { class: 'sheet sos-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Нужна помощь' },
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'write-head' }, h('h2', {}, 'Нужна помощь'), closeBtn),
      h('div', { class: 'sos-lines' }, lineSignal.el, linePlace.el, lineVoice.el),
      callBtn, againBtn,
      h('div', { class: 'sos-two' }, stopBtn, okBtn)));
  document.body.append(backdrop, sheet);

  let up = false; // сигнал на сервері
  let over = false; // «Отбой»: більше нічого не шлемо
  let calling = false;
  let rec = null;
  let stream = null;
  let timer = null;
  let voice = null; // записане, що ще не пішло
  const stopMic = () => { clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  let stopPlace = () => {};
  let pushPlace = () => {};

  // 1. Сигнал — одразу, нічого не чекаючи. Повтор — з тим самим id: сервер другого не створить
  let attempt = null;
  let queued = false; // чекає в черзі без зв'язку
  const trySignal = () => {
    if (up || over) return Promise.resolve(up);
    if (attempt) return attempt;
    againBtn.disabled = true;
    lineSignal.set('', 'Отправляю сигнал…');
    attempt = deliver('sos', 'sos', { id, at }).then((r) => {
      if (r.queued) {
        lineSignal.set('bad', 'Сигнал не ушёл', 'Нет связи. Уйдёт сам, как появится интернет. Можешь — звони обычным звонком');
        return false;
      }
      up = true;
      if (r.reaches) lineSignal.set('ok', 'Сигнал ушёл', `${cap(me.partner)} получит уведомление`);
      else lineSignal.set('bad', 'Сигнал ушёл, но без уведомления', `У ${me.partner === 'она' ? 'неё' : 'него'} они выключены — увидит, когда откроет Радовалку. Позвони!`, '✓');
      if (over) return true;
      // Місце до «Отбоя» (до 8 год) — і коли шторку закрили чи телефон у кишені (на Android шле Звонилка)
      import('./place.js').then((m) => m.sosShare(id)).catch(() => {});
      pushPlace();
      sendVoice();
      return true;
    }).catch(() => {
      lineSignal.set('bad', 'Сигнал не ушёл', 'Нажми «Отправить ещё раз» или позвони');
      return false;
    }).finally(() => {
      attempt = null;
      queued = !up && sosWaits(id);
      againBtn.hidden = up;
      againBtn.disabled = false;
      callBtn.hidden = queued;
    });
    return attempt;
  };
  // Черга віднесла сигнал сама — питаємо сервер тим самим id і оновлюємо рядок
  const onOutbox = () => { if (queued && !up && !attempt && !sosWaits(id)) trySignal(); };
  document.addEventListener('radovalka:outbox', onOutbox);
  againBtn.addEventListener('click', trySignal);
  trySignal();

  // Закрили посеред запису — сказане все одно йде (крім «Отбоя»)
  const close = () => {
    if (rec?.state === 'recording') rec.stop();
    stopMic();
    stopPlace();
    document.removeEventListener('radovalka:outbox', onOutbox);
    sheet.remove();
    backdrop.remove();
    loadSos();
  };
  closeBtn.addEventListener('click', close);

  okBtn.addEventListener('click', async () => {
    okBtn.disabled = true;
    over = true;
    if (attempt) await attempt;
    if (!up) { recallSos(id); toast('Отбой ❤️'); close(); return; }
    try {
      await send(`sos/${id}/ok`, 'POST');
      toast('Отбой отправлен ❤️');
      close();
    } catch {
      over = false;
      okBtn.disabled = false;
      toast('Не отправилось — нет связи');
    }
  });

  // 2. Місце — щойно знайдеться, далі стежимо, поки шторка відкрита (до PLACE_FOR): нове — не частіше
  // раза на PLACE_EVERY і лише якщо зсунулись на PLACE_MOVE м чи точність покращилась удвічі
  if (navigator.geolocation) {
    let last = null; // що вже пішло: { lat, lon, acc, t }
    let pending = null;
    let sending = false;
    let later = 0;
    const push = async () => {
      if (sending || !pending || over || !sheet.isConnected) return;
      if (!up) { linePlace.set('', 'Место найдено', 'Уйдёт вместе с сигналом'); return; }
      const p = pending;
      pending = null;
      sending = true;
      try {
        // Із секретом — одним зашифрованим рядком: сервер не знає, де ти
        await send(`sos/${id}`, 'PUT', hasSecret() ? { loc: await seal(JSON.stringify({ lat: p.lat, lon: p.lon, acc: p.acc })) } : { lat: p.lat, lon: p.lon, acc: p.acc });
        const first = !last;
        last = { ...p, t: Date.now() };
        const how = placeOn() && hasSecret() && dialerPlaces() ? 'обновляется до «Отбоя»' : 'обновляется, пока Радовалка открыта';
        linePlace.set('ok', first ? 'Место ушло' : `Место обновлено в ${hhmm(last.t)}`, `±${p.acc} м, ${how}`);
      } catch {
        pending ||= p;
        if (!last) linePlace.set('bad', 'Место не ушло', 'Нет связи, пробую ещё');
        if (sheet.isConnected) { clearTimeout(later); later = setTimeout(push, PLACE_RETRY); }
      } finally { sending = false; }
    };
    pushPlace = push;
    const watch = navigator.geolocation.watchPosition((pos) => {
      const p = { lat: pos.coords.latitude, lon: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) };
      if (last && !(metres(last, p) >= PLACE_MOVE || p.acc * 2 <= last.acc)) return;
      pending = p;
      const wait = last ? last.t + PLACE_EVERY - Date.now() : 0;
      clearTimeout(later);
      if (wait > 0) later = setTimeout(push, wait); else push();
    }, (e) => {
      if (last || pending) return;
      if (e.code === 1) linePlace.set('bad', 'Место не получилось', 'Нет разрешения или выключен GPS');
      else linePlace.set('', 'Ищу место…', 'GPS пока молчит');
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    const placeEnd = setTimeout(() => stopPlace(), PLACE_FOR);
    stopPlace = () => { navigator.geolocation.clearWatch(watch); clearTimeout(later); clearTimeout(placeEnd); };
  } else {
    linePlace.set('bad', 'Телефон не даёт место');
  }

  // 3. Голос — запис до 30 с, «Отправить голосовое» — раніше; без зв'язку чекає сигналу
  let voiceBusy = false;
  async function sendVoice() {
    if (!voice || voiceBusy || over) return;
    stopBtn.disabled = true;
    if (!up) { lineVoice.set('', 'Голосовое записано', 'Уйдёт вместе с сигналом'); return; }
    voiceBusy = true;
    lineVoice.set('', 'Отправляю голосовое…');
    try {
      await send(`sos/${id}`, 'PUT', { audio: { type: voice.type.split(';')[0], data: await blob64(voice) } }, { timeout: 30000 });
      voice = null;
      lineVoice.set('ok', 'Голосовое ушло');
    } catch {
      lineVoice.set('bad', 'Голосовое не ушло', 'Нет связи. Нажми «Отправить голосовое» ещё раз');
      stopBtn.disabled = false;
    } finally { voiceBusy = false; }
  }
  stopBtn.addEventListener('click', () => { if (rec?.state === 'recording') rec.stop(); else sendVoice(); });

  // Мікрофон один: спершу дописуємо й шлемо голосове, тоді дзвонимо
  callBtn.addEventListener('click', async () => {
    if (!DATA.checkins?.theirsStorm) {
      calling = true;
      if (rec?.state === 'recording') rec.stop();
      else if (!rec) lineVoice.set('', 'Без голосового', 'Ты звонишь');
      stopMic();
    }
    try { (await import('./call.js')).startCall({ voice: true, sos: true }); } catch { toast('Не получилось начать звонок'); }
  });

  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('no mic');
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!sheet.isConnected || calling) { stopMic(); return; }
    const type = recType();
    rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => {
      stopMic();
      bar.hidden = true;
      stopBtn.disabled = true;
      if (over || !parts.length) return;
      voice = new Blob(parts, { type: rec.mimeType || type || 'audio/webm' });
      sendVoice();
    };
    rec.start(1000);
    const t0 = Date.now();
    stopBtn.disabled = false;
    bar.hidden = false;
    const tick = () => {
      const s = Math.min(REC_MAX, Math.floor((Date.now() - t0) / 1000));
      lineVoice.set('rec', 'Говори, я записываю', '', `0:${String(s).padStart(2, '0')}`);
      bar.style.setProperty('--p', String(s / REC_MAX));
      if (s >= REC_MAX && rec.state === 'recording') rec.stop();
    };
    tick();
    timer = setInterval(tick, 500);
  } catch {
    stopMic();
    if (!calling) lineVoice.set('bad', 'Микрофон не включился', 'Нет разрешения');
  }
}

// Голос другого: завантажити з ключем і програти тут же
function voiceBtn(s) {
  const btn = h('button', { type: 'button', class: 'btn sos-play' }, '▶ Голосовое');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      const url = URL.createObjectURL(await getBlob(`sos/${s.id}/audio`));
      const audio = h('audio', { controls: true, src: url, class: 'sos-audio' });
      btn.replaceWith(audio);
      audio.play().catch(() => {});
    } catch {
      btn.disabled = false;
      toast('Голосовое не загрузилось — нет связи');
    }
  });
  return btn;
}

// Тривога в того, кого кличуть: сирена й вібрація кожні 5 с, поки не натиснуто «Вижу» (чи «Отбой», чи сигнал застарів).
// alarmed — сигнал, на який тривога вже ввімкнена (перемальовування не запускає другу)
const ALARM_EVERY = 5000;
let alarmed = null;
let alarmTimer = 0;
const ring = () => { sosAlarm(); navigator.vibrate?.([300, 150, 300, 150, 300]); };
const alarmOff = () => clearInterval(alarmTimer);
function alarmOn(id) {
  if (alarmed === id) return;
  alarmed = id;
  alarmOff();
  ring();
  alarmTimer = setInterval(() => {
    const s = DATA.sos?.theirs;
    if (!s || s.id !== id || s.seen || s.ok) { alarmOff(); return; }
    ring();
  }, ALARM_EVERY);
}
// Місце з «Места», яке ввімкнув цей сигнал: оновлюється й у кишені — свіжіше за точку з шторки SOS
function livePlace(s) {
  const p = DATA.place?.theirs;
  if (!p?.loc || !p.at || p.sos !== s.id || Date.now() >= p.until || (s.locAt && s.locAt >= p.at)) return s;
  try {
    const x = JSON.parse(p.loc);
    return Number.isFinite(x.lat) ? { ...s, lat: x.lat, lon: x.lon, acc: x.acc, locAt: p.at, live: p.until } : s;
  } catch {
    return s;
  }
}

function theirCard(raw) {
  const s = livePlace(place(raw));
  const me = who();
  if (s.ok) {
    if (!okLive(s)) return null;
    clearTimeout(okTimer);
    okTimer = setTimeout(paintSos, s.ok + OK_SHOW - Date.now());
    return h('div', { class: 'sos-card is-ok', role: 'status' },
      h('p', {}, h('b', {}, 'Отбой ❤️ '), `${pressed(me.partner)} «Всё хорошо» в ${hhmm(s.ok)} (сигнал был в ${hhmm(s.at)})`),
      h('button', {
        type: 'button', class: 'btn sos-close',
        onclick: () => { try { localStorage.setItem(OK_CLOSED, s.id); } catch { /* приватне вікно — сховається за годину */ } paintSos(); },
      }, 'Понятно'));
  }
  if (!s.seen) alarmOn(s.id);
  // Точність і коли місце оновилось — щоб було видно, наскільки точка свіжа
  const mapMeta = [s.acc ? `±${s.acc} м` : '', s.locAt ? (s.live ? ago(s.locAt) : hhmm(s.locAt)) : ''].filter(Boolean).join(', ');
  const seenBtn = s.seen ? h('p', { class: 'sos-meta' }, `Ты отметил${me.youOpened === 'открыла' ? 'а' : ''}, что видишь ✓`)
    : h('button', {
      type: 'button', class: 'btn btn-primary sos-seen',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        // Побачив — тиша одразу, навіть якщо відмітка не пішла (нема зв'язку)
        alarmOff();
        try { await send(`sos/${s.id}/seen`, 'POST'); } catch { toast('Не отправилось — нет связи'); }
        loadSos();
      },
    }, 'Вижу');
  return h('div', { class: 'sos-card', role: 'alert' },
    h('p', { class: 'sos-title' }, '🚨 Нужна помощь'),
    h('p', { class: 'sos-meta' }, `${pressed(me.partner)} ${ago(s.at)}`),
    s.lat != null
      ? h('a', { class: 'btn sos-map', href: mapUrl(s), target: '_blank', rel: 'noopener' }, `📍 На карте${mapMeta ? ` (${mapMeta})` : ''}`)
      : h('p', { class: 'sos-meta' }, '📍 Места пока нет'),
    s.live ? h('p', { class: 'sos-meta' }, `Место обновляется до ${hhmm(s.live)}`) : null,
    s.audio ? voiceBtn(s) : h('p', { class: 'sos-meta' }, '🎙 Голосового пока нет'),
    seenBtn);
}

// Що вже показали на своїй картці — щоб помітити мить, коли прийшло «увидел»
let lastMine = null;

function mineCard(s) {
  const me = who();
  if (s.ok) return null;
  const ok = h('button', {
    type: 'button', class: 'btn sos-ok',
    onclick: async (e) => {
      e.currentTarget.disabled = true;
      try { await send(`sos/${s.id}/ok`, 'POST'); toast('Отбой отправлен ❤️'); } catch { toast('Не отправилось — нет связи'); }
      loadSos();
    },
  }, 'Отбой: всё хорошо');
  const she = me.partnerOpened === 'открыла';
  // «Увидел» щойно прийшло, поки екран відкритий, — плашка підстрибує, телефон коротко вібрує
  const fresh = !!s.seen && lastMine?.id === s.id && !lastMine.seen;
  lastMine = { id: s.id, seen: s.seen || null };
  if (fresh) navigator.vibrate?.([120, 80, 120]);
  const saw = s.seen
    ? h('p', { class: `sos-badge is-seen${fresh ? ' is-new' : ''}` }, `✓ ${cap(me.partner)} ${she ? 'увидела' : 'увидел'} в ${hhmm(s.seen)}`)
    : h('p', { class: 'sos-badge is-wait' }, `${cap(me.partner)} ещё не ${she ? 'видела' : 'видел'}`);
  return h('div', { class: 'sos-card is-mine', role: 'status' },
    h('p', {}, h('b', {}, '🆘 Сигнал отправлен '), `в ${hhmm(s.at)}`),
    saw,
    ok);
}

// Картки вгорі «Писем»: чужий сигнал важливіший за все; свій — щоб бачити, чи дійшло, і дати відбій
export function sosBox() {
  const st = DATA.sos || {};
  const theirs = st.theirs ? theirCard(st.theirs) : null;
  const mine = st.mine ? mineCard(st.mine) : null;
  return h('div', { class: 'sos-box' }, theirs, mine);
}

// Нова точка з «Места» — перемалювати «На карте»
document.addEventListener('radovalka:place', () => { if (DATA.sos?.theirs && !DATA.sos.theirs.ok) paintSos(); });

export function paintSos() {
  const box = document.querySelector('.sos-box');
  if (box) box.replaceWith(sosBox());
  // Блок «Я в порядке» згортається, поки є картка SOS
  document.dispatchEvent(new Event('radovalka:sos'));
}

// Наперед дати дозволи на місце й мікрофон — щоб у біді не питало
export async function sosCheck() {
  const res = [];
  await new Promise((done) => {
    if (!navigator.geolocation) { res.push('📍 нет'); done(); return; }
    navigator.geolocation.getCurrentPosition(() => { res.push('📍 место ✓'); done(); }, () => { res.push('📍 место — нет разрешения'); done(); }, { timeout: 15000 });
  });
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    res.push('🎙 микрофон ✓');
  } catch {
    res.push('🎙 микрофон — нет разрешения');
  }
  toast(res.join(', '));
}
