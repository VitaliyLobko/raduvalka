// Перші два запити запуску (boot і стрічка чату) — одразу, поки телефон ще вантажить решту коду (~0,4 с).
// Без import: інакше модуль чекає свої залежності й запити йдуть разом з app.js. Адреса сервера й місце
// ключа/токена — тут же, api.js бере їх звідси (той самий модуль, виконується раз).
// api.js request() забирає готову відповідь (self.radovalkaEarly), якщо ключ і токен ті самі й минуло ≤ 5 с;
// інакше — питає наново, як завжди. Посилання з ключем (#…) — не тут: ключ ще може змінитись (takeKeyFromUrl)
export const STORE = 'radovalka:key';
const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);

export const isTestKey = (k) => String(k || '').startsWith('test-');
export const apiFor = (k) => (LOCAL
  ? (isTestKey(k) ? 'http://127.0.0.1:8788' : 'http://127.0.0.1:8787')
  : (isTestKey(k) ? 'https://raduvalka-test.vitaliy-lobko.workers.dev' : 'https://raduvalka.vitaliy-lobko.workers.dev'));
export const tokenSlot = (key) => `radovalka:dtoken:${String(key || '').slice(0, 10)}`;

export const EARLY = ['boot', 'feed?berry=1&call=1&ticket=1&safe=1&tarot=4'];
let key = '';
let tok = '';
try {
  key = localStorage.getItem(STORE) || '';
  tok = key ? localStorage.getItem(tokenSlot(key)) || '' : '';
} catch { /* приватне вікно — без раннього запиту */ }
if (key && location.hash.length < 2) {
  const headers = { authorization: `Bearer ${tok || key}` };
  self.radovalkaEarly = {
    key, tok, at: Date.now(),
    res: Object.fromEntries(EARLY.map((p) => [p, fetch(`${apiFor(key)}/api/${p}`, { headers }).catch(() => null)])),
  };
}
