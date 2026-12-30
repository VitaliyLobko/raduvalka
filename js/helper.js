// «Помочь написать» — аркуш у кишені конверта. Спершу свої слова (або питання, що їх підкаже) → «Написать» → лист одразу
// на аркуші, варіанти гортаються вбік; настрій і довжина — кнопками вже під листом, «↩ Как было» повертає крок.
// У полі вже є текст — одразу він і ті самі кнопки. Текст лише лягає в поле — надсилає людина.
// Помічник відкритий — лист, який пишуть, ховається (CSS .is-helping)
import { send } from './api.js';
import { who } from './data.js';
import { h, toast, LINE_IC } from './ui.js';
import { envPocket, envTint } from './envelopes.js';

// Стільки ж приймає сервер (MAX_WORDS у worker.js)
const MAX_WORDS = 1000;
// Від скількох знаків текст у полі — вже «свій лист», а не початок думки
const OWN_FROM = 10;
const ASKS = 3;
const QUESTIONS = (she) => [
  ['💭', `Что сегодня напомнило о ${she ? 'ней' : 'нём'}?`],
  ['🙏', 'За что хочется сказать спасибо?'],
  ['🫶', 'Что бы сделали сейчас вместе?'],
  ['😄', 'Что сегодня рассмешило?'],
  ['💪', `Чем ты в ${she ? 'ней' : 'нём'} гордишься?`],
  ['🌙', 'О чём думаешь перед сном?'],
  ['☕', 'Как прошёл твой день?'],
  ['📷', 'Какой ваш день хочется повторить?'],
  ['🤗', `Чем ${she ? 'её' : 'его'} сегодня поддержать?`],
  ['💌', 'Что давно хочется сказать?'],
  ['🌸', `Что в ${she ? 'ней' : 'нём'} нравится больше всего?`],
  ['✨', 'Чего сейчас ждёшь больше всего?'],
];
// Без своїх слів — лише звичайні побажання
const QUICK = [['☀️ доброе утро', 'доброе утро'], ['🌙 спокойной ночи', 'спокойной ночи']];
const FIXES = [['warm', '💗 теплее'], ['play', '😏 игривее'], ['passion', '🔥 страстнее'], ['short', '✂️ короче'], ['long', '📝 длиннее'], ['again', '↻ иначе']];
const OWN_FIXES = FIXES.map((f) => (f[0] === 'long' ? ['fix', '✓ ошибки'] : f));

const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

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
  const she = who().partner === 'она';
  const open = h('button', { type: 'button', class: 'btn help-open', 'aria-expanded': 'false', 'aria-label': 'Помочь написать', hidden: solo },
    h('span', { class: 'wt-ic', 'aria-hidden': 'true', html: LINE_IC.spark }), h('span', {}, 'Помочь'));
  const panel = h('div', { class: 'help-panel', hidden: true });
  box.replaceChildren(open, panel);

  // Листи: { text, prev: [текст і чим став, …] } — кожен варіант має свої кроки назад
  let list = [];
  let at = 0;
  let own = false;
  let words = '';
  let quick = '';
  let question = '';
  let asks = [];
  // Відповідь, що прийшла після закриття чи нового запиту, вже не потрібна
  let run = 0;
  let busy = false;
  let seen = null;

  // ── Екран 1: свої слова ──
  const title = h('p', { class: 'hl-q', id: 'hl-q' });
  const field = h('textarea', {
    class: 'hl-words', 'data-voice': true, maxlength: String(MAX_WORDS), 'aria-labelledby': 'hl-q',
    placeholder: 'Можно коряво и в двух словах…',
    oninput: () => { words = field.value; },
  });
  const under = h('div', { class: 'hl-under' });
  const wait = h('p', { class: 'mk-wait', role: 'status' });
  const askBox = h('div', { class: 'hl-ask' }, title, field, wait, under);

  const row = (icon, text, onclick) => h('button', { type: 'button', class: 'hl-row', onclick },
    h('span', { 'aria-hidden': 'true' }, icon), h('span', {}, text));
  const nextAsks = () => {
    const all = QUESTIONS(she);
    const fresh = all.filter(([, q]) => !asks.some(([, x]) => x === q));
    asks = shuffle(fresh).slice(0, ASKS);
  };
  const pickAsk = (q) => { question = q; paintAsk(); field.focus(); };
  const paintAsk = () => {
    title.textContent = question || 'Что хочешь сказать?';
    under.replaceChildren(...(question ? [
      h('p', { class: 'hl-tip' }, 'Пиши как думаешь: ошибки и запятые поправятся сами.'),
      row('↻', 'Другой вопрос', () => {
        const all = QUESTIONS(she);
        pickAsk(all[(all.findIndex(([, q]) => q === question) + 1) % all.length][1]);
      }),
      row('✕', `Без вопроса, напишу ${she ? 'сам' : 'сама'}`, () => pickAsk('')),
    ] : [
      h('div', { class: 'hl-cap' }, h('p', { class: 'mk-label' }, 'Не знаешь, с чего начать?'),
        h('button', { type: 'button', class: 'hl-link', onclick: () => { nextAsks(); paintAsk(); } }, 'Другие')),
      ...asks.map(([icon, q]) => row(icon, q, () => pickAsk(q))),
      h('p', { class: 'mk-label' }, 'Или совсем коротко'),
      h('div', { class: 'mk-chips' }, ...QUICK.map(([label, v]) => h('button', { type: 'button', class: 'mk-chip', onclick: () => write(v) }, label))),
    ]));
  };

  // ── Екран 2: лист ──
  const left = h('div', { class: 'hl-left' });
  const dots = h('div', { class: 'hl-dots', 'aria-hidden': 'true' });
  const right = h('div', { class: 'hl-right' });
  const pager = h('div', { class: 'hl-pager', tabindex: '0', role: 'group', 'aria-label': 'Варианты письма' });
  const fixes = h('div', { class: 'hl-fixes', role: 'group', 'aria-label': 'Что сделать с письмом' });
  const letterBox = h('div', { class: 'hl-letter-box' }, h('div', { class: 'hl-nav' }, left, dots, right), pager, fixes);
  pager.addEventListener('scroll', () => {
    const n = Math.round(pager.scrollLeft / (pager.clientWidth || 1));
    if (n !== at && list[n]) { at = n; paintNav(); }
  }, { passive: true });

  const link = (text, onclick) => h('button', { type: 'button', class: 'hl-link', onclick }, text);
  const paintNav = () => {
    left.replaceChildren(own ? h('span', {}, 'Твой текст') : link('‹ Мои слова', () => show('ask')));
    dots.replaceChildren(...(list.length > 1 ? list.map((_, i) => h('i', { class: i === at ? 'is-on' : '' })) : []));
    right.replaceChildren(list[at]?.prev.length ? link('↩ Как было', back)
      : own ? link('Новое письмо ›', () => { own = false; show('ask'); })
        : list.length > 1 ? h('span', {}, at < list.length - 1 ? 'листай →' : '← листай') : '');
    fixes.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
    right.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
    pager.classList.toggle('is-busy', busy);
  };
  const paintLetter = () => {
    pager.replaceChildren(...list.map((x, i) => h('div', { class: 'hl-letter', role: 'group', 'aria-label': list.length > 1 ? `Вариант ${i + 1} из ${list.length}` : 'Письмо' }, x.text)));
    fixes.replaceChildren(...(own ? OWN_FIXES : FIXES).map(([v, label]) => h('button', { type: 'button', class: 'mk-chip', 'data-v': v, onclick: () => fix(v) }, label)));
    paintNav();
    pager.scrollLeft = at * pager.clientWidth;
  };
  const setText = (text) => { list[at].text = text; const el = pager.children[at]; el.textContent = text; el.scrollTop = 0; paintNav(); };
  const back = () => { if (!busy) setText(list[at].prev.pop()); };

  async function fix(kind) {
    if (busy) return;
    const item = list[at];
    const mine = run += 1;
    busy = true;
    paintNav();
    paintGo();
    let ok = '';
    try {
      ok = (await send('letter-ideas', 'POST', { mode: 'fix', fix: kind, text: item.text, words: own || quick ? '' : words })).text;
    } catch { ok = null; }
    if (mine !== run) return;
    busy = false;
    if (ok && ok !== item.text) {
      item.prev.push(item.text);
      // Поки правилось, могли перегорнути — правка лягає у свій варіант
      const now = at;
      at = list.indexOf(item);
      setText(ok);
      at = now;
    } else if (ok) toast(kind === 'fix' ? 'Ошибок нет' : 'Лучше не вышло — оставляю как есть');
    else toast(ok === null ? 'Не получилось — проверь интернет' : 'Не вышло — попробуй ещё раз');
    paintNav();
    paintGo();
  }

  // ── Кнопка на кишені ──
  let view = 'ask';
  const go = h('button', { type: 'button', class: 'btn btn-primary mk-go', onclick: () => (view === 'ask' ? write() : take()) });
  const paintGo = () => {
    go.disabled = busy;
    if (busy) go.textContent = view === 'ask' ? 'Подбираю слова… 5–10 секунд' : 'Правлю…';
    else if (view === 'ask') go.innerHTML = `${LINE_IC.spark}Написать`;
    else go.textContent = 'Взять в письмо';
  };
  const take = () => {
    const { text } = list[at];
    // Наступного разу — з того, що тоді буде в листі
    seen = null;
    if (!onTake) toggle(false);
    putIntoArea(area, text, solo);
    onTake?.();
  };

  // reason — «доброе утро» без своїх слів; інакше — лист зі слів у полі
  async function write(reason = '') {
    if (busy) return;
    const said = words.trim();
    if (!reason && !said) { toast('Напиши хоть пару слов или выбери вопрос'); field.focus(); return; }
    const mine = run += 1;
    busy = true;
    wait.textContent = '';
    askBox.classList.add('is-busy');
    paintGo();
    let drafts = null;
    try {
      drafts = (await send('letter-ideas', 'POST', reason
        ? { mode: 'draft', reason, words: '', focus: '', funny: 15, poetic: 25, passion: 0, long: 20 }
        : { mode: 'say', words: said, q: question })).drafts || [];
    } catch { /* нижче скажемо, що не вийшло */ }
    if (mine !== run) return;
    busy = false;
    askBox.classList.remove('is-busy');
    if (drafts?.length) {
      list = drafts.map((text) => ({ text, prev: [] }));
      at = 0;
      quick = reason;
      field.blur();
      show('letter');
      return;
    }
    // Сервер відповів, але без варіантів — це не інтернет
    wait.textContent = drafts ? 'Не вышло — попробуй сказать чуть иначе.' : 'Не получилось — проверь интернет и попробуй ещё раз.';
    paintGo();
  }

  const show = (v) => {
    run += 1;
    busy = false;
    view = v;
    askBox.classList.remove('is-busy');
    askBox.hidden = v !== 'ask';
    letterBox.hidden = v !== 'letter';
    if (v === 'ask') paintAsk(); else paintLetter();
    paintGo();
  };

  // У документ — лише з першим «Помочь написать»: вікно листа відкривається легшим
  const build = () => {
    if (panel.childElementCount) return;
    const head = h('div', { class: 'help-head', hidden: solo }, h('p', { class: 'help-title' }, 'Помочь написать'),
      h('button', { type: 'button', class: 'help-close', onclick: () => toggle(false) }, 'Свернуть ✕'));
    panel.append(
      h('div', { class: 'write-page help-paper' }, head, askBox, letterBox),
      h('div', { class: 'write-pocket', 'data-tint': '0', style: envTint(0).tint }, envPocket(),
        h('div', { class: 'write-dock' }, h('div', { class: 'write-send' }, go))));
    nextAsks();
  };

  const toggle = (on) => {
    if (on) build();
    panel.hidden = !on;
    open.hidden = on || solo;
    open.setAttribute('aria-expanded', String(on));
    box.closest('.sheet')?.classList.toggle('is-helping', on);
    if (!on) { run += 1; busy = false; return; }
    // Згорнули й відкрили, а лист той самий — усе на місці; змінився — починаємо з нього
    const now = area.value.trim();
    if (now === seen) { show(view); return; }
    seen = now;
    own = now.length >= OWN_FROM;
    if (own) { list = [{ text: now, prev: [] }]; at = 0; quick = ''; }
    else if (now && !words) { words = now; field.value = now; }
    show(own ? 'letter' : 'ask');
  };
  open.addEventListener('click', () => toggle(true));
  if (solo) toggle(true);
}
