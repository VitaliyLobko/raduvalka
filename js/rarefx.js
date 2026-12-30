// Рідкісні фінали: приблизно кожен десятий раз частий смайл закінчується інакше. Викликає fxlive.js поверх звичайної
// сценки, числа — база (× SLOW там). Список смайлів — RARE у fx.js; проба — «Отладка» → «Чат»
import { DATA } from './data.js';
import { petFiles, petFileSrc } from './icons.js';

const C = 'translate(-50%, -50%)';
const FEATHER = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 46" width="22" height="50"><path d="M10 1q10 12 7 26q-2 8 -7 11q-5 -3 -7 -11q-3 -14 7 -26z" fill="#EAF6FF" stroke="#8DB9D9" stroke-width="1"/><path d="M10 6v39M10 16l5 -4M10 23l6 -4M10 30l5 -4M10 19l-5 -4M10 26l-6 -4" stroke="#6FA3C8" stroke-width="1.200" stroke-linecap="round" fill="none"/></svg>';
const petPhoto = () => {
  const keys = Object.keys(DATA.mascots || {});
  const key = keys[Math.floor(Math.random() * keys.length)];
  return key ? petFileSrc(petFiles(key)[0]) : '';
};

export const rareFx = {
  // Стріла пробиває серце навиліт
  '❤️': ({ glyphAt, gone, spray, jolt }, el, x, y) => {
    const s = glyphAt('💘', x, y, '7rem', 'fx-big');
    gone(s)(s.animate([
      { transform: `${C} scale(.9)`, opacity: 0 }, { transform: `${C} scale(1.25) rotate(-8deg)`, opacity: 1, offset: 0.12 }, { transform: `${C} scale(1) rotate(5deg)`, offset: 0.26 },
      { transform: `${C} rotate(0)`, opacity: 1, offset: 0.8 }, { transform: `${C} scale(1.5)`, opacity: 0 },
    ], { duration: 1500, delay: 1750, easing: 'ease-out', fill: 'backwards' }));
    spray(x, y, ['✨', '💗'], 10, { dist: 140, size: '1.4rem', delay: 1800 });
    jolt(el, [{ transform: 'none' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], 300, 1780);
  },
  // Сміх заразний: унизу слідом котяться ще троє
  '😂': ({ glyphAt, gone }, el, x, y) => {
    for (let i = 0; i < 3; i += 1) {
      const s = glyphAt('🤣', 0, y + 60, `${3.6 - i * 0.6}rem`, 'fx-big');
      gone(s)(s.animate([
        { transform: `${C} translateX(-50px) rotate(0)` },
        { transform: `${C} translateX(${innerWidth + 60}px) rotate(${900 + i * 180}deg)` },
      ], { duration: 1150, delay: 850 + i * 170, easing: 'linear', fill: 'backwards' }));
    }
  },
  // Із коробки визирає хтось із улюбленців
  '🎁': ({ shape, gone, shout }, el, x, y) => {
    const src = petPhoto();
    if (!src) return;
    const s = shape('fx-big fx-rare-pet', x, y - 10);
    const img = document.createElement('img');
    img.alt = '';
    img.src = src;
    s.append(img);
    gone(s)(s.animate([
      { transform: `${C} scale(.2)`, opacity: 0 }, { transform: `${C} translateY(-84px) scale(1.15) rotate(-8deg)`, opacity: 1, offset: 0.25 },
      { transform: `${C} translateY(-74px) rotate(7deg)`, offset: 0.42 }, { transform: `${C} translateY(-80px) rotate(-5deg)`, offset: 0.6 },
      { transform: `${C} translateY(-76px)`, opacity: 1, offset: 0.85 }, { transform: `${C} translateY(-40px) scale(.4)`, opacity: 0 },
    ], { duration: 1100, delay: 1960, easing: 'ease-out', fill: 'backwards' }));
    shout('Это я!', Math.min(x + 78, innerWidth - 46), y - 136, 2150, 850, '1.7rem');
  },
  // Папуга кричить «Пиастры!» і губить перо
  '🫡': ({ shape, gone, shout }, el, x0, y) => {
    // Коробка сценки 300 px, папуга — на 260-му (captain.js)
    const x = Math.max(150, Math.min(innerWidth - 150, x0)) + 110;
    shout('Пиастры!', x - 88, y - 172, 3500, 1500, '1.7rem');
    const f = shape('fx-big', x, y - 150, FEATHER);
    gone(f)(f.animate([
      { transform: `${C} rotate(20deg) scale(.4)`, opacity: 0 }, { transform: `${C} rotate(60deg)`, opacity: 1, offset: 0.1 },
      { transform: `${C} translate(-46px, 60px) rotate(-30deg)`, offset: 0.35 }, { transform: `${C} translate(8px, 125px) rotate(55deg)`, offset: 0.6 },
      { transform: `${C} translate(-38px, 190px) rotate(-20deg)`, opacity: 1, offset: 0.85 }, { transform: `${C} translate(-18px, 225px) rotate(20deg)`, opacity: 0 },
    ], { duration: 1800, delay: 3500, easing: 'ease-in-out', fill: 'backwards' }));
  },
};
