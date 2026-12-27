// Мешканці її моря (js/sea.js): дельфін, чайка, краб, морська зірка, мушлі. Рухомі частини — окремими шарами
const svg = (box, s) => `<svg viewBox="${box}" aria-hidden="true">${s}</svg>`;

// Дельфін вигнутий, носом праворуч; хвіст гнеться від кореня (−44, 7)
const DOLPHIN = '-74 -40 148 80';
export const dolphinTail = svg(DOLPHIN, '<path d="M-42 4Q-55-3-71 1Q-64 6-60 11Q-64 20-61 31Q-49 25-43 12Z" fill="#3F6791"/><path d="M-44 6Q-55 1-66 2Q-58 6-55 11Q-58 18-58 25Q-50 20-45 10Z" fill="#5C88B4"/>');
export const dolphinBody = svg(DOLPHIN, '<path d="M1-18Q-6-33-21-36Q-15-26-16-14Z" fill="#3F6791"/>'
  + '<path d="M61 16Q55 9.500 46 7.500Q41-6 26-13Q7-21-13-16Q-34-9-48 5L-44 12Q-30 5-13 6Q4 10 20 16Q33 20 45 16Q54 18.500 61 16Z" fill="#4F7CAB"/>'
  + '<path d="M44 4Q39-6 25-12Q7-19-13-14Q-32-8-45 5Q-30-3-12-5Q12-6 26 1Q36 6 44 4Z" fill="#7FA9CF" opacity=".75"/>'
  + '<path d="M61 16Q54 13 45 12.500Q32 13 20 8Q4 1-13 2Q-31 3-44 12Q-30 5-13 6Q4 10 20 16Q33 20 45 16Q54 18.500 61 16Z" fill="#F1F7FB"/>'
  + '<path d="M25 12Q21 25 6 32Q7 20 13 9Z" fill="#3F6791"/><path d="M23 13Q18 22 10 27Q11 19 16 11Z" fill="#5C88B4"/>'
  + '<path d="M58 14.500Q50 11.500 41 12Q38 12 36 10" stroke="#2B4A6E" stroke-width="1.100" fill="none" stroke-linecap="round"/><circle cx="35" cy="5" r="2.300" fill="#16283F"/><circle cx="35.800" cy="4.300" r=".8" fill="#fff"/>');

// Чайка стоїть носом праворуч, ноги від (0, −11) до (0, 0)
const GULL = '-28 -40 56 42';
export const gullLeg = svg(GULL, '<path d="M0-12L.5-1" stroke="#E8893A" stroke-width="1.700" stroke-linecap="round"/><path d="M-1.500 0L5.500 0L.5-3Z" fill="#E8893A"/>');
export const gullBody = svg(GULL, '<path d="M-14-17L-26-14L-25-11L-12-12Z" fill="#fff"/><path d="M-26-14L-25-11L-19-11.500Z" fill="#D8E1EA"/>'
  + '<path d="M-17-15Q-14-25-2-26Q5-27 7-32Q9-39 15-38.500Q21-38 20.500-32Q20-27 16-22Q13-11 0-10Q-12-9.500-17-15Z" fill="#FFFFFF"/>'
  + '<path d="M-15-13Q-6-9 3-11Q12-13 15-21Q16-13 9-10.500Q0-7.500-9-10Z" fill="#D8E1EA"/>'
  + '<path d="M-24-12.500Q-14-26 1-25.500Q10-24 8-18Q4-12-8-13Q-16-13.500-24-12.500Z" fill="#9FB2C6"/><path d="M-24-12.500Q-14-23 1-23Q-6-19-12-16Z" fill="#B9C8D7"/><path d="M-30-12Q-22-18-14-16.500Q-13-14-17-13Z" fill="#2E3648"/>'
  + '<path d="M20-35Q26-35 28-31.500Q27.500-29.500 26-29.800Q23-31.500 20-31.500Z" fill="#F6B73C"/><circle cx="25" cy="-31.500" r="1" fill="#E0503C"/><circle cx="16" cy="-34.500" r="1.250" fill="#1C2233"/>');

// Краб; клешні й дві зміни ніг — окремо
const CRAB = '-24 -20 48 34';
const leg = (x, y, dx, dy) => `M${x} ${y}Q${x + dx * 0.6} ${y - 4} ${x + dx} ${y + dy}`;
export const crabLegs = (n) => svg(CRAB, `<path d="${[[-9, 3, -8, 6], [-7, 5, -7, 7], [-5, 6, -5, 7]].flatMap(([x, y, dx, dy], i) => (i % 2 === n ? [leg(x, y, dx, dy)] : [leg(-x, y, -dx, dy)])).join('')}" stroke="#C4473A" stroke-width="2" fill="none" stroke-linecap="round"/>`);
const claw = '<path d="M9 0Q15 0 16-6" stroke="#D9574A" stroke-width="2.600" fill="none" stroke-linecap="round"/><path d="M16-5Q10-9 12.500-16Q14-11.500 16.500-11Q19-13 18-17Q23.500-12 20-6.500Q18-4 16-5Z" fill="#EE6A57"/>';
export const crabClaw = svg(CRAB, claw);
export const crabClawLeft = svg(CRAB, `<g transform="scale(-1 1)">${claw}</g>`);
export const crabBody = svg(CRAB, '<path d="M-4-4L-5-11M4-4L5-11" stroke="#D9574A" stroke-width="1.700"/><circle cx="-5" cy="-12" r="2.700" fill="#fff"/><circle cx="5" cy="-12" r="2.700" fill="#fff"/><circle cx="-4.500" cy="-12" r="1.300" fill="#23202E"/><circle cx="5.500" cy="-12" r="1.300" fill="#23202E"/>'
  + '<path d="M-13 1Q-12-7 0-7Q12-7 13 1Q11 9 0 9Q-11 9-13 1Z" fill="#EE6A57"/><path d="M-10-1Q-8-5.500 0-5.500Q6-5.500 9-2.500Q0-5-10-1Z" fill="#FF9C86"/><path d="M-3.500 3Q0 5.800 3.500 3" stroke="#A83A32" stroke-width="1.200" fill="none" stroke-linecap="round"/><circle cx="-7" cy="2.500" r="1.500" fill="#FF9C86"/><circle cx="7" cy="2.500" r="1.500" fill="#FF9C86"/>');

const ray = (r) => Array.from({ length: 5 }, (_, i) => { const a = (i * 72 - 90) * Math.PI / 180; const b = a + 36 * Math.PI / 180; const p = (q, k) => `${(Math.cos(q) * k).toFixed(1)} ${(Math.sin(q) * k).toFixed(1)}`; return `${i ? 'L' : 'M'}${p(a, r)}L${p(b, r * 0.42)}`; }).join('');
export const starfish = svg('-20 -20 40 40', `<path d="${ray(14)}Z" fill="#E8744F" stroke="#E8744F" stroke-width="7" stroke-linejoin="round"/><path d="${ray(12)}Z" fill="#FF9A6B" stroke="#FF9A6B" stroke-width="3.500" stroke-linejoin="round"/>${[0, 1, 2, 3, 4].map((i) => `<g transform="rotate(${i * 72})" fill="#FFE0C2"><circle cy="-4" r="1.200"/><circle cy="-8" r="1.100"/><circle cy="-12" r=".9"/></g>`).join('')}`);
export const scallop = svg('-20 -20 40 36', '<path d="M-5 11L-8 14H8L5 11Z" fill="#E79AA6"/><path d="M0 12Q-17 4-17-6Q-15-10-11.500-10Q-10-14-6-14Q-3-17 0-16.500Q3-17 6-14Q10-14 11.500-10Q15-10 17-6Q17 4 0 12Z" fill="#FFC9CF"/><path d="M0 11L-13-6M0 11L-6.500-11.500M0 11V-14M0 11L6.500-11.500M0 11L13-6" stroke="#E58C9C" stroke-width="1.500" stroke-linecap="round"/><path d="M-13-1Q0-12 13-1" stroke="#fff" stroke-opacity=".7" stroke-width="1.500" fill="none"/>');
export const conch = svg('-20 -14 40 28', '<path d="M-18 6Q-10-3-2-9Q8-14 15-6Q20 3 11 9Q0 13-18 6Z" fill="#F7D9B4"/><path d="M4 2Q9-4 15-4Q18 4 10 8Q5 8 4 2Z" fill="#E79A7E"/><path d="M-11 0Q-8 5-8 8.500M-5-6Q0 0-1 10M3-10.500Q4-7 3-3" stroke="#C99A6B" stroke-width="1.500" fill="none" stroke-linecap="round"/><path d="M-3-6Q4-11 10-8.500" stroke="#fff" stroke-opacity=".8" stroke-width="1.400" fill="none" stroke-linecap="round"/>');
