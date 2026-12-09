// Ігри на двох у стрічці: картки спору й «🎁 Желание», підписи рядків і спільні правила ігор (ходи, поля, знаки ♂/♀).
// Сама гра — у duel.js, вантажиться при відкритті (openDuel нижче) — щоб не тягнути її й морський бій при старті
import { DATA, who } from './data.js';
import { h, toast, cap } from './ui.js';
import { burst } from './fx.js';
import { mascotImg, petName, petLine } from './icons.js';
import { diceShow, diceIcons } from './dice.js';
const dsend = async (...a) => (await import('./duel.js')).dsend(...a);
export const openDuel = async (...a) => (await import('./duel.js')).openDuel(...a);

// Улюбленці «радять» на мій хід — шкідливо й смішно. Своя фраза улюбленця з бази — lines.gametip
const TIPS = {
  rps: ['Бумагу не бери, она ненадёжная.', 'Камень. Всегда камень. Ну, почти всегда.', 'Покажи ножницы, но с очень уверенным лицом.',
    'Смотри в глаза и выбирай третье.', 'Говорят, после камня всегда бумага. Или нет.', 'Ножницы режут бумагу, а я — колбаску. Бери ножницы.',
    'Закрой глаза и тыкай. Я всегда так делаю.', 'Покажи лапу. А, у тебя рука. Ну, тоже сойдёт.', 'Шепну по секрету: камень. Только никому.',
    'Ножницы сегодня острые. Мне так кажется.', 'Считай до трёх и бери то, что первое в голову придёт.',
    'Новички чаще начинают с камня. Бумага это знает.', 'Кто выиграл, часто повторяет. Подумай, чем ответить.',
    'Три раза одно и то же почти никто не кидает. Хитрость!', 'Ножницы в начале показывают реже всего. Сюрприз?',
    'После проигрыша обычно меняют ход. А я меняю диван.', 'Повторить прошлый ход? Смело. Или хитро.'],
  ttt: ['Конём ходи!', 'Ставь в угол, углы любят победителей.', 'Центр — для слабаков. Хотя нет, ставь в центр.',
    'Нарисуй сердечко. Ой, тут так нельзя?', 'Главное — не туда, где уже занято.', 'Лапой бы вот сюда. Или туда.',
    'Крестик — это два нолика, которые поссорились.', 'Нолики круглые, как мячик. Уважаю нолики.',
    'Хочешь, сяду на клеточку? Тогда её никто не займёт.', 'Угол, центр, угол. Или наоборот. Я забываю.',
    'Два в ряд у соперника? Сначала закрой, потом мечтай.', 'Сделай вилку: две угрозы сразу. Мне вилки тоже нравятся.',
    'На угол отвечают центром. Так в умных книжках пишут.', 'Противоположный угол — коварный ход. Уважаю коварство.',
    'Ничья — тоже хорошо. Никто не плачет, все гладят меня.'],
  c4: ['Конём ходи!', 'Бросай в середину, там теплее.', 'Смотри наискосок, там вечно кто-то прячется.',
    'Брось и сделай вид, что так и задумано.', 'Если проиграешь — это был не мой совет.', 'Бросай повыше. Хм, всё равно падает вниз.',
    'Я тоже люблю ронять вещи сверху. Бросай!', 'Четыре в ряд? У меня четыре лапы, я в теме.', 'Столбик слева скучает. Порадуй его.',
    'Можно я подержу фишку? Обещаю не грызть.', 'Не спеши. Я вот могу полдня смотреть в окно.',
    'Середина — главное место. Как диван в квартире.', 'Под чужую тройку не бросай: сверху станет четыре.',
    'Две угрозы сразу не закроешь. Сделай две!', 'Посмотри, нет ли у соперника трёх в ряд. Я тоже посмотрю.',
    'Иногда лучший ход — помешать. Мешать я умею лучше всех.', 'Строй снизу, фишкам нужна опора. Мне тоже.'],
  db: ['Не закрывай третью сторону — подаришь клетку.', 'Две черты у клетки? Не трогай её, пусть другой мучается.',
    'Длинную цепочку отдают последней. Так коты-гроссмейстеры делают.', 'Замкнёшь клетку — ходи ещё. Жадничать можно!',
    'Черты по краю безопасные, пока их много.', 'Я бы нарисовал хвостик. Но тут только палочки.',
    'Посчитай, сколько безопасных черт осталось. Я считаю до трёх.', 'Иногда выгодно отдать две клетки, чтобы забрать пять.'],
  mm: ['Запоминай, где кто сидит. Я вот запомнил, где миска.', 'Сначала открой новую карточку, а вторую — ту, что уже видели.',
    'Это я! И вон там тоже я. Найди нас обоих.', 'Не спеши: посмотри на поле, прежде чем тыкать.',
    'Угловые карточки забываются чаще всего. Проверено.', 'Нашёл пару — ходи ещё. Жадничать можно!',
    'Я на всех фото красивый, но пары разные.', 'Если не помнишь, открывай с краю и запоминай.'],
  bs: ['Стреляй в середину, там точно кто-то прячется.', 'Попал? Стреляй рядом — кораблики длинные.', 'Кораблики не касаются друг друга. Значит, вокруг потопленного пусто.',
    'Я бы спрятался в углу. Но я и так всегда в углу.', 'Буль! Ой, это я в миску.', 'Записки внутри! Топи скорее, интересно же.',
    'Стреляй крестиком: через клеточку. Так хитрые капитаны делают.', 'Мимо — не беда. Море большое, звёзд на всех хватит.',
    'Я плавать не умею, но болею за тебя.', 'Кораблики боятся щекотки. Целься в бок.'],
  any: ['Хвостом чую: сейчас будет красиво.', 'Думай сколько надо. Только миска сама не наполнится.', 'Победишь — с тебя вкусняшка.',
    'Я в тебя верю. Почти.', 'Выиграешь или нет, обнимашки всё равно будут.', 'Почеши мне за ухом и ходи. Так удачнее.',
    'Сделай умное лицо. Мне помогает.', 'Я тихонько посмотрю. Только посоплю немножко.',
    'Ты играешь, я болею. За тебя, конечно.', 'Хорошая партия. Лапу даю.', 'Засчитываю любой ход, если потом погладишь.',
    'Глубоко вдохни. Я так перед прыжком на шкаф делаю.', 'Я на твоей стороне. И на твоей подушке.',
    'Ходи красиво, вдруг нас снимают.', 'Весь дом за тебя. Ну, я точно.', 'Сыграем потом в мячик? Это моя любимая игра.',
    'Если что, я болею из-под одеяла.'],
};
// Порада: на першому моєму ході в грі — завжди, далі — на кожному другому; та сама фраза двічі поспіль не йде
const TIP_CHANCE = 0.5;
const tipGames = new Set();
// Рішення на хід (гра:хід → улюбленець і фраза чи null): поле перемальовується, поки думаєш, — порада не стрибає й не зникає
const tipTurns = new Map();
let lastTip = '';
// Випадковий улюбленець із порадою під полем
export function petTip(kind, g) {
  const pets = Object.keys(DATA.mascots || {});
  if (!pets.length) return null;
  const turn = `${g.id}:${g.n ?? g.rounds?.length ?? 0}`;
  if (!tipTurns.has(turn)) {
    const first = !tipGames.has(g.id);
    tipGames.add(g.id);
    let pick = null;
    if (first || Math.random() < TIP_CHANCE) {
      const pool = [...TIPS[kind], ...TIPS.any].filter((t) => t !== lastTip);
      lastTip = pool[Math.floor(Math.random() * pool.length)];
      pick = { key: pets[Math.floor(Math.random() * pets.length)], text: lastTip };
    }
    tipTurns.set(turn, pick);
  }
  const pick = tipTurns.get(turn);
  if (!pick) return null;
  const { key } = pick;
  const line = petLine(key, 'gametip', pick.text);
  return h('div', { class: 'pet-tip', role: 'note' },
    h('span', { class: 'pet-tip-face', 'aria-hidden': 'true', html: mascotImg(key) }),
    h('p', {}, h('b', {}, petName(key)), ' ', line));
}

export const MOVES = [['r', '✊', 'Камень'], ['s', '✌️', 'Ножницы'], ['p', '✋', 'Бумага']];
export const GLYPH = Object.fromEntries(MOVES.map(([k, g]) => [k, g]));
export const BEAT = { r: 'Камень тупит ножницы', s: 'Ножницы режут бумагу', p: 'Бумага накрывает камень' };
// doer — хто робить: справу (собака, посуд) — той, хто програв; вибір (фільм, куди піти, желание) — переможець.
// «Просто так» — без ставки
export const PRESETS = {
  free: { icon: '🎲', label: 'Просто так', short: 'Просто так' },
  wish: { icon: '🎁', label: 'На желание', short: 'На желание', doer: 'winner', me: 'Желание загадываешь ты', them: (p) => `Желание загадывает ${p}` },
  dog: { icon: '🐶', label: 'Кто гуляет с собакой', short: 'Гулять с собакой', doer: 'loser', me: 'С собакой гуляешь ты', them: (p) => `С собакой гуляет ${p}` },
  dishes: { icon: '🧽', label: 'Кто моет посуду', short: 'Мыть посуду', doer: 'loser', me: 'Посуду моешь ты', them: (p) => `Посуду моет ${p}` },
  film: { icon: '🎬', label: 'Кто выбирает фильм', short: 'Выбрать фильм', doer: 'winner', me: 'Фильм выбираешь ты', them: (p) => `Фильм выбирает ${p}` },
  place: { icon: '🧳', label: 'Кто выбирает, куда пойдём', short: 'Куда пойдём', doer: 'winner', me: 'Куда пойдём — выбираешь ты', them: (p) => `Куда пойдём — выбирает ${p}` },
};
export const POLL = 3000;

export const GAMES = { rps: { icon: '✊', name: 'Камень-ножницы' }, ttt: { icon: '♂️♀️', name: 'Крестики-нолики' }, c4: { icon: '🔵🔴', name: 'Четыре в ряд' }, bs: { icon: '🚢', name: 'Морской бой' }, db: { icon: '✏️', name: 'Точки и квадраты' }, mm: { icon: '🐾', name: 'Найди пару' } };
// Ігри на полі: розмір, фішки, дієслово ходу; drop — фішка падає донизу стовпчика
export const GRIDS = {
  ttt: { kind: 'ttt', w: 3, h: 3, icon: '♂️', verb: 'ставь' },
  c4: { kind: 'c4', w: 7, h: 6, icon: '🔵', verb: 'бросай', drop: true },
  // «Точки и квадраты»: w×h клітинок, хід — рисочка (номер ребра), замкнув клітинку — ходиш ще
  db: { kind: 'db', w: 3, h: 3, icon: '✏️', verb: 'проводи черту', dots: true },
  // «Найди пару»: 4×4 карточки з фото улюбленців, за хід — дві; пара твоя — ходиш ще
  mm: { kind: 'mm', w: 4, h: 4, icon: '🐾', verb: 'открывай карточки', memo: true },
};
export const gridOf = (g) => (Object.hasOwn(GRIDS, g?.game ?? '') ? GRIDS[g.game] : null);
// Фішки — знаки ♂/♀ лінією: фішка належить стороні (він — синій ♂, вона — червона ♀), хто б не ходив першим
const SYM = {
  he: '<path d="M23.07 16.93A10 10 0 1 0 8.93 31.07A10 10 0 1 0 23.07 16.93" pathLength="1"/><path d="M23.5 16.5 34 6" pathLength="1"/><path d="M25 6h9v9" pathLength="1"/>',
  she: '<path d="M20 25A10 10 0 1 1 20 5A10 10 0 1 1 20 25" pathLength="1"/><path d="M20 25v12" pathLength="1"/><path d="M14 31h12" pathLength="1"/>',
};
export const mySex = () => (DATA.side === 'vona' ? 'she' : 'he');
export const otherSex = () => (mySex() === 'he' ? 'she' : 'he');
export const sexOf = (c, mine) => (c === mine ? mySex() : otherSex());
export const symSvg = (sex) => '<svg viewBox="0 0 40 40">' + SYM[sex] + '</svg>';
export const sym = (sex, cls = '') => h('span', { class: 'gsym is-' + sex + cls, 'aria-hidden': 'true', html: symSvg(sex) });

export const gen = () => (who().partner === 'она' ? 'её' : 'его');
const icon = (g) => PRESETS[g.preset]?.icon || (gridOf(g)?.icon ?? '✊');
export const isBoard = (g) => !!gridOf(g);
export const isBs = (g) => g?.game === 'bs';
export const kindOf = (g) => gridOf(g)?.kind ?? (isBs(g) ? 'bs' : 'rps');
export const duelKind = kindOf;
export const gameName = (kind) => `${GAMES[kind].icon} ${GAMES[kind].name}`;
// Поступ гри, який я бачив: камінь-ножиці — розіграні раунди, хрестики — зроблені ходи
const progress = (g) => (isBoard(g) || isBs(g) ? g.n : g.rounds.length);
const scoreOf = (g) => `${Math.max(g.score.me, g.score.them)}:${Math.min(g.score.me, g.score.them)}`;

// Скільки цієї гри я вже бачив (раундів чи ходів)
const seenKey = () => `radovalka:duel-seen:${DATA.side}`;
export function seenRounds(g) {
  try {
    const [id, n] = (localStorage.getItem(seenKey()) || '').split(':');
    return id === g.id ? Number(n) || 0 : 0;
  } catch { return progress(g); }
}
// Дограні ігри, підсумок яких я вже бачив (останні 30), — інакше після нової гри старі рядки знову «посмотри, кто победил»
const doneKey = () => `radovalka:duel-done:${DATA.side}`;
function doneSeen() {
  try { return JSON.parse(localStorage.getItem(doneKey()) || '[]'); } catch { return []; }
}
export const sawEnd = (g) => doneSeen().includes(g.id) || (seenRounds(g) >= progress(g));
export function markSeen(g) {
  try {
    localStorage.setItem(seenKey(), `${g.id}:${progress(g)}`);
    if (g.done && !doneSeen().includes(g.id)) localStorage.setItem(doneKey(), JSON.stringify([g.id, ...doneSeen()].slice(0, 30)));
  } catch { /* приватне вікно */ }
  document.dispatchEvent(new CustomEvent('radovalka:duel-seen'));
}

// Підсумок словами: для готової ставки — хто робить, «Просто так» і своя — за ким перемога
export function duelResult(g) {
  const p = PRESETS[g.preset];
  const won = g.done.won;
  // У хрестиках рахунок завжди 1:0 — не пишемо
  // У хрестиках і «Четыре в ряд» рахунок завжди 1:0 — не пишемо; у точках — клітинки
  const plain = isBoard(g) && !gridOf(g).dots && !gridOf(g).memo;
  const score = plain ? '' : `, ${scoreOf(g)}`;
  const victory = `победа за ${won ? 'тобой' : who().partner === 'она' ? 'ней' : 'ним'}`;
  if (g.preset === 'free') return `🏆 ${cap(victory)}${score}`;
  if (p) return `${p.icon} ${(p.doer === 'winner') === won ? p.me : p.them(who().partner)}${plain ? '' : ` (${scoreOf(g)})`}`;
  return `🏆 «${g.topic}»: ${victory}${score}`;
}

// Картка спору в стрічці: тема, рахунок, чий хід. Дограний, але розкриття ще не бачила — рахунок «?», щоб не зіпсувати
export function duelCard(g, onOpen) {
  const hidden = g.done && !sawEnd(g);
  const turn = !g.done && !g.myMove;
  // «На желание»: переможець ще не загадав — кличемо загадати
  const toWish = g.done && !hidden && g.preset === 'wish' && g.done.won && !g.wish;
  const state = g.done ? (hidden ? '🏆 Игра окончена' : duelResult(g)) : turn ? (g.needFleet ? 'Расставь флот' : 'Твой ход')
    : isBs(g) && !g.ready ? `Ждём, когда ${who().partner} расставит флот` : `Ждём ${gen()} ход`;
  const go = hidden ? 'Посмотреть' : turn ? 'Сходить' : toWish ? '🎁 Загадать' : null;
  const n = (x) => h('b', {}, String(x));
  const mini = () => h('span', { class: `duel-card-board is-${kindOf(g)}`, 'aria-hidden': 'true' }, ...[...(gridOf(g)?.dots ? g.boxes || '' : g.board)].map((c, i) => h('i', { class: g.line?.includes(i) ? 'is-line' : '' }, c === '.' ? '' : sym(sexOf(c, g.mark)))));
  // Догране й ще не бачене — не «?», а розмите поле (чи рахунок) і «Чья победа? 👀»: видно, що всередині результат
  const mid = hidden
    ? h('span', { class: 'duel-card-secret' }, isBoard(g) ? mini() : h('span', { class: 'duel-card-score' }, n('?'), h('i', {}, ':'), n('?')), h('b', {}, 'Чья победа? 👀'))
    : !isBoard(g) ? h('span', { class: 'duel-card-score' }, h('span', {}, cap(who().partner)), n(g.score.them), h('i', {}, ':'), n(g.score.me), h('span', {}, 'Ты'))
      : mini();
  return h('button', {
    type: 'button', class: `duel-card${turn || toWish ? ' is-turn' : ''}${g.done ? ' is-done' : ''}`, onclick: onOpen,
    'aria-label': `${GAMES[kindOf(g)].name}, «${g.topic}»: ${state}`,
  },
  // Назва гри й ставка — одним рядком: ставка маленькою плашкою, а не великим заголовком
  h('span', { class: 'duel-card-head' }, isBoard(g) || isBs(g) ? gameName(kindOf(g)) : `${gameName('rps')} · до двух побед`,
    h('span', { class: 'duel-card-stake' }, `${icon(g)} ${g.topic}`)),
  mid,
  h('span', { class: 'duel-card-foot' }, h('span', { class: 'duel-card-state' }, state), go ? h('span', { class: 'duel-card-go' }, go) : null));
}
// Що малює картка — для підпису рядка стрічки (перемальовується, лише коли змінилось)
export const duelSig = (g) => JSON.stringify([g.score, g.myMove, g.theirMoved, g.done, sawEnd(g), g.rounds.length, g.n, g.board, g.wish]);

// «🎁 Желание» окремим рядком у стрічці: висить, поки той, хто програв, не відмітить «Исполнено ✓»
export function gwishCard(n) {
  const w = n.wish;
  if (!w) return null;
  const card = h('div', { class: `duel-card gwish-card${w.done ? ' is-done' : !w.mine ? ' is-turn' : ''}` });
  const berry = w.src === 'berry';
  // «🎲 Кубики»: купон — подарунок того, хто кидав; за кнопкою — той самий кидок на весь екран, тоді текст тут
  const dice = w.src === 'dice';
  let shown = !berry && !dice;
  const icon = berry ? '🍓' : dice ? '🎲' : '🎁';
  const from = who().partner === 'она' ? 'от неё' : 'от него';
  const head = dice ? (w.mine ? `🎲 Твой купон ${who().partner === 'она' ? 'ей' : 'ему'}` : `🎲 ${who().partner === 'она' ? 'Она дарит' : 'Он дарит'} тебе купон`)
    : w.mine ? `${icon} Твоё желание${berry ? ' на встречу' : ''}` : `${icon} Желание${berry ? ' на встречу' : ''} ${from}`;
  const reveal = async () => {
    if (!dice) { shown = true; paint(); return; }
    diceShow(w, () => { shown = true; paint(); }, { id: n.game, onChange: (nw) => Object.assign(w, nw) });
  };
  const paint = () => card.replaceChildren(...[
    h('span', { class: 'duel-card-head' }, head),
    shown && dice && w.icons ? diceIcons(w.icons) : null,
    shown ? h('span', { class: 'duel-card-topic gwish-text' }, w.text)
      : h('button', { type: 'button', class: 'duel-card-topic gwish-reveal', onclick: reveal }, dice ? '🎲 Смотреть бросок' : 'Показать желание'),
    dice && shown && w.haggled != null ? h('span', { class: 'duel-card-state' }, w.mine ? `🎲 ${cap(who().partner)} поторговалась — перебросила один кубик` : '🎲 Ты поторговалась ✓') : null,
    h('span', { class: 'duel-card-foot' }, w.done ? h('span', { class: 'duel-card-state' }, dice ? `🔥 Было жарко${w.stars ? ` ${'★'.repeat(w.stars)}${'☆'.repeat(5 - w.stars)}` : ''}` : 'Исполнено ✓')
      : w.mine ? h('span', { class: 'duel-card-state' }, dice ? `${cap(who().partner)} предъявит на встрече 😏` : `Ждёт, когда ${who().partner} исполнит`)
        : dice ? stars() : h('button', { type: 'button', class: 'duel-card-go gwish-done', onclick: done }, 'Исполнено ✓'))].filter(Boolean));
  // «Было жарко»: тап по зірці — оцінка й «виконано» разом
  const stars = () => h('span', { class: 'dice-stars', role: 'group', 'aria-label': 'Было жарко — оцени' },
    h('span', { class: 'dice-stars-label' }, '🔥 Было жарко?'),
    ...[1, 2, 3, 4, 5].map((k) => h('button', { type: 'button', class: 'dice-star', 'aria-label': `${k} из 5`, onclick: (e) => done(e, k) }, '★')));
  async function done(e, starsN = null) {
    const btn = e.currentTarget; btn.disabled = true;
    const r = await wishDone(n.game, starsN);
    if (!r) { btn.disabled = false; return; }
    Object.assign(w, r);
    card.className = 'duel-card gwish-card is-done';
    paint();
    burst(card, dice ? '🎲' : '🎁', 10);
  }
  paint();
  return card;
}

export async function wishDone(id, stars = null) {
  try {
    const r = await dsend('duel/wish-done', 'POST', { id, ...(stars ? { stars } : {}) });
    document.dispatchEvent(new CustomEvent('radovalka:marked'));
    toast(`Исполнено ✓ — ${who().partner} узнает`);
    return r.wish;
  } catch (e) {
    toast(e.status ? 'Не получилось — желание уже отмечено' : 'Не отметилось — нет связи');
    return null;
  }
}
