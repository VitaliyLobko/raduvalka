// Малюнки масок і де кожна частина сидить на обличчі. Одиниця — відстань між очима (d); початок — між очима,
// x — уздовж лінії очей (праворуч на кадрі), y — донизу: ніс ≈ 0.65, рот ≈ 1.1, підборіддя ≈ 1.8, маківка ≈ −1.9.
// Частина: art — малюнок, x/y — де центр, w — ширина, rot — нахил (рад), flip — дзеркально, drop — «падає» згори
const INK = '#3A1C35';
// Поле навколо малюнка — під мʼяку тінь; kx — у скільки разів малюнок із полем ширший за сам малюнок
const PAD = 14;
const SHADOW = '<filter id="sh" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#1A0F1E" flood-opacity=".38"/></filter>';
const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const rad = (id, stops, cx = 0.35, cy = 0.3) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="0.8">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
const svg = (w, h, defs, body) => ({
  kx: (w + PAD * 2) / w,
  src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-PAD} ${-PAD} ${w + PAD * 2} ${h + PAD * 2}" width="${w + PAD * 2}" height="${h + PAD * 2}"><defs>${SHADOW}${defs}</defs><g filter="url(#sh)">${body}</g></svg>`,
});
// Пасма шерсті / волосся: короткі дуги кольору c
const strands = (list, c, wdt = 4, op = 0.7) => `<g fill="none" stroke="${c}" stroke-width="${wdt}" stroke-linecap="round" opacity="${op}">${list.map((d) => `<path d="${d}"/>`).join('')}</g>`;

export const ART = {
  tricorn: svg(320, 180, lin('hc', [[0, '#4A3048'], [1, '#160C19']]) + lin('hb', [[0, '#2E1D30'], [0.6, '#1A0F1E'], [1, '#0E0710']]) + lin('gd', [[0, '#FFE08A'], [0.5, '#F2B33D'], [1, '#B07A1E']]) + lin('ft', [[0, '#E2453C'], [1, '#8E1F2C']], 1, 0),
    `<path d="M236 70Q262 20 300 6Q286 40 262 62Q250 74 240 80Z" fill="url(#ft)"/>
    <path d="M244 72Q268 34 296 12" stroke="#FFB3A8" stroke-width="2.5" fill="none" opacity=".7"/>
    <path d="M70 108Q76 24 160 20Q244 24 250 108Z" fill="url(#hc)" stroke="${INK}" stroke-width="4"/>
    <path d="M96 60Q120 34 160 30" stroke="#6E5470" stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"/>
    <path d="M6 118Q40 62 92 82Q160 106 228 82Q280 62 314 118Q240 150 160 140Q80 150 6 118Z" fill="url(#hb)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M10 116Q44 68 92 86Q160 110 228 86Q276 68 310 116" fill="none" stroke="url(#gd)" stroke-width="7" stroke-linecap="round"/>
    <path d="M20 122Q90 146 160 138Q230 146 300 122" fill="none" stroke="url(#gd)" stroke-width="4" stroke-linecap="round" opacity=".85"/>
    <path d="M138 96 182 110M182 96 138 110" stroke="#F3E9E0" stroke-width="8" stroke-linecap="round"/>
    <circle cx="137" cy="96" r="5" fill="#F3E9E0"/><circle cx="183" cy="96" r="5" fill="#F3E9E0"/><circle cx="137" cy="110" r="5" fill="#F3E9E0"/><circle cx="183" cy="110" r="5" fill="#F3E9E0"/>
    <path d="M142 64a18 18 0 0 1 36 0q0 10-6 14v7h-24v-7q-6-4-6-14z" fill="#F3E9E0" stroke="#B8A9B0" stroke-width="1.5"/>
    <ellipse cx="153" cy="64" rx="5" ry="5.5" fill="#1A0F1E"/><ellipse cx="167" cy="64" rx="5" ry="5.5" fill="#1A0F1E"/>
    <path d="M158 72l2-3 2 3z" fill="#1A0F1E"/><path d="M154 78v7M160 78v7M166 78v7" stroke="#1A0F1E" stroke-width="2"/>`),
  patch: svg(200, 140, lin('pl', [[0, '#3A2A36'], [1, '#100810']]) + lin('ps', [[0, '#2A1A26'], [1, '#4A3646']], 1, 0),
    `<path d="M0 64 200 4" stroke="url(#ps)" stroke-width="8" stroke-linecap="round"/>
    <path d="M2 61 198 2" stroke="#6E5A6A" stroke-width="1.5" opacity=".7"/>
    <ellipse cx="70" cy="80" rx="45" ry="39" fill="url(#pl)" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="70" cy="80" rx="37" ry="31" fill="none" stroke="#6E5A6A" stroke-width="2" stroke-dasharray="5 5"/>
    <ellipse cx="56" cy="66" rx="13" ry="7" fill="#FFFFFF" opacity=".18" transform="rotate(-20 56 66)"/>`),
  blackBeard: svg(260, 230, lin('bb', [[0, '#3A2A3A'], [0.5, '#1E1222'], [1, '#0E0710']]),
    `<path d="M10 20Q2 110 40 165Q46 186 56 182Q60 200 74 198Q80 218 96 212Q104 230 120 222Q130 234 142 222Q156 230 164 212Q180 218 186 198Q200 200 204 182Q214 186 220 165Q258 110 250 20Q230 70 190 82Q130 62 70 82Q30 70 10 20Z" fill="url(#bb)" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    ${strands(['M34 70q6 40 22 70', 'M56 98q6 40 18 76', 'M86 120q4 40 10 82', 'M112 130q2 40 6 84', 'M148 130q-2 40-6 84', 'M174 120q-4 40-10 82', 'M204 98q-6 40-18 76', 'M226 70q-6 40-22 70'], '#5E4A62', 4, 0.75)}
    ${strands(['M70 104q4 30 14 54', 'M130 104v70', 'M190 104q-4 30-14 54'], '#8A7690', 2.5, 0.6)}`),
  blackMoustache: svg(200, 72, lin('bm', [[0, '#3A2A3A'], [1, '#100810']]),
    `<path d="M100 18Q70 0 40 18Q15 34 2 30Q20 64 60 54Q90 46 100 32Q110 46 140 54Q180 64 198 30Q185 34 160 18Q130 0 100 18Z" fill="url(#bm)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    ${strands(['M86 22q-24-6-46 10', 'M114 22q24-6 46 10', 'M80 34q-26 0-50 10', 'M120 34q26 0 50 10'], '#6E5A72', 2.5, 0.7)}`),
  parrot: svg(150, 200, rad('pb', [[0, '#5CD67A'], [1, '#1F7F3A']]) + rad('ph', [[0, '#FF7A6E'], [1, '#B8282C']]) + lin('pk', [[0, '#FFE08A'], [1, '#D9901E']]) + lin('pt', [[0, '#4C8DF0'], [1, '#1F4FA8']]),
    `<path d="M60 150Q44 190 30 198L52 196Q62 184 66 170Z" fill="url(#pt)" stroke="${INK}" stroke-width="2.5"/>
    <path d="M70 152Q64 192 58 200L76 196Q78 180 78 160Z" fill="#E2453C" stroke="${INK}" stroke-width="2.5"/>
    <ellipse cx="72" cy="112" rx="40" ry="54" fill="url(#pb)" stroke="${INK}" stroke-width="4"/>
    <path d="M46 90Q28 130 58 160Q80 130 66 94Z" fill="#1F7F3A" stroke="#155E2A" stroke-width="2"/>
    <path d="M50 106q10 6 14 18M48 122q10 6 14 18M52 138q8 4 10 14" stroke="#6BE08A" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M58 138Q48 150 52 160" stroke="#F2B33D" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="80" cy="52" r="32" fill="url(#ph)" stroke="${INK}" stroke-width="4"/>
    <path d="M106 40Q138 46 116 78Q108 68 102 62Z" fill="url(#pk)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M110 46Q124 50 118 60" stroke="#FFF4C8" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <circle cx="86" cy="44" r="10" fill="#FFF4FA" stroke="${INK}" stroke-width="2"/><circle cx="88" cy="44" r="5" fill="#1A0F1E"/><circle cx="90" cy="42" r="1.8" fill="#FFF"/>
    <ellipse cx="68" cy="36" rx="10" ry="6" fill="#FFFFFF" opacity=".25"/>
    <path d="M60 164v14M80 164v14M54 178h12M74 178h12" stroke="#E0A030" stroke-width="5" stroke-linecap="round"/>`),
  helmet: svg(340, 200, lin('hm', [[0, '#E8EDF2'], [0.35, '#A8B1BC'], [0.75, '#6E7782'], [1, '#4E5660']], 1, 1) + lin('hn', [[0, '#FFFBEF'], [0.6, '#EBD9AE'], [1, '#B89A62']]) + lin('hbnd', [[0, '#8A939E'], [1, '#4E5660']]),
    `<path d="M80 124Q18 114 10 26Q42 84 96 94Z" fill="url(#hn)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M260 124Q322 114 330 26Q298 84 244 94Z" fill="url(#hn)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M38 94q12 6 26 6M26 70q12 8 24 10M290 94q-12 6-26 6M302 70q-12 8-24 10" stroke="#B89A62" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M70 150Q70 40 170 36Q270 40 270 150Z" fill="url(#hm)" stroke="${INK}" stroke-width="4"/>
    <path d="M104 74Q132 50 168 46" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" fill="none" opacity=".75"/>
    <path d="M100 92Q112 80 126 74" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" fill="none" opacity=".5"/>
    <rect x="161" y="38" width="18" height="104" rx="4" fill="url(#hbnd)" stroke="${INK}" stroke-width="2"/>
    <circle cx="170" cy="60" r="4" fill="#E8EDF2"/><circle cx="170" cy="90" r="4" fill="#E8EDF2"/><circle cx="170" cy="120" r="4" fill="#E8EDF2"/>
    <rect x="60" y="134" width="220" height="30" rx="10" fill="url(#hbnd)" stroke="${INK}" stroke-width="4"/>
    <path d="M70 142h200" stroke="#C9D0D8" stroke-width="2" opacity=".7"/>
    ${[90, 125, 160, 195, 230, 262].map((x) => `<circle cx="${x}" cy="150" r="5.5" fill="#E8EDF2" stroke="#4E5660" stroke-width="1.5"/>`).join('')}`),
  redBeard: svg(260, 300, lin('rb', [[0, '#F08A50'], [0.5, '#C8582B'], [1, '#8E3A18']]),
    `<path d="M10 20Q2 110 40 165Q46 186 56 182Q60 200 74 198Q80 214 96 210Q110 224 130 218Q150 224 164 210Q180 214 186 198Q200 200 204 182Q214 186 220 165Q258 110 250 20Q230 70 190 82Q130 62 70 82Q30 70 10 20Z" fill="url(#rb)" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    ${[200, 224, 248].map((y) => `<ellipse cx="86" cy="${y}" rx="13" ry="14" fill="url(#rb)" stroke="${INK}" stroke-width="2.5"/><ellipse cx="174" cy="${y}" rx="13" ry="14" fill="url(#rb)" stroke="${INK}" stroke-width="2.5"/>`).join('')}
    <rect x="72" y="262" width="28" height="11" rx="5" fill="#A8B1BC" stroke="${INK}" stroke-width="2"/><rect x="160" y="262" width="28" height="11" rx="5" fill="#A8B1BC" stroke="${INK}" stroke-width="2"/>
    <path d="M80 274q-4 14 6 22M180 274q4 14-6 22" stroke="#C8582B" stroke-width="10" stroke-linecap="round" fill="none"/>
    ${strands(['M34 70q6 40 22 70', 'M58 100q6 40 18 70', 'M100 124q2 40 8 80', 'M130 130v84', 'M160 124q-2 40-8 80', 'M202 100q-6 40-18 70', 'M226 70q-6 40-22 70'], '#FFB07A', 3.5, 0.7)}
    ${strands(['M80 104q6 30 14 50', 'M180 104q-6 30-14 50'], '#7A2E12', 3, 0.6)}`),
  redMoustache: svg(220, 82, lin('rm', [[0, '#F08A50'], [1, '#A8431E']]),
    `<path d="M110 16Q76 0 44 18Q16 34 4 72Q30 52 64 52Q94 48 110 30Q126 48 156 52Q190 52 216 72Q204 34 176 18Q144 0 110 16Z" fill="url(#rm)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    ${strands(['M96 22q-30-4-54 14', 'M124 22q30-4 54 14', 'M90 34q-36 2-62 26', 'M130 34q36 2 62 26'], '#FFB07A', 2.5, 0.7)}`),
  stetson: svg(380, 190, lin('sc', [[0, '#B07848'], [1, '#6E4428']]) + lin('sb', [[0, '#C48A55'], [0.5, '#A06A3F'], [1, '#6E4428']]),
    `<path d="M110 122Q104 40 140 28Q170 50 190 34Q210 50 240 28Q276 40 270 122Z" fill="url(#sc)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M190 42v66M150 44q-12 30-10 70" stroke="#5A3820" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>
    <path d="M132 50q10-12 24-10" stroke="#D9A574" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
    <rect x="108" y="102" width="164" height="20" fill="#2A1A22"/>
    <rect x="176" y="100" width="28" height="24" rx="3" fill="none" stroke="#E0C080" stroke-width="4"/>
    <path d="M4 132Q20 100 60 118Q190 152 320 118Q360 100 376 132Q350 172 190 172Q30 172 4 132Z" fill="url(#sb)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M30 136Q190 168 350 136" stroke="#D9A574" stroke-width="3" fill="none" stroke-dasharray="8 6"/>
    <path d="M60 124Q190 154 320 124" stroke="#5A3820" stroke-width="4" fill="none" opacity=".5"/>`),
  horseshoe: svg(200, 200, lin('hs', [[0, '#7A5232'], [1, '#3E2616']], 1, 0),
    `<path d="M30 190V62Q30 30 100 30Q170 30 170 62V190Q158 196 146 190V68Q146 54 100 54Q54 54 54 68V190Q42 196 30 190Z" fill="url(#hs)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    ${strands(['M40 70v110', 'M160 70v110', 'M70 40q30-6 60 0'], '#A07850', 3, 0.7)}`),
  straw: svg(170, 44, lin('st', [[0, '#F7DC8A'], [1, '#C9A040']], 1, 0),
    `<path d="M2 38 132 12" stroke="url(#st)" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="146" cy="9" rx="14" ry="6" fill="#E9C46A" stroke="#B08A30" stroke-width="1.5" transform="rotate(-12 146 9)"/>
    <ellipse cx="132" cy="22" rx="11" ry="5" fill="#E0B451" stroke="#B08A30" stroke-width="1.5" transform="rotate(28 132 22)"/>
    <ellipse cx="124" cy="4" rx="11" ry="5" fill="#E0B451" stroke="#B08A30" stroke-width="1.5" transform="rotate(-42 124 4)"/>`),
  topHat: svg(220, 260, lin('tc', [[0, '#1A0F1E'], [0.25, '#4A3550'], [0.45, '#241629'], [1, '#120A14']], 1, 0) + lin('tr', [[0, '#E0566E'], [1, '#9C2238']]) + lin('tb', [[0, '#3A2A3E'], [1, '#0E0710']]),
    `<rect x="42" y="10" width="136" height="206" rx="12" fill="url(#tc)" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="110" cy="14" rx="66" ry="10" fill="#2E1F33" stroke="${INK}" stroke-width="3"/>
    <rect x="42" y="158" width="136" height="34" fill="url(#tr)"/>
    <path d="M44 166h132" stroke="#FFB0BE" stroke-width="2.5" opacity=".7"/>
    <ellipse cx="110" cy="220" rx="106" ry="24" fill="url(#tb)" stroke="${INK}" stroke-width="4"/>
    <path d="M24 214Q110 236 196 214" stroke="#5A4660" stroke-width="3" fill="none" opacity=".8"/>`),
  monocle: svg(140, 200, lin('mg', [[0, '#FFE9A8'], [0.5, '#F2B33D'], [1, '#9C6A14']], 1, 1),
    `<path d="M60 110Q70 152 112 170Q128 180 122 198" stroke="#D9A030" stroke-width="3.5" fill="none" stroke-dasharray="2 6" stroke-linecap="round"/>
    <circle cx="60" cy="60" r="48" fill="#DDEFFF" fill-opacity=".14" stroke="url(#mg)" stroke-width="10"/>
    <circle cx="60" cy="60" r="53" fill="none" stroke="${INK}" stroke-width="1.5"/>
    <path d="M30 46Q40 26 62 24" stroke="#FFFFFF" stroke-opacity=".8" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M78 92Q90 84 94 72" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="3" fill="none" stroke-linecap="round"/>`),
  curly: svg(260, 82, lin('cu', [[0, '#5E3A26'], [1, '#2A160E']]),
    `<path d="M130 30Q100 8 70 26Q40 44 26 30Q12 14 26 8Q12 4 6 20Q2 48 40 56Q90 62 130 42Q170 62 220 56Q258 48 254 20Q248 4 234 8Q248 14 234 30Q220 44 190 26Q160 8 130 30Z" fill="url(#cu)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    ${strands(['M118 30q-24-12-48 6', 'M142 30q24-12 48 6', 'M110 44q-40 10-74 4', 'M150 44q40 10 74 4'], '#9A6A4A', 2.5, 0.75)}`),
  catEars: svg(300, 150, lin('ce', [[0, '#FFC27A'], [0.6, '#F0A04B'], [1, '#C87830']]) + lin('ci', [[0, '#FFD6E6'], [1, '#F28BB2']]),
    `<path d="M22 142Q28 42 72 8Q114 50 134 124Z" fill="url(#ce)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M46 126Q52 66 74 38Q98 70 110 116Z" fill="url(#ci)"/>
    <path d="M278 142Q272 42 228 8Q186 50 166 124Z" fill="url(#ce)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M254 126Q248 66 226 38Q202 70 190 116Z" fill="url(#ci)"/>
    ${strands(['M60 120q6-20 14-34', 'M74 122q2-22 6-40', 'M88 120q-2-20-6-34', 'M240 120q-6-20-14-34', 'M226 122q-2-22-6-40', 'M212 120q2-20 6-34'], '#FFFFFF', 3, 0.85)}
    ${strands(['M40 96q10-4 18 0', 'M36 116q10-4 18 0', 'M260 96q-10-4-18 0', 'M264 116q-10-4-18 0'], '#B8682A', 4, 0.8)}`),
  catNose: svg(60, 46, lin('cn', [[0, '#FF9DC0'], [1, '#D9567F']]),
    `<path d="M6 8Q30 0 54 8Q50 28 30 42Q10 28 6 8Z" fill="url(#cn)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="22" cy="13" rx="8" ry="4" fill="#FFF4FA" opacity=".75"/>`),
  whiskers: svg(300, 80,
    '',
    `<g fill="none" stroke-linecap="round"><g stroke="#FFFFFF" stroke-width="6" opacity=".55"><path d="M110 30Q60 16 10 14M110 40Q56 38 4 44M110 50Q60 58 12 74M190 30Q240 16 290 14M190 40Q244 38 296 44M190 50Q240 58 288 74"/></g>
    <g stroke="#2A1A22" stroke-width="3"><path d="M110 30Q60 16 10 14M110 40Q56 38 4 44M110 50Q60 58 12 74M190 30Q240 16 290 14M190 40Q244 38 296 44M190 50Q240 58 288 74"/></g></g>`),
  bunnyEars: svg(260, 300, lin('be', [[0, '#FFFFFF'], [0.7, '#F1E8F2'], [1, '#D8C6DC']], 1, 0) + lin('bi', [[0, '#FFD6E6'], [1, '#F28BB2']]),
    `<ellipse cx="78" cy="150" rx="46" ry="140" fill="url(#be)" stroke="#B8A2C2" stroke-width="5" transform="rotate(-12 78 150)"/>
    <ellipse cx="78" cy="162" rx="22" ry="108" fill="url(#bi)" transform="rotate(-12 78 162)"/>
    <ellipse cx="182" cy="150" rx="46" ry="140" fill="url(#be)" stroke="#B8A2C2" stroke-width="5" transform="rotate(12 182 150)"/>
    <ellipse cx="182" cy="162" rx="22" ry="108" fill="url(#bi)" transform="rotate(12 182 162)"/>`),
  bunnyNose: svg(50, 36, lin('bn', [[0, '#FF9DC0'], [1, '#D9567F']]),
    `<ellipse cx="25" cy="18" rx="21" ry="14" fill="url(#bn)" stroke="${INK}" stroke-width="3"/><ellipse cx="18" cy="12" rx="7" ry="3.5" fill="#FFF" opacity=".7"/>`),
  teeth: svg(80, 70, lin('tt', [[0, '#FFFFFF'], [1, '#E8DDE6']]),
    `<rect x="6" y="4" width="32" height="58" rx="8" fill="url(#tt)" stroke="${INK}" stroke-width="4"/>
    <rect x="42" y="4" width="32" height="58" rx="8" fill="url(#tt)" stroke="${INK}" stroke-width="4"/>
    <path d="M14 14v20M50 14v20" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>`),
  dogEar: svg(120, 240, lin('de', [[0, '#A8704A'], [0.6, '#8B5A3C'], [1, '#5E3A26']], 1, 0) + lin('di', [[0, '#6E4430'], [1, '#4A2A1C']]),
    `<path d="M70 2Q120 12 110 120Q104 210 60 236Q10 230 8 140Q0 40 70 2Z" fill="url(#de)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M66 34Q94 50 88 130Q84 190 60 212Q34 200 32 140Q30 70 66 34Z" fill="url(#di)"/>
    ${strands(['M24 120q-2 40 10 70', 'M100 110q2 50-14 90', 'M48 210q8 10 20 8', 'M30 70q6-30 26-44'], '#C48A60', 3.5, 0.75)}`),
  dogIcon: svg(200, 170, lin('de', [[0, '#A8704A'], [1, '#5E3A26']], 1, 0),
    `<path d="M52 8Q92 14 86 80Q82 140 50 158Q14 152 12 96Q8 30 52 8Z" fill="url(#de)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M148 8Q108 14 114 80Q118 140 150 158Q186 152 188 96Q192 30 148 8Z" fill="url(#de)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M70 92Q100 72 130 92Q134 112 100 128Q66 112 70 92Z" fill="#2A1A22" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <ellipse cx="88" cy="90" rx="9" ry="4.5" fill="#FFF" opacity=".55"/>
    <path d="M86 136H114Q116 160 100 168Q84 160 86 136Z" fill="#F27BA6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`),
  dogNose: svg(100, 72, rad('dn', [[0, '#5A4450'], [0.6, '#241620'], [1, '#100810']]),
    `<path d="M10 22Q50-4 90 22Q94 46 50 68Q6 46 10 22Z" fill="url(#dn)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="36" cy="20" rx="13" ry="6" fill="#FFF4FA" opacity=".7" transform="rotate(-10 36 20)"/>
    <ellipse cx="34" cy="38" rx="7" ry="5" fill="#0A0508"/><ellipse cx="66" cy="38" rx="7" ry="5" fill="#0A0508"/>
    <path d="M50 46v14" stroke="#0A0508" stroke-width="3" stroke-linecap="round"/>`),
  tongue: svg(80, 110, lin('tg', [[0, '#FF9DC0'], [0.6, '#F27BA6'], [1, '#C94A72']]),
    `<path d="M6 2H74Q80 70 40 106Q0 70 6 2Z" fill="url(#tg)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M40 14V70" stroke="#C94A72" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="22" cy="40" rx="6" ry="14" fill="#FFFFFF" opacity=".45"/>`),
  shades: svg(240, 50, '',
    `<g fill="#120A14">
      <rect x="0" y="0" width="240" height="10"/>
      <rect x="20" y="10" width="90" height="20"/><rect x="130" y="10" width="90" height="20"/>
      <rect x="30" y="30" width="70" height="10"/><rect x="140" y="30" width="70" height="10"/>
      <rect x="40" y="40" width="50" height="10"/><rect x="150" y="40" width="50" height="10"/>
    </g>
    <g fill="#FFFFFF"><rect x="30" y="10" width="10" height="10"/><rect x="40" y="20" width="10" height="10"/>
      <rect x="140" y="10" width="10" height="10"/><rect x="150" y="20" width="10" height="10"/></g>`),
  crown: svg(220, 150, lin('cg', [[0, '#FFF0B0'], [0.35, '#F8C64A'], [0.7, '#E0A030'], [1, '#A8701A']], 1, 1) + lin('cbnd', [[0, '#F2B33D'], [1, '#B07A1E']]) + rad('gr', [[0, '#FF8A80'], [1, '#B8282C']]) + rad('gb', [[0, '#8AB8FF'], [1, '#1F4FA8']]) + rad('gg', [[0, '#8AF0A8'], [1, '#1F7F3A']]) + rad('gp', [[0, '#FFFFFF'], [1, '#F2C66A']]),
    `<path d="M10 140 14 40 60 92 110 14 160 92 206 40 210 140Z" fill="url(#cg)" stroke="#8A5A10" stroke-width="5" stroke-linejoin="round"/>
    <path d="M24 66 28 108M110 40 110 96" stroke="#FFF6D0" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <rect x="12" y="110" width="196" height="30" rx="6" fill="url(#cbnd)" stroke="#8A5A10" stroke-width="4"/>
    <path d="M20 116h180" stroke="#FFF0B0" stroke-width="2.5" opacity=".8"/>
    <ellipse cx="60" cy="125" rx="10" ry="9" fill="url(#gr)" stroke="#7A1A1C" stroke-width="1.5"/><ellipse cx="110" cy="125" rx="12" ry="11" fill="url(#gb)" stroke="#123270" stroke-width="1.5"/><ellipse cx="160" cy="125" rx="10" ry="9" fill="url(#gg)" stroke="#125020" stroke-width="1.5"/>
    <circle cx="14" cy="40" r="10" fill="url(#gp)" stroke="#8A5A10" stroke-width="3"/><circle cx="110" cy="14" r="11" fill="url(#gp)" stroke="#8A5A10" stroke-width="3"/><circle cx="206" cy="40" r="10" fill="url(#gp)" stroke="#8A5A10" stroke-width="3"/>
    <path d="M188 70l4-10 4 10 10 4-10 4-4 10-4-10-10-4z" fill="#FFFFFF" opacity=".9"/>`),
};

// icon — малюнок на кнопці вибору
export const MASKS = [
  { k: 'pirate', name: 'Пират', icon: 'tricorn', parts: [
    { art: 'blackBeard', x: 0, y: 1.5, w: 2.4 },
    { art: 'blackMoustache', x: 0, y: 0.86, w: 1.3 },
    { art: 'patch', x: -0.23, y: -0.09, w: 1.8 },
    { art: 'tricorn', x: 0, y: -1.38, w: 3.1 },
    { art: 'parrot', x: 1.85, y: 1.4, w: 1.25 },
  ] },
  { k: 'viking', name: 'Викинг', icon: 'helmet', parts: [
    { art: 'redBeard', x: 0, y: 1.8, w: 2.4 },
    { art: 'redMoustache', x: 0, y: 0.9, w: 1.5 },
    { art: 'helmet', x: 0, y: -1.4, w: 3.2 },
  ] },
  { k: 'cowboy', name: 'Ковбой', icon: 'stetson', parts: [
    { art: 'horseshoe', x: 0, y: 1.32, w: 1.5 },
    { art: 'straw', x: 0.95, y: 1.05, w: 1.2 },
    { art: 'stetson', x: 0, y: -1.5, w: 3.8 },
  ] },
  { k: 'gent', name: 'Джентльмен', icon: 'topHat', parts: [
    { art: 'curly', x: 0, y: 0.88, w: 1.8 },
    { art: 'monocle', x: 0.57, y: 0.27, w: 0.95 },
    { art: 'topHat', x: 0, y: -1.75, w: 2.1 },
  ] },
  { k: 'cat', name: 'Котик', icon: 'catEars', parts: [
    { art: 'whiskers', x: 0, y: 0.82, w: 2.6 },
    { art: 'catNose', x: 0, y: 0.62, w: 0.42 },
    { art: 'catEars', x: 0, y: -1.85, w: 2.9 },
  ] },
  { k: 'bunny', name: 'Зайчик', icon: 'bunnyEars', parts: [
    { art: 'teeth', x: 0, y: 1.28, w: 0.42 },
    { art: 'bunnyNose', x: 0, y: 0.62, w: 0.36 },
    { art: 'bunnyEars', x: 0, y: -2.4, w: 1.9 },
  ] },
  { k: 'dog', name: 'Пёс', icon: 'dogIcon', parts: [
    { art: 'tongue', x: 0, y: 1.48, w: 0.55 },
    { art: 'dogNose', x: 0, y: 0.6, w: 0.6 },
    { art: 'dogEar', x: -1.2, y: -0.3, w: 0.95, rot: 0.18 },
    { art: 'dogEar', x: 1.2, y: -0.3, w: 0.95, rot: -0.18, flip: true },
  ] },
  { k: 'shades', name: 'Крутые очки', icon: 'shades', parts: [
    { art: 'shades', x: 0, y: 0.05, w: 2.0, drop: true },
  ] },
  { k: 'crown', name: 'Корона', icon: 'crown', parts: [
    { art: 'crown', x: 0.15, y: -1.72, w: 1.9, rot: -0.15 },
  ] },
];
