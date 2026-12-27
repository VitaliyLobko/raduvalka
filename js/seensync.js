// «Уже видел» спільне для пристроїв половини: смайли, дзвоночок, стріла й решта, побачені на телефоні, не грають знову на компі.
// Сервер тримає doc seen:<side>; тут — злиття з localStorage (той самий mergeSeen, що у worker.js)
import { DATA } from './data.js';
import { get, send } from './api.js';

// Лише мітки з числом чи списком; ті, що скидаються в 0 (swap, call), сюди не можна — max їх не скине
const KEYS = () => [
  'radovalka:love-seen', 'radovalka:react-base', 'radovalka:bell-seen', 'radovalka:bellans-seen',
  'radovalka:arrow-seen', 'radovalka:moon-seen', 'radovalka:duo-seen',
  `radovalka:checkin-seen:${DATA.side}`, `radovalka:heart-seen:${DATA.side}`, `radovalka:wheel-seen:${DATA.side}`,
  `radovalka:berry-seen:${DATA.side}`, `radovalka:hot-seen:${DATA.side}`, `radovalka:same-seen:${DATA.side}`,
  `radovalka:duel-done:${DATA.side}`,
];

export function mergeSeen(a, b) {
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return String(Math.max(+a, +b));
  try {
    const x = JSON.parse(a);
    const y = JSON.parse(b);
    if (Array.isArray(x) && Array.isArray(y)) return JSON.stringify([...x, ...y.filter((i) => !x.includes(i))].slice(0, 500));
  } catch { /* не список */ }
  return a;
}

let sent = '';
let seenAt = 0;

// Серверне → localStorage (до того, як модулі вирішують, що показати)
export function takeSeen(map) {
  if (!map || typeof map !== 'object') return;
  try {
    for (const k of KEYS()) {
      const s = map[k];
      if (typeof s !== 'string') continue;
      const l = localStorage.getItem(k);
      localStorage.setItem(k, l == null ? s : mergeSeen(l, s));
    }
  } catch { /* приватне вікно */ }
}

function snapshot() {
  const out = {};
  try { for (const k of KEYS()) { const v = localStorage.getItem(k); if (v != null) out[k] = v; } } catch { /* приватне вікно */ }
  return JSON.stringify(out);
}

// Своє → сервер, лише коли щось змінилось
export function pushSeen({ keepalive } = {}) {
  if (!DATA.side) return;
  const now = snapshot();
  if (now === sent) return;
  sent = now;
  send('seen', 'PUT', JSON.parse(now), { keepalive }).catch(() => { sent = ''; });
}

// З pulse: інший пристрій щось бачив — дотягнути до показу нового
export async function pullSeen(at) {
  if (!at || at <= seenAt) return;
  seenAt = at;
  try { takeSeen(await get('seen')); } catch { seenAt = 0; }
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pushSeen({ keepalive: true }); });
