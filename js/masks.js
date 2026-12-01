// Маски на себе у відеодзвінку: кадр камери малюємо на полотно, зверху — маску по шести точках обличчя (очі, ніс,
// рот, вуха; MediaPipe, рахує сам телефон, на сервер нічого не йде), і другому йде вже полотно. Рушій важить ~9,5 МБ —
// качається раз, при першій масці; поки вантажиться, розмова йде звичайною камерою
import { ART, MASKS } from './mask-art.js';
import { BACKDROPS, CREDITS } from './backdrop-art.js';

export { MASKS, BACKDROPS, CREDITS };

const LIB = new URL('../vendor/mediapipe/', import.meta.url).href;
const READY = 'radovalka:masks-ready';
const DEBUG = 'radovalka:mask-debug';
// Обличчя шукаємо не в кожному кадрі (слабкий телефон не встигне): частота — за тим, скільки триває один пошук.
// Між пошуками маска плавно доходить на нове місце
const DET_MIN_MS = 70;
const DET_MAX_MS = 320;
const DET_W = 192;
const EASE = 0.45;
// Обличчя пропало — стільки маска ще тримається на місці, потім гасне
const LOST_MS = 600;
const DROP_MS = 700;
// Ширина, до якої малюнок растеризуємо раз (далі — лише масштаб)
const RASTER_W = 512;
// Фон: людину від кімнати відділяємо на малому кадрі й не щокадру — частота за тим, скільки триває один раз
const SEG_W = 256;
const SEG_MIN_MS = 40;
const SEG_MAX_MS = 400;

const flag = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const setFlag = (k) => { try { localStorage.setItem(k, '1'); } catch { /* приватне вікно */ } };

// ── Рушій: один на сесію, наступний дзвінок бере вже готовий. Файли рушія спільні для масок і фонів
let files = null;
let engine = null;
let segEngine = null;
export const loaded = () => flag(READY);
function fileset(onProgress) {
  if (!files) {
    files = (async () => {
      const lib = await import('../vendor/mediapipe/vision_bundle.js');
      const fs = await lib.FilesetResolver.forVisionTasks(`${LIB}wasm`);
      // Уперше — качаємо рушій самі, щоб показати відсотки; далі бібліотека бере його з кешу браузера
      if (!flag(READY)) await prefetch(fs.wasmBinaryPath, onProgress);
      return { lib, fs };
    })();
    files.catch(() => { files = null; });
  }
  return files;
}
export function loadEngine(onProgress) {
  if (!engine) {
    engine = (async () => {
      const { lib, fs } = await fileset(onProgress);
      const det = await lib.FaceDetector.createFromOptions(fs, {
        baseOptions: { modelAssetPath: `${LIB}face_detector.tflite`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.6,
      });
      setFlag(READY);
      return det;
    })();
    engine.catch(() => { engine = null; });
  }
  return engine;
}
// Фон: модель відділяє людину від кімнати (~250 КБ), рахує теж сам телефон
export function loadSegmenter(onProgress) {
  if (!segEngine) {
    segEngine = (async () => {
      const { lib, fs } = await fileset(onProgress);
      const seg = await lib.ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: `${LIB}selfie_segmenter.tflite`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      setFlag(READY);
      return seg;
    })();
    segEngine.catch(() => { segEngine = null; });
  }
  return segEngine;
}

async function prefetch(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('wasm');
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) { await res.arrayBuffer(); return; }
  const rd = res.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    got += value.length;
    onProgress?.(Math.min(0.99, got / total));
  }
}

// ── Малюнки: SVG → полотно один раз (blob — та сама адреса, полотно дзвінка не стає «чужим»)
const raster = new Map();
async function rasterize(src, width) {
  const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = Math.round(width * img.naturalHeight / img.naturalWidth);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
function art(key) {
  if (!raster.has(key)) {
    raster.set(key, rasterize(ART[key].src, ART[key].rw || RASTER_W).then((cv) => Object.assign(cv, { kx: ART[key].kx })));
  }
  return raster.get(key);
}
export const backdropUrl = (key) => BACKDROPS.find((b) => b.k === key).t;
const picture = async (url) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
};
// Фон — раз на сесію: { p — під вертикальний кадр, l — під горизонтальний (якщо є) }
const backdropImg = (key) => {
  const id = `bg:${key}`;
  if (!raster.has(id)) {
    const b = BACKDROPS.find((x) => x.k === key);
    const job = Promise.all([picture(b.p), b.l ? picture(b.l) : null]).then(([p, l]) => ({ p, l }));
    job.catch(() => raster.delete(id));
    raster.set(id, job);
  }
  return raster.get(id);
};
export const artUrl = (key) => URL.createObjectURL(new Blob([ART[key].src], { type: 'image/svg+xml' }));

// Точки обличчя (у пікселях кадру) → де маска: центр між очима, розмір, нахил, «стиснення» по висоті (голова вгору/вниз)
function pose(kp) {
  const [a, b, , mouth] = kp;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return null;
  const ang = Math.atan2(dy, dx);
  const cx = (a.x + b.x) / 2;
  const cy = (a.y + b.y) / 2;
  // Рот відносно лінії очей: зазвичай ≈ 1.1 d
  const down = ((mouth.x - cx) * -Math.sin(ang) + (mouth.y - cy) * Math.cos(ang)) / d;
  const sy = Math.min(1.3, Math.max(0.7, down / 1.1));
  return { cx, cy, d, ang, sy };
}

// Де мерехтять блискітки: дугою над головою й трохи біля щік (одиниці d, як у частин маски)
const SPARKS = [
  ...Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI * (1.08 + i * 0.105);
    const r = 2.05 + (i % 3) * 0.22;
    return { x: Math.cos(a) * r * 0.92, y: -0.45 + Math.sin(a) * r, r: 0.26 + (i % 4) * 0.07, v: 1.6 + (i % 5) * 0.45, ph: i * 1.7 };
  }),
  { x: -1.45, y: 0.55, r: 0.24, v: 2.2, ph: 0.4 }, { x: 1.5, y: 0.35, r: 0.28, v: 1.9, ph: 2.6 }, { x: 1.2, y: 1.3, r: 0.2, v: 2.6, ph: 4.1 },
];

const lerp = (a, b, k) => a + (b - a) * k;
const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// ── Полотно з маскою: src — доріжка камери; host — куди сховати відео-джерело (поза DOM телефон його не грає)
export function masker(src, host) {
  const video = document.createElement('video');
  video.className = 'call-src';
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  host.append(video);
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingQuality = 'high';
  const small = document.createElement('canvas');
  const sctx = small.getContext('2d', { alpha: false, willReadFrequently: true });
  // Розмитий зменшений кадр — для мʼякого сяйва (дешевше, ніж розмивати весь кадр)
  const glowCv = document.createElement('canvas');
  glowCv.width = 128;
  glowCv.height = 96;
  const gctx = glowCv.getContext('2d', { alpha: false });
  // Фон: маска людини (мала — при збільшенні край сам мʼякшає), шар людини, розмитий зменшений кадр
  const segIn = document.createElement('canvas');
  const segCtx = segIn.getContext('2d', { alpha: false, willReadFrequently: true });
  const maskCv = document.createElement('canvas');
  const mctx = maskCv.getContext('2d');
  // Та сама маска, ледь розмита (раз на нову маску, у малому розмірі — дешево): край людини мʼякий, без «драбинки»
  const softCv = document.createElement('canvas');
  const softCtx = softCv.getContext('2d');
  const person = document.createElement('canvas');
  const pctx = person.getContext('2d');
  const blurCv = document.createElement('canvas');
  blurCv.width = 160;
  blurCv.height = 120;
  const bctx = blurCv.getContext('2d', { alpha: false });
  let maskImg = null;
  let alphaBuf = null;
  const view = canvas.captureStream();
  const [track] = view.getVideoTracks();
  const m = { track, view, key: null, parts: [], det: null, target: null, face: null, seenAt: 0, alpha: 0, lastDet: 0, lastTs: 0,
    every: 120, setAt: 0, stopped: false, fake: null, kp: null, debug: flag(DEBUG), onFace: null,
    fx: [], sprites: {}, pts: [], emitAt: 0, tone: null, vig: null, cost: 0, slow: false,
    bg: null, bgImg: null, seg: null, segEvery: 120, lastSeg: 0, segTs: 0, hasMask: false };
  m.on = () => !!(m.key || m.bg);

  // Тон кадру: сяйво (розмитий кадр «екраном» зверху), легкий відтінок і мʼяке затемнення країв
  const tone = (w, h) => {
    const t = m.tone;
    if (t.glow && !m.slow) {
      gctx.drawImage(canvas, 0, 0, glowCv.width, glowCv.height);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = t.glow;
      ctx.drawImage(glowCv, 0, 0, w, h);
      ctx.restore();
    }
    if (t.tint) {
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = t.tint;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (t.vignette && !m.slow) {
      if (m.vig?.w !== w || m.vig?.h !== h) {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.max(w, h) * 0.78);
        g.addColorStop(0, 'rgba(60, 16, 48, 0)');
        g.addColorStop(1, `rgba(60, 16, 48, ${t.vignette})`);
        m.vig = { w, h, g };
      }
      ctx.fillStyle = m.vig.g;
      ctx.fillRect(0, 0, w, h);
    }
  };

  // Живі ефекти навколо обличчя (у тих самих одиницях d): блискітки мерехтять, сердечка спливають, пелюстки падають
  const sprite = (img, x, y, s, a, rot = 0) => {
    if (!img || a <= 0.02) return;
    ctx.globalAlpha = m.alpha * Math.min(1, a);
    if (rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(img, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
  };
  const effects = (now, f) => {
    const { d } = f;
    const sec = now / 1000;
    if (m.fx.includes('sparkle')) {
      for (const s of SPARKS) {
        const k = 0.5 + 0.5 * Math.sin(sec * s.v + s.ph);
        sprite(m.sprites.fxStar, s.x * d, s.y * d, s.r * d * (0.55 + 0.65 * k), k * k);
      }
    }
    const kind = m.fx.find((x) => x === 'hearts' || x === 'petals');
    if (kind) {
      if (now - m.emitAt > (kind === 'hearts' ? 320 : 240) && m.pts.length < 26) {
        m.emitAt = now;
        m.pts.push(kind === 'hearts'
          ? { x: (Math.random() - 0.5) * 2.6, y: -1.3, t0: now, life: 2600, s: 0.22 + Math.random() * 0.22, ph: Math.random() * 6 }
          : { x: (Math.random() - 0.5) * 4.2, y: -2.4, t0: now, life: 3400, s: 0.16 + Math.random() * 0.14, ph: Math.random() * 6 });
      }
      m.pts = m.pts.filter((p) => now - p.t0 < p.life);
      for (const p of m.pts) {
        const q = (now - p.t0) / p.life;
        if (kind === 'hearts') {
          sprite(m.sprites.fxHeart, (p.x + 0.18 * Math.sin(q * 6 + p.ph)) * d, (p.y - 1.9 * q) * d, p.s * d, Math.sin(Math.PI * q) * 1.4);
        } else {
          sprite(m.sprites.fxPetal, (p.x + 0.35 * Math.sin(q * 5 + p.ph)) * d, (p.y + 4.6 * q) * d, p.s * d, Math.min(1, q * 6, (1 - q) * 3), q * 5 + p.ph);
        }
      }
    }
    ctx.globalAlpha = m.alpha;
  };

  const setSource = (t) => {
    video.srcObject = new MediaStream([t]);
    video.play().catch(() => {});
  };
  setSource(src);

  const look = (now, w, h) => {
    if (now - m.lastDet < m.every) return;
    m.lastDet = now;
    let kp = null;
    if (m.fake) kp = m.fake.map((p) => ({ x: p.x * w, y: p.y * h }));
    else if (m.det) {
      small.width = DET_W;
      small.height = Math.round(DET_W * h / w);
      sctx.drawImage(video, 0, 0, small.width, small.height);
      const t0 = performance.now();
      m.lastTs = Math.max(m.lastTs + 1, Math.round(t0));
      let res = null;
      try { res = m.det.detectForVideo(small, m.lastTs); } catch { res = null; }
      const spent = performance.now() - t0;
      m.every = Math.min(DET_MAX_MS, Math.max(DET_MIN_MS, spent * 3));
      const best = res?.detections?.slice().sort((x, y) => (y.categories?.[0]?.score || 0) - (x.categories?.[0]?.score || 0))[0];
      if (best?.keypoints?.length >= 4) kp = best.keypoints.map((p) => ({ x: p.x * w, y: p.y * h }));
    }
    m.kp = kp;
    const p = kp && pose(kp);
    m.hits = p ? (m.hits || 0) + 1 : 0;
    // Одиночне «обличчя» в узорі шпалер — не обличчя: маска зʼявляється з другого збігу поспіль
    const sure = p && (m.hits >= 2 || m.alpha > 0 || m.fake);
    if (sure) { m.target = p; m.seenAt = now; }
    m.onFace?.(!!sure);
  };

  const paint = (now) => {
    const t = m.target;
    if (t) {
      const f = m.face;
      m.face = f ? { cx: lerp(f.cx, t.cx, EASE), cy: lerp(f.cy, t.cy, EASE), d: lerp(f.d, t.d, EASE), ang: lerpAng(f.ang, t.ang, EASE), sy: lerp(f.sy, t.sy, EASE) } : { ...t };
    }
    const seen = now - m.seenAt < LOST_MS;
    m.alpha = Math.max(0, Math.min(1, m.alpha + (seen ? 0.25 : -0.12)));
    const f = m.face;
    if (f && m.alpha > 0) {
      ctx.save();
      ctx.globalAlpha = m.alpha;
      ctx.translate(f.cx, f.cy);
      ctx.rotate(f.ang);
      const fall = Math.max(0, 1 - (now - m.setAt) / DROP_MS);
      for (const p of m.parts) {
        if (!p.img) continue;
        const pw = p.w * f.d * (p.img.kx || 1);
        const ph = pw * p.img.height / p.img.width;
        const y = p.y * f.d * f.sy - (p.drop ? fall * fall * 3.2 * f.d : 0);
        ctx.save();
        ctx.translate(p.x * f.d, y);
        if (p.rot) ctx.rotate(p.rot);
        if (p.flip) ctx.scale(-1, 1);
        ctx.drawImage(p.img, -pw / 2, -ph / 2, pw, ph);
        ctx.restore();
      }
      if (m.fx.length) effects(now, f);
      ctx.restore();
    }
    if (m.debug && m.kp) {
      ctx.save();
      ctx.font = 'bold 14px sans-serif';
      m.kp.forEach((p, i) => {
        ctx.fillStyle = '#00E0FF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(i), p.x + 6, p.y - 6);
      });
      ctx.restore();
    }
  };

  // Де людина: упевненість моделі → прозорість маски; межа різкіша. Між разами дрібне тремтіння згладжуємо,
  // а де людина зрушила (різниця велика) — беремо нове одразу, щоб край не відставав
  const segment = (now, w, h) => {
    if (!m.seg || now - m.lastSeg < m.segEvery) return;
    m.lastSeg = now;
    const sw = SEG_W;
    const sh = Math.round(SEG_W * h / w);
    if (segIn.width !== sw || segIn.height !== sh) { segIn.width = sw; segIn.height = sh; }
    segCtx.drawImage(video, 0, 0, sw, sh);
    const t0 = performance.now();
    m.segTs = Math.max(m.segTs + 1, Math.round(t0));
    try {
      m.seg.segmentForVideo(segIn, m.segTs, (res) => {
        const mk = res.confidenceMasks?.[0];
        if (!mk) return;
        const conf = mk.getAsFloat32Array();
        if (maskCv.width !== mk.width || maskCv.height !== mk.height || !maskImg) {
          maskCv.width = mk.width;
          maskCv.height = mk.height;
          maskImg = mctx.createImageData(mk.width, mk.height);
          alphaBuf = new Float32Array(mk.width * mk.height);
          m.hasMask = false;
        }
        const px = maskImg.data;
        for (let i = 0; i < conf.length; i++) {
          const v = Math.min(1, Math.max(0, (conf[i] - 0.25) * 2));
          const old = alphaBuf[i];
          const a = !m.hasMask ? v : Math.abs(v - old) > 0.3 ? old * 0.15 + v * 0.85 : old * 0.4 + v * 0.6;
          alphaBuf[i] = a;
          px[i * 4 + 3] = a * 255;
        }
        mctx.putImageData(maskImg, 0, 0);
        if (softCv.width !== maskCv.width || softCv.height !== maskCv.height) { softCv.width = maskCv.width; softCv.height = maskCv.height; }
        softCtx.globalCompositeOperation = 'copy';
        softCtx.filter = 'blur(1px)';
        softCtx.drawImage(maskCv, 0, 0);
        softCtx.filter = 'none';
        m.hasMask = true;
      });
    } catch { /* цей кадр без нової маски — лишається попередня */ }
    m.segEvery = Math.min(SEG_MAX_MS, Math.max(SEG_MIN_MS, (performance.now() - t0) * 2.2));
  };
  // Кадр із фоном: спершу фон (розмита кімната чи картинка), зверху — людина по масці
  const backdrop = (w, h) => {
    if (m.bg === 'blur') {
      bctx.filter = 'blur(3px)';
      bctx.drawImage(video, -8, -6, blurCv.width + 16, blurCv.height + 12);
      ctx.drawImage(blurCv, 0, 0, w, h);
    } else {
      const img = m.bgImg.p ? (w > h && m.bgImg.l) || m.bgImg.p : m.bgImg;
      const k = Math.max(w / img.width, h / img.height);
      ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    }
    if (person.width !== w || person.height !== h) { person.width = w; person.height = h; }
    pctx.imageSmoothingQuality = 'high';
    pctx.globalCompositeOperation = 'copy';
    pctx.drawImage(softCv, 0, 0, w, h);
    pctx.globalCompositeOperation = 'source-in';
    pctx.drawImage(video, 0, 0, w, h);
    ctx.drawImage(person, 0, 0);
  };

  const frame = () => {
    if (m.stopped) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (w && h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; ctx.imageSmoothingQuality = 'high'; }
      const now = performance.now();
      if (m.bg) segment(now, w, h);
      if (m.bg && m.hasMask) backdrop(w, h);
      else ctx.drawImage(video, 0, 0, w, h);
      if (m.key) {
        if (m.tone) tone(w, h);
        look(now, w, h);
        paint(now);
      }
      // Телефон не встигає (кадр довше 30 мс у середньому) — сяйво й затемнення країв вимикаємо, маска й фон лишаються
      if (m.on()) {
        m.cost = m.cost * 0.92 + (performance.now() - now) * 0.08;
        if (m.cost > 30) m.slow = true;
      }
    }
    next();
  };
  const next = () => {
    if (m.stopped) return;
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
    else requestAnimationFrame(frame);
  };
  next();

  // Обрати маску: спершу рушій і малюнки, і лише тоді маска з'являється (до того — кадр як є)
  m.set = async (key, onProgress) => {
    m.tok = (m.tok || 0) + 1;
    const tok = m.tok;
    const mask = MASKS.find((x) => x.k === key);
    if (!mask) { m.key = null; m.parts = []; m.fx = []; m.tone = null; return; }
    const fx = mask.fx || [];
    const need = { sparkle: 'fxStar', hearts: 'fxHeart', petals: 'fxPetal' };
    const [det, imgs, spr] = await Promise.all([loadEngine(onProgress), Promise.all(mask.parts.map((p) => art(p.art))),
      Promise.all(fx.map((k) => art(need[k])))]);
    // Поки вантажилось, обрали іншу — лишається та, що обрали останньою
    if (m.stopped || tok !== m.tok) return;
    m.det = det;
    m.parts = mask.parts.map((p, i) => ({ ...p, img: imgs[i] }));
    m.fx = fx;
    m.sprites = Object.fromEntries(fx.map((k, i) => [need[k], spr[i]]));
    m.pts = [];
    m.tone = mask.tone || null;
    m.key = key;
    m.setAt = performance.now();
  };
  // Обрати фон: 'blur' — розмита кімната, 'photo' — своє фото (photo — полотно), інакше — намальований фон
  m.setBg = async (key, photo, onProgress) => {
    m.btok = (m.btok || 0) + 1;
    const tok = m.btok;
    if (!key) { m.bg = null; m.bgImg = null; return; }
    const [seg, img] = await Promise.all([loadSegmenter(onProgress), key === 'blur' ? null : key === 'photo' ? photo : backdropImg(key)]);
    // Своє фото — полотно, фон зі списку — { p, l }; у кадрі беремо те, що під його орієнтацію
    if (m.stopped || tok !== m.btok) return;
    m.seg = seg;
    m.bgImg = img;
    m.bg = key;
  };
  m.source = setSource;
  m.stop = () => {
    m.stopped = true;
    track.stop();
    video.srcObject = null;
    video.remove();
  };
  return m;
}
