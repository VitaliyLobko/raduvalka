// «🔐 Сейф»: хто ховає, пише дві ставки (як у лотереї), задає код із 4 різних картинок із 6 і скільки спроб (6/8/10).
// Другий підбирає код: після спроби над кожною картинкою лампочка: золота «на своём месте», біла «есть, но не там», тьмяна «нет». Відкрив — виконує той, хто
// ховав; не встиг — виконує той, хто ламав. Остання спроба — «решающая» (стукіт серця, дверця тремтить)
import { who } from './data.js';
import { send } from './api.js';
import { h, toast, reduceMotion, cap } from './ui.js';
import { burst } from './fx.js';
import { sfx } from './sound.js';
import { gameSheet } from './games.js';
import { stakeEditor } from './stakes.js';

// Шість картинок коду — золоті лінії одним стилем (ключі — ті самі, що перевіряє сервер)
const ICONS = {
  lips: '<path d="M2.5 12C5 8.5 8 6.6 10.5 8c.7.4 1.1.9 1.5 1.3.4-.4.8-.9 1.5-1.3C16 6.6 19 8.5 21.5 12"/><path d="M2.5 12c2.5 4 5.8 6 9.5 6s7-2 9.5-6"/><path d="M2.5 12c3 .9 6 1.2 9.5 1.2s6.5-.3 9.5-1.2"/>',
  fire: '<path d="M12 2.5c.6 3.6 4.8 5.6 4.8 10.6a4.8 4.8 0 0 1-9.6 0c0-2.4 1.2-3.8 2.4-4.9 0 1.8.6 3.1 1.8 3.1-.6-3 0-6.2.6-8.8Z"/><path d="M12 15.6c-.9.9-1.4 1.7-1.4 2.5a1.4 1.4 0 0 0 2.8 0c0-.8-.5-1.6-1.4-2.5Z"/>',
  berry: '<path d="M12 8c4.5 0 7 1.7 7 4.5C19 16.6 15 21 12 21s-7-4.4-7-8.5C5 9.7 7.5 8 12 8Z"/><path d="M12 8V3.5M12 8 8.6 5.4M12 8l3.4-2.6M9 8.3 6.3 7M15 8.3 17.7 7"/><path d="M9.3 12.2h.01M14.7 12.2h.01M12 14.6h.01M9.6 16.6h.01M14.4 16.6h.01" stroke-width="2.2"/>',
  wine: '<path d="M7 3h10l-.5 5A4.5 4.5 0 0 1 12 12.3 4.5 4.5 0 0 1 7.5 8Z"/><path d="M7.4 6.6h9.2"/><path d="M12 12.3V20.3M8.3 20.6h7.4"/>',
  moon: '<path d="M15 3.6a8.6 8.6 0 1 0 5.4 13.7A7 7 0 0 1 15 3.6Z"/><path d="M18.5 5.5v2M17.5 6.5h2" stroke-width="1.3"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.3 4.3 0 0 1 8-2.2A4.3 4.3 0 0 1 20 9c0 6-8 11-8 11Z"/>',
};
const NAMES = { lips: 'Губы', fire: 'Огонь', berry: 'Клубника', wine: 'Вино', moon: 'Луна', heart: 'Сердце' };
const KEYS = Object.keys(ICONS);
const LEN = 4;
const TRIES = [[6, 'жёстко'], [8, 'честно'], [10, 'мягко']];
const icon = (k) => `<svg class="sf-ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;

const partner = () => who().partner;
const toThem = () => (partner() === 'она' ? 'ей' : 'ему');
const ofThem = () => (partner() === 'она' ? 'неё' : 'него');
const She = () => cap(partner());
const did = (verb) => `${verb}${partner() === 'она' ? 'а' : ''}`;

// Віконце коду з 4 гнізд і шість клавіш: картинка в коді не повторюється. Картинка стає в перше порожнє гніздо;
// тап по гнізду чи по вже набраній клавіші — прибрати її, щоб поставити іншу. editable — чи можна зараз набирати
function codePad(onChange, editable = () => true) {
  let code = Array(LEN).fill(null);
  const filled = () => code.filter(Boolean);
  const set = (i, k) => { code = code.map((x, j) => (j === i ? k : x)); paint(); sfx('tock'); };
  const slots = code.map((_, i) => h('button', { type: 'button', class: 'sf-slot', onclick: () => { if (editable() && code[i]) set(i, null); } }));
  const keys = KEYS.map((k) => h('button', {
    type: 'button', class: 'sf-key', 'aria-label': NAMES[k], html: icon(k),
    onclick: () => {
      if (!editable()) return;
      const at = code.indexOf(k);
      if (at >= 0) set(at, null);
      else if (code.includes(null)) set(code.indexOf(null), k);
    },
  }));
  // «Стереть» — остання набрана картинка
  const erase = () => { const i = code.findLastIndex(Boolean); if (i >= 0) set(i, null); };
  function paint() {
    const now = code.indexOf(null);
    slots.forEach((s, i) => {
      s.innerHTML = code[i] ? icon(code[i]) : '';
      s.classList.toggle('is-now', i === now);
      s.setAttribute('aria-label', code[i] ? `${i + 1}: ${NAMES[code[i]]} — убрать` : `${i + 1}: пусто`);
    });
    keys.forEach((b, i) => {
      const used = code.includes(KEYS[i]);
      b.classList.toggle('is-used', used);
      b.setAttribute('aria-pressed', String(used));
      b.disabled = !used && now < 0;
    });
    onChange(filled());
  }
  return {
    slots: h('div', { class: 'sf-slots' }, ...slots),
    keys: h('div', { class: 'sf-keys' }, ...keys),
    erase,
    get: filled,
    clear: () => { code = Array(LEN).fill(null); paint(); },
    paint,
  };
}

// Збирання сейфа у два кроки: 1) ставки, 2) код і скільки спроб
export function openSafe() {
  let tries = 8;
  let busy = false;
  const sh = gameSheet({ icon: '🔐', title: 'Сейф', cls: 'tk-sheet sf-sheet' });
  const { levels, gift, owe, ready } = stakeEditor({
    gift: [`🔓 Откроет → делаешь ты`, 'Своё или выбери ниже'],
    owe: [`🔒 Не откроет → делает ${partner()}`, 'Своё или выбери ниже'],
    onInput: () => sync(),
    alive: () => sh.body.isConnected,
  });
  const next = h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: () => step(2) }, 'Дальше — задать код');
  const pad = codePad(() => sync());
  const triesEl = h('div', { class: 'sf-tries', role: 'group', 'aria-label': 'Сколько попыток' });
  const go = h('button', { type: 'button', class: 'btn btn-primary duel-go', onclick: submit }, `🔐 Спрятать сейф для ${ofThem()}`);
  function paintTries() {
    triesEl.replaceChildren(...TRIES.map(([n, word]) => h('button', {
      type: 'button', class: 'tk-level sf-try-pick', 'aria-pressed': String(n === tries), onclick: () => { tries = n; paintTries(); },
    }, String(n), h('span', {}, word))));
  }
  function sync() {
    next.disabled = !ready();
    go.disabled = busy || !ready() || pad.get().length < LEN;
  }
  const step1 = [
    h('p', { class: 'tk-about' }, `${She()} подбирает код из 4 картинок. Откроет — делаешь ты, не успеет — ${partner()}`),
    levels, gift.el, owe.el, next];
  const step2 = [
    h('p', { class: 'tk-about' }, 'Задай код: 4 разные картинки по порядку'),
    h('div', { class: 'sf-door is-small' }, pad.slots),
    pad.keys,
    h('button', { type: 'button', class: 'btn sf-erase', onclick: () => pad.erase() }, 'Стереть'),
    h('div', { class: 'tk-block' }, h('span', { class: 'tk-field-label' }, 'Сколько попыток на взлом'), triesEl),
    go,
    h('button', { type: 'button', class: 'duel-cancel', onclick: () => step(1) }, '← Ставки')];
  function step(n) {
    sh.body.replaceChildren(...(n === 1 ? step1 : step2));
    sync();
  }
  async function submit() {
    if (go.disabled) return;
    busy = true; sync();
    try {
      await send('safe', 'POST', { win: gift.input.value, lose: owe.input.value, code: pad.get(), tries });
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      toast(`🔐 Сейф у ${ofThem()} в чате`);
      sh.close();
    } catch { toast('Не отправилось — нет связи'); busy = false; sync(); }
  }
  paintTries(); pad.paint(); step(1);
}

// Лампочка над кожною картинкою спроби: золота — на своєму місці, біла — є, але не там, тьмяна — такої нема.
// m — з сервера ('h'/'n'/'o' по позиціях)
const LAMP = { h: 'is-hit', n: 'is-near', o: 'is-off' };
const lamp = (cls) => `<i class="sf-lamp ${cls}"></i>`;
const SAY = { h: 'на своём месте', n: 'есть, но не там', o: 'нет в коде' };
const logRow = (g, n) => h('li', { class: 'sf-row' }, h('i', {}, String(n)),
  ...g.g.map((k, i) => h('span', { class: 'sf-cell', 'aria-label': `${NAMES[k]} — ${SAY[g.m?.[i]] || ''}`, html: icon(k) + lamp(LAMP[g.m?.[i]] || 'is-off') })));
// Хто що робить — з погляду цього телефона
const winWho = (s) => (s.mine ? 'делаешь ты' : `делает ${partner()}`);
const loseWho = (s) => (s.mine ? `делает ${partner()}` : 'делаешь ты');

// Екран сейфа: той, хто ламає, — набирає код; той, хто ховав, — бачить свій код і хід взлому
export function crackSafe(s, onChange = () => {}) {
  const anims = new Set();
  // Закрили (✕, Esc чи «Закрыть») — спершу зупинити анімації, потім прибрати вузли
  const sh = gameSheet({ icon: '🔐', title: s.mine ? 'Твой сейф' : `Сейф от ${ofThem()}`, cls: 'tk-sheet sf-sheet sf-crack', onClose: () => anims.forEach((a) => a.cancel()) });
  const play = (el, kf, opt) => { if (reduceMotion) return null; const a = el.animate(kf, opt); anims.add(a); a.finished.then(() => anims.delete(a), () => anims.delete(a)); return a; };
  const stakes = h('ul', { class: 'sf-stake' },
    h('li', {}, h('span', { html: icon('heart') }), h('div', {}, h('small', {}, s.mine ? `Откроет → ${winWho(s)}` : `Откроешь → ${winWho(s)}`), h('b', {}, s.win))),
    h('li', { class: 'is-lose' }, h('span', { html: icon('moon') }), h('div', {}, h('small', {}, s.mine ? `Не успеет → ${loseWho(s)}` : `Не успеешь → ${loseWho(s)}`), h('b', {}, s.lose))));
  const cracking = () => !s.mine && !s.result;
  const pad = codePad((code) => { open.disabled = busy || code.length < LEN; }, () => cracking() && !busy);
  const tryN = h('b');
  const tryOf = h('b', {}, String(s.tries));
  const dial = h('span', { class: 'sf-dial', 'aria-hidden': 'true' });
  const door = h('div', { class: 'sf-door' },
    h('i', { class: 'sf-rivet' }), h('i', { class: 'sf-rivet' }), h('i', { class: 'sf-rivet' }), h('i', { class: 'sf-rivet' }),
    pad.slots,
    h('div', { class: 'sf-dial-wrap' }, h('span', { class: 'sf-try' }, 'ПОПЫТКА', tryN), dial, h('span', { class: 'sf-try is-r' }, 'ИЗ', tryOf)));
  const vault = h('div', { class: 'sf-vault' });
  const doorWrap = h('div', { class: 'sf-door-wrap' }, vault, door);
  const log = h('ol', { class: 'sf-log' });
  const note = h('p', { class: 'sf-note' });
  const legend = h('div', { class: 'sf-legend' },
    h('p', {}, ...['h', 'n', 'o'].map((m) => h('span', { html: lamp(LAMP[m]) + SAY[m] }))));
  let busy = false;
  const open = h('button', { type: 'button', class: 'btn btn-primary sf-open', onclick: guess }, 'Открыть сейф');
  const act = h('div', { class: 'sf-act' }, h('button', { type: 'button', class: 'btn', onclick: () => pad.erase() }, 'Стереть'), open);
  const result = h('div', { class: 'sf-result', hidden: true });
  sh.body.append(stakes, doorWrap, log, legend, note, pad.keys, act, result);

  // Гнізда показують: тому, хто ховав, і після кінця — код; тому, хто ламає, — що він набирає
  const showCode = () => pad.slots.querySelectorAll('.sf-slot').forEach((el, i) => { el.innerHTML = icon(s.code?.[i]); el.classList.remove('is-now'); });
  function paint() {
    const n = s.guesses.length;
    tryN.textContent = String(Math.min(n + (cracking() ? 1 : 0), s.tries));
    log.replaceChildren(...s.guesses.map((g, i) => logRow(g, i + 1)));
    legend.hidden = !n;
    pad.keys.hidden = !cracking();
    act.hidden = !cracking();
    const last = cracking() && n === s.tries - 1;
    sh.body.classList.toggle('is-decisive', last);
    if (!cracking()) showCode();
    note.textContent = s.result ? ''
      : s.mine ? (n ? `⏳ ${She()} подбирает код: ${n} из ${s.tries}` : `⏳ Ждём, когда ${partner()} начнёт подбирать`)
        : last ? '💓 Последняя попытка — решающая' : n ? '' : '4 разные картинки по порядку. Тап по картинке в окошке — убрать';
    note.hidden = !note.textContent;
  }
  paint();
  if (cracking()) pad.paint();
  if (s.result) finish(false);
  if (cracking() && s.guesses.length === s.tries - 1) heartbeat();

  function heartbeat() {
    sfx('heartbeat');
    navigator.vibrate?.([70, 110, 110, 400, 70, 110, 110]);
    play(door, [{ transform: 'rotate(0)' }, { transform: 'rotate(-1deg)' }, { transform: 'rotate(1deg)' }, { transform: 'rotate(0)' }], { duration: 360, iterations: 3 });
  }

  async function guess() {
    const code = pad.get();
    if (busy || code.length < LEN) return;
    busy = true; open.disabled = true;
    play(dial, [{ transform: 'rotate(0)' }, { transform: 'rotate(300deg)' }, { transform: 'rotate(250deg)' }, { transform: 'rotate(360deg)' }], { duration: 700, easing: 'ease-in-out' });
    sfx('spin');
    try {
      const r = await send('safe/guess', 'POST', { id: s.id, guess: code });
      Object.assign(s, r.safe);
      onChange(r.safe);
      busy = false;
      pad.clear();
      paint();
      // Лічильники нової спроби спалахують по одному
      const row = log.lastElementChild;
      row?.querySelectorAll('.sf-lamp').forEach((p, i) => play(p, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.4)', opacity: 1 }, { transform: 'scale(1)' }], { duration: 260, delay: 120 + i * 140, fill: 'backwards' }));
      navigator.vibrate?.(15);
      document.dispatchEvent(new CustomEvent('radovalka:marked'));
      if (s.result) setTimeout(() => finish(true), 700);
      else if (s.guesses.length === s.tries - 1) setTimeout(heartbeat, 600);
    } catch (e) {
      busy = false; open.disabled = pad.get().length < LEN;
      toast(e?.status === 409 ? 'Сейф уже закрыт' : 'Нет связи — попробуй ещё раз');
    }
  }

  // Кінець: відкрив — дверця відчиняється, всередині ставка; ні — дверця тремтить, проступає код
  function finish(fresh) {
    sh.body.classList.remove('is-decisive');
    showCode();
    const win = s.result === 'win';
    const getsIt = (win && !s.mine) || (!win && s.mine);
    vault.replaceChildren(h('span', { class: 'sf-vault-text' }, win ? s.win : s.lose));
    // Ставка тепер у сейфі (чи під кодом) — рядки ставок ховаємо, щоб підсумок і кнопки вмістились
    stakes.hidden = true;
    doorWrap.classList.toggle('is-open', win);
    if (fresh) {
      if (win) play(door, [{ transform: 'perspective(700px) rotateY(0)', opacity: 1 }, { transform: 'perspective(700px) rotateY(-70deg)', opacity: 1, offset: 0.75 }, { transform: 'perspective(700px) rotateY(-88deg)', opacity: 0 }], { duration: 1000, easing: 'cubic-bezier(.3,.7,.2,1)' });
      else play(door, [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300, iterations: 2 });
      sfx(win ? 'win' : 'lose');
      burst(result, win ? '🔓' : '🔐', 12);
    }
    const doer = win ? winWho(s) : loseWho(s);
    result.hidden = false;
    result.replaceChildren(...[
      h('p', { class: `tk-verdict${win ? ' is-win' : ''}` }, win ? (s.mine ? `🔓 ${She()} ${did('открыл')} сейф` : '🔓 Сейф открыт!') : (s.mine ? '🔐 Сейф устоял' : '🔐 Не хватило попыток')),
      win ? null : h('p', { class: 'tk-wish' }, s.lose),
      h('p', { class: 'tk-who' }, `${cap(doer)} · ${getsIt ? `купон твой — предъяви ${toThem()}, когда захочешь 😏` : `купон у ${ofThem()}`}`),
      h('div', { class: 'tk-acts' },
        !s.mine ? h('button', { type: 'button', class: 'btn', onclick: () => { close(); openSafe(); } }, '🔐 Ответный сейф') : null,
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => close() }, 'Закрыть')),
    ].filter(Boolean));
    if (fresh) document.dispatchEvent(new CustomEvent('radovalka:marked'));
  }
  const close = () => sh.close();
}
