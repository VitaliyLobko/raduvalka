// Фото над тортом у ритуалі дня народження: гірлянда, «Наше фото» з альбому полароїдом, під ним улюбленці.
// Фото — лише розшифровані blob: з альбому й аватарок, у коді й на сервері їх нема. Альбом порожній — гірлянда й улюбленці без полароїда; нема й улюбленців — null
import { h } from './ui.js';
import { US } from './usphoto.js';
import { DATA } from './data.js';
import { petSrc, petName, petsReady, firstPose } from './icons.js';


function card(src, label, cls) {
  return h('span', { class: `bc-card ${cls}` }, h('span', { class: 'bc-pin' }),
    h('img', { src, alt: '', decoding: 'async' }), h('b', {}, label));
}

export async function bdayPhotos() {
  await US.ready();
  // Останнє додане в «Наши фото» — те, яке щойно поклали для свята; однакове на обох телефонах
  const us = US.list().at(-1)?.url;
  await Promise.resolve(petsReady()).catch(() => {});
  const pets = Object.keys(DATA.mascots || {}).slice(0, 3)
    .map((k) => [petSrc(k, firstPose(k, 'party', 'festive')) || petSrc(k), petName(k)]).filter(([s]) => s);
  if (!us && !pets.length) return null;
  const bulbs = Array.from({ length: 13 }, (_, i) => {
    const b = h('i', { class: 'bc-bulb' });
    b.style.cssText = `left:${4 + i * 7.6}%;top:${(Math.sin((i / 12) * Math.PI) * 22).toFixed(1)}px;--i:${i}`;
    return b;
  });
  return h('div', { class: 'bc-photos', 'aria-hidden': 'true' },
    h('span', { class: 'bc-wire' }, ...bulbs),
    us ? card(us, 'Мы ♥', 'is-us') : null, ...pets.map(([src, name], i) => card(src, name, `is-pet is-p${i}`)));
}
