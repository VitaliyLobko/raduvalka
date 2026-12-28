// «Место»: поділитися місцем на 15 хв – 8 год (dev/docs/place-share-plan.md). Шле лише той пристрій, що натиснув;
// місце запечатане (e1.) — сервер його не бачить. На Android шле Звонилка (і з погашеним екраном); нема її — сама
// сторінка, доки відкрита. Відкривається з «＋» → «Место» (і з «Нужна помощь»)
import { DATA, who } from './data.js';
import { get, send, placeOn, dialerOn, getKey, dialerPlaces, markDialerPlaces, dialerTokExtra, markDialerTried } from './api.js';
import { h, toast, cap, hhmm } from './ui.js';
import { hasSecret, seal, getSecret } from './seal.js';
import { metres, ago, mapUrl } from './sos.js';

const SPANS = [[15, '15 мин'], [60, '1 час'], [180, '3 часа'], [480, '8 часов']];
// Не частіше ніж раз на 30 с і лише коли зсунулись на 25 м; стоїш на місці — все одно раз на 3 хв, щоб у другого
// було видно, що роздача жива. Довше 10 хв без точки — у другого позначка «давно не обновлялось»
const EVERY = 30_000;
const MOVE = 25;
const BEAT = 3 * 60_000;
const STALE = 10 * 60_000;
// Точність показуємо лише грубу (далі 100 м) — звичайна точна точка рядка не займає
const ROUGH = 100;
const ID = 'radovalka:place-id';
// Значок «Место»: метка-крапля з білою серединкою (плитка в «＋», шторка, картки)
export const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c-4 0-7.2 3.1-7.2 7.1 0 5.2 6 11.1 6.6 11.7a.9.9 0 0 0 1.2 0c.6-.6 6.6-6.5 6.6-11.7 0-4-3.2-7.1-7.2-7.1z" fill="#F06C8B" stroke="#C9415F" stroke-width="1.2"/><circle cx="12" cy="9.7" r="2.9" fill="#fff"/></svg>';
const pin = () => h('span', { class: 'place-pin', html: PIN });

// Мітка цього пристрою: шле лише той, хто натиснув (у неї може бути два телефони)
function devId() {
  try {
    let v = localStorage.getItem(ID);
    if (!v) {
      v = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(ID, v);
    }
    return v;
  } catch {
    return 'nostorage';
  }
}
const live = (p) => !!p && Date.now() < p.until;
const point = (p) => {
  try {
    const x = JSON.parse(p.loc);
    return Number.isFinite(x.lat) && Number.isFinite(x.lon) ? x : null;
  } catch {
    return null;
  }
};

export async function loadPlace() {
  if (!placeOn()) return;
  try {
    DATA.place = await get('place');
  } catch { /* нема зв'язку — лишаємо, що було */ }
  paintPlace();
  sync();
}

// ── Карточки над перепискою (поруч із SOS)
let paintT = 0;
// Що зараз на екрані: її/його роздача (крім тієї, що вже на SOS-картці) і своя
function shown() {
  const st = placeOn() ? DATA.place || {} : {};
  // Місце від сигналу «Нужна помощь» у другого — на SOS-картці («На карте»), окрема картка зайва
  const bySos = st.theirs?.sos && st.theirs.sos === DATA.sos?.theirs?.id && !DATA.sos.theirs.ok;
  return { theirs: live(st.theirs) && !bySos ? st.theirs : null, mine: live(st.mine) ? st.mine : null };
}

// Згорнуті картки — значком 📍 у шапці. Телефон памʼятає, які саме роздачі згорнули: нова розгортається сама
const FOLD = 'radovalka:place-folded';
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
const ids = (v) => [v.theirs, v.mine].filter(Boolean).map((p) => p.started);
function isFolded(v) {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(FOLD)) || []; } catch { /* нічого */ }
  return ids(v).length > 0 && ids(v).every((x) => saved.includes(x));
}
function setFold(on) {
  try { localStorage.setItem(FOLD, JSON.stringify(on ? ids(shown()) : [])); } catch { /* приватне вікно — не запамʼятає */ }
  paintPlace();
}
const foldBtn = () => h('button', { type: 'button', class: 'place-fold', html: CHEVRON, 'aria-label': 'Свернуть в шапку', 'aria-expanded': 'true', onclick: () => setFold(true) });

function paintTopPlace(v, folded) {
  const top = document.querySelector('.top');
  let b = document.getElementById('top-place');
  top?.classList.toggle('has-place', folded);
  if (!folded || !top) { b?.remove(); return; }
  if (!b) {
    b = h('button', { type: 'button', id: 'top-place', class: 'top-place', 'aria-expanded': 'false', onclick: () => setFold(false) });
    (document.getElementById('top-status') || top.lastElementChild)?.after(b);
  }
  // Час видно й згорнутим: «📍 до 12:59»
  b.replaceChildren(h('span', { class: 'top-place-i', html: PIN }),
    h('span', { class: 'top-place-t', 'aria-hidden': 'true' }, `до ${hhmm((v.theirs || v.mine).until)}`));
  b.classList.toggle('is-stale', !!v.theirs?.at && Date.now() - v.theirs.at > STALE);
  b.setAttribute('aria-label', v.theirs
    ? `${cap(who().partner)} делится местом до ${hhmm(v.theirs.until)} — развернуть`
    : `Делишься местом до ${hhmm(v.mine.until)} — развернуть`);
}

export function placeBox() {
  const v = shown();
  const folded = isFolded(v);
  paintTopPlace(v, folded);
  return h('div', { class: `place-box${folded ? ' is-folded' : ''}` }, v.theirs ? theirCard(v.theirs) : null, v.mine ? mineCard(v.mine) : null);
}
// SOS завантажився пізніше за «Место» — перемалювати лише картки (без події radovalka:place, щоб не зациклитись).
// placeBox — і коли карток на екрані нема (вкладка «Письма»): значок у шапці теж має знати, що роздача скінчилась
const repaint = () => { const box = placeBox(); document.querySelector('.place-box')?.replaceWith(box); };
document.addEventListener('radovalka:sos', repaint);
export function paintPlace() {
  repaint();
  // SOS-картка бере звідси свіжу точку
  document.dispatchEvent(new Event('radovalka:place'));
  // «N мин назад» і кінець строку — перераховує сам телефон
  clearTimeout(paintT);
  if (live(DATA.place?.mine) || live(DATA.place?.theirs)) paintT = setTimeout(paintPlace, 30_000);
}

function theirCard(p) {
  const pt = point(p);
  const stale = !!p.at && Date.now() - p.at > STALE;
  return h('div', { class: `place-card${stale ? ' is-stale' : ''}`, role: 'status' },
    h('p', { class: 'place-title' }, pin(), `${cap(who().partner)} делится местом`),
    h('p', { class: 'place-meta' }, `${pt ? `обновлено ${ago(p.at)}${pt.acc > ROUGH ? ` · ±${pt.acc} м` : ''}` : 'место ещё в пути…'} · до ${hhmm(p.until)}`),
    stale ? h('p', { class: 'place-meta place-warn' }, 'Давно без обновлений') : null,
    pt ? h('a', { class: 'btn place-map', href: mapUrl(pt), target: '_blank', rel: 'noopener' }, 'Карта') : null,
    foldBtn());
}

// Два рядки: заголовок з кнопками, під ним — на всю ширину строк і стан
function mineCard(p) {
  const here = p.dev === devId();
  return h('div', { class: 'place-card is-mine', role: 'status' },
    h('p', { class: 'place-title' }, pin(), 'Делишься местом'),
    h('p', { class: 'place-meta' }, `до ${hhmm(p.until)} · ${!here ? 'шлёт другое твоё устройство'
      : p.by === 'dialer' ? `шлёт Звонилка · обновлено ${ago(p.at)}`
        : p.at ? `обновлено ${ago(p.at)}`
          : handoff === p.started ? 'включаю Звонилку…' : 'ищу место…'}`),
    h('button', { type: 'button', class: 'btn place-stop', onclick: (e) => stopShare(e) }, 'Остановить'),
    foldBtn());
}

// ── Шторка «Поделиться местом»: строк чи «Остановить»
export function openPlace() {
  document.querySelector('.place-ask')?.remove();
  const mine = DATA.place?.mine;
  const close = () => el.remove();
  const body = live(mine)
    ? [h('p', { class: 'place-sub' }, `Ты делишься местом до ${hhmm(mine.until)}.`),
      h('button', { type: 'button', class: 'btn btn-star place-stop', onclick: async (e) => { await stopShare(e); close(); } }, 'Остановить')]
    : [h('p', { class: 'place-sub' }, `${cap(who().partner)} увидит, где ты, пока не выйдет время или пока не остановишь. ${dialerOn()
      ? 'Место шлёт «Звонилка» — и когда телефон в кармане.'
      : 'Место обновляется, пока Радовалка открыта на этом телефоне.'} Оно зашифровано — его видите только вы двое.`),
      h('div', { class: 'place-spans' }, ...SPANS.map(([m, label]) => h('button', { type: 'button', class: 'btn place-span', onclick: () => start(m, label, close) }, label)))];
  const el = h('div', { class: 'ask place-ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Поделиться местом' },
    h('div', { class: 'ask-card place-sheet' },
      h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
      h('h2', { class: 'title' }, pin(), 'Поделиться местом'), ...body));
  document.body.append(el);
}

async function start(mins, label, close) {
  if (!hasSecret()) { toast('Место шифруется, а здесь нет ключа — открой Радовалку по своей ссылке'); return; }
  // На Android місце бере Звонилка: сторінка геолокацію не питає, щоб не було двох запитів дозволу
  const dialer = dialerOn();
  if (!dialer && !navigator.geolocation) { toast('Этот браузер не даёт место'); return; }
  const btns = [...document.querySelectorAll('.place-span')];
  btns.forEach((b) => { b.disabled = true; });
  let pos;
  if (!dialer) {
    toast('Ищу место…');
    try {
      pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }));
    } catch (e) {
      btns.forEach((b) => { b.disabled = false; });
      toast(e?.code === 1 ? 'Нет доступа к месту — разреши его Радовалке в настройках' : 'Место не находится — попробуй ближе к окну');
      return;
    }
  }
  try {
    const { place } = await send('place', 'POST', { mins, dev: devId() });
    DATA.place = { ...(DATA.place || {}), mine: place };
    close();
    if (dialer) handOff(place);
    else { startWatch(place); onPos(pos); }
    toast(`Делишься местом: ${label}`);
    paintPlace();
  } catch {
    btns.forEach((b) => { b.disabled = false; });
    toast('Не получилось — нет связи');
  }
}

// «Нужна помощь» (sos.js): одразу після сигналу — місце до «Отбоя» (сервер його зупиняє), найдовше 8 год, щоб у біді
// не згасло саме. На Android — Звонилка (і в кишені): перехід іде, поки ще діє дотик повзунка
export async function sosShare(id) {
  if (!placeOn() || !hasSecret()) return;
  if (live(DATA.place?.mine) && DATA.place.mine.sos === id) return;
  try {
    const { place } = await send('place', 'POST', { mins: 480, dev: devId(), sos: id });
    DATA.place = { ...(DATA.place || {}), mine: place };
    if (dialerPlaces()) handOff(place);
    else startWatch(place);
    paintPlace();
  } catch { /* нема зв'язку — місце шле сама шторка SOS, поки відкрита */ }
}

async function stopShare(e) {
  if (e?.currentTarget) e.currentTarget.disabled = true;
  handoff = 0;
  clearTimeout(handT);
  stopWatch();
  try {
    await send('place', 'DELETE');
    toast('Ты больше не делишься местом');
  } catch {
    toast('Не получилось остановить — нет связи');
  }
  await loadPlace();
}

// ── Цей пристрій шле місце, поки роздача його і строк не вийшов
let cur = null;
let watchId = null;
let last = null;
let pending = null;
let sending = false;
let later = 0;
let beat = 0;
let endT = 0;

// ── Передача Звонилці (android-call, PlaceService). Поки чекаємо її першої точки, сторінка не шле; Звонилка вже слала —
// сторінка за цю роздачу більше не береться (інакше слали б удвох і перебивали одна одну)
let handoff = 0;
let viaDialer = 0;
let handT = 0;
// Для тестів: справжній перехід на intent:// у браузері без Android нікуди не веде
export const nav = { go: (url) => { location.href = url; } };

function handOff(p) {
  handoff = p.started;
  markDialerTried();
  const key = [getKey(), getSecret()].join('.');
  // Звонилки нема — Chrome відкриє цю адресу, і місце шле сама Радовалка (app.js, do=noplace)
  const back = `${location.origin}${location.pathname}?do=noplace`;
  nav.go(`intent://go#Intent;scheme=raduvalka-call;package=ua.vitaliylobko.raduvalka.call;S.key=${key};${dialerTokExtra()}S.place=${p.started};S.until=${p.until};S.browser_fallback_url=${encodeURIComponent(back)};end`);
  waitDialer();
}

// 12 с, поки Радовалку видно: Звонилка спершу перекриває її (дозвіл на місце), потім повертає
function waitDialer() {
  clearTimeout(handT);
  handT = handoff && document.visibilityState === 'visible' ? setTimeout(checkDialer, 12000) : 0;
}

async function checkDialer() {
  handT = 0;
  const s = handoff;
  try {
    DATA.place = await get('place');
  } catch { /* нема зв'язку — вирішуємо за тим, що є */ }
  handoff = 0;
  const p = DATA.place?.mine;
  if (live(p) && p.started === s && p.by !== 'dialer') toast('«Звонилка» не ответила — место шлёт Радовалка, пока она открыта');
  paintPlace();
  sync();
}

function sync() {
  const p = DATA.place?.mine;
  if (p?.by === 'dialer') { viaDialer = p.started; if (p.dev === devId()) markDialerPlaces(); }
  if (live(p) && p.dev === devId() && p.started !== handoff && p.started !== viaDialer) startWatch(p);
  else stopWatch();
}

function startWatch(p) {
  if (cur?.started === p.started) return;
  stopWatch();
  if (!navigator.geolocation) return;
  cur = p;
  watchId = navigator.geolocation.watchPosition(onPos, (e) => {
    if (e.code === 1) toast('Нет доступа к месту — разреши его Радовалке в настройках');
  }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 30000 });
  // Стоїш на місці — watchPosition мовчить; раз на 3 хв повторити останню точку
  beat = setInterval(() => { if (pending && (!last || Date.now() - last.t >= BEAT)) push(); }, 30_000);
  endT = setTimeout(() => { stopWatch(); paintPlace(); }, p.until - Date.now());
}

function stopWatch() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  clearTimeout(later);
  clearInterval(beat);
  clearTimeout(endT);
  cur = null;
  last = null;
  pending = null;
}

function onPos(pos) {
  if (!cur) return;
  const c = pos.coords;
  const pt = { lat: Number(c.latitude.toFixed(6)), lon: Number(c.longitude.toFixed(6)), acc: Math.round(c.accuracy) };
  pending = pt;
  if (last && metres(last, pt) < MOVE && pt.acc * 2 > last.acc && Date.now() - last.t < BEAT) return;
  const wait = last ? last.t + EVERY - Date.now() : 0;
  clearTimeout(later);
  if (wait > 0) later = setTimeout(push, wait);
  else push();
}

async function push() {
  const p = cur;
  const pt = pending;
  if (!p || !pt || sending) return;
  sending = true;
  try {
    await send('place', 'PUT', { loc: await seal(JSON.stringify(pt)), by: 'app', started: p.started });
    last = { ...pt, t: Date.now() };
    if (DATA.place?.mine?.started === p.started) DATA.place.mine = { ...DATA.place.mine, at: last.t, loc: JSON.stringify(pt), by: 'app' };
    paintPlace();
  } catch (e) {
    // Зупинили (тут чи з іншого телефона) чи строк вийшов — більше не шлемо
    if (e?.status === 409) { stopWatch(); loadPlace(); }
  } finally {
    sending = false;
  }
}

// Повернулись у Радовалку — одразу свіжа точка (у фоні сторінка місце не отримує)
document.addEventListener('visibilitychange', () => {
  if (handoff) waitDialer();
  if (document.visibilityState === 'visible' && cur && pending && (!last || Date.now() - last.t >= EVERY)) push();
});
