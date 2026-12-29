// Файл «як файл» (документ, архів, відео — що завгодно до 25 МБ): шифрується на телефоні й іде в R2 одним запитом.
// Модуль вантажиться лише тоді, коли вибрали файл чи тиснуть «Скачать» (лежить у кеші оболонки)
import { API, bearer, authFetch, retryAuth } from './api.js';
import { seal, sealFile, openBlob, openDeep } from './seal.js';
import { h, toast } from './ui.js';
import { DATA } from './data.js';
import { sexIcon } from './circle.js';
import { DRAW_TYPE } from './drawcard.js';

export const MAX_FILE = 25 * 1024 * 1024;

// Розмір по-людськи: 820 КБ, 3,4 МБ
export function fileSize(n) {
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',')} МБ`;
}

const b64u = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

// Смужка над рядком: назва, відсотки, ✕ — скасувати
function progress(name, onCancel, icon = '📎') {
  const bar = h('i', { class: 'file-up-bar' });
  const pct = h('span', { class: 'file-up-pct' }, '0%');
  const el = h('div', { class: 'file-up', role: 'status' },
    h('span', { class: 'file-up-name' }, `${icon} ${name}`), pct,
    h('button', { type: 'button', class: 'file-up-x', 'aria-label': 'Отменить отправку', onclick: onCancel }, '✕'), bar);
  document.body.append(el);
  let raf = 0;
  let want = 0;
  return {
    // Подія прогресу приходить часто — малюємо не частіше кадру
    set(p) {
      want = p;
      raf ||= requestAnimationFrame(() => {
        raf = 0;
        bar.style.transform = `scaleX(${want})`;
        pct.textContent = `${Math.round(want * 100)}%`;
      });
    },
    done() { cancelAnimationFrame(raf); el.remove(); },
  };
}

// re — { quote, on }: файл у відповідь на повідомлення; voice — { d, w }: це голосове (секунди й хвиля).
// Повертає true, коли пішло (голосове без зв'язку лишається на екрані запису — ➤ ще раз)
// circle — { d, p }: відеокружок (circlerec.js), p — обкладинка data:image (шифрується, як назва)
export async function sendFile(file, done, re = null, voice = null, circle = null) {
  if (!file.size) { toast('Файл пустой'); return false; }
  if (file.size > MAX_FILE) { toast(`Файл ${fileSize(file.size)} — можно до 25 МБ`); return false; }
  const name = (file.name || 'файл').slice(0, 200);
  const drawn = file.type === DRAW_TYPE;
  let xhr = null;
  const bar = progress(name, () => xhr?.abort(), voice ? '🎤' : circle ? sexIcon(DATA.side) : drawn ? '✏️' : '📎');
  try {
    const [body, n, quote, w, p] = await Promise.all([
      sealFile(file),
      seal(name),
      re?.quote ? seal(String(re.quote).slice(0, 300)) : null,
      voice?.w ? seal(voice.w) : '',
      circle?.p ? seal(circle.p) : '',
    ]);
    const meta = b64u(JSON.stringify({
      n, t: file.type || 'application/octet-stream', s: file.size,
      ...(re?.quote ? { quote, on: re.on } : {}), ...(re?.mascot ? { mascot: re.mascot } : {}),
      ...(voice ? { v: 1, d: voice.d, w } : {}), ...(circle ? { c: 1, d: circle.d, ...(p ? { p } : {}) } : {}),
    }));
    const up = () => new Promise((ok, no) => {
      xhr = new XMLHttpRequest();
      xhr.open('POST', `${API}/api/files`);
      xhr.setRequestHeader('authorization', `Bearer ${bearer()}`);
      xhr.setRequestHeader('x-file-meta', meta);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) bar.set(e.loaded / e.total); };
      xhr.onload = () => {
        let j = null;
        try { j = JSON.parse(xhr.responseText); } catch { /* не JSON */ }
        if (xhr.status < 300 && j) ok(j);
        else no(Object.assign(new Error(`api ${xhr.status}`), { status: xhr.status, code: j?.error, side: j?.side }));
      };
      xhr.onerror = () => no(new Error('net'));
      xhr.onabort = () => no(Object.assign(new Error('abort'), { abort: true }));
      xhr.send(body);
    });
    // Пристрій відключили — ще раз із ключем
    const meme = await retryAuth(up);
    await openDeep(meme);
    DATA.memes = [meme, ...(DATA.memes || [])];
    toast(voice ? 'Голосовое отправлено 🎤' : circle ? `Кружочек отправлен ${sexIcon(DATA.side)}` : drawn ? 'Рисунок отправлен ✏️' : 'Файл отправлен 📎');
    done?.();
    return true;
  } catch (e) {
    if (e.abort) toast('Отправка отменена');
    else if (e.status === 429) toast(voice || circle ? 'На сегодня голосовых и кружочков хватит — завтра снова можно' : 'На сегодня файлов хватит — завтра снова можно');
    else if (e.status === 503) toast('Файлы пока не подключены');
    else if (e.status === 507) toast('Хранилище файлов заполнено — удали старые файлы из переписки');
    else if (e.status === 413) toast('Файл слишком большой — можно до 25 МБ');
    else toast('Не отправилось — нет связи');
    return false;
  } finally {
    bar.done();
  }
}

// «Скачать»: байти з R2 → розшифрувати → зберегти під справжньою назвою й типом
const busy = new Set();
// Сам файл (розшифрований) — для скачування й для програвача голосових у чаті
export async function fileBlob(m) {
  const res = await authFetch(`${API}/api/memes/${m.id}/file`, { cache: 'no-store' });
  if (!res.ok) throw Object.assign(new Error(`api ${res.status}`), { status: res.status });
  return new Blob([await openBlob(await res.blob())], { type: m.file.t || 'application/octet-stream' });
}
export async function downloadFile(m) {
  if (busy.has(m.id)) return;
  busy.add(m.id);
  toast('Скачиваю…');
  try {
    const url = URL.createObjectURL(await fileBlob(m));
    const a = h('a', { href: url, download: m.file.n || 'файл', hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    // Посилання живе, доки браузер забирає файл
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    toast(e.status === 404 ? 'Файла уже нет' : 'Не скачалось — нет связи');
  } finally {
    busy.delete(m.id);
  }
}
