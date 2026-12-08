// «🔮 Таро» гадає Поліна: її фото — з воркера за ключем пари (у публічний репозиторій не йде), раз за запуск
import { get } from './api.js';
import { h } from './ui.js';

let once = null;
const reader = () => (once ||= get('tarot/reader').catch(() => null));

// Поліна каже: кругле фото (одне з кількох, навмання) зліва, текст (el) поруч; фото нема — лишається сам текст
export function polinaSays(el) {
  const pic = h('img', { class: 'tr-polina-pic', alt: 'Полина', width: '48', height: '48', hidden: true });
  reader().then((r) => {
    if (!r?.imgs?.length) return;
    pic.src = r.imgs[Math.floor(Math.random() * r.imgs.length)];
    pic.hidden = false;
  });
  return h('div', { class: 'tr-polina' }, pic, el);
}
