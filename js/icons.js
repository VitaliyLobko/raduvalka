// Улюбленці-листоноші: імена, пози й фото приходять із сервера
import { DATA } from './data.js';
import { imageUrl, cachedImageUrl, dropStaleImages } from './api.js';

// Імʼя файлу пози → blob-URL; фото тягнемо з ключем, бо <img src> його не передасть
const PETS = {};

export const petName = (key) => DATA.mascots[key]?.name || '';

// Хто за що відповідає: roles у записі улюбленця (memes, box, push)
export const petFor = (role) => Object.keys(DATA.mascots).find((k) => DATA.mascots[k].roles?.includes(role))
  || Object.keys(DATA.mascots)[0];

// Хто веде «Точно?» і «Отложено»: зазвичай box, а приблизно кожен третій раз — улюбленець із роллю aside
export function boxPet() {
  const aside = Object.keys(DATA.mascots).find((k) => DATA.mascots[k].roles?.includes('aside'));
  return aside && Math.random() < 1 / 3 ? aside : petFor('box');
}

// Номер варіанта від seed: той самий seed — той самий варіант (при перемальовці не скаче); без seed — випадковий
function seedIdx(seed, n) {
  if (seed == null) return Math.floor(Math.random() * n);
  let x = 0;
  for (const ch of String(seed)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x % n;
}

// Своя репліка улюбленця з бази (mascots.<key>.lines.<name>): масив або { vona, vin } — за боком; нема — fallback
export function petLine(key, name, fallback = '', seed) {
  let v = name ? DATA.mascots[key]?.lines?.[name] : null;
  if (v && !Array.isArray(v)) v = v[DATA.side];
  return v?.length ? v[seedIdx(seed, v.length)] : fallback;
}

// Службовий текст + жарт улюбленця хвостом, якщо він у нього є
export function petTail(key, name, base, seed) {
  const tail = petLine(key, name, '', seed);
  return tail ? `${base} ${tail}` : base;
}

// Новорічний сезон 15.12–14.01 за місцевою датою
export function newYear(d = new Date()) {
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  return md >= 1215 || md <= 114;
}

// Файл пози: у сезон «ny-<поза>» замість звичайної, «ny-main» — замість головної
function fileOf(m, pose) {
  const ny = newYear();
  return (ny && m.poses[`ny-${pose}`]) || m.poses[pose] || (ny && m.poses['ny-main']) || m.poses.main;
}

// Поза кур'єра конкретного листа: від seed (id листа) — у кожного листа своя, в обох однакова, при перемальовці не скаче.
// Святкові пози — лише для листа до дати; у новорічний сезон — головна (а вона стає новорічною)
const SPECIAL = new Set(['festive', 'party', 'tour']);
export function letterPose(key, seed) {
  const m = DATA.mascots[key];
  if (!m || seed == null || newYear()) return 'main';
  const list = Object.keys(m.poses).filter((p) => !p.startsWith('ny-') && !SPECIAL.has(p));
  return list[seedIdx(seed, list.length)] || 'main';
}

// Перша поза зі списку, яка є в улюбленця, інакше головна
export const firstPose = (key, ...names) => names.find((p) => DATA.mascots[key]?.poses?.[p]) || 'main';

// blob-URL фото пози — для canvas у конструкторі мемчиків
export function petSrc(key, pose = 'main') {
  const m = DATA.mascots[key];
  return m ? PETS[fileOf(m, pose)] || '' : '';
}

// Маленька мордочка (вибір «Кто понесёт»): з data-pet — фото, що готується після екрана, встане само
export function petFace(key, size, alt = '') {
  const m = DATA.mascots[key];
  const file = m ? fileOf(m, 'main') : '';
  return `<img src="${PETS[file] || ''}" data-pet="${file}" alt="${alt}" width="${size}" height="${size}">`;
}

// Перший екран не чекає улюбленців: тут — коли вже готові ті, що є в телефоні, і головні пози (тур чекає своєї)
let petsLoaded = Promise.resolve();
export const petsReady = () => petsLoaded;

// blob-URL фото за імʼям файлу пози (наклейки в редакторі фото); ще не докачане — порожньо
export const petFileSrc = (file) => PETS[file] || '';

// Усі файли поз улюбленця без повторів, головна першою
export const petFiles = (key) => {
  const m = DATA.mascots[key];
  return m ? [...new Set([m.poses.main, ...Object.values(m.poses)].filter(Boolean))] : [];
};

// data-pet — щоб фото, яке докачалось пізніше, вставилось у вже намальовані картки
export function mascotImg(key, pose = 'main') {
  const m = DATA.mascots[key];
  if (!m) return '';
  const file = fileOf(m, pose);
  return `<img src="${PETS[file] || ''}" data-pet="${file}" alt="${m.name}" width="160" height="160" style="--tilt:${m.tilt}deg" decoding="async">`;
}

// Фото пози за імʼям файлу (карточки «Найди пару»); докачане пізніше вставиться само (data-pet)
export function petFileImg(file) {
  const f = String(file).replace(/["<>&]/g, '');
  return `<img src="${PETS[f] || ''}" data-pet="${f}" alt="" width="160" height="160" decoding="async" draggable="false">`;
}

const allFiles = () => [...new Set(Object.values(DATA.mascots).flatMap((m) => Object.values(m.poses)))];

// Фото готове — у вже намальовані картки (екран малюється, не чекаючи улюбленців)
const fill = (f) => document.querySelectorAll(`img[data-pet="${CSS.escape(f)}"]`).forEach((img) => { img.src = PETS[f]; });

async function loadOne(f) {
  if (PETS[f]) return;
  try {
    // Версія фото (час заливки) з boot: та сама версія — береться з телефона, без мережі
    PETS[f] = await imageUrl(f, DATA.imgs?.[f]);
    fill(f);
  } catch { /* без фото лишиться рамка — не причина не відкрити застосунок */ }
}

// Перший екран: усе, що вже є в кеші телефона (мить, без мережі), і головні пози з мережі — та поза туру, де вона є
// (тур — перше, що бачать); решту докачує rest() у фоні після показу. Екран цього не чекає (0.7.197) — petsReady()
export function loadPets() {
  const first = loadFirst();
  petsLoaded = first.then(() => {}, () => {});
  return first;
}

async function loadFirst() {
  await Promise.all(allFiles().map(async (f) => {
    if (PETS[f]) return;
    PETS[f] = await cachedImageUrl(f, DATA.imgs?.[f]) || '';
    if (PETS[f]) fill(f);
  }));
  const main = [...new Set(Object.values(DATA.mascots).flatMap((m) => [fileOf(m, 'main'), m.poses.tour].filter(Boolean)))];
  await Promise.all(main.map(loadOne));
  return async () => {
    await Promise.all(allFiles().map(loadOne));
    dropStaleImages(allFiles().map((f) => [f, DATA.imgs?.[f]]));
  };
}
