// «⏳ Капсула времени»: лист другому, що відкриється 31.12 наступного року о 12:00 за Києвом (сервер: capsuleRoute).
// Пишуть з 25.12 по 1.01, по одному від кожного; поки не відкрився — можна змінити чи прибрати. Другий бачить лише,
// що лист є: конверт під сургучем. Підказки — початок фрази одним дотиком
import { h, toast, cap, dayMonthYear, signLine, waxSeal, LINE_IC } from './ui.js';
import { get, send } from './api.js';
import { DATA, SIDES } from './data.js';
import { ask } from './ask.js';
import { capsuleRemember, keepDraft } from './newyear.js';
import { envPocket } from './envelopes.js';
import { writeDecor } from './depth.js';
import { sealFly } from './sealfly.js';

const draft = keepDraft('radovalka:capsule-draft');

function prompts(year) {
  const he = DATA.side === 'vin';
  return [
    'Когда ты это прочтёшь, ',
    'Через год я хочу сказать тебе: ',
    `В этом году я больше всего ${he ? 'благодарен' : 'благодарна'} тебе за то, что `,
    `Помнишь, как в ${year}-м мы `,
    `Я верю, что в ${year + 1}-м мы `,
    'Обещаю тебе ',
  ];
}

const seal = () => h('span', { class: 'cap-seal', 'aria-hidden': 'true', html: waxSeal('') }, h('b', {}, '⏳'));
const FOLDS = '<svg viewBox="0 0 300 172" preserveAspectRatio="none"><path class="cap-fold" d="M0 172 128 84M300 172 172 84"/><path class="cap-flap" d="M0 0H300L150 100Z"/></svg>';
const until = (ms) => dayMonthYear(ms).replace(/ г\.$/, '');
// Закритий конверт під сургучем: чий і до якого дня
const envelope = (who, at) => h('div', { class: 'cap-env' }, h('span', { class: 'cap-folds', 'aria-hidden': 'true', html: FOLDS }), seal(),
  h('p', { class: 'cap-env-label' }, h('b', {}, who), h('span', {}, `до ${until(at)}`)));

export async function openCapsule() {
  let data;
  try { data = await get('capsule'); } catch { toast('Не загрузилось — нет связи'); return; }
  const he = DATA.side === 'vin';
  const them = he ? 'она' : 'он';
  const toThem = he ? 'ей' : 'ему';
  let editing = false;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    box.remove();
    backdrop.remove();
    if (draft.get(data.open)) toast('Черновик сохранён — допишешь, когда захочешь');
  };
  const body = h('div', { class: 'sheet-inner' });
  const title = h('div', { class: 'write-head' }, h('h2', {}, 'Капсула времени'),
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕'));
  const reload = async () => { data = await get('capsule'); capsuleRemember(data); draw(); };

  // Пишуть на аркуші, що стирчить із крафтового конверта; про решту листів капсули — рядком на кишені
  const editor = (own, others) => {
    const year = new Date(data.open).getUTCFullYear() - 1;
    const field = h('textarea', {
      class: 'write-text cap-field', maxlength: 4000,
      placeholder: `Что ты хочешь сказать ${toThem} через год?`, 'aria-label': `Письмо ${toThem} в капсулу времени`,
    });
    field.value = draft.get(data.open) || own?.text || '';
    const keep = () => draft.set(data.open, field.value.trim() === (own?.text || '') ? '' : field.value);
    field.addEventListener('input', keep);
    const chips = h('div', { class: 'cap-prompts', role: 'group', 'aria-label': 'С чего начать' }, ...prompts(year).map((p) => h('button', {
      type: 'button', class: 'mk-chip',
      onclick: () => {
        const sep = field.value && !/\s$/.test(field.value) ? '\n\n' : '';
        field.value = `${field.value}${sep}${p}`;
        keep();
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
      },
    }, `${p.trim().replace(/[:,]$/, '')}…`)));
    const go = h('button', { type: 'button', class: 'btn btn-primary write-go' }, 'Запечатать');
    go.addEventListener('click', async () => {
      const text = field.value.trim();
      if (!text) { field.focus(); return; }
      go.disabled = true;
      try {
        await send('capsule', 'PUT', { text });
      } catch (e) {
        go.disabled = false;
        toast(e.status === 403 ? 'Капсула уже закрыта для писем' : 'Не сохранилось — нет связи');
        return;
      }
      draft.set(data.open, '');
      editing = false;
      // Аркуш їде в конверт, а під ним уже чекають закриті конверти
      const flown = sealFly({ page: body.querySelector('.write-page'), text, look: 'kraft', emoji: '⏳', stay: true });
      body.classList.add('is-sealing');
      const got = get('capsule').catch(() => null);
      await flown;
      body.classList.remove('is-sealing');
      toast(`Запечатано — ${them} прочтёт ${until(data.open)} ⏳`);
      const fresh = await got;
      if (!fresh) { close(); return; }
      data = fresh;
      capsuleRemember(data);
      draw();
    });
    return [
      h('div', { class: 'write-page' },
        h('p', { class: 'cap-when' }, h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.lock }), `${cap(them)} откроет ${until(data.open)}`),
        field, signLine(DATA.mySign, SIDES[he ? 'vona' : 'vin'].from), chips),
      h('div', { class: 'write-pocket cap-pocket' }, envPocket(), seal(),
        h('div', { class: 'write-dock' },
          ...(others.length ? others : [`${cap(them)} ещё не ${he ? 'положила' : 'положил'} письмо`]).map((t) => h('p', { class: 'cap-who' }, t)),
          h('div', { class: 'write-send' }, own ? h('button', { type: 'button', class: 'btn write-drop', onclick: () => { draft.set(data.open, ''); editing = false; draw(); } }, 'Отмена') : null, go))),
    ];
  };

  function draw() {
    const own = data.open ? data.mine.find((r) => r.at === data.open) : null;
    const older = data.mine.filter((r) => r !== own);
    const from = `От ${he ? 'неё' : 'него'}`;
    const mine = `Твоё ${toThem}`;
    if (data.open && (!own || editing)) {
      body.replaceChildren(title, ...editor(own, [...data.theirs.map((r) => `${from} · вскроется ${until(r.at)}`), ...older.map((r) => `${mine} · вскроется ${until(r.at)}`)]));
      return;
    }
    const parts = [...data.theirs.map((r) => envelope(from, r.at)), ...older.map((r) => envelope(mine, r.at))];
    if (own) parts.push(envelope(mine, own.at));
    if (own && !data.theirs.length) parts.push(h('p', { class: 'cap-empty' }, `${cap(them)} ещё не ${he ? 'положила' : 'положил'} своё`));
    if (!parts.length) parts.push(h('p', { class: 'cap-empty' }, 'Писать в капсулу можно с 25 декабря по 1 января — откроется через год'));
    if (own) {
      parts.push(h('div', { class: 'cap-acts' },
        h('button', {
          type: 'button', class: 'btn',
          onclick: async () => {
            if (!await ask({ title: 'Убрать письмо из капсулы?', yes: 'Убрать' })) return;
            try { await send('capsule', 'DELETE'); draft.set(data.open, ''); await reload(); } catch { toast('Не удалилось — нет связи'); }
          },
        }, 'Убрать моё'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => { editing = true; draw(); } }, draft.get(data.open) ? 'Продолжить правку' : 'Изменить моё')));
    }
    body.replaceChildren(title, ...parts);
  }

  capsuleRemember(data);
  draw();
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const box = h('div', { class: 'sheet sheet-full sheet-maker sheet-write is-page is-env sheet-capsule', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Капсула времени' },
    writeDecor(), body);
  document.body.append(backdrop, box);
  document.addEventListener('keydown', onKey);
}
