// Пристрої (dev/docs/e2e-keys-plan.md, кроки 1–2): у кожного браузера — своя пара ECDH P-256, приватна половина
// неізвлекаєма (IndexedDB). Новий пристрій без секрету показує 6 смайлів; привязаний звіряє їх і передає секрет,
// зашифрований під ECDH цього пристрою, — сервер бачить лише відкриті ключі й шифротекст.
// Крок 3: привязаний пристрій ходить своїм токеном (сервер знає лише відбиток), стати привязаним без підтвердження
// можна, лише довівши секрет; новий звіряє отриманий секрет із відбитком доказу — чужий не візьме.
// Поки що — лише тестова пара й локальний тест пристроїв (devicesOn в api.js)
import { h, toast, cap, hhmm, dayMonth } from './ui.js';
import { get, send, devicesOn, getKey, isTestKey, tokenFor, setToken, dialerOn, dialerHere, dialerTokOn, dialSaved, saveDialer } from './api.js';
import { getSecret, setSecret, SECRET_RE } from './seal.js';
import { DATA } from './data.js';

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const idKey = (side) => `radovalka:device:${side}`;
const myId = (side = DATA.side) => { try { return localStorage.getItem(idKey(side)); } catch { return null; } };

// 64 смайли, що легко назвати вголос; 8 штук = 48 біт відбитка відкритого ключа (підібрати ключ під чужий код — не за добу)
const EMOJI = [...'🐶🐱🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦉🦄🐝🐞🦋🐢🐍🐙🦀🐬🐳🦈🐘🦒🦓🐪🦔🌵🌲🌻🌹🍄🌙⭐🔥🌈💧🍎🍋🍉🍇🍓🍒🍍🥕🌽🍕🍩🎂🎈🎁⚽🎸🚀⚓🔑🔔🎩💎']
  .filter((c) => !/[‍️]/.test(c));
export async function emojiOf(pub) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', unb64u(pub)));
  let bits = 0n;
  for (let i = 0; i < 6; i++) bits = (bits << 8n) | BigInt(d[i]);
  return Array.from({ length: 8 }, (_, i) => EMOJI[Number((bits >> BigInt(42 - i * 6)) & 63n)]);
}
// Два рядки по 4 — легше звіряти вголос
const codeText = (e) => `${e.slice(0, 4).join(' ')}\n${e.slice(4).join(' ')}`;

// Доказ секрету: HKDF(секрет) з окремою міткою — з нього секрет не дістати, а сервер звіряє лише відбиток
async function proofOf(secret) {
  const k = await crypto.subtle.importKey('raw', unb64u(secret), 'HKDF', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode('radovalka-verify-v1') }, k, 256));
}
const hexOf = async (text) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))), (x) => x.toString(16).padStart(2, '0')).join('');
// Токен придумує сам пристрій; тестова пара — з «test-», як і її ключі (Звонилка й адреса сервера дивляться на це)
const newToken = () => `${isTestKey(getKey()) ? 'test-' : ''}dev-${b64u(crypto.getRandomValues(new Uint8Array(32)))}`;
const waitSlot = () => `radovalka:dtoken-wait:${String(getKey() || '').slice(0, 10)}`;

// IndexedDB: пара ключів на половину (на одному телефоні бувають обидві)
function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('radovalka-keys', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('dev');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function idbDo(mode, fn) {
  const db = await idb();
  return new Promise((ok, no) => {
    const tx = db.transaction('dev', mode);
    const req = fn(tx.objectStore('dev'));
    tx.oncomplete = () => { db.close(); ok(req?.result); };
    tx.onerror = () => { db.close(); no(tx.error); };
  });
}
// Один виклик на половину: два паралельні (start() буває вдруге) інакше зробили б дві різні пари й два записи на сервері
const pairs = {};
function myPair(side = DATA.side) {
  pairs[side] ||= (async () => {
    let pair = await idbDo('readonly', (st) => st.get(side));
    if (!pair) {
      pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
      await idbDo('readwrite', (st) => st.put(pair, side));
    }
    return pair;
  })().catch((e) => { delete pairs[side]; throw e; });
  return pairs[side];
}
const pubOf = async (pair) => b64u(await crypto.subtle.exportKey('raw', pair.publicKey));

// Спільний AES-ключ двох пристроїв: ECDH → HKDF (сіль — id нового пристрою)
async function shared(privateKey, otherPub, id) {
  const pub = await crypto.subtle.importKey('raw', unb64u(otherPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, privateKey, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(id), info: enc.encode('radovalka-enrol-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Секрет, загорнутий привязаним пристроєм (wrap = iv ‖ AES-GCM) під спільний ключ з ним
async function unwrap(d, id) {
  const pair = await myPair();
  const k = await shared(pair.privateKey, d.wpub, id);
  const raw = unb64u(d.wrap);
  return b64u(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12)));
}

function deviceName() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Устройство';
  const br = /EdgA?\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, br].filter(Boolean).join(' · ');
}

// have — у цього пристрою вже є секрет: стає привязаним одразу (з доказом секрету); інакше — чекає підтвердження
async function register(have) {
  const pair = await myPair();
  const token = newToken();
  const body = { pub: await pubOf(pair), name: deviceName(), have, th: await hexOf(token) };
  if (have) body.proof = await proofOf(getSecret());
  const r = await send('devices', 'POST', body);
  try {
    localStorage.setItem(idKey(DATA.side), r.id);
    if (have) setToken(token); else localStorage.setItem(waitSlot(), token);
  } catch { /* приватне вікно */ }
  return r.id;
}

// Крок 5: токен для Звонилки на цьому телефоні видає Радовалка своїм токеном — у намірі S.tok поряд із S.key
// (call.js openDialer, place.js handOff). Свій відкритий ключ запису Звонилки — сталий: повторна видача оновлює той самий
// запис (сервер звіряє side+pub), а не плодить нові. Лише там, де Звонилка є напевно за мітками самого телефона
// (api.js dialerHere), — запис Звонилки на сервері не доказ: він міг бути з іншого телефона цієї половини
let minting = null;
async function prepDialer(list) {
  if (!dialerTokOn() || !dialerOn() || !dialerHere() || !tokenFor() || !getSecret()) return;
  const saved = dialSaved();
  if (saved?.t && list.some((d) => d.id === saved.id && d.state === 'ok')) return;
  minting ||= (async () => {
    let pub = saved?.pub;
    if (!pub) pub = await pubOf(await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']));
    const t = newToken();
    const r = await send('devices', 'POST', { pub, th: await hexOf(t), have: true, proof: await proofOf(getSecret()), name: 'Android · Звонилка', child: true });
    saveDialer({ t, id: r.id, pub });
  })().catch(() => { /* наступного запуску */ }).finally(() => { minting = null; });
  await minting;
}
// Перший дзвінок через Звонилку йде ще без токена; повернулись у Радовалку — видати, щоб наступний ніс S.tok
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !dialerTokOn() || dialSaved()?.t || !dialerHere() || !tokenFor()) return;
  get('devices').then((r) => prepDialer(r.devices || [])).catch(() => { /* наступного разу */ });
});

// Після завантаження: привязаний (є секрет) — записати себе; новий (секрету нема, а в пари вже є пристрої) — просити доступ
// Поки один запуск триває — другий чекає його ж (інакше два записи одного телефона)
let booting = null;
export function devicesBoot() {
  booting ||= bootOnce().finally(() => { booting = null; });
  return booting;
}
// Чим скінчилось: ok — є токен; wait — чекаємо підтвердження (вікно зі смайлами); none — пара без шифру й без
// привязаних (нема в кого просити); nocrypto — браузер не вміє; off — пристрої вимкнені; refused — сервер відповів, але не пустив (429, 403…); error — нема звʼязку тощо
async function bootOnce() {
  if (!devicesOn()) return 'off';
  if (!window.indexedDB || !crypto.subtle) return 'nocrypto';
  try {
    const pub = await pubOf(await myPair());
    if (getSecret()) {
      try {
        // Токена нема (ще не записаний, відключили, сховище чистили) — записатись із доказом секрету
        let list = tokenFor() ? (await get('devices')).devices : [];
        if (!tokenFor()) { await register(true); list = (await get('devices')).devices; }
        // Ключ пристрою міг змінитись (чистили IndexedDB) — токен від старого запису: записатись заново ним же
        // (крок 5: без токена — лише смайли); новий токен ляже замість старого
        if (!list.some((d) => d.me && d.pub === pub)) { await register(true); list = (await get('devices')).devices; }
        waitingNudge(list);
        prepDialer(list);
        return 'ok';
      } catch (e) {
        // Секрет на цьому телефоні не той, що в пари (403 proof) — не глухий кут: просити підтвердження,
        // з ним прийде справжній секрет
        if (e?.status !== 403) throw e;
      }
    }
    // Пара не шифрує й без привязаних (локальні тести, відкритий текст) — нема в кого просити.
    // Шифрує, а привязаних ще нема (запрошення без секрету) — чекати: перший телефон із секретом побачить запит
    const { hasOk, sealed } = await get('devices');
    if (!hasOk && !sealed) return 'none';
    const id = myId();
    const mine = id ? await send(`devices/${id}`, 'GET').catch(() => null) : null;
    showWaiting(mine?.state === 'wait' && mine.pub === pub ? id : await register(false), !hasOk);
    return 'wait';
  } catch (e) {
    return e?.status ? 'refused' : 'error';
  }
}

// Браузер без IndexedDB чи WebCrypto (дуже старий, деякі вбудовані) — підключити не можна, а ключем уже не пускає
export function enrolFailed() {
  if (document.querySelector('.dev-wait')) return;
  document.body.append(h('div', { class: 'ask dev-wait', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Подключить устройство' },
    h('div', { class: 'ask-card dev-card' },
      h('h2', { class: 'title' }, '🔐 Здесь не подключить'),
      h('p', { class: 'dev-sub' }, 'Радовалка открывается только на подключённых устройствах, а этот браузер не умеет их подключать. Открой её в Chrome.'))));
}

// Крок 4: сервер пускає ключем із посилання лише в привязку — записати цей пристрій зараз.
// side — з відповіді сервера (за ключем): boot ще не дав DATA.side, а там типове 'vona' — інакше «його» телефон зробив
// би пару ключів «її» половини, а після старту ще одну (два записи). Вікно очікування — без ✕: за ним порожньо
let required = false;
export async function enrolHere(side) {
  if (side) DATA.side = side;
  required = true;
  const state = await devicesBoot();
  return state === 'ok' && tokenFor() ? 'ok' : state;
}

// Хтось чекає підтвердження — тост із кнопкою (раз на пристрій)
function waitingNudge(devices) {
  const wait = devices.filter((d) => d.state === 'wait');
  const key = 'radovalka:device-nudged';
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(key)) || []; } catch { /* нічого */ }
  const fresh = wait.filter((d) => !seen.includes(d.id));
  if (!fresh.length) return;
  try { localStorage.setItem(key, JSON.stringify([...seen, ...fresh.map((d) => d.id)].slice(-20))); } catch { /* нічого */ }
  toast('🔐 Новое устройство просит доступ', { label: 'Проверить', run: () => openDevices() }, 9000);
}

// Новий пристрій: смайли, підказка, опитування — підтвердили → секрет у сховище й перезапуск
function showWaiting(id, alone = false) {
  if (document.querySelector('.dev-wait')) return;
  const code = h('p', { class: 'dev-code', 'aria-label': 'Код устройства' });
  const note = h('p', { class: 'dev-note' }, alone
    ? 'Подключённых устройств пока нет. Открой Радовалку по полной ссылке на телефоне, где она уже работает: там появится «Новое устройство просит доступ» — нажми «Проверить» и сверь смайлы.'
    : 'Открой Радовалку на телефоне, где она уже работает (твоём или партнёра): меню → «Устройства» → «Подтвердить» и сверь смайлы.');
  let timer = 0;
  const close = () => { clearInterval(timer); el.remove(); };
  const el = h('div', { class: 'ask dev-wait', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Подключить устройство' },
    h('div', { class: 'ask-card dev-card' },
      required ? null : h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
      h('h2', { class: 'title' }, '🔐 Подключить это устройство'),
      h('p', { class: 'dev-sub' }, required
        ? 'Радовалка открывается только на подключённых устройствах. Подтверди это с уже подключённого.'
        : 'Письма зашифрованы. Чтобы читать их здесь, подтверди это устройство с уже подключённого.'),
      code, note,
      h('p', { class: 'dev-state', 'aria-live': 'polite' }, 'Ждём подтверждения…')));
  document.body.append(el);
  myPair().then(pubOf).then(emojiOf).then((e) => { code.textContent = codeText(e); }).catch(() => {});
  const poll = async () => {
    if (!el.isConnected) return;
    try {
      const d = await send(`devices/${id}`, 'GET');
      if (d.state !== 'ok' || !d.wrap) return;
      clearInterval(timer);
      const secret = await unwrap(d, id).catch(() => '');
      // Секрет має збігтися з тим, яким уже шифрує пара (відбиток доказу на сервері): чужий підсунутий — ні
      const real = SECRET_RE.test(secret) && !!d.vh && await proofOf(secret).then(hexOf) === d.vh;
      if (!real) {
        el.querySelector('.dev-state').textContent = 'Ключ не подошёл. Закрой окно и подключи устройство ещё раз.';
        return;
      }
      setSecret(secret);
      try { setToken(localStorage.getItem(waitSlot())); localStorage.removeItem(waitSlot()); } catch { /* нічого */ }
      el.querySelector('.dev-state').textContent = 'Подключено ✓';
      toast('Устройство подключено 🔐');
      setTimeout(() => location.reload(), 900);
    } catch (e) {
      if (e?.status === 404) { clearInterval(timer); el.querySelector('.dev-state').textContent = 'Запрос отклонён или устарел. Открой ссылку заново.'; }
    }
  };
  timer = setInterval(poll, 3000);
  poll();
}

// Коли заходило: «сегодня в 06:11», «вчера в 22:02», «7 декабря»
const day = (t) => dayMonth(t);
function ago(t) {
  const d = new Date(t).toDateString();
  const y = new Date(Date.now() - 864e5).toDateString();
  return d === new Date().toDateString() ? `сегодня в ${hhmm(t)}` : d === y ? `вчера в ${hhmm(t)}` : dayMonth(t);
}

// Список пристроїв обох половин; у тих, що чекають, — «Подтвердить» (лише з пристрою, що має секрет)
export async function openDevices() {
  document.querySelector('.dev-list')?.remove();
  const list = h('div', { class: 'dev-rows' }, h('p', { class: 'dev-note' }, 'Загружаю…'));
  const close = () => el.remove();
  const el = h('div', { class: 'ask dev-list', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Устройства' },
    h('div', { class: 'ask-card dev-card' },
      h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
      h('h2', { class: 'title' }, '🔐 Устройства'),
      h('p', { class: 'dev-sub' }, 'Новое устройство получит ключ переписки только после подтверждения.'),
      list));
  document.body.append(el);
  const paint = async () => {
    let devices = [];
    let linkKey = {};
    let strict = false;
    try { ({ devices, linkKey = {}, strict = false } = await get('devices')); } catch { list.replaceChildren(h('p', { class: 'dev-note' }, 'Нет связи')); return; }
    const whose = (d) => (d.side === DATA.side ? 'Твоё' : (DATA.side === 'vin' ? 'Её' : 'Его'));
    // Звонилка, заведена Радовалкою телефона, — рядком усередині того телефона, не окремим пристроєм
    const parentOf = (d) => d.by && /Звонилка/.test(d.name || '') && devices.find((x) => x.id === d.by && x.state === 'ok');
    const kidsOf = (d) => devices.filter((x) => x.state === 'ok' && parentOf(x) === d);
    const row = (d) => {
      const name = d.name || 'устройство';
      const state = d.me ? 'это устройство' : d.state === 'wait' ? `просит доступ · ${ago(d.created)}`
        : `${d.seen ? cap(ago(d.seen)) : 'ещё не заходило'} · с ${day(d.created)}`;
      // Крок 5: відключений сам по секрету не повернеться — кнопка лише тоді (раніше «Отключить» було б для вигляду)
      const ok = d.state === 'wait' && getSecret()
        ? h('button', { type: 'button', class: 'btn btn-star dev-ok', onclick: () => confirmDevice(d, paint) }, 'Подтвердить')
        : d.state === 'ok' && !d.me && strict
          ? h('button', { type: 'button', class: 'btn dev-off', onclick: () => askOff(d, `${whose(d)} · ${name}`, devices, paint) }, 'Отключить') : null;
      const kids = kidsOf(d).map((k) => h('span', { class: 'dev-kid' }, `📞 Звонилка — ${k.seen ? ago(k.seen) : 'ещё не звонила с новым ключом'}`));
      return h('div', { class: `dev-row${d.state === 'wait' ? ' is-wait' : ''}${d.me ? ' is-me' : ''}` },
        h('span', { class: 'dev-ic', 'aria-hidden': 'true' }, /Android|iPhone/.test(d.name) ? '📱' : '💻'),
        h('span', { class: 'dev-main' }, h('b', {}, d.state === 'wait' ? `${whose(d)} · ${name}` : name), h('span', {}, state), ...kids), ok);
    };
    // Спершу це устройство, далі — хто заходив найсвіжіше; давні (місяць без входу) — під «Ещё»
    const order = (a, b) => (b.me - a.me) || ((b.seen || b.created) - (a.seen || a.created));
    const OLD = 30 * 864e5;
    const group = (side, title, open) => {
      const all = devices.filter((d) => d.side === side && d.state === 'ok' && !parentOf(d)).sort(order);
      if (!all.length) return null;
      const fresh = all.filter((d) => d.me || Date.now() - (d.seen || d.created) < OLD);
      const old = all.filter((d) => !fresh.includes(d));
      const last = Math.max(...all.map((d) => d.seen || d.created));
      return h('details', { class: 'dev-group', open },
        h('summary', { class: 'dev-sum' }, h('b', {}, title), h('span', {}, `${all.length} · ${ago(last)}`)),
        h('div', { class: 'dev-rows' }, ...fresh.map(row),
          old.length ? h('details', { class: 'dev-old' }, h('summary', {}, `Ещё ${old.length} — больше месяца не открывались`), ...old.map(row)) : null));
    };
    const wait = devices.filter((d) => d.state === 'wait').map(row);
    const other = DATA.side === 'vin' ? 'vona' : 'vin';
    const parts = [
      wait.length ? h('div', { class: 'dev-rows dev-waiting' }, h('p', { class: 'dev-head' }, 'Ждут подтверждения'), ...wait) : null,
      group(DATA.side, 'Мои', true),
      group(other, DATA.side === 'vin' ? 'Её' : 'Его', false),
    ].filter(Boolean);
    list.replaceChildren(...(parts.length ? parts : [h('p', { class: 'dev-note' }, 'Пока пусто')]), linkNote(linkKey));
  };
  paint();
}

// Що станеться: Звонилку, заведену Радовалкою телефона, та Радовалка заведе знову; відключити телефон — його Радовалку
const offText = (d, devices) => {
  const parent = d.by && devices.find((x) => x.id === d.by && !/Звонилка/.test(x.name || ''));
  if (/Звонилка/.test(d.name || '') && parent) return `Радовалка этого телефона («${parent.name}») подключит её снова при следующем открытии. Чтобы отключить телефон совсем — отключи его Радовалку, Звонилка отключится вместе с ней.`;
  const kids = devices.some((x) => x.by === d.id && /Звонилка/.test(x.name || ''));
  return `Оно перестанет открывать Радовалку${kids ? ', и Звонилка этого телефона тоже' : ''}. Вернуть можно будет только подтверждением смайлами с подключённого устройства.`;
};
// Відключити (своє чи партнера): повернути — лише смайлами з підключеного; власнику сервер шле push
function askOff(d, label, devices, done) {
  const close = () => el.remove();
  const go = async () => {
    try { await send(`devices/${d.id}`, 'DELETE'); toast('Отключено 🔐'); } catch { toast('Не получилось — нет связи'); }
    close();
    done?.();
  };
  const el = h('div', { class: 'ask dev-confirm', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Отключить устройство' },
    h('div', { class: 'ask-card dev-card' },
      h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
      h('h2', { class: 'title' }, `Отключить «${label}»?`),
      h('p', { class: 'dev-sub' }, offText(d, devices)),
      h('div', { class: 'dev-actions' },
        h('button', { type: 'button', class: 'btn dev-no', onclick: close }, 'Отмена'),
        h('button', { type: 'button', class: 'btn btn-star dev-off-yes', onclick: go }, 'Отключить'))));
  document.body.append(el);
}

// Хто ще ходить ключем із посилання, а не своїм ключем пристрою (Звонилка поки завжди так)
function linkNote(lk) {
  const when = (t) => {
    const d = new Date(t);
    const today = d.toDateString() === new Date().toDateString();
    return today ? `сегодня в ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  };
  const parts = [['vin', DATA.side === 'vin' ? 'ты' : 'он'], ['vona', DATA.side === 'vona' ? 'ты' : 'она']]
    .filter(([s]) => lk[s]?.at)
    .map(([s, who]) => `${who} — ${when(lk[s].at)}${lk[s].who === 'dialer' ? ' (Звонилка)' : ''}`);
  if (!parts.length) return h('p', { class: 'dev-note dev-link' }, 'По ссылке без своего ключа устройства не заходили.');
  return h('p', { class: 'dev-note dev-link' }, `По ссылке без своего ключа устройства заходили: ${parts.join(', ')}.`);
}

// Звірка смайлів і передача секрету під ECDH нового пристрою
async function confirmDevice(d, done) {
  const code = codeText(await emojiOf(d.pub));
  const close = () => el.remove();
  const yes = async () => {
    try {
      const pair = await myPair();
      const k = await shared(pair.privateKey, d.pub, d.id);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, unb64u(getSecret())));
      const out = new Uint8Array(12 + ct.length);
      out.set(iv);
      out.set(ct, 12);
      await send(`devices/${d.id}`, 'PUT', { wrap: b64u(out), wpub: await pubOf(pair) });
      toast('Подтверждено — устройство подключится через пару секунд 🔐');
      close();
      done?.();
    } catch (e) {
      toast(e?.status === 403 ? 'Это устройство ещё не записано — открой Радовалку заново' : e?.status === 409 ? 'Уже подтверждено' : 'Не получилось — нет связи');
    }
  };
  const no = async () => {
    try { await send(`devices/${d.id}`, 'DELETE'); toast('Отказано'); } catch { toast('Не получилось — нет связи'); }
    close();
    done?.();
  };
  const el = h('div', { class: 'ask dev-confirm', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Подтвердить устройство' },
    h('div', { class: 'ask-card dev-card' },
      h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
      h('h2', { class: 'title' }, 'Сверь смайлы'),
      h('p', { class: 'dev-sub' }, `${d.name || 'Устройство'} показывает на экране:`),
      h('p', { class: 'dev-code' }, code),
      h('p', { class: 'dev-note' }, 'Совпадают точно и по порядку — подтверждай. Нет — это чужое устройство, откажи.'),
      h('div', { class: 'dev-actions' },
        h('button', { type: 'button', class: 'btn dev-no', onclick: no }, 'Не совпадают'),
        h('button', { type: 'button', class: 'btn btn-star dev-yes', onclick: yes }, 'Совпадают'))));
  document.body.append(el);
}
