// Погода від настрою (checkin.js weatherOf): «🥶 Замерзаю» — хуртовина, «🥵 Жарко» — спека з маревом, «🤯» — вихор думок. В обох на фоні,
// поки той, хто відмітив, не відмітиться інакше, і не довше кінця дня; гроза важливіша — під нею погоди нема.
// Хуртовина: холодна імла, сніг косо за вітром двома шарами, пориви раз на 6–12 с (сніг мчить швидше, біліє імла),
// позьомка внизу, іній по краях. Звук — тихий вітер (sound.js windSound), лише зі звуками й на відкритому екрані.
// Спека: тепла імла, велике сонце з променями, що поволі обертаються, над низом тремтить повітря.
// «🤯» — вихор думок: справжня лійка смерчу гуляє по небу й вигинається, по ній угору закручуються 💡, «?», «!» і формули;
// раз на 12–18 с під хмарою мʼяко спалахує «пуф»; швидкість обертання стала — прискорення читалось як ривки.
// «🥰 Скучаю» — квіти падають і лягають купою, пливуть сердечка, час від часу конфеті; до наступної відмітки того, хто поставив.
// Менше руху чи «спокійний фон» — усе стоїть, без поривів
import { h, reduceMotion } from './ui.js';
import { windSound, rustle, rustleStop } from './sound.js';

const html = document.documentElement;
const calm = () => reduceMotion || html.classList.contains('is-still');
const idle = () => document.hidden || html.classList.contains('is-covered');

let sky = null;
let kind = '';
let gustTimer = 0;
let windTimer = 0;
const windSync = () => windSound(kind === 'snow');
document.addEventListener('visibilitychange', windSync);

// Однакові на кожному відкритті (свій генератор)
const seeded = (seed) => {
  let s = seed;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
};

// Сніжинки: дальні — дрібні й повільніші, ближні — більші, розмиті й витягнуті вздовж вітру (штрихи); лише transform
function flakes() {
  const r = seeded(17);
  const out = [];
  const add = (n, near) => {
    for (let i = 0; i < n; i += 1) {
      const d = near ? 0.9 + r() * 0.6 : 1.7 + r() * 1.2;
      const size = near ? 5 + r() * 5 : 2.4 + r() * 2.6;
      const el = h('i', { class: `wx-flake${near ? ' is-near' : ''}` });
      el.style.cssText = `left:${(r() * 150 - 70).toFixed(1)}%;top:${(r() * 130 - 30).toFixed(1)}%;width:${(size * (near ? 2.6 : 1.3)).toFixed(1)}px;height:${size.toFixed(1)}px;`
        + `--o:${(near ? 0.7 + r() * 0.3 : 0.55 + r() * 0.35).toFixed(2)};--d:${d.toFixed(2)}s;--dl:${(-r() * d * 1.5).toFixed(2)}s;--w:${(r() * 40 - 20).toFixed(0)}px`;
      out.push(el);
    }
  };
  add(150, false);
  add(46, true);
  return out;
}

// Пелена: широкі розмиті білі смуги, що проносяться через увесь екран за вітром — повітря повне снігу
const sheets = () => [0, 1, 2].map((i) => {
  const el = h('i', { class: 'wx-sheet' });
  el.style.cssText = `top:${[18, 46, 70][i]}%;--d:${[5.5, 7, 6.2][i]}s;--dl:${[-1, -4.2, -2.6][i]}s;--o:${[0.5, 0.42, 0.55][i]}`;
  return el;
});

// Позьомка: довгі білі смуги біля землі, що мчать за вітром
const drifts = () => [0, 1, 2, 3].map((i) => {
  const el = h('i', { class: 'wx-drift' });
  el.style.cssText = `bottom:${[2, 8, 15, 5][i]}%;--d:${[3.2, 4.4, 5.6, 3.8][i]}s;--dl:${[-0.4, -2.1, -3.5, -1.2][i]}s;--o:${[0.7, 0.5, 0.35, 0.6][i]}`;
  return el;
});

// Іній по краях: шум, перетворений на білі кристалики, лише біля країв (малюється один раз)
const FROST = '<svg aria-hidden="true" width="100%" height="100%"><filter id="wx-frost-f" x="0" y="0" width="100%" height="100%">'
  + '<feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4"/>'
  + '<feColorMatrix values="0 0 0 0 .93  0 0 0 0 .96  0 0 0 0 1  0 0 0 -2.6 1.75"/></filter>'
  + '<rect width="100%" height="100%" filter="url(#wx-frost-f)"/></svg>';

// Хвилі марева: тонкі хвилясті лінії піднімаються від низу й тануть
const WAVE = '<svg viewBox="0 0 400 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10 Q25 2 50 10 T100 10 T150 10 T200 10 T250 10 T300 10 T350 10 T400 10" fill="none"/></svg>';
const waves = () => [0, 1, 2, 3, 4, 5].map((i) => {
  const el = h('i', { class: 'wx-wave', html: WAVE });
  el.style.cssText = `bottom:${[4, 10, 2, 14, 7, 18][i]}%;--d:${[7, 8.5, 6.5, 9, 7.5, 8][i]}s;--dl:${(-i * 1.35).toFixed(2)}s`;
  return el;
});

// Порив: сніг мчить удвічі швидше секунду-дві, імла біліє
function gust() {
  if (!sky || kind !== 'snow' || idle() || calm()) return;
  const flakesNow = sky.getAnimations({ subtree: true }).filter((a) => a.animationName === 'wx-blow');
  for (const a of flakesNow) a.updatePlaybackRate(2);
  sky.querySelector('.wx-white')?.animate([{ opacity: 0 }, { opacity: 0.45, offset: 0.35 }, { opacity: 0 }], { duration: 2600, easing: 'ease-in-out' });
  setTimeout(() => { for (const a of flakesNow) a.updatePlaybackRate(1); }, 1700);
}
function gustLoop() {
  clearTimeout(gustTimer);
  gustTimer = setTimeout(() => { gust(); gustLoop(); }, 6000 + Math.random() * 6000);
}

// Вихор думок: лійка торнадо — «димова тканина» натягнута смужками на зігнуту вісь (широко під хмарою, тонким хоботом
// донизу) і зсувається вбік — обертається; клубки по краях, біля землі — вихор уламків. Вісь гуляє: низ ходить по екрану,
// тіло вигинається. Знаки й формули підіймаються по тій самій осі й угорі розлітаються.
// Усе на двох canvas: дим — у половину роздільності (мʼякий, у рази дешевше), знаки — у повній.
// Жодних змін style щокадру й читань innerWidth у циклі — інакше сторінка перераховується й гальмує
const GLYPHS = ['E=mc²', '💡', '🤔', '?', 'a²+b²=c²', '😊', '!', '∫', '✨', '🤩', 'π≈3,14', '?!', '😂', '√2', '💭', 'x²',
  '🥰', '∞', 'eⁱᵖ+1=0', '😜', '💡', '∑', '!?', '😍', '2+2', '?', '🙃', 'sin x', '✨', 'Δ', '😅', '!', 'φ', '💡', '🤯', 'n!'];
const TOP = 0.08;
const TIP = 0.66;
const RISE = 9000;
const PUFFS = 110;
const DEBRIS = 28;
const CLOUD = 16;
const BANDS = 5;
const TWIST = 7;
const OMEGA = 1 / 420;
const SCALE = 0.5;
let tw = null;

// Розміри екрана — у tw.W, tw.H (measure): читати innerWidth біля кожного клубка після зсуву знаків — це
// перерахунок розкладки сторінки сотні разів за кадр
const rTop = () => Math.min(tw.W * 0.46, 220);
// Радіус лійки на висоті u (0 — під хмарою, 1 — вістря): увігнутий конус, як у справжнього смерчу
const radius = (u) => 13 + (rTop() - 13) * (1 - u) ** 1.8;
// Вісь: верх майже на місці, низ гуляє по екрану; посередині тіло вигинається хвилею
function axis(u) {
  const W = tw.W;
  const c = tw.clock;
  const top = W / 2 + W * 0.06 * Math.sin(c / 9000);
  const low = W / 2 + W * 0.2 * Math.sin(c / 6100) + W * 0.07 * Math.sin(c / 2300 + 1);
  return top + (low - top) * u ** 1.4 + W * 0.06 * Math.sin(u * Math.PI) * Math.sin(c / 1700);
}

// Мʼякий клубок: радіальний градієнт; два відтінки — освітлений бік і тінь
const TONES = { dark: [[238, 228, 255], [150, 128, 205]], light: [[150, 128, 190], [70, 50, 108]] };
function sprite([r, g, b]) {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.45, `rgba(${r},${g},${b},.5)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, 48, 48);
  return c;
}

function tornado() {
  const r = seeded(23);
  const els = GLYPHS.map((g) => ({ g, size: /[\u{1F600}-\u{1FAFF}]/u.test(g) ? 19 + r() * 9 : g.length > 4 ? 12 + r() * 4 : 14 + r() * 10 }));
  const canvas = h('canvas', { class: 'wx-vortex' });
  const ideas = h('canvas', { class: 'wx-ideas' });
  const layer = document.createElement('canvas');
  tw = {
    els, canvas, ctx: canvas.getContext('2d'), ideas, ictx: ideas.getContext('2d'), glyphs: {}, layer, lctx: layer.getContext('2d'), edges: null, sprites: {},
    ph: GLYPHS.map((_, i) => (i / GLYPHS.length + r() * 0.03) % 1), th: GLYPHS.map(() => r() * Math.PI * 2),
    // Три чверті клубків — у смугах, що спіраллю обвивають лійку (видно обертання), решта — рівно по тілу
    puffs: Array.from({ length: PUFFS }, (_, i) => ({ u: r(), off: i % 4 ? (i % BANDS) * Math.PI * 2 / BANDS + (r() - 0.5) * 0.8 : r() * Math.PI * 2,
      s: 0.75 + r() * 0.5, a: 0.55 + r() * 0.45 })),
    debris: Array.from({ length: DEBRIS }, () => ({ k: r(), th: r() * Math.PI * 2, s: 0.5 + r() * 0.8, h: r() })),
    cloud: Array.from({ length: CLOUD }, () => ({ th: r() * Math.PI * 2, k: 0.6 + r() * 0.7, s: 0.8 + r() * 0.6 })),
    clock: r() * 20000, rot: 0, last: 0, raf: 0,
  };
  return h('i', { class: 'wx-tornado' }, canvas, ideas, h('i', { class: 'wx-puff' }));
}

// «Димова тканина» лійки: смуга з клубків, що безшовно повторюється вбік і вниз (TEX_W × TEX_H, праворуч — копія
// перших TEX_W/2, щоб брати шматок без розриву). Малюється раз на тему
const TEX_W = 512;
const TEX_H = 192;
function fabric(lit, shade) {
  const c = document.createElement('canvas');
  c.width = TEX_W * 1.5;
  c.height = TEX_H;
  const x = c.getContext('2d');
  const r = seeded(41);
  for (let i = 0; i < 140; i++) {
    const px = r() * TEX_W;
    const py = r() * TEX_H;
    const s = 44 + r() * 76;
    x.globalAlpha = 0.18 + r() * 0.32;
    const img = r() < 0.55 ? lit : shade;
    // Повтор по краях — щоб тканина зшивалась сама з собою
    for (const dx of [-TEX_W, 0, TEX_W]) for (const dy of [-TEX_H, 0, TEX_H]) x.drawImage(img, px + dx - s / 2, py + dy - s / 2, s, s);
  }
  x.globalAlpha = 1;
  return c;
}

// Мʼякий край смужки: прозоро → щільно (ліворуч) і навпаки (праворуч); стирає краї через destination-out
function edges() {
  return [1, -1].map((dir) => {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 1;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(dir > 0 ? 0 : 32, 0, dir > 0 ? 32 : 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 1);
    return c;
  });
}

function draw() {
  const { canvas, ctx, W, H } = tw;
  if (canvas.width !== Math.round(W * SCALE) || canvas.height !== Math.round(H * SCALE)) {
    canvas.width = tw.layer.width = Math.round(W * SCALE);
    canvas.height = tw.layer.height = Math.round(H * SCALE);
  }
  const theme = html.hasAttribute('data-dark') ? 'dark' : 'light';
  const dark = theme === 'dark';
  const set = tw.sprites[theme] || (tw.sprites[theme] = (([l, s]) => [l, s, fabric(l, s)])(TONES[theme].map(sprite)));
  const [lit, shade, tex] = set;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const top = H * TOP;
  const tip = H * TIP;
  const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
  const [cLit, cShade] = TONES[theme];
  const blob = (img, x, y, size, a) => { ctx.globalAlpha = a; ctx.drawImage(img, x - size / 2, y - size / 2, size, size); };
  // Хмара, з якої звисає лійка: темна основа й світліші клубки зверху, поволі обертається
  const tx = axis(0);
  tw.cloud.forEach((p, i) => {
    const th = p.th + tw.rot * 0.25;
    const R = rTop() * 1.3 * p.k;
    blob(i % 3 ? shade : lit, tx + R * Math.cos(th), top - 14 + R * 0.2 * Math.sin(th), 96 * p.s, i % 3 ? 0.22 : 0.16);
  });
  // Тіло: смужками згори донизу натягуємо тканину на лійку; зсув убік — обертання (унизу закручено сильніше),
  // зсув угору — дим піднімається. Малюється на окремому шарі: краї кожної смужки стираються до прозорого
  const lc = tw.lctx;
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.clearRect(0, 0, tw.layer.width, tw.layer.height);
  const [eL, eR] = tw.edges || (tw.edges = edges());
  const N = 60;
  const span = tip - top;
  const turn = TEX_W / (Math.PI * 2);
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    const R = radius(u) * 1.15;
    const sx = (((tw.rot + TWIST * u) * turn) % TEX_W + TEX_W) % TEX_W;
    const sy = ((u * TEX_H - tw.clock / 45) % TEX_H + TEX_H) % TEX_H;
    const sh = Math.min(TEX_H / N * 1.6, TEX_H - sy);
    // Смужки — у пікселях шару, рівно встик: дробові межі давали світлі лінії на стиках
    const x0 = (axis(u) - R) * SCALE;
    const y0 = Math.round((top + span * i / N) * SCALE);
    const hh = Math.round((top + span * (i + 1) / N) * SCALE) - y0;
    const w = 2 * R * SCALE;
    const e = w * 0.28;
    if (hh <= 0) continue;
    lc.globalCompositeOperation = 'source-over';
    lc.globalAlpha = (dark ? 0.95 : 0.9) * Math.min(1, u * 5 + 0.3) * Math.min(1, (1 - u) * 10 + 0.35);
    lc.drawImage(tex, sx, sy, TEX_W / 2, sh, x0, y0, w, hh);
    lc.globalCompositeOperation = 'destination-out';
    lc.globalAlpha = 1;
    lc.drawImage(eL, x0 - 1, y0, e, hh);
    lc.drawImage(eR, x0 + w - e + 1, y0, e, hh);
  }
  // Обʼєм: ліворуч світло, праворуч тінь — лише поверх диму (source-atop), тож краї лишаються мʼякими
  const mid = axis(0.45);
  const vol = lc.createLinearGradient((mid - rTop() * 0.6) * SCALE, 0, (mid + rTop() * 0.6) * SCALE, 0);
  vol.addColorStop(0, rgba(cLit, dark ? 0.35 : 0.25));
  vol.addColorStop(0.45, rgba(cLit, 0));
  vol.addColorStop(1, rgba(cShade, dark ? 0.45 : 0.5));
  lc.globalCompositeOperation = 'source-atop';
  lc.fillStyle = vol;
  lc.fillRect(0, 0, tw.layer.width, tw.layer.height);
  lc.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Легке розмиття шару — згладжує сходинки між смужками; на маленькому шарі майже нічого не коштує
  ctx.filter = 'blur(2px)';
  ctx.drawImage(tw.layer, 0, 0);
  ctx.filter = 'none';
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  // Пухнасті клубки по краях — щоб обрис не був рівним
  for (const p of tw.puffs) {
    const th = p.off + tw.rot + TWIST * p.u;
    const c = Math.cos(th);
    if (Math.abs(c) < 0.7) continue;
    const R = radius(p.u);
    const fade = Math.min(1, p.u * 6 + 0.25) * Math.min(1, (1 - p.u) * 14 + 0.3);
    blob(c < 0 ? lit : shade, axis(p.u) + R * c, top + span * p.u, (10 + R * 0.6) * p.s, 0.3 * p.a * fade);
  }
  // Уламки біля землі: пласке кільце, що кружляє навколо вістря вдвічі швидше
  const bx = axis(1);
  for (const p of tw.debris) {
    const th = p.th + tw.rot * 2.2;
    const R = 14 + 60 * p.k;
    blob(shade, bx + R * Math.cos(th), tip + 4 - 30 * p.h * (1 - p.k) + R * 0.22 * Math.sin(th), 16 * p.s + 12 * p.k, 0.28);
  }
  ctx.globalAlpha = 1;
}

// Знак у картинку — раз на тему: емодзі з ліловим сяйвом, формули курсивом із засічками, решта — шрифтом застосунку.
// Знаки — теж на canvas (повна роздільність): 26 зсувів через style щокадру разом із димом гальмували всю сторінку
function glyphSprite({ g, size }, dark, dpr) {
  const emoji = /[\u{1F300}-\u{1FAFF}✨]/u.test(g);
  const math = !emoji && g.length > 2;
  const ui = getComputedStyle(html).getPropertyValue('--ui').trim() || 'sans-serif';
  const font = math ? `italic 600 ${size}px Georgia, 'Times New Roman', serif` : `700 ${size}px ${ui}`;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const pad = 10;
  const w = Math.ceil(probe.measureText(g).width + pad * 2);
  const hgt = Math.ceil(size * 1.4 + pad * 2);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr);
  c.height = Math.ceil(hgt * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  x.font = font;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const light = !dark && !emoji;
  x.shadowColor = emoji ? 'rgba(220,180,255,.8)' : light ? 'rgba(255,255,255,.9)' : 'rgba(200,150,255,.9)';
  x.shadowBlur = emoji ? 6 : 8;
  x.fillStyle = light ? '#5B2D8A' : '#FFF6FF';
  x.fillText(g, w / 2, hgt / 2);
  return { c, w, h: hgt };
}

// Знаки: від вістря (t=0) вгору по лійці (t=1), угорі — розлітаються з хмари
function place() {
  const { W, H, ideas, ictx } = tw;
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (ideas.width !== Math.round(W * dpr) || ideas.height !== Math.round(H * dpr)) {
    ideas.width = Math.round(W * dpr);
    ideas.height = Math.round(H * dpr);
  }
  const dark = html.hasAttribute('data-dark');
  const key = `${dark}|${dpr}`;
  const sprites = tw.glyphs[key] || (tw.glyphs[key] = tw.els.map((e) => glyphSprite(e, dark, dpr)));
  ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ictx.clearRect(0, 0, W, H);
  const top = H * TOP;
  const tip = H * TIP;
  tw.els.forEach((_, i) => {
    const t = (tw.ph[i] + tw.clock / RISE) % 1;
    const u = 1 - t;
    const out = t > 0.86 ? (t - 0.86) / 0.14 : 0;
    const rad = radius(u) * 0.85 + out * 140;
    const th = tw.th[i];
    const depth = (Math.sin(th) + 1) / 2;
    const x = axis(u) + rad * Math.cos(th);
    const y = tip - (tip - top) * t + rad * 0.14 * Math.sin(th) - out * 30;
    const k = 0.65 + 0.5 * depth;
    const o = Math.min(1, t * 7) * (1 - out) * (0.35 + 0.65 * depth);
    if (o < 0.02) return;
    const sp = sprites[i];
    ictx.globalAlpha = o;
    ictx.drawImage(sp.c, x - sp.w * k / 2, y - sp.h * k / 2, sp.w * k, sp.h * k);
  });
  ictx.globalAlpha = 1;
}

// Крок часу: лійка обертається, клубки поволі піднімаються по спіралі, знаки кружляють трохи повільніше за дим
function step(dt) {
  tw.clock += dt;
  tw.rot += dt * OMEGA;
  for (const p of tw.puffs) {
    p.u -= dt / 16000;
    if (p.u < 0) p.u += 1;
  }
  for (let i = 0; i < tw.th.length; i++) tw.th[i] += dt * OMEGA * 0.85;
}

function frame(now) {
  if (!tw) return;
  tw.raf = requestAnimationFrame(frame);
  const dt = now - tw.last;
  // На кожному кадрі екрана (на 90–120 Гц — через кадр, рівним кроком): обмеження в 30 к/с на таких екранах давало рваний ритм
  if (dt < 12) return;
  tw.last = now;
  if (!idle()) { step(Math.min(100, dt)); draw(); place(); }
}

// Розмір екрана — лише при старті й повороті
function measure() {
  if (tw) { tw.W = innerWidth; tw.H = innerHeight; }
  if (lv && (lv.W !== innerWidth || lv.H !== innerHeight)) { loveSize(); loveDraw(); }
}
addEventListener('resize', measure);

function tornadoStop() {
  if (tw) cancelAnimationFrame(tw.raf);
  tw = null;
}

// «Пуф»: під хмарою спалахує — ідеї вилітають
function puff() {
  if (!sky || kind !== 'mind' || !tw || idle() || calm()) return;
  const flash = sky.querySelector('.wx-puff');
  if (flash) flash.style.left = `${axis(0).toFixed(0)}px`;
  flash?.animate([{ opacity: 0, scale: '.3' }, { opacity: 0.9, scale: '1', offset: 0.25 }, { opacity: 0, scale: '2.2' }],
    { duration: 1800, easing: 'ease-out' });
}
function puffLoop() {
  clearTimeout(gustTimer);
  gustTimer = setTimeout(() => { puff(); puffLoop(); }, 12000 + Math.random() * 6000);
}

// «🥰 Скучаю»: екран засипає — квіти падають, кружляють і лягають купою від поля вводу аж до верху (≈2 хв відкритого
// застосунку; докуди засипало — памʼятаємо до кінця дня), знизу пливуть сердечка, раз на 7–11 с — феєрверк конфеті.
// Засипало до верху — «📲 Наклони телефон»: тримає нахил — купа сповзає вбік і зсипається за край, рівно — зупинилась.
// Летюче — один canvas (dpr ≤ 2), купа — окремий нерухомий canvas: малюється лише коли ляже квітка
// Квіти за сезоном (місяць за Києвом): зима — троянди й сніжинки, весна — тюльпани й сакура, літо — соняшники, осінь — листя
const SEASON_FLOWERS = {
  winter: ['🌹', '🌹', '💐', '🌺', '🌹', '❄️', '🌷', '🌺', '💐'],
  spring: ['🌸', '🌺', '🌷', '🌹', '🌼', '💐', '🌸', '🌷', '🌺'],
  summer: ['🌻', '🌼', '🌺', '🌻', '🌹', '💐', '🌸', '🌼', '🌻'],
  autumn: ['🍁', '🌹', '🍂', '🌻', '💐', '🍁', '🌺', '🍂', '🌹'],
};
const seasonOf = (m) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
const kyivMonth = () => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', month: 'numeric' }).format(new Date()));
let FLOWERS = SEASON_FLOWERS[seasonOf(kyivMonth())];
const HEARTS = ['💖', '💗', '💕', '❤️', '💞', '💓'];
const SPARKS = ['✨', '⭐', '🌟'];
const CONFETTI = ['#FF6FA8', '#FFC94D', '#8FD3FF', '#B78CFF', '#7FE0A8', '#FF8F70'];
const GROUND = 0.85;
const LOVE_TOP = 0.04;
const BUCKETS = 28;
// Падає разом: купа щільна (квітка лягає між тими, що під нею), тож квітів більше — до верху ≈2,5–3 хв, як і раніше
const FALLING = 76;
// Кожне емодзі — одна картинка 48 px, далі лише масштаб: малювати емодзі в canvas дорого (на кожен новий розмір були ривки)
const SPRITE = 48;
const FILL = 'radovalka:love-fill';
let lv = null;

function emojiImg(e) {
  const have = lv.sprites.get(e);
  if (have) return have;
  const s = Math.ceil(SPRITE * 1.35);
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(s * lv.dpr);
  const x = c.getContext('2d');
  x.scale(lv.dpr, lv.dpr);
  x.font = `${SPRITE}px sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(e, s / 2, s / 2 + SPRITE * 0.06);
  lv.sprites.set(e, c);
  return c;
}
// Тінь під квіткою, що котиться: мʼяка пляма-еліпс; 4 картинки з різною густотою — щоб не міняти globalAlpha щокадру
function shadowImg() {
  return [0.5, 0.36, 0.22, 0.1].map((a) => {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 16;
    const x = c.getContext('2d');
    x.scale(1, 16 / 48);
    const g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, `rgba(90, 20, 60, ${a})`);
    g.addColorStop(1, 'rgba(90, 20, 60, 0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 48, 48);
    return c;
  });
}
// Емодзі розміру size з центром у (0, 0) поточного перетворення
function stamp(g, e, size) {
  const d = size * 1.35;
  g.drawImage(emojiImg(e), -d / 2, -d / 2, d, d);
}

const cap = () => lv.H * (GROUND - LOVE_TOP);
const bucket = (x) => Math.max(0, Math.min(BUCKETS - 1, Math.floor(x / lv.W * BUCKETS)));
const ground = (x) => lv.H * GROUND - lv.heights[bucket(x)];
const level = () => lv.heights.reduce((a, v) => a + v, 0) / BUCKETS / cap();

// Нахил як вектор тяжіння на екрані: gx — уздовж ширини, gy — донизу
const tiltG = () => { const a = lv.gamma * Math.PI / 180; return [Math.sin(a), Math.cos(a)]; };
// На скільки квітку знесе вбік, поки вона падає до купи
const lean = () => { const [gx, gy] = tiltG(); return gx / Math.max(0.5, gy) * lv.H * GROUND; };
function newFlower(r, spread) {
  const size = Math.round(18 + r() * 16);
  const vy = 0.048 + r() * 0.032;
  const sh = spread ? 0 : lean();
  return { e: FLOWERS[Math.floor(r() * FLOWERS.length)], size, x: r() * (lv.W + Math.abs(sh)) - Math.max(0, sh),
    y: spread ? r() * lv.H * GROUND - lv.H * 0.15 : -size - r() * lv.H * 0.4,
    vy, vx: vy * tiltG()[0], ph: r() * 6.3, amp: 14 + r() * 26, rot: r() * 6.3, vr: (r() - 0.5) * 0.003 };
}
function newHeart(r, spread) {
  const size = Math.round(16 + r() * 18);
  return { e: HEARTS[Math.floor(r() * HEARTS.length)], size, x: r() * lv.W, y: spread ? lv.H * (0.1 + r() * 0.8) : lv.H * GROUND + r() * 60,
    vy: 0.03 + r() * 0.035, vx: 0, ph: r() * 6.3, amp: 10 + r() * 18 };
}

// Поверхня купи — верх намальованих квітів: стовпчик тримає найвища квітка над ним (верх емодзі ≈ центр − 0,4 розміру),
// у боки від неї — крутий укіс (SKIRT px на px), щоб між сусідніми квітками не було провалів у стовпчик. Так нова квітка лягає саме на видимий верх
// (раніше «земля» рахувалась площею й розходилась із малюнком: квіти провалювались, виринали зсередини)
const CROWN = 0.4;
// Де сидить центр квітки над поверхнею (у частках розміру): і та, що лягла, і та, що котиться
const SEAT = 0.05;
const SKIRT = 2;
const crownAt = (l, cx) => lv.H * GROUND - l.y + l.size * CROWN - SKIRT * Math.max(0, Math.abs(l.x - cx) - l.size * 0.3);
const reachOf = (size) => Math.ceil(size / (lv.W / BUCKETS));
function raise(l) {
  const bw = lv.W / BUCKETS;
  const b = bucket(l.x);
  const top = cap();
  for (let k = Math.max(0, b - reachOf(l.size)); k <= Math.min(BUCKETS - 1, b + reachOf(l.size)); k++) {
    lv.heights[k] = Math.min(top, Math.max(lv.heights[k], crownAt(l, (k + 0.5) * bw)));
  }
}
// Квітку зняли — стовпчики навколо перераховуємо з тих, що лишились
function rebuild(from, to) {
  const bw = lv.W / BUCKETS;
  const a = Math.max(0, from);
  const z = Math.min(BUCKETS - 1, to);
  for (let k = a; k <= z; k++) lv.heights[k] = 0;
  const x0 = a * bw - 60;
  const x1 = (z + 1) * bw + 60;
  const top = cap();
  for (const l of lv.laid) {
    if (l.x < x0 || l.x > x1) continue;
    for (let k = a; k <= z; k++) {
      const v = crownAt(l, (k + 0.5) * bw);
      if (v > lv.heights[k]) lv.heights[k] = Math.min(top, v);
    }
  }
}
// Квітка лягає на купу: малюємо її в нерухомий шар, вона трохи входить між тими, що під нею
function settle(f, keep = false) {
  const { pctx, dpr } = lv;
  // Центр — трохи над верхом тих, що під нею: квітка входить між ними (щільна купа, без просвітів)
  const y = keep ? f.y : lv.H * GROUND - surface(f.x) - f.size * SEAT;
  pctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, y * dpr);
  pctx.rotate(f.rot);
  stamp(pctx, f.e, f.size);
  const l = { e: f.e, size: f.size, x: f.x, y, rot: f.rot };
  lv.laid.push(l);
  raise(l);
}
// Куди скотиться квітка, що впала на стовпчик b: поки сусід нижчий за кут природного укосу (з нахилом телефона) — туди.
// Без цього вершина стовпа локально рівна, квітки лягають на неї — і купа росте баштами
const REST = 30;
function restBucket(b) {
  const bw = lv.W / BUCKETS;
  const [gx, gy] = tiltG();
  const tg = gx / Math.max(0.3, gy);
  const thr = bw * Math.tan(REST * Math.PI / 180);
  for (let n = 0; n < BUCKETS; n++) {
    let best = 0;
    let drop = thr;
    for (const d of Math.random() < 0.5 ? [-1, 1] : [1, -1]) {
      const k = b + d;
      if (k < 0 || k >= BUCKETS) continue;
      const fall = lv.heights[b] - lv.heights[k] + tg * d * bw;
      if (fall > drop) { drop = fall; best = d; }
    }
    if (!best) return b;
    b += best;
  }
  return b;
}

// Докуди засипало сьогодні — щоб наступне відкриття продовжувало, а не починало з гірки
const today = () => new Date().toDateString();
function savedFill() {
  try { const v = JSON.parse(localStorage.getItem(FILL) || 'null'); return v?.d === today() ? Math.min(1, Math.max(0, Number(v.f) || 0)) : 0; } catch { return 0; }
}
function saveFill(f) {
  try { localStorage.setItem(FILL, JSON.stringify({ d: today(), f: Math.round(f * 1000) / 1000 })); } catch { /* приватне вікно */ }
}
// Згорнула застосунок — записуємо одразу (інакше — раз на 5 с)
document.addEventListener('visibilitychange', () => { if (document.hidden && lv && !lv.full) saveFill(level()); });

// Купа до частки f (і щонайменше невелика гірка): ті самі квіти, лише одразу
function heap(f) {
  const r = seeded(77);
  const to = Math.min(f, 0.96);
  for (let i = 0; i < 4000 && (i < 46 || level() < to); i++) {
    const x = r() * lv.W;
    const b = restBucket(bucket(x));
    settle({ ...newFlower(r, false), x: b === bucket(x) ? x : (b + r()) * lv.W / BUCKETS });
  }
}

function loveSize() {
  const { canvas, pile } = lv;
  lv.W = innerWidth;
  lv.H = innerHeight;
  lv.dpr = Math.min(2, devicePixelRatio || 1);
  for (const c of [canvas, pile]) {
    c.width = Math.round(lv.W * lv.dpr);
    c.height = Math.round(lv.H * lv.dpr);
  }
  lv.heights = new Float32Array(BUCKETS);
  lv.laid = [];
  lv.pour = null;
  lv.rolls = [];
  pileMask('');
  lv.sprites = new Map();
  FLOWERS = SEASON_FLOWERS[lv.season || seasonOf(kyivMonth())];
  for (const e of [...FLOWERS, ...HEARTS, ...SPARKS]) emojiImg(e);
  lv.shadow = shadowImg();
  heap(savedFill());
  if (level() >= 0.95) loveFull();
}

function loveBuild() {
  const canvas = h('canvas', { class: 'wx-love' });
  const pile = h('canvas', { class: 'wx-pile' });
  lv = { canvas, ctx: canvas.getContext('2d'), pile, pctx: pile.getContext('2d'), W: 0, H: 0, dpr: 1, heights: new Float32Array(BUCKETS),
    laid: [], sprites: new Map(), flowers: [], hearts: [], bits: [], fly: [], clock: 0, last: 0, raf: 0, next: 3500, save: 5000,
    full: false, armed: false, hint: null, gamma: 0, raw: 0, auto: 0, k: 1, rawK: 1, pour: null, rolls: [], knocks: [], tick: 0, slab: 0, finger: null, shadow: null, rnd: seeded(5) };
  return [pile, canvas];
}

function loveStart() {
  loveSize();
  const r = lv.rnd;
  lv.flowers = Array.from({ length: FALLING }, () => newFlower(r, true));
  lv.hearts = Array.from({ length: 14 }, () => newHeart(r, true));
  loveDraw();
  addEventListener('deviceorientation', onTilt, { passive: true });
  addEventListener('pointerdown', onPileDown, { passive: true, capture: true });
  addEventListener('pointermove', onPileMove, { passive: true, capture: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, onPileUp, { passive: true, capture: true });
}

// Засипало до верху: просимо нахилити. Нахил — deviceorientation (gamma, вліво-вправо; на Android без дозволу);
// кнопка — автонахил для тих, у кого датчика нема
const TILT = 22;
function loveFull() {
  if (!lv || lv.full) return;
  lv.full = true;
  lv.armed = true;
  saveFill(1);
  hintShow();
}
function hintShow() {
  if (lv.hint) return;
  lv.hint = h('button', { type: 'button', class: 'love-tilt', onclick: loveTap }, '📲 Наклони телефон');
  document.body.append(lv.hint);
}
function hintOff() {
  lv?.hint?.remove();
  if (lv) lv.hint = null;
}
// Лише книжкова орієнтація: у альбомній gamma означає інше
// beta — нахил уперед-назад: що рівніше стоїть телефон, то сильніше тяжіння вздовж екрана (k = sin beta; лежить — квіти ледь падають)
function onTilt(e) {
  if (!lv || e.gamma == null) return;
  const land = !!screen.orientation?.angle;
  lv.raw = land ? 0 : Math.max(-60, Math.min(60, e.gamma));
  lv.rawK = land || e.beta == null ? 1 : Math.max(0.2, Math.min(1.4, Math.sin(e.beta * Math.PI / 180) / Math.sin(40 * Math.PI / 180)));
}
// Палець по купі: тап — квіти підскакують, провела — розгрібає. Не по кнопках, полях і тексту; лише над самою купою
const BUSY = 'button, a, input, textarea, select, label, [role="button"], [contenteditable], [role="dialog"]';
function inPile(x, y) {
  return y >= lv.H * GROUND - surface(x) - 14 && y <= lv.H * GROUND + 30;
}
function onPileDown(e) {
  if (!lv || !lv.raf || lv.pour || idle()) return;
  const t = e.target;
  if (t?.closest?.(BUSY) || [...(t?.childNodes || [])].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
  lv.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  if (!inPile(e.clientX, e.clientY)) return;
  const boxes = [];
  const b = bucket(e.clientX);
  for (const k of [b, b - 1, b + 1, b]) liftOff(k, (Math.random() - 0.5) * 0.2 + (k - b) * 0.06, -(0.2 + Math.random() * 0.12), 0, boxes);
  if (boxes.length) { pileErase(boxes); navigator.vibrate?.(8); }
}
function onPileMove(e) {
  const f = lv?.finger;
  if (!f || f.id !== e.pointerId || lv.pour) return;
  const now = performance.now();
  const dx = e.clientX - f.x;
  if (Math.abs(dx) + Math.abs(e.clientY - f.y) < 10 || now - f.t < 50) return;
  lv.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, t: now };
  if (!inPile(e.clientX, e.clientY)) return;
  const boxes = [];
  liftOff(bucket(e.clientX), Math.max(-0.28, Math.min(0.28, dx / (now - f.t) * 0.5)), -0.1 - Math.random() * 0.06, 0, boxes);
  if (boxes.length) pileErase(boxes);
}
function onPileUp(e) {
  if (lv?.finger?.id === e.pointerId) lv.finger = null;
}
function loveTap() {
  if (!lv) return;
  window.DeviceOrientationEvent?.requestPermission?.().catch(() => {});
  if (!lv.raf) { loveClear(); return; }
  lv.auto = Math.random() < 0.5 ? -40 : 40;
  hintOff();
}

// Купа зсипалась уся: чисто, і засипає знову
function loveClear() {
  lv.laid = [];
  lv.heights.fill(0);
  lv.pctx.setTransform(1, 0, 0, 1, 0, 0);
  lv.pctx.clearRect(0, 0, lv.pile.width, lv.pile.height);
  pileMask('');
  lv.full = lv.armed = false;
  lv.pour = null;
  lv.rolls = [];
  lv.auto = 0;
  hintOff();
  saveFill(0);
  if (!lv.raf) loveDraw();
}

// Тримає нахил: межа йде від нижнього краю до протилежного, квіти за нею злітають у той бік.
// Поки сиплеться, шар купи не малюємо, а гасимо маскою з мʼяким краєм: перемальований canvas щокадру
// заново йде у відеопамʼять (на слабкому телефоні це ривки)
function pourStep(dt) {
  const g = lv.gamma;
  if (!lv.armed || Math.abs(g) < TILT || !lv.laid.length) {
    if (lv.pour) pourStop();
    return;
  }
  const dir = g > 0 ? 1 : -1;
  if (lv.pour?.dir !== dir) {
    if (lv.pour?.cut != null) pileTrim(lv.pour.cut, lv.pour.dir);
    lv.laid.sort((p, q) => dir * (p.x - q.x));
    lv.pour = { dir, d: 0 };
    for (const f of lv.rolls) lv.fly.push({ ...f, vx: dir * 0.3, vy: -0.05, vr: 0, life: 0, max: 1200 });
    lv.rolls = [];
    hintOff();
  }
  const { W } = lv;
  const p = lv.pour;
  p.d += (0.05 + Math.min(1, (Math.abs(g) - TILT) / 25) * 0.22) * dt;
  const cut = dir > 0 ? W - p.d : p.d;
  const r = Math.random;
  while (lv.laid.length && dir * (lv.laid[lv.laid.length - 1].x - cut) > 0) {
    const f = lv.laid.pop();
    if (lv.fly.length < 140) {
      lv.fly.push({ ...f, vx: dir * (0.2 + r() * 0.3), vy: -(0.02 + r() * 0.15), vr: dir * (0.004 + r() * 0.01), life: 0, max: 1000 + r() * 400 });
    }
  }
  for (let b = 0; b < BUCKETS; b++) if (dir * ((b + 0.5) * W / BUCKETS - cut) > 0) lv.heights[b] = 0;
  p.cut = cut;
  const e = Math.round(cut - dir * 20);
  pileMask(dir > 0 ? `linear-gradient(to right, #000 ${e - 50}px, transparent ${e}px)` : `linear-gradient(to right, transparent ${e}px, #000 ${e + 50}px)`);
  if (!lv.laid.length || p.d > W + 40) {
    loveClear();
    navigator.vibrate?.(40);
    loveBurst();
  }
}
// Зупинилась посеред: стираємо з шару купи все за межею, а квіти біля межі домальовуємо цілими
function pileTrim(cut, dir) {
  const { pctx, dpr, W, H } = lv;
  const edge = cut - dir * 30;
  const x0 = Math.max(0, dir > 0 ? edge : 0);
  const x1 = Math.min(W, dir > 0 ? W : edge);
  if (x1 > x0) {
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(x0, 0, x1 - x0, H);
    pctx.save();
    pctx.beginPath();
    pctx.rect(x0, 0, x1 - x0, H);
    pctx.clip();
    for (let i = lv.laid.length - 1; i >= 0; i--) {
      const f = lv.laid[i];
      if (dir * (f.x - edge) < -25) break;
      pctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, f.y * dpr);
      pctx.rotate(f.rot);
      stamp(pctx, f.e, f.size);
    }
    pctx.restore();
  }
  pileMask('');
}
function pileMask(m) {
  lv.pile.style.maskImage = m;
  lv.pile.style.webkitMaskImage = m;
}
// Повернула рівно посеред: що лишилось — лежить, порожнє місце засипає знову
function pourStop() {
  if (lv.pour.cut != null) pileTrim(lv.pour.cut, lv.pour.dir);
  lv.pour = null;
  lv.full = level() >= 0.95;
  if (lv.full) hintShow();
  saveFill(level());
}

// Купа з предметів: нахилила — верхні квіти зриваються з горки (кусками по 2–3) і далі живуть як окремі тіла:
// тяжіння по нахилу, ковзання з тертям і перекидання, легкий відскок від купи й стінок, зіткнення між собою,
// сильний удар зриває сусіда. Зупинилась — лягає в нерухомий шар. Шар купи міняємо раз на 120 мс клаптиками
const REPOSE = 8;
const SLIDE_MIN = 5;
const BODY_G = 0.0009;
const BODY_MAX = 0.28;
const MU_S = Math.tan(REPOSE * Math.PI / 180);
const MU_K = 0.12;
const BOUNCE = 0.3;
const rad = (f) => f.size * 0.4;
// Вага: за розміром, букет важчий. Важкі котяться далі й легше збивають сусідів, дрібні застрягають раніше
const mass = (f) => (f.size / 26) ** 2 * (f.e === '💐' ? 1.6 : 1);
const grip = (f) => Math.max(0.6, Math.min(1.6, 1 / Math.sqrt(f.m || 1)));
const BODIES = 60;
const UP = 2;
// Чи зірветься верхня квітка стовпчика b у бік d (стіна, «до верху» чи пологий схил — ні)
function canRoll(b, d, dh) {
  const g = lv.gamma;
  const k = b + d;
  if (Math.abs(g) < SLIDE_MIN || d !== Math.sign(g) || k < 0 || k >= BUCKETS) return false;
  const thr = lv.W / BUCKETS * Math.tan((REPOSE - Math.abs(g)) * Math.PI / 180);
  return lv.heights[b] + dh - lv.heights[k] > thr && lv.heights[k] + dh <= cap();
}
// Висота купи в точці x — лінійно між серединами стовпчиків (без сходинок)
// Чи скотиться квітка, що впала в точці x: схил разом із нахилом телефона крутіший за тертя спокою
function steep(x, f) {
  const bw = lv.W / BUCKETS;
  const th = Math.atan((surface(x - bw / 2) - surface(x + bw / 2)) / bw) + lv.gamma * Math.PI / 180;
  return Math.abs(Math.tan(th)) > MU_S * grip({ m: mass(f) });
}
function surface(x) {
  const t = Math.max(0, Math.min(BUCKETS - 1, x / lv.W * BUCKETS - 0.5));
  const i = Math.min(BUCKETS - 2, Math.floor(t));
  const k = t - i;
  return lv.heights[i] * (1 - k) + lv.heights[i + 1] * k;
}
// Зняти верхню квітку стовпчика b з нерухомого шару й зробити тілом
function liftOff(b, vx, vy, wait, boxes) {
  if (b < 0 || b >= BUCKETS || lv.rolls.length >= BODIES) return;
  // Зривається та, що лежить найближче до поверхні: поверхню стовпчика піднімають і сусіди,
  // тож «найвища в стовпчику» буває всередині купи — тоді дірка й стрибок угору
  let top = -1;
  let best = Infinity;
  for (let i = 0; i < lv.laid.length; i++) {
    const l = lv.laid[i];
    const d = bucket(l.x) - b;
    if (d < -1 || d > 1) continue;
    // Свій стовпчик — у пріоритеті; сусідній — лише якщо там квітка помітно ближче до поверхні
    const deep = l.y - (lv.H * GROUND - surface(l.x) - l.size * SEAT) + (d ? l.size * 0.3 : 0);
    if (deep < best) { best = deep; top = i; }
  }
  if (top < 0) return;
  const [f] = lv.laid.splice(top, 1);
  const at = bucket(f.x);
  const r = reachOf(f.size);
  rebuild(at - r, at + r);
  // Підкинута пальцем — вилітає з купи вгору крізь сусідок, а не впирається в них
  lv.rolls.push({ ...f, vx, vy, w: 0, m: mass(f), wait, still: 0, life: 0, done: false, pop: vy < -0.08 });
  boxes.push(f);
}
// Одне тіло за кадр: політ або контакт із купою (відскок, тертя, перекидання)
function bodyStep(f, dt, gx, gy, bw) {
  f.life += dt;
  const px = f.x;
  const py = f.y;
  // Ще всередині купи (зірвана з-під верхніх) — ковзає з нахилом крізь сусідок, без стінки й тертя, поки спливає
  const inside = py > lv.H * GROUND - surface(px) - f.size * SEAT + 2;
  f.vx += BODY_G * gx * dt;
  f.vy += BODY_G * gy * dt;
  const sp = Math.hypot(f.vx, f.vy);
  if (sp > BODY_MAX) { f.vx *= BODY_MAX / sp; f.vy *= BODY_MAX / sp; }
  const ivx = f.vx;
  const ivy = f.vy;
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  f.rot += f.w * dt;
  const r = rad(f);
  let wall = f.x < r || f.x > lv.W - r;
  if (wall) f.x = Math.max(r, Math.min(lv.W - r, f.x));
  let sy = lv.H * GROUND - surface(f.x) - f.size * SEAT;
  // Уперлась у круту стінку купи (вище 45° відносно кроку) — не вилазить на неї, а впирається, як у стінку
  if (!inside && f.y > sy && f.y - sy > Math.abs(f.x - px) + 1 && f.x !== px) {
    f.x = px;
    wall = true;
    sy = lv.H * GROUND - surface(f.x) - f.size * SEAT;
  }
  if (f.pop && f.vy >= 0) f.pop = false;
  const hit = f.y >= sy && !f.pop;
  // Нижче поверхні (купа під ним виросла чи його зірвали зсередини) — спливає плавно, не більше UP px за кадр, а не стрибком
  if (hit) f.y = Math.max(sy, f.y - UP * dt / 16);
  f.hit = hit;
  // «На купі» з допуском: біля підніжжя кручі тіло то торкається, то на піксель вище — інакше не вляжеться ніколи
  f.near = sy - f.y < 3;
  // Швидкість — за справжнім зсувом після стінки й купи: уперлась — стоїть (а не накопичує швидкість)
  f.vx = (f.x - px) / dt;
  f.vy = (f.y - py) / dt;
  // Підйом на купу не додає швидкості: не більше, ніж було до кроку
  const was = Math.hypot(ivx, ivy);
  const now = Math.hypot(f.vx, f.vy);
  if (now > was && now > 0) { f.vx *= was / now; f.vy *= was / now; }
  // Спливання — не поштовх угору: вийшовши з купи, не підстрибує
  if (hit && inside && f.vy < 0) f.vy = 0;
  if (hit && !inside) {
    const s = (surface(f.x - bw / 2) - surface(f.x + bw / 2)) / bw;
    const len = Math.hypot(1, s);
    const nx = s / len;
    const ny = -1 / len;
    const tx = 1 / len;
    const ty = s / len;
    const vin = ivx * nx + ivy * ny;
    let vt = f.vx * tx + f.vy * ty;
    const press = -(gx * nx + gy * ny);
    const pull = gx * tx + gy * ty;
    const out = vin < -0.08 ? -vin * BOUNCE : 0;
    if (vin < -0.1 / Math.min(2, f.m) && lv.knocks.length < 4) lv.knocks.push({ x: f.x + Math.sign(vt || pull) * bw, vt });
    // Стоїть і схил тримає — стоїть; ковзає — гальмує тертям (дрібні тримаються міцніше)
    const mu = grip(f);
    if (Math.abs(vt) < 0.01 && Math.abs(pull) <= MU_S * mu * press) vt = 0;
    else vt -= Math.sign(vt) * Math.min(Math.abs(vt), MU_K * mu * BODY_G * Math.max(0, press) * dt);
    f.vx = vt * tx + out * nx;
    f.vy = vt * ty + out * ny;
    f.w += (vt / (f.size * 0.45) - f.w) * Math.min(1, dt / 160);
  }
  // Об край екрана: сильний удар — відскок, слабкий (нахил притискає) — упирається й стоїть, а не тремтить до страховки 3 с
  if (wall && Math.abs(ivx) > 0.12) { f.vx = -ivx * BOUNCE; f.w *= -0.5; } else if (wall) { f.vx = 0; f.w *= 0.5; }
}
// Тіла штовхаються, коли хоч одне летить швидко: обмін швидкістю вздовж удару (без розсування — інакше
// купка біля стінки підскакує). Повільні одне на одне не спираються — лягають на купу
function bodiesHit(list) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (a.wait > 0 || b.wait > 0 || Math.max(Math.abs(a.vx) + Math.abs(a.vy), Math.abs(b.vx) + Math.abs(b.vy)) < 0.1) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const m = rad(a) + rad(b);
      if (Math.abs(dx) >= m || Math.abs(dy) >= m) continue;
      const d = Math.hypot(dx, dy);
      if (d >= m || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const k = -(1 + BOUNCE) * rv / (1 / a.m + 1 / b.m);
        a.vx -= k / a.m * nx; a.vy -= k / a.m * ny;
        b.vx += k / b.m * nx; b.vy += k / b.m * ny;
      }
    }
  }
}
function slideStep(dt) {
  if (lv.pour) return;
  const [ux, uy] = tiltG();
  const gx = ux * lv.k;
  const gy = uy * lv.k;
  const bw = lv.W / BUCKETS;
  const live = [];
  for (const f of lv.rolls) {
    if (f.done) continue;
    if (f.wait > 0) f.wait -= dt;
    else bodyStep(f, dt, gx, gy, bw);
    live.push(f);
  }
  bodiesHit(live);
  // Лежить на купі й майже стоїть — лягає в шар (легкий поштовх лише відкладає, а не обнуляє); страховка — 3 с
  for (const f of live) {
    if (f.wait > 0) continue;
    const sp = Math.hypot(f.vx, f.vy);
    if (sp > BODY_MAX) { f.vx *= BODY_MAX / sp; f.vy *= BODY_MAX / sp; }
    f.still = sp < 0.04 && f.near ? f.still + dt : sp < 0.09 && f.near ? Math.max(0, f.still - dt) : 0;
    if (f.still > 150 || f.life > 3000) {
      const to = Math.sign(restBucket(bucket(f.x)) - bucket(f.x));
      // Зупинилась на гребені — легенький поштовх униз по схилу (до двох разів), без стрибка на місце спокою
      if (to && (f.nudge || 0) < 2 && f.life < 3000) { f.nudge = (f.nudge || 0) + 1; f.vx = to * 0.04; f.still = 0; }
      else f.done = true;
    }
  }
  lv.tick -= dt;
  if (lv.tick > 0) return;
  lv.tick = 120;
  const boxes = [];
  // Зриваються верхні квіти там, де схил найкрутіший, — разом із сусідом вище по схилу (шматком)
  const dir = Math.sign(lv.gamma);
  const pick = [];
  if (Math.abs(lv.gamma) >= SLIDE_MIN && lv.rolls.length < 46) {
    for (let b = 0; b < BUCKETS; b++) if (canRoll(b, dir, 0)) pick.push(b);
    pick.sort((p, q) => (lv.heights[q] - lv.heights[q + dir]) - (lv.heights[p] - lv.heights[p + dir]));
  }
  for (const b of pick.slice(0, 4)) {
    const wait = Math.random() * 120;
    liftOff(b, dir * 0.02, 0, wait, boxes);
    if (Math.random() < 0.6) liftOff(b - dir, dir * 0.02, 0, wait + 30, boxes);
    if (Math.random() < 0.3) liftOff(b - 2 * dir, dir * 0.02, 0, wait + 60, boxes);
  }
  // Сильний нахил (≥30°) — раз на ~1,6 с з горки зʼїжджає пласт: кілька стовпчиків, по 3 шари в глибину
  lv.slab -= 120;
  if (Math.abs(lv.gamma) >= 30 && !lv.armed && lv.slab <= 0 && pick.length && lv.rolls.length < 30) {
    lv.slab = 1600;
    for (let j = 0; j < 5; j++) for (let d = 0; d < 3; d++) liftOff(pick[0] - j * dir, dir * 0.05, 0, j * 25 + d * 10, boxes);
  }
  // Сильний удар зриває сусіда в бік руху
  for (const k of lv.knocks.splice(0)) {
    if (lv.rolls.length < 44 && Math.random() < 0.5) liftOff(bucket(k.x), k.vt * 0.6, -0.05, 0, boxes);
  }
  // Зупинились — лягають у купу там, де стоять
  const landed = lv.rolls.filter((f) => f.done);
  if (landed.length) {
    lv.rolls = lv.rolls.filter((f) => !f.done);
    for (const f of landed) settle(f, f.y >= lv.H * GROUND - surface(f.x) - f.size * 0.55);
    if (!lv.full && level() >= 0.95) loveFull();
  }
  if (boxes.length) pileErase(boxes);
  // Шурхіт: скільки квітів котиться по купі і як швидко
  let noise = 0;
  for (const f of lv.rolls) if (f.hit && !(f.wait > 0)) noise += Math.hypot(f.vx, f.vy);
  rustle(noise / 2.5);
}
// Стерти з шару купи підхоплені квіти: квадрат навколо кожної, а сусідів у ньому домалювати
function pileErase(boxes) {
  const { pctx, dpr } = lv;
  for (const b of boxes) {
    const r = b.size * 0.95 + 1;
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(b.x - r, b.y - r, r * 2, r * 2);
    pctx.save();
    pctx.beginPath();
    pctx.rect(b.x - r, b.y - r, r * 2, r * 2);
    pctx.clip();
    for (const f of lv.laid) {
      const near = r + f.size * 0.95;
      if (Math.abs(f.x - b.x) > near || Math.abs(f.y - b.y) > near) continue;
      pctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, f.y * dpr);
      pctx.rotate(f.rot);
      stamp(pctx, f.e, f.size);
    }
    pctx.restore();
  }
}

// Феєрверк: конфеті й зірочки розлітаються з точки вгорі й падають
function loveBurst() {
  if (!lv) return;
  const r = Math.random;
  const x0 = lv.W * (0.2 + r() * 0.6);
  const y0 = lv.H * (0.2 + r() * 0.25);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const v = 0.12 + r() * 0.22;
    const star = i % 4 === 0;
    lv.bits.push({ x: x0, y: y0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.12, life: 0, max: 2200 + r() * 1200, rot: r() * 6.3, vr: (r() - 0.5) * 0.02,
      star: star ? SPARKS[i % SPARKS.length] : '', c: CONFETTI[i % CONFETTI.length], size: star ? 14 + r() * 8 : 0 });
  }
}

function loveStep(dt) {
  const r = lv.rnd;
  lv.clock += dt;
  // Нахил плавно доганяє датчик (або автонахил після кнопки); тяжіння на екрані повертається разом з ним
  lv.gamma += ((lv.auto || lv.raw) - lv.gamma) * Math.min(1, dt / 250);
  lv.k += (lv.rawK - lv.k) * Math.min(1, dt / 400);
  const { k } = lv;
  const [gx, gy] = tiltG();
  const ease = Math.min(1, dt / 700);
  const sh = lean();
  for (let i = 0; i < lv.flowers.length; i++) {
    const f = lv.flowers[i];
    f.vx += (f.vy * gx * k - f.vx) * ease;
    f.y += f.vy * gy * k * dt;
    f.x += f.vx * dt;
    f.rot += f.vr * dt;
    const x = f.x + Math.sin(lv.clock / 900 + f.ph) * f.amp;
    if (x < -40 - Math.max(0, sh) || x > lv.W + 40 + Math.max(0, -sh)) lv.flowers[i] = newFlower(r, false);
    else if (f.y >= ground(x)) {
      if (lv.pour && lv.fly.length < 140) lv.fly.push({ ...f, x, vx: lv.pour.dir * 0.3, vy: -0.05, life: 0, max: 1200 });
      else if (!lv.full) {
        // Куди скотилась би: падаючим — не більше 18 тіл разом, щоб при нахилі лишались місця для зсуву купи (там ліміт 46)
        const at = bucket(x);
        const rest = restBucket(at);
        const to = Math.sign(rest - at);
        if (lv.rolls.length < 18 && (to || (Math.abs(lv.gamma) >= SLIDE_MIN && steep(x, f)))) {
          // Упала на схил — далі як предмет: скотиться з горки й ляже там, де зупиниться.
          // Вершина стовпа рівна, сама квітка з неї не зрушить — підштовхуємо в бік, куди скотилась би
          lv.rolls.push({ e: f.e, size: f.size, x, y: f.y, rot: f.rot, vx: to ? to * (0.035 + Math.random() * 0.02) : f.vx, vy: f.vy * gy * k, w: f.vr, m: mass(f), wait: 0, still: 0, life: 0, done: false });
        } else {
          // Місць для тіл нема — лягає поруч: щонайбільше на стовпчик у бік спокою (далі перенос виглядав хаотично)
          settle({ ...f, x: x + to * Math.min(lv.W / BUCKETS, Math.abs(rest - at) * lv.W / BUCKETS) * 0.8 });
          if (level() >= 0.95) loveFull();
        }
      }
      lv.flowers[i] = newFlower(r, false);
    }
  }
  pourStep(dt);
  slideStep(dt);
  for (let i = 0; i < lv.hearts.length; i++) {
    const p = lv.hearts[i];
    p.vx += (-p.vy * gx * 0.8 - p.vx) * ease;
    p.y -= p.vy * gy * k * dt;
    p.x += p.vx * dt;
    if (p.y < -p.size * 2 || p.x < -60 || p.x > lv.W + 60) lv.hearts[i] = newHeart(r, false);
  }
  const fall = (b) => {
    b.life += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += b.vr * dt;
    return b.life < b.max;
  };
  lv.bits = lv.bits.filter((b) => { b.vx = (b.vx + 0.00035 * gx * k * dt) * 0.995; b.vy += 0.00035 * gy * k * dt; return fall(b); });
  lv.fly = lv.fly.filter((b) => { b.vx += 0.0011 * gx * k * dt; b.vy += 0.0011 * gy * k * dt; return fall(b); });
  lv.next -= dt;
  if (lv.next <= 0) { loveBurst(); lv.next = 7000 + Math.random() * 4000; }
  lv.save -= dt;
  if (lv.save <= 0) { lv.save = 5000; if (!lv.full) saveFill(level()); }
}

function loveDraw() {
  const { ctx, dpr, W, H } = lv;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  for (const p of lv.hearts) {
    const k = 1 + 0.08 * Math.sin(lv.clock / 280 + p.ph);
    const x = p.x + Math.sin(lv.clock / 1300 + p.ph) * p.amp;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.y / (H * 0.2)) * Math.min(1, (H * GROUND + 40 - p.y) / 80) * 0.85);
    ctx.setTransform(dpr, 0, 0, dpr, x * dpr, p.y * dpr);
    stamp(ctx, p.e, p.size * k);
  }
  ctx.globalAlpha = 1;
  for (const f of lv.flowers) {
    const x = f.x + Math.sin(lv.clock / 900 + f.ph) * f.amp;
    ctx.setTransform(dpr, 0, 0, dpr, x * dpr, f.y * dpr);
    ctx.rotate(f.rot);
    stamp(ctx, f.e, f.size);
  }
  // Тінь на купі під квіткою, що котиться чи підскочила: ближче — темніша й менша
  for (const f of lv.rolls) {
    const top = H * GROUND - surface(f.x);
    const gap = Math.max(0, top - f.y - f.size * 0.25);
    if (gap > 90 || (gap < 2 && Math.abs(f.vx) + Math.abs(f.vy) < 0.03)) continue;
    const w = f.size * (1.1 + gap / 90);
    ctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, (top - 2) * dpr);
    ctx.drawImage(lv.shadow[Math.min(3, Math.floor(gap / 23))], -w / 2, -w / 6, w, w / 3);
  }
  for (const f of lv.rolls) {
    ctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, f.y * dpr);
    ctx.rotate(f.rot);
    stamp(ctx, f.e, f.size);
  }
  for (const f of lv.fly) {
    ctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, f.y * dpr);
    ctx.rotate(f.rot);
    ctx.globalAlpha = Math.min(1, (f.max - f.life) / 400);
    stamp(ctx, f.e, f.size);
  }
  for (const b of lv.bits) {
    ctx.setTransform(dpr, 0, 0, dpr, b.x * dpr, b.y * dpr);
    ctx.rotate(b.rot);
    ctx.globalAlpha = Math.min(1, (b.max - b.life) / 600);
    if (b.star) stamp(ctx, b.star, b.size);
    else {
      ctx.fillStyle = b.c;
      ctx.fillRect(-3, -5, 6, 10);
    }
  }
  ctx.globalAlpha = 1;
}

function loveFrame(now) {
  if (!lv) return;
  lv.raf = requestAnimationFrame(loveFrame);
  const dt = now - lv.last;
  if (dt < 12) return;
  lv.last = now;
  if (!idle()) { loveStep(Math.min(50, dt)); loveDraw(); }
}

function loveStop() {
  if (!lv) return;
  cancelAnimationFrame(lv.raf);
  if (!lv.full) saveFill(level());
  removeEventListener('deviceorientation', onTilt);
  removeEventListener('pointerdown', onPileDown, { capture: true });
  removeEventListener('pointermove', onPileMove, { capture: true });
  for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, onPileUp, { capture: true });
  rustleStop();
  hintOff();
  lv = null;
}

// Для тестів і «Отладки»: засипати купу до частки f (1 — до верху, з проханням нахилити) і натиснути кнопку
export function weatherLoveFill(f = 1) {
  if (!lv) return;
  heap(f);
  if (level() >= 0.95) loveFull();
  else saveFill(level());
}
export const weatherLoveTap = () => loveTap();

function build(next) {
  if (next === 'love') return h('div', { class: 'weather-sky is-petals', 'aria-hidden': 'true' }, h('i', { class: 'wx-rose' }), ...loveBuild());
  if (next === 'mind') {
    return h('div', { class: 'weather-sky is-mind', 'aria-hidden': 'true' }, h('i', { class: 'wx-haze' }), tornado());
  }
  if (next === 'snow') {
    return h('div', { class: 'weather-sky is-snow', 'aria-hidden': 'true' },
      h('i', { class: 'wx-cold' }), h('i', { class: 'wx-white' }), ...sheets(), ...flakes(), ...drifts(), h('i', { class: 'wx-frost', html: FROST }));
  }
  return h('div', { class: 'weather-sky is-heat', 'aria-hidden': 'true' },
    h('i', { class: 'wx-warm' }), h('i', { class: 'wx-rays' }), h('i', { class: 'wx-sun' }), h('i', { class: 'wx-ground' }), ...waves());
}

// 'snow' | 'heat' | 'mind' | 'love' | '' — увімкнути, змінити чи прибрати погоду на фоні
export function weather(next = '') {
  if (next === kind) return;
  clearTimeout(gustTimer);
  clearInterval(windTimer);
  tornadoStop();
  loveStop();
  const old = sky;
  sky = null;
  kind = next;
  html.classList.toggle('is-snowstorm', next === 'snow');
  html.classList.toggle('is-heat', next === 'heat');
  html.classList.toggle('is-mind', next === 'mind');
  html.classList.toggle('is-petals', next === 'love');
  windSync();
  // Стара погода розходиться за 2 с (без руху — одразу)
  if (old && !reduceMotion) old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2000, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
  else old?.remove();
  if (!next) return;
  sky = build(next);
  (document.querySelector('.depth-root') || document.body).append(sky);
  if (!reduceMotion) sky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 2500, easing: 'ease-out' });
  if (next === 'mind') {
    measure();
    draw();
    place();
    if (!calm()) {
      tw.raf = requestAnimationFrame(frame);
      setTimeout(puff, 2500);
      puffLoop();
    }
  }
  if (next === 'love') {
    loveStart();
    if (!calm()) lv.raf = requestAnimationFrame(loveFrame);
  }
  if (next === 'snow') {
    gustLoop();
    windTimer = setInterval(windSync, 2000);
  }
}

// Для тестів: квіти іншого сезону (winter/spring/summer/autumn; '' — за календарем), купа перебудовується
export function weatherLoveSeason(v = '') {
  if (!lv) return;
  lv.season = SEASON_FLOWERS[v] ? v : '';
  loveSize();
  lv.flowers = lv.flowers.map(() => newFlower(Math.random, true));
  loveDraw();
}
// Записці в букеті (js/lovenote.js): де верх купи над точкою x (null — квітів нема)
export const weatherLoveTop = (x) => (lv && lv.W ? lv.H * GROUND - surface(x) : null);
// Для «Отладки» й тестів: порив чи «пуф» зараз і яка погода зараз
export const weatherGust = () => (kind === 'mind' ? puff() : kind === 'love' ? loveBurst() : gust());
export const weatherNow = () => kind;
// Для тестів: тіла, що котяться зараз, — [id, x, y] (сліди руху: плавно чи стрибками)
let bodyId = 0;
export const weatherLoveBodies = () => (lv ? lv.rolls.filter((f) => !(f.wait > 0)).map((f) => [f.id ??= ++bodyId, Math.round(f.x), Math.round(f.y)]) : []);
// Для тестів: скільки квітів купи (разом із тими, що котяться) у лівій і правій половині; moving — котяться зараз
export function weatherLoveMass() {
  if (!lv) return null;
  const all = [...lv.laid, ...lv.rolls];
  return { l: all.filter((f) => f.x < lv.W / 2).length, r: all.filter((f) => f.x >= lv.W / 2).length, moving: lv.rolls.length, heights: [...lv.heights].map(Math.round), bw: lv.W / BUCKETS, kinds: [...new Set(lv.laid.map((f) => f.e))], pour: !!lv.pour, full: lv.full, idle: idle(), level: Math.round(level() * 100) / 100 };
}
