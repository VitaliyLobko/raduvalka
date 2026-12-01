// Фони відеодзвінка: знімки фону наших тем (у двох орієнтаціях — під вертикальну й горизонтальну камеру,
// щоб обрізка не зʼїла головне) і фото зі стоку; t — мале превʼю для кнопки
const DIR = new URL('../vendor/backdrops/', import.meta.url).href;
const theme = (k, name) => ({ k, name, p: `${DIR}${k}-p.jpg`, l: `${DIR}${k}-l.jpg`, t: `${DIR}${k}-t.jpg` });
// Фото — Unsplash (Unsplash License, підпис не обовʼязковий); у дужках — номер фото на images.unsplash.com
const photo = (k, name) => ({ k, name, p: `${DIR}${k}.jpg`, t: `${DIR}${k}-t.jpg` });

export const BACKDROPS = [
  theme('milky', 'Млечный Путь'),
  theme('aurora', 'Сияние'),
  theme('spring', 'Весна'),
  theme('spring-night', 'Весна ночью'),
  photo('palm', 'Пальма'), // (photo-1625505826533-5c80aca7d157)
  photo('tropic', 'Тропики'), // (photo-1529348915581-73628f0cf212)
  photo('beach', 'Пляж'), // (photo-1507525428034-b723cf961d3e)
  photo('cozy', 'Уют'), // (photo-1601617956235-c97e358d054f)
  photo('lamp', 'Вечер'), // (photo-1660836211766-3204eedad26c)
  // Згенеровані нами самими
  photo('dugout', 'Блиндаж'),
  photo('space', 'Космос'),
  photo('silo', 'Шахта'),
  // Freepik (безкоштовна ліцензія з підписом — підпис CREDITS показується під стрічкою)
  photo('neon', 'Неон'),
  photo('cyber', 'Кибер'),
];

// Підпис авторів, яких ліцензія вимагає назвати
export const CREDITS = 'Фото «Неон» и «Кибер» — Freepik';
