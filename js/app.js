// Старт: ключ → дані з сервера → екрани; без ключа — замок
import { DATA, SIDES, who } from './data.js';
import { get, send, getBlob, save, getKey, setKey, getAltKey, swapKeys, takeKeyFromUrl, rememberSide, forgetSaved, parseKey, mixedLink, refusedLink, isTestKey, skipDialer, dialerGone, dialerOn, devicesOn, cycleOn, DIALER_APK } from './api.js';
import { lock, watchResume, pinPanel, clearPin } from './pin.js';
import { forgetSecret, hasSecret, seal, sealBlob } from './seal.js';
import { VERSION, NEWS } from './version.js';
import { takeSeen } from './seensync.js';
import { perfWatch, perfMark, perfPause, perfAt } from './perfmark.js';
import { setFree, setHere } from './free.js';
import { mascotImg, petName, petFor, petLine, loadPets, firstPose, letterPose } from './icons.js';
import { openWrite, prewarmWrite } from './write.js';
import { US, HER, HIS, AVIN, AVONA } from './usphoto.js';
import { composeBar, composeReply, composeFocus, composeLeave, composeShare } from './compose.js';
import { isMediaLink, cleanMediaLink, mediaBlock } from './medialink.js';
import { rich, plain, scratchOf } from './rich.js';
import { couponBar } from './couponbar.js';
import { ticketBar } from './planticket.js';
import { pinBar } from './pinbar.js';
import { letterFeed, chatTitle, refreshFeed, invalidateFeed, feedFresh, findLetter, feedLoaded, redrawFeed, feedToLatest, autoOpen, setAutoOpen } from './feed.js';
import { renderWishes, loadWishes, wishFromShare, linkIn, markWishes, forgetFreshWishes, focusWish } from './wishes.js';
import { h, toast, cap, reduceMotion, aboutGroup, aboutRow, aboutRowBody, waxSeal, SAGITTARIUS_GLYPH, signLine, ENV_POCKET as POCKET, hhmm } from './ui.js';
import { renderEnvelopes, markEnvelopes, envHint } from './envelopes.js';
import { renderTogether, chipLabel, chipFestive } from './together.js';
import { loadPlans, markPlans, refreshPlans, renderPlans, showOurs, showWheel, showDeck } from './plans.js';
import { composeMeme, sendPhotos, reactFace } from './memes.js';
import { maybeWelcome } from './welcome.js';
import { startTour, watchSecrets, openSecrets, secretsNote, firstDayLook } from './tour.js';
import { showLock } from './lock.js';
import { pushAsk, pushPanel, syncPush, watchPush, disablePush } from './push.js';
import { startLive, check as checkLive } from './live.js';
import { startBell } from './bell.js';
import { sfx, RINGS, myRing, setMyRing, ringtone, soundOn, setSound, INSTRUMENTS, INSTRUMENT_FAMILIES, instrumentKey, DEFAULT_INSTRUMENT, myInstrument, setMyInstrument, partnerInstrument, setPartnerInstrument, preview } from './sound.js';
import { openDuel } from './duelfeed.js';
import { openSame } from './samefeed.js';
import { openHot } from './hotfeed.js';
import { openBerry } from './berryfeed.js';
import { initBack, tabChanged, leave } from './back.js';
import { initVoice } from './voice.js';
import { startOutbox } from './outbox.js';
import { applyTextSize, textSizePanel } from './textsize.js';
import { applyTheme, themePanel, bdayToday, setGeomag } from './theme.js';
import { setWx, setWx2, wxPanel } from './realwx.js';
import { checkinRow, checkIn, paint as paintCheckin, stormNote } from './checkin.js';
import { sosBox, loadSos, sosCheck, sosSlider } from './sos.js';
import { placeBox, loadPlace } from './place.js';
import { startDepth, isStill, setStill } from './depth.js';
import { setSwap, swapRow } from './swap.js';
import { maybeCookie } from './cookie.js';
import { burst, loadFxLive } from './fx.js';
import { markFestive, writeDecor, arrowArrived, moonArrived } from './depth.js';
import { checkNewYear, nyNight, nyWishMonth, openNyWish, capsuleRow, recapOpenNow, recapDue, recapYear } from './newyear.js';
import { ask } from './ask.js';

// Небо його половини — під усім, фіксоване; на її половині сховане стилем
// Фон обох половин — шарами на різній глибині, що зсуваються від нахилу телефона
startDepth();

const screen = document.getElementById('screen');
// Розмір букв у листах — до першого малювання, без стрибка
applyTextSize();


let tab = 'letter';

// Привітальний лист-заготовка — перше повідомлення чату. Його стан { opened, liked, reply, at } — у mine.letter за датою;
// at — коли його вперше показали на цьому телефоні (власного часу в заготовки нема)
function welcomeState() {
  const s = DATA.mine.letter;
  return s && s.date === DATA.welcome.date ? s : { date: DATA.welcome.date };
}

function setWelcome(patch) {
  DATA.mine.letter = { ...welcomeState(), ...patch };
  save('mine', { letter: DATA.mine.letter });
}

// Для стрічки й шторки: текст заготовки + стан цього телефона; tpl — лист без відправника
function welcomeLetter() {
  if (!DATA.welcome) return null;
  if (!welcomeState().at) setWelcome({ at: Date.now() });
  const st = welcomeState();
  return { ...DATA.welcome, tpl: true, id: null, at: st.at, opened: !!st.opened, liked: !!st.liked, reply: st.reply || null };
}

// t — { id, tpl }: який лист міняємо. Справжній тримає стан на сервері — так відправник бачить «открыла», ❤️ і відповідь
function patchLetter(t, patch) {
  // «Посмотреть» свій святковий — лише в шторці, на сервер нічого
  if (t.view) { Object.assign(t.view, patch); return; }
  if (t.tpl) setWelcome(patch);
  else {
    const l = findLetter(t.id);
    if (l) Object.assign(l, patch);
    // Найновіший лист живе ще й у DATA.letter — без цього крапка на марці не згасла б
    if (DATA.letter?.id === t.id) Object.assign(DATA.letter, patch);
    save(`letters/${t.id}`, patch);
  }
  markLetter();
}

// Лист із застосунку: дата — з часу показу за годинником телефона, репліка кур'єра — за родом
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function prepLetter(l) {
  if (l?.at) l.date = isoDay(new Date(l.at));
  if (l?.mascot && !l.mascotLine && DATA.mascots[l.mascot]) {
    l.mascotLine = petLine(l.mascot, 'letter',
      DATA.mascots[l.mascot].g === 'f' ? 'Принесла тебе письмо. Бежала со всех лап 💌' : 'Принёс тебе письмо. Нёс бережно 💌', l.id ?? l.at);
  }
  return l;
}

// Сургучна крапка на марці «Письма»: непрочитане в чаті чи привітальний лист
function markLetter() {
  const w = DATA.welcome && !welcomeState().opened;
  // Поки чат не завантажено — дивимось на найновіший лист із boot
  const early = !feedLoaded() && !!DATA.letter?.id && !DATA.letter.opened;
  const fresh = w || early || feedFresh() > 0;
  document.querySelector('.tab[data-tab="letter"]')?.classList.toggle('has-new', fresh);
}

// Push ще нема: свіжий лист і мемчики дотягуємо при поверненні в застосунок
async function refreshLetter() {
  try {
    const { letter, checkins, us, her, his, avin, avona, geomag, wx, wx2 } = await get('letter');
    setGeomag(geomag);
    setWx(wx);
    setWx2(wx2);
    // Альбоми фото змінили, поки застосунок був у фоні (старий воркер us/her не віддає — тоді не чіпаємо)
    if (us !== undefined && us !== (DATA.us || null)) US.sync(us);
    if (her !== undefined && her !== (DATA.her || null)) HER.sync(her);
    if (his !== undefined && his !== (DATA.his || null)) HIS.sync(his);
    if (avin !== undefined && avin !== (DATA.avin || null)) AVIN.sync(avin);
    if (avona !== undefined && avona !== (DATA.avona || null)) AVONA.sync(avona);
    if (checkins && JSON.stringify(checkins) !== JSON.stringify(DATA.checkins)) {
      DATA.checkins = checkins;
      paintCheckin();
    }
    if (letter?.id !== DATA.letter?.id || letter?.text !== DATA.letter?.text) {
      DATA.letter = prepLetter(letter);
      markLetter();
      if (tab === 'letter') render();
    }
  } catch { /* нема зв'язку — лишаємо, що є */ }
}

const DAY_LABEL = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' });
function dayLabel(iso) {
  const s = DAY_LABEL.format(new Date(iso + 'T12:00'));
  return s[0].toUpperCase() + s.slice(1);
}

// Над листом — день і час, коли він прийшов
const letterWhen = (l) => (l.at
  ? `${dayLabel(l.date)} · ${hhmm(l.at)}`
  : dayLabel(l.date));

const festive = (l) => l.kind === 'date';

function courier(letter) {
  // Лист до особливої дати несуть усі разом: у святковому ковпаку, інакше у святковій позі (де вони є)
  if (festive(letter)) {
    return h('div', { class: 'courier courier-all' },
      h('span', { class: 'mascots' }, ...Object.keys(DATA.mascots).map((k) => h('span', { class: 'mascot', html: mascotImg(k, firstPose(k, 'party', 'festive')) }))),
      h('p', { class: 'bubble' }, 'Мы принесли всей командой — сегодня особенный день! 🎉'));
  }
  if (!DATA.mascots[letter.mascot]) return null;
  return h('div', { class: 'courier' },
    h('span', { class: 'mascot', html: mascotImg(letter.mascot, letterPose(letter.mascot, letter.id ?? letter.date)) }),
    h('p', { class: 'bubble' }, h('b', {}, `${petName(letter.mascot)}: `), letter.mascotLine));
}

// Відкритий лист: кур'єр лишається поруч, менший; без кур'єра в листі — той, хто зазвичай приносить
const READ_LINES = ['Ответишь? Я отнесу 💌', 'Я рядом, пока читаешь.', 'Перечитывай сколько хочешь.'];
function readCourier(letter) {
  const pet = DATA.mascots[letter.mascot] ? letter.mascot : petFor('push');
  if (!pet) return null;
  const day = new Date().getDate();
  const line = petLine(pet, 'read', READ_LINES[day % READ_LINES.length], `${letter.id ?? letter.date}:${day}`);
  return h('div', { class: 'courier courier-read' },
    h('span', { class: 'mascot', html: mascotImg(pet, letterPose(pet, letter.id ?? letter.date)) }),
    h('p', { class: 'bubble' }, h('b', {}, `${petName(pet)}: `), line));
}

// «Письма» — міні-чат: заголовок, блок «Я в порядке + SOS» (render), переписка, «Написать…».
// Лист відкривається з чату шторкою на весь екран: конверт із печаттю, потім сам лист
const FEED_OPS = {
  open: (l) => openLetter(l),
  // Свій святковий — так, як його відкриє вона: конверт, печатка, конфеті; не позначається прочитаним
  peek: (l) => openLetter(l, true),
  welcome: () => welcomeLetter(),
  like: () => { setWelcome({ liked: !welcomeState().liked }); redrawFeed(); markLetter(); },
  reply: () => openReply({ id: null, tpl: true }),
  // Відповідь із чату — цитата над рядком «Написать…»
  compose: (o) => (o?.reply ? composeReply(o.reply) : composeFocus()),
  go: (t) => goTo(t),
};

function renderLetter() {
  const parts = [chatTitle(), pinBar(), ticketBar(), couponBar(), stormNote(), pushAsk(), envHint(() => selectTab('envelopes')), letterFeed(FEED_OPS)].filter(Boolean);
  // Рядок «Написать…» — той самий вузол: перемальовуємо все навколо, а його не виймаємо з екрана,
  // інакше поле втратить фокус і клавіатура сховається посеред набору
  const bar = composeBar();
  if (bar.parentNode === screen) {
    [...screen.children].forEach((c) => { if (c !== bar) c.remove(); });
    bar.before(...parts);
  } else screen.replaceChildren(...parts, bar);
}

// Шторка тримає лише { id, tpl }: фонове оновлення підміняє об'єкти листів у кеші. view — свій лист «Посмотреть»: копія
let sheet = null;
const sheetLetter = () => sheet.view || (sheet.tpl ? welcomeLetter() : findLetter(sheet.id));

function openLetter(l, peek = false) {
  if (sheet) return;
  const box = h('div', { class: 'day-body' });
  const backdrop = h('div', { class: 'backdrop', onclick: closeLetter });
  const el = h('div', { class: 'sheet sheet-full day-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Письмо' },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: closeLetter }, '✕'),
    h('div', { class: 'sheet-inner' }, box));
  sheet = { id: l.id, tpl: !!l.tpl, el, box, backdrop, view: peek ? { ...l, opened: false } : null };
  document.body.append(backdrop, el);
  fillLetter();
}

// Вкладення святкового листа: картинки над текстом, голос і пісні — під ним (як у конверті). Вантажиться раз на шторку
// (перемальовування бере ті самі вузли), модуль вкладень — лише коли воно є. Повертає [над, під]
function letterAttach(l) {
  if (!l.media) return [null, null];
  if (sheet.att) return [sheet.att.el, sheet.att.below];
  const el = h('div', { class: 'letter-att' });
  const below = h('div', { class: 'letter-att' });
  sheet.att = { el, below, stop: () => {} };
  const mine = sheet;
  import('./envattach.js').then((ea) => ea.renderAttach(l, { split: true })).then((m) => {
    if (sheet !== mine) { m.stop(); return; }
    mine.att.stop = m.stop;
    el.replaceChildren(...[m.el].filter(Boolean));
    below.replaceChildren(...[m.sound].filter(Boolean));
  }).catch(() => {
    if (sheet === mine) el.replaceChildren(h('p', { class: 'ea-gone' }, '📎 Вложение не загрузилось — нет связи. Открой письмо ещё раз позже'));
  });
  return [el, below];
}

function closeLetter() {
  if (!sheet) return;
  sheet.att?.stop();
  sheet.backdrop.remove();
  sheet.el.remove();
  sheet = null;
  redrawFeed();
  markLetter();
}

// Вміст шторки: запечатаний конверт або сам лист
function fillLetter() {
  if (!sheet) return;
  const l = sheetLetter();
  // Відправник забрав лист, поки його не відкрили
  if (!l) { if (feedLoaded()) closeLetter(); return; }
  prepLetter(l);
  const head = [
    sheet.view ? h('p', { class: 'day peek-label' }, `👁 Так письмо откроется у ${who().partner === 'она' ? 'неё' : 'него'}`) : null,
    h('p', { class: 'day' }, letterWhen(l)),
    h('h2', { class: 'title' }, festive(l) ? 'Праздничное письмо 🎉' : l.opened ? 'Письмо для тебя' : 'Тебе письмо 💌'),
  ].filter(Boolean);

  if (!l.opened) {
    const env = h('button', {
      type: 'button',
      class: `envelope${festive(l) ? ' is-festive' : ''}`,
      'aria-label': 'Открыть письмо',
      onclick: () => openEnvelope(env),
    },
    h('span', { class: 'env-back' }),
    h('span', { class: 'paper-peek' }),
    h('span', { class: 'env-front', html: POCKET }),
    h('span', { class: 'env-flap' }),
    h('span', { class: 'seal', 'aria-hidden': 'true', html: waxSeal(SAGITTARIUS_GLYPH) }));
    sheet.box.replaceChildren(...head, h('div', { class: 'stage' },
      env,
      h('p', { class: 'hint' }, 'Коснись печати, чтобы открыть'),
      courier(l)));
    // Святковий — мерехтіння довкола (модуль вантажиться лише для нього)
    if (festive(l)) import('./festive.js').then((m) => m.decorEnvelope(env)).catch(() => {});
    return;
  }

  // replaceChildren не пропускає null, на відміну від h()
  sheet.box.replaceChildren(...[
    ...head,
    h('article', { class: `letter${festive(l) ? ' is-special' : ''}` },
      ...[...(() => {
        const [top, under] = letterAttach(l);
        // sheet.view — свій лист (глянути, як відкриє друга): скрите видно на підкладці
        const opts = { id: l.tpl ? null : l.id, mine: !!sheet.view, open: !!l.scratched, onScratch: sheet.view ? null : scratchOf(l) };
        return [top, l.text ? h('p', { class: 'letter-text' }, ...rich(l.text, opts)) : null, mediaBlock(plain(l.text)), under];
      })(),
        sheet.view ? signLine(DATA.mySign, SIDES[DATA.side === 'vin' ? 'vona' : 'vin'].from) : signLine(DATA.partnerSign, who().from)].filter(Boolean)),
    sheet.view ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: closeLetter }, 'Закрыть')) : null,
    sheet.view ? null : h('div', { class: 'actions' },
      h('button', {
        type: 'button',
        class: 'btn btn-heart',
        'aria-pressed': String(!!l.liked),
        'aria-label': 'Сердечко',
        onclick: toggleHeart,
      }, h('span', { class: 'heart', 'aria-hidden': 'true' }, l.liked ? '❤️' : '🤍'), l.liked ? 'Нравится' : 'Сердечко'),
      l.reply ? null : h('button', { type: 'button', class: 'btn btn-primary', onclick: () => openReply(sheet) }, 'Ответить')),
    l.reply && !sheet.view ? h('div', { class: 'reply-sent' }, h('span', {}, 'Твой ответ'), l.reply) : null,
    festive(l) ? null : readCourier(l),
  ].filter(Boolean));
}

function openEnvelope(env) {
  // Святковий: хлопавки на печатці, кульки — коли лист розкрився
  const fest = env.classList.contains('is-festive') ? import('./festive.js').catch(() => null) : null;
  const done = () => {
    patchLetter(sheet, { opened: true });
    fillLetter();
    redrawFeed();
    fest?.then((m) => m?.balloons());
  };
  if (reduceMotion) return done();
  fest?.then((m) => m?.popConfetti());
  env.classList.add('is-opening');
  env.disabled = true;
  setTimeout(() => { if (sheet) done(); }, 1050);
}

function toggleHeart() {
  const l = sheetLetter();
  if (!l) return;
  const liked = !l.liked;
  patchLetter(sheet, { liked });
  fillLetter();
  if (liked) burst(document.querySelector('.sheet .btn-heart'));
  // Привітальний — без відправника, ❤️ лишається на цьому телефоні; «увидит» — лише справжньому листу
  if (liked && !sheet.tpl) toast(`${cap(who().partner)} увидит твоё ❤️`);
}

// t — { id, tpl }: відповідь на лист — шторка листа (якщо відкрита) закривається, цитата стає над рядком «Написать…»
function openReply(t) {
  const target = { id: t.id, tpl: t.tpl };
  const l = target.tpl ? welcomeLetter() : findLetter(target.id);
  if (!l) return;
  closeLetter();
  const said = plain(l.text);
  composeReply({
    quote: said.length > 300 ? `${said.slice(0, 300)}…` : said,
    on: 'letter',
    // Відповідь — нове повідомлення (його надсилає рядок); тут лише «прочитано»
    sent: () => {
      if (l.opened) return;
      patchLetter(target, { opened: true });
      fillLetter();
    },
  });
}

function render() {
  // Шапку перемальовує блок «Я в порядке», коли згорнутий
  document.querySelector('.top')?.classList.remove('has-checkin');
  // «Вместе N дн.» у шапці поки не показуємо (місце придумаємо); вхід — у меню Радовалки
  chip.classList.add('is-off');
  // Чужий сигнал SOS і блок «Я в порядке» — однакові на всіх вкладках: на «Письмах» — у самому екрані (чат під ним), на інших — над екраном,
  // щоб вкладка, перемальовуючи себе, його не стирала
  checkinSlot.replaceChildren(...(tab === 'letter' ? [] : [sosBox(), placeBox(), checkinRow()]));
  // «Письма» — екран без прокрутки сторінки: гортається лише чат, блок «Я в порядке + SOS» завжди на місці
  const chat = tab === 'letter';
  screen.classList.toggle('is-chat', chat);
  // Окрема назва, не is-chat: зміна класу, що є в правилах «.is-chat .нащадок», перераховує стилі всієї сторінки разом із фоном
  document.body.classList.toggle('is-chat-page', chat);
  if (tab !== 'letter') composeLeave();
  if (tab === 'letter') {
    renderLetter();
    // Першим на екрані, над «Письмами»: сигнал «Нужна помощь» (якщо є), потім блок «Я в порядке» з повзунком допомоги
    screen.prepend(...[sosBox(), placeBox(), checkinRow()].filter(Boolean));
  }
  else if (tab === 'envelopes') renderEnvelopes(screen);
  else if (tab === 'cycle') {
    screen.replaceChildren();
    import('./cycle.js').then((m) => { if (tab === 'cycle') m.renderCycle(screen); }).catch(() => {});
  }
  else if (tab === 'plans') {
    // Планы: збережене одразу, свіже — слідом (друга половина могла проголосувати чи додати)
    renderPlans(screen);
    loadPlans().then(() => { markPlans(); if (tab === 'plans') renderPlans(screen); }).catch(() => {});
  } else {
    // Хотелки: показуємо збережене й одразу дотягуємо свіже (друга половина могла дописати)
    const had = !!DATA.wishes;
    renderWishes(screen);
    // Перемальовуємо, лише якщо справді змінилось: інакше «новое» вдруге підстрибує, а фото блимають
    const before = JSON.stringify(DATA.wishes);
    // Те саме — лишаємо старі обʼєкти: на них тримаються кнопки «присмотрел / куплено», інакше перший тап губиться
    const old = DATA.wishes;
    if (had) loadWishes().then(() => { if (JSON.stringify(DATA.wishes) === before) DATA.wishes = old; else if (tab === 'wish') renderWishes(screen); }).catch(() => {});
  }
}

// Половину визначає ключ: її ключ — лаванда, його — космос
function applySide() {
  document.documentElement.dataset.side = DATA.side;
  // Ніч: у нього завжди, у неї — як обрала в «О Радовалке»
  applyTheme(DATA.side);
  // Встановлять застосунок у цій же сесії — заставка вже його кольору, не з першого завантаження
  document.querySelector('link[rel="manifest"]').href = DATA.side === 'vin' ? 'manifest-vin.webmanifest' : 'manifest.webmanifest';
  rememberSide(DATA.side);
}

// Обидва ключі на цьому телефоні (він перевіряє обидві половини) — перемикач «🪐 Я | 🌸 Она» у меню Радовалки
function sideSwitch() {
  const vin = DATA.side === 'vin';
  const seg = h('button', { type: 'button', class: 'side-seg', 'aria-label': vin ? 'Открыть её половину' : 'Открыть его половину',
    onclick: () => { swapKeys(); leave(() => location.replace(location.pathname)); } },
  h('span', { class: 'is-on' }, vin ? '🪐' : '🌸', h('i', {}, ' Я')), h('span', {}, vin ? '🌸' : '🪐', h('i', {}, vin ? ' Она' : ' Он')));
  return seg;
}

// fromBack — вкладку повернула кнопка «Назад»: історію вже зсунув телефон
function selectTab(name, fromBack = false) {
  if (!fromBack) tabChanged(tab, name);
  if (tab === 'wish' && name !== 'wish') forgetFreshWishes();
  tab = name;
  if (name === 'letter') { refreshLetter(); invalidateFeed(); }
  // Тап по «Письма» — до найсвіжішого; «Назад» повертає туди, де читали
  if (name === 'letter' && !fromBack) feedToLatest();
  document.querySelectorAll('.tab').forEach((x) => {
    const on = x.dataset.tab === name;
    x.classList.toggle('is-active', on);
    if (on) x.setAttribute('aria-current', 'page');
    else x.removeAttribute('aria-current');
  });
  render();
}

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));
// Висота вкладок для відступу «Писем» — стежимо, а не міряємо раз: вкладки бувають вищими вже після заміру (шрифт догрузився,
// масштаб, змінили вікно), і рядок «Написать…» ховався під ними. Поки пишуть, вкладки сховані (0) — лишаємо попередню.
// Змінна на корені перераховує стилі всієї сторінки — пишемо лише нову
new ResizeObserver(([e]) => {
  const tabsH = Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.target.offsetHeight);
  const root = document.documentElement.style;
  if (tabsH && root.getPropertyValue('--tabs-h') !== `${tabsH}px`) root.setProperty('--tabs-h', `${tabsH}px`);
}).observe(document.querySelector('.tabs'), { box: 'border-box' });
initBack((name) => selectTab(name, true));
// 🎤 біля полів з data-voice — у шторках, що з'являються пізніше, теж
initVoice();
// Надіслав лист — «Мои» на вкладці «Письма» одразу з ним
// «Я в порядке» / «Как ты?» — рядок у чаті тихо, без перемальовки всього екрана
document.addEventListener('radovalka:marked', () => refreshFeed());
document.addEventListener('radovalka:sent', () => { invalidateFeed(); if (tab === 'letter') render(); else refreshFeed(); });
// Тап по сповіщенню при відкритій Радовалці — на «Письма», свіже дотягне visibilitychange
const GO_TABS = ['letter', 'wish', 'plans', 'cycle'];
// «env:<id>» — сповіщення про порожній конверт: «Написать» одразу в цей конверт; «write» — відкрила конверт-сигнал
function goTo(go) {
  const envId = String(go || '').startsWith('env:') ? go.slice(4) : null;
  if (envId || go === 'write') {
    if (tab !== 'letter') selectTab('letter');
    openWrite(envId ? { where: 'env', envId } : {});
    return true;
  }
  // «Крутим?» і «Колесо выбрало» — у «Планах» одразу колесо
  // «Новый план» — у колоду «Идеи», щоб одразу проголосувати
  // «Встреча 💞» — одразу шторка «Вместе»
  if (go === 'together') { openTogether(); return true; }
  // «🎲 Играть» зі Звонилки посеред розмови (games:call — обрана гра кличе другого) і запрошення «Зовёт: …»
  if (go === 'games' || go === 'games:call') {
    if (tab !== 'letter') selectTab('letter');
    // Посеред розмови й сеансу «Смотрим вместе» — одразу у фільм
    if (go === 'games:call') import('./games.js').then((m) => m.markInCall()).catch(() => {});
    const film = go === 'games:call' ? import('./film.js').then((m) => m.resumeFilm()).catch(() => false) : Promise.resolve(false);
    film.then((on) => (on ? null : import('./games.js').then((m) => m.openGames()))).catch(() => {});
    return true;
  }
  if (go === 'film') { if (tab !== 'letter') selectTab('letter'); import('./film.js').then((m) => m.openFilm()).catch(() => {}); return true; }
  if (go === 'jig') { if (tab !== 'letter') selectTab('letter'); import('./surprise.js').then((m) => m.openJigsaw()).catch(() => {}); return true; }
  if (go === 'tarot') { if (tab !== 'letter') selectTab('letter'); import('./tarot.js').then((m) => m.openTarot()).catch(() => {}); return true; }
  if (go === 'capsule') { import('./capsule.js').then((m) => m.openCapsule()).catch(() => {}); return true; }
  // «📹 Видеозвонок» — на «Письма» і екран дзвінка, якщо ще дзвонить
  if (go === 'call') { if (tab !== 'letter') selectTab('letter'); import('./call.js').then((m) => m.checkIncoming()).catch(() => {}); return true; }
  // «✊ Спор» — на «Письма» і одразу сам спор
  if (go === 'duel' || go.startsWith('duel:')) { if (tab !== 'letter') selectTab('letter'); openDuel({ game: go.slice(5) || 'rps' }); return true; }
  // «💞 Совпадёт?» — так само
  if (go === 'same') { if (tab !== 'letter') selectTab('letter'); openSame(); return true; }
  if (go === 'hot') { if (tab !== 'letter') selectTab('letter'); openHot(); return true; }
  if (go === 'berry') { if (tab !== 'letter') selectTab('letter'); openBerry(); return true; }
  if (go === 'wheel') { showWheel(); go = 'plans'; } else if (go === 'deck') { showDeck(); go = 'plans'; } else if (go === 'plans') showOurs();
  else if (go === 'album') { showOurs(); go = 'plans'; loadPlans().catch(() => {}).then(() => import('./album.js')).then((m) => m.openAlbum()).catch(() => {}); }
  // «💭 Намёк» — у «Хотелки», її список, підсвічена саме та хотілка
  if (String(go || '').startsWith('wish:')) { focusWish(go.slice(5)); go = 'wish'; }
  if (!GO_TABS.includes(go)) return false;
  if (tab !== go) selectTab(go);
  else if (go === 'plans' || go === 'wish') render();
  return true;
}
// Push, поки Радовалка на екрані: замість сповіщення — плашка й тихий звук (листи в «Письмах» дзвенять самі в стрічці)
function inAppNote(n) {
  const letters = n.go === 'letter' && tab === 'letter';
  if (letters || n.silent) return;
  sfx('chime');
  const text = [n.title, n.body].filter(Boolean).join(' · ') || 'Тебе что-то принесли 💌';
  toast(text, n.go && n.go !== tab ? { label: 'Открыть', run: () => { if (goTo(n.go)) refreshAll(); } } : null, 6000);
}
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (document.body.classList.contains('is-booting')) return;
  // Прийшов push при відкритій Радовалці — свіже одразу, не чекаючи перевірки за таймером
  if (e.data?.refresh) { checkLive(); return; }
  if (e.data?.note) { inAppNote(e.data.note); return; }
  if (goTo(e.data?.go)) refreshAll();
});
// Стрічка дізналась про нове або його побачили — оновити крапку на марці
document.addEventListener('radovalka:fresh', () => {
  markLetter();
  // Лист, відкритий у шторці, відправник забрав — закриваємо
  if (sheet && !sheet.tpl && !sheet.view && feedLoaded() && !findLetter(sheet.id)) closeLetter();
});

// «Поделиться → Радовалка»: service worker поклав картинку в кеш і відкрив ?go=shared.
// Забираємо лише після входу — якщо замок, картинка чекає в кеші
async function takeShared() {
  const go = new URLSearchParams(location.search).get('go');
  // Застосунок відкрили тапом по сповіщенню (хотілка, порожній конверт)
  if (go && go !== 'shared') { history.replaceState(null, '', location.pathname); goTo(go); return; }
  if (go !== 'shared') return;
  history.replaceState(null, '', location.pathname);
  const files = [];
  let none = false;
  let link = '';
  try {
    const cache = await caches.open('shared-radovalka');
    const keys = (await cache.keys()).map((q) => new URL(q.url).pathname.split('/').pop()).filter((k) => /^shared(-\d+)?$/.test(k));
    keys.sort((a, b) => (Number(a.split('-')[1]) || 0) - (Number(b.split('-')[1]) || 0));
    none = !!(await cache.match('shared-none'));
    link = linkIn(await (await cache.match('shared-link'))?.text());
    for (const k of keys) {
      const blob = await (await cache.match(k)).blob();
      files.push(new File([blob], k, { type: blob.type || 'image/jpeg' }));
    }
    await Promise.all([...keys, 'shared-none', 'shared-link'].map((k) => cache.delete(k)));
  } catch { /* кешу нема — нема й картинки */ }
  // YouTube, музика — у чат (рядок «Написать», можна дописати); решта посилань — нова хотілка
  if (link && !files.length && isMediaLink(link)) {
    const url = cleanMediaLink(link);
    selectTab('letter');
    const undo = composeShare(url);
    toast('Ссылка — в «Написать»', { label: 'В хотелки', run: () => { undo(); selectTab('wish'); wishFromShare(screen, url); } });
    return;
  }
  if (link && !files.length) {
    selectTab('wish');
    wishFromShare(screen, link);
    return;
  }
  selectTab('letter');
  const sent = () => document.dispatchEvent(new CustomEvent('radovalka:sent'));
  // Одне — у редактор (підпис, мем); кілька — усі одразу окремими фото, як у месенджерах
  if (files.length === 1) composeMeme(files[0], sent);
  else if (files.length) sendPhotos(files, sent);
  else if (none) toast('Сюда можно поделиться картинкой или ссылкой на товар');
}

function registerWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').catch(() => { /* без нього просто не буде «Поделиться» */ });
}

// «Вместе» — значок у шапці; тап відкриває шторку з листівкою, датою зустрічі й списком
const chip = document.getElementById('together-chip');
const checkinSlot = document.createElement('div');
checkinSlot.className = 'checkin-slot';
document.getElementById('screen').before(checkinSlot);

function drawChip() {
  // «до встречи» окремо від «75 дн.»: у шапці зі згорнутим «Я в порядке» лишається лише число
  const [, word = '', num = chipLabel()] = chipLabel().match(/^(.*?)(\d+ дн\.)$/) || [];
  const festive = chipFestive();
  chip.querySelector('.chip-text').replaceChildren(...(word ? [h('span', { class: 'chip-word' }, word)] : []), num, festive ? ' 🎉' : '');
  // Щодня — компактно, лише число; слово «вместе» лише в круглу дату («до встречи» лишається — без нього число незрозуміле)
  chip.classList.toggle('is-compact', word.startsWith('вместе') && !festive);
  chip.classList.toggle('is-festive', festive);
  chip.setAttribute('aria-label', `Вместе: ${chipLabel()}`);
  chip.hidden = false;
  markPlans();
}

function openTogether() {
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    sheet.remove();
    backdrop.remove();
    drawChip();
    chip.focus();
  };
  const body = h('div', { class: 'sheet-inner' });
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  // Тло — те саме, що в застосунку (нерухоме, як під «Написать»), а не однотонне
  const sheet = h('div', { class: 'sheet sheet-together sheet-full sheet-decor', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Вместе' },
    writeDecor(),
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
    body);
  document.body.append(backdrop, sheet);
  document.addEventListener('keydown', onKey);
  togetherBody = body;
  renderTogether(body);
}
// Відкрита шторка «Вместе» — щоб перемалювати, коли другий змінив дату зустрічі
let togetherBody = null;

chip.addEventListener('click', openTogether);
// Картка «Вместе» у «Планах»
document.addEventListener('radovalka:open-together', openTogether);


// Рядок у шапці під логотипом: «є нова версія» / «оновилась». Нічого не перекриває, ✕ — сховати
function pill(text, onclick) {
  document.querySelector('.update-pill')?.remove();
  const bar = h('div', { class: 'update-pill', role: 'status' },
    h('button', { type: 'button', class: 'update-go', onclick: () => { bar.remove(); onclick(); } }, text),
    h('button', { type: 'button', class: 'update-x', 'aria-label': 'Скрыть', onclick: () => bar.remove() }, '✕'));
  document.querySelector('.top').append(bar);
}

// Android, а Звонилки цієї половини серед пристроїв нема — стара (до 0.1.26 сама не записується) чи її нема: плашка, тап
// качає APK. Звонилка оновилась і записалась — плашки більше нема. Плашку «обновилась» не перекриває: тоді наступного разу
async function dialerNudge() {
  if (!dialerOn() || document.querySelector('.update-pill')) return;
  const { devices = [] } = await get('devices');
  const side = devices.find((d) => d.me)?.side;
  // Запис, який завела Радовалка (by), рахується, лише коли Звонилка ним уже ходила (seen): стара його не бере
  if (!side || devices.some((d) => d.side === side && d.state === 'ok' && /Звонилка/.test(d.name || '') && (!d.by || d.seen))) return;
  pill('📞 Обнови «Звонилку», иначе звонки через неё не пройдут — нажми, чтобы скачать', getDialer);
}

// Після оновлення — один раз: «обновилась, що нового». Перший запуск на телефоні — лише запамʼятати версію
function noteUpdated() {
  let seen;
  try {
    seen = localStorage.getItem('radovalka:version');
    localStorage.setItem('radovalka:version', VERSION);
  } catch { return; }
  if (seen && seen !== VERSION) pill(`✨ Радовалка обновилась до ${VERSION} — что нового?`, () => openAbout(true));
}

// Свої файли, які завантажила ця сторінка: скрипти, стилі, шрифти
// LAZY — модулі, що вантажаться лише за потреби (import()): кладемо в оболонку завжди, щоб версії не розійшлись
// (fxlive.js і ігри — 0.7.195: великі анімації та сама гра відділені від карток стрічки)
const LAZY = ['./birdfly.js', './volcano.js', './field.js', './fieldwork.js', './frost.js', './frostwork.js', './fxlive.js', './sky.js', './duel.js', './battle.js', './same.js', './hot.js', './berry.js', './photoedit.js', './usphoto-edit.js', './gifedit.js', './files.js', './draw.js', './drawink.js', './drawbrush.js', './drawfire.js', './drawglass.js', './snowfx.js', './captain.js', './festive.js', './debug.js', './emoji.js', './envattach.js', './picker.js', './envtpl.js', './playlist.js', './colorpick.js', './capstyle.js', './fireshow.js', './fire-points.js', './call.js', './search.js', './tech.js', './cakewish.js', './bdaycollage.js', './circlerec.js', './devices.js', './gifshrink.js', './storm.js', './weather.js', './wxcard.js', '../vendor/gifenc/gifenc.esm.js',
  // Шрифти підписів (кирилиця): підпис гифки малюється в браузері отримувача — шрифт має бути й без мережі
  ...['lobster', 'marck', 'bubbles', 'comfortaa', 'russo', 'playfair', 'press'].map((f) => `../fonts/${f}-cyrillic.woff2`)]
  .map((p) => new URL(p, import.meta.url).href);
const ownFiles = () => [...new Set([...performance.getEntriesByType('resource').map((e) => e.name.split('#')[0])
  .filter((u) => u.startsWith(location.origin) && /\.(js|css|woff2)(\?|$)/.test(u)), ...LAZY])];

// Оболонку тримає service worker: v — версія, яку він перекачує цілком і кладе разом;
// у radovalka:shell — яка версія вже лежить у кеші телефона.
// Без нього (перший запуск, старий браузер) — як раніше: перекачати в кеш браузера (GitHub Pages тримає модулі 10 хв)
const SHELL_MARK = 'radovalka:shell';
const shellMark = () => { try { return localStorage.getItem(SHELL_MARK); } catch { return null; } };
let shellUpdate = null;
function updateShell(v) {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) {
    return Promise.race([
      Promise.allSettled([location.href.split('#')[0], ...ownFiles()].map((u) => fetch(u, { cache: 'reload' }))),
      new Promise((ok) => { setTimeout(ok, 8000); }),
    ]).then(() => true);
  }
  // Та сама версія вже качається — чекаємо її, а не качаємо вдруге
  if (shellUpdate?.v !== v) {
    const done = new Promise((ok) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => ok(!!e.data);
      sw.postMessage({ type: 'update-shell', urls: ownFiles(), v }, [ch.port2]);
      setTimeout(() => ok(false), 20000);
    }).then((ok) => {
      if (ok) { try { localStorage.setItem(SHELL_MARK, v); } catch { /* наступного разу перекачає ще раз */ } }
      else if (shellUpdate?.done === done) shellUpdate = null;
      return ok;
    });
    shellUpdate = { v, done };
  }
  return shellUpdate.done;
}

// Перший запуск під service worker'ом (чи кеш оболонки порожній) — кладемо в нього поточну версію
async function primeShell() {
  // Уже качається нова версія (checkUpdate) — вона й ляже
  if (!navigator.serviceWorker?.controller || shellUpdate) return;
  if (shellMark() !== VERSION) { updateShell(VERSION); return; }
  // Оболонку нової версії качала стара — за своїм списком файлів: модулів, яких вона не знала, у кеші нема,
  // і без мережі застосунок не стартував би. Бракує хоч одного — перекачати всю
  try {
    const miss = await Promise.all(ownFiles().map((u) => caches.match(u).then((r) => !r)));
    if (miss.some(Boolean)) updateShell(VERSION);
  } catch { /* немає Cache API — нічого */ }
}

async function hardReload(v) {
  if (!(await updateShell(v))) {
    toast(navigator.onLine ? 'Не получилось обновить — попробуй ещё раз через минуту' : 'Не получилось обновить — нет связи');
    return;
  }
  leave(() => location.reload());
}

// Чи не вийшла нова версія: перевіряємо при старті й поверненні. Нову оболонку одразу тягнемо у фоні —
// не натисне «обновить», то наступне відкриття вже буде новим
async function checkUpdate() {
  try {
    const text = await (await fetch('js/version.js', { cache: 'no-store' })).text();
    const v = text.match(/VERSION = '([^']+)'/)?.[1];
    if (!v || v === VERSION) return;
    if (navigator.serviceWorker?.controller) updateShell(v);
    pill(`Есть новая версия ${v} — обновить`, () => hardReload(v));
  } catch { /* немає звʼязку — перевіримо наступного разу */ }
}

// Повернулась у застосунок: дотягуємо свіже. Відволіклась на пів хвилини — нічого не перепитуємо,
// а тап по сповіщенню (повідомлення від service worker) оновлює завжди
let hiddenAt = 0;
function refreshAll() {
  checkUpdate();
  markFestive();
  checkNewYear();
  showRecap();
  setTimeout(maybeCookie, 1500);
  refreshLetter();
  loadSos();
  loadPlace();
  // Конверти: нові записки — до наступного заходу на вкладку; відкритий екран не чіпаємо, щоб не збити читання.
  // Крапка на марці — одразу
  get('envelopes').then((list) => { if (Array.isArray(list)) { DATA.envelopes = list; markEnvelopes(); } }).catch(() => {});
  // «Вместе»: другий призначив чи переніс зустріч — лічильник і відкрита шторка одразу нові
  get('together').then((t) => {
    if (!t || JSON.stringify(t) === JSON.stringify(DATA.together)) return;
    DATA.together = t;
    drawChip();
    if (togetherBody?.isConnected && !togetherBody.contains(document.activeElement)) renderTogether(togetherBody);
  }).catch(() => {});
  if (tab !== 'wish') loadWishes().then(markWishes).catch(() => {});
  if (tab === 'plans') refreshPlans(screen).catch(() => {}); else loadPlans().then(markPlans).catch(() => {});
  cycleMod?.loadCycle().then(() => { if (tab === 'cycle' && !document.querySelector('.cy-sheet')) render(); }).catch(() => {});
  // Стрічка перемальовує лише себе — відкритий лист дня не зсувається
  refreshFeed();
}

// Без зв'язку показуємо збережене (api.js) і пробуємо знову кожні 30 с; зв'язок повернувся — дотягуємо свіже
const offlineBar = h('p', { class: 'offline-bar', role: 'status', hidden: true }, 'Нет связи — показываю сохранённое');
document.querySelector('header.top').after(offlineBar);
let offlineTimer = null;
document.addEventListener('radovalka:offline', (e) => {
  offlineBar.hidden = !e.detail;
  clearInterval(offlineTimer);
  if (e.detail) offlineTimer = setInterval(refreshAll, 30000);
  else if (!document.body.classList.contains('is-booting')) refreshAll();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { hiddenAt = Date.now(); return; }
  if (!getKey() || document.body.classList.contains('is-booting')) return;
  tarotToday();
  if (Date.now() - hiddenAt < 30000) return;
  refreshAll();
});

// «🌸 Цикл» (поки лише тестова пара): вкладка з днем циклу й значком фази, тост «теплої» фази раз на добу
let cycleMod = null;
const cycleTab = document.querySelector('.tab[data-tab="cycle"]');
function setupCycle() {
  if (!cycleOn() || cycleMod) return;
  document.body.classList.add('has-cycle');
  document.querySelector('.tab[data-tab="cycle"]').hidden = false;
  import('./cycle.js').then((m) => {
    cycleMod = m;
    m.onCycle(() => m.paintCycleTab(cycleTab));
    return m.loadCycle().then(() => setTimeout(() => { if (!document.querySelector('.sheet, .ask, .welcome, .tour')) m.cycleHello({ open: () => selectTab('cycle') }); }, 2500));
  }).catch(() => {});
}

// «📊 Наш <рік>» 31.12 — сам при першому заході (карта дня тоді лишається в чаті)
function showRecap() {
  if (!recapDue() || document.querySelector('.welcome, .tour')) return;
  import('./recap.js').then((m) => m.openRecap({ auto: true })).catch(() => {});
}
// «☀️ Карта дня»: раз на добу завести свою (сервер вдруге нічого не змінює) — у чаті з'явиться сорочкою догори
function tarotToday() {
  if (!DATA.tarot) return;
  const k = `radovalka:tday:${DATA.side}`;
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
  try { if (localStorage.getItem(k) === day) return; } catch { /* приватне вікно */ }
  send('tarot/today', 'POST').then((r) => {
    if (!r?.tday) return;
    try { localStorage.setItem(k, r.tday.date); } catch { /* приватне вікно */ }
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
    // Перший за день захід — Поліна виносить карту на весь екран; зайнято іншим вікном — лишається в чаті.
    // У день народження будь-кого з двох — теж лише в чаті: в іменинника першим сам з'являється торт, у другого — шарики
    if (!r.tday.opened && !bdayToday() && !nyNight()) {
      setTimeout(() => {
        if (document.querySelector('.sheet, .ask, .welcome, .tour, .recap')) return;
        import('./tarotday.js').then((m) => m.tdayPop(r.tday)).catch(() => {});
      }, 1200);
    }
  }).catch(() => {});
}
const newsList = (list) => h('ul', { class: 'news' }, ...list.map(([v, text]) => h('li', {}, h('b', {}, v), h('span', {}, text))));
// Розгортка, вміст якої будується лише при першому відкритті: сотні версій «Ранее» гальмували відкриття меню
function lazyDetails(cls, label, build) {
  const d = h('details', { class: cls }, h('summary', {}, label));
  d.addEventListener('toggle', () => { if (d.open && d.childElementCount === 1) d.append(build()); });
  return d;
}

// Перемикач «Движение фона»: нахил, пелюстки, падаюча зірка
// Звуки в Радовалці (шкатулка, ігри); push звучить, як налаштовано в телефоні
function soundSwitch() {
  const btn = h('button', { type: 'button', class: 'about-row about-switch', role: 'switch' });
  const paint = () => {
    btn.setAttribute('aria-checked', String(soundOn()));
    btn.replaceChildren(
      h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, '🎵'),
      h('span', { class: 'about-row-label' }, 'Звуки в Радовалке', h('small', {}, 'Письма, ход в игре, пара, победа')),
      h('span', { class: 'about-toggle', 'aria-hidden': 'true' }));
  };
  btn.addEventListener('click', () => { setSound(!soundOn()); paint(); if (soundOn()) sfx('pair'); });
  paint();
  return btn;
}

// Свій інструмент: ним звучить моє тут і в другого все, що прийшло від мене. Згорнутий рядок із поточним;
// розгорнувся — інструменти по сімействах (будуються лише тоді). Тап — одразу послухати
function instrumentPicker() {
  const cur = h('small', {});
  const chips = [];
  const paint = () => {
    const k = myInstrument();
    cur.textContent = INSTRUMENTS[k].name;
    chips.forEach((c) => c.setAttribute('aria-checked', String(c.dataset.k === k)));
  };
  const pick = (k) => {
    setMyInstrument(k);
    paint();
    if (soundOn()) preview(k);
    if (DATA.mine.instrument !== k) { DATA.mine.instrument = k; save('mine', { instrument: k }); }
  };
  const box = h('details', { class: 'instr-pick' },
    h('summary', { class: 'about-row' },
      h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, '🎻'),
      h('span', { class: 'about-row-label' }, 'Мой инструмент', cur),
      h('span', { class: 'about-row-go', 'aria-hidden': 'true' }, '›')));
  box.addEventListener('toggle', () => {
    if (!box.open || chips.length) return;
    box.append(h('div', { class: 'instr-fams', role: 'radiogroup', 'aria-label': 'Мой инструмент' },
      ...INSTRUMENT_FAMILIES.map(([title, keys]) => h('div', { class: 'instr-fam' },
        h('p', { class: 'instr-fam-title' }, title),
        h('div', { class: 'instr-fam-row' }, ...keys.map((k) => {
          const c = h('button', { type: 'button', class: 'instr-chip', role: 'radio', 'data-k': k, onclick: () => pick(k) }, INSTRUMENTS[k].name);
          chips.push(c);
          return c;
        }))))));
    paint();
  });
  paint();
  const p = who().partner;
  return h('div', { class: 'instr' }, box,
    h('p', { class: 'instr-note' }, `${cap(p)} играет ${INSTRUMENTS[partnerInstrument()].on}: так звучат ${p === 'она' ? 'её' : 'его'} письма и ходы`));
}

// Мелодія дзвінка: її чую я, коли дзвонять мені. Згорнутий рядок із поточною; тап по мелодії — послухати й обрати
function ringPicker() {
  const cur = h('small', {});
  const chips = [];
  const paint = () => {
    const k = myRing();
    cur.textContent = RINGS[k].name;
    chips.forEach((c) => c.setAttribute('aria-checked', String(c.dataset.k === k)));
  };
  // На сервер — щоб цією ж мелодією дзвонила «Звонилка»
  const pick = (k) => {
    setMyRing(k); paint(); ringtone(k);
    if (DATA.mine.ring !== k) { DATA.mine.ring = k; save('mine', { ring: k }); }
  };
  const box = h('details', { class: 'instr-pick' },
    h('summary', { class: 'about-row' },
      h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, '📞'),
      h('span', { class: 'about-row-label' }, 'Мелодия звонка', cur),
      h('span', { class: 'about-row-go', 'aria-hidden': 'true' }, '›')));
  box.addEventListener('toggle', () => {
    if (!box.open || chips.length) return;
    box.append(h('div', { class: 'instr-fams' }, h('div', { class: 'instr-fam' },
      h('p', { class: 'instr-fam-title' }, 'Играет, когда звонят тебе'),
      h('div', { class: 'instr-fam-row', role: 'radiogroup', 'aria-label': 'Мелодия звонка' }, ...Object.entries(RINGS).map(([k, r]) => {
        const c = h('button', { type: 'button', class: 'instr-chip', role: 'radio', 'data-k': k, onclick: () => pick(k) }, r.name);
        chips.push(c);
        return c;
      })))));
    paint();
  });
  paint();
  return box;
}

// Який ИИ пише чернетки листів, підписи до мемів, ідеї планів (лише на його половині, діє на обох).
// Не відповів — сервер сам бере наступний; Claude — лише коли задано ключ
const AI_CHOICES = [
  ['auto', 'Авто', 'Сначала бесплатные Qwen и Llama, кончился дневной лимит — Claude'],
  ['qwen', 'Qwen', 'Бесплатно, отвечает за 1–4 секунды'],
  ['llama', 'Llama', 'Бесплатно, как было раньше'],
  ['claude', 'Claude', 'Лучшие тексты, около 2 центов за запрос'],
];
function aiPicker() {
  const cur = h('small', {});
  const note = h('p', { class: 'instr-note' });
  const chips = AI_CHOICES.map(([k, name]) => h('button', {
    type: 'button', class: 'instr-chip', role: 'radio', 'data-k': k, onclick: () => pick(k),
    ...(k === 'claude' && !DATA.claude ? { disabled: true } : {}),
  }, name));
  const paint = () => {
    const k = AI_CHOICES.some(([x]) => x === DATA.mine.ai) ? DATA.mine.ai : 'auto';
    const [, name, about] = AI_CHOICES.find(([x]) => x === k);
    cur.textContent = name;
    note.textContent = DATA.claude || k === 'auto' ? about : `${about}. Claude появится, когда будет ключ`;
    chips.forEach((c) => c.setAttribute('aria-checked', String(c.dataset.k === k)));
  };
  function pick(k) {
    if (DATA.mine.ai === k) return;
    DATA.mine.ai = k;
    save('mine', { ai: k });
    paint();
  }
  paint();
  return h('details', { class: 'instr-pick' },
    h('summary', { class: 'about-row' },
      h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, '🤖'),
      h('span', { class: 'about-row-label' }, 'ИИ-помощник', cur),
      h('span', { class: 'about-row-go', 'aria-hidden': 'true' }, '›')),
    h('div', { class: 'instr-fams' },
      h('div', { class: 'instr-fam-row', role: 'radiogroup', 'aria-label': 'ИИ-помощник' }, ...chips),
      note));
}

// Як приходять листи: конвертом, що відкриваєш сам (за замовчуванням), чи одразу відкритими. Свій для кожного телефона
function autoOpenSwitch() {
  const btn = h('button', { type: 'button', class: 'about-row about-switch', role: 'switch' });
  const paint = () => {
    btn.setAttribute('aria-checked', String(autoOpen()));
    btn.replaceChildren(
      h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, '✉️'),
      h('span', { class: 'about-row-label' }, 'Открывать письма сразу',
        h('small', {}, autoOpen() ? 'Письмо приходит уже открытым' : 'Письмо приходит конвертом и открывается по тапу')),
      h('span', { class: 'about-toggle', 'aria-hidden': 'true' }));
  };
  btn.addEventListener('click', () => { setAutoOpen(!autoOpen()); paint(); });
  paint();
  return btn;
}

function stillSwitch() {
  const btn = h('button', { type: 'button', class: 'about-row about-switch', role: 'switch' });
  const paint = () => {
    const on = !isStill();
    btn.setAttribute('aria-checked', String(on));
    btn.replaceChildren(
      h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, '🌸'),
      h('span', { class: 'about-row-label' }, 'Движение фона', h('small', {}, 'Наклон телефона, лепестки, падающие звёзды')),
      h('span', { class: 'about-toggle', 'aria-hidden': 'true' }));
  };
  btn.addEventListener('click', () => { setStill(!isStill()); paint(); });
  paint();
  return btn;
}

// «Звонилка» — окремий Android-застосунок (hobby-planner/android-call): 📞 в чаті й «Ответить» відкривають її
const getDialer = () => { location.href = DIALER_APK; };
const dialerRow = () => (/Android/.test(navigator.userAgent)
  ? aboutRow('📲', 'Скачать «Звонилку»', 'Для звонков и уведомлений. Обновляется сама', getDialer) : null);

// Тап по «Радовалка»: версія, що нового, вийти на цьому телефоні. showNews — з плашки «обновилась»: одразу розгорнуте «Что нового».
// warm — лише прогріти (див. warmAbout нижче)
function openAbout(showNews, warm) {
  const btn = document.getElementById('about-btn');
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    sheet.remove();
    backdrop.remove();
    btn.focus();
  };
  const logout = async () => {
    if (!await ask({ title: 'Выйти на этом телефоне?', text: 'Чтобы вернуться, понадобится твоя личная ссылка.', yes: 'Выйти' })) return;
    // Без ключа телефон більше нічий — і сповіщення йому слати нікому
    await disablePush().catch(() => { /* сервер прибере підписку сам, коли push-сервіс відповість 410 */ });
    await forgetSaved();
    clearPin();
    forgetSecret();
    setKey(null);
    leave(() => location.replace(location.pathname));
  };
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  // Три свіжі версії, решта — під «Ранее»
  const news = h('details', { class: 'about-news' },
    h('summary', { class: 'about-row' }, ...aboutRowBody('📰', 'Что нового', null)),
    newsList(NEWS.slice(0, 3)),
    NEWS.length > 3 ? lazyDetails('news-more', 'Ранее', () => newsList(NEWS.slice(3))) : null);
  const sheet = h('div', { class: 'sheet sheet-together sheet-about', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'О Радовалке' },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
    h('div', { class: 'sheet-inner' },
      h('div', { class: 'about-head' },
        h('h2', { class: 'title' }, 'Радовалка'),
        h('p', { class: 'about-version' }, `версия ${VERSION}`)),
      // Другий ключ на цьому телефоні (він перевіряє обидві половини) — перемикач першим, окремою карткою з упізнаваним значком
      getAltKey() ? aboutGroup('Половина', sideSwitch()) : null,
      // «Наше» — що відкривають найчастіше: «Вместе» (у шапці лише значок із числом), альбоми для реакцій і плейлист —
      // модулі вантажаться лише на тап; її фото (🍓) веде тільки він, його (🛡️) — вона
      aboutGroup('Наше',
        aboutRow('💞', cap(chipLabel()), 'Наша открытка и дата встречи', () => { close(); setTimeout(openTogether, 300); }),
        ...[['us', reactFace('🌌'), 'Наши фото', 'Для реакции «Вселенная нас любит»'], ['her', '🍓', 'Её фото', 'В сердечке, когда ставишь 🍓 на её письмо'],
          ['his', reactFace('🛡️'), 'Его фото', 'В щите, когда ставишь «Щит» на его письмо'],
          // Її обличчя береться з «Її фото», тож свій рядок аватарки — лише в нього
          ['avin', '🙂', 'Моя аватарка', 'Твоё лицо в Радовалке — например, в шариках в день рождения']]
          .filter(([a]) => a === 'us' || (a === 'his') === (DATA.side === 'vona'))
          .map(([a, face, label, note]) => aboutRow(face, label, note, async () => {
            close();
            try { (await import('./usphoto-edit.js')).openAlbum(a); } catch { toast('Не открылось — обнови Радовалку'); }
          })),
        aboutRow('🎵', 'Плейлист', 'Песни из писем', async () => {
          close();
          try { (await import('./playlist.js')).openPlaylist(); } catch { toast('Не открылось — обнови Радовалку'); }
        }),
        // «📊 Наш <рік>»: підсумки року історіями — з 31.12 по 14.01
        recapOpenNow() ? aboutRow('📊', `Наш ${recapYear()}`, 'Итоги года историями: кто больше писал, звонил и слал сердечки', async () => {
          close();
          try { (await import('./recap.js')).openRecap(); } catch { toast('Не открылось — обнови Радовалку'); }
        }) : null,
        // «⏳ Капсула времени»: лист другому, що відкриється через рік (пишуть 25.12–1.01)
        capsuleRow() ? aboutRow('⏳', 'Капсула времени', `Письмо ${DATA.side === 'vin' ? 'ей' : 'ему'}, которое откроется через год`, async () => {
          close();
          try { (await import('./capsule.js')).openCapsule(); } catch { toast('Не открылось — обнови Радовалку'); }
        }) : null,
        // У грудні — побажання другому на Новий рік (відкриється в його новорічній печеньці опівночі)
        nyWishMonth() ? aboutRow('🎄', `Моё пожелание ${DATA.side === 'vin' ? 'ей' : 'ему'} на Новый год`, `${DATA.side === 'vin' ? 'Она прочтёт' : 'Он прочтёт'} его в новогодней печеньке ровно в полночь`, () => { close(); setTimeout(openNyWish, 300); }) : null),
      // Далі налаштування; довідкове — нижче, вихід — дрібно в самому низу
      aboutGroup('Оформление', themePanel(DATA.side), wxPanel(), stillSwitch(), swapRow(), h('div', {}, h('p', { class: 'about-sub' }, 'Размер букв'), textSizePanel()))));
  // Решта груп — нижче першого екрана: дописуємо по одній у наступних кадрах. Перше відкриття розкладає весь текст
  // меню вперше (браузер ще не знає форми слів) — разом це довга пауза перед появою шторки, а частинами її не видно
  const rest = [
    // Сповіщення цього телефона першими (без них не дізнатись про лист), далі звуки й «Звонилка»
    aboutGroup('Звуки и уведомления', pushPanel(), autoOpenSwitch(), soundSwitch(), instrumentPicker(), ringPicker(), dialerRow()),
    // Замок на вхід (PIN або відбиток), пристрої й дозволи на місце й мікрофон наперед — щоб у біді «Нужна помощь» не питала.
    // «Поделиться местом» — у «＋» переписки й у «Нужна помощь», не тут: це дія, а не налаштування
    aboutGroup('Защита', pinPanel(aboutRow),
      devicesOn()
        ? aboutRow('🔐', 'Устройства', 'Где открыта Радовалка, подтверждение новых', async () => {
          close();
          try { (await import('./devices.js')).openDevices(); } catch { toast('Не открылось — обнови Радовалку'); }
        }) : null,
      aboutRow('🆘', 'Проверить «Нужна помощь»', 'Разрешить место и микрофон заранее', sosCheck)),
    // Лише на його половині: печеньки, ідеї, питання — окремою шторкою (модуль вантажиться за потреби)
    DATA.side === 'vin' ? aboutGroup('Только у тебя',
      aiPicker(),
      aboutRow('🛠', 'Отладка', 'Печеньки, идеи для планов, вопросы «Совпадёт?»', async () => {
        close();
        try { (await import('./debug.js')).openDebug(); } catch { toast('Не открылось — обнови Радовалку'); }
      }),
      aboutRow('⚙️', 'Техническое', 'Сколько занято в базе и хранилище, очистка', async () => {
        close();
        try { (await import('./tech.js')).openTech(); } catch { toast('Не открылось — обнови Радовалку'); }
      })) : null,
    aboutGroup('Помощь',
      // Тур живе на «Письмах» — туди й повертаємось
      aboutRow('🐾', 'Показать подсказки заново', 'Питомцы покажут, где что', () => { close(); selectTab('letter'); setTimeout(startTour, 400); }),
      aboutRow('🤫', 'Секретики питомцев', secretsNote(), () => { close(); openSecrets(); }),
      news),
    h('div', { class: 'about-foot' },
      h('button', { type: 'button', class: 'about-link about-logout is-out', onclick: logout }, 'Выйти на этом телефоне')),
    // Ліцензія записів інструментів (CC BY 3.0) вимагає назвати автора
    h('p', { class: 'about-credit' }, 'Записи инструментов: FluidR3 GM, Frank Wen, лицензия CC BY 3.0. Шорохи и стуки: Kenney, CC0')].filter(Boolean);
  const inner = sheet.querySelector('.sheet-inner');
  if (warm) {
    // Прогрів: розкласти невидимо частинами — по групі за раз, коли телефон вільний, — і прибрати. Обгортка, а не сама
    // шторка в body — інакше фон став би на паузу (is-covered)
    const box = h('div', { 'aria-hidden': 'true', inert: '' }, sheet);
    box.style.cssText = 'position:fixed;left:0;top:0;width:100%;visibility:hidden;pointer-events:none;contain:strict;height:100%';
    warmBox = box;
    // Верх меню теж частинами: найдорожча — перша (шрифти ще холодні), тож що менша, то краще
    rest.unshift(...inner.children);
    inner.replaceChildren();
    document.body.append(box);
    const next = () => {
      // Меню відкрили по-справжньому — прогрів скасовано
      if (warmBox !== box) return;
      if (!rest.length) { box.remove(); warmBox = null; return; }
      inner.append(rest.shift());
      void sheet.offsetHeight;
      whenIdle(next);
    };
    whenIdle(next);
    return;
  }
  if (warmBox) { warmBox.remove(); warmBox = null; }
  document.body.append(backdrop, sheet);
  document.addEventListener('keydown', onKey);
  // Клік по «Радовалка» передає подію — розгортаємо лише на явне true
  if (showNews === true) {
    inner.append(...rest);
    news.open = true;
    requestAnimationFrame(() => news.scrollIntoView({ block: 'start' }));
    return;
  }
  // Поки дописуємо — шторка одразу на повну висоту (меню довше за екран), інакше вона б підростала вгору
  sheet.style.height = '92dvh';
  const more = () => {
    if (!sheet.isConnected) return;
    if (!rest.length) { sheet.style.height = ''; return; }
    inner.append(rest.shift());
    requestAnimationFrame(() => setTimeout(more));
  };
  requestAnimationFrame(() => setTimeout(more));
}
// Перше відкриття меню вперше розкладає весь його текст (шрифти, форми слів, запасний шрифт для значків) — на телефоні
// це помітна пауза. Робимо це раз заздалегідь, коли телефон нічим не зайнятий, — і меню відкривається одразу
let warmBox = null;
const whenIdle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 60));
function warmAbout() {
  whenIdle(() => {
    // Меню вже відкрите — прогрівати нема чого
    if (document.querySelector('.sheet-about')) return;
    try { openAbout(false, true); } catch { /* не вийшло — меню просто відкриється повільніше */ }
  });
}

document.getElementById('about-btn').addEventListener('click', (e) => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    e.currentTarget.querySelector('.wm-ico')?.animate(
      [{ transform: 'rotate(0)' }, { transform: 'rotate(-28deg)' }, { transform: 'rotate(0)' }],
      { duration: 520, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  openAbout();
});

// Перехід на шифрування: те, що цей телефон колись написав відкрито (свої листи, цитати, свої відповіді), — шифруємо й
// віддаємо назад. На кожному запуску, доки не вдасться; вдалось — позначка й більше не питаємо
async function sealOld() {
  if (!hasSecret()) return;
  // sealed2: з 0.2.29 ще фото — телефон, що вже перейшов на 0.2.28, пройде ще раз
  const mark = `radovalka:sealed2:${DATA.side}`;
  try { if (localStorage.getItem(mark) === '1') return; } catch { /* приватне вікно */ }
  try {
    const { rows, imgs = [] } = await get('seal/todo');
    if (rows.length) {
      const sealed = await Promise.all(rows.map(async (r) => Object.fromEntries(
        await Promise.all(Object.entries(r).map(async ([k, v]) => [k, k === 'id' || k === 't' ? v : await seal(v)])))));
      await send('seal', 'POST', { rows: sealed });
    }
    // Фото — по одному (кожне до 1,4 МБ): завантажити своє відкрите, зашифрувати, віддати назад
    for (const name of imgs) await send('seal-img', 'POST', { name, data: await sealBlob(await getBlob(`img/${name}`)) });
    localStorage.setItem(mark, '1');
  } catch { /* нема звʼязку — наступного разу */ }
}

// «Нужна помощь» на екрані замка: у біді PIN не заважає (шторка SOS — поверх замка, замок після неї лишається)
const lockSos = () => sosSlider();

async function start() {
  if (!getKey()) {
    showLock(null, start);
    return;
  }
  let petsReady = null;
  perfWatch();
  perfAt('code');
  try {
    Object.assign(DATA, await get('boot'));
    takeSeen(DATA.seenmap);
    perfAt('data');
    perfMark('boot');
    setFree(DATA.free);
    setHere(DATA.here);
    setGeomag(DATA.geomag);
    setWx(DATA.wx);
    setWx2(DATA.wx2);
    // Фото улюбленців — не чекаємо (0.7.197; на телефоні це було ~0,2 с до екрана): екран малюється одразу,
    // фото встають у свої картки (img[data-pet]), щойно готові; поки нема — картка тримає місце
    petsReady = loadPets().then((rest) => { perfAt('pets'); return rest; }, () => null);
  } catch (e) {
    // Крок 4: ключем — лише привязка, а записатись не вийшло (request уже пробував). Чекає смайлів — вікно вже на
    // екрані; браузер не вміє — сказати; решта (нема звʼязку) — замок із «Повторить». Нова версія — тягнемо одразу
    if (e.code === 'link-only') {
      checkUpdate();
      if (e.enrol === 'wait') return;
      if (e.enrol === 'nocrypto') { import('./devices.js').then((d) => d.enrolFailed()).catch(() => {}); return; }
    }
    // Сервер відповів, але не пустив (забагато спроб, відмова) — не «нема звʼязку»: звʼязок є
    const refused = e.code === 'link-only' ? e.enrol === 'refused' : e.status >= 400;
    showLock(e.status === 401 ? 'bad' : refused ? 'refused' : 'offline', start);
    return;
  }
  // Замок (PIN / відбиток) — до будь-якого екрана з листами; на ньому — «Нужна помощь»
  const locked = performance.now();
  await lock(lockSos);
  // Чекали PIN чи відбиток — це час людини, не телефона: у замір запуску не йде
  perfPause(performance.now() - locked);
  prepLetter(DATA.letter);
  // Старий воркер (або збережений до 0.1.74 boot без мережі) привітального окремо не віддає
  if (!('welcome' in DATA)) DATA.welcome = DATA.letter && !DATA.letter.id ? DATA.letter : null;
  document.body.classList.remove('is-booting');
  try { sessionStorage.removeItem('radovalka:boot-retry'); } catch { /* приватне вікно */ }
  // Інструменти: свій — як збережено на сервері (новий телефон теж), другого — для того, що від нього приходить.
  // Ще не обирали — з першого дня в нього контрабас, у неї дзвіночки
  const instr = (k, side) => instrumentKey(k, DEFAULT_INSTRUMENT[side]);
  setMyInstrument(instr(DATA.mine?.instrument, DATA.side));
  // Мелодія дзвінка — одна на всі мої пристрої; вибрану раніше лише тут піднімаємо на сервер
  if (DATA.mine?.ring) setMyRing(DATA.mine.ring);
  else if (DATA.mine && myRing() !== Object.keys(RINGS)[0]) { DATA.mine.ring = myRing(); save('mine', { ring: myRing() }); }
  setPartnerInstrument(instr(DATA.partnerInstrument, DATA.side === 'vin' ? 'vona' : 'vin'));
  prewarmWrite();
  // Фото для 🌌, 🍓 і 🛡️ — заздалегідь у памʼять, коли телефон вільний: анімація не чекає мережі
  (self.requestIdleCallback || ((fn) => setTimeout(fn, 800)))(() => { US.sync(DATA.us); HER.sync(DATA.her); HIS.sync(DATA.his); AVIN.sync(DATA.avin); AVONA.sync(DATA.avona); }, { timeout: 1500 });
  // Відверті вогняні пари — так само в кеш телефона наперед (раз на 12 годин звіряє список): стріла їх не чекає
  setTimeout(() => import('./fireshow.js').then((m) => m.syncFire18()).catch(() => {}), 6000);
  applySide();
  // Після своєї теми — обмін, якщо діє (і тост, якщо цей телефон його ще не бачив)
  setSwap(DATA.swap);
  // Стріла Стрільця, що прилетіла, поки Радовалка була закрита
  arrowArrived(DATA.arrow, DATA.arrowArt);
  moonArrived(DATA.moon);
  // Дзвонять саме зараз (відкрили Радовалку, поки дзвонить)
  if (DATA.call) import('./call.js').then((m) => m.incoming(DATA.call)).catch(() => {});
  // Кличуть до пазла вдвох (відкрили зі сповіщення)
  if (DATA.duo) import('./duo.js').then((m) => m.duoArrived(DATA.duo)).catch(() => {});
  drawChip();
  loadWishes().then(markWishes).catch(() => {});
  loadPlans().then(markPlans).catch(() => {});
  markLetter();
  markEnvelopes();
  setupCycle();
  perfAt('draw');
  render();
  perfMark('screen');
  // Великі анімації реакцій — заздалегідь, щоб перша реакція не чекала завантаження: через 5 с, коли чат уже
  // намальовано (і замір запуску, чат + 3 с, закінчився), і коли телефон вільний. Реакція раніше — завантажить сама
  setTimeout(() => whenIdle(() => loadFxLive().catch(() => {})), 5000);
  tarotToday();
  // Посилання з ?firstday — перший день наново на цьому пристрої (репетиція в обох): ключ і секрет уже збережені, тож
  // забуваємо слід першого дня й відкриваємось без параметра й без ключа в адресі
  // Або мітка з сервера (DATA.firstday) новіша за ту, що цей пристрій уже відпрацював, — так само, без посилання
  let fdSeen = 0;
  try { fdSeen = Number(localStorage.getItem('radovalka:firstday-seen')) || 0; } catch { /* приватне вікно */ }
  const fdNew = (DATA.firstday || 0) > fdSeen;
  if (fdNew) { try { localStorage.setItem('radovalka:firstday-seen', String(DATA.firstday)); } catch { /* приватне вікно */ } }
  if (fdNew || /[?&]firstday(?:[=&]|$)/.test(location.search)) {
    import('./tour.js').then((t) => t.forgetFirstDay()).finally(() => location.replace(location.pathname));
    return;
  }
  firstDayLook();
  maybeWelcome();
  watchSecrets();
  takeShared();
  syncPush();
  watchPush();
  startOutbox();
  startLive(refreshAll, DATA.pulse);
  startBell();
  watchResume(lockSos);
  // Ярлик «Я в порядке» (довге натискання на іконку): відмітка одразу; адресу чистимо, щоб перезавантаження не повторило
  const act = new URLSearchParams(location.search).get('do');
  if (act === 'checkin') {
    history.replaceState(null, '', location.pathname);
    checkIn();
  }
  // «Звонилки» на телефоні не виявилось (js/call.js, openDialer) — запропонувати скачати (дзвінок у браузері — лише в перевірках)
  if (act === 'nodialer') {
    const call = new URLSearchParams(location.search).get('call');
    history.replaceState(null, '', location.pathname);
    skipDialer();
    dialerGone();
    toast('Звони через «Звонилку»', { label: 'Скачать', run: getDialer }, 10000);
    import('./call.js').then((m) => m.resumeCall(call)).catch(() => {});
  }
  // «Место» не дійшло до «Звонилки» (js/place.js, handOff) — шле сама Радовалка, поки відкрита (loadPlace нижче)
  if (act === 'noplace') {
    history.replaceState(null, '', location.pathname);
    skipDialer();
    dialerGone();
    toast('Место шлёт Радовалка, пока она открыта. В кармане — через «Звонилку»', { label: 'Скачать', run: getDialer }, 10000);
  }
  // Ярлик «Нужна помощь» лише показує повзунок — одним дотиком сигнал не йде
  if (act === 'sos') {
    history.replaceState(null, '', location.pathname);
    const slider = document.querySelector('.sos-slider');
    slider?.scrollIntoView({ block: 'center' });
    slider?.classList.add('is-called');
  }
  loadSos();
  loadPlace();
  sealOld();
  // Пристрої (тест-пара й локально): записати цей чи попросити доступ (dev/docs/e2e-keys-plan.md)
  if (devicesOn()) import('./devices.js').then((d) => d.devicesBoot()).then((st) => { if (st === 'ok') dialerNudge(); }).catch(() => {});
  noteUpdated();
  checkUpdate();
  markFestive();
  checkNewYear();
  showRecap();
  // У «печенькин день» — печенька з передбаченням, трохи згодом після входу
  setTimeout(maybeCookie, 1500);
  // Інші пози улюбленців і оболонка в кеш — коли перший екран уже показано і його запити пішли
  setTimeout(() => petsReady.then((rest) => rest?.()).catch(() => {}), 1500);
  setTimeout(primeShell, 3000);
  setTimeout(warmAbout, 4000);
}

// Помилка, яку ніхто не зловив: інакше кнопка просто «нічого не робить». Нова оболонка вже в кеші, а сторінка ще
// стара — модуль, що вантажиться пізно (редактор фото), просить у старих модулів у памʼяті те, чого там нема:
// тоді перезапуск на нову версію (не частіше разу на хвилину). Решта — коротко на екран (лише в нього), щоб було що переказати
const STALE_MODULE = /does not provide an export named|dynamically imported module|Importing a module script failed/i;
const STALE_AT = 'radovalka:stale-reload';
// Не помилка: браузер переніс перерахунок розміру на наступний кадр
const HARMLESS = /^ResizeObserver loop/;
let shownError = 0;
function uncaught(e) {
  const err = e.reason ?? e.error;
  const msg = String(err?.message || e.message || err || '').slice(0, 160);
  if (!msg || HARMLESS.test(msg) || err?.name === 'AbortError') return;
  let last = 0;
  try { last = Number(sessionStorage.getItem(STALE_AT)) || 0; } catch { /* приватне вікно */ }
  if (STALE_MODULE.test(msg) && Date.now() - last > 60_000) {
    try { sessionStorage.setItem(STALE_AT, String(Date.now())); } catch { /* приватне вікно */ }
    toast('Приложение обновилось — перезапускаю…');
    setTimeout(() => location.reload(), 900);
    return;
  }
  // Текст помилки — лише йому (налагодження); у неї — тихо
  if (DATA.side !== 'vin' || Date.now() - shownError < 4000) return;
  shownError = Date.now();
  toast(`Ошибка: ${msg}`);
}
addEventListener('unhandledrejection', uncaught);
addEventListener('error', (e) => { if (e.error || e.message) uncaught(e); });

registerWorker();
// Відкрили свою повну ссылку — замок на цьому телефоні знімається (так скидають забутий PIN)
if (parseKey(location.hash) && !mixedLink()) clearPin();
takeKeyFromUrl();
// Тестова пара — плашка «ТЕСТ», щоб не сплутати зі справжньою
if (isTestKey(getKey())) document.body.classList.add('is-test');
if (refusedLink()) setTimeout(() => toast(refusedLink() === 'test'
  ? 'Это ссылка тестовой пары — открой её в другом браузере'
  : 'Здесь открыта тестовая пара — настоящую ссылку открой в другом браузере', null, 7000), 1200);
start();
