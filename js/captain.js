// «Да, капитан!» 🫡 — сценка: пірат вистрибує, на нього падає треуголка, рука злітає до крису; гармата стріляє салютом,
// щоглою підіймається прапор, на верхівку сідає папуга, розгортається сувій. Викликає fxlive.js, числа — база (× SLOW там)
import { ART } from './pirate.js';

export const LAST = 5400;
const W = 300;
const COLORS = ['#FF5C7A', '#FFC53D', '#5CC8FF', '#8BD450', '#B98CFF', '#FFFFFF'];

export function captain({ shape, ring, spray, jolt }, el, x0, y) {
  const x = Math.max(W / 2, Math.min(innerWidth - W / 2, x0));
  const box = shape('fx-pirate', x - W / 2, y - 190);
  // Частина сценки: коробка 300 × 380, координати — її
  const part = (cls, l, t, w, hh, html = '', to = box) => {
    const s = document.createElement('span');
    s.className = cls;
    Object.assign(s.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${hh}px` });
    s.innerHTML = html;
    to.append(s);
    return s;
  };
  // from — мс від початку; кадри [мс, transform] чи [мс, transform, opacity]
  const move = (s, frames, easing = 'ease-in-out') => {
    const a = frames[0][0];
    const len = frames.at(-1)[0] - a;
    s.animate(frames.map(([t, transform, opacity]) => ({ offset: (t - a) / len, transform, easing, ...(opacity === undefined ? {} : { opacity }) })), { delay: a, duration: len, fill: 'both' });
  };
  const blink = (s, on, off = LAST) => s.animate([{ opacity: 1 }, { opacity: 1 }], { delay: on, duration: off - on });

  // Щогла, прапор, папуга
  const mast = part('cp-mast', 258, 52, 6, 236);
  move(mast, [[250, 'scaleY(0)'], [650, 'scaleY(1.04)'], [760, 'scaleY(1)']], 'ease-out');
  const flag = part('cp-flag', 194, 60, 66, 50, ART.flag);
  move(flag, [[650, 'translateY(150px) scaleX(.15)', 0], [720, 'translateY(135px) scaleX(.5)', 1], [1250, 'translateY(-5px) scaleX(1)'], [1380, 'none'], [1750, 'skewY(-6deg) scaleX(.95)'], [2150, 'skewY(4deg)'], [2550, 'skewY(-6deg) scaleX(.95)'], [2950, 'skewY(4deg)'], [3350, 'skewY(-5deg) scaleX(.96)'], [3750, 'skewY(4deg)'], [4150, 'skewY(-6deg) scaleX(.95)'], [4550, 'skewY(4deg)'], [4950, 'skewY(-5deg) scaleX(.96)'], [LAST, 'skewY(3deg)']]);
  const bird = part('cp-bird', 240, 0, 40, 55, ART.parrot);
  move(bird, [[1950, 'translate(90px, -120px) rotate(-18deg)', 0], [2050, 'translate(66px, -90px) rotate(-18deg)', 1], [2450, 'translate(4px, -14px) rotate(-12deg)'], [2580, 'translate(0, 3px) scaleY(.93)'], [2680, 'none'], [2980, 'rotate(8deg)'], [3130, 'rotate(-6deg)'], [3280, 'none'], [3900, 'none'], [4050, 'rotate(8deg)'], [4200, 'rotate(-6deg)'], [4350, 'none']], 'ease-out');
  move(part('cp-wing', 0, 0, 40, 55, ART.wing, bird), [[1950, 'rotate(0)'], [2030, 'rotate(-110deg)'], [2110, 'rotate(0)'], [2190, 'rotate(-110deg)'], [2270, 'rotate(0)'], [2350, 'rotate(-110deg)'], [2430, 'rotate(0)'], [2510, 'rotate(-70deg)'], [2620, 'rotate(0)']]);

  // Пірат: присів, стрибнув, від пострілу здригнувся
  const body = part('cp-body', 116, 144, 124, 124);
  move(body, [[0, 'translateY(70px) scale(.2)', 0], [120, 'translateY(50px) scale(1.05, .7)', 1], [330, 'translateY(-26px) scale(.94, 1.08)'], [500, 'scale(1.06, .93)'], [600, 'none'], [700, 'none'], [760, 'translateY(5px) scale(1.09, .88)'], [900, 'none'], [1130, 'rotate(0)'], [1200, 'rotate(-7deg)'], [1330, 'rotate(-4deg)'], [1420, 'translate(7px, 2px) rotate(5deg)'], [1600, 'rotate(-4deg)'], [2650, 'rotate(-4deg)'], [2800, 'rotate(5deg)'], [3400, 'rotate(5deg)'], [3560, 'none'], [3900, 'none'], [4300, 'rotate(-3deg)'], [4700, 'rotate(3deg)'], [5050, 'none']]);
  const layer = (name) => part(`cp-${name}`, 0, 0, 124, 124, ART[name], body);
  layer('face');
  layer('open').animate([{ opacity: 0 }, { opacity: 0 }], { delay: 2750, duration: 620 });
  blink(layer('wink'), 2750, 3370);
  layer('small').animate([{ opacity: 0 }, { opacity: 0 }], { delay: 1150, duration: LAST - 1150, fill: 'forwards' });
  blink(layer('laugh'), 1150, LAST + 500);
  const hat = part('cp-hat', -21, -38, 168, 86, ART.hat, body);
  move(hat, [[250, 'translateY(-330px) rotate(-50deg)'], [720, 'translateY(6px) rotate(3deg)'], [830, 'translateY(-15px) rotate(-7deg)'], [960, 'none'], [1370, 'none'], [1480, 'translateY(-24px) rotate(9deg)'], [1640, 'translateY(3px)'], [1730, 'none']]);
  const arm = part('cp-arm', -33, 4, 46, 95, ART.arm, body);
  move(arm, [[780, 'translate(-10px, 40px) rotate(-75deg) scale(.4)', 0], [860, 'translate(-6px, 26px) rotate(-70deg) scale(.9)', 1], [1130, 'rotate(36deg)'], [1200, 'rotate(22deg)'], [1270, 'rotate(27deg)'], [LAST, 'rotate(27deg)']]);

  // Гармата: викотилась, ґніт іскрить, постріл, відкат
  const gun = part('cp-gun', 2, 192, 104, 98);
  move(gun, [[100, 'translateX(-190px)'], [700, 'translateX(6px)'], [820, 'none'], [1370, 'none'], [1430, 'translate(-16px, 3px)'], [1700, 'none']], 'ease-out');
  part('cp-trail', 0, 56, 84, 40, ART.trail, gun);
  const barrel = part('cp-barrel', 14, 32, 94, 40, ART.barrel, gun);
  move(barrel, [[700, 'rotate(-40deg)'], [1000, 'rotate(-62deg)'], [1370, 'rotate(-62deg)'], [1440, 'translate(-7px, 9px) rotate(-70deg)'], [1700, 'rotate(-62deg)']]);
  const wheel = part('cp-wheel', 14, 48, 46, 46, ART.wheel, gun);
  move(wheel, [[100, 'rotate(-480deg)'], [700, 'rotate(10deg)'], [820, 'none'], [1370, 'none'], [1430, 'rotate(-40deg)'], [1700, 'none']], 'ease-out');
  const fuse = part('cp-fuse', 20, 60, 18, 18, '', gun);
  move(fuse, [[980, 'scale(.3)', 0], [1040, 'scale(1.1) rotate(40deg)', 1], [1120, 'scale(.7) rotate(90deg)'], [1200, 'scale(1.2) rotate(150deg)'], [1290, 'scale(.8) rotate(200deg)'], [1360, 'scale(1.4) rotate(260deg)', 1], [1380, 'scale(0)', 0]]);

  // Дуло: спалах, дим, ядро по дузі
  const mx = 72;
  const my = 166;
  const flash = part('cp-flash', mx - 34, my - 40, 68, 68);
  move(flash, [[1360, 'scale(.2)', 0], [1410, 'scale(1.25) rotate(12deg)', 1], [1560, 'scale(1.5) rotate(20deg)', 0]], 'ease-out');
  [[-26, -34], [6, -52], [30, -30], [-8, -16], [20, -62]].forEach(([dx, dy], i) => {
    const s = part('cp-smoke', mx - 17, my - 20, 34, 34);
    move(s, [[1380 + i * 25, 'scale(.3)', 0], [1450 + i * 25, `translate(${dx * 0.5}px, ${dy * 0.5}px) scale(.9)`, 0.95], [2150 + i * 40, `translate(${dx * 1.5}px, ${dy * 1.5}px) scale(${1.5 + i * 0.12})`, 0]], 'ease-out');
  });
  const bx = 124;
  const by = 46;
  const ball = part('cp-ball', mx - 8, my - 8, 16, 16);
  move(ball, [[1360, 'scale(.6)', 0], [1370, 'scale(.6)', 1], [1560, `translate(${(bx - mx) * 0.45}px, ${(by - my) * 0.72}px)`], [1780, `translate(${bx - mx}px, ${by - my}px) scale(.75)`, 1], [1790, `translate(${bx - mx}px, ${by - my}px) scale(0)`, 0]], 'ease-out');
  jolt(el, [{ transform: 'none' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'none' }], 350, 1370);

  // Салют: золоті кільця, зірки й кольорові папірці
  const px = x - W / 2 + bx;
  const py = y - 190 + by;
  ring(px, py, 1770, 'is-gold');
  ring(px, py, 1920, 'is-gold');
  spray(px, py, ['✨', '⭐', '🌟'], 9, { dist: 125, size: '1.7rem', delay: 1780, fall: 40, dur: 1200 });
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * 6.283 + Math.random() * 0.25;
    const d = 55 + Math.random() * 75;
    const dx = Math.cos(a) * d;
    const dy = Math.sin(a) * d * 0.85;
    const s = part(i % 3 ? 'cp-bit' : 'cp-bit is-dot', bx - 4, by - 5, 8, i % 3 ? 11 : 8);
    s.style.background = COLORS[i % COLORS.length];
    const r = (Math.random() - 0.5) * 900;
    const t = 1780 + Math.random() * 60;
    move(s, [[t, 'scale(.2)', 0], [t + 60, `translate(${dx * 0.45}px, ${dy * 0.45}px) scale(1.2)`, 1], [t + 380, `translate(${dx}px, ${dy}px) rotate(${r * 0.4}deg)`, 1], [t + 1500, `translate(${dx * 1.15}px, ${dy + 130}px) rotate(${r}deg)`, 0]], 'ease-out');
  }

  // Сувій: розгортається від середини — текст не сплющується
  const roll = part('cp-roll fx-scroll', 0, 0, 0, 0);
  roll.removeAttribute('style');
  roll.textContent = 'Да, капитан!';
  const c = 'translateX(-50%)';
  roll.animate([
    { transform: c, clipPath: 'inset(-10px 46% -10px 46%)', opacity: 0 }, { transform: c, clipPath: 'inset(-10px 46% -10px 46%)', opacity: 1, offset: 0.15 },
    { transform: c, clipPath: 'inset(-10px -10px -10px -10px)', opacity: 1 },
  ], { duration: 560, delay: 1700, easing: 'ease-out', fill: 'both' });

  // Уся коробка тане лише наприкінці: прозорість на весь показ — зайвий шар для відеокарти
  document.body.append(box);
  box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, delay: LAST - 280, fill: 'forwards' }).finished.finally(() => box.remove());
}
