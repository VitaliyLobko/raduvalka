// Нарядна ялинка для обкладинки «Наш <рік>»: гілки з хвоєю, гірлянда, кулі, зірка, подарунки й сніг. Рухи — у css/app.css (.ny-tree)
import { h } from './ui.js';

// Яруси згори вниз: [верх, низ, пів ширини]
const TIERS = [[34, 82, 32], [58, 118, 48], [88, 158, 65], [122, 202, 82]];
const f = (n) => n.toFixed(1);
const COLORS = ['#FF5A5F', '#FFD166', '#6EC6FF', '#FF8AD0', '#B7F58C'];

// Свій генератор: ялинка щоразу та сама
function seeded(s) {
  let a = s;
  return () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
}

function tier([top, low, half], rnd) {
  const n = 7;
  const edge = (k) => ({ x: 100 - half + (2 * half * k) / n, y: low - 9 * ((2 * k) / n - 1) ** 2 });
  let d = `M100 ${top} Q${f(100 - half * 0.32)} ${f(low - 22)} ${f(100 - half)} ${f(edge(0).y)}`;
  for (let k = 0; k < n; k += 1) {
    const a = edge(k);
    const b = edge(k + 1);
    d += ` Q${f((a.x + b.x) / 2)} ${f(Math.max(a.y, b.y) + 11)} ${f(b.x)} ${f(b.y)}`;
  }
  d += ` Q${f(100 + half * 0.32)} ${f(low - 22)} 100 ${top}Z`;
  // Хвоя: короткі штрихи від стовбура вниз і вбік; світліші — ближче до світла (ліворуч угорі)
  const needles = ['', ''];
  for (let i = 0; i < 150; i += 1) {
    const t = 0.12 + 0.86 * Math.sqrt(rnd());
    const w = half * t ** 1.35;
    const u = rnd() * 2 - 1;
    const x = 100 + u * w;
    const y = top + (low - top) * t - 7 * Math.abs(u);
    needles[rnd() < 0.62 - u * 0.3 ? 1 : 0] += `M${f(x)} ${f(y)}l${f(u * 7 + rnd() * 2 - 1)} ${f(4 + rnd() * 4)}`;
  }
  return `<path class="nt-shade" d="${d}" transform="translate(0 4)"/><path fill="url(#nt-g)" d="${d}"/>`
    + `<path class="nt-dark" d="${needles[0]}"/><path class="nt-light" d="${needles[1]}"/>`;
}

// Гірлянда лежить дугою по ярусу: дріт і вогники, що мигають трьома чергами
function garland(y, half, sag, from) {
  const at = (t) => ({ x: 100 - half + 2 * half * t, y: y + sag * 4 * t * (1 - t) + 7 * (0.5 - t) });
  const p = at(0);
  const q = at(1);
  const n = Math.round(half / 6.5);
  let out = `<path class="nt-wire" d="M${f(p.x)} ${f(p.y)}Q100 ${f(y + sag * 2)} ${f(q.x)} ${f(q.y)}"/>`;
  for (let i = 0; i <= n; i += 1) {
    const { x, y: yy } = at(i / n);
    const c = COLORS[(i + from) % COLORS.length];
    out += `<g class="nt-bulb is-${(i + from) % 3}" fill="${c}"><circle cx="${f(x)}" cy="${f(yy + 2)}" r="6" opacity=".28"/><circle cx="${f(x)}" cy="${f(yy + 2)}" r="2.5"/><circle cx="${f(x - 0.7)}" cy="${f(yy + 1.2)}" r=".9" fill="#fff"/></g>`;
  }
  return out;
}

const ball = (x, y, r, g) => `<path class="nt-wire" d="M${x} ${y - r - 4}v4"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#nt-${g})"/>`
  + `<rect x="${x - 1.5}" y="${y - r - 1.6}" width="3" height="2.4" rx=".8" fill="#F3CD85"/><ellipse cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.4)}" rx="${f(r * 0.28)}" ry="${f(r * 0.18)}" fill="#fff" opacity=".85"/>`;

const gift = (x, y, w, t, c, lid, r) => `<g><rect x="${x}" y="${y}" width="${w}" height="${t}" rx="2" fill="${c}"/><rect x="${x - 1.5}" y="${y - 4}" width="${w + 3}" height="6" rx="1.8" fill="${lid}"/>`
  + `<rect x="${x + w / 2 - 2}" y="${y - 4}" width="4" height="${t + 4}" fill="${r}"/><path d="M${x + w / 2} ${y - 4}c-9 -1 -10 -9 -5 -9 3 0 5 5 5 9 0 -4 2 -9 5 -9 5 0 4 8 -5 9Z" fill="none" stroke="${r}" stroke-width="2.2"/></g>`;

const grad = (id, a, b, c) => `<radialGradient id="nt-${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
const star = (R, r) => Array.from({ length: 10 }, (_, i) => {
  const a = (Math.PI * i) / 5 - Math.PI / 2;
  const q = i % 2 ? r : R;
  return `${i ? 'L' : 'M'}${f(100 + Math.cos(a) * q)} ${f(28 + Math.sin(a) * q)}`;
}).join('') + 'Z';

function svg() {
  const rnd = seeded(2026);
  const rays = Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45} 100 28)" d="M98.8 14L100 ${i % 2 ? 3 : -4}L101.2 14Z"/>`).join('');
  return `<svg viewBox="0 0 200 244" aria-hidden="true"><defs>
<linearGradient id="nt-g" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#3FA66B"/><stop offset=".55" stop-color="#1F7A4C"/><stop offset="1" stop-color="#0E4A33"/></linearGradient>
<linearGradient id="nt-t" x1="0" x2="1"><stop offset="0" stop-color="#8A5A36"/><stop offset="1" stop-color="#4E2E1B"/></linearGradient>
<radialGradient id="nt-glow"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".9"/><stop offset=".4" stop-color="#FFD166" stop-opacity=".3"/><stop offset="1" stop-color="#FFD166" stop-opacity="0"/></radialGradient>
<radialGradient id="nt-floor"><stop offset="0" stop-color="#FFE3A3" stop-opacity=".38"/><stop offset="1" stop-color="#FFE3A3" stop-opacity="0"/></radialGradient>
${grad('red', '#FF9A9A', '#E0323F', '#8A0F22')}${grad('gold', '#FFF1BF', '#F0B840', '#9A6410')}${grad('blue', '#BFE3FF', '#3F8FE0', '#143F86')}</defs>
<ellipse cx="100" cy="226" rx="98" ry="17" fill="url(#nt-floor)"/>
<rect x="91" y="196" width="18" height="30" rx="3" fill="url(#nt-t)"/>
${[...TIERS].reverse().map((t) => tier(t, rnd)).join('')}
${garland(70, 19, 8, 0)}${garland(103, 34, 10, 2)}${garland(141, 49, 12, 1)}${garland(181, 65, 13, 3)}
${ball(84, 97, 5.5, 'gold')}${ball(119, 92, 5, 'red')}${ball(66, 136, 6.5, 'red')}${ball(103, 133, 6, 'blue')}${ball(136, 131, 6, 'gold')}${ball(46, 178, 7, 'blue')}${ball(82, 174, 7, 'gold')}${ball(120, 177, 7.5, 'red')}${ball(155, 174, 6.5, 'gold')}
${gift(40, 212, 28, 20, '#C9374A', '#E4515F', '#FFE0A0')}${gift(72, 218, 20, 14, '#3C76C4', '#5A94E0', '#FFFFFF')}${gift(126, 209, 32, 23, '#E8B04A', '#F6C968', '#B3253A')}
<circle class="nt-halo" cx="100" cy="28" r="34" fill="url(#nt-glow)"/><g class="nt-rays" fill="#FFE9A8">${rays}</g>
<path d="${star(14, 6.2)}" fill="#FFD45E" stroke="#FFF3C4" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
}

export const nyTree = () => h('div', { class: 'ny-tree', 'aria-hidden': 'true' },
  h('div', { class: 'nt-snow' }, ...Array.from({ length: 14 }, () => h('i'))),
  h('div', { class: 'nt-fir', html: svg() }));
