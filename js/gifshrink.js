// Завелика гифка (memes.js prepare) — спитати й перезібрати меншою: кадри розбирає браузер (ImageDecoder, Chrome 94+),
// збирає vendor/gifenc (MIT). Кадри по одному, щоб не тримати всю анімацію в памʼяті. Модуль вантажиться лише тоді
import { h, toast, hideToast } from './ui.js';

const mb = (n) => `${(n / 1e6).toFixed(1).replace('.', ',')} МБ`;
export const canShrink = () => typeof window.ImageDecoder === 'function';

// «Уменьшить?» — true / false
export function askShrink(size, max) {
  return new Promise((done) => {
    const close = (v) => { el.remove(); done(v); };
    const el = h('div', { class: 'ask gif-shrink', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Гифка слишком большая' },
      h('div', { class: 'ask-card' },
        h('h2', { class: 'title' }, `Гифка ${mb(size)}`),
        h('p', { class: 'gif-shrink-sub' }, `Можно отправить до ${mb(max)}. Уменьшить её? Анимация останется, картинка станет меньше.`),
        h('div', { class: 'gif-shrink-actions' },
          h('button', { type: 'button', class: 'btn gif-shrink-no', onclick: () => close(false) }, 'Отмена'),
          h('button', { type: 'button', class: 'btn btn-star gif-shrink-yes', onclick: () => close(true) }, 'Уменьшить'))));
    document.body.append(el);
  });
}

// Один прохід: найдовша сторона side, кожен step-й кадр (затримки пропущених додаються до взятого)
async function encode(data, side, step, gifenc) {
  const { GIFEncoder, quantize, applyPalette } = gifenc;
  const dec = new ImageDecoder({ data, type: 'image/gif' });
  await dec.tracks.ready;
  await dec.completed;
  const n = dec.tracks.selectedTrack.frameCount;
  const gif = GIFEncoder();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  try {
    for (let i = 0; i < n; i += step) {
      let delay = 0;
      let img = null;
      for (let j = i; j < Math.min(n, i + step); j++) {
        const { image } = await dec.decode({ frameIndex: j });
        delay += (image.duration || 100000) / 1000;
        if (j === i) img = image; else image.close();
      }
      const k = Math.min(1, side / Math.max(img.displayWidth, img.displayHeight));
      const w = Math.max(1, Math.round(img.displayWidth * k));
      const hh = Math.max(1, Math.round(img.displayHeight * k));
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; } else ctx.clearRect(0, 0, w, hh);
      // Без згладжування: кадр лишається в кольорах гифки (≤256) — палітра миттєва й точна, нових відтінків нема
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, w, hh);
      img.close();
      const { data: px } = ctx.getImageData(0, 0, w, hh);
      const palette = quantize(px, 256, { format: 'rgba4444', oneBitAlpha: true });
      const index = applyPalette(px, palette, 'rgba4444');
      const clear = palette.findIndex((c) => c[3] === 0);
      gif.writeFrame(index, w, hh, {
        palette, delay: Math.max(20, Math.round(delay)), repeat: 0,
        ...(clear >= 0 ? { transparent: true, transparentIndex: clear, dispose: 2 } : {}),
      });
      // Віддати потік інтерфейсу: довга гифка інакше «підвісила» б сторінку
      await new Promise((r) => { setTimeout(r, 0); });
    }
  } finally { dec.close(); }
  gif.finish();
  return { blob: new Blob([gif.bytes()], { type: 'image/gif' }), frames: n };
}

// Зменшити до max байтів: спершу розмір кадру з відношення площ, далі — менше й через кадр. null — не вийшло
export async function shrinkGif(file, max) {
  const gifenc = await import('../vendor/gifenc/gifenc.esm.js');
  const data = await file.arrayBuffer();
  const probe = new ImageDecoder({ data, type: 'image/gif' });
  await probe.tracks.ready;
  const first = (await probe.decode({ frameIndex: 0 })).image;
  const long = Math.max(first.displayWidth, first.displayHeight);
  const frames = probe.tracks.selectedTrack.frameCount;
  first.close();
  probe.close();
  let side = Math.min(480, Math.round(long * Math.sqrt((max * 0.8) / file.size)));
  let step = 1;
  toast('Уменьшаю гифку…', null, 60000);
  try {
    for (let i = 0; i < 4; i++) {
      const out = await encode(data, Math.max(80, side), step, gifenc);
      if (out.blob.size <= max) return out.blob;
      // Ще завелика: менше кадрів, якщо їх багато, і менший бік — за тим самим відношенням
      if (frames > 30 && step === 1) step = 2;
      side = Math.round(side * Math.min(0.85, Math.sqrt((max * 0.85) / out.blob.size)));
    }
    return null;
  } finally { hideToast('Уменьшаю гифку'); }
}
