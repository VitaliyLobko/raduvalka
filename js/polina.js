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

// Фото «як наші аркани»: тіні — у вишневий оксамит, світло — у золото, краї медальйона темніють; раз за запуск.
// Квадрат з центру без сплющення, до 384 px (медальйон ~130 px × dpr); яскравість тягнемо за 1-м і 99-м
// перцентилем — один відблиск на окулярах не робить усе фото сірим
const ENGRAVE_MAX = 384;
const TONES = [[0, [26, 3, 12]], [0.35, [92, 22, 40]], [0.62, [176, 112, 62]], [0.85, [232, 192, 106]], [1, [255, 236, 190]]];
const tone = (t) => {
  let i = 1;
  while (i < TONES.length - 1 && t > TONES[i][0]) i += 1;
  const [t0, c0] = TONES[i - 1];
  const [t1, c1] = TONES[i];
  const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return c0.map((v, j) => v + (c1[j] - v) * k);
};
// М'яка S-крива контрасту (0→0, 1→1)
const sig = (t) => 1 / (1 + Math.exp(-4.5 * (t - 0.5)));
const curve = (t) => (sig(t) - sig(0)) / (sig(1) - sig(0));
// Точок ~150 тисяч, а відтінків яскравості мало: криву й тони рахуємо таблицями, не для кожної точки
const TONE_N = 1023;
export async function engrave(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const n = Math.min(side, ENGRAVE_MAX);
  const c = document.createElement('canvas');
  c.width = n;
  c.height = n;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n);
  const a = d.data;
  const lums = new Uint8Array(n * n);
  const hist = new Uint32Array(256);
  for (let p = 0, i = 0; i < a.length; p += 1, i += 4) { lums[p] = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2] + 0.5; hist[lums[p]] += 1; }
  const at = (share) => { let sum = 0; for (let v = 0; v < 256; v += 1) { sum += hist[v]; if (sum >= share * n * n) return v; } return 255; };
  const lo = at(0.01);
  const hi = at(0.99);
  const light = Float32Array.from({ length: 256 }, (_, v) => curve(Math.min(1, Math.max(0, (v - lo) / Math.max(1, hi - lo))) ** 0.85));
  const tones = new Uint8ClampedArray((TONE_N + 1) * 3);
  for (let k = 0; k <= TONE_N; k += 1) tones.set(tone(k / TONE_N), k * 3);
  for (let y = 0, p = 0; y < n; y += 1) {
    const dy = y / n - 0.5;
    for (let col = 0; col < n; col += 1, p += 1) {
      const dx = col / n - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) / 0.5;
      const vignette = r > 0.55 ? Math.max(0, 1 - 0.55 * (r - 0.55) / 0.45) : 1;
      const k = Math.round(light[lums[p]] * vignette * TONE_N) * 3;
      a[p * 4] = tones[k];
      a[p * 4 + 1] = tones[k + 1];
      a[p * 4 + 2] = tones[k + 2];
    }
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.92);
}

// Сорочки — «колода Поліни»: медальйон з її фото в центрі (одне фото на весь запуск); нема фото — звичайні
let deck = false;
export function polinaDeck() {
  if (deck) return;
  deck = true;
  reader().then(async (r) => {
    if (!r?.imgs?.length) return;
    // Картка Таро в чаті просить сорочку вже на старті — зачекаємо вільної миті
    await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 2500 }) : setTimeout(ok, 300)));
    const src = await engrave(pick(r.imgs)).catch(() => null);
    if (!src) return;
    document.documentElement.style.setProperty('--polina-back', `url("${src}")`);
    document.documentElement.classList.add('has-polina');
  });
}
