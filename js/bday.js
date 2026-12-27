// День народження (is-bday, в обох): тап по торту — ритуал (cakewish.js): пісенька, «Загадай желание», задути свічки,
// салют; шари-серця підіймаються, тап — лускають. Рідко й коротко, лише transform/opacity; після — усе прибирається
import { h } from './ui.js';
import { send } from './api.js';
import { sfx } from './sound.js';
import { calm, rnd, px, fireworks } from './nysky.js';
import { take, stage, above, move, loop } from './skylife.js';
import { bdayToday } from './theme.js';
import { DATA } from './data.js';
import { petName, mascotImg } from './icons.js';
import { avatarOf } from './usphoto.js';

const html = document.documentElement;
export const isBday = () => html.classList.contains('is-bday');

// Гніт кожної свічки на картинці торта, % (камера — dev/shaders/cake.frag); задні — першими
export const WICKS = [[41.1, 99.3], [58.9, 99.3], [35.5, 91.6], [64.5, 91.6], [50, 86.8]];
export const cake = () => h('span', { class: 'bday-cake' }, ...WICKS.map(([x, y], i) => {
  const f = h('b', { class: 'bday-flame' });
  f.style.cssText = `left:${x}%;bottom:${y}%;--i:${i}`;
  return f;
}));
const myCake = () => [...document.querySelectorAll('.bday-cake')].find((c) => c.getBoundingClientRect().width);

function sparks(box, [x, y], n, far, colors) {
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2);
    const r = far * rnd(0.55, 1);
    const s = h('b', { class: 'love-spark' });
    s.style.background = colors[i % colors.length];
    s.animate([{ opacity: 1, transform: move([x, y], 'scale(.5)') }, { opacity: 1, offset: 0.4, transform: move([x + Math.cos(a) * r, y + Math.sin(a) * r], 'scale(1.2)') },
      { opacity: 0, transform: move([x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r + 46], 'scale(.2)') }], { duration: rnd(900, 1300), fill: 'both', easing: 'cubic-bezier(.1,.8,.3,1)' });
    box.append(s);
  }
}

// Свічки торта на фоні погасли (задули в ритуалі) — знову загоряться за ms
let relight = 0;
export function cakeOut(ms) {
  document.querySelectorAll('.bday-cake').forEach((c) => c.classList.add('is-out'));
  clearTimeout(relight);
  relight = setTimeout(() => document.querySelectorAll('.bday-cake').forEach((c) => c.classList.remove('is-out')), ms);
}
// Ритуал торта; demo — проба з «Отладки» (рівень мікрофона на екрані, конверт-зразок)
export function blowCandles(demo = false) {
  if (!take('cake', 1500)) return;
  import('./cakewish.js').then((m) => m.cakeWish({ demo })).catch(() => {});
}

// Шари-серця: ближчі — більші й швидші
function balloons() {
  const T = 36000;
  if (!isBday() || calm() || !take('balloons', T)) return;
  const { box, at } = stage(T);
  const n = innerWidth > innerHeight ? 16 : 10;
  for (let i = 0; i < n; i += 1) {
    const near = (i * 0.618) % 1;
    const w = 44 + near * 30;
    const x = innerWidth * ((((i * 4) % n) + rnd(0.15, 0.85)) / n) - w / 2;
    const b = h('i', { class: 'bday-balloon' });
    b.style.cssText = `width:${px(w)};height:${px(w * 1.58)};background-position-x:${(i % 3) * 50}%`;
    const sway = rnd(10, 24); const ph = rnd(0, 6);
    b.animate(Array.from({ length: 11 }, (_, k) => {
      const t = k / 10;
      return { transform: move(at(x + Math.sin(t * 6 + ph) * sway, innerHeight + 20 - t * (innerHeight + w * 1.6 + 60)), `rotate(${(Math.cos(t * 6 + ph) * 6).toFixed(1)}deg)`) };
    }), { duration: 24000 - near * 8000, delay: i * 1000, fill: 'both', easing: 'linear' });
    box.append(b);
  }
}
// Лопнув шарик — улюбленець каже побажання: тому, хто народився, — йому самому; другому — про нього ({w} — його/її)
const WISH_MINE = [
  'С днём рождения! Этот шарик был со счастьем — оно твоё 🎈',
  'Желаю, чтобы сегодня всё было вкусным, как торт 🎂',
  'Пусть радости будет больше, чем шариков в небе',
  'Лопнул — значит, желание уже летит исполняться ✨',
  'От меня — обнимашки без счёта весь год 🐾',
  'Желаю выходных без будильника и завтраков в постель',
  'Пусть год будет тёплым, как мой бок на диване',
  'Самый вкусный кусок торта — тебе. Ну, почти весь 🎂',
  'Желаю, чтобы мечты сбывались быстрее, чем я ем',
  'Ещё шарик — ещё одно желание. Лопай дальше! 🎈',
];
const WISH_FOR = [
  'Этот шарик — за {w} улыбку 🎈',
  'Лопнул за {w} счастье! Ещё парочку? 🎈',
  'Обними {w} покрепче: сегодня можно дважды',
  'Шарик за {w} мечты — пусть сбываются ✨',
  'Сегодня {w} день. Торт делим честно: мне кусочек 🎂',
  'Этот шарик — за то, чтобы {w} год был лёгким 🎈',
  'Самое время написать что-нибудь тёплое, я подожду 🐾',
  'Шарик лопнул, а праздник только начинается!',
  'Сегодня всем можно чуть больше торта — так и передай 🎂',
  'Лопай дальше: каждый шарик — подарок к {w} празднику 🎁',
];
// Його побажання їй у її день (чернетка — він править): з його аватаркою, через раз із улюбленцями
const WISH_HIM = [
  'С днём рождения, солнышко! Ты лучшее, что со мной случилось ❤️',
  'Загадывай что угодно — я помогу, чтобы сбылось ✨',
  'Каждый шарик — это поцелуй от меня 😘',
  'Спасибо, что ты у меня есть. Сегодня весь мир — твой',
  'Пусть этот год будет таким же тёплым, как твоя улыбка',
  'Ещё шарик — ещё одно «люблю». Лопай, их много 🎈',
  'Ты самая красивая именинница на свете 🌹',
  'Обнимаю крепко-крепко, где бы я ни был',
];
let wishBox = null;
let wishOff = 0;
// Колода: кожне побажання (і кожен улюбленець) — раз, поки не скінчаться всі, потім заново й у новому порядку
const decks = new Map();
function draw(list) {
  const key = list.join('\n');
  let d = decks.get(key);
  if (!d?.length) { d = [...list].sort(() => Math.random() - 0.5); decks.set(key, d); }
  return d.pop();
}
const anyPet = () => { const pets = Object.keys(DATA.mascots || {}); return pets.length ? draw(pets) : null; };
// Хмаринка зверху: обличчя (улюбленець, його аватарка, а без улюбленців — шарик) і рядок
function say(face, who, line, ms = 4200) {
  if (document.hidden) return;
  wishBox?.remove();
  clearTimeout(wishOff);
  const box = h('div', { class: 'bday-wish', role: 'status' }, face, h('span', { class: 'bubble' }, who ? h('b', {}, `${who}: `) : null, line));
  wishBox = box;
  document.body.append(box);
  wishOff = setTimeout(() => { box.classList.add('is-out'); setTimeout(() => box.remove(), 400); }, ms);
}
const petFace = (pet) => (pet ? h('span', { class: 'mascot', 'aria-hidden': 'true', html: mascotImg(pet) }) : h('span', { class: 'mascot bday-wish-ball', 'aria-hidden': 'true' }, '🎈'));
function petWish() {
  const pet = anyPet();
  const mine = (html.dataset.side === 'vin') === html.classList.contains('is-hisday');
  // У її день на її телефоні — через раз він сам, якщо поставив аватарку
  // Проба її дня з «Отладки» на його телефоні — його побажання теж, як побачить вона
  const herPhone = html.dataset.side === 'vona' || (herPreview && !html.classList.contains('is-hisday'));
  const him = (mine || herPreview) && herPhone && avatarOf('vin');
  if (him && Math.random() < 0.5) { say(h('span', { class: 'mascot', 'aria-hidden': 'true' }, h('img', { src: him, alt: '' })), 'Он', draw(WISH_HIM)); return; }
  // Свої побажання улюбленця (з бази: lines.bdaywish / lines['bdaywish-for'], масив чи { vona, vin }) — теж колодою; нема — спільні
  let own = pet ? DATA.mascots[pet]?.lines?.[mine ? 'bdaywish' : 'bdaywish-for'] : null;
  if (own && !Array.isArray(own)) own = own[DATA.side];
  const text = draw(own?.length ? own : mine ? WISH_MINE : WISH_FOR).replaceAll('{w}', html.classList.contains('is-hisday') ? 'его' : 'её');
  say(petFace(pet), pet ? petName(pet) : '', text);
}
// Шарики летять після торта: у того, хто народився, — коли закрив ритуал; у другого й після ритуалу сьогодні — одразу.
// Перша хвиля — з підказкою, що їх треба лускати
let freed = false;
let hinted = false;
export function balloonsGo() {
  freed = true;
  // Чат — до останнього повідомлення: рядки на всю ширину не заважають тапати
  import('./feed.js').then((m) => m.foldForBalloons()).catch(() => {});
  // Поки відкритий торт чи шторка — чекати: підказка під ними пропала б
  const go = () => {
    if (html.classList.contains('is-covered') || document.querySelector('.cw-stage')) { setTimeout(go, 1500); return; }
    balloons();
    if (hinted || !isBday()) return;
    hinted = true;
    const pet = anyPet();
    setTimeout(() => say(petFace(pet), pet ? petName(pet) : '', 'Лопай шарики — в каждом пожелание 🎈', 6000), 1800);
    // Святкова печенька — після торта й перших шариків (cookie.js)
    setTimeout(() => import('./cookie.js').then((m) => m.maybeCookie({ bday: true })).catch(() => {}), 20000);
  };
  setTimeout(go, 700);
}
function pop(b) {
  const r = b.getBoundingClientRect();
  // Анімація знятого вузла йшла б далі, ще й у головному потоці
  b.getAnimations().forEach((a) => a.cancel());
  b.remove();
  sfx('pop');
  petWish();
  popSend();
  if (calm()) return;
  const { box, at } = above(1500);
  sparks(box, at(r.left + r.width / 2, r.top + r.width / 2), 18, r.width * 1.1, ['#FFE0A0', '#FF8FB4', '#FF5A6E']);
}

// Лопаю шарики в день народження (свій чи другого) — другому летить: пачкою раз на кілька секунд, щоб не слати на кожен тап
let popN = 0;
let popT = 0;
function popSend() {
  if (!bdayToday()) return;
  popN += 1;
  clearTimeout(popT);
  popT = setTimeout(() => { const n = popN; popN = 0; send('bday-pop', 'POST', { n }).catch(() => { popN += n; }); }, 2500);
}
// А в мене, коли другий лопає шарики: хмаринка (у мій день — побажання мені, у його — що він святкує) і сердечка. Скільки вже показали — пам'ятаємо, щоб не повторювати
const POP_SEEN = 'radovalka:pop-seen';
const POP_LINES = [
  'Каждый шарик это пожелание тебе ✨',
  'Это всё тебе: счастья, тепла и вкусного торта 🎂',
  'Загадала, чтобы у тебя всё получилось',
  'И ещё один за твою улыбку 💕',
  'Лопает и думает о тебе',
  'Пусть сбудется всё, что задумал ✨',
  'Шарик за шариком, и целый год радости',
  'Это обнимашка, только в виде шарика 🤗',
];
const POP_LINES_HER = [
  'Каждый шарик это пожелание тебе ✨',
  'Это всё тебе: счастья, тепла и вкусного торта 🎂',
  'Загадал, чтобы у тебя всё получилось',
  'И ещё один за твою улыбку 💕',
  'Лопает и думает о тебе',
  'Пусть сбудется всё, что задумала ✨',
  'Шарик за шариком, и целый год радости',
  'Это обнимашка, только в виде шарика 🤗',
];
// Другий лопає шарики на своєму святі ({to} — йому / їй)
const POP_OWN = [
  'Загадывает желания ✨',
  'Празднует! Присоединяйся 🎉',
  'Самое время написать {to} что-нибудь тёплое',
  'Шариков всё меньше, желаний всё больше',
  'Улыбается, это точно 💕',
];
let popWait = null;
export function popArrived(pop) {
  if (!bdayToday()) return;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(POP_SEEN) || '{}'); } catch { /* */ }
  if (pop.at <= (seen.at || 0)) return;
  const fresh = pop.n - (seen.day === pop.day ? seen.n || 0 : 0);
  if (fresh <= 0) return;
  popWait = { pop, fresh };
  showPops();
}
function showPops() {
  if (!popWait) return;
  if (document.hidden || html.classList.contains('is-covered') || document.querySelector('.cw-stage, .cookie-layer, [role="dialog"]')) { setTimeout(showPops, 2000); return; }
  const { pop, fresh } = popWait;
  popWait = null;
  try { localStorage.setItem(POP_SEEN, JSON.stringify(pop)); } catch { /* */ }
  const she = DATA.side === 'vin';
  const who = she ? 'Она' : 'Он';
  const m10 = fresh % 10; const m100 = fresh % 100;
  const word = m10 === 1 && m100 !== 11 ? 'шарик' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'шарика' : 'шариков';
  const mine = bdayToday() === (she ? 'hisday' : 'herday');
  const did = `${she ? 'лопнула' : 'лопнул'} ${fresh > 1 ? `${fresh} ` : ''}${word} ${mine ? 'за тебя' : 'на своём празднике'} 🎈`;
  const line = mine ? draw(she ? POP_LINES : POP_LINES_HER) : draw(POP_OWN).replace('{to}', she ? 'ей' : 'ему');
  const face = avatarOf(she ? 'vona' : 'vin');
  say(face ? h('span', { class: 'mascot', 'aria-hidden': 'true' }, h('img', { src: face, alt: '' })) : h('span', { class: 'mascot bday-wish-ball', 'aria-hidden': 'true' }, '🎈'),
    who, `${did} ${line}`, 6000);
  sfx('pop');
  if (calm()) return;
  const { box, at } = above(2200);
  for (let i = 0; i < Math.min(fresh, 5); i += 1) {
    setTimeout(() => sparks(box, at(innerWidth * rnd(0.2, 0.8), innerHeight * rnd(0.25, 0.55)), 22, 90, ['#FFE0A0', '#FF8FB4', '#FF5A6E']), i * 280);
  }
}

// Тап по торту чи шару: true — влучили
// inRow — тап припав на рядок переписки: шарик лопається й крізь нього, а торт — ні (гортала довге повідомлення над тортом — пісня не вмикається)
export function tapBday(x, y, inRow = false) {
  if (!isBday()) return false;
  const hit = (el, m = 0) => { const r = el.getBoundingClientRect(); return r.width && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; };
  const b = [...document.querySelectorAll('.bday-balloon')].reverse().find((el) => hit(el, 6));
  if (b) { pop(b); return true; }
  const c = myCake();
  if (inRow || !c || !hit(c, 14)) return false;
  blowCandles();
  return true;
}

const salute = () => { if (isBday()) fireworks(); };
// Проба з «Отладки»: шари, салют і ритуал торта, як у сам день у того, хто народився
let herPreview = false;
export function bdayNow() {
  herPreview = !html.classList.contains('is-hisday');
  setTimeout(() => { herPreview = false; }, 180000);
  setTimeout(() => blowCandles(true), 600);
}
// У сам день у того, хто народився, ритуал почнеться сам — раз на день, коли екран вільний (без шторок і перших вікон).
// Кличуть на старті, коли приїхали дати з «Вместе» (markFestive) і коли застосунок знову на екрані.
// Чекає, скільки треба: першою вранці вискакує «Карта дня», знайомство на новому телефоні — довше
const WISHED = 'radovalka:cake-wished';
let waiting = false;
export function wishToday() {
  const side = html.dataset.side;
  if (waiting || !isBday()) return;
  // Не мій день або ритуал сьогодні вже був — шарикам чекати торта нема чого
  const free = () => { if (!freed) balloonsGo(); };
  if (bdayToday() !== (side === 'vin' ? 'hisday' : 'herday')) { free(); return; }
  const day = new Date().toDateString();
  try { if (localStorage.getItem(WISHED) === day) { free(); return; } } catch { free(); return; }
  waiting = true;
  const go = () => {
    // Згорнули застосунок — чекання до повернення (visibilitychange нижче кличе знову)
    if (new Date().toDateString() !== day || document.hidden) { waiting = false; return; }
    const busy = html.classList.contains('is-covered') || html.classList.contains('is-fx') || document.body.classList.contains('is-calling')
      || document.querySelector('.fire-show, .cookie-layer, .react-layer, .fx-hold, .cw-stage, [role="dialog"]');
    if (busy) { setTimeout(go, 2000); return; }
    waiting = false;
    try { localStorage.setItem(WISHED, day); } catch { /* приватне вікно */ }
    blowCandles();
  };
  setTimeout(go, 3000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wishToday(); });
export function bdayLoop() {
  loop(salute, 3500, 60000, 0.5);
  // Шарики — хвиля за хвилею без пропусків: щойно екран вільний (закрили торт, шторку) — нова за кілька секунд
  setInterval(() => { if (freed) balloons(); }, 4000);
}
