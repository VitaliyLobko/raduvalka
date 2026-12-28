// Значки ігор у плитках «🎲 Игры» — свої SVG замість емодзі (емодзі на різних телефонах різні й дрібні).
// Кольори — з CSS (.game-icon …): у неї світла плашка, у нього темна бірюзова із золотом
const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
const heart = (x, y, k, cls) => `<path class="${cls}" transform="translate(${x} ${y}) scale(${k})" d="M0 3.2C-2.4.6-6.4-1.2-6.4-4.6-6.4-7.2-3.2-8.4 0-5.6 3.2-8.4 6.4-7.2 6.4-4.6 6.4-1.2 2.4.6 0 3.2Z"/>`;
// ♂ і ♀ — кільце з вістрям чи хрестиком
const he = (x, y, r) => `<g class="gi-he"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x + r * 0.7} ${y - r * 0.7}l${r * 0.9} ${-r * 0.9}m${-r * 0.75} 0h${r * 0.75}v${r * 0.75}"/></g>`;
const she = (x, y, r) => `<g class="gi-she"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x} ${y + r}v${r * 1.1}m${-r * 0.55} ${-r * 0.5}h${r * 1.1}"/></g>`;

export const GAME_ICONS = {
  // Відро попкорну зі смужками
  film: svg(`
    <g fill="#FFE9B0" stroke="#D9A441" stroke-width="1.6"><circle cx="20" cy="22" r="7"/><circle cx="44" cy="22" r="7"/><circle cx="27" cy="14" r="7.5"/><circle cx="38" cy="14" r="7"/><circle cx="32" cy="22" r="8"/></g>
    <path d="M13 26h38l-5 32H18z" fill="#FFF6E6"/><path d="M13 26h8l3 32h-6zM28 26h8v32h-6zM43 26h8l-5 32h-5z" fill="#D9405A"/><path d="M13 26h38" stroke="#A82A44" stroke-width="2.4" stroke-linecap="round"/>`),
  // Камінець, ножиці й аркушик
  rps: svg(`
    <path class="gi-paper" d="M30 10h16l6 6v22H30z"/><path class="gi-fold" d="M46 10v6h6"/><path class="gi-lines" d="M34 22h12M34 28h12M34 34h8"/>
    <ellipse class="gi-rock" cx="20" cy="44" rx="13" ry="10"/><path class="gi-shine" d="M13 40c2-3 5-4 8-4"/>
    <g class="gi-scissors"><circle cx="40" cy="52" r="4.5"/><circle cx="52" cy="48" r="4.5"/><path d="M43 49 56 34M48 46 38 31"/></g>`),
  // Сітка 3×3: три ♂ по діагоналі під золотою лінією перемоги, ♀ — у кутах
  ttt: svg(`
    <path class="gi-grid" d="M24 8v48M40 8v48M8 24h48M8 40h48"/>
    ${he(15.5, 16.5, 4.5)}${he(31.5, 32.5, 4.5)}${he(47.5, 48.5, 4.5)}${she(48, 13.5, 4.2)}${she(16, 45.5, 4.2)}
    <path class="gi-strike" d="M10 10 54 54"/>`),
  // Дошка з фішками, одна падає згори
  c4: svg(`
    <rect class="gi-board" x="6" y="22" width="52" height="36" rx="7"/>
    ${[0, 1, 2, 3].map((c) => [0, 1, 2].map((r) => {
    const cls = (c === 1 && r === 2) || (c === 2 && r >= 1) ? 'gi-red' : (c === 0 && r === 2) || (c === 3 && r === 2) || (c === 1 && r === 1) ? 'gi-blue' : 'gi-hole';
    return `<circle class="${cls}" cx="${14 + c * 12}" cy="${30 + r * 11}" r="4.6"/>`;
  }).join('')).join('')}
    <circle class="gi-blue" cx="50" cy="11" r="4.6"/><path class="gi-motion" d="M44 6v6M56 6v6"/>`),
  // Кораблик з вітрилом-серцем на хвилях і зірочка
  bs: svg(`
    <path class="gi-wave" d="M4 50c5-3 9-3 14 0s9 3 14 0 9-3 14 0 9 3 14 0"/><path class="gi-wave is-far" d="M10 58c5-3 9-3 14 0s9 3 14 0 9-3 14 0"/>
    <path class="gi-hull" d="M12 40h40l-6 9H18z"/><path class="gi-deck" d="M16 43h32"/>
    <path class="gi-mast" d="M32 40V12"/>${heart(32, 27, 2.6, 'gi-sail')}<path class="gi-flag" d="M32 12l7 2.5-7 2.5z"/>
    <path class="gi-star" d="M52 8l1.6 3.4 3.4 1.6-3.4 1.6L52 18l-1.6-3.4L47 13l3.4-1.6z"/>`),
  // Точки 4×4: дві замкнуті клітинки — синя (його) і червона (її), між ними ще кілька рисочок
  db: svg(`
    <path class="gi-db-he" d="M10 10H24V24H10Z"/><path class="gi-db-she" d="M38 38H52V52H38Z"/>
    <path class="gi-db-line" d="M24 24H38M38 10V24M10 38V52M52 10H38"/>
    ${[10, 24, 38, 52].map((y) => [10, 24, 38, 52].map((x) => `<circle class="gi-dot" cx="${x}" cy="${y}" r="2.6"/>`).join('')).join('')}
  `),
  // Чотири карточки: дві відкриті з лапкою (пара), дві сорочкою
  mm: svg(`
    <rect class="gi-card" x="8" y="8" width="21" height="21" rx="4"/><rect class="gi-card-up" x="35" y="8" width="21" height="21" rx="4"/>
    <rect class="gi-card-up" x="8" y="35" width="21" height="21" rx="4"/><rect class="gi-card" x="35" y="35" width="21" height="21" rx="4"/>
    <g class="gi-paw"><ellipse cx="45.5" cy="21" rx="4.3" ry="3.6"/><circle cx="40.6" cy="15.6" r="1.9"/><circle cx="44" cy="12.6" r="1.9"/><circle cx="47.4" cy="12.6" r="1.9"/><circle cx="50.6" cy="15.6" r="1.9"/></g>
    <g class="gi-paw"><ellipse cx="18.5" cy="48" rx="4.3" ry="3.6"/><circle cx="13.6" cy="42.6" r="1.9"/><circle cx="17" cy="39.6" r="1.9"/><circle cx="20.4" cy="39.6" r="1.9"/><circle cx="23.6" cy="42.6" r="1.9"/></g>
    <path class="gi-card-dot" d="M18.5 18.5h.01M45.5 45.5h.01"/>`),
  // Чотири шматочки пазла: його й її кольору, четвертий — золотий, піднятий над рештою
  jig: svg(`
    <g class="gi-jig-a" fill="#C9B6F2"><rect x="8" y="8" width="22" height="22" rx="3"/><circle cx="31" cy="19" r="4.5"/></g>
    <g class="gi-he-fill" fill="#3E8FE0"><rect x="8" y="34" width="22" height="22" rx="3"/><circle cx="19" cy="33" r="4.5"/></g>
    <g class="gi-she-fill" fill="#E5486F"><rect x="34" y="34" width="22" height="22" rx="3"/><circle cx="33" cy="45" r="4.5"/></g>
    <g class="gi-jig-up" fill="#E0A93A" transform="rotate(12 47 18)"><rect x="36" y="6" width="22" height="22" rx="3"/><circle cx="47" cy="29" r="4.5"/></g>`),
  // Лотерейний білет із зубчиками: дві клітинки стерті (🎁 і 🙏), одна ще під золотом
  ticket: svg(`
    <path class="gi-tk" d="M6 18a4 4 0 0 1 4-4h44a4 4 0 0 1 4 4v6a5 5 0 0 0 0 10v6a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-6a5 5 0 0 0 0-10z" fill="#C9B6F2"/>
    <rect class="gi-tk-cell" x="12" y="21" width="12" height="16" rx="2" fill="#fff"/>${heart(18, 30, 0.75, 'gi-heart-a')}
    <rect class="gi-tk-cell" x="26" y="21" width="12" height="16" rx="2" fill="#fff"/><path class="gi-star" d="M32 24l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z"/>
    <rect class="gi-jig-up" x="40" y="21" width="12" height="16" rx="2" fill="#E0A93A"/><path class="gi-tk-scratch" d="M42 33l8-8" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>`),
  // Дверця сейфа з кодовим диском, у диску — серце
  safe: svg(`
    <rect class="gi-tk" x="8" y="10" width="48" height="44" rx="6" fill="#C9B6F2"/><rect class="gi-tk-cell" x="13" y="15" width="38" height="34" rx="4" fill="#fff"/>
    <circle class="gi-jig-up" cx="32" cy="32" r="11" fill="#E0A93A"/>${heart(32, 33, 0.9, 'gi-heart-a')}
    <path class="gi-tk" d="M32 18v3M32 43v3M18 32h3M43 32h3" stroke="#C9B6F2" stroke-width="2" stroke-linecap="round"/>
    <rect class="gi-jig-up" x="14" y="54" width="8" height="4" rx="1" fill="#E0A93A"/><rect class="gi-jig-up" x="42" y="54" width="8" height="4" rx="1" fill="#E0A93A"/>`),
  // Дві карти таро віялом: задня — сорочка, на передній — місяць і серце
  tarot: svg(`
    <rect class="gi-tk" x="9" y="13" width="26" height="40" rx="4" fill="#C9B6F2" transform="rotate(-14 22 33)"/>
    <g transform="rotate(10 40 32)"><rect class="gi-jig-up" x="26" y="10" width="28" height="44" rx="4" fill="#E0A93A"/>
    <rect class="gi-tk-cell" x="29" y="13" width="22" height="38" rx="3" fill="#fff"/>
    <path class="gi-tk" d="M43 18a8 8 0 1 0 0 16 10 10 0 0 1 0-16z" fill="#C9B6F2"/>${heart(40, 42, 0.8, 'gi-heart-a')}</g>`),
  // Два сердечка одне на одному й іскорка — «совпало»
  same: svg(`
    ${heart(25, 34, 3.4, 'gi-heart-a')}${heart(39, 36, 3.4, 'gi-heart-b')}
    <path class="gi-star" d="M50 8l1.6 3.4 3.4 1.6-3.4 1.6L50 18l-1.6-3.4L45 13l3.4-1.6z"/><path class="gi-spark" d="M12 12l2 2M14 12l-2 2"/>`),
  // Полумʼя, а в ньому серце — «тільки для вас двох»
  // Кольори ще й атрибутами: телефон, що взяв новий значок раніше за нові стилі, не намалює полуницю чорною
  hot: svg(`
    <path class="gi-flame" fill="#F07A2E" d="M32 58c-11 0-19-7.5-19-18 0-8 5-13 9-18 1 4 3 6 5 7-1-8 3-16 10-21-1 7 3 11 7 16 4 5 7 9 7 16 0 10.5-8 18-19 18Z"/>
    <path class="gi-flame-in" fill="#E0A93A" transform="translate(0 -13)" d="M32 56c-6 0-10.5-4.2-10.5-10 0-4.5 3-7.5 5.5-10.5.5 2.5 2 4 3.5 4.5-.5-4.5 2-9 5.5-11.5-.3 4 1.7 6.5 3.7 9 2 2.6 3.3 5 3.3 8.5 0 5.8-4.5 10-11 10Z"/>
    <path class="gi-berry" fill="#E0314F" d="M32 60C24.5 57 17.5 47.5 18.5 38c.5-4.8 4.8-7.4 8.6-6.6 1.8.4 3.3 1 4.9 1s3.1-.6 4.9-1c3.8-.8 8.1 1.8 8.6 6.6 1 9.5-6 19-13.5 22Z"/>
    <g class="gi-seed" fill="#FFE08A"><ellipse cx="25" cy="39" rx="1" ry="1.5"/><ellipse cx="32" cy="38" rx="1" ry="1.5"/><ellipse cx="39" cy="39" rx="1" ry="1.5"/><ellipse cx="28.5" cy="45" rx="1" ry="1.5"/><ellipse cx="35.5" cy="45" rx="1" ry="1.5"/><ellipse cx="23.5" cy="45.5" rx="1" ry="1.5"/><ellipse cx="40.5" cy="45.5" rx="1" ry="1.5"/><ellipse cx="32" cy="51" rx="1" ry="1.5"/><ellipse cx="28" cy="52.5" rx="1" ry="1.5"/><ellipse cx="36" cy="52.5" rx="1" ry="1.5"/></g>
    <path class="gi-leaf" fill="#3FAE5A" d="M32 35.5c-3.4-.4-7.6-.6-10.4-3 3.2-1.2 6-1.3 8.2-.7-1.5-1.9-2-4-1.4-6.4 2.2 1.3 3.3 3 3.6 5 .3-2 1.4-3.7 3.6-5 .6 2.4.1 4.5-1.4 6.4 2.2-.6 5-.5 8.2.7-2.8 2.4-7 2.6-10.4 3Z"/>
    <path class="gi-star" fill="#E0A93A" d="M52 8l1.4 3 3 1.4-3 1.4L52 17l-1.4-3.2-3-1.4 3-1.4z"/>`),
  // Велика полуниця і золота хмаринка з «?» — «хто знає більше»
  berry: svg(`
    <g transform="translate(-13 -20) scale(1.25)">
    <path class="gi-berry" fill="#E0314F" d="M32 60C24.5 57 17.5 47.5 18.5 38c.5-4.8 4.8-7.4 8.6-6.6 1.8.4 3.3 1 4.9 1s3.1-.6 4.9-1c3.8-.8 8.1 1.8 8.6 6.6 1 9.5-6 19-13.5 22Z"/>
    <g class="gi-seed" fill="#FFE08A"><ellipse cx="25" cy="39" rx="1" ry="1.5"/><ellipse cx="32" cy="38" rx="1" ry="1.5"/><ellipse cx="39" cy="39" rx="1" ry="1.5"/><ellipse cx="28.5" cy="45" rx="1" ry="1.5"/><ellipse cx="35.5" cy="45" rx="1" ry="1.5"/><ellipse cx="23.5" cy="45.5" rx="1" ry="1.5"/><ellipse cx="40.5" cy="45.5" rx="1" ry="1.5"/><ellipse cx="32" cy="51" rx="1" ry="1.5"/><ellipse cx="28" cy="52.5" rx="1" ry="1.5"/><ellipse cx="36" cy="52.5" rx="1" ry="1.5"/></g>
    <path class="gi-leaf" fill="#3FAE5A" d="M32 35.5c-3.4-.4-7.6-.6-10.4-3 3.2-1.2 6-1.3 8.2-.7-1.5-1.9-2-4-1.4-6.4 2.2 1.3 3.3 3 3.6 5 .3-2 1.4-3.7 3.6-5 .6 2.4.1 4.5-1.4 6.4 2.2-.6 5-.5 8.2.7-2.8 2.4-7 2.6-10.4 3Z"/>
    </g>
    <path class="gi-bubble" fill="#E0A93A" d="M50 4a10 10 0 1 1-4.6 18.9L40 25l1.6-5.2A10 10 0 0 1 50 4Z"/>
    <path class="gi-q" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" d="M46.6 11.4a3.5 3.5 0 1 1 5.1 3.1c-1.1.6-1.7 1.3-1.7 2.6M50 21h.01"/>`),
  // Двері «Для двоих»: золоте серце із замковою щілиною і промінчики
  adult: svg(`
    <path class="gi-adult-heart" fill="#E8BE6E" d="M32 56C19 47 8 38 8 25.5 8 17.5 14 12 21 12c4.6 0 8.6 2.4 11 6.2C34.4 14.4 38.4 12 43 12c7 0 13 5.5 13 13.5C56 38 45 47 32 56Z"/>
    <path class="gi-adult-hole" fill="#5A1030" d="M32 23a5 5 0 0 1 2.6 9.3L37 44H27l2.4-11.7A5 5 0 0 1 32 23Z"/>
    <path class="gi-adult-ray" fill="none" stroke="#E8BE6E" stroke-width="2.2" stroke-linecap="round" d="M7 9l3.5 3.5M57 9l-3.5 3.5M32 3v4.5"/>`),
  // Два кубики: на передньому замість однієї точки — серце
  dice: svg(`
    <rect class="gi-die-back" fill="#E0A93A" x="30" y="8" width="26" height="26" rx="6" transform="rotate(14 43 21)"/>
    <g class="gi-die-pip" fill="#fff" transform="rotate(14 43 21)"><circle cx="37" cy="15" r="2.4"/><circle cx="43" cy="21" r="2.4"/><circle cx="49" cy="27" r="2.4"/></g>
    <rect class="gi-die" fill="#fff" stroke="#E0314F" stroke-width="2.4" x="8" y="24" width="32" height="32" rx="7" transform="rotate(-10 24 40)"/>
    <g class="gi-die-pip2" fill="#E0314F" transform="rotate(-10 24 40)"><circle cx="15.5" cy="31.5" r="2.7"/><circle cx="32.5" cy="48.5" r="2.7"/></g>
    ${heart(24, 41, 1.05, 'gi-heart')}`),
};
