// Адреса сервера й де лежать ключ і токен пристрою. Ранні запити boot і стрічки робить скрипт у шапці
// index.html (self.radovalkaEarly) — там ці ж адреси повторено звичайним JS; збіг перевіряє dev/tests/rad-perf-tech.mjs
export const STORE = 'radovalka:key';
const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);

export const isTestKey = (k) => String(k || '').startsWith('test-');
export const apiFor = (k) => (LOCAL
  ? (isTestKey(k) ? 'http://127.0.0.1:8788' : 'http://127.0.0.1:8787')
  : (isTestKey(k) ? 'https://raduvalka-test.vitaliy-lobko.workers.dev' : 'https://raduvalka.vitaliy-lobko.workers.dev'));
export const tokenSlot = (key) => `radovalka:dtoken:${String(key || '').slice(0, 10)}`;
