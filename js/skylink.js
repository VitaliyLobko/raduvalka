// Сигнал на нічній Землі: дуга між двома вогниками й іскра, що біжить нею. Де вогники — знає лише приватне
// сховище пари (dev/skylink.mjs); у коді їх нема. Частки висоти картинки (--ih): x — від середини, y — знизу
import { h } from './ui.js';
import { getBlob } from './api.js';

const KEY = 'radovalka:skylink';
const EVERY = 12 * 3600e3;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const ok = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

function draw(pic, { a, b, up }) {
  pic.querySelectorAll('.sky-link').forEach((x) => x.remove());
  pic.classList.toggle('has-link', ok(a) && ok(b));
  if (!ok(a) || !ok(b)) return;
  const c = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + (Number.isFinite(up) ? up : 0.16)];
  const px = ([x, y]) => [x * 1000 + 500, 1000 - y * 1000].map((v) => v.toFixed(1));
  const arc = `M${px(a)}Q${px(c)} ${px(b)}`;
  const dot = (p) => `<circle fill="url(#slg)" cx="${px(p)[0]}" cy="${px(p)[1]}" r="30"/>`;
  // Шлях іскри — ключові кадри link-spark (сама анімація й паузи фону — у css/app.css)
  const N = 24;
  const ih = (v) => `calc(var(--ih) * ${v.toFixed(4)})`;
  const way = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    const [x, y] = [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k]);
    return `${(t * 60).toFixed(1)}%{transform:translate(${ih(x)},${ih(-y)});opacity:${i === 0 || i === N ? 0 : 1}}`;
  });
  pic.prepend(h('span', { class: 'sky-link', html: `<style>@keyframes link-spark{${way.join('')}100%{transform:translate(${ih(b[0])},${ih(-b[1])});opacity:0}}</style>
<svg viewBox="0 0 1000 1000"><defs><radialGradient id="slg"><stop offset="0" stop-color="#FFFDF2"/><stop offset=".12" stop-color="#FFE3A0"/><stop offset=".28" stop-color="#FFB84E" stop-opacity=".45"/><stop offset="1" stop-color="#FFA83C" stop-opacity="0"/></radialGradient></defs>
<path class="sl-glow" d="${arc}"/><path class="sl-line" d="${arc}"/>${dot(a)}${dot(b)}</svg>` }));
}

// Одразу — з памʼяті телефона; раз на 12 годин звіряємо зі сховищем
export function skyLink(pic) {
  const had = read();
  draw(pic, had);
  if (Date.now() - (had.at || 0) < EVERY) return;
  setTimeout(async () => {
    let got = {};
    try { got = JSON.parse(await (await getBlob('fire18/skylink')).text()); } catch (e) { if (e?.status !== 404) return; }
    try { localStorage.setItem(KEY, JSON.stringify({ ...got, at: Date.now() })); } catch { /* приватне вікно */ }
    draw(pic, got);
  }, 7000);
}
