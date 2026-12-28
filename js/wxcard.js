// Шторка погоди за тапом по градусах у шапці: зараз, попередження й порада, найближчі години, три дні, схід і захід.
// Дані — документ wx:<side> із сервера (Open-Meteo); старий документ без годин чи сходу — просто без цих блоків
import { h } from './ui.js';
import { readWx, kindOf, deg } from './realwx.js';
import { who } from './data.js';

const fin = Number.isFinite;
// Сервер рахує вітер у км/год; у нас звикли до м/с
const ms = (kmh) => Math.round(kmh / 3.6);
// Час міста (Open-Meteo віддає місцевий час без зсуву): «2026-12-25T07:45». Без зсуву — час телефона
function cityNow(w) {
  if (fin(w.off)) return new Date(Date.now() + w.off * 1000).toISOString().slice(0, 16);
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
}
const wet = (code) => ['rain', 'snow'].includes(kindOf(code)[3]);
const icon = (code, day) => kindOf(code)[day === false ? 1 : 0];

const WARN = {
  ice: ['🧊', 'Гололёд — ступай осторожно'],
  thunder: ['⛈️', 'В ближайшие часы гроза'],
  downpour: ['🌧️', 'Скоро сильный дождь'],
  snowfall: ['🌨️', 'Скоро сильный снегопад'],
  wind: ['🌬️', 'Сильный ветер, порывы больше 18 м/с'],
  cold: ['🥶', 'Резко похолодает — на 8° и больше'],
};

// Найближчі години: «Сейчас» з поточних даних, далі — погодинний прогноз після поточної години
function hoursOf(w, now) {
  const later = (w.hours || []).filter((x) => x.time?.slice(0, 13) > now.slice(0, 13) && fin(x.t) && fin(x.code)).slice(0, 7);
  if (!later.length) return [];
  const cur = (w.hours || []).find((x) => x.time?.slice(0, 13) === now.slice(0, 13));
  return [{ label: 'Сейчас', t: w.t, code: w.code, day: w.day, pop: cur?.pop ?? null, mm: w.mm }, ...later.map((x) => ({ ...x, label: x.time.slice(11, 13) }))];
}

// Порада на найближчі години: парасолька чи сніг (з котрої години), мороз за відчуттям, вітер, спека. Не більше двох.
// them — погода другого: { gen: 'него', dat: 'ему' } — порада «напомни ему», а не «возьми»
function adviceOf(w, hours, them = null) {
  const out = [];
  const kind = kindOf(w.code)[3];
  const at = them ? ` у ${them.gen}` : '';
  const umbrella = them ? `напомни ${them.dat} про зонт` : 'возьми зонт';
  if (kind === 'rain') out.push(['☂️', `Сейчас${at} идёт дождь — ${umbrella}`]);
  else if (kind === 'snow') out.push(['❄️', them ? `Сейчас у ${them.gen} идёт снег` : 'Сейчас идёт снег — обувь не скользкую']);
  else {
    const next = hours.slice(1).find((x) => wet(x.code) && (x.pop == null || x.pop >= 50));
    if (next) out.push(kindOf(next.code)[3] === 'snow' ? ['❄️', `С ${next.label}:00${at} снег`] : ['☂️', `С ${next.label}:00${at} дождь — ${umbrella}`]);
    else if (hours.length > 1) out.push(['🌂', `До ${hours[hours.length - 1].label}:00${at} без осадков`]);
  }
  const feels = fin(w.feels) ? w.feels : w.t;
  if (feels <= -10) out.push(['🧣', `Ощущается как ${deg(feels)} — ${them ? 'пусть оденется теплее' : 'шарф и перчатки'}`]);
  else if (fin(w.gust) && w.gust >= 50) out.push(['🌬️', `Порывы ветра до ${ms(w.gust)} м/с`]);
  else if (w.t >= 28) out.push(['🥤', them ? `Жарко — напомни ${them.dat} пить воду` : 'Жарко — не забывай пить воду']);
  return out.slice(0, 2);
}

// Довжина дня «8 ч 01 мин» і скільки додалося від сьогодні до завтра
const minutes = (s) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : NaN);
function sunOf(today, tomorrow) {
  if (!today?.rise || !today?.set) return null;
  const len = minutes(today.set) - minutes(today.rise);
  const next = tomorrow?.rise && tomorrow?.set ? minutes(tomorrow.set) - minutes(tomorrow.rise) : NaN;
  const diff = fin(next) ? next - len : 0;
  const dur = `${Math.floor(len / 60)} ч ${String(len % 60).padStart(2, '0')} мин`;
  return h('p', { class: 'wxc-sun' },
    h('span', { title: 'Восход' }, `🌅 ${today.rise}`), h('span', { title: 'Закат' }, `🌇 ${today.set}`),
    h('span', { title: diff ? `Световой день; завтра ${diff > 0 ? 'длиннее' : 'короче'} на ${Math.abs(diff)} мин` : 'Световой день' },
      `☀️ ${dur}`, diff ? h('small', {}, ` ${diff > 0 ? '↑' : '↓'}${Math.abs(diff)}`) : null));
}

// Колір температури для смужки днів: мороз — блакитний, тепло — помаранчевий
const tint = (t) => `hsl(${Math.round(Math.max(20, Math.min(215, 175 - t * 6)))} 80% 62%)`;
const DAY_WORD = ['Сегодня', 'Завтра'];
function daysOf(w, now) {
  const today = now.slice(0, 10);
  const days = (w.days || []).filter((d) => d.date >= today && fin(d.code) && fin(d.hi) && fin(d.lo)).slice(0, 3);
  if (!days.length) return null;
  const lo = Math.min(...days.map((d) => d.lo));
  const span = Math.max(1, Math.max(...days.map((d) => d.hi)) - lo);
  const rows = days.map((d) => {
    const n = Math.round((Date.parse(d.date) - Date.parse(today)) / 864e5);
    const name = DAY_WORD[n] || new Intl.DateTimeFormat('ru', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d.date}T12:00Z`));
    const pop = wet(d.code) && d.pop >= 20 ? `${d.pop}%` : '';
    const bar = h('i', { class: 'wxc-bar' });
    bar.style.cssText = `left:${((d.lo - lo) / span) * 100}%;right:${100 - ((d.hi - lo) / span) * 100}%;background:linear-gradient(90deg,${tint(d.lo)},${tint(d.hi)})`;
    return h('li', { class: 'wxc-day', 'aria-label': `${name}: ${kindOf(d.code)[2]}, от ${deg(d.lo)} до ${deg(d.hi)}${pop ? `, вероятность осадков ${pop}` : ''}` },
      h('span', { class: 'wxc-dname' }, name[0].toUpperCase() + name.slice(1)),
      h('span', { class: 'wxc-dic', title: kindOf(d.code)[2] }, icon(d.code)),
      h('span', { class: 'wxc-pop' }, pop),
      h('span', { class: 'wxc-lo' }, deg(d.lo)),
      h('span', { class: 'wxc-track', 'aria-hidden': 'true' }, bar),
      h('span', { class: 'wxc-hi' }, deg(d.hi)));
  });
  return h('ul', { class: 'wxc-days' }, ...rows);
}

// Вміст шторки для однієї погоди: своєї (two = false) чи другого
function bodyOf(w, them) {
  const now = cityNow(w);
  const [, , word] = kindOf(w.code);
  const hours = hoursOf(w, now);
  const today = (w.days || []).find((d) => d.date === now.slice(0, 10));
  const tomorrow = (w.days || []).find((d) => d.date > now.slice(0, 10));
  const feels = fin(w.feels) && Math.round(w.feels) !== Math.round(w.t) ? `ощущается как ${deg(w.feels)}` : '';
  const facts = [
    fin(w.wind) ? `💨 ${ms(w.wind)} м/с${fin(w.gust) && ms(w.gust) > ms(w.wind) ? `, порывы ${ms(w.gust)}` : ''}` : null,
    fin(w.hum) ? `💧 ${w.hum}%` : null,
  ].filter(Boolean);
  const warn = WARN[w.warn];
  const tips = adviceOf(w, hours, them);
  return [
    h('div', { class: 'wxc-head' },
      h('span', { class: 'wxc-ic', 'aria-hidden': 'true' }, icon(w.code, w.day)),
      h('div', { class: 'wxc-now' },
        h('p', { class: 'wxc-temp' }, deg(w.t), h('span', { class: 'wxc-word' }, word)),
        h('p', { class: 'wxc-sub' }, [them ? `У ${them.gen}${w.name ? `: ${w.name}` : ''}` : w.name || 'У тебя', feels].filter(Boolean).join(' · ')))),
    facts.length ? h('p', { class: 'wxc-facts' }, ...facts.map((f) => h('span', {}, f))) : null,
    warn ? h('p', { class: 'wxc-warn', role: 'note' }, h('span', { 'aria-hidden': 'true' }, warn[0]), warn[1]) : null,
    tips.length ? h('ul', { class: 'wxc-tips' }, ...tips.map(([ic, t]) => h('li', {}, h('span', { 'aria-hidden': 'true' }, ic), t))) : null,
    hours.length ? h('ol', { class: 'wxc-hours', 'aria-label': 'Ближайшие часы' }, ...hours.map((x) => h('li', { class: x.label === 'Сейчас' ? 'is-now' : '' },
      h('span', { class: 'wxc-hl' }, x.label),
      h('span', { class: 'wxc-hic', title: kindOf(x.code)[2] }, icon(x.code, x.day)),
      h('b', {}, deg(x.t)),
      h('span', { class: 'wxc-pop' }, wet(x.code) && x.pop >= 20 ? `${x.pop}%` : '')))) : null,
    daysOf(w, now),
    sunOf(today, tomorrow),
    h('p', { class: 'wxc-credit' }, `Обновлено в ${new Date(w.at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })} · Погода — `,
      h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com')),
  ];
}

// Відмінки другого: «у него» / «напомни ему»
const THEM = { 'он': { gen: 'него', dat: 'ему' }, 'она': { gen: 'неё', dat: 'ей' } };

// geo — рядок про магнітну бурю, якщо вона зараз є
export function openWxCard(geo = '') {
  document.querySelector('.sheet-wx')?.remove();
  document.querySelector('.backdrop-wx')?.remove();
  const mine = readWx();
  const theirs = readWx(true);
  if (!mine && !theirs) return;
  const them = THEM[who()?.partner] || THEM['он'];
  const inner = h('div', { class: 'sheet-inner' });
  // Перемикач — лише коли відома погода другого (вимкнув її в «Оформлении» — перемикача нема)
  const tabs = theirs && mine ? [false, true].map((two) => h('button', {
    type: 'button', role: 'tab', class: 'wxc-tab', onclick: () => show(two),
  }, two ? `У ${them.gen}` : 'У меня')) : [];
  const seg = tabs.length ? h('div', { class: 'wxc-seg', role: 'tablist', 'aria-label': 'Чья погода' }, ...tabs) : null;
  function show(two) {
    tabs.forEach((t, i) => { t.setAttribute('aria-selected', String(!!i === two)); t.classList.toggle('is-on', !!i === two); });
    const [top, ...rest] = bodyOf(two ? theirs : mine, two ? them : null);
    inner.replaceChildren(...[seg, top, geo ? h('p', { class: 'wxc-warn is-geo', role: 'note' }, h('span', { 'aria-hidden': 'true' }, '🧲'), geo) : null, ...rest].filter(Boolean));
  }
  show(!mine);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const backdrop = h('div', { class: 'backdrop backdrop-wx', onclick: () => close() });
  const el = h('div', { class: 'sheet sheet-wx', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Погода' },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕'),
    inner);
  function close() {
    el.remove();
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
  }
  document.body.append(backdrop, el);
  document.addEventListener('keydown', onKey);
}
