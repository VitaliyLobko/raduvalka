// «Цикл» → «Аналитика»: середні й розкид, довжина останніх 12 циклів (лінія з точками), тривалість місячних,
// обильність за днем, самопочуття за частотою й фазою; «Скопировать для врача» — те саме текстом. Вантажиться лише на тап
import { h, toast } from './ui.js';
import { cyIcon } from './cycleicons.js';
import { stats } from './cyclecalc.js';

const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTH_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
// Підпис під позначкою — дата початку «дд.мм»: два цикли можуть початись в одному місяці
const dd = (d) => `${Number(d.slice(8, 10))}.${d.slice(5, 7)}`;
const FLOW = ['', 'слабые', 'средние', 'обильные'];
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

// Розділ із підписом і рядком-«читанкою»: тап по позначці показує в ній подробиці (на телефоні hover нема)
function section(title, body, readout, note) {
  return h('section', { class: 'cya-sec' }, h('h3', {}, title, note ? h('small', {}, note) : null), body, readout || null);
}
const readoutEl = (text) => h('p', { class: 'cya-read', 'aria-live': 'polite' }, text);

// Довжина циклів — лінія по точках: різниця в 1–3 дні на стовпчиках від нуля непомітна, тож вісь від мінімуму до максимуму
function cycleChart(st, { span, days }) {
  const cs = st.cycles;
  const W = 340; const H = 120; const L = 24; const R = 8; const T = 8; const B = 20;
  const vals = cs.filter((c) => !c.odd).map((c) => c.len);
  const lo = Math.min(...vals, st.avgCycle) - 1;
  const hi = Math.max(...vals, st.avgCycle) + 1;
  const x = (i) => L + (cs.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (cs.length - 1));
  const y = (v) => T + ((hi - Math.max(lo, Math.min(hi, v))) * (H - T - B)) / (hi - lo);
  const read = readoutEl('');
  const show = (i) => {
    const c = cs[i];
    read.textContent = `${span(c.s, c.e)} · ${days(c.len)}${c.odd ? ' — похоже, отметка пропущена' : ''}`;
    dots.forEach((d, j) => d.classList.toggle('is-on', j === i));
  };
  const grid = [lo + 1, st.avgCycle, hi - 1].filter((v, i, a) => a.indexOf(v) === i).map((v) => svg('g', {},
    svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === st.avgCycle ? 'cya-avg' : 'cya-grid' }),
    svg('text', { x: L - 6, y: y(v) + 3.5, 'text-anchor': 'end', class: v === st.avgCycle ? 'cya-tick is-avg' : 'cya-tick' }, String(v))));
  const ok = cs.map((c, i) => [c, i]).filter(([c]) => !c.odd);
  const line = svg('path', { class: 'cya-line', d: ok.map(([, i], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(cs[i].len).toFixed(1)}`).join(' ') });
  const dots = cs.map((c, i) => svg('circle', { cx: x(i), cy: y(c.len), r: 4.5, class: c.odd ? 'cya-dot is-odd' : 'cya-dot' }));
  const labels = cs.map((c, i) => svg('text', { x: x(i), y: H - 6, 'text-anchor': 'middle', class: 'cya-tick' }, dd(c.s)));
  const hits = cs.map((c, i) => svg('rect', {
    x: x(i) - (W - L - R) / Math.max(1, cs.length - 1) / 2, y: 0, width: (W - L - R) / Math.max(1, cs.length - 1), height: H, class: 'cya-hit',
  }));
  hits.forEach((r, i) => r.addEventListener('click', () => show(i)));
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cya-svg', role: 'img', 'aria-label': `Длина последних ${cs.length} циклов: ${cs.map((c) => c.len).join(', ')} дней` },
    ...grid, line, ...dots, ...labels, ...hits);
  show(cs.length - 1);
  return section('Длина цикла', chart, read, `пунктир — в среднем ${days(st.avgCycle)}`);
}

// Стовпчики від нуля (тривалість, обильність): тап — подробиці в «читанці»
function bars(items, { max, label, text, cls = '' }) {
  const read = readoutEl('');
  const els = items.map((it, i) => h('button', {
    type: 'button', class: 'cya-bar', style: `--v:${(it.v / max).toFixed(3)}`, 'aria-label': text(it),
    onclick: () => { read.textContent = text(it); els.forEach((b, j) => b.classList.toggle('is-on', j === i)); },
  }, h('i', {}), h('small', {}, label(it))));
  read.textContent = text(items[items.length - 1]);
  els[els.length - 1]?.classList.add('is-on');
  return [h('div', { class: `cya-bars ${cls}` }, ...els), read];
}

// Текст «для врача»: даты и цифры, без слов приложения
function doctorText(st, { span, days, label }) {
  const lines = ['Менструальный цикл'];
  if (st.avgCycle) lines.push(`Средняя длина цикла: ${days(st.avgCycle)} (от ${st.minCycle} до ${st.maxCycle}, последние ${st.cycles.filter((c) => !c.odd).length})`);
  if (st.avgLen) lines.push(`Средняя длительность месячных: ${days(st.avgLen)} (от ${st.minLen} до ${st.maxLen})`);
  if (st.m.last) lines.push(`Последние месячные: ${span(st.m.last.s, st.m.last.end)}`);
  if (st.m.late > 0) lines.push(`Задержка: ${days(st.m.late)}`);
  if (st.cycles.length) lines.push('', 'Циклы (начало — длина):', ...st.cycles.map((c) => `${span(c.s, c.e)} — ${days(c.len)}`));
  if (st.flowByDay.length) lines.push('', `Обильность по дням: ${st.flowByDay.filter((f) => f.n).map((f) => `${f.day}-й — ${FLOW[Math.round(f.avg)]}`).join(', ')}`);
  if (st.symptoms.length) lines.push('', `Самочувствие (сколько раз): ${st.symptoms.slice(0, 8).map((s) => `${label(s.k).toLowerCase()} — ${s.n}`).join(', ')}`);
  return lines.join('\n');
}

export function openAnalytics(sh, state, kit) {
  const { days, label } = kit;
  const st = stats(state);
  const body = [];
  const tile = (title, value, sub) => h('div', { class: 'cya-tile' }, h('small', {}, title), h('b', {}, value), h('span', {}, sub));
  const since = st.first ? `с ${MONTH_G[Number(st.first.slice(5, 7)) - 1]} ${st.first.slice(0, 4)}` : '';
  body.push(h('div', { class: 'cya-tiles' },
    tile('Цикл', st.avgCycle ? days(st.avgCycle) : '—', st.avgCycle ? `${st.minCycle}–${st.maxCycle} дней` : 'нужно 2 месячных'),
    tile('Месячные', st.avgLen ? days(st.avgLen) : '—', st.avgLen ? `${st.minLen}–${st.maxLen} дней` : 'пока нет'),
    tile('Отмечено', String(st.total), since)));
  if (st.cycles.length >= 2 && st.avgCycle) body.push(cycleChart(st, kit));
  if (st.periods.length) {
    const max = Math.max(7, ...st.periods.map((p) => p.days));
    body.push(section('Длительность месячных', ...bars(st.periods.map((p) => ({ ...p, v: p.days })), {
      max, label: (p) => dd(p.s), text: (p) => `${kit.span(p.s, p.e)} · ${days(p.days)}`,
    })));
  }
  body.push(st.flowByDay.length
    ? section('Обильность по дням', ...bars(st.flowByDay.map((f) => ({ ...f, v: f.avg })), {
      max: 3, cls: 'is-flow', label: (f) => `${f.day}`, text: (f) => (f.n ? `${f.day}-й день: обычно ${FLOW[Math.round(f.avg)]} · отметок ${f.n}` : `${f.day}-й день: не отмечено`),
    }))
    : section('Обильность по дням', h('p', { class: 'cya-empty' }, 'Отмечай в дни месячных, слабые они или обильные, — здесь появится, в какие дни сильнее')));
  if (st.symptoms.length) {
    const top = st.symptoms.slice(0, 8);
    const max = top[0].n;
    body.push(section('Самочувствие', h('ul', { class: 'cya-sym' }, ...top.map((s) => h('li', {},
      cyIcon(s.k), h('span', { class: 'cya-sym-l' }, label(s.k), s.mostly ? h('small', {}, s.mostly === 'per' ? 'чаще в месячные' : 'чаще в ПМС') : null),
      h('i', { style: `--v:${(s.n / max).toFixed(3)}`, 'aria-hidden': 'true' }), h('b', {}, String(s.n)))))));
  } else body.push(section('Самочувствие', h('p', { class: 'cya-empty' }, 'Отмечай самочувствие в календаре — здесь будет видно, что бывает чаще и в какие дни')));
  const copy = h('button', {
    type: 'button', class: 'btn cy-mark-soft cya-copy', onclick: async () => {
      const text = doctorText(st, kit);
      try { await navigator.clipboard.writeText(text); toast('Скопировано — можно вставить в сообщение врачу'); } catch {
        if (navigator.share) navigator.share({ text }).catch(() => {}); else toast('Не получилось скопировать');
      }
    },
  }, cyIcon('letter'), h('b', {}, 'Скопировать для врача'));
  body.push(copy, h('p', { class: 'cy-fine' }, 'Цифры — по отметкам в календаре. Пропущенные месяцы считаются «странными» и в средние не входят'));
  sh.body.append(...body);
}
