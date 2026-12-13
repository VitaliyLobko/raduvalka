// Погода від настрою (checkin.js weatherOf): «🥶 Замерзаю» — хуртовина, «🥵 Жарко» — спека з маревом, «🤯» — вихор думок. В обох на фоні,
// поки той, хто відмітив, не відмітиться інакше, і не довше кінця дня; гроза важливіша — під нею погоди нема.
// Хуртовина: холодна імла, сніг косо за вітром двома шарами, пориви раз на 6–12 с (сніг мчить швидше, біліє імла),
// позьомка внизу, іній по краях. Звук — тихий вітер (sound.js windSound), лише зі звуками й на відкритому екрані.
// Спека: тепла імла, велике сонце з променями, що поволі обертаються, над низом тремтить повітря.
// «🤯» — вихор думок: справжня лійка смерчу гуляє по небу й вигинається, по ній угору закручуються 💡, «?», «!» і формули;
// раз на 12–18 с під хмарою мʼяко спалахує «пуф»; швидкість обертання стала — прискорення читалось як ривки.
// «🥰 Скучаю» — квіти падають і лягають купою, пливуть сердечка, час від часу конфеті; до кінця дня.
// Менше руху чи «спокійний фон» — усе стоїть, без поривів
import { h, reduceMotion } from './ui.js';
import { windSound } from './sound.js';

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

// «🥰 Скучаю»: екран засипає — квіти падають, кружляють і лягають купою над полем вводу (купа росте, поки екран відкритий;
// на старті вже є невелика гірка), знизу пливуть сердечка, раз на 7–11 с — феєрверк конфеті з зірочками.
// Летюче — один canvas (dpr ≤ 2), купа — окремий нерухомий canvas: малюється лише коли ляже квітка
const FLOWERS = ['🌸', '🌺', '🌷', '🌹', '🌼', '💐', '🌸', '🌷', '🌺'];
const HEARTS = ['💖', '💗', '💕', '❤️', '💞', '💓'];
const SPARKS = ['✨', '⭐', '🌟'];
const CONFETTI = ['#FF6FA8', '#FFC94D', '#8FD3FF', '#B78CFF', '#7FE0A8', '#FF8F70'];
const GROUND = 0.85;
const PILE_MAX = 0.13;
const BUCKETS = 28;
let lv = null;

// Емодзі в картинку — раз на розмір
function emojiImg(e, size) {
  const key = `${e}|${size}`;
  const have = lv.sprites.get(key);
  if (have) return have;
  const s = Math.ceil(size * 1.35);
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(s * lv.dpr);
  const x = c.getContext('2d');
  x.scale(lv.dpr, lv.dpr);
  x.font = `${size}px sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(e, s / 2, s / 2 + size * 0.06);
  const img = { c, s };
  lv.sprites.set(key, img);
  return img;
}

const ground = (x) => lv.H * GROUND - lv.heights[Math.max(0, Math.min(BUCKETS - 1, Math.floor(x / lv.W * BUCKETS)))];

function newFlower(r, spread) {
  const size = Math.round(18 + r() * 16);
  return { e: FLOWERS[Math.floor(r() * FLOWERS.length)], size, x: r() * lv.W, y: spread ? r() * lv.H * GROUND - lv.H * 0.15 : -size - r() * lv.H * 0.4,
    vy: 0.035 + r() * 0.04, ph: r() * 6.3, amp: 14 + r() * 26, rot: r() * 6.3, vr: (r() - 0.5) * 0.003 };
}
function newHeart(r, spread) {
  const size = Math.round(16 + r() * 18);
  return { e: HEARTS[Math.floor(r() * HEARTS.length)], size, x: r() * lv.W, y: spread ? lv.H * (0.1 + r() * 0.8) : lv.H * GROUND + r() * 60,
    vy: 0.03 + r() * 0.035, ph: r() * 6.3, amp: 10 + r() * 18 };
}

// Квітка лягає на купу: малюємо її в нерухомий шар і піднімаємо «землю» в цьому місці (з сусідами — щоб купа була пологою)
function settle(f) {
  const { pctx, dpr } = lv;
  const img = emojiImg(f.e, f.size);
  const gy = ground(f.x);
  pctx.save();
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pctx.translate(f.x, gy - f.size * 0.25);
  pctx.rotate(f.rot);
  pctx.drawImage(img.c, -img.s / 2, -img.s / 2, img.s, img.s);
  pctx.restore();
  const b = Math.floor(f.x / lv.W * BUCKETS);
  const cap = lv.H * PILE_MAX;
  for (let i = -1; i <= 1; i++) {
    const k = b + i;
    if (k >= 0 && k < BUCKETS) lv.heights[k] = Math.min(cap, lv.heights[k] + f.size * (i ? 0.1 : 0.22));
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
  lv.sprites = new Map();
  // Гірка вже є, коли відкриваєш
  const r = seeded(77);
  for (let i = 0; i < 46; i++) settle({ ...newFlower(r, false), x: r() * lv.W });
}

function loveBuild() {
  const canvas = h('canvas', { class: 'wx-love' });
  const pile = h('canvas', { class: 'wx-pile' });
  lv = { canvas, ctx: canvas.getContext('2d'), pile, pctx: pile.getContext('2d'), W: 0, H: 0, dpr: 1, heights: new Float32Array(BUCKETS),
    sprites: new Map(), flowers: [], hearts: [], bits: [], clock: 0, last: 0, raf: 0, next: 3500, rnd: seeded(5) };
  return [pile, canvas];
}

function loveStart() {
  loveSize();
  const r = lv.rnd;
  lv.flowers = Array.from({ length: 26 }, () => newFlower(r, true));
  lv.hearts = Array.from({ length: 14 }, () => newHeart(r, true));
  loveDraw();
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
  for (let i = 0; i < lv.flowers.length; i++) {
    const f = lv.flowers[i];
    f.y += f.vy * dt;
    f.rot += f.vr * dt;
    const x = f.x + Math.sin(lv.clock / 900 + f.ph) * f.amp;
    if (f.y >= ground(x)) {
      if (lv.heights.some((v) => v < lv.H * PILE_MAX)) settle({ ...f, x });
      lv.flowers[i] = newFlower(r, false);
    }
  }
  for (let i = 0; i < lv.hearts.length; i++) {
    const p = lv.hearts[i];
    p.y -= p.vy * dt;
    if (p.y < -p.size * 2) lv.hearts[i] = newHeart(r, false);
  }
  lv.bits = lv.bits.filter((b) => {
    b.life += dt;
    b.vy += 0.00035 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= 0.995;
    b.rot += b.vr * dt;
    return b.life < b.max;
  });
  lv.next -= dt;
  if (lv.next <= 0) { loveBurst(); lv.next = 7000 + Math.random() * 4000; }
}

function loveDraw() {
  const { ctx, dpr, W, H } = lv;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  for (const p of lv.hearts) {
    const img = emojiImg(p.e, p.size);
    const k = 1 + 0.08 * Math.sin(lv.clock / 280 + p.ph);
    const x = p.x + Math.sin(lv.clock / 1300 + p.ph) * p.amp;
    ctx.globalAlpha = Math.min(1, p.y / (H * 0.2)) * Math.min(1, (H * GROUND + 40 - p.y) / 80) * 0.85;
    ctx.drawImage(img.c, x - img.s * k / 2, p.y - img.s * k / 2, img.s * k, img.s * k);
  }
  ctx.globalAlpha = 1;
  for (const f of lv.flowers) {
    const img = emojiImg(f.e, f.size);
    const x = f.x + Math.sin(lv.clock / 900 + f.ph) * f.amp;
    ctx.setTransform(dpr, 0, 0, dpr, x * dpr, f.y * dpr);
    ctx.rotate(f.rot);
    ctx.drawImage(img.c, -img.s / 2, -img.s / 2, img.s, img.s);
  }
  for (const b of lv.bits) {
    ctx.setTransform(dpr, 0, 0, dpr, b.x * dpr, b.y * dpr);
    ctx.rotate(b.rot);
    ctx.globalAlpha = Math.min(1, (b.max - b.life) / 600);
    if (b.star) {
      const img = emojiImg(b.star, Math.round(b.size));
      ctx.drawImage(img.c, -img.s / 2, -img.s / 2, img.s, img.s);
    } else {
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
  if (lv) cancelAnimationFrame(lv.raf);
  lv = null;
}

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

// Для «Отладки» й тестів: порив чи «пуф» зараз і яка погода зараз
export const weatherGust = () => (kind === 'mind' ? puff() : kind === 'love' ? loveBurst() : gust());
export const weatherNow = () => kind;
