// Кнопки оформлення Ж / З / 🪙 для будь-якого поля листа (рядок «Написать…» і велике вікно); показ — js/rich.js.
// Одна кнопка — три випадки:
// 1) є виділення — обгорнути його (вже обгорнуте цією міткою — зняти);
// 2) курсор у слові (не в самому кінці тексту) — обгорнути все слово;
// 3) інакше — пара міток і курсор між ними: пишеш у цьому режимі, ще тап — вийти
import { h } from './ui.js';
import { who } from './data.js';
import { parse, rich } from './rich.js';

export const FMT = [['*', 'Ж', 'Жирный'], ['~', 'З', 'Зачеркнуть'], ['||', '🪙', 'Под стирашку']];
const WORD = /[\p{L}\p{N}_'’-]/u;
const MARK = /[*~|]/;

function wordAt(v, p) {
  if (p >= v.length) return null;
  if (!(p > 0 && WORD.test(v[p - 1])) && !WORD.test(v[p])) return null;
  let s = p;
  let t = p;
  while (s > 0 && WORD.test(v[s - 1])) s -= 1;
  while (t < v.length && WORD.test(v[t])) t += 1;
  return [s, t];
}

// area — поле; caret() — де стояв курсор, коли поле втратило фокус (або null); onChange — режим увімкнувся чи вимкнувся
export function fmtKit(area, { caret = () => null, onChange = () => {} } = {}) {
  let active = null;
  const buttons = [];
  // Замінити шматок і поставити виділення; далі — той самий шлях, що й набір (чернетка, висота, ➤)
  const edit = (s, t, text, a, b = a) => {
    area.setRangeText(text, s, t);
    area.setSelectionRange(a, b);
    area.dispatchEvent(new Event('input'));
  };
  // Курсор стоїть перед закриваючою міткою активного режиму
  const here = () => {
    const p = area.selectionStart;
    return !!active && p === area.selectionEnd && area.value.slice(p, p + active.length) === active;
  };
  const pressed = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === active)));
  const set = (m) => { active = m; pressed(); onChange(); };
  // Вийти з режиму: курсор за закриваючу мітку; нічого не написали — пару прибрати
  const leave = () => {
    const p = area.selectionStart;
    const L = active.length;
    if (area.value.slice(p - L, p) === active) edit(p - L, p + L, '', p - L);
    else area.setSelectionRange(p + L, p + L);
    set(null);
  };
  const apply = (m) => {
    if (document.activeElement !== area) {
      area.focus();
      const c = caret();
      if (c) area.setSelectionRange(c[0], c[1]);
    }
    const v = area.value;
    const L = m.length;
    let s = area.selectionStart;
    let t = area.selectionEnd;
    if (s === t && active === m && here()) { leave(); return; }
    if (s === t) {
      const w = wordAt(v, s);
      if (!w) {
        // Інша мітка була активна — спершу вийти з неї
        if (active && here()) { leave(); s = area.selectionStart; }
        // Мітка, прилипла до букви («ок*x*»), не спрацює, а до іншої мітки («*так*||1||») — не читається: пробіл перед нею
        const gap = s > 0 && (WORD.test(area.value[s - 1]) || /[*~|]/.test(area.value[s - 1])) ? ' ' : '';
        edit(s, s, gap + m + m, s + gap.length + L);
        set(m);
        return;
      }
      [s, t] = w;
    }
    while (s < t && /\s/.test(v[s])) s += 1;
    while (t > s && /\s/.test(v[t - 1])) t -= 1;
    if (s === t) return;
    // Уже обгорнуте — зняти (мітки зовні виділення чи з краю всередині)
    if (v.slice(s - L, s) === m && v.slice(t, t + L) === m) { edit(s - L, t + L, v.slice(s, t), s - L, t - L); return; }
    if (t - s > 2 * L && v.slice(s, s + L) === m && v.slice(t - L, t) === m) { edit(s, t, v.slice(s + L, t - L), s, t - 2 * L); return; }
    // Кілька рядків — кожен окремо (мітки діють у межах рядка)
    const part = v.slice(s, t);
    if (part.includes('\n')) {
      const out = part.split('\n').map((line) => line.replace(/^(\s*)(.*?)(\s*)$/, (x, a, core, b) => (core ? `${a}${m}${core}${m}${b}` : x))).join('\n');
      edit(s, t, out, s, s + out.length);
      return;
    }
    edit(s, t, m + part + m, s + L, t + L);
  };
  // Пишеш жирним і тиснеш Enter — спершу закриваємо жирне (мітки діють у межах рядка), потім новий рядок
  area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && here()) leave(); });
  // Курсор пішов з режиму (тапнули деінде) — режим знято
  const onSel = () => {
    if (!area.isConnected) { document.removeEventListener('selectionchange', onSel); return; }
    if (document.activeElement === area && active && !here()) set(null);
  };
  document.addEventListener('selectionchange', onSel);
  // Кнопки не забирають фокус: клавіатура не ховається, виділення лишається
  const button = ([m, label, name], cls) => {
    const b = h('button', {
      type: 'button', class: cls, 'data-m': m, 'aria-label': name, 'aria-pressed': 'false',
      onmousedown: (e) => e.preventDefault(), onclick: () => apply(m),
    }, label);
    buttons.push(b);
    return b;
  };
  return {
    apply,
    buttons: (cls) => FMT.map((x) => button(x, cls)),
    get active() { return active; },
    reset: () => { if (active) set(null); },
  };
}

// «Так увидит она»: рядок над полем, лише коли в тексті є оформлення; стирашка — під золотом, як у неї (js/rich.js).
// sync(show) — перемалювати; show = false ховає зовсім (поле не активне)
export function fmtPreview(area) {
  const body = h('span', { class: 'fmt-peek-t' });
  const el = h('div', { class: 'fmt-peek', hidden: true }, h('span', { class: 'fmt-peek-l' }, `Так увидит ${who().partner}:`), ' ', body);
  let shown = '';
  const sync = (show = true) => {
    const v = area.value.trim();
    const styled = show && MARK.test(v) && parse(v).some((x) => x.t !== 'text');
    el.hidden = !styled;
    if (styled && v !== shown) { body.replaceChildren(...rich(v)); shown = v; }
  };
  area.addEventListener('input', () => sync());
  return { el, sync };
}
