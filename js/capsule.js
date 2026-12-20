// «⏳ Капсула времени»: лист другому, що відкриється 31.12 наступного року о 12:00 за Києвом (сервер: capsuleRoute).
// Пишуть з 25.12 по 1.01, по одному від кожного; поки не відкрився — можна змінити чи прибрати. Другий бачить лише,
// що лист є: конверт під сургучем. Підказки — початок фрази одним дотиком
import { h, toast, cap, dayMonthYear } from './ui.js';
import { get, send } from './api.js';
import { DATA } from './data.js';
import { ask } from './ask.js';
import { capsuleRemember } from './newyear.js';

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

// Конверт під сургучем; label — під ним
const envelope = (label) => h('div', { class: 'cap-env', 'aria-hidden': 'true' }, h('span', { class: 'cap-seal' }, '⏳'), label ? h('span', { class: 'cap-env-label' }, label) : null);

export async function openCapsule() {
  let data;
  try { data = await get('capsule'); } catch { toast('Не загрузилось — нет связи'); return; }
  const he = DATA.side === 'vin';
  const them = he ? 'она' : 'он';
  const toThem = he ? 'ей' : 'ему';
  let editing = false;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', onKey); box.remove(); backdrop.remove(); };
  const body = h('div', { class: 'cap-body' });
  const reload = async () => { data = await get('capsule'); capsuleRemember(data); draw(); };

  const editor = (own) => {
    const year = new Date(data.open).getUTCFullYear() - 1;
    const field = h('textarea', {
      class: 'tpl-field cap-field', rows: 6, maxlength: 4000,
      placeholder: `Что ты хочешь сказать ${toThem} через год?`, 'aria-label': `Письмо ${toThem} в капсулу времени`,
    });
    field.value = own?.text || '';
    const chips = h('div', { class: 'mk-chips cap-prompts', 'aria-label': 'С чего начать' }, ...prompts(year).map((p) => h('button', {
      type: 'button', class: 'mk-chip',
      onclick: () => {
        const sep = field.value && !/\s$/.test(field.value) ? '\n\n' : '';
        field.value = `${field.value}${sep}${p}`;
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
      },
    }, `${p.trim().replace(/[:,]$/, '')}…`)));
    const seal = h('button', { type: 'button', class: 'btn btn-primary' }, `🔏 Запечатать до ${dayMonthYear(data.open).replace(/ г\.$/, '')}`);
    seal.addEventListener('click', async () => {
      const text = field.value.trim();
      if (!text) { field.focus(); return; }
      seal.disabled = true;
      try {
        await send('capsule', 'PUT', { text });
        editing = false;
        toast(`Запечатано — ${them} прочтёт ${dayMonthYear(data.open).replace(/ г\.$/, '')} ⏳`);
        await reload();
      } catch (e) {
        seal.disabled = false;
        toast(e.status === 403 ? 'Капсула уже закрыта для писем' : 'Не сохранилось — нет связи');
      }
    });
    return [
      h('p', { class: 'hint' }, 'Не знаешь, с чего начать? Нажми — начало фразы появится в письме'),
      chips, field,
      h('div', { class: 'actions' }, own ? h('button', { type: 'button', class: 'btn', onclick: () => { editing = false; draw(); } }, 'Отмена') : null, seal),
    ];
  };

  function draw() {
    const own = data.open ? data.mine.find((r) => r.at === data.open) : null;
    const older = data.mine.filter((r) => r !== own);
    const parts = [];
    // Від другого: лише що лист є
    for (const r of data.theirs) {
      parts.push(envelope(`От ${he ? 'неё' : 'него'} · вскроется ${dayMonthYear(r.at).replace(/ г\.$/, '')}`));
    }
    if (!data.theirs.length && data.open) parts.push(h('p', { class: 'cap-empty' }, `${cap(them)} ещё не ${he ? 'положила' : 'положил'} письмо. Положи своё — ${them} узнает`));
    for (const r of older) parts.push(envelope(`Твоё ${toThem} · вскроется ${dayMonthYear(r.at).replace(/ г\.$/, '')}`));
    if (own && !editing) {
      parts.push(envelope(`Твоё ${toThem} · вскроется ${dayMonthYear(own.at).replace(/ г\.$/, '')}`),
        h('div', { class: 'actions' },
          h('button', {
            type: 'button', class: 'btn',
            onclick: async () => {
              if (!await ask({ title: 'Убрать письмо из капсулы?', yes: 'Убрать' })) return;
              try { await send('capsule', 'DELETE'); await reload(); } catch { toast('Не удалилось — нет связи'); }
            },
          }, 'Убрать'),
          h('button', { type: 'button', class: 'btn btn-primary', onclick: () => { editing = true; draw(); } }, 'Перечитать и изменить')));
    } else if (data.open) {
      parts.push(...editor(own));
    }
    if (!data.open && !data.mine.length && !data.theirs.length) {
      parts.push(h('p', { class: 'cap-empty' }, 'Писать в капсулу можно с 25 декабря по 1 января — откроется через год'));
    }
    body.replaceChildren(...parts);
  }

  capsuleRemember(data);
  draw();
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const box = h('div', { class: 'sheet sheet-together sheet-about sheet-capsule', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Капсула времени' },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
    h('div', { class: 'sheet-inner' },
      h('h2', { class: 'title' }, '⏳ Капсула времени'),
      h('p', { class: 'hint' }, data.open
        ? `Письмо ${toThem}, которое откроется только ${dayMonthYear(data.open).replace(/ г\.$/, '')}. До этого ${them} увидит лишь запечатанный конверт`
        : 'Запечатанные письма — откроются 31 декабря'),
      body));
  document.body.append(backdrop, box);
  document.addEventListener('keydown', onKey);
}
