// Замок: без ключа видно лише листівку з планетами й поле для посилання
import { h, sky } from './ui.js';
import { parseKey, parseSecret, setKey, getKey, isTestKey } from './api.js';
import { setSecret } from './seal.js';
import { spaceCard, flyHeart } from './space.js';

// reason: null — ключа ще нема, 'bad' — сервер його не прийняв, 'offline' — немає звʼязку,
// 'refused' — сервер відповів, але не пустив (забагато спроб, відмова): звʼязок є, допоможе спроба трохи згодом
export function showLock(reason, retry) {
  document.querySelector('.welcome')?.remove();

  const input = h('input', {
    type: 'text',
    inputmode: 'url',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'Ссылка или ключ',
    'aria-label': 'Ссылка или ключ',
  });
  const error = h('p', { class: 'lock-error', role: 'alert' }, reason === 'bad' ? 'Этот ключ не подошёл. Проверь ссылку.' : '');

  const submit = (e) => {
    e.preventDefault();
    const key = parseKey(input.value);
    if (!key) {
      error.textContent = 'Тут нет ключа. Вставь ссылку целиком.';
      input.focus();
      return;
    }
    // Тут уже є ключ іншої пари (справжня / тестова) — не затираємо ні його, ні секрет
    const old = getKey();
    if (old && isTestKey(old) !== isTestKey(key)) {
      error.textContent = 'Это ссылка другой пары — открой её в другом браузере.';
      input.focus();
      return;
    }
    setKey(key);
    setSecret(parseSecret(input.value));
    root.remove();
    retry();
  };

  const offline = reason === 'offline' || reason === 'refused';
  const { card, heart } = spaceCard({ label: 'Радовалка' });
  const root = h('div', { class: 'welcome lock', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Радовалка' },
    h('div', { class: 'welcome-card' }, card),
    h('div', { class: 'welcome-foot' },
      h('p', { class: 'welcome-hello' }, 'Радовалка'),
      offline
        ? h('p', { class: 'welcome-from' }, reason === 'refused' ? 'Сервер не пустил это устройство. Связь есть: подожди минуту и попробуй ещё раз.' : 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.')
        : h('p', { class: 'welcome-from' }, 'Радовалка открывается по личной ссылке. Нажми на ту, что тебе прислали, или вставь её сюда.'),
      offline
        ? h('button', { type: 'button', class: 'btn btn-star', onclick: () => { root.remove(); retry(); } }, 'Ещё раз')
        : h('form', { class: 'lock-form', onsubmit: submit },
          input,
          error,
          h('button', { type: 'submit', class: 'btn btn-star' }, 'Открыть'))));

  root.prepend(sky(40, 13));
  document.body.append(root);
  flyHeart(card, heart, 0.5, { delay: 300, duration: 1800 });
}
