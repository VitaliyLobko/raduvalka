// Велике вікно «Написать»: лист зараз, на ранок, до свого часу чи у її/його конверт. Звичайний лист пишуть у рядку під
// чатом (compose.js), сюди — з його «＋» («В конверт», «🎉 Праздничное»), ⤢ у довгому рядку і «✨ Помочь»
import { sfx } from './sound.js';
import { DATA, SIDES, who } from './data.js';
import { deliver } from './outbox.js';
import { petName, petFor, petFace } from './icons.js';
import { h, toast, cap, ARROW, reduceMotion, ribbon, hhmm, dayMonth, dayWord, signLine, LINE_IC } from './ui.js';
import { envTint, envPocket, miniEnv } from './envelopes.js';
import { mountHelper } from './helper.js';
import { composeMeme, composeGif } from './memes.js';
import { openGifs } from './maker.js';
import { writeDecor } from './depth.js';
import { sealFly, canSeal } from './sealfly.js';
import { openGames } from './games.js';
import { newCid } from './outbox.js';
import { fmtKit } from './fmt.js';

const DRAFT = 'radovalka:draft';
const MORNING_HOUR = 8;

// Чернетку тримаємо в телефоні: випадковий тап повз шторку не з'їсть довгий лист
export const draft = {
  get: () => { try { return localStorage.getItem(DRAFT) || ''; } catch { return ''; } },
  set: (v) => { try { localStorage.setItem(DRAFT, v); } catch { /* приватне вікно — без чернетки */ } },
};

// Найближчі 8:00 за часом телефона: увечері — завтра, вночі — вже сьогодні
// День народження другого (з «Вместе»): «MM-DD» або null; святковий лист на цей день ляже під торт
function partnerBdayMd() {
  const T = DATA.together || {};
  return T[DATA.side === 'vona' ? 'bdayVin' : 'bdayVona']?.slice(5) || null;
}
// Найближчий його/її день народження о 8:00, мс; 0 — дати нема
function partnerBdayAt() {
  const md = partnerBdayMd();
  if (!md) return 0;
  const [m, d] = md.split('-').map(Number);
  const now = new Date();
  const at = new Date(now.getFullYear(), m - 1, d, MORNING_HOUR);
  if (at <= now) at.setFullYear(at.getFullYear() + 1);
  return at.getTime();
}
const onPartnerBday = (t) => {
  const md = partnerBdayMd();
  const d = new Date(t);
  return !!md && !!t && md === `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function nextMorning(now = new Date()) {
  const d = new Date(now);
  d.setHours(MORNING_HOUR, 0, 0, 0);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}

export const isShe = (key) => DATA.mascots[key]?.g === 'f';
// Однаково для вікна й рядка під чатом
export const QUEUED = 'Нет связи. Письмо ждёт в телефоне и уйдёт само, когда Радовалка будет открыта с интернетом 📮';
export const sentToast = (pet) => `${petName(pet) || 'Почтальон'} ${isShe(pet) ? 'понесла' : 'понёс'} письмо ➶`;
export { dayWord };
// Над полем: сьогоднішнє — годиною, інше — днем
// Поява й зникнення — лише зсув і прозорість: їх рахує відеокарта без перемальовування вікна.
// clip-path перемальовував усе вікно кожен кадр і на телефоні гальмував (18.11)
const MOVE = { opacity: 0, transform: 'translateY(28px) scale(.98)' };
const STILL = { opacity: 1, transform: 'none' };


// Прогрів. Перше відкриття вікна в кожному запуску було в рази повільнішим за наступні (замір 18.11, CPU ×6:
// розкладка ~1–1,5 с проти ~50 мс): браузер уперше готує шрифти під кожен розмір і накреслення, шукає емодзі,
// збирає поле дати. Тому знімок розмітки вікна з першого відкриття лежить у телефоні, і щойно Радовалка простоює,
// він один кадр невидимо стоїть на екрані. Знімку ще нема (найперший запуск) — хоча б емодзі й поля
const WARM_KEY = 'radovalka:warm-write';
const WARM = '📷 🎞 ✨ 🎂 🎁 💗 😏 🔥 😄 🌸 🙂 ✎ 🎲 ↩ ⬇ 🌷 🍝 💆 😂 🥰 🥺 😜 💪 ☀️ 🌙 🎤 ✂️ ✓';
let snapped = false;
function snapWrite(sheet) {
  if (snapped || sheet.classList.contains('is-edit')) return;
  snapped = true;
  try { localStorage.setItem(WARM_KEY, JSON.stringify({ cls: sheet.className, html: sheet.innerHTML.slice(0, 80000) })); } catch { /* немає місця — прогріється простіше */ }
}
export function prewarmWrite() {
  const run = () => {
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem(WARM_KEY) || 'null'); } catch { /* зіпсований знімок — як без нього */ }
    const box = h('div', { class: 'write-warm', 'aria-hidden': 'true', inert: true });
    if (snap?.html) {
      const copy = h('div', { class: snap.cls });
      // Знімок лише для розкладки: без id і без автофокуса, щоб не зачепити справжні елементи; blob-картинки після перезапуску мертві
      copy.innerHTML = snap.html.replace(/\s(id|autofocus)="[^"]*"/g, '').replace(/\ssrc="blob:[^"]*"/g, '');
      box.append(copy);
    } else {
      const pics = (DATA.partnerEnvelopes || []).map((e) => e.emoji).join(' ');
      box.append(h('span', {}, `${WARM} ${pics}`), h('b', {}, WARM), h('input', { type: 'date', tabindex: '-1' }), h('input', { type: 'file', tabindex: '-1' }));
    }
    document.body.append(box);
    requestAnimationFrame(() => requestAnimationFrame(() => box.remove()));
  };
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}

// preset — { where: 'env', envId } з тапу по сповіщенню про порожній конверт;
// { reply: { quote, on, sent } } — відповідь: той самий екран із цитатою зверху; лист, фото чи гифка йдуть новим
// повідомленням із цією цитатою; on — на що відповідають ('letter' | 'gif' | 'photo'), sent() — після відправки.
// З рядка під чатом: where ('time' + at | 'morning' | 'env'), pet — хто понесе, text — уже набране (для відповіді),
// help — одразу розгорнути «✨ Помочь», onClose(sent, text) — вікно закрилось: надіслано чи ні і що лишилось у полі.
// edit — { env, note, done } — правка листа, що вже лежить у її конверті (note — з envelopes/theirs): той самий екран,
// але без чернетки й без «хто понесе», «Сохранить» замість «Отправить»; done() — після збереження чи прибирання.
// Святковий (preset.festive, edit без env, note.own) — те саме, але без конверта й без «Когда»: час лишається свій
export function openWrite(preset = {}) {
  const reply = preset.reply || null;
  const edit = preset.edit || null;
  // fix — { text, save(text) → true/false }: правка свого листа з чату (✏️ у рядку → ⤢): той самий текст, «Сохранить»
  // зберігає правку, а не шле новий лист; ні конверта, ні «Когда», ні хто понесе
  const fix = !edit && !reply && preset.fix ? preset.fix : null;
  const fixFest = !!(edit && !edit.env);
  const me = who();
  const envs = DATA.partnerEnvelopes || [];
  const presetEnv = edit?.env ? edit.env.id : envs.some((e) => e.id === preset.envId) ? preset.envId : null;
  // 'time' — свій час (atTime), як «Ко времени» в рядку; «на утро» — той самий свій час о 8:00
  let atTime = preset.where === 'morning' ? nextMorning().getTime() : preset.at > Date.now() ? preset.at : 0;
  let where = presetEnv || (preset.where === 'env' && envs.length) ? 'env' : atTime ? 'time' : 'now';
  // Святковий, що ще не прийшов (його at — preset.at), — можна перенести: «Сейчас / Ко времени», як при відправці
  const canMove = fixFest && atTime > 0;
  let envId = presetEnv || envs[0]?.id || null;
  let pet = DATA.mascots[preset.pet] ? preset.pet : petFor('push');
  let sentOk = false;
  // Святковий — лише з плитки «🎉 Праздничное»: kind 'date', золотий конверт, приносять усі; у конверт — не буває
  const festive = !!preset.festive && where !== 'env';
  // Пишуть на самому листі: папір із підписом, вкладеннями й інструментами, знизу — кишеня конверта.
  // Без листа — лише «Помочь написать» із рядка: там сам помічник
  const onPage = !preset.help;
  // Коли прийде: undefined — зараз
  const sendAt = () => (where === 'time' ? atTime : undefined);

  const said = `Пиши как есть — так, как ${me.partner === 'она' ? 'сказал' : 'сказала'} бы вслух…`;
  const area = h('textarea', { class: 'write-text', 'data-voice': true, 'aria-label': reply ? 'Текст ответа' : 'Текст письма', placeholder: reply ? 'Пару слов в ответ…' : said });
  // Чернетка — лише в листа: відповідь коротка й прив'язана до свого повідомлення
  if (edit) area.value = edit.note.text || '';
  else if (fix) area.value = fix.text || '';
  else if (!reply) {
    area.value = draft.get();
    area.addEventListener('input', () => draft.set(area.value));
  } else if (preset.text) area.value = preset.text;

  const note = h('p', { class: 'write-note' });
  // Вкладення (кілька, до MAX_ATT): фото, гифки, голос, пісні — лише в конверт або святковий
  let atts = [];
  // Правка: уже покладені вкладення (at — номер у списку на сервері); прибрані — у dropped, підуть на сервер при «Сохранить»
  const oldMedia = edit?.note.media;
  let olds = !oldMedia || oldMedia.gone ? [] : (oldMedia.k === 'multi' ? oldMedia.items || [] : [oldMedia]).map((x, at) => ({ ...x, at }));
  const dropped = [];
  const editRow = edit ? (edit.note.own ? edit.note.id : edit.note.row) : null;
  const attCount = () => olds.length + atts.length;
  // id — один на набір вкладень: повтор після обірваної відповіді сервер упізнає й не покладе листа вдруге; змінили набір — новий
  let attCid = null;
  const attOk = () => where === 'env' || festive;
  const attBox = h('div', { class: 'write-att', hidden: true });
  const lazyAttach = () => import('./envattach.js');
  // Плитки під полем: уже покладені (правка) і нові; тап по новому фото — знову редактор
  const paintAtt = async () => {
    attBox.hidden = !attCount() || !attOk();
    if (!attCount()) { attBox.replaceChildren(); return; }
    const ea = await lazyAttach();
    attBox.replaceChildren(
      ...olds.map((a) => ea.attachTile(a, { row: editRow, onRemove: () => { if (!olds.includes(a)) return; olds = olds.filter((x) => x !== a); dropped.push(a.at); paintAtt(); } })),
      ...atts.map((a) => ea.attachTile(a, {
        onRemove: () => { if (!atts.includes(a)) return; atts = atts.filter((x) => x !== a); attCid = null; paintAtt(); paintNote(); },
        onOpen: a.k === 'photo' ? () => ea.editPhoto(a, (b) => { atts = atts.map((x) => (x === a ? b : x)); attCid = null; paintAtt(); }) : null,
      })));
  };
  // Ще одне до вже прикладених (не замість); quiet — пачка фото з галереї, тост один на всю пачку
  const setAtt = async (a, quiet = false) => {
    const { MAX_ATT } = await lazyAttach();
    if (attCount() >= MAX_ATT) { toast(`В одно письмо — не больше ${MAX_ATT} вложений`); return; }
    atts = [...atts, a];
    attCid = null;
    paintAtt();
    paintNote();
    if (!quiet) toast(atts.length > 1 ? `Приложено: ${atts.length}. Можно добавить ещё или отправить` : 'Приложено. Можно добавить ещё или отправить');
  };
  const paintNote = () => {
    const at = sendAt();
    if (canMove) {
      note.textContent = at ? `Придёт ${dayWord(at)} в ${hhmm(at)}. ${cap(me.partner)} увидит уже исправленное.` : 'Придёт сразу, как только сохранишь.';
      if (onPartnerBday(at)) note.textContent += ' Ляжет под торт 🎂';
      return;
    }
    if (edit) { note.textContent = `Ещё не открыто — ${me.partner} увидит уже исправленное.`; return; }
    if (fix) { note.textContent = `${cap(me.partner)} увидит исправленное, с пометкой «изменено».`; return; }
    note.textContent = where === 'now'
      ? `Появится, как только ${me.partner} откроет Радовалку.`
      : where === 'env'
        ? `Ляжет в конверт — ${me.partner} откроет, когда понадобится.`
        : `Придёт ${dayWord(at)} в ${hhmm(at)} запечатанным конвертом.`;
    if (festive) note.textContent += ' Золотой конверт, принесут все вместе';
    if (festive && onPartnerBday(at)) note.textContent += ` Ляжет под торт: ${me.partner} найдёт его, когда задует свечи 🎂`;
  };

  const chips = (items, picked, onPick) => {
    const row = h('div', { class: 'mk-chips', role: 'radiogroup' });
    const paint = () => row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === picked)));
    items.forEach(({ v, label, html }) => row.append(h('button', {
      type: 'button', role: 'radio', class: 'mk-chip', 'data-v': v, ...(html ? { html } : {}),
      onclick: () => { picked = v; paint(); onPick(v); },
    }, html ? null : label)));
    paint();
    row.pick = (v) => { picked = v; paint(); };
    return row;
  };

  // «Когда» — за входом: із «В конверт» лише конверти (стрічки нема); із ⤢, «Помочь» і «🎉» — «Сейчас /
  // Ко времени», конверт обирають лише через «＋»
  const timeLabel = () => (where === 'time' ? `${dayWord(atTime)} ${hhmm(atTime)}` : 'Ко времени');
  const pickTime = async () => {
    // Святковий — першим варіантом його/її день народження (лист ляже під торт)
    const bd = festive || fixFest ? partnerBdayAt() : 0;
    const more = bd ? [{ label: `🎂 ${me.partner === 'она' ? 'Её' : 'Его'} ДР, ${dayMonth(bd)}`, at: bd }] : [];
    const t = await (await import('./picker.js')).pickSendTime(atTime, more);
    if (t != null) { atTime = t; where = 'time'; }
    whereRow.pick(where);
    paintTime();
    paintNote();
  };
  const whereRow = chips([
    { v: 'now', label: 'Сейчас' },
    { v: 'time', label: timeLabel() },
  ], where, (v) => {
    if (v === 'time') { pickTime(); return; }
    where = v;
    paintTime();
    paintNote();
  });
  const paintTime = () => {
    const b = whereRow.querySelector('[data-v="time"]');
    // З клавіатурою від кнопки лишається самий годинник — назва для читалки екрана
    b.setAttribute('aria-label', timeLabel());
    b.replaceChildren(h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.later }), h('span', {}, timeLabel()));
  };
  paintTime();
  // Угорі листа — який конверт: тап по назві розгортає стрічку конвертів, тап у ній обирає. Праворуч — скільки
  // листів уже всередині, тап — «Что внутри» (поправити, докласти). У правці конверт сталий
  let theirs = null;
  const envOf = () => envs.find((x) => x.id === envId);
  const openStrip = (on) => {
    stripBox.hidden = !on;
    cardPick.setAttribute('aria-expanded', String(on));
    // Обраний конверт — посередині стрічки, навіть якщо він далеко
    const cur = on && strip.querySelector('[aria-checked="true"]');
    if (cur) strip.scrollLeft += cur.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - cur.offsetWidth) / 2;
  };
  const cardPick = edit ? h('div', { class: 'write-envpick' })
    : h('button', { type: 'button', class: 'write-envpick', 'aria-expanded': 'false', onclick: () => openStrip(stripBox.hidden) });
  const strip = where === 'env' && !edit ? h('div', { class: 'write-envstrip', role: 'radiogroup', 'aria-label': 'В какой конверт' }) : null;
  const paintStrip = () => {
    strip.replaceChildren(...envs.map((e, i) => {
      const notes = theirs?.find((x) => x.id === e.id)?.notes;
      const left = notes ? notes.filter((n) => !n.read).length : 0;
      const sub = !notes ? null : !notes.length ? 'пусто' : left ? `не открыто ${left}` : 'все открыты';
      return h('button', {
        type: 'button', role: 'radio', class: 'write-envchip', 'aria-checked': String(e.id === envId),
        'data-tint': envTint(i)['data-tint'], style: envTint(i).tint,
        onclick: () => { envId = e.id; paintCard(); openStrip(false); },
      },
      miniEnv(e.emoji),
      h('span', { class: 'write-envname' }, h('b', {}, e.label), sub ? h('small', {}, sub) : null));
    }));
  };
  const stripBox = strip ? h('div', { class: 'write-envbox', hidden: true }, strip) : null;
  // Скільки лежить; є що — тап відкриває «Что внутри»
  const cardLook = h('button', {
    type: 'button', class: 'write-envlook', hidden: true,
    onclick: async () => { const e = envOf(); if (e && !cardLook.disabled) (await import('./envtpl.js')).openTemplates(e, loadTheirs); },
  });
  const envCard = where === 'env' ? h('div', { class: 'write-envcard' }, cardPick, cardLook) : null;
  // Кишеня під листом: кольору обраного конверта, святкова — золота (CSS)
  const pocket = onPage ? h('div', { class: 'write-pocket', 'data-tint': '0', style: envTint(0).tint }, envPocket()) : null;
  const paintCard = () => {
    const e = envOf();
    if (!envCard || !e) return;
    const notes = theirs?.find((x) => x.id === envId)?.notes;
    if (strip) [...strip.children].forEach((b, i) => b.setAttribute('aria-checked', String(envs[i].id === envId)));
    const tint = envTint(Math.max(0, envs.indexOf(e)));
    pocket.dataset.tint = tint['data-tint'];
    pocket.setAttribute('style', tint.tint);
    cardPick.setAttribute('aria-label', `Конверт «${e.label}»${edit ? '' : '. Выбрать другой'}`);
    cardPick.replaceChildren(...[
      h('span', { class: 'write-envemo', 'aria-hidden': 'true' }, e.emoji),
      h('b', {}, e.label),
      edit ? null : h('span', { class: 'write-envmore', 'aria-hidden': 'true', html: LINE_IC.down })].filter(Boolean));
    cardLook.hidden = !!edit || !notes;
    cardLook.disabled = !notes?.length;
    cardLook.setAttribute('aria-label', notes?.length ? `Что внутри: ${envSub(notes)}` : 'Конверт пока пуст');
    cardLook.textContent = notes?.length ? `${envCount(notes.length)} ›` : 'пока пусто';
  };
  const loadTheirs = () => import('./api.js').then(({ send }) => send('envelopes/theirs?own=1', 'GET'))
    .then((l) => { theirs = l; if (strip) paintStrip(); paintCard(); })
    .catch(() => { /* без звʼязку — без лічильників */ });
  if (strip) {
    paintStrip();
    ribbon(strip);
  }
  if (envCard) { paintCard(); if (!edit) loadTheirs(); }
  whereRow.classList.add('write-when');
  ribbon(whereRow);
  paintNote();

  const pets = Object.keys(DATA.mascots);
  // Хто понесе — лише мордочки; ім'я — у підказці й для читалки екрана
  const petRow = chips(pets.map((k) => ({
    v: k, html: petFace(k, 40, petName(k)),
  })), pet, (v) => { pet = v; });
  petRow.classList.add('write-pets');
  petRow.setAttribute('aria-label', 'Кто понесёт');
  petRow.querySelectorAll('button').forEach((b) => { b.title = petName(b.dataset.v); });

  const helper = h('div', { class: 'write-helper' });
  // «✨ Помочь» з рядка — лише помічник: узяли чернетку чи поправку — вікно закривається, текст іде в рядок
  mountHelper(helper, area, preset.help ? { solo: true, onTake: () => close() } : {});
  // Помічник — окремий лист на місці того, що пишуть
  const helpPanel = !fix ? helper.querySelector('.help-panel') : null;
  const go = h('button', { type: 'button', class: 'btn btn-primary write-go', html: edit || fix ? 'Сохранить' : `${ARROW}Отправить` });
  const dropBtn = edit ? h('button', { type: 'button', class: 'btn write-drop', onclick: () => dropEdit() }, h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.bin }), 'Убрать') : null;

  // Esc — лише верхнє вікно: правка листа відкривається поверх списку конверта й поверх іншого «Написать»
  const onKey = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('[role=dialog]')].pop() === sheet) close(); };
  // fast — одразу, без згортання: далі відкривається інша шторка (фото, гифка)
  let emoPanel = null;
  function closeEmo() {
    if (!emoPanel) return;
    emoPanel.remove();
    emoPanel = null;
    emoBtn.setAttribute('aria-expanded', 'false');
    sheet.classList.remove('has-emoji');
  }
  async function openEmo() {
    const { emojiPanel, lastGrapheme } = await import('./emoji.js');
    if (emoPanel) return;
    let at = [area.selectionStart ?? area.value.length, area.selectionEnd ?? area.value.length];
    const put = (a, b, text) => { area.setRangeText(text, a, b, 'end'); at = [a + text.length, a + text.length]; area.dispatchEvent(new Event('input')); };
    if (document.activeElement === area) area.blur();
    emoPanel = h('div', { class: 'cbar-plus cbar-emoji write-emoji', role: 'dialog', 'aria-label': 'Смайлы' }, ...emojiPanel({
      onClose: () => { closeEmo(); area.focus(); },
      onPick: (e) => put(at[0], at[1], e),
      onErase: () => {
        if (at[0] !== at[1]) { put(at[0], at[1], ''); return; }
        if (!at[0]) return;
        put(lastGrapheme(area.value, at[0])[0], at[0], '');
      },
    }));
    document.body.append(emoPanel);
    emoBtn.setAttribute('aria-expanded', 'true');
    sheet.classList.add('has-emoji');
  }
  // Лист пішов: аркуш запечатується й летить; стрічка оновлюється й тост — після, щоб рух не смикався
  const sealAway = (quiet) => {
    const page = sheet.querySelector('.write-page');
    const e = where === 'env' ? envOf() : null;
    const ok = onPage && canSeal();
    const flown = ok ? sealFly({
      page, text: area.value.trim(), look: festive ? 'fest' : '', emoji: e?.emoji || (festive ? '🎉' : ''),
      tint: envTint(e ? Math.max(0, envs.indexOf(e)) : 0), onFly: () => sfx('sent'),
    }) : (sfx('sent'), null);
    close(ok);
    const after = () => {
      document.dispatchEvent(new CustomEvent('radovalka:sent'));
      if (!quiet) toast(sentToast(pet));
    };
    if (flown) flown.then(after); else after();
  };
  const close = (fast = false) => {
    closeEmo();
    document.removeEventListener('keydown', onKey);
    // Правка закрилась, а «Написать» під нею ще відкрите — фон лишається на паузі
    if (document.querySelectorAll('.sheet-write').length < 2) document.documentElement.classList.remove('is-covered');
    // Закрили ще під час руху — знімок для прогріву все одно потрібен
    snapWrite(sheet);
    preset.onClose?.(sentOk, area.value);
    const done = () => { sheet.remove(); backdrop.remove(); };
    if (fast || reduceMotion) { done(); return; }
    sheet.animate([STILL, MOVE], { duration: 160, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).onfinish = done;
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
  };

  // Мемчик замість листа: шторка листа закривається, далі — шторка мемчика; стрічка оновиться сама
  const memeSent = () => { reply?.sent?.(); document.dispatchEvent(new CustomEvent('radovalka:sent')); };
  const re = reply ? { quote: reply.quote, on: reply.on } : null;
  // input лишається в шторці, доки не обрано файл, — від'єднаний input change не надійний
  const picker = h('input', {
    type: 'file', accept: 'image/*', class: 'visually-hidden', multiple: attOk(),
    onchange: async (e) => {
      const files = [...e.target.files];
      const [file] = files;
      e.target.value = '';
      if (!file) return;
      // У конверт і святковий: одне фото — одразу в редактор; кілька — мініатюрами (тап по мініатюрі — редактор)
      if (attOk()) {
        const ea = await lazyAttach();
        if (files.length === 1 && attCount() < ea.MAX_ATT) { ea.pickPhoto(file, setAtt); return; }
        const before = atts.length;
        await ea.quickPhotos(files, ea.MAX_ATT - attCount(), (a) => setAtt(a, true));
        const n = atts.length - before;
        if (n) toast(n > 1 ? `Фото приложены: ${n}. Нажми на фото, чтобы обрезать или подписать` : 'Фото приложено. Нажми на него, чтобы обрезать или подписать');
        return;
      }
      close(true);
      composeMeme(file, memeSent, re);
    },
  });
  // Плитка: значок над коротким підписом — усі в один ряд
  const tile = (icon, label) => [h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC[icon] }), h('span', {}, label)];
  const musicBtn = attOk() ? h('button', {
    type: 'button', class: 'mk-chip write-music',
    onclick: async () => (await lazyAttach()).pickMusic(setAtt),
  }, ...tile('music', 'Музыка')) : null;
  const tools = h('div', { class: 'write-tools' },
    h('label', { class: 'mk-chip' }, picker, ...tile('gallery', 'Фото')),
    h('button', {
      type: 'button', class: 'mk-chip',
      onclick: async () => {
        if (attOk()) { (await lazyAttach()).pickGif(setAtt); return; }
        close(true);
        openGifs((gif) => composeGif(gif, memeSent, re), { onImage: (file) => composeMeme(file, memeSent, re) });
      },
    }, ...tile('gif', 'Гифка')),
    musicBtn,
    reply || festive || where === 'env' ? null : h('button', { type: 'button', class: 'mk-chip', onclick: () => { close(true); openGames(); } }, ...tile('games', 'Игры')),
    // Глянути, як лист відкриється в неї (нічого не надсилає)
    h('button', {
      type: 'button', class: 'mk-chip write-preview',
      onclick: async () => {
        const e = where === 'env' ? envOf() : null;
        if (where === 'env' && !e) return;
        (await import('./envtpl.js')).previewLetter({ env: e, festive: festive || fixFest, text: area.value.trim(), list: [...olds, ...atts], row: editRow });
      },
      'aria-label': `Как увидит ${me.partner}`,
    }, ...tile('eye', 'Как увидит')),
    helper);

  // Відповідь — над полем цитата (тап — цілим); новий лист — кусок переписки, як у месенджері: новіше внизу, біля поля
  const ctx = reply && !preset.help ? h('button', {
    type: 'button', class: 'write-ctx', 'aria-expanded': 'false',
    onclick: () => ctx.setAttribute('aria-expanded', String(ctx.classList.toggle('is-open'))),
  },
    h('span', { class: 'write-ctx-label' }, 'Отвечаешь на'),
    h('span', { class: 'write-ctx-text' }, reply.quote)) : null;
  // Межа між верхом (переписка чи цитата) і полем — тягнеться пальцем
  const split = ctx ? splitter(ctx, area, ctx ? `${SPLIT_KEY}-reply` : SPLIT_KEY) : null;
  // Поле росте, поки пишеш, — переписка над ним стискається; межу перетягнули — поле просто займає решту
  const grow = () => {
    if (split?.on()) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  };
  area.addEventListener('input', grow);

  // Лист у конверт із байтами (фото, голос, пісня) — одним запитом, без черги; поступ — на кнопці
  const sendAttached = async (text, quiet = false) => {
    const ea = await lazyAttach();
    const label = go.innerHTML;
    try {
      // id — один на вкладення: повтор після обірваної відповіді сервер упізнає й не покладе листа вдруге
      attCid ||= newCid();
      const to = where === 'env' ? { kind: 'env', env: envId } : { kind: 'date', at: sendAt() };
      await ea.sendAttached({ ...to, text, mascot: pet, cid: attCid, ...(quiet ? { quiet: true } : {}) }, atts,
        (p) => { go.textContent = `${Math.round(p * 100)}%`; });
    } catch (e) {
      go.innerHTML = label;
      go.disabled = false;
      toast(ea.attachError(e));
      return;
    }
    if (!reply) draft.set('');
    sentOk = true;
    sealAway(quiet);
  };

  // Правка: текст, прибрані й нові вкладення — по черзі; 409 — вона вже відкрила, правити пізно
  const editFail = (e, ea) => toast(e?.code === 'arrived' ? 'Письмо уже пришло — время не поменять, а текст и вложения можно'
    : e?.status === 409 ? `Поздно — ${me.partner} уже ${me.partnerOpened}` : ea ? ea.attachError(e) : 'Не сохранилось — нет связи. Попробуй ещё раз');
  const saveEdit = async () => {
    const { send } = await import('./api.js');
    const n = edit.note;
    const text = area.value.trim();
    if (!text && !attCount()) { toast('Пустое письмо не сохранить — лучше убери его'); area.focus(); return; }
    if (!text && !n.own) { toast('У этого письма должен остаться текст'); area.focus(); return; }
    go.disabled = true;
    const label = go.innerHTML;
    const ea = await lazyAttach();
    try {
      // Святковий: новий час — тим самим запитом, що й текст; «Сейчас» — прийде одразу
      const put = text !== (n.text || '').trim() ? { text } : {};
      const newAt = canMove ? sendAt() ?? Date.now() : null;
      if (canMove && (where === 'now' || newAt !== n.at)) put.at = newAt;
      if (Object.keys(put).length) await send(n.own ? `letters/${n.id}` : `envelopes/${edit.env.id}/note/${n.i}`, 'PUT', put);
      // Із кінця: номери тих, що лишаються, не зсуваються. Прибране — одразу з черги: повтор після обриву
      // не зачепить сусіднє вкладення, що зсунулось на його місце
      const order = [...dropped].sort((a, b) => b - a);
      const dropOne = async (k) => { await send(`letters/${editRow}/media/${k}`, 'DELETE'); dropped.splice(dropped.indexOf(k), 1); };
      // Лист без тексту: останнє вкладення сервер не прибере (лишився б порожній лист) — тож спершу нове, потім останнє старе
      const hold = n.own && !text && !olds.length && atts.length ? order.pop() : undefined;
      for (const k of order) await dropOne(k);
      if (atts.length) {
        const body = fixFest ? { kind: 'date', text: '', cid: newCid(), to: n.id }
          : { kind: 'env', env: edit.env.id, text: '', cid: newCid(), ...(n.own ? { to: n.id } : { tpl: n.i }) };
        if (ea.hasBytes(atts)) await ea.sendAttached(body, atts, (p) => { go.textContent = `${Math.round(p * 100)}%`; });
        else await send('letters', 'POST', { ...body, media: atts.map(ea.mediaBody) });
        atts = [];
      }
      if (hold !== undefined) await dropOne(hold);
    } catch (e) {
      go.innerHTML = label;
      go.disabled = false;
      editFail(e, ea);
      edit.done?.();
      return;
    }
    sentOk = true;
    close();
    toast('Письмо поправлено');
    edit.done?.();
  };
  const dropEdit = async () => {
    const n = edit.note;
    const { ask } = await import('./ask.js');
    if (!await ask({ title: fixFest ? 'Забрать праздничное письмо?' : 'Убрать письмо из конверта?', text: String(n.text || '').slice(0, 120), yes: fixFest ? 'Забрать' : 'Убрать' })) return;
    const { send } = await import('./api.js');
    try {
      await send(n.own ? `letters/${n.id}` : `envelopes/${edit.env.id}/note/${n.i}`, 'DELETE');
    } catch (e) { editFail(e); return; }
    sentOk = true;
    close();
    toast(fixFest ? 'Праздничное письмо забрано' : 'Письмо убрано из конверта');
    edit.done?.();
  };

  // quiet — «🤫 Тихо» (утримання «Отправить»): у неї без звуку й вібрації, і коли лист прийде на свій час
  const submit = async (quiet = false) => {
    if (edit) { saveEdit(); return; }
    if (fix) {
      const t = area.value.trim();
      if (!t) { toast('Пустым письмо не оставить — лучше забрать его'); area.focus(); return; }
      go.disabled = true;
      if (await fix.save(t)) { sentOk = true; close(); } else go.disabled = false;
      return;
    }
    const text = area.value.trim();
    const withAtt = attOk() && atts.length > 0;
    if (!text && !withAtt) { area.focus(); return; }
    go.disabled = true;
    if (withAtt && (await lazyAttach()).hasBytes(atts)) { sendAttached(text, quiet); return; }
    try {
      const r = await deliver('letter', 'letters', {
        ...(quiet ? { quiet: true } : {}),
        ...(withAtt ? { media: atts.map((await lazyAttach()).mediaBody) } : {}),
        // Свій час на сервері — kind 'morning' з at
        kind: where === 'env' ? 'env' : festive ? 'date' : where === 'now' ? 'now' : 'morning',
        text,
        mascot: pet,
        env: where === 'env' ? envId : undefined,
        at: sendAt(),
        quote: reply?.quote,
        on: reply?.on,
      });
      // Чернетка — лише листа; відповідь її не чіпає
      if (!reply) draft.set('');
      reply?.sent?.();
      sentOk = true;
      // Без зв'язку лист лежить у черзі телефона — чесно кажемо, коли він піде
      if (r.queued) {
        close();
        toast(QUEUED);
        return;
      }
      sealAway(quiet);
    } catch {
      go.disabled = false;
      toast('Не отправилось. Текст сохранён — попробуй ещё раз.');
    }
  };
  go.addEventListener('click', () => submit());
  // У конверт push нема — там і «тихо» ні до чого; правка — не відправка
  if (!edit && !fix) import('./quiet.js').then(({ quietHold }) => quietHold(go, { ok: () => where !== 'env' && !go.disabled, send: () => submit(true) }));

  // На весь екран, як у месенджері: заголовок, переписка (або цитата), інструменти, поле, знизу — «Когда», хто понесе, «Отправить»
  const title = preset.help ? 'Помочь написать' : reply ? 'Ответ' : edit || fix ? 'Правка письма' : festive ? 'Праздничное письмо' : where === 'env' ? 'Открой, когда…' : `Письмо ${me.toWhom}`;
  // Смайли — ті самі, що в «Написать…» («Живые» оживають у чаті); панель знизу поверх вікна, тап у поле — клавіатура
  const emoBtn = h('button', { type: 'button', class: 'mk-chip write-emo', 'aria-label': 'Смайлы', 'aria-expanded': 'false', onclick: () => (emoPanel ? (closeEmo(), area.focus()) : openEmo()) }, h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.smile }));
  const fmtRow = h('div', { class: 'write-fmt', role: 'toolbar', 'aria-label': 'Оформление', hidden: onPage && !fix }, ...fmtKit(area).buttons('mk-chip'), onPage && !fix ? null : emoBtn);
  if (onPage && !fix) {
    // «Аа» розгортає оформлення; фокус лишається в полі — клавіатура не ховається
    const aaBtn = h('button', {
      type: 'button', class: 'mk-chip write-aa', 'aria-label': 'Оформление', 'aria-expanded': 'false',
      onmousedown: (e) => e.preventDefault(),
      onclick: () => { fmtRow.hidden = !fmtRow.hidden; aaBtn.setAttribute('aria-expanded', String(!fmtRow.hidden)); },
    }, h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.text }));
    tools.querySelector('.write-preview').before(emoBtn, aaBtn);
  }
  const backdrop = h('div', { class: 'backdrop', onclick: () => close() });
  const dock = h('div', { class: 'write-dock' }, ...[
    where === 'env' || (fixFest && !canMove) || fix ? null : whereRow, onPage ? null : note,
    h('div', { class: 'write-send' }, ...(edit ? [dropBtn, go] : fix ? [go] : [pets.length ? petRow : null, go]).filter(Boolean)),
  ].filter(Boolean));
  let page = null;
  if (onPage) {
    // Новий лист у конверт: підказку каже сам заголовок «Открой, когда…»
    note.hidden = where === 'env' && !edit;
    if (festive || fixFest) note.classList.add('is-fest');
    page = h('div', { class: 'write-page' }, ...[
      envCard, stripBox, note, area, attBox,
      signLine(DATA.mySign, SIDES[DATA.side === 'vin' ? 'vona' : 'vin'].from),
      // Правка листа з чату — лише текст: фото, гифка, ігри й «Помочь» надіслали б нове
      h('div', { class: 'write-bar' }, fmtRow, fix ? null : tools)].filter(Boolean));
    pocket.append(dock);
  }
  const sheet = h('div', { class: `sheet sheet-full sheet-maker sheet-write is-page${reply ? ' is-reply' : ''}${preset.help ? ' is-help-solo' : ''}${where === 'env' ? ' is-env' : ''}${festive || fixFest ? ' is-fest' : ''}${edit ? ' is-edit' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    writeDecor(),
    h('div', { class: 'sheet-inner' }, ...[
      h('div', { class: 'write-head' },
        h('h2', {}, title),
        h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕')),
      ctx,
      split?.bar,
      ...(onPage ? [helpPanel, page, pocket] : [helpPanel, area]),
    ].filter(Boolean)));
  document.body.append(backdrop, sheet);
  document.addEventListener('keydown', onKey);
  area.addEventListener('focus', () => closeEmo());
  split?.mount(sheet);
  // Спливає знизу, від кнопки «Написать…»; клавіатура — вже після, щоб вікно не перебудовувалось посеред руху
  sheet.style.animation = 'none';
  const shown = reduceMotion ? null
    : sheet.animate([MOVE, STILL], { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  if (shown) backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  // Вікно відкрилось — фон під ним на паузу; клавіатура — вже після руху
  const settled = () => {
    if (!sheet.isConnected) return;
    document.documentElement.classList.add('is-covered');
    const later = self.requestIdleCallback || ((fn) => setTimeout(fn, 800));
    later(() => { if (sheet.isConnected) snapWrite(sheet); }, { timeout: 3000 });
  };
  const focusArea = () => { if (!area.value && !preset.help) area.focus(); };
  if (shown) shown.finished.then(() => { settled(); focusArea(); }, () => {});
  else { settled(); focusArea(); }
  if (area.value) grow();
  // Правка: уже покладені вкладення — плитками одразу
  if (olds.length) paintAtt();
  return { sheet, area };
}

const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const envCount = (n) => `${n} ${plural(n, 'письмо', 'письма', 'писем')}`;
function envSub(notes) {
  const left = notes.filter((n) => !n.read).length;
  return `${envCount(notes.length)} · ${left ? `не открыто ${left}` : 'все открыты'}`;
}

// Межа між верхом вікна (переписка чи цитата) і полем: тягнеш угору чи вниз — міняються висоти, поле бере решту.
// Телефон пам'ятає висоту верху; поле не нижче 80px (CSS), вікно не прокручується (з клавіатурою теж)
const SPLIT_KEY = 'radovalka:write-split';
const MIN_TOP = 44;
// key — окремо для листа й відповіді: цитата здебільшого коротка, їй не потрібна висота всієї переписки
function splitter(top, area, key) {
  let sheet = null;
  const grip = h('div', {
    class: 'write-split', role: 'separator', 'aria-orientation': 'horizontal', tabindex: '0',
    'aria-label': 'Граница между перепиской и полем: потяни вверх или вниз',
  }, h('span', { class: 'write-split-grip', 'aria-hidden': 'true' }));
  const on = () => !!sheet?.classList.contains('is-split');
  const set = (px) => {
    sheet.classList.add('is-split');
    area.style.height = '';
    const want = Math.max(MIN_TOP, Math.round(px));
    sheet.style.setProperty('--top-h', `${want}px`);
    // Вікно не прокручується: що не влізло (поле вже мінімальне) — забираємо з верху
    const over = sheet.scrollHeight - sheet.clientHeight;
    if (over > 0) sheet.style.setProperty('--top-h', `${Math.max(MIN_TOP, want - over)}px`);
  };
  const topH = () => top.getBoundingClientRect().height;
  const save = () => { try { localStorage.setItem(key, String(Math.round(topH()))); } catch { /* не запам'ятає */ } };
  let y0 = 0;
  let h0 = 0;
  grip.addEventListener('pointerdown', (e) => {
    y0 = e.clientY;
    h0 = topH();
    grip.setPointerCapture(e.pointerId);
    grip.classList.add('is-drag');
    e.preventDefault();
  });
  grip.addEventListener('pointermove', (e) => { if (grip.hasPointerCapture(e.pointerId)) set(h0 + e.clientY - y0); });
  const end = () => { if (!grip.classList.contains('is-drag')) return; grip.classList.remove('is-drag'); save(); };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  grip.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' ? -24 : e.key === 'ArrowDown' ? 24 : 0;
    if (!d) return;
    e.preventDefault();
    set(topH() + d);
    save();
  });
  const mount = (s) => {
    sheet = s;
    let saved = 0;
    try { saved = Number(localStorage.getItem(key)) || 0; } catch { /* як уперше */ }
    if (saved) set(saved);
    // Клавіатура стискає вікно — поле не зникає: верх поступається
    new ResizeObserver(() => { if (on() && sheet.scrollHeight > sheet.clientHeight) set(topH()); }).observe(sheet);
  };
  return { bar: grip, mount, on };
}
