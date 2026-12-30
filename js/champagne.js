// «Шампанське» 🍾: пляшку трусять, корок вилітає, бʼє піна, вона заливає весь екран (foamflood.js),
// осідає, і на «склі» лишаються краплі.
// Викликає fxlive.js, числа — база (× SLOW там)
import { isNewYear } from './nysky.js';
import { parts } from './fxparts.js';
import { flood, FULL, FALL } from './foamflood.js';

export const LAST = 6400;
export const POP = 1300;
const W = 300;
// Горло пляшки в коробці 300 × 380
const MX = 150;
const MY = 140;

const line = (id, stops, x2 = 1, y2 = 0) => `<linearGradient id="${id}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const BOTTLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 224" width="100%" height="100%"><defs>
${line('chg', [[0, '#0E3B2A'], [0.22, '#3F9A6C'], [0.45, '#1C6243'], [1, '#0A2B1F']])}${line('chf', [[0, '#B87A1E'], [0.25, '#FFF1B8'], [0.55, '#F0BC45'], [1, '#A5681A']])}${line('chl', [[0, '#FFF9EA'], [1, '#F1DDB4']], 0, 1)}</defs>
<path d="M31 6h22v52q0 16 15 32q13 14 13 34v88q0 10 -10 10H13q-10 0 -10 -10v-88q0 -20 13 -34q15 -16 15 -32z" fill="url(#chg)"/>
<path d="M30 4h24v50q0 9 5 17q-17 9 -34 0q5 -8 5 -17z" fill="url(#chf)"/><path d="M29 5q13 5 26 0v7q-13 5 -26 0z" fill="#D99A2E"/>
<path d="M3 134q39 12 78 0v52q-39 12 -78 0z" fill="url(#chl)"/><path d="M3 139q39 12 78 0M3 181q39 12 78 0" fill="none" stroke="#D9A441" stroke-width="2"/>
<path d="M42 176q-15 -10 -15 -18q0 -7 7 -7q5 0 8 5q3 -5 8 -5q7 0 7 7q0 8 -15 18z" fill="#E0355B"/>
<path d="M13 116q1 -12 10 -21" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"/><path d="M11 196v14" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".35"/></svg>`;
const CORK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 36" width="100%" height="100%"><defs>${line('chc', [[0, '#B98148'], [0.35, '#F0C98F'], [1, '#A66F38']])}</defs>
<path d="M8 14h14l2 20q-9 3 -18 0z" fill="url(#chc)"/><path d="M3 13q0 -12 12 -12q12 0 12 12q0 5 -12 5q-12 0 -12 -5z" fill="url(#chc)"/><path d="M8 7q3 -3 7 -3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6" fill="none"/><path d="M12 24h2M17 28h2M11 30h1" stroke="#8A5A2B" stroke-width="1.500" stroke-linecap="round"/></svg>`;

export function champagne({ shape, ring, spray, jolt, slow }, el, x0, y) {
  const x = Math.max(W / 2, Math.min(innerWidth - W / 2, x0));
  const box = shape('fx-parts fx-champ', x - W / 2, y - 190);
  const { part, move } = parts(box);
  const top = y - 190;
  const left = x - W / 2;

  // Пляшка: вистрибнула, трусять дедалі дужче, від пострілу осіла
  const bottle = part('ch-bottle', 108, MY - 4, 84, 224);
  const shake = Array.from({ length: 10 }, (_, i) => [480 + i * 75, `translateY(${i % 2 ? -5 : 2}px) rotate(${(i % 2 ? 1 : -1) * (3 + i * 0.8)}deg)`]);
  move(bottle, [[0, 'translateY(120px) scale(.3)', 0], [140, 'translateY(60px) scale(.8)', 1], [300, 'translateY(-14px) scale(.96, 1.05)'], [400, 'none'],
    ...shake, [1240, 'none'], [POP, 'none'], [1350, 'translateY(12px) scale(1.07, .92)'], [1500, 'translateY(-3px)'], [1620, 'none'], [2300, 'rotate(-3deg)'], [3100, 'rotate(3deg)'], [FULL + 100, 'none', 1], [FULL + 150, 'none', 0]]);
  const cork = part('ch-cork', 27, -23, 30, 36, CORK, bottle);
  move(cork, [[900, 'none'], [1000, 'translateY(-3px) rotate(4deg)'], [1100, 'translateY(-6px) rotate(-5deg)'], [1200, 'translateY(-9px) rotate(3deg)'], [POP, 'translateY(-10px)', 1], [1310, 'translateY(-14px)', 0]]);
  part('ch-glass', 0, 0, 84, 224, BOTTLE, bottle);

  // Корок у польоті: угору за край, а коли піна осіла — падає збоку й підстрибує
  const fly = part('ch-cork', MX - 15, MY - 40, 30, 36, CORK);
  move(fly, [[1290, 'none', 0], [POP, 'none', 1], [1750, `translate(46px, ${-top - MY - 60}px) rotate(700deg)`, 1]], 'ease-out');
  const back = part('ch-cork', MX + 62, 324, 30, 36, CORK);
  move(back, [[5000, `translate(-14px, ${-top - 400}px) rotate(-300deg)`, 0], [5010, `translate(-14px, ${-top - 400}px) rotate(-300deg)`, 1], [5450, 'translate(0, 0) rotate(60deg)'], [5630, 'translate(10px, -34px) rotate(150deg)'], [5810, 'translate(18px, 0) rotate(250deg)'], [5920, 'translate(23px, -9px) rotate(270deg)'], [6030, 'translate(27px, 4px) rotate(282deg)']]);

  const flash = part('ch-flash', MX - 45, MY - 55, 90, 90);
  move(flash, [[POP - 10, 'scale(.2)', 0], [POP + 50, 'scale(1.2)', 1], [POP + 240, 'scale(1.6)', 0]], 'ease-out');
  ring(left + MX, top + MY - 8, POP, 'is-gold');
  spray(left + MX, top + MY - 20, ['✨', '⭐', '🌟'], 8, { dist: 130, size: '1.5rem', delay: POP + 60, from: 200, to: 340, fall: 50, dur: 1100 });
  jolt(el, [{ transform: 'none' }, { transform: 'translateY(6px)' }, { transform: 'translateY(-3px)' }, { transform: 'none' }], 320, POP);

  // Піна: фонтан дугами, шапка на горлі й патьоки по пляшці
  for (let i = 0; i < 26; i += 1) {
    const t = POP + 10 + i * 52;
    const power = 1 - i / 36;
    const dx = (Math.random() - 0.5) * 210 * (0.5 + power * 0.5);
    const up = (110 + Math.random() * 70) * power;
    const size = 12 + Math.random() * 15;
    const s = part('ch-foam', MX - size / 2, MY - 8 - size / 2, size, size);
    move(s, [[t, 'scale(.4)', 0, 'linear'], [t + 40, `translate(${dx * 0.06}px, ${-up * 0.22}px) scale(.7)`, 1], [t + 330, `translate(${dx * 0.42}px, ${-up}px) scale(1.15)`, 1, 'cubic-bezier(.45, 0, .85, .6)'], [t + 980, `translate(${dx}px, ${130 + Math.random() * 70}px) scale(.6)`, 0]], 'ease-out');
  }
  const cap = part('ch-cap', 17, -17, 50, 32, '', bottle);
  move(cap, [[POP, 'scale(.2)', 0], [POP + 120, 'scale(1.15)', 1], [1700, 'scale(1)'], [2400, 'scale(1.1, .95)'], [3000, 'scale(1)']], 'ease-out');
  [[24, 9, 40, 1500], [47, 11, 66, 1650], [36, 7, 26, 1850]].forEach(([l, w, len, t]) => {
    const d = part('ch-drip', l, 4, w, len, '', bottle);
    move(d, [[t, 'scaleY(.05)', 0], [t + 80, 'scaleY(.2)', 1], [t + 1200, 'scaleY(1)', 1]], 'ease-out');
  });

  // Краплі на «склі»: перші — від пострілу, решта лишаються після піни й повільно стікають
  for (let i = 0; i < 12; i += 1) {
    const size = 8 + Math.random() * 12;
    const px = (((i * 5) % 12 + 0.2 + Math.random() * 0.6) / 12) * innerWidth;
    const py = 70 + Math.random() * innerHeight * 0.6;
    const s = part('ch-drop', px - left, py - top, size, size * 1.05);
    const first = i < 5;
    const t = first ? POP + 180 + Math.random() * 250 : FALL + 150 + (py / innerHeight) * 700;
    const end = first ? FULL : LAST;
    const slide = 50 + Math.random() * 110;
    move(s, [[t, 'scale(2.2)', 0], [t + 110, 'scale(1.15, .9)', 1], [t + 260, 'none', 1], [t + 600, `translateY(${slide * 0.15}px)`, 1], [Math.max(end - 250, t + 950), `translateY(${slide}px) scale(.92, 1.1)`, 0.9], [Math.max(end, t + 1100), `translateY(${slide * 1.1}px) scale(.9, 1.1)`, 0]], 'ease-in-out');
  }

  const wave = flood(shape, isNewYear() ? 'С Новым годом!' : 'Ура!', slow, box);
  document.body.append(box);
  box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, delay: LAST - 280, fill: 'forwards' }).finished.finally(() => { box.remove(); wave.remove(); });
}
