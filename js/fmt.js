// Кнопки оформлення (жирний, закреслений, стирашка, маркер, шепіт, крупно) для будь-якого поля листа (рядок «Написать…» і велике вікно); показ — js/rich.js.
// Одна кнопка — три випадки:
// 1) є виділення — обгорнути його (вже обгорнуте цією міткою — зняти);
// 2) курсор у слові (не в самому кінці тексту) — обгорнути все слово;
// 3) інакше — пара міток і курсор між ними: пишеш у цьому режимі, ще тап — вийти
import { h } from './ui.js';

// Значки Lucide (ISC): на телефоні літери Ж / З незрозумілі
const S = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const FMT = [
  ['*', S('<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>'), 'Жирный'],
  ['~', S('<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" x2="20" y1="12" y2="12"/>'), 'Зачеркнуть'],
  ['||', S('<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'), 'Под стирашку'],
  ['=', S('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'), 'Маркер'],
  ['°', S('<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/>'), 'Шёпот — мелко'],
  ['^', S('<path d="M12 4v16"/><path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"/><path d="M9 20h6"/>'), 'Крупно'],
];
const WORD = /[\p{L}\p{N}_'’-]/u;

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
        const gap = s > 0 && (WORD.test(area.value[s - 1]) || /[*~|=°^]/.test(area.value[s - 1])) ? ' ' : '';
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
      type: 'button', class: cls, 'data-m': m, 'aria-label': name, title: name, 'aria-pressed': 'false', html: label,
      onmousedown: (e) => e.preventDefault(), onclick: () => apply(m),
    });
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
