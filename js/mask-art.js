// Малюнки масок і де кожна частина сидить на обличчі. Одиниця — відстань між очима (d); початок — між очима,
// x — уздовж лінії очей (праворуч на кадрі), y — донизу: ніс ≈ 0.65, рот ≈ 1.1, підборіддя ≈ 1.8, маківка ≈ −1.9.
// Частина: art — малюнок, x/y — де центр, w — ширина, rot — нахил (рад), flip — дзеркально, drop — «падає» згори
const INK = '#3A1C35';
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

export const ART = {
  tricorn: svg(320, 170, `
    <path d="M136 84 184 98M184 84 136 98" stroke="#FFF4FA" stroke-width="8" stroke-linecap="round"/>
    <path d="M70 104Q78 22 160 18Q242 22 250 104Z" fill="#2B1B2E" stroke="${INK}" stroke-width="4"/>
    <path d="M6 112Q40 58 92 78Q160 102 228 78Q280 58 314 112Q240 142 160 134Q80 142 6 112Z" fill="#1E1222" stroke="#F2B33D" stroke-width="6" stroke-linejoin="round"/>
    <path d="M140 92 180 104M180 92 140 104" stroke="#FFF4FA" stroke-width="7" stroke-linecap="round"/>
    <path d="M142 62a18 18 0 0 1 36 0q0 10-6 14v6h-24v-6q-6-4-6-14z" fill="#FFF4FA"/>
    <circle cx="153" cy="62" r="4.5" fill="#1E1222"/><circle cx="167" cy="62" r="4.5" fill="#1E1222"/>
    <path d="M154 76v6M160 76v6M166 76v6" stroke="#1E1222" stroke-width="2"/>`),
  patch: svg(200, 140, `
    <path d="M0 62 200 2" stroke="#1E1222" stroke-width="7" stroke-linecap="round"/>
    <ellipse cx="70" cy="80" rx="44" ry="38" fill="#1E1222" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="58" cy="68" rx="12" ry="7" fill="#FFF4FA" opacity=".22"/>`),
  blackBeard: svg(260, 220, `
    <path d="M10 20Q0 120 60 180Q130 240 200 180Q260 120 250 20Q230 70 190 82Q130 62 70 82Q30 70 10 20Z" fill="#1E1222" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M90 140q10 22 4 44M130 150q4 24-2 46M170 140q-10 22-4 44M56 112q4 22 14 36M204 112q-4 22-14 36" stroke="#4A3550" stroke-width="5" stroke-linecap="round" fill="none"/>`),
  blackMoustache: svg(200, 70, `
    <path d="M100 18Q70 0 40 18Q15 34 2 30Q20 62 60 52Q90 44 100 32Q110 44 140 52Q180 62 198 30Q185 34 160 18Q130 0 100 18Z" fill="#1E1222" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`),
  parrot: svg(140, 190, `
    <path d="M58 150Q40 186 30 190L58 186Q66 172 70 156Z" fill="#2F6FD1"/>
    <ellipse cx="70" cy="112" rx="40" ry="54" fill="#2FA84F" stroke="${INK}" stroke-width="4"/>
    <path d="M44 92Q30 130 58 158Q74 128 64 96Z" fill="#1F7F3A"/>
    <circle cx="78" cy="52" r="32" fill="#E2453C" stroke="${INK}" stroke-width="4"/>
    <path d="M104 42Q134 48 114 76Q106 66 100 60Z" fill="#F2B33D" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="84" cy="44" r="9" fill="#FFF4FA"/><circle cx="86" cy="44" r="4.5" fill="#1E1222"/>
    <path d="M56 162v14M76 162v14" stroke="#F2B33D" stroke-width="5" stroke-linecap="round"/>`),
  helmet: svg(340, 200, `
    <path d="M78 122Q20 112 12 28Q42 82 94 92Z" fill="#F4E7C8" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M262 122Q320 112 328 28Q298 82 246 92Z" fill="#F4E7C8" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M70 150Q70 40 170 36Q270 40 270 150Z" fill="#9AA3AE" stroke="${INK}" stroke-width="4"/>
    <path d="M110 70Q140 50 170 48" stroke="#E6EBF0" stroke-width="8" stroke-linecap="round" fill="none"/>
    <rect x="162" y="38" width="16" height="104" fill="#7C8590"/>
    <rect x="62" y="136" width="216" height="28" rx="9" fill="#6E7782" stroke="${INK}" stroke-width="4"/>
    <circle cx="96" cy="150" r="5" fill="#C9D0D8"/><circle cx="140" cy="150" r="5" fill="#C9D0D8"/><circle cx="200" cy="150" r="5" fill="#C9D0D8"/><circle cx="244" cy="150" r="5" fill="#C9D0D8"/>`),
  redBeard: svg(260, 290, `
    <path d="M10 20Q0 120 60 180Q130 240 200 180Q260 120 250 20Q230 70 190 82Q130 62 70 82Q30 70 10 20Z" fill="#C8582B" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M84 196q-12 16 0 30q-12 16 0 30q-8 10 0 18M176 196q12 16 0 30q12 16 0 30q8 10 0 18" stroke="#C8582B" stroke-width="22" stroke-linecap="round" fill="none"/>
    <path d="M84 196q-12 16 0 30q-12 16 0 30M176 196q12 16 0 30q12 16 0 30" stroke="#E07A45" stroke-width="6" stroke-linecap="round" fill="none"/>
    <rect x="72" y="262" width="26" height="9" rx="4" fill="#6E7782"/><rect x="162" y="262" width="26" height="9" rx="4" fill="#6E7782"/>
    <path d="M60 110q10 30 30 46M200 110q-10 30-30 46M130 150v40" stroke="#E07A45" stroke-width="6" stroke-linecap="round" fill="none"/>`),
  redMoustache: svg(220, 80, `
    <path d="M110 16Q76 0 44 18Q16 34 4 70Q30 50 64 50Q94 46 110 30Q126 46 156 50Q190 50 216 70Q204 34 176 18Q144 0 110 16Z" fill="#C8582B" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`),
  stetson: svg(380, 190, `
    <path d="M110 122Q104 40 140 28Q170 50 190 34Q210 50 240 28Q276 40 270 122Z" fill="#8A5A35" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M190 40v70" stroke="#6E4428" stroke-width="5" stroke-linecap="round"/>
    <rect x="108" y="104" width="164" height="18" fill="${INK}"/>
    <path d="M4 132Q20 100 60 118Q190 150 320 118Q360 100 376 132Q350 170 190 170Q30 170 4 132Z" fill="#A06A3F" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M40 134Q190 162 340 134" stroke="#C48A55" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  horseshoe: svg(200, 200, `
    <path d="M30 190V62Q30 30 100 30Q170 30 170 62V190H146V68Q146 54 100 54Q54 54 54 68V190Z" fill="#5A3A22" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`),
  straw: svg(170, 44, `
    <path d="M2 38 132 12" stroke="#E9C46A" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="146" cy="9" rx="14" ry="6" fill="#E9C46A" transform="rotate(-12 146 9)"/>
    <ellipse cx="132" cy="22" rx="11" ry="5" fill="#E0B451" transform="rotate(28 132 22)"/>
    <ellipse cx="124" cy="4" rx="11" ry="5" fill="#E0B451" transform="rotate(-42 124 4)"/>`),
  topHat: svg(220, 260, `
    <rect x="42" y="10" width="136" height="206" rx="12" fill="#241629" stroke="${INK}" stroke-width="4"/>
    <rect x="58" y="22" width="12" height="130" rx="6" fill="#4A3550"/>
    <rect x="42" y="160" width="136" height="32" fill="#C9364F"/>
    <ellipse cx="110" cy="220" rx="106" ry="24" fill="#1A0F1E" stroke="${INK}" stroke-width="4"/>`),
  monocle: svg(140, 200, `
    <path d="M60 108Q70 150 112 168Q128 178 122 198" stroke="#F2B33D" stroke-width="3" fill="none" stroke-dasharray="7 5"/>
    <circle cx="60" cy="60" r="48" fill="#FFFFFF" fill-opacity=".16" stroke="#F2B33D" stroke-width="9"/>
    <path d="M34 44Q44 28 62 26" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  curly: svg(260, 80, `
    <path d="M130 30Q100 8 70 26Q40 44 26 30Q12 14 26 8Q12 4 6 20Q2 48 40 56Q90 62 130 42Q170 62 220 56Q258 48 254 20Q248 4 234 8Q248 14 234 30Q220 44 190 26Q160 8 130 30Z" fill="#3B2418" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`),
  catEars: svg(300, 150, `
    <path d="M22 142Q28 42 72 8Q114 50 134 124Z" fill="#F0A04B" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M46 126Q52 66 74 38Q98 70 110 116Z" fill="#F7B8D2"/>
    <path d="M278 142Q272 42 228 8Q186 50 166 124Z" fill="#F0A04B" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M254 126Q248 66 226 38Q202 70 190 116Z" fill="#F7B8D2"/>`),
  catNose: svg(60, 46, `
    <path d="M6 8Q30 0 54 8Q50 28 30 42Q10 28 6 8Z" fill="#F27BA6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="22" cy="12" rx="7" ry="3.5" fill="#FFF4FA" opacity=".6"/>`),
  whiskers: svg(300, 80, `
    <path d="M110 30 10 12M110 40 4 42M110 50 12 72M190 30 290 12M190 40 296 42M190 50 288 72" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`),
  bunnyEars: svg(260, 300, `
    <ellipse cx="78" cy="150" rx="46" ry="140" fill="#FFFFFF" stroke="#C9B6D6" stroke-width="5" transform="rotate(-12 78 150)"/>
    <ellipse cx="78" cy="160" rx="22" ry="108" fill="#F7B8D2" transform="rotate(-12 78 160)"/>
    <ellipse cx="182" cy="150" rx="46" ry="140" fill="#FFFFFF" stroke="#C9B6D6" stroke-width="5" transform="rotate(12 182 150)"/>
    <ellipse cx="182" cy="160" rx="22" ry="108" fill="#F7B8D2" transform="rotate(12 182 160)"/>`),
  bunnyNose: svg(50, 36, `<ellipse cx="25" cy="18" rx="21" ry="14" fill="#F27BA6" stroke="${INK}" stroke-width="3"/>`),
  teeth: svg(80, 70, `
    <rect x="6" y="4" width="32" height="58" rx="8" fill="#FFFFFF" stroke="${INK}" stroke-width="4"/>
    <rect x="42" y="4" width="32" height="58" rx="8" fill="#FFFFFF" stroke="${INK}" stroke-width="4"/>`),
  dogEar: svg(120, 240, `
    <path d="M70 2Q120 12 110 120Q104 210 60 236Q10 230 8 140Q0 40 70 2Z" fill="#8B5A3C" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M66 34Q94 50 88 130Q84 190 60 212Q34 200 32 140Q30 70 66 34Z" fill="#6E4430"/>`),
  dogIcon: svg(200, 170, `
    <path d="M52 8Q92 14 86 80Q82 140 50 158Q14 152 12 96Q8 30 52 8Z" fill="#8B5A3C" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M148 8Q108 14 114 80Q118 140 150 158Q186 152 188 96Q192 30 148 8Z" fill="#8B5A3C" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M70 92Q100 72 130 92Q134 112 100 128Q66 112 70 92Z" fill="#2A1A22" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M86 136H114Q116 160 100 168Q84 160 86 136Z" fill="#F27BA6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`),
  dogNose: svg(100, 72, `
    <path d="M10 22Q50-4 90 22Q94 46 50 68Q6 46 10 22Z" fill="#2A1A22" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="38" cy="20" rx="12" ry="6" fill="#FFF4FA" opacity=".55"/>`),
  tongue: svg(80, 110, `
    <path d="M6 2H74Q80 70 40 106Q0 70 6 2Z" fill="#F27BA6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M40 14V70" stroke="#D9567F" stroke-width="5" stroke-linecap="round"/>`),
  shades: svg(240, 50, `
    <g fill="#120A14">
      <rect x="0" y="0" width="240" height="10"/>
      <rect x="20" y="10" width="90" height="20"/><rect x="130" y="10" width="90" height="20"/>
      <rect x="30" y="30" width="70" height="10"/><rect x="140" y="30" width="70" height="10"/>
      <rect x="40" y="40" width="50" height="10"/><rect x="150" y="40" width="50" height="10"/>
    </g>
    <g fill="#FFFFFF"><rect x="30" y="10" width="10" height="10"/><rect x="40" y="20" width="10" height="10"/>
      <rect x="140" y="10" width="10" height="10"/><rect x="150" y="20" width="10" height="10"/></g>`),
  crown: svg(220, 150, `
    <path d="M10 140 14 40 60 92 110 14 160 92 206 40 210 140Z" fill="#F2B33D" stroke="#9C6A14" stroke-width="5" stroke-linejoin="round"/>
    <rect x="12" y="110" width="196" height="30" rx="6" fill="#E0A030" stroke="#9C6A14" stroke-width="4"/>
    <circle cx="60" cy="125" r="9" fill="#E2453C"/><circle cx="110" cy="125" r="11" fill="#2F6FD1"/><circle cx="160" cy="125" r="9" fill="#2FA84F"/>
    <circle cx="14" cy="40" r="10" fill="#FFE08A" stroke="#9C6A14" stroke-width="3"/><circle cx="110" cy="14" r="11" fill="#FFE08A" stroke="#9C6A14" stroke-width="3"/><circle cx="206" cy="40" r="10" fill="#FFE08A" stroke="#9C6A14" stroke-width="3"/>
    <path d="M44 70 52 100" stroke="#FFE9B0" stroke-width="6" stroke-linecap="round"/>`),
};

// icon — малюнок на кнопці вибору
export const MASKS = [
  { k: 'pirate', name: 'Пират', icon: 'tricorn', parts: [
    { art: 'blackBeard', x: 0, y: 1.46, w: 2.4 },
    { art: 'blackMoustache', x: 0, y: 0.86, w: 1.3 },
    { art: 'patch', x: -0.23, y: -0.09, w: 1.8 },
    { art: 'tricorn', x: 0, y: -1.43, w: 3.1 },
    { art: 'parrot', x: 1.85, y: 1.4, w: 1.2 },
  ] },
  { k: 'viking', name: 'Викинг', icon: 'helmet', parts: [
    { art: 'redBeard', x: 0, y: 1.74, w: 2.4 },
    { art: 'redMoustache', x: 0, y: 0.9, w: 1.5 },
    { art: 'helmet', x: 0, y: -1.45, w: 3.2 },
  ] },
  { k: 'cowboy', name: 'Ковбой', icon: 'stetson', parts: [
    { art: 'horseshoe', x: 0, y: 1.32, w: 1.5 },
    { art: 'straw', x: 0.95, y: 1.05, w: 1.2 },
    { art: 'stetson', x: 0, y: -1.58, w: 3.8 },
  ] },
  { k: 'gent', name: 'Джентльмен', icon: 'topHat', parts: [
    { art: 'curly', x: 0, y: 0.88, w: 1.8 },
    { art: 'monocle', x: 0.57, y: 0.27, w: 0.95 },
    { art: 'topHat', x: 0, y: -1.84, w: 2.1 },
  ] },
  { k: 'cat', name: 'Котик', icon: 'catEars', parts: [
    { art: 'whiskers', x: 0, y: 0.82, w: 2.6 },
    { art: 'catNose', x: 0, y: 0.62, w: 0.42 },
    { art: 'catEars', x: 0, y: -2.05, w: 2.9 },
  ] },
  { k: 'bunny', name: 'Зайчик', icon: 'bunnyEars', parts: [
    { art: 'teeth', x: 0, y: 1.28, w: 0.42 },
    { art: 'bunnyNose', x: 0, y: 0.62, w: 0.36 },
    { art: 'bunnyEars', x: 0, y: -2.6, w: 1.9 },
  ] },
  { k: 'dog', name: 'Пёс', icon: 'dogIcon', parts: [
    { art: 'tongue', x: 0, y: 1.48, w: 0.55 },
    { art: 'dogNose', x: 0, y: 0.6, w: 0.6 },
    { art: 'dogEar', x: -1.3, y: 0.05, w: 0.95, rot: 0.12 },
    { art: 'dogEar', x: 1.3, y: 0.05, w: 0.95, rot: -0.12, flip: true },
  ] },
  { k: 'shades', name: 'Крутые очки', icon: 'shades', parts: [
    { art: 'shades', x: 0, y: 0.05, w: 2.0, drop: true },
  ] },
  { k: 'crown', name: 'Корона', icon: 'crown', parts: [
    { art: 'crown', x: 0.2, y: -2.0, w: 1.9, rot: -0.17 },
  ] },
];
