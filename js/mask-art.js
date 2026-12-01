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
  cowl: svg(280, 320, lin('cw', [[0, '#4A4452'], [0.4, '#24202A'], [1, '#0C0A10']], 0.6, 1),
    `<path fill-rule="evenodd" d="M20 300Q2 160 44 118L58 4 104 92Q140 80 176 92L222 4 236 118Q278 160 260 300L192 296Q160 284 152 318H128Q120 284 88 296ZM60 250Q90 226 120 246Q92 270 60 250ZM220 250Q190 226 160 246Q188 270 220 250Z" fill="url(#cw)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M56 226Q90 206 126 230M224 226Q190 206 154 230" stroke="#0A080C" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M100 130Q140 116 180 130M70 40 64 108M210 40 216 108" stroke="#8A8494" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>
    <path d="M140 150v60" stroke="#3A3440" stroke-width="4" stroke-linecap="round"/>
    <path d="M60 250Q90 226 120 246Q92 270 60 250ZM220 250Q190 226 160 246Q188 270 220 250Z" fill="none" stroke="#8A8494" stroke-width="2.5"/>`),
  catEars: svg(300, 160, lin('ce', [[0, '#FFD08A'], [0.55, '#F2A24E'], [1, '#C8742C']]) + lin('ci', [[0, '#FFE0EC'], [1, '#F28BB2']]) + lin('bw', [[0, '#FF9DC0'], [1, '#D9407A']]),
    `<g id="ear"><path d="M22 152Q22 62 62 12Q74 2 84 12Q118 52 136 130Q124 142 108 138Q96 150 80 144Q62 156 46 148Q34 158 22 152Z" fill="url(#ce)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M46 134Q48 76 70 38Q98 74 112 126Q100 132 88 128Q76 138 64 132Q54 140 46 134Z" fill="url(#ci)"/>
    ${strands(['M58 128q6-24 14-44', 'M72 130q2-28 4-50', 'M86 128q-2-24-8-42', 'M66 104q4-14 8-24'], '#FFFFFF', 3, 0.9)}
    ${strands(['M30 110q8-4 16 0', 'M28 130q8-4 16 0', 'M36 86q8-4 14 0'], '#B8682A', 4, 0.75)}</g>
    <use href="#ear" transform="translate(300 0) scale(-1 1)"/>
    <path d="M222 122Q196 100 196 128Q196 152 222 132Z" fill="url(#bw)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M232 122Q258 100 258 128Q258 152 232 132Z" fill="url(#bw)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="227" cy="127" r="7" fill="#F27BA6" stroke="${INK}" stroke-width="3"/>
    <circle cx="206" cy="120" r="2.5" fill="#FFF"/><circle cx="210" cy="136" r="2.5" fill="#FFF"/><circle cx="246" cy="118" r="2.5" fill="#FFF"/><circle cx="248" cy="136" r="2.5" fill="#FFF"/>`),
  catNose: svg(80, 66, lin('cn', [[0, '#FFAAC8'], [1, '#D9567F']]),
    `<path d="M18 8Q40 0 62 8Q58 26 40 36Q22 26 18 8Z" fill="url(#cn)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="32" cy="12" rx="8" ry="3.5" fill="#FFF4FA" opacity=".8"/>
    <path d="M40 36v8Q34 58 22 50M40 44Q46 58 58 50" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`),
  blush: svg(300, 60, rad('bl', [[0, '#FF6FA0'], [1, 'rgba(255,138,176,0)']], 0.5, 0.5),
    `<ellipse cx="44" cy="30" rx="42" ry="26" fill="url(#bl)"/><ellipse cx="256" cy="30" rx="42" ry="26" fill="url(#bl)"/>`),
  wreath: svg(320, 130, lin('wv', [[0, '#6CC46A'], [1, '#2E7D3A']]) + rad('wy', [[0, '#FFF3A0'], [1, '#F2B33D']]) + rad('wr', [[0, '#FFD0DE'], [0.6, '#F27BA6'], [1, '#C0406E']]) + rad('wl', [[0, '#E6D8FF'], [1, '#9A7AE0']]),
    `<path d="M8 112Q160 6 312 112" stroke="url(#wv)" stroke-width="9" fill="none" stroke-linecap="round"/>
    ${[[30, 92, -40], [70, 60, -25], [118, 40, -10], [202, 40, 10], [250, 60, 25], [290, 92, 40], [96, 50, 20], [224, 50, -20]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y - 10}" rx="9" ry="16" fill="url(#wv)" stroke="#1E5A28" stroke-width="2" transform="rotate(${r} ${x} ${y})"/>`).join('')}
    ${[[22, 106], [160, 32], [298, 106], [92, 58], [228, 58]].map(([x, y]) => `<g transform="translate(${x} ${y})">${Array.from({ length: 8 }, (_, i) => `<ellipse cx="0" cy="-13" rx="6" ry="11" fill="#FFFFFF" stroke="#D8CCE0" stroke-width="1.5" transform="rotate(${i * 45})"/>`).join('')}<circle r="8" fill="url(#wy)" stroke="#C08A20" stroke-width="2"/></g>`).join('')}
    ${[[56, 80], [264, 80], [126, 40], [194, 40]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="15" fill="url(#wr)" stroke="#A0305A" stroke-width="2.5"/><path d="M-6 2q0-8 7-8q7 1 6 8q-1 6-8 5" stroke="#A0305A" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>`).join('')}
    ${[[42, 98], [278, 98], [160, 52]].map(([x, y]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle cx="0" cy="-6" r="5" fill="url(#wl)" transform="rotate(${a})"/>`).join('')}<circle r="3" fill="#FFE08A"/></g>`).join('')}`),
  halo: svg(220, 70, lin('hg', [[0, '#FFF6C0'], [0.5, '#F8C64A'], [1, '#D9901E']], 1, 0) + '<filter id="gl" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="6"/></filter>',
    `<ellipse cx="110" cy="35" rx="96" ry="22" fill="none" stroke="#FFE08A" stroke-width="18" opacity=".7" filter="url(#gl)"/>
    <ellipse cx="110" cy="35" rx="96" ry="22" fill="none" stroke="url(#hg)" stroke-width="11"/>
    <ellipse cx="110" cy="33" rx="96" ry="22" fill="none" stroke="#FFFDE8" stroke-width="3" opacity=".9"/>`),
  sparkles: svg(320, 120, '',
    `${[[20, 70, 9], [60, 20, 6], [110, 90, 5], [210, 92, 5], [262, 22, 7], [300, 72, 9], [160, 12, 5]].map(([x, y, s]) => `<path d="M${x} ${y - s * 2}l${s * 0.5} ${s * 1.5} ${s * 1.5} ${s * 0.5}-${s * 1.5} ${s * 0.5}-${s * 0.5} ${s * 1.5}-${s * 0.5}-${s * 1.5}-${s * 1.5}-${s * 0.5} ${s * 1.5}-${s * 0.5}z" fill="#FFF6C0" stroke="#F2B33D" stroke-width="1.5"/>`).join('')}`),
  tiara: svg(260, 150, lin('tg', [[0, '#FFFFFF'], [0.35, '#E8ECF6'], [0.7, '#B8C0D4'], [1, '#8088A0']], 1, 1) + rad('tp', [[0, '#FFE0EE'], [0.4, '#FF6FA8'], [1, '#9A1E58']]) + rad('tb', [[0, '#E0F4FF'], [0.5, '#7AB8F0'], [1, '#2A5A9A']]) + rad('tw', [[0, '#FFFFFF'], [1, '#D0D0E0']]) + '<filter id="tgl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>',
    `<path d="M10 140Q130 88 250 140" stroke="url(#tg)" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path d="M10 140Q130 88 250 140" stroke="#FFFFFF" stroke-width="2.5" fill="none" opacity=".9"/>
    <path d="M28 128Q34 92 56 106Q62 66 88 92Q96 48 116 66Q122 30 130 14Q138 30 144 66Q164 48 172 92Q198 66 204 106Q226 92 232 128" fill="none" stroke="url(#tg)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M56 106Q82 100 88 92M204 106Q178 100 172 92M88 92Q110 84 116 66M172 92Q150 84 144 66" fill="none" stroke="url(#tg)" stroke-width="4" stroke-linecap="round"/>
    <path d="M44 118q14-16 28-6M216 118q-14-16-28-6M100 96q10-14 22-8M160 96q-10-14-22-8" fill="none" stroke="#C8D0E0" stroke-width="3" stroke-linecap="round"/>
    <circle cx="130" cy="64" r="26" fill="#FF9DC8" opacity=".55" filter="url(#tgl)"/>
    <path d="M130 52c-10-16-34-6-24 14l24 24 24-24c10-20-14-30-24-14z" fill="url(#tp)" stroke="#6A1040" stroke-width="3"/>
    <path d="M118 56q4-8 12-6" stroke="#FFFFFF" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <circle cx="130" cy="14" r="7" fill="url(#tw)" stroke="#8088A0" stroke-width="2"/>
    ${[[56, 106], [204, 106], [88, 92], [172, 92], [116, 66], [144, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="url(#tb)" stroke="#2A4A7A" stroke-width="1.5"/><circle cx="${x - 2.5}" cy="${y - 2.5}" r="2.2" fill="#FFF"/>`).join('')}
    ${[70, 100, 130, 160, 190].map((x) => `<path d="M${x} ${140 - (1 - ((x - 130) / 120) ** 2) * 26}v12" stroke="#B8C0D4" stroke-width="2"/><circle cx="${x}" cy="${154 - (1 - ((x - 130) / 120) ** 2) * 26}" r="5" fill="url(#tw)" stroke="#A0A6B8" stroke-width="1.2"/>`).join('')}
    <path d="M226 70l3-9 3 9 9 3-9 3-3 9-3-9-9-3z" fill="#FFFFFF"/><path d="M30 76l2-6 2 6 6 2-6 2-2 6-2-6-6-2z" fill="#FFFFFF" opacity=".9"/>`),
  hearts: svg(320, 120, lin('hh', [[0, '#FFB0CC'], [1, '#E2407A']]) + '<filter id="hgl" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>',
    `${[[30, 80, 1, -15], [80, 30, 0.8, 10], [160, 14, 0.7, 0], [242, 34, 0.85, -10], [292, 84, 1, 15]].map(([x, y, s, r]) => `<circle cx="${x}" cy="${y + 2}" r="${16 * s}" fill="#FF7AAA" opacity=".55" filter="url(#hgl)"/><path d="M0 -6c-6-12-24-6-18 8l18 16 18-16c6-14-12-20-18-8z" fill="url(#hh)" stroke="#9A2050" stroke-width="2.5" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/><ellipse cx="${x - 8 * s}" cy="${y - 4 * s}" rx="${4 * s}" ry="${2.5 * s}" fill="#FFF" opacity=".85"/>`).join('')}
    <path d="M120 70l2-6 2 6 6 2-6 2-2 6-2-6-6-2zM204 74l2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#FFFFFF"/>`),
  heartGlasses: svg(260, 100, lin('hl', [[0, '#FF9DC0'], [1, '#D9407A']]) + lin('hf', [[0, '#FF6FA0'], [1, '#A0305A']]),
    `<path d="M66 30c-14-26-58-14-48 18l48 44 48-44c10-32-34-44-48-18z" fill="url(#hl)" fill-opacity=".55" stroke="url(#hf)" stroke-width="8" stroke-linejoin="round"/>
    <path d="M194 30c-14-26-58-14-48 18l48 44 48-44c10-32-34-44-48-18z" fill="url(#hl)" fill-opacity=".55" stroke="url(#hf)" stroke-width="8" stroke-linejoin="round"/>
    <path d="M112 40Q130 30 148 40" stroke="url(#hf)" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M18 34 2 26M242 34 258 26" stroke="url(#hf)" stroke-width="7" stroke-linecap="round"/>
    <path d="M36 32q8-10 20-8M164 32q8-10 20-8" stroke="#FFFFFF" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/>`),
  bow: svg(240, 150, lin('bwg', [[0, '#FFB0CC'], [0.45, '#F05A8E'], [1, '#A8204E']], 1, 1),
    `<path d="M120 75Q80 10 24 22Q2 30 6 78Q10 126 34 130Q82 136 120 75Z" fill="url(#bwg)" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M120 75Q160 10 216 22Q238 30 234 78Q230 126 206 130Q158 136 120 75Z" fill="url(#bwg)" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M110 84 90 146 112 134 122 148 128 86ZM130 84 152 144 132 136 122 148" fill="#C8306A" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M104 70Q70 40 30 52M104 84Q70 100 34 110M136 70Q170 40 210 52M136 84Q170 100 206 110" stroke="#A8204E" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
    ${[[36, 48], [62, 36], [48, 76], [30, 104], [74, 100], [204, 48], [178, 36], [192, 76], [210, 104], [166, 100], [88, 64], [152, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#FFFFFF" opacity=".92"/>`).join('')}
    <ellipse cx="120" cy="76" rx="18" ry="22" fill="#E2407A" stroke="${INK}" stroke-width="4"/>
    <path d="M112 66q8-6 14 2" stroke="#FFD6E6" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M28 40Q46 26 70 28M170 28Q194 26 212 40" stroke="#FFE0EC" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>`),
  mouseEars: svg(320, 150, rad('me', [[0, '#D8D0E0'], [1, '#7E7488']], 0.4, 0.35) + rad('mi', [[0, '#FFE0EC'], [1, '#F28BB2']], 0.5, 0.5),
    `<circle cx="70" cy="72" r="62" fill="url(#me)" stroke="${INK}" stroke-width="5"/><circle cx="74" cy="76" r="40" fill="url(#mi)"/>
    <circle cx="250" cy="72" r="62" fill="url(#me)" stroke="${INK}" stroke-width="5"/><circle cx="246" cy="76" r="40" fill="url(#mi)"/>
    ${strands(['M20 90q-6-10-2-22', 'M24 46q4-12 14-18', 'M118 44q6 8 6 18', 'M300 90q6-10 2-22', 'M296 46q-4-12-14-18', 'M202 44q-6 8-6 18'], '#F4F0F8', 4, 0.8)}
    ${strands(['M62 70q8-10 18-4', 'M258 70q-8-10-18-4', 'M70 96q6 6 14 2', 'M250 96q-6 6-14 2'], '#FFFFFF', 3, 0.6)}
    <path d="M36 44Q48 26 70 22M216 44Q228 26 250 22" stroke="#FFFFFF" stroke-width="6" fill="none" stroke-linecap="round" opacity=".7"/>`),
  mouseNose: svg(60, 60, rad('mn', [[0, '#FFB0CC'], [1, '#D9407A']]),
    `<circle cx="30" cy="26" r="18" fill="url(#mn)" stroke="${INK}" stroke-width="3"/><ellipse cx="24" cy="19" rx="6" ry="3.5" fill="#FFF" opacity=".85"/>`),
  wings: svg(150, 190, lin('wg', [[0, '#FFFFFF'], [0.6, '#F4EEFA'], [1, '#CFC2E0']], 1, 1),
    `${[[0, 0], [10, 34], [18, 66], [24, 98]].map(([dx, dy], i) => `<path d="M140 ${20 + dy}Q${70 - dx} ${-10 + dy * 1.1} ${10 + dx * 0.6} ${40 + dy * 1.3}Q${50 + dx} ${58 + dy * 1.1} ${80 + dx} ${56 + dy}Q${100 + dx * 0.5} ${70 + dy} 140 ${60 + dy}Z" fill="url(#wg)" stroke="#B8A8CC" stroke-width="${3 - i * 0.4}" stroke-linejoin="round"/>`).join('')}
    ${strands(['M130 34Q90 20 40 46', 'M128 70Q92 60 50 86', 'M128 104Q96 96 64 118', 'M126 136Q100 130 76 148'], '#D8CCE6', 2.5, 0.9)}`),
  butterfly: svg(120, 100, lin('bf1', [[0, '#C8A8FF'], [1, '#7A4AD8']], 1, 1) + lin('bf2', [[0, '#FFB0D8'], [1, '#D9408A']], 1, 1),
    `<path d="M58 50Q30 0 8 14Q-4 30 20 50Q4 72 22 86Q44 92 58 58Z" fill="url(#bf1)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M62 50Q90 0 112 14Q124 30 100 50Q116 72 98 86Q76 92 62 58Z" fill="url(#bf2)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="26" cy="30" r="6" fill="#FFFFFF" opacity=".7"/><circle cx="94" cy="30" r="6" fill="#FFFFFF" opacity=".7"/><circle cx="30" cy="70" r="4" fill="#FFE08A"/><circle cx="90" cy="70" r="4" fill="#FFE08A"/>
    <path d="M60 30v52" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M60 30Q52 14 44 10M60 30Q68 14 76 10" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`),
  cheese: svg(100, 80, lin('ch', [[0, '#FFE680'], [1, '#F2B33D']], 1, 1),
    `<path d="M6 70 94 70 94 30 6 70Z" fill="#E0A030" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M6 70 50 10 94 30Z" fill="url(#ch)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="70" cy="52" r="7" fill="#C88A20"/><circle cx="44" cy="62" r="5" fill="#C88A20"/><circle cx="82" cy="40" r="4" fill="#C88A20"/><ellipse cx="50" cy="28" rx="5" ry="3" fill="#C88A20"/>`),
  cheekHearts: svg(300, 60, lin('chh', [[0, '#FFB0CC'], [1, '#E2407A']]),
    `<ellipse cx="44" cy="30" rx="40" ry="24" fill="#FF8AB0" opacity=".35"/><ellipse cx="256" cy="30" rx="40" ry="24" fill="#FF8AB0" opacity=".35"/>
    ${[[44, 32], [256, 32]].map(([x, y]) => `<path d="M0 -4c-4-9-17-4-13 6l13 11 13-11c4-10-9-15-13-6z" fill="url(#chh)" stroke="#9A2050" stroke-width="2" transform="translate(${x} ${y})"/>`).join('')}`),
  shades: svg(240, 50, '',
    `<g fill="#120A14">
      <rect x="0" y="0" width="240" height="10"/>
      <rect x="20" y="10" width="90" height="20"/><rect x="130" y="10" width="90" height="20"/>
      <rect x="30" y="30" width="70" height="10"/><rect x="140" y="30" width="70" height="10"/>
      <rect x="40" y="40" width="50" height="10"/><rect x="150" y="40" width="50" height="10"/>
    </g>
    <g fill="#FFFFFF"><rect x="30" y="10" width="10" height="10"/><rect x="40" y="20" width="10" height="10"/>
      <rect x="140" y="10" width="10" height="10"/><rect x="150" y="20" width="10" height="10"/></g>`),
  crown: svg(240, 196, lin('cg', [[0, '#FFF4C0'], [0.3, '#F8C64A'], [0.65, '#E0A030'], [1, '#9C6414']], 1, 1) + lin('cbnd', [[0, '#FFE08A'], [0.45, '#E8A83A'], [1, '#9C6414']]) + rad('cv', [[0, '#E2405A'], [1, '#6E0E22']], 0.5, 0.3) + rad('gr', [[0, '#FFB0A8'], [0.4, '#E2303C'], [1, '#7A0E18']]) + rad('gb', [[0, '#B0D0FF'], [0.4, '#2F6FD1'], [1, '#0E2A70']]) + rad('gg', [[0, '#B0F5C4'], [0.4, '#22A050'], [1, '#0A4A20']]) + rad('gp', [[0, '#FFFFFF'], [0.6, '#F4EEE8'], [1, '#C8B8B0']]),
    `<path d="M40 144Q36 72 120 60Q204 72 200 144Z" fill="url(#cv)"/>
    <path d="M52 128Q120 84 188 128" stroke="#FF8A9C" stroke-width="3" fill="none" opacity=".5"/>
    <path d="M12 156 16 66 52 114 74 50 98 108 120 30 142 108 166 50 188 114 224 66 228 156Z" fill="url(#cg)" stroke="#7A4A0C" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M24 84 28 132M74 70 76 120M120 52 120 116M166 70 164 120" stroke="#FFF8DC" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <ellipse cx="74" cy="100" rx="7" ry="9" fill="url(#gr)" stroke="#5A0A12" stroke-width="1.5"/><ellipse cx="166" cy="100" rx="7" ry="9" fill="url(#gr)" stroke="#5A0A12" stroke-width="1.5"/>
    <path d="M120 2v28M108 14h24" stroke="#7A4A0C" stroke-width="11" stroke-linecap="round"/>
    <path d="M120 2v28M108 14h24" stroke="#F8C64A" stroke-width="6" stroke-linecap="round"/>
    ${[[16, 66], [74, 50], [166, 50], [224, 66], [120, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="url(#gp)" stroke="#7A4A0C" stroke-width="2.5"/><circle cx="${x - 3}" cy="${y - 3}" r="2.5" fill="#FFFFFF"/>`).join('')}
    <rect x="8" y="126" width="224" height="40" rx="9" fill="url(#cbnd)" stroke="#7A4A0C" stroke-width="4.5"/>
    ${Array.from({ length: 18 }, (_, i) => `<circle cx="${18 + i * 12}" cy="132" r="4" fill="url(#gp)" stroke="#9C7A50" stroke-width="1"/>`).join('')}
    ${[[40, 'gg', 10], [80, 'gr', 11], [120, 'gb', 14], [160, 'gr', 11], [200, 'gg', 10]].map(([x, g, r]) => `<ellipse cx="${x}" cy="152" rx="${r}" ry="${r * 0.8}" fill="url(#${g})" stroke="#3A1C10" stroke-width="2"/><ellipse cx="${x - r * 0.35}" cy="${152 - r * 0.3}" rx="${r * 0.35}" ry="${r * 0.2}" fill="#FFFFFF" opacity=".8"/>`).join('')}
    ${[60, 100, 140, 180].map((x) => `<path d="M${x} 146l4 6-4 6-4-6z" fill="#FFFFFF" stroke="#9C7A50" stroke-width="1"/>`).join('')}
    <path d="M16 162h208" stroke="#5A3408" stroke-width="2" opacity=".5"/>
    <path d="M206 86l3-8 3 8 8 3-8 3-3 8-3-8-8-3z" fill="#FFFFFF" opacity=".95"/><path d="M34 108l2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#FFFFFF" opacity=".85"/>`),
};

// icon — малюнок на кнопці вибору; side — у чийому наборі маска
export const MASKS = [
  { k: 'pirate', side: 'vin', name: 'Пират', icon: 'tricorn', parts: [
    { art: 'blackBeard', x: 0, y: 1.5, w: 2.4 },
    { art: 'blackMoustache', x: 0, y: 0.86, w: 1.3 },
    { art: 'patch', x: -0.23, y: -0.09, w: 1.8 },
    { art: 'tricorn', x: 0, y: -1.38, w: 3.1 },
    { art: 'parrot', x: 1.85, y: 1.4, w: 1.25 },
  ] },
  { k: 'viking', side: 'vin', name: 'Викинг', icon: 'helmet', parts: [
    { art: 'redBeard', x: 0, y: 1.8, w: 2.4 },
    { art: 'redMoustache', x: 0, y: 0.9, w: 1.5 },
    { art: 'helmet', x: 0, y: -1.4, w: 3.2 },
  ] },
  { k: 'cowboy', side: 'vin', name: 'Ковбой', icon: 'stetson', parts: [
    { art: 'horseshoe', x: 0, y: 1.32, w: 1.5 },
    { art: 'straw', x: 0.95, y: 1.05, w: 1.2 },
    { art: 'stetson', x: 0, y: -1.5, w: 3.8 },
  ] },
  { k: 'gent', side: 'vin', name: 'Джентльмен', icon: 'topHat', parts: [
    { art: 'curly', x: 0, y: 0.88, w: 1.8 },
    { art: 'monocle', x: 0.57, y: 0.27, w: 0.95 },
    { art: 'topHat', x: 0, y: -1.75, w: 2.1 },
  ] },
  { k: 'hero', side: 'vin', name: 'Ночной герой', icon: 'cowl', parts: [
    { art: 'cowl', x: 0, y: -0.9, w: 2.8 },
  ] },
  { k: 'cat', side: 'vona', name: 'Котик', icon: 'catEars', parts: [
    { art: 'blush', x: 0, y: 0.78, w: 2.3 },
    { art: 'whiskers', x: 0, y: 0.84, w: 2.6 },
    { art: 'catNose', x: 0, y: 0.72, w: 0.6 },
    { art: 'catEars', x: 0, y: -1.85, w: 3.0 },
  ] },
  { k: 'bunny', side: 'vin', name: 'Зайчик', icon: 'bunnyEars', parts: [
    { art: 'teeth', x: 0, y: 1.28, w: 0.42 },
    { art: 'bunnyNose', x: 0, y: 0.62, w: 0.36 },
    { art: 'bunnyEars', x: 0, y: -2.4, w: 1.9 },
  ] },
  { k: 'shades', side: 'vin', name: 'Крутые очки', icon: 'shades', parts: [
    { art: 'shades', x: 0, y: 0.05, w: 2.0, drop: true },
  ] },
  { k: 'crown', side: 'vin', name: 'Корона', icon: 'crown', parts: [
    { art: 'crown', x: 0.12, y: -1.9, w: 2.25, rot: -0.12 },
  ] },
  { k: 'wreath', side: 'vona', name: 'Веночек', icon: 'wreath', parts: [
    { art: 'blush', x: 0, y: 0.78, w: 2.3 },
    { art: 'wreath', x: 0, y: -1.25, w: 3.3 },
    { art: 'butterfly', x: 1.35, y: -1.95, w: 0.75, rot: 0.3 },
  ] },
  { k: 'halo', side: 'vona', name: 'Ангел', icon: 'halo', parts: [
    { art: 'wings', x: -1.75, y: 0.35, w: 1.5, rot: -0.1 },
    { art: 'wings', x: 1.75, y: 0.35, w: 1.5, rot: 0.1, flip: true },
    { art: 'sparkles', x: 0, y: -1.4, w: 3.4 },
    { art: 'halo', x: 0, y: -2.3, w: 2.1 },
  ] },
  { k: 'princess', side: 'vona', name: 'Принцесса', icon: 'tiara', parts: [
    { art: 'blush', x: 0, y: 0.78, w: 2.3 },
    { art: 'sparkles', x: 0, y: -1.8, w: 3.4 },
    { art: 'tiara', x: 0, y: -1.5, w: 2.5 },
  ] },
  { k: 'hearts', side: 'vona', name: 'Сердечки', icon: 'heartGlasses', parts: [
    { art: 'cheekHearts', x: 0, y: 0.8, w: 2.4 },
    { art: 'hearts', x: 0, y: -2.1, w: 3.2 },
    { art: 'heartGlasses', x: 0, y: 0.08, w: 2.3, drop: true },
  ] },
  { k: 'bow', side: 'vona', name: 'Бантик', icon: 'bow', parts: [
    { art: 'blush', x: 0, y: 0.78, w: 2.3 },
    { art: 'bow', x: 0.55, y: -1.65, w: 1.6, rot: 0.25 },
  ] },
  { k: 'mouse', side: 'vona', name: 'Мышка', icon: 'mouseEars', parts: [
    { art: 'blush', x: 0, y: 0.78, w: 2.3 },
    { art: 'whiskers', x: 0, y: 0.84, w: 2.4 },
    { art: 'mouseNose', x: 0, y: 0.66, w: 0.42 },
    { art: 'cheese', x: 0.75, y: 1.35, w: 0.65, rot: -0.2 },
    { art: 'mouseEars', x: 0, y: -1.9, w: 3.2 },
  ] },
];
