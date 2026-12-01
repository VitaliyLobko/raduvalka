// Значки голосів і кнопок-звуків у «Эффектах» — свої SVG у стилі масок (градієнти, мʼякий блік), замість емодзі,
// які на різних телефонах малюються по-різному. key → URL картинки
const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const rad = (id, stops, cx = 0.4, cy = 0.35) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="0.75">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
const svg = (defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${defs}</defs>${body}</svg>`;
const shine = (x, y, rx, ry, o = 0.55) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity="${o}"/>`;

const ICONS = {
  chipmunk: svg(rad('cf', [[0, '#F7C98B'], [0.6, '#D98A3E'], [1, '#9A5520']]) + rad('cc', [[0, '#FFF1DC'], [1, '#F1C894']], 0.5, 0.4),
    '<circle cx="15" cy="16" r="8" fill="url(#cf)"/><circle cx="49" cy="16" r="8" fill="url(#cf)"/><circle cx="15" cy="16" r="4" fill="#F4B7A0"/><circle cx="49" cy="16" r="4" fill="#F4B7A0"/>'
    + '<ellipse cx="32" cy="35" rx="22" ry="21" fill="url(#cf)"/><path d="M32 15c-3 6-3 12 0 16 3-4 3-10 0-16z" fill="#7A3E14" opacity=".55"/>'
    + '<ellipse cx="19" cy="42" rx="9" ry="8" fill="url(#cc)"/><ellipse cx="45" cy="42" rx="9" ry="8" fill="url(#cc)"/>'
    + '<circle cx="24" cy="31" r="3.6" fill="#2A1508"/><circle cx="40" cy="31" r="3.6" fill="#2A1508"/><circle cx="25.2" cy="29.8" r="1.2" fill="#fff"/><circle cx="41.2" cy="29.8" r="1.2" fill="#fff"/>'
    + '<ellipse cx="32" cy="39" rx="3" ry="2.2" fill="#5A2A10"/><rect x="29.4" y="43" width="5.2" height="6.5" rx="1.2" fill="#fff" stroke="#E6D8C8" stroke-width=".8"/><path d="M32 43v6.5" stroke="#E6D8C8" stroke-width=".8"/>'
    + shine(25, 21, 7, 3.5, 0.35)),
  giant: svg(rad('gf', [[0, '#B7DE8C'], [0.6, '#6FA84A'], [1, '#3E6E28']]),
    '<path d="M10 30c0-14 10-22 22-22s22 8 22 22v8c0 12-10 19-22 19S10 50 10 38z" fill="url(#gf)"/>'
    + '<ellipse cx="9" cy="33" rx="4" ry="6" fill="#6FA84A"/><ellipse cx="55" cy="33" rx="4" ry="6" fill="#6FA84A"/>'
    + '<path d="M17 25q7-5 13 0M34 25q6-5 13 0" stroke="#2E4E1C" stroke-width="3.2" fill="none" stroke-linecap="round"/>'
    + '<circle cx="24" cy="30" r="2.6" fill="#1E2A10"/><circle cx="40" cy="30" r="2.6" fill="#1E2A10"/>'
    + '<ellipse cx="32" cy="38" rx="5" ry="4" fill="#5E9440"/><path d="M21 46q11 6 22 0" stroke="#2E4E1C" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    + '<path d="M23 46l2-6 2 6.6zM41 46l-2-6-2 6.6z" fill="#FFF6E0"/>' + shine(26, 16, 9, 3.5, 0.3)),
  robot: svg(lin('rf', [[0, '#E8EEF5'], [0.55, '#AEBBCB'], [1, '#6F7E92']]) + rad('rl', [[0, '#FFB0B0'], [1, '#D0202C']], 0.4, 0.35),
    '<path d="M32 13V7" stroke="#6F7E92" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="6" r="3.6" fill="url(#rl)"/>'
    + '<rect x="7" y="26" width="5" height="14" rx="2" fill="#8A98AA"/><rect x="52" y="26" width="5" height="14" rx="2" fill="#8A98AA"/>'
    + '<rect x="11" y="13" width="42" height="40" rx="11" fill="url(#rf)"/><rect x="16" y="20" width="32" height="18" rx="7" fill="#23314A"/>'
    + '<rect x="21" y="25" width="7" height="8" rx="2.5" fill="#5CE1FF"/><rect x="36" y="25" width="7" height="8" rx="2.5" fill="#5CE1FF"/>'
    + '<rect x="22" y="43" width="20" height="5" rx="2.5" fill="#55637A"/><path d="M27 43v5M32 43v5M37 43v5" stroke="#AEBBCB" stroke-width="1.2"/>'
    + shine(22, 17, 8, 2.5, 0.6)),
  alien: svg(rad('af', [[0, '#C9F7A8'], [0.6, '#79D45A'], [1, '#3C8A2C']], 0.45, 0.3) + rad('ae', [[0, '#3A2A4A'], [1, '#0C0612']], 0.4, 0.3),
    '<path d="M32 6C17 6 9 17 9 29c0 14 12 29 23 29s23-15 23-29C55 17 47 6 32 6z" fill="url(#af)"/>'
    + '<path d="M14 30c0-4 5-6 10-4 4 2 6 7 4 10-2 4-8 4-11 1s-3-5-3-7z" fill="url(#ae)"/><path d="M50 30c0-4-5-6-10-4-4 2-6 7-4 10 2 4 8 4 11 1s3-5 3-7z" fill="url(#ae)"/>'
    + '<ellipse cx="20" cy="29" rx="2.4" ry="1.5" fill="#fff" opacity=".8"/><ellipse cx="44" cy="29" rx="2.4" ry="1.5" fill="#fff" opacity=".8"/>'
    + '<path d="M28 47q4 2 8 0" stroke="#2C6A20" stroke-width="2" fill="none" stroke-linecap="round"/>' + shine(26, 13, 9, 3.5, 0.4)),
  radio: svg(lin('wf', [[0, '#4A4F5C'], [1, '#1C1F26']], 1, 1),
    '<rect x="38" y="3" width="5" height="16" rx="2.5" fill="#2A2E37"/>'
    + '<rect x="16" y="14" width="32" height="46" rx="8" fill="url(#wf)"/><rect x="21" y="19" width="22" height="11" rx="3" fill="#7EE8A0"/>'
    + '<path d="M24 25h3M29 25h3M34 25h6" stroke="#2A6A3E" stroke-width="2" stroke-linecap="round"/>'
    + '<path d="M22 36h20M22 40h20M22 44h20M22 48h20" stroke="#0E1014" stroke-width="2" stroke-linecap="round"/>'
    + '<circle cx="32" cy="55" r="2.4" fill="#F05A5A"/><rect x="12" y="24" width="4" height="12" rx="2" fill="#FFB020"/>'
    + shine(25, 16, 7, 1.6, 0.35)),
  cave: svg(rad('bf', [[0, '#8A6AB8'], [0.6, '#4A2E72'], [1, '#22123A']], 0.5, 0.4),
    '<path d="M32 22c-4 0-6 3-7 5-6-6-14-9-22-7 4 3 5 7 4 11 3-2 7-1 9 2 1-3 4-4 7-3 1 3 4 6 9 6s8-3 9-6c3-1 6 0 7 3 2-3 6-4 9-2-1-4 0-8 4-11-8-2-16 1-22 7-1-2-3-5-7-5z" fill="url(#bf)"/>'
    + '<path d="M27 23l-2-6 5 4zM37 23l2-6-5 4z" fill="#4A2E72"/>'
    + '<circle cx="29" cy="29" r="2.2" fill="#FFE070"/><circle cx="35" cy="29" r="2.2" fill="#FFE070"/>'
    + '<path d="M30 34l1 2.4 1-2.4M33 34l1 2.4 1-2.4" fill="#fff"/>' + shine(30, 25, 4, 1.4, 0.3)),

  hearts: svg(rad('hf', [[0, '#FFB3C8'], [0.55, '#F2436E'], [1, '#B0123E']], 0.4, 0.3),
    '<path d="M32 56C14 43 6 33 6 22 6 13 13 7 21 7c5 0 9 3 11 7 2-4 6-7 11-7 8 0 15 6 15 15 0 11-8 21-26 34z" fill="url(#hf)"/>'
    + shine(20, 18, 7, 4.5, 0.55)),
  kiss: svg(lin('lf', [[0, '#FF6A8E'], [1, '#C0103C']]),
    '<path d="M4 31c6-9 13-14 19-14 4 0 7 2 9 4 2-2 5-4 9-4 6 0 13 5 19 14-8 2-17 3-28 3S12 33 4 31z" fill="url(#lf)"/>'
    + '<path d="M4 31c8 2 17 3 28 3s20-1 28-3c-5 10-15 17-28 17S9 41 4 31z" fill="url(#lf)"/>'
    + '<path d="M6 31.5c8 1.6 17 2.6 26 2.6s18-1 26-2.6" stroke="#7A0626" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
    + shine(22, 24, 6, 2.2, 0.5) + shine(34, 41, 8, 2.6, 0.4)),
  bravo: svg(rad('pf', [[0, '#FFE6A8'], [0.6, '#F6C04E'], [1, '#D08A1E']], 0.4, 0.3),
    '<path d="M20 50c-6-6-9-14-8-22l2-10c1-3 5-3 5 1l-1 9 10-14c2-3 6-1 4 2l-6 9 9-11c2-3 6-1 4 2l-8 11 8-8c2-2 5 0 3 3l-9 11 6-4c2-1 4 1 2 3l-8 8c-5 5-9 8-13 10z" fill="url(#pf)"/>'
    + '<path d="M34 52c-4-3-6-8-5-13l3-9c1-3 5-2 4 1l-1 5 7-11c2-3 6-1 4 2l-5 8 7-9c2-3 6-1 4 2l-6 9 6-6c2-2 5 0 3 2l-7 10 4-2c2-1 4 1 2 3l-6 6c-4 3-8 3-14 2z" fill="url(#pf)" stroke="#D08A1E" stroke-width=".8"/>'
    + '<path d="M10 12l-4-4M16 8l-1-5M5 19l-4-1" stroke="#F6A11E" stroke-width="2.4" stroke-linecap="round"/>'),
  hooray: svg(lin('pc', [[0, '#7A5CFF'], [0.5, '#FF5CA8'], [1, '#FFB020']], 1, 0),
    '<path d="M6 58L18 24l22 22z" fill="url(#pc)"/><path d="M9 50l5 2M12 41l9 5M15 32l12 7" stroke="#fff" stroke-width="2" opacity=".55" stroke-linecap="round"/>'
    + '<ellipse cx="29" cy="35" rx="15" ry="5" transform="rotate(45 29 35)" fill="#FFD36E"/>'
    + '<path d="M36 22q4-10 12-8M42 30q8-4 14 2M30 16q-2-8 4-12" stroke="#FF5CA8" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    + '<circle cx="50" cy="8" r="2.6" fill="#5CE1FF"/><circle cx="57" cy="20" r="2.2" fill="#FFD36E"/><circle cx="40" cy="10" r="2" fill="#7A5CFF"/>'
    + '<rect x="52" y="34" width="5" height="3" rx="1" transform="rotate(30 54 35)" fill="#7EE8A0"/><rect x="44" y="18" width="5" height="3" rx="1" transform="rotate(-20 46 19)" fill="#FFB020"/>'),
  rimshot: svg(lin('dr', [[0, '#F05A5A'], [1, '#A01A2A']], 1, 0) + lin('dt', [[0, '#FFFFFF'], [1, '#D8D4E0']]),
    '<path d="M8 30v16c0 6 11 10 24 10s24-4 24-10V30z" fill="url(#dr)"/><path d="M12 33l8 18M24 35l6 20M40 35l-6 20M52 33l-8 18" stroke="#FFD36E" stroke-width="1.8" opacity=".9"/>'
    + '<ellipse cx="32" cy="30" rx="24" ry="9" fill="url(#dt)" stroke="#B8B2C4" stroke-width="1.2"/>'
    + '<path d="M14 6l18 22M50 6L32 28" stroke="#C88A4A" stroke-width="3.4" stroke-linecap="round"/><circle cx="14" cy="6" r="3" fill="#E8B07A"/><circle cx="50" cy="6" r="3" fill="#E8B07A"/>'),
  fail: svg(lin('tb', [[0, '#FFF0B0'], [0.4, '#F6C04E'], [1, '#B27A14']]),
    '<rect x="5" y="25" width="34" height="5" rx="2.5" fill="url(#tb)"/><rect x="9" y="35" width="30" height="4.5" rx="2.2" fill="url(#tb)"/>'
    + '<path d="M9 27.5a5 5 0 0 0 0 10" stroke="#D89A2A" stroke-width="4" fill="none"/><path d="M36 24l18-11v38L36 41z" fill="url(#tb)"/>'
    + '<ellipse cx="54" cy="32" rx="4.5" ry="19" fill="#C98A1E"/><ellipse cx="54.5" cy="32" rx="2.2" ry="14" fill="#5A3A08"/>'
    + '<rect x="2" y="24.5" width="5" height="6" rx="1.6" fill="#B27A14"/>'
    + '<path d="M18 12v8M18 20a2.6 2 0 1 1-2.4-2" stroke="#8A6AB8" stroke-width="2" fill="none" stroke-linecap="round"/>'
    + '<path d="M26 46v8M26 54a2.6 2 0 1 1-2.4-2" stroke="#8A6AB8" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>'),
  boo: svg(rad('tf', [[0, '#FF9A7A'], [0.55, '#E8402C'], [1, '#A81E14']], 0.4, 0.35),
    '<circle cx="32" cy="36" r="22" fill="url(#tf)"/><path d="M32 16c-3-6-9-7-13-5 4 1 6 3 7 6-5-1-9 1-11 4 5-1 10 0 13 2 1 1 3 1 4 0 3-2 8-3 13-2-2-3-6-5-11-4 1-3 3-5 7-6-4-2-10-1-13 5z" fill="#3E9A3A"/>'
    + '<path d="M32 16v-6" stroke="#2E7A2A" stroke-width="2.6" stroke-linecap="round"/>'
    + '<circle cx="25" cy="34" r="2.4" fill="#5A0E08"/><circle cx="39" cy="34" r="2.4" fill="#5A0E08"/><path d="M25 46q7-5 14 0" stroke="#5A0E08" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    + shine(23, 26, 6, 3.5, 0.45)),
};

const urls = new Map();
export function fxIconUrl(key) {
  if (!ICONS[key]) return null;
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([ICONS[key]], { type: 'image/svg+xml' })));
  return urls.get(key);
}
export const FX_ICON_KEYS = Object.keys(ICONS);
