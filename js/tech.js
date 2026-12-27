// «⚙️ Техническое» — лише на його половині: скільки зайнято в базі й сховищі файлів проти лімітів і ручна чистка
import { get, send } from './api.js';
import { DATA, who } from './data.js';
import { ask } from './ask.js';
import { h, toast, hhmm } from './ui.js';
import { fileSize } from './files.js';
import { perfLast } from './perfmark.js';

const GB = 1024 ** 3;
// Нерозривний пробіл: «350 МБ» не розривається між рядками
const size = (n) => (n >= GB ? `${(n / GB).toFixed(1).replace(/\.0$/, '').replace('.', ',')} ГБ` : fileSize(Math.round(n))).replace(' ', ' ');
const num = (n) => Number(n || 0).toLocaleString('ru-RU');
const KINDS = [['media', 'Фото и файлы'], ['voice', 'Голосовые'], ['gif', 'Кэш GIF']];
const AGES = { 30: 'месяца', 90: '3 месяцев', 180: 'полугода', 365: 'года' };
const AGE_CHIPS = { 30: 'Месяца', 90: '3 мес.', 180: 'Полугода', 365: 'Года' };

// Смужка «зайнято / межа»: жовта ближче до межі, червона — впритул; риски — де вмикається самоочистка
function meter(icon, label, used, max, marks, ...notes) {
  const pct = Math.min(100, (used / max) * 100);
  const lvl = pct >= 85 ? ' is-hot' : pct >= 60 ? ' is-warn' : '';
  return h('div', { class: 'tech-meter' },
    h('div', { class: 'tech-meter-head' },
      h('span', {}, `${icon} ${label}`),
      h('b', {}, `${size(used)} из ${size(max)}`)),
    h('div', {
      class: `tech-bar${lvl}`, role: 'meter', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(used),
    },
      h('i', { style: `width:${pct.toFixed(1)}%` }),
      ...marks.map((m) => h('s', { style: `left:${Math.min(100, (m / max) * 100).toFixed(1)}%` }))),
    ...notes.filter(Boolean).map((n) => h('small', {}, n)));
}

const line = (icon, label, value, note) => h('div', { class: 'tech-line' },
  h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, icon),
  h('span', { class: 'about-row-label' }, label, note ? h('small', {}, note) : null),
  h('b', {}, value));

// badge — підсумок праворуч у згорнутому рядку (✓ чи «⚠ 2»)
const fold = (icon, label, badge, ...kids) => h('details', { class: 'instr-pick tech-fold' },
  h('summary', { class: 'about-row' },
    h('span', { class: 'about-row-ic', 'aria-hidden': 'true' }, icon),
    h('span', { class: 'about-row-label' }, label),
    badge,
    h('span', { class: 'about-row-go', 'aria-hidden': 'true' }, '›')),
  h('div', { class: 'tech-fold-body' }, ...kids));

const MIN = 60e3;
// Час події: сьогодні — «10:42», раніше — «2 дек., 10:42» (свіжість рахуємо від часу сервера, не годинника телефона)
const at = (t) => {
  const d = new Date(t);
  return d.toDateString() === new Date().toDateString() ? hhmm(t) : `${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}, ${hhmm(t)}`;
};

// «Сервисы»: сповіщення, розклад, помилки, гифки, ретранслятор, ИИ; кожен рядок — і чи все гаразд (bad)
function healthLines(s) {
  const { health: hl, at: now } = s;
  const partner = who().partner;
  const toHer = partner === 'она' ? 'ей' : 'ему';
  const out = [];
  // Рядок із проблемою — значення бурштиновим зі «⚠», щоб було видно, до чого підсумок «⚠ N»
  const add = (bad, icon, label, value, note) => {
    const el = line(icon, label, bad ? `⚠ ${value}` : value, note);
    el.classList.toggle('is-bad', !!bad);
    out.push({ bad, el });
  };

  const { vin, vona } = hl.push;
  const sent = (who2, p) => (!p.last ? null : !p.last.n ? `${who2} в ${at(p.last.at)}: не к кому слать`
    : p.last.ok === p.last.n ? `${who2} в ${at(p.last.at)}: принято` : `${who2} в ${at(p.last.at)}: не принято (${p.last.bad.join(', ') || 'нет ответа'})`);
  add(!vona.subs || !vin.subs || (vona.last && vona.last.ok < vona.last.n), vona.subs && vin.subs ? '🔔' : '🔕', 'Уведомления',
    `ты ${vin.subs}, ${partner} ${vona.subs}`,
    [sent(`Последнее ${toHer}`, vona), sent('тебе', vin)].filter(Boolean).join('; ') || 'Телефонов, подписанных на уведомления');

  // Ще жодного запису (щойно оновили сервер) — не тривога: перший прогін за ≤ 10 хвилин
  const cronOld = !!hl.cron && now - hl.cron > 25 * MIN;
  add(cronOld, '⏱', 'Расписание', hl.cron ? at(hl.cron) : 'ждём', hl.cron ? 'Письма «На утро», запас и напоминания: раз в 10 минут'
    : 'Первый прогон запишется в течение 10 минут после обновления сервера');

  const fresh = hl.errors.filter((e) => now - e.at < 24 * 60 * MIN);
  add(fresh.length > 0, fresh.length ? '🐞' : '✅', 'Ошибки сервера', fresh.length ? `${fresh.length} за сутки` : 'нет',
    hl.errors[0] ? `Последняя ${at(hl.errors[0].at)}` : 'Ни одной не записано');
  // Сам журнал — одразу під рядком: 5 останніх, текстом (не розміткою)
  for (const e of hl.errors.slice(0, 5)) {
    out.push({ bad: false, el: h('p', { class: 'tech-err' }, `${at(e.at)} ${e.where}${e.n > 1 ? ` ×${e.n}` : ''}: ${e.msg}`) });
  }

  const g = hl.gif;
  const gFail = g.fail.giphy && now - g.fail.giphy.at < 60 * MIN;
  add(g.giphy >= g.giphyCap * 0.8 || gFail, '🎞', 'Гифки за час', g.giphyOn ? `не меньше ${g.giphy} из ${g.giphyCap}` : 'GIPHY нет',
    [`Запросов к GIPHY, у KLIPY ${g.klipyOn ? g.klipy : 'ключа нет'}`,
      g.fail.giphy ? `GIPHY отказал ${at(g.fail.giphy.at)}: ${g.fail.giphy.msg}` : null,
      g.fail.klipy ? `KLIPY отказал ${at(g.fail.klipy.at)}: ${g.fail.klipy.msg}` : null].filter(Boolean).join('. '));

  const ai = hl.ai;
  add(false, '🤖', 'ИИ сегодня', `${num((ai.wa || 0) + (ai.claude || 0))} запросов`,
    [`Cloudflare ${num(ai.wa)}`, ai.claudeKey ? `Claude ${num(ai.claude)}: ${num(ai.tin)} токенов на вход, ${num(ai.tout)} на выход` : null,
      ai.fail ? `неудачных попыток ${num(ai.fail)}` : null].filter(Boolean).join(', '));
  // Звонки: що було зі звʼязком (пише Звонилка наприкінці розмови) — по рядку на кожен телефон
  const calls = hl.calls || [];
  add(false, '📞', 'Звонки', calls.length ? `${calls.length} в журнале` : 'пока нет',
    calls.length ? 'Последние: что было со связью у каждого телефона' : 'Звонилка запишет связь после следующего разговора');
  for (const r of calls.slice(0, 10)) out.push({ bad: false, el: h('p', { class: 'tech-err' }, callLine(r)) });
  return { out };
}

const NETS = { wifi: 'Wi-Fi', cell: 'моб.' };
const ENDS = { lost: 'оборвался', fail: 'не соединился', hangup: 'положили трубку', peer: 'положили трубку', cancel: 'отменили', decline: 'отклонили', timeout: 'не ответили' };
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function callLine(r) {
  const own = r.side === DATA.side;
  const partner = who().partner;
  return [
    `${at(r.at)} ${own ? 'у тебя' : `у ${partner === 'она' ? 'неё' : 'него'}`}`,
    mmss(r.dur || 0),
    r.nets ? r.nets.split('>').filter((x, i, a) => x !== a[i - 1]).map((x) => NETS[x] || x).join(' → ') : null,
    r.drops ? `обрывов ${r.drops} (${r.down} с)` : 'без обрывов',
    r.loss ? `потери до ${r.loss}%` : null,
    r.rtt >= 300 ? `задержка до ${r.rtt} мс` : null,
    r.tcp ? 'через ретранслятор по 443' : r.relay ? 'через ретранслятор' : null,
    r.vpause ? `видео на паузе ${r.vpause} с` : null,
    ENDS[r.reason] || null,
  ].filter(Boolean).join(' · ');
}

function spaceCard(s) {
  const { db, files, parts, today, plan } = s;
  const dbUsed = db.size ?? db.data;
  const r2 = files.r2;
  const r2Used = r2 ? r2.total : files.counted;
  const partner = who().partner;
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  const rows = Object.values(db.rows || {}).reduce((a, n) => a + n, 0);
  // Старий сервер (ще без health) — рядків сервісів просто нема
  const svc = s.health ? healthLines(s) : { out: [] };
  const bad = svc.out.filter((x) => x.bad).length;
  return h('div', { class: 'about-card' },
    meter('🗄', 'База', dbUsed, plan.dbMax, [db.photoAt],
      `Фото в чате стираются сами после ${size(db.photoAt)}${db.size != null ? `, данных ${size(db.data)}` : ''}`),
    meter('📦', 'Файлы', r2Used, files.free, [files.limit, files.hard],
      `Стираются сами после ${size(files.limit)}, после ${size(files.hard)} приём закрыт${r2?.partial ? ' (посчитано не всё)' : ''}`,
      `Файлов сегодня: ты ${today.vin.files.n}, ${partner} ${today.vona.files.n} из ${today.vin.files.cap}`),
    fold('📊', 'Что занимает место', null,
      line('🖼', 'Фото в чате', size(parts.photo.b), `${num(parts.photo.n)} шт, в базе`),
      line('📎', 'Видео и файлы', size(parts.file.b), `${num(parts.file.n)} шт`),
      line('🎤', 'Голосовые', size(parts.voice.b), `${num(parts.voice.n)} шт`),
      line('✉️', 'Вложения в письмах', size(parts.attach.b), `${num(parts.attach.n)} шт, стираются сами через 30 дней после открытия`),
      r2 ? line('🌌', 'Альбомы', size(r2.albums), 'Фото для реакций, чистка их не трогает') : null,
      line('🧩', 'Кэш GIF', size(parts.gif.b), `${num(parts.gif.n)} шт, чистится сам каждые 12 часов`),
      line('📝', 'Строк в базе', num(rows), 'Письма, отметки, планы, настройки')),
    fold('🩺', 'Сервисы и лимиты', h('b', { class: `tech-badge${bad ? ' is-bad' : ''}`, 'aria-label': bad ? `Проблем: ${bad}` : 'Всё в порядке' }, bad ? `⚠ ${bad}` : '✓'),
      ...svc.out.map((x) => x.el),
      h('p', { class: 'about-sub' }, 'Лимиты бесплатного плана'),
      line('🎤', 'Голосовых сегодня', `${today.vin.voice.n} и ${today.vona.voice.n} из ${today.vin.voice.cap}`, `ты и ${partner}, у каждого свой счёт`),
      line('🔁', 'Запросы к серверу', num(plan.requests), 'в сутки'),
      line('📖', 'Чтение базы', `${num(plan.rowsRead)} строк`, 'в сутки'),
      line('✍️', 'Запись в базу', `${num(plan.rowsWritten)} строк`, 'в сутки'),
      line('📦', 'Операции с файлами', `${num(plan.r2A)} + ${num(plan.r2B)}`, 'запись + чтение в месяц'),
      h('p', { class: 'tech-hint' }, `Суточные лимиты обнуляются в ${hhmm(reset.getTime())}. Сколько из них уже потрачено, станет видно, когда подключим статистику Cloudflare`),
      ...perfLines()));
}

function cleanCard(days, reload) {
  let kind = 'media';
  let age = days[1] || days[0];
  let busy = false;
  const preview = h('p', { class: 'tech-preview', 'aria-live': 'polite' }, '…');
  const go = h('button', { type: 'button', class: 'btn tech-go', disabled: true, onclick: () => run() }, 'Удалить');
  const chips = (list, cur, on, label) => h('div', { class: 'instr-fam-row', role: 'radiogroup', 'aria-label': label },
    ...list.map(([k, text]) => h('button', {
      type: 'button', class: 'instr-chip', role: 'radio', 'aria-checked': String(k === cur), onclick: () => on(k),
    }, text)));
  const kinds = h('div', {});
  const ages = h('div', {});
  let found = { n: 0, b: 0 };
  async function count() {
    go.disabled = true;
    preview.textContent = 'Считаю…';
    const q = kind === 'gif' ? 'what=gif' : `what=${kind}&days=${age}`;
    try {
      found = await get(`tech/clean?${q}`);
      preview.textContent = found.n ? `Будет удалено: ${num(found.n)} шт, ${size(found.b)}` : 'Удалять нечего';
      go.disabled = !found.n;
    } catch { preview.textContent = 'Не посчиталось — нет связи'; }
  }
  function paint() {
    kinds.replaceChildren(chips(KINDS, kind, (k) => { kind = k; paint(); count(); }, 'Что удалить'));
    ages.replaceChildren(kind === 'gif' ? h('p', { class: 'tech-hint' }, 'Это только ускоряет поиск гифок, ничего не пропадёт')
      : h('div', { class: 'tech-ages' }, h('span', { class: 'tech-hint' }, 'Старше'),
        chips(days.map((d) => [d, AGE_CHIPS[d] || `${d} дн.`]), age, (d) => { age = d; paint(); count(); }, 'Старше чем')));
  }
  async function run() {
    if (busy || !found.n) return;
    const what = kind === 'gif' ? `кэш GIF (${size(found.b)})` : `у обоих ${num(found.n)} ${kind === 'voice' ? 'голосовых' : 'фото и файлов'} старше ${AGES[age]} (${size(found.b)})`;
    const ok = await ask({
      title: `Удалить ${what}?`,
      text: kind === 'gif' ? '' : `В чате на их месте останется пометка «удалено». Вернуть нельзя. Альбомы и письма в конвертах не трогаются`,
      yes: 'Удалить',
    });
    if (!ok) return;
    busy = true;
    go.disabled = true;
    let n = 0;
    let b = 0;
    try {
      for (let i = 0; i < 1000; i += 1) {
        const r = await send('tech/clean', 'POST', kind === 'gif' ? { what: 'gif' } : { what: kind, days: age });
        n += r.n;
        b += r.b;
        preview.textContent = `Удаляю… ${num(n)} из ${num(found.n)}`;
        if (!r.more) break;
      }
      toast(`Удалено: ${num(n)} шт, освободилось ${size(b)}`);
    } catch {
      toast(n ? `Удалено ${num(n)} шт, дальше не вышло — нет связи` : 'Не удалилось — нет связи');
    }
    busy = false;
    reload();
  }
  paint();
  count();
  return h('div', { class: 'about-card tech-clean' }, kinds, ages, h('div', { class: 'tech-clean-foot' }, preview, go));
}

// «Запуск этого телефона»: останній замір (js/perfmark.js) і попередні — лише з localStorage, без сервера
const sec = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} с`;
// Підрозділ «Запуск этого телефона» у «Сервисы и лимиты» (окремий рядок шторці на один екран 360×640 не влазить)
function perfLines() {
  const [r, ...old] = perfLast();
  const head = h('p', { class: 'about-sub' }, 'Запуск этого телефона');
  if (!r) return [head, h('p', { class: 'tech-hint' }, 'Замера ещё нет — закрой Радовалку и открой снова')];
  const parts = [`экран ${sec(r.screen)}`];
  if (r.wait > 999) parts.push(`PIN не считается (${sec(r.wait)})`);
  // Відповідь сервера по частинах (r.net — з 0.7.192; без timing-allow-origin — лише «код до запроса»)
  const n = r.net;
  const ms = (x) => `${num(x)} мс`;
  const netParts = n ? [`открытие страницы ${ms(n.sent)}`,
    ...(n.wait != null ? [`соединение ${ms(n.conn)}`, ...(n.srv >= 0 ? [`сервер ${ms(n.srv)}`, `сеть ${ms(Math.max(0, n.wait - n.srv))}`] : [`ожидание ${ms(n.wait)}`]), `приём ${ms(n.down)}`]
      : [`запрос и ответ ${ms(n.got - n.sent)}`])] : [];
  return [head,
    line('⏱', 'До чата', sec(r.chat), parts.join(', ')),
    line('🔌', 'Ответ сервера', sec(n ? n.got : r.boot), netParts.join(', ') || 'Подробности будут со следующего запуска'),
    // «Код загружен» — з 0.7.195: коли app.js дійшов до запиту даних; раніше відлік відрисовки — від відповіді сервера
    r.code ? line('📦', 'Код загружен', ms(r.code), `${num(r.files)} файлов, ${num(r.kb)} КБ — приложение готово взять данные`) : null,
    // З 0.7.196 — по частинах: картинки улюбленців (застосунок чекає їх до екрана), підготовка, сам екран з лентою
    // З 0.7.197 екран не чекає улюбленців: їхні фото готуються фоном (r.pets > r.draw) — тоді «фоном»
    n ? line('🖼', 'Отрисовка', ms(Math.max(0, r.screen - Math.max(n.got, r.code || 0))), r.draw
      ? `улюбленцы ${r.pets && r.pets <= r.draw ? ms(r.pets - r.data) : `фоном${r.pets ? ` ${ms(r.pets - r.data)}` : ''}`}, подготовка ${ms(Math.max(0, r.draw - (r.pets && r.pets <= r.draw ? r.pets : r.data)))}, экран с лентой ${ms(Math.max(0, r.screen - r.draw))}`
      : r.code ? 'От готовых кода и данных до экрана' : 'От ответа сервера до готового экрана') : null,
    r.loaf ? line('🧩', 'Код', `${num(r.js)} мс`, 'Скрипты в долгих кадрах (дольше 50 мс), до чата и 3 с после') : null,
    r.loaf ? line('📐', 'Стили и раскладка', `${num(r.layout)} мс`, 'Перестройка страницы в тех же кадрах') : null,
    line('🐢', 'Подвисания', r.longN ? `${r.longN} шт, ${num(r.longMs)} мс` : 'нет', 'Задачи дольше 50 мс — экран в это время не отвечает'),
    r.loaf ? null : h('p', { class: 'tech-hint' }, 'Браузер не делит время на код и раскладку — обнови Chrome'),
    h('p', { class: 'tech-hint' }, `${at(r.at)}, версия ${r.v}${r.cores ? `, ${r.cores} ядер` : ''}${r.mem ? `, ${r.mem} ГБ памяти` : ''}`),
    old.length ? h('p', { class: 'tech-hint' }, `Прошлые запуски до чата: ${old.map((x) => (x.code ? `${sec(x.chat)} (код ${num(x.code)} мс)` : sec(x.chat))).join(', ')}`) : null].filter(Boolean);
}

export function openTech() {
  document.querySelector('.tech-sheet')?.remove();
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    box.remove();
    backdrop.remove();
  };
  const body = h('div', { class: 'tech-body' }, h('p', { class: 'tech-hint' }, 'Загружаю…'));
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const box = h('div', { class: 'sheet sheet-together sheet-about tech-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Техническое' },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
    h('div', { class: 'sheet-inner' }, h('h2', { class: 'title' }, '⚙️ Техническое'), body));
  async function load() {
    try {
      const s = await get('tech');
      if (!box.isConnected) return;
      body.replaceChildren(
        h('section', { class: 'about-group', 'aria-label': 'Место' }, spaceCard(s)),
        h('section', { class: 'about-group', 'aria-label': 'Очистка' }, h('h3', { class: 'about-group-title' }, 'Очистка'), cleanCard(s.days, load)));
    } catch {
      if (box.isConnected) body.replaceChildren(h('p', { class: 'tech-hint' }, 'Не загрузилось — нет связи'), h('div', { class: 'about-card tech-fold-body' }, ...perfLines()));
    }
  }
  document.body.append(backdrop, box);
  document.addEventListener('keydown', onKey);
  load();
}
