// «🌸 Цикл»: фази за відміченими місячними — без DOM (перевіряється в node). Дати — рядки 'YYYY-MM-DD' за місцевим часом
const DAY = 864e5;
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
// Скільки днів від a до b (b − a)
export const between = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
export const todayIso = () => iso(new Date());
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULTS = { cycle: 0, period: 0, pms: 6, soothe: true, tease: true, hints: true };
export const SYMPTOMS = [
  ['pain', 'Боль'], ['cramps', 'Спазмы'], ['head', 'Голова'], ['swell', 'Отёки'], ['tired', 'Усталость'], ['sleep', 'Не спится'],
  ['energy', 'Энергия'], ['tears', 'Хочется плакать'], ['angry', 'Всё бесит'], ['happy', 'Всё хорошо'],
  ['sweet', 'Хочу сладкого'], ['love', 'Хочется ласки'], ['sex', 'Хочется секса'], ['belt', 'Хочется ремня'],
];
const SYM_KEYS = new Set(SYMPTOMS.map(([k]) => k));
const clampInt = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt; };

// Версія формату: сервер не приймає запис від старих телефонів, бо їхній normalize викинув би нові поля за всі дні
export const SCHEMA = 3;

export const emptyCycle = () => ({ v: 1, periods: [], days: {}, set: { ...DEFAULTS } });

// Те, що прийшло з сервера (або зіпсоване), — до відомого вигляду; місячні — за порядком, без перекриттів
export function normalize(raw) {
  const out = emptyCycle();
  if (!raw || typeof raw !== 'object') return out;
  const s = raw.set || {};
  out.set = {
    cycle: s.cycle ? clampInt(s.cycle, 20, 45, 0) : 0,
    period: s.period ? clampInt(s.period, 2, 10, 0) : 0,
    pms: clampInt(s.pms, 2, 10, DEFAULTS.pms),
    soothe: s.soothe !== false, tease: s.tease !== false, hints: s.hints !== false,
  };
  // e — останній відмічений день; open — «ще йдуть» (не натиснули «Закончились»)
  out.periods = merge((Array.isArray(raw.periods) ? raw.periods : [])
    .filter((p) => p && ISO.test(p.s) && (p.e == null || (ISO.test(p.e) && p.e >= p.s)))
    .map((p) => ({ s: p.s, e: p.e ?? p.s, open: p.e == null || p.open === true, by: p.by === 'vin' ? 'vin' : 'vona' })));
  for (const [d, v] of Object.entries(raw.days || {})) {
    if (!ISO.test(d) || !v) continue;
    const sym = (Array.isArray(v.sym) ? v.sym : []).filter((k) => SYM_KEYS.has(k));
    const note = String(v.note || '').slice(0, 200);
    // flow — обильність місячних цього дня: 1 слабкі, 2 середні, 3 рясні
    const flow = [1, 2, 3].includes(v.flow) ? v.flow : 0;
    // own — «скрыть от него / от неё»: самопочуття й замітка дня лежать в особистому записі сторони (splitOwn)
    if (sym.length || note || flow) out.days[d] = { sym, note, ...(flow ? { flow } : {}), by: v.by === 'vin' ? 'vin' : 'vona', ...(v.own === true ? { own: true } : {}) };
  }
  return out;
}

// Злити ті, що перекриваються чи йдуть впритул (за відміченими днями); «ще йдуть» — лише останні
function merge(list) {
  const sorted = [...list].sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0));
  const out = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last && p.s <= addDays(last.e, 1)) {
      if (p.e > last.e) { last.e = p.e; last.open = p.open; }
    } else out.push({ ...p });
  }
  for (let i = 0; i < out.length - 1; i += 1) out[i].open = false;
  return out;
}

// Кінець місячних — одне правило для розрахунку й відміток: закриті — як відмічено; «ще йдуть» — щонайменше до
// відміченого дня й до сьогодні, поки не минула звична тривалість (далі вважаємо, що скінчились)
export function endOf(p, len, now) {
  if (!p.open) return p.e;
  const auto = addDays(p.s, len - 1);
  const upTo = auto < now ? auto : (now > p.s ? now : p.s);
  return p.e > upTo ? p.e : upTo;
}
// Відмітка за кілька днів після кінця — це ті самі місячні (тривають довше звичного), а не нові
const STRETCH = 3;

const mean = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

// Середні: цикл — між початками (останні 6, лише 18–45 днів), місячні — закінчені (1–10 днів); ручні з налаштувань — понад усе
export function averages(state) {
  const ps = state.periods;
  const gaps = [];
  for (let i = 1; i < ps.length; i += 1) gaps.push(between(ps[i - 1].s, ps[i].s));
  const okGaps = gaps.slice(-6).filter((g) => g >= 18 && g <= 45);
  const lens = ps.filter((p) => !p.open).map((p) => between(p.s, p.e) + 1).slice(-6).filter((n) => n >= 1 && n <= 10);
  const autoCycle = okGaps.length ? mean(okGaps) : 28;
  const autoLen = lens.length ? mean(lens) : 5;
  return { cycle: state.set.cycle || autoCycle, len: state.set.period || autoLen, autoCycle, autoLen, known: okGaps.length };
}

// Модель на «сьогодні»: фактичні кінці, прогноз наступних, затримка, день циклу, фаза
export function model(state, now = todayIso()) {
  const { cycle, len, autoCycle, autoLen, known } = averages(state);
  const pms = state.set.pms;
  // Ще йдуть: відмічене — суцільно, решта звичної тривалості — прогнозом
  const periods = state.periods.map((p) => {
    const end = endOf(p, len, now);
    const auto = addDays(p.s, len - 1);
    return { ...p, end, fcEnd: p.open && auto > end ? auto : null };
  });
  const last = periods.filter((p) => p.s <= now).pop() || null;
  let next = null;
  let late = 0;
  if (last) {
    next = addDays(last.s, cycle);
    if (next <= now && !(last.s <= now && now <= last.end)) {
      late = between(next, now);
      next = addDays(now, 1);
    }
    if (next <= last.end) next = addDays(last.end, 1);
  }
  const m = { periods, cycle, len, pms, autoCycle, autoLen, known, last, next, late, now };
  m.day = last ? between(last.s, now) + 1 : 0;
  m.phase = !last ? 'none' : late > 0 ? 'late' : ({ fc: 'per', '': 'calm' }[kindOf(m, now)] ?? kindOf(m, now));
  m.toNext = next ? between(now, next) : null;
  m.toPms = next ? between(now, addDays(next, -pms)) : null;
  return m;
}

// Прогнозні початки після останніх: next, next + цикл, … (на рік уперед вистачить)
function forecastStarts(m) {
  if (!m.next) return [];
  const out = [];
  for (let k = 0; k < 14; k += 1) out.push(addDays(m.next, k * m.cycle));
  return out;
}

// Що за день: per — місячні (відмічені), fc — прогноз місячних, ovu — овуляція, fert — плодні, pms — ПМС, '' — звичайний
export function kindOf(m, d) {
  for (const p of m.periods) {
    if (d >= p.s && d <= p.end) return 'per';
    if (p.fcEnd && d > p.end && d <= p.fcEnd) return 'fc';
  }
  const first = m.periods[0];
  if (!first || d < first.s) return '';
  // Наступний початок після d: відмічений, а за останніми — прогнозний
  let nextStart = m.periods.find((p) => p.s > d)?.s || null;
  if (!nextStart) {
    for (const f of forecastStarts(m)) {
      if (d >= f && d <= addDays(f, m.len - 1)) return d > m.now ? 'fc' : '';
      if (f > d) { nextStart = f; break; }
    }
  }
  if (!nextStart) return '';
  const ovu = addDays(nextStart, -14);
  if (d === ovu) return 'ovu';
  if (d >= addDays(ovu, -5) && d <= addDays(ovu, 1)) return 'fert';
  if (d >= addDays(nextStart, -m.pms) && d < nextStart) return 'pms';
  return '';
}

// Шанс завагітніти в плодний день — за відстанню до овуляції: lo, mid, hi; для інших днів ''
const CHANCE = { '-5': 'lo', '-4': 'mid', '-3': 'mid', '-2': 'hi', '-1': 'hi', 0: 'hi', 1: 'lo' };
export function chanceOf(m, d) {
  const k = kindOf(m, d);
  if (k !== 'fert' && k !== 'ovu') return '';
  const next = m.periods.find((p) => p.s > d)?.s || forecastStarts(m).find((f) => f > d);
  return next ? CHANCE[between(addDays(next, -14), d)] || '' : '';
}
export const CHANCE_WORD = { lo: 'низкий', mid: 'средний', hi: 'высокий' };

// Зміни (повертають новий стан): обидві половини пишуть через них — так 409 легко повторити поверх свіжого
// Місячні, до яких належить день d (разом із «ще йдуть» до звичної тривалості), або ті, що він продовжує (STRETCH)
function around(s, d, now) {
  const len = averages(s).len;
  const i = s.periods.findIndex((p) => d >= p.s && d <= endOf(p, len, now));
  if (i >= 0) return { i, inside: true, len };
  const j = s.periods.findIndex((p) => d > endOf(p, len, now) && d <= addDays(endOf(p, len, now), STRETCH)
    && !s.periods.some((q) => q.s > p.s && q.s <= d));
  return { i: j, inside: false, len };
}

// «Начались сегодня» (d): уже йдуть — нічого; кілька днів після кінця — ті самі тривають; інакше — нові, попередні закриваються
export function markStart(state, d, by, now = d) {
  const s = normalize(state);
  const { i, inside, len } = around(s, d, now);
  if (inside) return s;
  if (i >= 0) { const p = s.periods[i]; p.e = d; p.open = true; return s; }
  for (const p of s.periods) if (p.open) { p.e = endOf(p, len, d < now ? d : now); p.open = false; }
  s.periods.push({ s: d, e: d, open: true, by });
  s.periods = merge(s.periods);
  return s;
}

export function markEnd(state, d) {
  const s = normalize(state);
  const p = [...s.periods].reverse().find((x) => x.s <= d && x.open);
  if (p) { p.e = d > p.e ? d : p.e; p.open = false; }
  return s;
}

// Тап по дню: місячні цього дня є / нема (майбутні дні не відмічаються)
export function toggleDay(state, d, on, by, now = todayIso()) {
  const s = normalize(state);
  if (d > now) return s;
  const { i, inside, len } = around(s, d, now);
  if (on) {
    if (inside) return s;
    if (i >= 0) { s.periods[i].e = d; return normalize(s); }
    s.periods.push({ s: d, e: d, open: false, by });
    return normalize(s);
  }
  if (!inside) return s;
  const p = s.periods[i];
  const end = endOf(p, len, now);
  if (d === p.s && d === end) s.periods.splice(i, 1);
  else if (d === p.s) { p.s = addDays(d, 1); if (p.e < p.s) p.e = p.s; }
  else if (d === end) { p.e = addDays(d, -1); p.open = false; }
  else {
    s.periods.splice(i + 1, 0, { s: addDays(d, 1), e: end, open: p.open, by: p.by });
    p.e = addDays(d, -1);
    p.open = false;
  }
  return normalize(s);
}

// Відмітки тапом по дню (лише минулі й сьогодні). Що можна зробити з днем d:
// start — нові місячні з цього дня; from — ці почались цього дня (зсув початку); end — закінчились цього дня; drop — прибрати ці
const MAX_LEN = 10;
const SHIFT = 7;
export function marksFor(state, d, now = todayIso()) {
  const s = normalize(state);
  if (d > now) return { acts: [], i: -1, p: null };
  const len = averages(s).len;
  const ps = s.periods;
  const i = ps.findIndex((p) => d >= p.s && d <= endOf(p, len, now));
  if (i >= 0) {
    const p = { ...ps[i], end: endOf(ps[i], len, now) };
    const acts = [];
    if (d !== p.end || p.open) acts.push('end');
    if (d !== p.s) acts.push('from');
    acts.push('drop');
    return { acts, i, p, len };
  }
  // Кілька днів після кінця (до 10 від початку, нових не було) — ті самі тривали довше
  const prev = ps.filter((p) => p.s < d).pop();
  if (prev && between(prev.s, d) < MAX_LEN) return { acts: ['end'], i: ps.indexOf(prev), p: { ...prev, end: endOf(prev, len, now) }, len };
  // За тиждень до відмічених — це їхній справжній початок
  const next = ps.find((p) => p.s > d);
  if (next && between(d, next.s) <= SHIFT) return { acts: ['from'], i: ps.indexOf(next), p: { ...next, end: endOf(next, len, now) }, len };
  return { acts: ['start'], i: -1, p: null, len };
}

export function applyMark(state, d, act, by, now = todayIso()) {
  const s = normalize(state);
  const { acts, i, len } = marksFor(s, d, now);
  if (!acts.includes(act)) return s;
  const p = s.periods[i];
  if (act === 'start') {
    // Давні (є пізніші) — одразу закриті звичною тривалістю; останні — «ще йдуть», попередні закриваються
    const later = s.periods.find((x) => x.s > d);
    if (later) {
      const e = addDays(d, len - 1);
      const cap = addDays(later.s, -2);
      s.periods.push({ s: d, e: e < cap ? e : cap, open: false, by });
    } else {
      for (const x of s.periods) if (x.open) { x.e = endOf(x, len, d < now ? d : now); x.open = false; }
      s.periods.push({ s: d, e: d, open: true, by });
    }
  } else if (act === 'end') { p.e = d; p.open = false; } else if (act === 'from') {
    p.s = d;
    if (p.e < d) p.e = d;
  } else s.periods.splice(i, 1);
  return normalize(s);
}

export function setDay(state, d, { sym, note, flow = 0, own = false }, by) {
  const s = normalize(state);
  s.days[d] = { sym, note, flow, by, own };
  return normalize(s);
}

export function setSettings(state, patch) {
  const s = normalize(state);
  s.set = { ...s.set, ...patch };
  return normalize(s);
}

// Історія: місячні з довжиною й циклом до наступних (свіжі зверху)
export function history(m) {
  return m.periods.map((p, i) => ({
    s: p.s, e: p.end, days: between(p.s, p.end) + 1, open: p.open && p.end >= m.now,
    cycle: m.periods[i + 1] ? between(p.s, m.periods[i + 1].s) : null,
  })).reverse();
}

// Аналітика: останні 12 циклів (між початками; поза 18–45 — «дивні», ймовірно пропущені відмітки), закінчені місячні,
// обильність за днем місячних, самопочуття — скільки разів і в яку фазу частіше
export function stats(state, now = todayIso()) {
  const m = model(state, now);
  const ps = m.periods.filter((p) => p.s <= now);
  const cycles = [];
  for (let i = 1; i < ps.length; i += 1) {
    const len = between(ps[i - 1].s, ps[i].s);
    cycles.push({ s: ps[i - 1].s, e: addDays(ps[i].s, -1), len, odd: len < 18 || len > 45 });
  }
  const last = cycles.slice(-12);
  const ok = last.filter((c) => !c.odd).map((c) => c.len);
  const periods = ps.filter((p) => !(p.open && p.end >= now)).map((p) => ({ s: p.s, e: p.end, days: between(p.s, p.end) + 1 }))
    .filter((p) => p.days <= 10).slice(-12);
  const lens = periods.map((p) => p.days);
  const flow = [];
  for (const p of ps) {
    for (let k = 0; k < 10; k += 1) {
      const d = addDays(p.s, k);
      if (d > p.end) break;
      const f = state.days[d]?.flow;
      if (f) { flow[k] ??= { sum: 0, n: 0 }; flow[k].sum += f; flow[k].n += 1; }
    }
  }
  const flowByDay = Array.from({ length: flow.length }, (_, k) => ({ day: k + 1, avg: flow[k] ? flow[k].sum / flow[k].n : 0, n: flow[k]?.n || 0 }));
  const sym = {};
  for (const [d, v] of Object.entries(state.days)) {
    for (const k of v.sym) {
      const x = (sym[k] ??= { n: 0, per: 0, pms: 0 });
      x.n += 1;
      const kd = kindOf(m, d);
      if (kd === 'per') x.per += 1; else if (kd === 'pms') x.pms += 1;
    }
  }
  const mostly = (x) => (x.n < 3 ? '' : x.per / x.n >= 0.6 ? 'per' : x.pms / x.n >= 0.6 ? 'pms' : '');
  const symptoms = Object.entries(sym).map(([k, x]) => ({ k, ...x, mostly: mostly(x) })).sort((a, b) => b.n - a.n || (a.k < b.k ? -1 : 1));
  return {
    m, cycles: last, avgCycle: ok.length ? mean(ok) : null, minCycle: ok.length ? Math.min(...ok) : null, maxCycle: ok.length ? Math.max(...ok) : null,
    periods, avgLen: lens.length ? mean(lens) : null, minLen: lens.length ? Math.min(...lens) : null, maxLen: lens.length ? Math.max(...lens) : null,
    flowByDay, symptoms, total: ps.length, first: ps[0]?.s || null,
  };
}

// Резервна копія — звичайний JSON (вибір користувача: без шифрування), щоб пережила втрату ключа пари
export const BACKUP_APP = 'radovalka-cycle';
export const backupOf = (state, at = new Date().toISOString()) => JSON.stringify({ app: BACKUP_APP, v: 1, schema: SCHEMA, saved: at, state }, null, 1);
export function readBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || raw.app !== BACKUP_APP || !raw.state) return null;
  const state = normalize(raw.state);
  if (!state.periods.length && !Object.keys(state.days).length) return null;
  return { state, saved: ISO.test(String(raw.saved).slice(0, 10)) ? String(raw.saved).slice(0, 10) : null };
}
// Копія доливається до поточного: місячні — обʼєднання, самопочуття дня — поточне важливіше, налаштування — поточні
export const mergeBackup = (cur, inc) => normalize({ set: cur.set, periods: [...cur.periods, ...inc.periods], days: { ...inc.days, ...cur.days } });

// Особисте окремо від спільного: у спільному від схованого дня лишається тільки обильність (від неї залежить прогноз і
// підказки йому), самопочуття й замітка — в особистому записі сторони. joinOwn — назад, для екрана, аналітики й копії
export function splitOwn(state) {
  const shared = { ...state, days: {} };
  const own = {};
  for (const [d, r] of Object.entries(state.days)) {
    if (!r.own) { shared.days[d] = r; continue; }
    own[d] = { sym: r.sym, note: r.note, by: r.by, own: true };
    if (r.flow) shared.days[d] = { sym: [], note: '', flow: r.flow, by: r.by };
  }
  return { shared: normalize(shared), own: normalize({ days: own }).days };
}
export function joinOwn(shared, ownDays) {
  const days = { ...shared.days };
  for (const [d, r] of Object.entries(ownDays || {})) days[d] = { ...r, own: true, ...(days[d]?.flow ? { flow: days[d].flow } : {}) };
  return normalize({ ...shared, days });
}
