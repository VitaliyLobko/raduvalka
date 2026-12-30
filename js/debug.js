// «🛠 Отладка» — лише на його половині: «Посмотреть» (свята, небо й погода, печеньки — кожне на своїй підшторці),
// «Справочники» (передбачення, ідеї, питання «Совпадёт?», колода Таро, звуки) і «Проверка». Нічого звідси не йде до неї
import { DATA } from './data.js';
import { get, swapKeys } from './api.js';
import { forgetFirstDay } from './tour.js';
import { ask } from './ask.js';
import { h, toast, aboutGroup, aboutRow } from './ui.js';
import { previewCookie, allFortunes } from './cookie.js';
import { previewNewYear } from './newyear.js';
import { previewShower, batsNow, previewMoon } from './depth.js';
import { skyNow } from './skylife.js';
import { bdayNow } from './bday.js';
import { CATS } from './plans.js';
import { SAME_TOPICS } from './samefeed.js';
import { LIVE, RARE, reactFx } from './fx.js';
import { AYE, pirateFace } from './pirate.js';
import { SNOW, snowFace } from './snowball.js';
import { viewDrawing } from './drawcard.js';
import { INSTRUMENTS, SOUND_NAMES, myInstrument, playAs, soundOn, soundParts } from './sound.js';
import { previewTheme, previewing, HER_PATTERNS, auroraTry, herSeason } from './theme.js';

// Одна шторка за раз; підшторка замість «Отладки», після ✕ чи Escape — назад до неї (back)
function sheet(label, cls, back, ...kids) {
  const onKey = (e) => { if (e.key === 'Escape') close(true); };
  const close = (goBack) => {
    document.removeEventListener('keydown', onKey);
    box.remove();
    backdrop.remove();
    if (goBack && back) back();
  };
  const backdrop = h('div', { class: 'backdrop', onclick: () => close(true) });
  const box = h('div', { class: `sheet sheet-together sheet-about ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': back ? 'Назад к отладке' : 'Закрыть', onclick: () => close(true) }, '✕'),
    h('div', { class: 'sheet-inner' }, ...kids));
  document.body.append(backdrop, box);
  document.addEventListener('keydown', onKey);
  return close;
}

const section = (title, items) => [h('h3', { class: 'about-group-title' }, title), h('ol', { class: 'fortune-list' }, ...items)];

function openFortunes() {
  const { regular, golden, newYear } = allFortunes();
  sheet('Все предсказания', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, 'Предсказания'),
    ...section(`🎄 Новогодние · ${newYear.length}`, newYear.map((t) => h('li', {}, t))),
    ...section(`✨ Золотые · ${golden.length}`, golden.map((t) => h('li', {}, t))),
    ...section(`🥠 Обычные · ${regular.length}`, regular.map((t) => h('li', {}, t))));
}

// Проба Хелловіну: на 20 с його телефон бере її осінній вигляд із Джеком-ліхтарем, потім повертає свій
function previewHalloween() {
  const root = document.documentElement;
  const was = { side: root.dataset.side, dark: root.hasAttribute('data-dark'), cls: root.className };
  root.dataset.side = 'vona';
  root.removeAttribute('data-dark');
  root.classList.remove('is-aurora', 'is-milky', 'is-ocean', 'is-forest', 'is-summer', 'is-winter', 'is-newyear', 'is-love', 'is-bday');
  root.classList.add('is-autumn', 'is-halloween');
  toast('Хэллоуин у неё — 20 секунд 🎃 Тапни по небу');
  batsNow();
  skyNow();
  setTimeout(() => { root.dataset.side = was.side; root.toggleAttribute('data-dark', was.dark); root.className = was.cls; }, 20000);
}

// Проба грози (небо, дощ, перша блискавка за 1,5 с), веселки, хуртовини чи спеки — на хвилину; потім усе як насправді (stormRestore)
async function previewStorm(kind) {
  const [m, c, w] = await Promise.all([import('./storm.js'), import('./checkin.js'), import('./weather.js')]);
  const wx = { snow: '🌨 Метель', heat: '☀️ Жара', mind: '🌪 Вихрь мыслей', love: '💐 Цветы и сердечки' }[kind];
  w.weather(wx ? kind : '');
  if (wx) {
    m.storm(false);
    m.rainbow(false);
    if (kind !== 'heat') setTimeout(w.weatherGust, 3000);
    toast(`${wx} — на минуту, только у тебя`);
  } else if (kind === 'storm') {
    m.rainbow(false);
    m.storm(true);
    setTimeout(m.stormStrike, 1500);
    toast('⛈️ Гроза — на минуту, только у тебя');
  } else {
    m.storm(false);
    m.rainbow(true);
    toast('🌈 Радуга — на минуту');
  }
  setTimeout(c.stormRestore, 60000);
}

// Проба 14 лютого: картина в обох однакова, тож на хвилину — просто на його половині
function previewLove() {
  const root = document.documentElement;
  const was = ['is-aurora', 'is-milky', 'is-ocean', 'is-forest'].filter((c) => root.classList.contains(c));
  root.classList.remove(...was);
  root.classList.add('is-love');
  skyNow();
  toast('Фон 14 февраля — на минуту ❤️‍🔥');
  setTimeout(() => { root.classList.remove('is-love'); root.classList.add(...was); }, 60000);
}

// Проба днів народження: картина в обох однакова, тож на хвилину — просто на його половині
function previewBday(mine) {
  const root = document.documentElement;
  const was = root.className;
  root.classList.remove('is-aurora', 'is-milky', 'is-ocean', 'is-forest', 'is-love');
  root.classList.add('is-bday');
  root.classList.toggle('is-hisday', mine);
  bdayNow();
  toast('День рождения — на 3 минуты 🎂 Задуй свечи, потом лопай шарики');
  setTimeout(() => { root.className = was; }, 180000);
}

// Запас ідей «Планов» — із сервера (їй сервер його не віддає)
async function openPool() {
  let pool;
  try { pool = await get('plan-pool'); } catch { toast('Не загрузилось — нет связи'); return; }
  const total = Object.values(pool).reduce((n, l) => n + l.length, 0);
  sheet('Идеи для планов', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, `Идеи · ${total}`),
    ...CATS.filter(([k]) => pool[k]?.length).flatMap(([k, emoji, label]) => section(`${emoji} ${label} · ${pool[k].length}`,
      pool[k].map(([t, n]) => h('li', {}, h('b', {}, t), n ? h('br') : null, n ? h('small', {}, n) : null)))));
}

function openSameQs() {
  const total = SAME_TOPICS.reduce((n, [, , qs]) => n + Object.keys(qs).length, 0);
  sheet('Вопросы «Совпадёт?»', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, `Совпадёт? · ${total}`),
    h('p', { class: 'hint' }, 'В игре 10 вопросов, из каждой темы хотя бы один'),
    ...SAME_TOPICS.flatMap(([emoji, title, qs]) => section(`${emoji} ${title} · ${Object.keys(qs).length}`,
      Object.values(qs).map(([q, a, b]) => h('li', {}, q, h('br'), h('small', {}, `${a} · ${b}`))))));
}

// Пульт звуків: обрати інструмент і зіграти будь-яку подію. Остання група — звуки без інструмента (однакові в усіх)
const SFX_GROUPS = [
  ['💌 Письма', [['letter', 'Пришло письмо'], ['sent', 'Отправлено'], ['open', 'Конверт открыт']]],
  ['🎲 Игры', [['turn', 'Твой ход'], ['place', 'Крестик'], ['drop', 'Фишка'], ['line', 'Рисочка'], ['flip', 'Карточка'],
    ['pair', 'Пара'], ['miss', 'Мимо'], ['tick', 'Раз, два'], ['tock', 'Три!'], ['reveal', 'Руки открылись'],
    ['win', 'Победа'], ['lose', 'Проигрыш'], ['draw', 'Ничья'], ['splash', 'Морской бой: мимо'],
    ['dice', 'Кубики: бросок'], ['heartbeat', 'Кубики: жар']]],
  ['🥠 Печеньки и планы', [['cookieIn', 'Печенька пришла'], ['cookie', 'Разломить'], ['goldIn', 'Золотая пришла'],
    ['gold', 'Разломить золотую'], ['spin', 'Барабан'], ['pick', 'Барабан встал'], ['like', 'План: ❤️'], ['pass', 'План: ✕ или ⏳'],
    ['match', 'Совпали планы']]],
  ['🎂 Праздники', [['bday', 'С днём рождения (песенка)']]],
  ['🔇 Без инструмента, у всех одинаково', [['react', 'Реакция'], ['laugh', 'Тыква хохочет'], ['blow', 'Задули свечи'], ['pop', 'Шарик лопнул'], ['love', 'Сердечки'], ['shot', 'Выстрел'], ['hit', 'Попал'],
    ['sunk', 'Потопил'], ['note', 'Записка в кораблике'], ['bell', 'Звоночек: зовут'], ['ring', 'Звоночек: зовёшь'], ['sos', 'SOS: тревога у второго']]],
];
function openSounds() {
  let inst = myInstrument();
  const chips = h('div', { class: 'instr-row', role: 'radiogroup', 'aria-label': 'Инструмент' });
  const paint = () => chips.replaceChildren(...Object.entries(INSTRUMENTS).map(([k, { name }]) => h('button', {
    type: 'button', class: 'instr-chip', role: 'radio', 'aria-checked': String(k === inst),
    onclick: () => { inst = k; paint(); playAs('pair', inst); },
  }, name)));
  paint();
  const listed = new Set(SFX_GROUPS.flatMap(([, list]) => list.map(([k]) => k)));
  const rest = SOUND_NAMES.filter((k) => !listed.has(k)).map((k) => [k, k]);
  const groups = rest.length ? [...SFX_GROUPS, ['Прочее', rest]] : SFX_GROUPS;
  sheet('Все звуки', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, 'Звуки'),
    h('p', { class: 'hint' }, soundOn() ? 'Тап по инструменту — послушать его (первый раз запись грузится пару секунд). Твой выбор в «Звуках» не меняется'
      : 'Звуки выключены — включи в «О Радовалке» → «Звуки»'),
    chips,
    h('p', { class: 'hint' }, '🎤 — запись шума, 🎵 — нота инструмента, который выбран выше. Без значков — простой синтез'),
    ...groups.flatMap(([title, list]) => [h('h3', { class: 'about-group-title' }, title),
      h('div', { class: 'instr-row sfx-row' }, ...list.map(([k, label]) => {
        const { inst: i, rec } = soundParts(k);
        return h('button', { type: 'button', class: 'instr-chip', onclick: () => playAs(k, inst) },
          label, rec || i ? h('span', { class: 'sfx-marks', 'aria-hidden': 'true' }, `${rec ? '🎤' : ''}${i ? '🎵' : ''}`) : null);
      }))]));
}

// «Играть за двоих»: у грі зʼявляється кнопка «🎭 За неё» — її ходи йдуть її ключем (на цьому телефоні є обидва)
const BOTH = 'radovalka:debug-both';
const bothOn = () => { try { return localStorage.getItem(BOTH) === '1'; } catch { return false; } };
function bothRow() {
  const note = () => (bothOn() ? 'Включено: в игре кнопка «🎭 За неё»' : 'Ходить и за неё — проверить игру одному');
  const row = aboutRow('🎭', 'Играть за двоих', note(), () => {
    try { localStorage.setItem(BOTH, bothOn() ? '0' : '1'); } catch { /* приватне вікно */ }
    row.querySelector('small').textContent = note();
    toast(bothOn() ? 'Включено — открой игру, вверху «🎭 За неё»' : 'Выключено');
  });
  return row;
}

async function rehearse() {
  const yes = await ask({ title: 'Репетиция первого дня у неё?', text: 'Сброшу на этом телефоне тур, оформление и подсказки, отключу уведомления — тур спросит их заново. Письма, конверты и ключи останутся. Откроется её половина', yes: 'Начать' });
  if (!yes) return;
  await forgetFirstDay();
  swapKeys();
  location.replace(location.pathname);
}

// Пункт, що закриває шторку й за мить показує пробу (щоб шторка не закривала фон)
const later = (close, fn) => () => { close(); setTimeout(fn, 300); };

// «Праздники»: Новий рік, Хелловін, 14 лютого, дні народження
function openHolidays() {
  // Пробний Новий рік — у тій темі, що зараз на екрані (обмін темами чи її половина — так само); у її вигляді — з його побажанням
  const de = document.documentElement;
  const look = de.dataset.side === 'vin' ? null : de.hasAttribute('data-dark') ? 'dark' : 'light';
  const ny = async () => {
    close();
    let wish = null;
    if (look) { try { wish = (await get('ny-wish'))?.mine || null; } catch { /* без мережі — фраза зі списку */ } }
    setTimeout(() => previewNewYear({ look, wish }), 300);
  };
  const close = sheet('Праздники', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, 'Праздники'),
    aboutGroup('Новый год',
      aboutRow('🎆', 'Показать Новый год', 'Отсчёт, печенька и салют — в текущей теме', ny),
      aboutRow('📊', 'Итоги года', 'Истории «Наш год» — сами покажутся 31.12', () => { close(); setTimeout(async () => (await import('./recap.js')).openRecap(), 300); })),
    aboutGroup('Дни рождения',
      aboutRow('🔥', 'Показать твой день рождения', 'Фон, шары, салют и торт: песенка, желание, задуть свечи (с уровнем микрофона) — на 3 минуты', later(() => close(), () => previewBday(true))),
      aboutRow('🌹', 'Показать её день рождения', 'Тоже на 3 минуты', later(() => close(), () => previewBday(false)))),
    aboutGroup('Другие дни',
      aboutRow('❤️‍🔥', 'Показать День влюблённых', 'Фон, который 14 февраля будет у вас обоих, — на минуту', later(() => close(), previewLove)),
      aboutRow('🌋', 'Показать 8 Марта у неё', 'Гора в её весне извергает сердечки. 8 марта — само раз за день и по тапу на гору', later(() => close(), () => {
        const mine = document.documentElement.dataset.side !== 'vona';
        if (mine) previewTheme({ p: 'spring', dark: false });
        setTimeout(async () => { (await import('./volcano.js')).erupt(true); }, 1400);
        if (mine) setTimeout(() => { if (previewing()) previewTheme(null); }, 18500);
      })),
      aboutRow('🎃', 'Показать Хэллоуин у неё', '31 октября тыква становится Джеком-фонарём, летают мыши и ведьма, привидение пугается хохота — 20 секунд', later(() => close(), previewHalloween))));
}

// «Небо и погода»: гроза, веселка, хуртовина, спека, зорепад, місяць
function openSky() {
  const close = sheet('Небо и погода', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, 'Небо и погода'),
    aboutGroup('Погода от настроения',
      aboutRow('⛈️', 'Посмотреть грозу', 'Небо, дождь и молнии — только у тебя, на минуту; настроение не меняется', later(() => close(), () => previewStorm('storm'))),
      aboutRow('🌈', 'Показать радугу', 'Как будет у обоих до конца дня после грозы — на минуту', later(() => close(), () => previewStorm('bow'))),
      aboutRow('🌨', 'Посмотреть метель', 'Как будет у обоих после «🥶» — на минуту, только у тебя', later(() => close(), () => previewStorm('snow'))),
      aboutRow('☀️', 'Посмотреть жару', 'Как будет у обоих после «🥵» — на минуту, только у тебя', later(() => close(), () => previewStorm('heat'))),
      aboutRow('🌪', 'Посмотреть вихрь мыслей', 'Как будет у обоих после «🤯» — на минуту, только у тебя', later(() => close(), () => previewStorm('mind'))),
      aboutRow('💐', 'Посмотреть цветы', 'Как будет у обоих после «🥰 Скучаю» — на минуту, только у тебя', later(() => close(), () => previewStorm('love')))),
    aboutGroup('Ночное небо',
      aboutRow('🌌', 'Сияние у меня', 'Твоё небо в магнитную бурю (любой фон) — на минуту; каждое нажатие — буря сильнее (5 → 9)', later(() => close(), () => { const k = nextKp(); auroraTry(60000, k); toast(`🌌 Буря ${k} из 9 — сияние на минуту`); })),
      aboutRow('💚', 'Сияние у неё', 'Её ночное небо в магнитную бурю — на минуту; каждое нажатие — буря сильнее (5 → 9)', later(() => close(), () => {
        const mine = document.documentElement.dataset.side !== 'vona';
        if (mine) previewTheme({ p: herSeason(), dark: true });
        const k = nextKp();
        auroraTry(60000, k);
        if (mine) setTimeout(() => { if (previewing()) previewTheme(null); }, 60000);
        toast(`💚 Буря ${k} из 9 — у неё сияние на минуту`);
      })),
      aboutRow('🌠', 'Показать звездопад', 'Как в ночь Геминид, 13–14 декабря, — 30 секунд в твоём небе', later(() => close(), () => previewShower(false))),
      aboutRow('💗', 'Звездопад у неё', 'Её ночное небо с розовыми звёздами — 30 секунд', later(() => close(), () => previewShower(true))),
      aboutRow('🌙', 'Попробовать «Спокойной ночи»', 'Как светится луна у того, кому пожелали, и кнопка под луной днём — 3 минуты', later(() => close(), () => previewMoon('night'))),
      aboutRow('🌕', 'Показать полнолуние', 'Луна крупнее и ярче, на второй тап воет Джастис — 3 минуты', later(() => close(), () => previewMoon('full')))));
}

// «Её темы»: її узор (весна, лаванда, море, осінь, зима, Новий рік) днем чи вночі — на його телефоні, поки не поверне.
// Нічого не зберігається: перезапуск Радовалки теж повертає свою
let herDark = false;
// Проба сили бури: 5, 6, 7, 9 по колу
const TRY_KP = [5, 6, 7, 9];
let tryKpAt = -1;
const nextKp = () => TRY_KP[(tryKpAt = (tryKpAt + 1) % TRY_KP.length)];
const backRow = (close) => aboutRow('↩️', 'Вернуть мою тему', 'Сейчас на экране её тема', () => { close(); previewTheme(null); toast('Твоя тема вернулась'); });
function openHerThemes() {
  const now = previewing();
  if (now) herDark = now.dark;
  const seg = h('div', { class: 'mk-chips mk-kind want-seg her-seg', role: 'radiogroup', 'aria-label': 'Днём или ночью' });
  const drawSeg = () => seg.replaceChildren(...[[false, '☀️ Днём'], [true, '🌙 Ночью']].map(([v, label]) => h('button', {
    type: 'button', role: 'radio', class: 'mk-chip', 'aria-checked': String(herDark === v), onclick: () => { herDark = v; drawSeg(); },
  }, label)));
  drawSeg();
  const tiles = HER_PATTERNS.map(([v, icon, label]) => h('button', {
    type: 'button', class: 'theme-tile', 'aria-pressed': String(now?.p === v),
    onclick: () => {
      close();
      setTimeout(() => {
        previewTheme({ p: v, dark: herDark });
        toast(`Её «${label}» ${herDark ? 'ночью' : 'днём'}`, { label: 'Вернуть', run: () => previewTheme(null) });
      }, 300);
    },
  }, h('span', { class: 'theme-tile-ic', 'aria-hidden': 'true' }, icon), h('span', {}, label)));
  const close = sheet('Её темы', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, 'Её темы'),
    h('p', { class: 'hint' }, 'Её узор у тебя на экране, пока не нажмёшь «Вернуть» (или до перезапуска). У неё ничего не меняется'),
    now ? aboutGroup('Сейчас', backRow(() => close())) : null,
    seg,
    h('div', { class: 'theme-tiles is-3 her-themes', role: 'group', 'aria-label': 'Узор' }, ...tiles));
}

// Пробний рисунок: сердечко й усмішка, ніби щойно намальовані пальцем
function demoDrawing(dark) {
  const line = (color, w, n, at) => [color, w, Array.from({ length: n + 1 }, (_, i) => [...at(i / n).map(Math.round), i ? 22 : 0]).flat()];
  const heart = (t) => { const a = t * 6.283; return [400 + 17 * 16 * Math.sin(a) ** 3, 400 - 17 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; };
  return { v: 1, dark: dark ? 1 : 0, bg: null, s: [line(1, 28, 70, heart), line(4, 28, 3, (t) => [310, 330 + t * 40]), line(4, 28, 3, (t) => [490, 330 + t * 40]), line(4, 14, 22, (t) => [290 + 220 * t, 440 + 80 * Math.sin(t * 3.14)]), line(2, 14, 30, (t) => [140 + 520 * t, 820 + 26 * Math.sin(t * 18)])] };
}

// «2027» і сердечко — для бенгальського вогню
function demoFire() {
  const line = (color, q, dt = 26) => [color, 28, q.flatMap(([x, y], i) => [Math.round(x), Math.round(y), i ? dt : 0]), 'pen'];
  const two = (x) => [[x, 250], [x + 6, 225], [x + 25, 200], [x + 50, 187], [x + 78, 187], [x + 102, 203], [x + 113, 230], [x + 107, 262], [x + 88, 295], [x + 62, 326], [x + 32, 360], [x + 2, 392], [x + 60, 389], [x + 122, 390]];
  const zero = (x) => Array.from({ length: 21 }, (_, i) => { const a = -1.5 - i / 20 * 6.283; return [x + 62 + 56 * Math.cos(a), 290 + 102 * Math.sin(a)]; });
  const seven = [[570, 200], [600, 198], [632, 196], [662, 195], [692, 194], [677, 226], [662, 260], [647, 294], [632, 330], [622, 362], [615, 395]];
  const heart = Array.from({ length: 60 }, (_, i) => { const a = 0.05 + i / 59 * 6.18; return [400 + 208 * Math.sin(a) ** 3, 670 - 13 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; });
  return { v: 1, dark: 1, bg: null, s: [line(2, two(105)), line(2, zero(258)), line(2, two(415)), line(2, seven), line(1, heart)] };
}
// Те саме пензлями: маркер, перо, блискітки, штампи
function demoBrushes(dark) {
  const line = (color, w, n, kind, at, dt = () => 16) => [color, w, Array.from({ length: n + 1 }, (_, i) => [...at(i / n).map(Math.round), i ? Math.round(dt(i / n)) : 0]).flat(), kind];
  const heart = (k, cy) => (t) => { const a = t * 6.283; return [400 + k * 16 * Math.sin(a) ** 3, cy - k * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; };
  const wave = (y, a) => (t) => [100 + 600 * t, y + a * Math.sin(t * 12)];
  return { v: 1, dark: dark ? 1 : 0, bg: null, s: [line(3, 14, 60, 'snow', wave(90, 18)), line(1, 28, 90, 'glit', heart(17, 420)), line(1, 14, 60, 'heart', heart(9, 410)), line(2, 28, 24, 'mark', (t) => [150 + 500 * t, 800]), line(dark ? 0 : 5, 28, 70, 'pen', wave(800, 34), (t) => 5 + 26 * Math.sin(t * 12) ** 2), line(2, 14, 60, 'star', wave(930, 14))] };
}

// «Чат»: що бачить той, кому прислали, — сніжок, рисунок на очах, живі смайли. Нічого не надсилається
function openChatShow() {
  const stage = () => document.getElementById('screen');
  const show = (g) => reactFx(stage(), g);
  const photo = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = photo.files[0];
    if (!f) return;
    try {
      const bg = await (await import('./draw.js')).shrinkPhoto(f);
      close();
      viewDrawing({ ...demoDrawing(true), glass: 'photo', bg }, 'proba', true);
    } catch { toast('Это фото не открылось'); }
  } });
  const close = sheet('Чат', 'debug-sub', openDebug, photo,
    h('h2', { class: 'title' }, 'Чат'),
    aboutGroup('Прислали',
      aboutRow('❄️', 'Снежок в меня', 'Как прилетит её снежок. Снег можно стереть пальцем', later(() => close(), () => show(SNOW))),
      aboutRow('☃️', 'Снежок у неё', 'Твой снежок на её дневной теме — потом вернётся твоя', later(() => close(), () => {
        const swap = document.documentElement.dataset.side !== 'vona';
        if (swap) previewTheme({ p: herSeason(), dark: false });
        setTimeout(() => show(SNOW), swap ? 900 : 0);
        if (swap) setTimeout(() => { if (previewing()) previewTheme(null); }, 8000);
      })),
      aboutRow('✏️', 'Рисунок на глазах', 'Светлый лист: как рисунок появляется линия за линией', later(() => close(), () => viewDrawing(demoDrawing(false), 'proba', true))),
      aboutRow('🌙', 'Рисунок на тёмном листе', 'То же, линии светятся', later(() => close(), () => viewDrawing(demoDrawing(true), 'proba', true))),
      aboutRow('🎇', 'Бенгальский огонь', 'Так она видит рисунок на тёмном листе с 15 декабря по 14 января', later(() => close(), () => viewDrawing(demoFire(), 'proba', true, true))),
      aboutRow('✨', 'Блёстки и штампы', 'Все кисти на светлом листе', later(() => close(), () => viewDrawing(demoBrushes(false), 'proba', true))),
      aboutRow('🌟', 'Блёстки на тёмном листе', 'То же, линии светятся', later(() => close(), () => viewDrawing(demoBrushes(true), 'proba', true)))),
    aboutGroup('Замёрзшее стекло',
      aboutRow('🎄', 'С огоньками', 'Замерзает, проступает рисунок, потом протри пальцем', later(() => close(), () => viewDrawing({ ...demoDrawing(true), glass: 'lights' }, 'proba', true))),
      aboutRow('🌌', 'С сиянием', null, later(() => close(), () => viewDrawing({ ...demoDrawing(true), glass: 'aurora' }, 'proba', true))),
      aboutRow('🖼', 'С фото', 'Выбери любое фото из галереи — оно никуда не уйдёт', () => photo.click())),
    h('h3', { class: 'about-group-title' }, 'Живые смайлы — тапни любой'),
    h('div', { class: 'emo-cells debug-live' }, ...[SNOW, ...LIVE.filter((e) => e !== SNOW)].map((e) => h('button', {
      type: 'button', class: 'emo-cell', 'aria-label': e === SNOW ? 'Снежок' : e === AYE ? 'Да, капитан!' : e, onclick: later(() => close(), () => show(e)),
    }, e === SNOW ? snowFace() : e === AYE ? pirateFace() : e))),
    h('h3', { class: 'about-group-title' }, 'Редкие финалы — в чате примерно раз из десяти'),
    h('div', { class: 'emo-cells debug-live' }, ...RARE.map((e) => h('button', {
      type: 'button', class: 'emo-cell', 'aria-label': `Редкий финал: ${e}`, onclick: later(() => close(), () => reactFx(stage(), e, false, null, false, true)),
    }, e === AYE ? pirateFace() : e))));
}

// «Печеньки»: пробні печеньки (справжню не тратять)
function openCookies() {
  const close = sheet('Печеньки', 'debug-sub', openDebug,
    h('h2', { class: 'title' }, 'Печеньки'),
    aboutGroup('Попробовать',
      aboutRow('🥠', 'Показать печеньку', 'Пробная: настоящую не тратит, отправить нельзя', later(() => close(), () => previewCookie(false))),
      aboutRow('✨', 'Показать золотую', null, later(() => close(), () => previewCookie(true))),
      aboutRow('🎄', 'Показать новогоднюю', 'Та, что выпадет 1 января', later(() => close(), () => previewCookie('ny')))));
}

export function openDebug() {
  if (DATA.side !== 'vin') return;
  const sub = (open) => () => { close(); open(); };
  const count = SAME_TOPICS.reduce((n, [, , qs]) => n + Object.keys(qs).length, 0);
  const close = sheet('Отладка', 'debug-sheet', null,
    h('h2', { class: 'title' }, 'Отладка'),
    h('p', { class: 'hint' }, 'Видно только тебе. Отсюда ничего не уходит, кроме твоего новогоднего пожелания — его она увидит 1 января'),
    aboutGroup('Посмотреть',
      aboutRow('🎉', 'Праздники', 'Новый год, дни рождения, 14 февраля, Хэллоуин', sub(openHolidays)),
      aboutRow('🌦', 'Небо и погода', 'Гроза, радуга, метель, жара, вихрь мыслей, цветы, звездопад, луна', sub(openSky)),
      aboutRow('💬', 'Чат', 'Снежок, рисунок на глазах, все живые смайлы', sub(openChatShow)),
      aboutRow('🥠', 'Печеньки', 'Обычная, золотая, новогодняя — пробные', sub(openCookies)),
      aboutRow('🌸', 'Её темы', previewing() ? 'Сейчас на экране её тема' : 'Весна, лаванда, море, осень, зима, Новый год — днём и ночью', sub(openHerThemes))),
    previewing() ? aboutGroup('Сейчас', backRow(() => close())) : null,
    aboutGroup('Справочники',
      aboutRow('📜', 'Все предсказания', null, sub(openFortunes)),
      aboutRow('💡', 'Все идеи', 'Запас для «Подкинуть идеи»', sub(openPool)),
      aboutRow('💞', 'Вопросы «Совпадёт?»', `${count} штук по темам`, sub(openSameQs)),
      aboutRow('📖', 'Колода Таро', '78 карт: значение, совет и вопрос дня', () => { close(); setTimeout(async () => (await import('./tarotdeck.js')).openDeck(), 300); }),
      aboutRow('🎻', 'Все звуки', 'Любой инструмент, любое событие', sub(openSounds))),
    aboutGroup('Проверка',
      bothRow(),
      aboutRow('🎬', 'Репетиция первого дня у неё', 'Открытка, тур с разрешениями, весна днём — как в первый раз. Письма и ключи остаются', () => { close(); rehearse(); })));
}
