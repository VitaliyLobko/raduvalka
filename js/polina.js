// «🔮 Таро» гадає Поліна: її фото — з воркера за ключем пари (у публічний репозиторій не йде), раз за запуск;
// репліки (коронне — «Нормально») і медальон з її фото на сорочках карт
import { get } from './api.js';
import { h } from './ui.js';

let once = null;
const reader = () => (once ||= get('tarot/reader').catch(() => null));
const pick = (list, seed) => list[(seed ?? Math.floor(Math.random() * list.length)) % list.length];

const LINES = {
  shuffle: ['Полина тасует колоду…', 'Полина ищет, куда опять задевала Шута…', 'Полина сдувает с колоды пыль…'],
  setup: ['Гадаю честно. Ну, почти', 'Карты не врут. Я — иногда', 'Выбирай, пока я не передумала', 'Нормально. Выбирай расклад'],
  pick: ['Тяни, они не кусаются', 'Чувствую, твоя где-то слева', 'Тяни. Нормально всё будет'],
  wait: ['Ждём. Я пока чай налью', 'Ну где там… Карты стынут'],
  done: ['Я предупреждала', 'Карты сказали своё, я ни при чём', 'Не сбудется — все претензии к Уэйту', 'Нормально'],
  day: ['Вытянула тебе карту дня. Не благодари', 'Карта дня готова, кофе — за тобой', 'Нормально. Вытянула тебе карту дня'],
};
// Репліка ситуації: навмання, або сталою за seed (картка в чаті не міняє слова при кожному оновленні)
export const polinaLine = (kind, seed) => pick(LINES[kind], seed);

// Поліна каже: кругле фото (одне з кількох, навмання) зліва, текст (el) поруч; фото нема — лишається сам текст.
// small — менше фото (картка в чаті)
export function polinaSays(el, small = false) {
  const pic = h('img', { class: `tr-polina-pic${small ? ' is-small' : ''}`, alt: 'Полина', width: small ? '40' : '64', height: small ? '40' : '64', hidden: true });
  reader().then((r) => {
    if (!r?.imgs?.length) return;
    pic.src = pick(r.imgs);
    pic.hidden = false;
  });
  return h('div', { class: 'tr-polina' }, pic, el);
}

// Фото «як малюнок на картах»: двотон — тіні бордові, світло золоте (розтягнута яскравість), раз за запуск
async function engrave(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, 192, 192);
  const d = x.getImageData(0, 0, 192, 192);
  const a = d.data;
  const lum = (i) => 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2];
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < a.length; i += 4) { const l = lum(i); lo = Math.min(lo, l); hi = Math.max(hi, l); }
  const dark = [42, 6, 19];
  const light = [243, 205, 133];
  for (let i = 0; i < a.length; i += 4) {
    const t = ((lum(i) - lo) / Math.max(1, hi - lo)) ** 0.9;
    for (let k = 0; k < 3; k += 1) a[i + k] = dark[k] + (light[k] - dark[k]) * t;
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.85);
}

// Сорочки — «колода Поліни»: медальйон з її фото в центрі (одне фото на весь запуск); нема фото — звичайні
let deck = false;
export function polinaDeck() {
  if (deck) return;
  deck = true;
  reader().then(async (r) => {
    if (!r?.imgs?.length) return;
    const src = await engrave(pick(r.imgs)).catch(() => null);
    if (!src) return;
    document.documentElement.style.setProperty('--polina-back', `url("${src}")`);
    document.documentElement.classList.add('has-polina');
  });
}
