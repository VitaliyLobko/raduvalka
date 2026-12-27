// Звʼязок із сервером: ключ приходить у посиланні після # і зберігається лише на цьому телефоні
import { toast } from './ui.js';
import { openDeep, sealBody, setSecret, openBlob } from './seal.js';
// Адреса сервера, місце ключа й токена — у apibase.js; ранні запити — у шапці index.html; тестова пара (ключ test-) — свій сервер
import { STORE, isTestKey, apiFor, tokenSlot } from './apibase.js';

export { isTestKey };
// Половина цього телефону — щоб index.html увімкнув тему ще до першого кадру
const SIDE = 'radovalka:side';

// Ключ із посилання «…/#ключ.секрет», «…/#ключ» (чи старого «…#k=ключ») або просто ключ
export function parseKey(text) {
  const s = String(text || '').trim();
  const m = s.match(/(?:^|#)([A-Za-z0-9_-]{20,}).[A-Za-z0-9_-]{43}$/)
    || s.match(/[#&?]k=([A-Za-z0-9_-]{20,})/)
    || s.match(/#([A-Za-z0-9_-]{20,})$/)
    || s.match(/^([A-Za-z0-9_-]{20,})$/);
  return m ? m[1] : null;
}

// На Android дзвонить «Звонилка» (окремий застосунок). Виявилось, що її нема, — 10 хвилин дзвонимо тут, потім пробуємо знову
let noDialer = 0;
// Звонилка (Android): APK у релізі hobby-planner, оновлюється сама
export const DIALER_APK = 'https://github.com/VitaliyLobko/hobby-planner/releases/download/zvonilka/zvonilka.apk';
export const dialerOn = () => /Android/.test(navigator.userAgent) && Date.now() > noDialer;
export const skipDialer = () => { noDialer = Date.now() + 600e3; };
// Звонилка на цьому телефоні вже слала місце («Место» → точка by:'dialer'): вона нова й дозвіл на місце має.
// Лише тоді «Нужна помощь» віддає їй місце — стара Звонилка чи запит дозволу посеред біди перекрили б шторку SOS
const DIALER_PLACE = 'radovalka:dialer-place';
export const dialerPlaces = () => { try { return dialerOn() && localStorage.getItem(DIALER_PLACE) === '1'; } catch { return false; } };
export const markDialerPlaces = () => { try { localStorage.setItem(DIALER_PLACE, '1'); } catch { /* приватне вікно */ } };
// Радовалка відкривала Звонилку (call.js openDialer, place.js handOff): нема її — Chrome за мить відкриє ?do=nodialer
// чи ?do=noplace, і мітку знято (app.js). Лишилась довше пів хвилини — Звонилка на цьому телефоні є
const DIALER_TRIED = 'radovalka:dialer-tried';
export const markDialerTried = () => { try { if (!localStorage.getItem(DIALER_TRIED)) localStorage.setItem(DIALER_TRIED, String(Date.now())); } catch { /* приватне вікно */ } };
export const dialerGone = () => { try { localStorage.removeItem(DIALER_TRIED); } catch { /* приватне вікно */ } };
export const dialerHere = () => {
  if (dialerPlaces()) return true;
  try { const t = Number(localStorage.getItem(DIALER_TRIED)) || 0; return t > 0 && Date.now() - t > 30e3; } catch { return false; }
};
// Токен для Звонилки від Радовалки (js/devices.js prepDialer). Лежить під ключем пари: {t, id, pub}
// У всіх з 07.12.2026 (крок 5, п.2); локально лише з прапорцем свого тесту — решта тестів не заводить зайвих записів
export const dialerTokOn = () => !['127.0.0.1', 'localhost'].includes(location.hostname) || trialOn('radovalka:dialer-tok');
const dialSlot = () => `radovalka:dialer-tok:${String(getKey() || '').slice(0, 10)}`;
export const dialSaved = () => { try { return JSON.parse(localStorage.getItem(dialSlot()) || 'null'); } catch { return null; } };
export const saveDialer = (v) => { try { localStorage.setItem(dialSlot(), JSON.stringify(v)); } catch { /* приватне вікно */ } };
// Додаток до наміру Звонилці: S.tok — її токен (Звонилка 0.1.26 і старіші зайве поле пропускають)
export const dialerTokExtra = () => { const t = dialerTokOn() && dialSaved()?.t; return t ? `S.tok=${t};` : ''; };

// Секрет шифрування — друга частина посилання після крапки; на сервер не йде
export function parseSecret(text) {
  const m = String(text || '').trim().match(/(?:^|#)[A-Za-z0-9_-]{20,}.([A-Za-z0-9_-]{43})$/);
  return m ? m[1] : null;
}

// Нове на пробу: лише тестова пара; локально — тільки з прапорцем свого тесту, щоб решта тестів його не бачила
function trialOn(flag) {
  if (isTestKey(getKey())) return true;
  try {
    return ['127.0.0.1', 'localhost'].includes(location.hostname) && localStorage.getItem(flag) === '1';
  } catch {
    return false;
  }
}
// Моя відмітка коротко в рядку з його й 🔕 значком (js/checkin.js statusLine) — у всіх з 07.12.2026;
// локально лише з прапорцем свого тесту, щоб решта тестів бачила старий рядок
export const mineInlineOn = () => !['127.0.0.1', 'localhost'].includes(location.hostname) || trialOn('radovalka:mine-inline');
// Пристрої (dev/docs/e2e-keys-plan.md) — у всіх (захід 1, 07.12.2026); локально лише з прапорцем свого тесту:
// записаний секретом пристрій показав би вікно привязки решті тестів
export const devicesOn = () => !['127.0.0.1', 'localhost'].includes(location.hostname) || trialOn('radovalka:devices');
// «Место» (dev/docs/place-share-plan.md) — у всіх; локально лише з прапорцем свого тесту: рядок «Поделиться» в «＋»
// зсунув би плитки решти тестів
// «🌸 Цикл» (js/cycle.js) — у всіх з 08.12.2026; локально лише з прапорцем свого тесту: п'ята вкладка зсунула б решту тестів
export const cycleOn = () => !['127.0.0.1', 'localhost'].includes(location.hostname) || trialOn('radovalka:cycle');
export const placeOn = () => !['127.0.0.1', 'localhost'].includes(location.hostname) || trialOn('radovalka:place');

export function getKey() {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
}

export function setKey(key) {
  API = apiFor(key);
  try {
    if (key) localStorage.setItem(STORE, key);
    else { localStorage.removeItem(STORE); localStorage.removeItem(ALT); localStorage.removeItem(SIDE); }
  } catch { /* приватний режим — ключ житиме до закриття вкладки */ }
}

export function rememberSide(side) {
  try {
    localStorage.setItem(SIDE, side);
  } catch { /* приватний режим — тема прийде з сервера, як раніше */ }
}

// Другий ключ на тому ж телефоні (він перевіряє обидві половини): друге посилання не затирає перший ключ
const ALT = 'radovalka:key2';

export function getAltKey() {
  try {
    return localStorage.getItem(ALT);
  } catch {
    return null;
  }
}

export function swapKeys() {
  const key = getKey();
  const alt = getAltKey();
  if (!key || !alt) return;
  try {
    localStorage.setItem(STORE, alt);
    localStorage.setItem(ALT, key);
    API = apiFor(alt);
    // Другий ключ — друга половина
    const side = localStorage.getItem(SIDE);
    if (side) localStorage.setItem(SIDE, side === 'vin' ? 'vona' : 'vin');
  } catch { /* без сховища перемикати нічого */ }
}

// Посилання іншої пари (тестова в браузері зі справжньою чи навпаки) — затерло б ключ, секрет і PIN
export function mixedLink() {
  const key = parseKey(location.hash);
  const old = getKey();
  return !!key && !!old && isTestKey(key) !== isTestKey(old);
}
let refused = '';
// 'test' — відкрили тестове посилання там, де справжня пара; 'real' — навпаки
export const refusedLink = () => refused;

// Адреса сервера — за ключем, що буде в роботі: з посилання (якщо його приймемо) чи збереженим
export let API = apiFor((!mixedLink() && parseKey(location.hash)) || getKey());

// Ключ з адреси одразу прибираємо, щоб він не лишився в історії та на скриншотах
export function takeKeyFromUrl() {
  const key = parseKey(location.hash);
  if (!key) return;
  if (mixedLink()) {
    refused = isTestKey(key) ? 'test' : 'real';
    history.replaceState(null, '', location.pathname + location.search);
    return;
  }
  const old = getKey();
  try {
    if (old && old !== key) { localStorage.setItem(ALT, old); localStorage.removeItem(SIDE); }
  } catch { /* приватний режим */ }
  setKey(key);
  setSecret(parseSecret(location.hash));
  history.replaceState(null, '', location.pathname + location.search);
}

// Токен привязаного пристрою (js/devices.js, крок 3 e2e-keys-plan): ним телефон ходить замість ключа з посилання.
// Ключ лишається «хто я» (половина, кеш, тестова пара); у запит іде токен, якщо він є для цього ключа
export const tokenFor = (key = getKey()) => { try { return localStorage.getItem(tokenSlot(key)) || ''; } catch { return ''; } };
export const setToken = (t, key = getKey()) => { try { if (t) localStorage.setItem(tokenSlot(key), t); else localStorage.removeItem(tokenSlot(key)); } catch { /* приватне вікно */ } };
export const bearer = (key = getKey()) => tokenFor(key) || key;
// Запити повз request() (файли, XHR із прогресом): 401 при токені — пристрій відключили; забути токен і повторити з ключем
export const dropToken = (status, key = getKey()) => {
  if (status !== 401 || !tokenFor(key)) return false;
  setToken('', key);
  return true;
};
// Крок 4: сервер відповів «ключем — лише привязка» (link-only) — записати цей пристрій зараз (із секретом — сам,
// без нього — вікно смайлів). 'ok' — зʼявився токен, запит можна повторити; інакше — чим скінчилось (devices.js)
let enrolState = '';
export async function enrolOnLinkOnly(code, side) {
  if (code !== 'link-only') return '';
  const { enrolHere } = await import('./devices.js');
  enrolState = await enrolHere(side);
  return enrolState;
}
// Запит повз request() (XHR із прогресом): 401 при токені — забути його й ще раз ключем; link-only — записатись і ще раз
export async function retryAuth(run) {
  let err;
  try { return await run(); } catch (e) { err = e; }
  if (dropToken(err.status)) {
    try { return await run(); } catch (e) { err = e; }
  }
  if (await enrolOnLinkOnly(err.code, err.side) === 'ok') return run();
  throw err;
}
export async function authFetch(url, init = {}) {
  const go = () => fetch(url, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${bearer()}` } });
  let res = await go();
  if (dropToken(res.status)) res = await go();
  if (res.status === 403) {
    const j = await res.clone().json().catch(() => ({}));
    if (await enrolOnLinkOnly(j?.error, j?.side) === 'ok') res = await go();
  }
  return res;
}

// key — інший ключ лише для цього запиту (налагодження «Играть за двоих»); збережений не чіпаємо
// Відповідь, яку шапка index.html запитала ще до решти коду: лише той самий GET тим самим ключем, токеном
// і на ту саму адресу (розійдуться адреси в шапці й apibase.js — просто питаємо наново), раз і не старша 5 с
function takeEarly(path, init, key, tok) {
  const e = self.radovalkaEarly;
  if (!e?.res[path] || Object.keys(init).length || e.key !== key || e.tok !== tok || e.base !== apiFor(key)) return null;
  const res = e.res[path];
  delete e.res[path];
  return Date.now() - e.at <= 5000 ? res : null;
}

async function request(path, init = {}, key = getKey(), enrolled = false) {
  const tok = tokenFor(key);
  const res = await takeEarly(path, init, key, tok) || await fetch(`${apiFor(key)}/api/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${tok || key}`, ...(init.headers || {}) },
  });
  // Токен більше не діє (пристрій відключили) — забути його й повторити з ключем; це не «погане посилання»
  if (res.status === 401 && tok) {
    setToken('', key);
    return request(path, init, key, enrolled);
  }
  if (!res.ok) {
    // Код помилки з тіла ({ error }), щоб розрізнити причини з однаковим статусом
    const j = await res.json().catch(() => null);
    const code = j?.error || '';
    // Ключем — лише привязка: записати пристрій і повторити той самий запит (раз; лише свій ключ, не «за двоих»)
    if (!enrolled && key === getKey() && !/^devices(\/|$)/.test(path) && await enrolOnLinkOnly(code, j?.side) === 'ok') {
      return request(path, init, key, true);
    }
    throw Object.assign(new Error(`api ${res.status}`), { status: res.status, code, side: j?.side, enrol: code === 'link-only' ? enrolState : '' });
  }
  return res;
}

// Читання без зв'язку: останні відповіді цих запитів лежать у кеші телефона (Cache Storage — не localStorage:
// його 5 МБ ділять усі застосунки на цьому сайті). Нема мережі — віддаємо збережене і кажемо, що це воно
const DATA_CACHE = 'data-radovalka';
const OFFLINE_PATHS = /^(boot|letter|envelopes|feed(\?berry=1&call=1&ticket=1&safe=1&tarot=4&umb=1)?|plans|dice\?coupons=1|hot\/matches|wishes|cycle)$/;
let offline = false;
export const isOffline = () => offline;

function setOffline(v) {
  if (offline === v) return;
  offline = v;
  document.dispatchEvent(new CustomEvent('radovalka:offline', { detail: v }));
}

// Кожна половина (на одному телефоні може бути дві) — своє збережене; ключ у назву не кладемо, лише його відбиток
let printFor = '';
let print = '';
async function keyPrint() {
  const key = getKey() || '';
  if (printFor !== key) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    print = Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
    printFor = key;
  }
  return print;
}
const dataUrl = async (path) => `${API}/api/${path}?saved=${await keyPrint()}`;

export async function get(path, { key } = {}) {
  // Чужим ключем — без кешу телефона: збережене лишається своєї половини
  if (key) return openDeep(await (await request(path, {}, key)).json());
  if (!OFFLINE_PATHS.test(path) || !self.caches) return openDeep(await (await request(path)).json());
  try {
    const text = await (await request(path)).text();
    caches.open(DATA_CACHE).then(async (c) => c.put(await dataUrl(path), new Response(text))).catch(() => {});
    setOffline(false);
    // У кеші — як прийшло (зашифроване); розшифровуємо лише в памʼяті
    return openDeep(JSON.parse(text));
  } catch (e) {
    // Сервер відповів помилкою (401, 500) — це не «нема зв'язку», старе не підсовуємо
    if (e.status) throw e;
    const hit = await caches.open(DATA_CACHE).then(async (c) => c.match(await dataUrl(path))).catch(() => null);
    if (!hit) throw e;
    setOffline(true);
    return openDeep(await hit.json());
  }
}

// Вихід на цьому телефоні — збережені листи теж геть
export const forgetSaved = () => (self.caches ? caches.delete(DATA_CACHE).catch(() => {}) : Promise.resolve());

// Запит, результат якого потрібен одразу (надіслати, видалити): помилку ловить той, хто кличе.
// timeout — для черги без зв'язку: на слабкому сигналі fetch висить хвилинами, обрив = «нема зв'язку» (без status)
export async function send(path, method, plain, { timeout, key, keepalive } = {}) {
  const body = await sealBody(path, plain);
  const ctl = timeout ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await request(path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      ...(ctl ? { signal: ctl.signal } : {}),
      // Вкладку закривають — запит має дійти й без неї
      ...(keepalive ? { keepalive: true } : {}),
    }, key || getKey());
    return await openDeep(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

// Файл із ключем, без кешу (голос «Нужна помощь» у телефоні не зберігаємо)
export async function getBlob(path) {
  return openBlob(await (await request(path, { cache: 'no-store' })).blob());
}

// Запис — у фоні: інтерфейс уже показав зміну, сервер лише наздоганяє
export async function save(path, plain) {
  const body = await sealBody(path, plain);
  return request(path, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => toast('Не сохранилось — нет связи'));
}

// Фото з версією (час заливки) живуть у кеші телефона: та сама версія — без мережі й без перевірок.
// Назва кешу — не з префіксів інших застосунків на цьому сайті, їх activate її не прибере
const IMG_CACHE = 'img-radovalka';
const imgKey = (name, v) => `${API}/api/img/${name}?v=${v}`;

export async function imageUrl(name, v, store = IMG_CACHE) {
  // У кеші — як прийшло (зашифроване); розшифровуємо лише для показу
  if (!v || !self.caches) return URL.createObjectURL(await openBlob(await (await request(`img/${name}`)).blob()));
  const cache = await caches.open(store).catch(() => null);
  const hit = await cache?.match(imgKey(name, v)).catch(() => null);
  if (hit) return URL.createObjectURL(await openBlob(await hit.blob()));
  const blob = await (await request(`img/${name}?v=${v}`)).blob();
  cache?.put(imgKey(name, v), new Response(blob, { headers: { 'content-type': blob.type } })).catch(() => {});
  return URL.createObjectURL(await openBlob(blob));
}

// Лише з кешу телефона, без мережі: нема — null
export async function cachedImageUrl(name, v) {
  if (!v || !self.caches) return null;
  try {
    const hit = await (await caches.open(IMG_CACHE)).match(imgKey(name, v));
    return hit ? URL.createObjectURL(await openBlob(await hit.blob())) : null;
  } catch {
    return null;
  }
}

// Прибрати з кешу старі версії: keep — пари [імʼя, версія], які зараз потрібні
export async function dropStaleImages(keep) {
  try {
    const want = new Set(keep.filter(([, v]) => v).map(([n, v]) => imgKey(n, v)));
    const cache = await caches.open(IMG_CACHE);
    for (const req of await cache.keys()) if (!want.has(req.url)) await cache.delete(req);
  } catch { /* кеш недоступний — нічого прибирати */ }
}

// Фото хотілок — свій кеш (dropStaleImages їх не знає): назва нова на кожну заливку, тож версія не потрібна
const WISH_CACHE = 'wish-img-radovalka';
export const wishImageUrl = (name) => imageUrl(name, 1, WISH_CACHE);
// Прибрати фото хотілок, яких уже нема
export async function dropWishImages(names) {
  try {
    const want = new Set(names.filter(Boolean).map((n) => imgKey(n, 1)));
    const cache = await caches.open(WISH_CACHE);
    for (const req of await cache.keys()) if (!want.has(req.url)) await cache.delete(req);
  } catch { /* кеш недоступний — нічого прибирати */ }
}

// POST, відповідь якого — файл (фото товару через Worker)
// Звук як є (вже розшифрований телефоном) → JSON; type — коли в самого Blob його нема
export async function postAudio(path, blob, type = '') {
  const t = (blob.type || type).split(';')[0];
  const res = await request(path, { method: 'POST', headers: { 'content-type': /^audio\//.test(t) ? t : 'audio/webm' }, body: blob });
  return res.json();
}

export async function postBlob(path, body) {
  const res = await request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.blob();
}
