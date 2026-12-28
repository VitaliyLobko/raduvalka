// «📌 Закрепил он» — смужка під шапкою чату, однакова в обох: одне повідомлення, нове замінює старе (з питанням).
// Тап — до повідомлення, довге натискання — «Открепить». Текст, як і весь чат, розшифровує телефон
import { DATA, who } from './data.js';
import { send } from './api.js';
import { h, toast, cap } from './ui.js';
import { ask } from './ask.js';
import { pinned, setPin, pinLabel, toPinned, holdMenu, refreshFeed } from './feed.js';

let box = null;
let shown = null;

export async function togglePin(key) {
  const cur = pinned();
  const on = cur?.key !== key;
  if (on && cur && !(await ask({ title: 'Заменить закреплённое?', text: 'вверху останется новое сообщение.', yes: 'Заменить', no: 'Оставить', danger: false }))) return;
  try {
    setPin((await send('pin', 'POST', { key, on, ...(on && cur ? { swap: true } : {}) })).pin);
    toast(on ? '📌 Закреплено у вас обоих' : 'Откреплено');
  } catch (e) {
    // Другий якраз закріпив своє — показати його, а не затерти мовчки
    if (e?.code === 'pinned') { await refreshFeed(); toast('Вверху уже другое сообщение'); return; }
    toast(e?.status === 404 ? 'Это сообщение не закрепить' : 'Не получилось — нет связи');
  }
}

function draw() {
  if (!box) return;
  const pin = pinned();
  const sig = pin ? JSON.stringify([pin.key, pin.mine, pinLabel(pin), DATA.side]) : '';
  if (sig === shown) return;
  shown = sig;
  box.hidden = !pin;
  if (!pin) { box.replaceChildren(); return; }
  const she = pin.mine ? DATA.side === 'vona' : who().partner === 'она';
  const by = pin.mine ? `Ты закрепил${she ? 'а' : ''}` : `${cap(who().partner)} закрепил${she ? 'а' : ''}`;
  const bar = h('button', { type: 'button', class: 'pinbar-btn', 'aria-label': `Закреплено: ${pinLabel(pin)}. Тап — к сообщению, удержание — открепить`, onclick: () => toPinned(pin) },
    h('span', { class: 'pinbar-ico', 'aria-hidden': 'true' }, '📌'),
    h('span', { class: 'pinbar-body' }, h('small', {}, by), h('span', { class: 'pinbar-text' }, pinLabel(pin))));
  holdMenu(bar, () => [['📌 Открепить', () => togglePin(pin.key)]], 'Закреплённое');
  box.replaceChildren(bar);
}

export function pinBar() {
  box = h('div', { class: 'pinbar', hidden: true });
  shown = null;
  draw();
  return box;
}
document.addEventListener('radovalka:fresh', draw);
document.addEventListener('radovalka:pin', draw);
