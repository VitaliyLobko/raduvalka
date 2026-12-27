// Відеокружок у чаті: коло з ▶ і тривалістю; тап — розшифрувати й грати зі звуком, ще тап — пауза.
// Файл тягнеться лише на тап (як голосове) — переписка не качає відео сама
import { h, toast } from './ui.js';
import { DATA } from './data.js';

// Значок кружка — хто записав: від нього синій квадратик з ♂, від неї рожевий з ♀ (SVG — однаковий на всіх телефонах);
// у тексті (тост, цитата) — сам гліф
export const sexIcon = (side) => (side === 'vona' ? '♀︎' : '♂︎');
const GLYPH = {
  vona: '<circle cx="12" cy="9.6" r="4.6"/><path d="M12 14.2V20.5M9 17.6h6"/>',
  vin: '<circle cx="10.2" cy="13.8" r="4.6"/><path d="M13.5 10.5 18.6 5.4M14.4 5.4h4.2v4.2"/>',
};
export const sexSvg = (side) => {
  const s = side === 'vona' ? 'vona' : 'vin';
  return `<svg class="sex-badge is-${s}" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6.5"/><g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[s]}</g></svg>`;
};
export const circleFrom = (m) => (m.mine ? DATA.side : DATA.side === 'vin' ? 'vona' : 'vin');
export const sexMark = (side) => h('span', { class: 'cc-mark', 'aria-hidden': 'true', html: sexSvg(side) });
export const circleMark = (m) => sexMark(circleFrom(m));

export const isCircle = (m) => !!m?.file && m.file.c === 1 && /^video\//.test(m.file.t || '');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>';
const R = 48;
const LEN = 2 * Math.PI * R;
let playing = null;

export function circleCard(m, { load }) {
  const secs = Number(m.file.d) || 0;
  if (m.gone) return h('p', { class: 'meme-gone' }, `${sexIcon(circleFrom(m))} Кружочек ${secs ? mmss(secs) : ''} удалён, чтобы освободить место`);
  const video = h('video', { class: 'cc-video', playsinline: true, preload: 'auto' });
  // Обкладинка — кадр з початку запису (старі кружки без неї — фіолетове коло); лише картинка data:, не адреса
  const pic = /^data:image\/(webp|jpeg);base64,/.test(m.file.p || '') ? h('img', { class: 'cc-poster', src: m.file.p, alt: '' }) : null;
  const ring = h('span', { class: 'cc-ring', 'aria-hidden': 'true', html: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}"/></svg>` });
  const time = h('span', { class: 'cc-time' }, mmss(secs));
  const icon = h('span', { class: 'cc-play', html: PLAY });
  const card = h('button', { type: 'button', class: 'circle-card', 'aria-label': `Кружочек ${mmss(secs)} — смотреть` }, pic, video, ring, icon, time);
  const arc = ring.querySelector('circle');
  arc.style.strokeDasharray = `${LEN}`;
  arc.style.strokeDashoffset = `${LEN}`;
  let url = null;
  let busy = false;
  const paint = () => {
    const all = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : secs;
    const t = video.currentTime || 0;
    arc.style.strokeDashoffset = `${LEN * (1 - (all ? Math.min(1, t / all) : 0))}`;
    time.textContent = !video.paused || t > 0 ? mmss(t) : mmss(all);
  };
  video.addEventListener('play', () => { if (playing && playing !== video) playing.pause(); playing = video; card.classList.add('is-playing'); });
  video.addEventListener('pause', () => { if (playing === video) playing = null; card.classList.remove('is-playing'); if (!card.isConnected && url) URL.revokeObjectURL(url); });
  video.addEventListener('ended', () => { video.currentTime = 0; paint(); });
  video.addEventListener('timeupdate', paint);
  card.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (busy) return;
    if (url) { if (video.paused) video.play().catch(() => {}); else video.pause(); return; }
    busy = true;
    card.classList.add('is-loading');
    try {
      url = URL.createObjectURL(await load());
      video.src = url;
      card.classList.add('is-ready');
      await video.play();
    } catch (err) {
      toast(err?.status === 404 ? 'Кружочка уже нет' : err?.name === 'NotAllowedError' ? 'Не играет — нажми ещё раз' : 'Не загрузилось — нет связи');
    } finally {
      busy = false;
      card.classList.remove('is-loading');
    }
  });
  return card;
}
