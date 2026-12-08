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
  ['pain', '😣 Боль'], ['head', '🤕 Голова'], ['tired', '😴 Усталость'], ['tears', '😢 Хочется плакать'], ['angry', '😤 Всё бесит'],
  ['sweet', '🍫 Хочу сладкого'], ['swell', '💧 Отёки'], ['energy', '⚡ Энергия'], ['love', '🔥 Хочется ласки'],
];
const SYM_KEYS = new Set(SYMPTOMS.map(([k]) => k));
const clampInt = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt; };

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
  out.periods = merge((Array.isArray(raw.periods) ? raw.periods : [])
    .filter((p) => p && ISO.test(p.s) && (p.e == null || (ISO.test(p.e) && p.e >= p.s)))
    .map((p) => ({ s: p.s, e: p.e ?? null, by: p.by === 'vin' ? 'vin' : 'vona' })));
  for (const [d, v] of Object.entries(raw.days || {})) {
    if (!ISO.test(d) || !v) continue;
    const sym = (Array.isArray(v.sym) ? v.sym : []).filter((k) => SYM_KEYS.has(k));
    const note = String(v.note || '').slice(0, 200);
    if (sym.length || note) out.days[d] = { sym, note, by: v.by === 'vin' ? 'vin' : 'vona' };
  }
  return out;
}

// Злити ті, що перекриваються чи йдуть впритул; «ще йдуть» (e = null) лишається лише в останніх
function merge(list) {
  const sorted = [...list].sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0));
  const out = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    const lastEnd = last && (last.e ?? addDays(last.s, 9));
    if (last && p.s <= addDays(lastEnd, 1)) {
      if (last.e != null) last.e = p.e == null ? null : (p.e > last.e ? p.e : last.e);
    } else out.push({ ...p });
  }
  for (let i = 0; i < out.length - 1; i += 1) if (out[i].e == null) out[i].e = addDays(out[i].s, 4);
  return out;
}

const mean = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

// Середні: цикл — між початками (останні 6, лише 18–45 днів), місячні — закінчені (1–10 днів); ручні з налаштувань — понад усе
export function averages(state) {
  const ps = state.periods;
  const gaps = [];
  for (let i = 1; i < ps.length; i += 1) gaps.push(between(ps[i - 1].s, ps[i].s));
  const okGaps = gaps.slice(-6).filter((g) => g >= 18 && g <= 45);
  const lens = ps.filter((p) => p.e).map((p) => between(p.s, p.e) + 1).slice(-6).filter((n) => n >= 1 && n <= 10);
  const autoCycle = okGaps.length ? mean(okGaps) : 28;
  const autoLen = lens.length ? mean(lens) : 5;
  return { cycle: state.set.cycle || autoCycle, len: state.set.period || autoLen, autoCycle, autoLen, known: okGaps.length };
}

// Модель на «сьогодні»: фактичні кінці, прогноз наступних, затримка, день циклу, фаза
export function model(state, now = todayIso()) {
  const { cycle, len, autoCycle, autoLen, known } = averages(state);
  const pms = state.set.pms;
  // Ще йдуть: до сьогодні (не довше 10 днів); минув звичний строк — вважаємо, що скінчились
  const periods = state.periods.map((p) => {
    if (p.e) return { ...p, end: p.e, fcEnd: null };
    const auto = addDays(p.s, len - 1);
    if (auto <= now) return { ...p, end: auto, fcEnd: null, open: true };
    const end = now < p.s ? p.s : (now > addDays(p.s, 9) ? addDays(p.s, 9) : now);
    return { ...p, end, fcEnd: auto > end ? auto : null, open: true };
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

// Зміни (повертають новий стан): обидві половини пишуть через них — так 409 легко повторити поверх свіжого
export function markStart(state, d, by) {
  const s = normalize(state);
  if (s.periods.some((p) => d >= p.s && d <= (p.e ?? addDays(p.s, 9)))) return s;
  // Попередні «ще йдуть» — закриваємо звичною тривалістю
  const len = averages(s).len;
  for (const p of s.periods) if (p.e == null) p.e = addDays(p.s, len - 1) < d ? addDays(p.s, len - 1) : addDays(d, -1);
  s.periods.push({ s: d, e: null, by });
  s.periods = merge(s.periods);
  return s;
}

export function markEnd(state, d) {
  const s = normalize(state);
  const p = [...s.periods].reverse().find((x) => x.s <= d && x.e == null);
  if (p) p.e = d;
  return s;
}

// Тап по дню: місячні цього дня є / нема (майбутні дні не відмічаються)
export function toggleDay(state, d, on, by, now = todayIso()) {
  let s = normalize(state);
  if (d > now) return s;
  const i = s.periods.findIndex((p) => d >= p.s && d <= (p.e ?? (addDays(p.s, 9) < now ? addDays(p.s, 9) : now)));
  if (on) {
    if (i >= 0) return s;
    s.periods.push({ s: d, e: d, by });
    s.periods = merge(s.periods);
    return s;
  }
  if (i < 0) return s;
  const p = s.periods[i];
  const end = p.e ?? now;
  if (d === p.s && d === end) s.periods.splice(i, 1);
  else if (d === p.s) p.s = addDays(d, 1);
  else if (d === end) p.e = addDays(d, -1);
  else {
    s.periods.splice(i + 1, 0, { s: addDays(d, 1), e: p.e, by: p.by });
    p.e = addDays(d, -1);
  }
  s = normalize(s);
  return s;
}

export function setDay(state, d, { sym, note }, by) {
  const s = normalize(state);
  s.days[d] = { sym, note, by };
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
    s: p.s, e: p.end, days: between(p.s, p.end) + 1, open: p.e == null && p.end >= m.now,
    cycle: m.periods[i + 1] ? between(p.s, m.periods[i + 1].s) : null,
  })).reverse();
}
