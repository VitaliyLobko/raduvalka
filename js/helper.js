// «✨ Помочь написать» — картка з двома вкладками. «Новое письмо»: повод і настрій стрічками, довжина, свої слова →
// «Придумать» → 3 чернетки карточками (гортаються вбік). «Поправить моё» (є що правити): що зробити → «Поправить». Чернетка лише лягає в поле — далі людина сама
import { send } from './api.js';
import { h, toast, ribbon, LINE_IC } from './ui.js';

const REASONS = ['скучаю', 'просто так', 'доброе утро', 'спокойной ночи', 'тяжёлый день', 'горжусь тобой', 'спасибо', 'мечты о встрече'];
const OWN = '✎ свой';
// Настрій — замість трьох повзунків: одна кнопка задає і жарт, і поетичність, і пристрасть
const TONES = [
  { v: 'tender', label: '💗 нежно', funny: 15, poetic: 25, passion: 0 },
  { v: 'flirt', label: '😏 флирт', funny: 55, poetic: 10, passion: 55 },
  { v: 'passion', label: '🔥 страстно', funny: 10, poetic: 35, passion: 90 },
  { v: 'fun', label: '😄 с юмором', funny: 75, poetic: 10, passion: 0 },
  { v: 'poetic', label: '🌸 красиво', funny: 15, poetic: 80, passion: 0 },
  { v: 'plain', label: '🙂 просто', funny: 30, poetic: 5, passion: 0 },
];
const LENGTHS = [{ v: '20', label: 'коротко' }, { v: '70', label: 'подробно' }];
const FIXES = [
  { v: 'warm', label: '💗 теплее' },
  { v: 'short', label: '✂️ короче' },
  { v: 'fun', label: '😄 веселее' },
  { v: 'fix', label: '✓ без ошибок' },
];

function chips(items, picked, onPick) {
  const row = h('div', { class: 'mk-chips', role: 'radiogroup' });
  const paint = () => row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === picked)));
  items.forEach(({ v, label }) => row.append(h('button', {
    type: 'button', role: 'radio', class: 'mk-chip', 'data-v': v,
    onclick: () => { picked = v; paint(); onPick?.(v); },
  }, label)));
  paint();
  return { el: row, value: () => picked };
}

// Стрічка, що гортається вбік, з тим самим таючим краєм, що й «Когда»
function ribbonChips(items, picked, onPick) {
  const c = chips(items, picked, onPick);
  c.el.classList.add('help-ribbon');
  ribbon(c.el);
  return c;
}

// Покласти текст у поле листа; свій попередній текст можна повернути одним тапом
// solo — поле листа сховане (помічник на весь екран, текст піде в рядок під чатом): без прокрутки й «вернуть»
function putIntoArea(area, text, solo = false) {
  const prev = area.value;
  area.value = text;
  area.dispatchEvent(new Event('input'));
  if (solo) return;
  area.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (prev.trim() && prev !== text) {
    const undo = h('button', {
      type: 'button',
      class: 'help-undo',
      onclick: () => { area.value = prev; area.dispatchEvent(new Event('input')); undo.remove(); },
    }, '↩ вернуть мой текст');
    area.before(undo);
    setTimeout(() => undo.remove(), 15000);
  }
}

// solo — лише помічник (з рядка «✨ Помочь»): панель одразу розгорнута, без «Свернуть»; onTake() — текст узяли
export function mountHelper(box, area, { solo = false, onTake = null } = {}) {
  const open = h('button', { type: 'button', class: 'btn help-open', 'aria-expanded': 'false', 'aria-label': 'Помочь написать', hidden: solo },
    h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.spark }), h('span', {}, 'Помочь'));
  const panel = h('div', { class: 'help-panel', hidden: true });
  box.replaceChildren(open, panel);

  const own = h('input', { type: 'text', maxlength: '200', placeholder: 'Например: у тебя завтра собеседование', 'aria-label': 'Свой повод', hidden: true });
  const reason = ribbonChips([...REASONS, OWN].map((v) => ({ v, label: v })), REASONS[0], (v) => {
    own.hidden = v !== OWN;
    if (!own.hidden) own.focus();
  });
  const tone = ribbonChips(TONES, TONES[0].v);
  const long = chips(LENGTHS, LENGTHS[0].v);
  long.el.classList.add('help-length');
  const words = h('textarea', {
    'data-voice': true,
    class: 'help-words',
    maxlength: '400',
    rows: '1',
    placeholder: 'Что обязательно сказать?',
    'aria-label': 'Что обязательно сказать',
  });

  const results = h('div', { class: 'mk-results', 'aria-live': 'polite' });
  const go = h('button', { type: 'button', class: 'btn btn-primary mk-go' }, '✨ Придумать');

  // Як скрізь із ШІ: чип лише обирає, що поправити, — править кнопка «✨ Поправить»
  let fixKind = '';
  const fixGo = h('button', { type: 'button', class: 'btn btn-primary mk-go', disabled: true, onclick: () => fixText(fixKind, fixGo) }, '✨ Поправить');
  const fixChips = h('div', { class: 'mk-chips', role: 'radiogroup', 'aria-label': 'Что поправить' }, ...FIXES.map(({ v, label }) => h('button', {
    type: 'button', role: 'radio', class: 'mk-chip', 'aria-checked': 'false', 'data-v': v,
    onclick: () => {
      fixKind = v;
      fixChips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === v)));
      fixGo.disabled = false;
    },
  }, label)));
  const fixBox = h('div', { class: 'help-fix', hidden: true }, h('p', { class: 'mk-label' }, 'Что сделать с моим текстом'), fixChips, fixGo);
  const newBox = h('div', { class: 'help-new' });
  // Вкладки — лише коли в полі вже є що правити
  let mode = 'new';
  const tab = (v, label) => h('button', { type: 'button', role: 'tab', class: 'help-tab', 'data-v': v, onclick: () => { mode = v; paintFix(); } }, label);
  const tabs = h('div', { class: 'help-tabs', role: 'tablist' }, tab('new', 'Новое письмо'), tab('fix', 'Поправить моё'));
  const paintFix = () => {
    const can = area.value.trim().length >= 10;
    if (!can) mode = 'new';
    tabs.hidden = !can;
    newBox.hidden = mode !== 'new';
    fixBox.hidden = mode !== 'fix';
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === mode)));
  };
  area.addEventListener('input', paintFix);
  const head = h('div', { class: 'help-head', hidden: solo }, h('p', { class: 'help-title' }, 'Помочь написать'),
    h('button', { type: 'button', class: 'help-close', onclick: () => toggle(false) }, 'Свернуть ✕'));

  // Зверху вниз, як читається: про що → який настрій і довжина → свої слова → кнопка → чернетки.
  // У документ — лише з першим «Помочь написать»: стрічки зі спостерігачами гальмували відкриття вікна
  const build = () => {
    if (panel.childElementCount) return;
    newBox.append(
      h('p', { class: 'mk-label' }, 'Повод'), reason.el, own,
      h('p', { class: 'mk-label' }, 'Настроение'), tone.el,
      h('div', { class: 'help-tone-row' }, h('p', { class: 'mk-label' }, 'Длина'), long.el),
      words,
      go,
      results);
    panel.append(head, tabs, newBox, fixBox);
  };

  // Помічник відкритий — переписка над полем ховається, місце йому
  const toggle = (show) => {
    if (show) build();
    panel.hidden = !show;
    open.hidden = show || solo;
    open.setAttribute('aria-expanded', String(show));
    box.closest('.sheet')?.classList.toggle('is-helping', show);
    paintFix();
  };
  open.addEventListener('click', () => toggle(panel.hidden));
  if (solo) toggle(true);

  const draft = async () => {
    const r = reason.value() === OWN ? own.value.trim() : reason.value();
    if (!r) { own.focus(); return; }
    const t = TONES.find((x) => x.v === tone.value()) || TONES[0];
    go.disabled = true;
    results.replaceChildren(h('p', { class: 'mk-wait' }, 'Подбираю слова… это 5–10 секунд'));
    try {
      const { drafts } = await send('letter-ideas', 'POST', {
        mode: 'draft', reason: r, words: words.value, focus: '',
        funny: t.funny, long: Number(long.value()), poetic: t.poetic, passion: t.passion,
      });
      if (!drafts?.length) throw new Error('empty');
      // Карточки вбік: видно, що варіантів кілька; тап — чернетка в полі, помічник згортається
      const cards = h('div', { class: 'help-drafts' }, ...drafts.map((d) => h('button', {
        type: 'button', class: 'help-draft',
        onclick: () => { putIntoArea(area, d, solo); if (onTake) onTake(); else toggle(false); },
      }, h('span', { class: 'help-draft-text' }, d), h('span', { class: 'help-draft-take' }, 'Взять →'))));
      results.replaceChildren(
        h('p', { class: 'mk-label' }, `${drafts.length} варианта — листай вбок, тап — в письмо`),
        cards,
        h('button', { type: 'button', class: 'btn mk-reroll', onclick: draft }, '🎲 Ещё варианты'));
    } catch (e) {
      // Сервер відповів, але без варіантів — це не інтернет
      results.replaceChildren(h('p', { class: 'mk-wait' }, e?.message === 'empty'
        ? 'Не придумалось — поменяй слова или попробуй ещё раз.'
        : 'Не получилось — проверь интернет и попробуй ещё раз.'));
    }
    go.disabled = false;
  };
  go.addEventListener('click', draft);

  async function fixText(kind, btn) {
    const text = area.value.trim();
    if (!text) return;
    btn.disabled = true;
    const was = btn.textContent;
    btn.textContent = '…';
    try {
      const { text: fixed } = await send('letter-ideas', 'POST', { mode: 'fix', fix: kind, text });
      if (!fixed) throw new Error('empty');
      putIntoArea(area, fixed, solo);
      toast('Готово — проверь и поправь, если что');
      onTake?.();
    } catch {
      toast('Не получилось — попробуй ещё раз');
    }
    btn.textContent = was;
    btn.disabled = false;
  }
}
