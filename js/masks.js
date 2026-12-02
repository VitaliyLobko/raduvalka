// Маски на себе у відеодзвінку: кадр камери малюємо на полотно, зверху — маску по шести точках обличчя (очі, ніс,
// рот, вуха; MediaPipe, рахує сам телефон, на сервер нічого не йде), і другому йде вже полотно. Рушій важить ~9,5 МБ —
// качається раз, при першій масці; поки вантажиться, розмова йде звичайною камерою. Маски з mesh — по сітці
// з 478 точок: повертаються разом із головою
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
// Сітці треба більший кадр: з малого обличчя точки «пливуть»
const MESH_W = 320;
// Серьга: «тяжіння» й гасіння гойдання (одиниці d/с²) — мультяшно повільніше за справжнє; відблиск — раз на стільки мс
const SWING_G = 40;
const SWING_DAMP = 3;
const GLINT_MS = 2600;
const WARM_MS = 1500;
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
// Сітка обличчя (478 точок, ~3,7 МБ) — для масок, що повертаються з головою; качається лише при першій такій масці
const MESH_READY = 'radovalka:mesh-ready';
// Тест: radovalka:mesh-cpu = 1 — сітка лише на процесорі (порівняти швидкість)
const MESH_DELEGATE = flag('radovalka:mesh-cpu') ? 'CPU' : 'GPU';
let meshEngine = null;
export function loadMesh(onProgress) {
  if (!meshEngine) {
    meshEngine = (async () => {
      const share = flag(READY) ? 0 : 0.7;
      const { lib, fs } = await fileset((p) => onProgress?.(p * share));
      const res = await fetch(`${LIB}face_landmarker.task`);
      if (!res.ok) throw new Error('mesh');
      const buf = await readAll(res, (p) => onProgress?.(share + p * (1 - share)));
      // Сітка на процесорі в 5–6 разів важча за пошук шести точок — спершу відеокарта, не вийшло — процесор
      const make = (delegate) => lib.FaceLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetBuffer: buf, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.6,
        minFacePresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });
      const mesh = await make(MESH_DELEGATE).catch(() => make('CPU'));
      // Перший пошук на відеокарті готує шейдери (~0,5 с) — нехай це буде ще під час завантаження, а не в розмові
      const blank = document.createElement('canvas');
      blank.width = 64;
      blank.height = 64;
      try { mesh.detectForVideo(blank, Math.round(performance.now())); } catch { /* лише розігрів */ }
      setFlag(READY);
      setFlag(MESH_READY);
      return mesh;
    })();
    meshEngine.catch(() => { meshEngine = null; });
  }
  return meshEngine;
}
export const meshLoaded = () => flag(MESH_READY);

// Колір волосся: модель знаходить волосся (~0,8 МБ), фарбуємо лише його — пасма й світло лишаються свої, міняється
// відтінок (color), а lift — наскільки висвітлити, щоб і темне волосся стало помітно кольоровим
// a — сила відтінку (менше 1 — крізь фарбу видно свій колір, як у справжньої фарби)
export const HAIRS = [
  { k: 'violet', name: 'Фиолетовые', c: '#7E62B8', a: 0.72, lift: 0.16, mode: 'screen' },
  { k: 'pink', name: 'Розовые', c: '#C9789C', a: 0.72, lift: 0.16, mode: 'screen' },
  { k: 'silver', name: 'Седые', c: '#B9BDC6', a: 0.9, lift: 0.42, mode: 'screen' },
];
let hairEngine = null;
export function loadHair(onProgress) {
  if (!hairEngine) {
    hairEngine = (async () => {
      const { lib, fs } = await fileset(onProgress);
      const make = (delegate) => lib.ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: `${LIB}hair_segmenter.tflite`, delegate },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      const seg = await make(MESH_DELEGATE).catch(() => make('CPU'));
      const blank = document.createElement('canvas');
      blank.width = 64;
      blank.height = 64;
      try { seg.segmentForVideo(blank, Math.round(performance.now()), () => {}); } catch { /* лише розігрів */ }
      setFlag(READY);
      return seg;
    })();
    hairEngine.catch(() => { hairEngine = null; });
  }
  return hairEngine;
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
  await readAll(res, onProgress);
}
// Тіло відповіді з відсотками (коли сервер назвав розмір)
async function readAll(res, onProgress) {
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) return new Uint8Array(await res.arrayBuffer());
  const rd = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress?.(Math.min(0.99, got / total));
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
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
    raster.set(key, rasterize(ART[key].src, ART[key].rw || RASTER_W).then((cv) => Object.assign(cv, { kx: ART[key].kx, hang: ART[key].hang })));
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

// ── Голова з сітки: точки в пікселях кадру (z — глибина в тих самих пікселях, більше — далі від камери).
// Осі: X — уздовж очей, Y — лоб → підборіддя, Z — углиб голови; малюнок кладемо в площину X·Y — сам стискається
// при повороті й нахилі. Номери точок — з карти MediaPipe Face Mesh
const MESH = { eyeA: [33, 133], eyeB: [362, 263], top: 10, chin: 152, lip: 164, lipUp: 13, lipDown: 14, earA: [93, 132], earB: [323, 361] };
const v3 = {
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  add: (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k }),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }),
  len: (a) => Math.hypot(a.x, a.y, a.z),
  mid: (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }),
  lerp: (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }),
};
const unit = (a) => { const l = v3.len(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
// Осі заново прямокутні (після згладжування вони трохи «розʼїжджаються»)
function axes(xv, yv) {
  const X = unit(xv);
  const Z = unit(v3.cross(X, yv));
  return { X, Y: v3.cross(Z, X), Z };
}
function meshRig(pt) {
  const at = (i) => (Array.isArray(i) ? v3.mid(pt(i[0]), pt(i[1])) : pt(i));
  const eyeA = at(MESH.eyeA);
  const eyeB = at(MESH.eyeB);
  const d = v3.len(v3.sub(eyeB, eyeA));
  if (d < 4) return null;
  const top = at(MESH.top);
  const chin = at(MESH.chin);
  const { X, Y, Z } = axes(v3.sub(eyeB, eyeA), v3.sub(chin, top));
  // Ухо — за краєм обличчя: трохи назовні й углиб
  const earA = v3.add(v3.add(at(MESH.earA), X, -0.12 * d), Z, 0.35 * d);
  const earB = v3.add(v3.add(at(MESH.earB), X, 0.12 * d), Z, 0.35 * d);
  return { o: v3.mid(eyeA, eyeB), X, Y, Z, d, eyeA, eyeB, top, chin, lip: at(MESH.lip), earA, earB,
    open: Math.min(0.6, v3.len(v3.sub(at(MESH.lipUp), at(MESH.lipDown))) / d) };
}
// Шість точок (тест або запасний шлях) → та сама голова, дивиться прямо: решту точок ставимо за пропорціями обличчя
function kpRig(kp) {
  const p = pose(kp);
  if (!p) return null;
  const X = { x: Math.cos(p.ang), y: Math.sin(p.ang), z: 0 };
  const Y = { x: -Math.sin(p.ang), y: Math.cos(p.ang), z: 0 };
  const o = { x: p.cx, y: p.cy, z: 0 };
  const put = (x, y) => v3.add(v3.add(o, X, x * p.d), Y, y * p.d * p.sy);
  return { o, X, Y, Z: { x: 0, y: 0, z: 1 }, d: p.d, eyeA: put(-0.5, 0), eyeB: put(0.5, 0), top: put(0, -0.97), chin: put(0, 1.74),
    lip: put(0, 0.76), earA: put(-1.19, 0.82), earB: put(1.19, 0.82), open: 0 };
}
const RIG_PTS = ['o', 'eyeA', 'eyeB', 'top', 'chin', 'lip', 'earA', 'earB'];
function lerpRig(f, t, k) {
  const r = { d: lerp(f.d, t.d, k), open: lerp(f.open, t.open, k) };
  for (const n of RIG_PTS) r[n] = v3.lerp(f[n], t[n], k);
  Object.assign(r, axes(v3.lerp(f.X, t.X, k), v3.lerp(f.Y, t.Y, k)));
  return r;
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
  // Волосся: малий кадр для моделі, маска волосся і вже пофарбований шар (той самий малий розмір — край мʼякий сам)
  const hairIn = document.createElement('canvas');
  const hairInCtx = hairIn.getContext('2d', { alpha: false, willReadFrequently: true });
  const hairMask = document.createElement('canvas');
  const hmctx = hairMask.getContext('2d');
  const hairCol = document.createElement('canvas');
  const hcctx = hairCol.getContext('2d');
  let hairImg = null;
  let hairBuf = null;
  const view = canvas.captureStream();
  const [track] = view.getVideoTracks();
  const m = { track, view, key: null, parts: [], det: null, target: null, face: null, seenAt: 0, alpha: 0, lastDet: 0, lastTs: 0,
    every: 120, setAt: 0, stopped: false, fake: null, kp: null, debug: flag(DEBUG), onFace: null,
    fx: [], sprites: {}, pts: [], emitAt: 0, tone: null, vig: null, cost: 0, slow: false,
    bg: null, bgImg: null, seg: null, segEvery: 120, lastSeg: 0, segTs: 0, hasMask: false, isMesh: false, mesh: null,
    hair: null, hairSeg: null, hairEvery: 120, lastHair: 0, hairTs: 0, hasHair: false, warmAt: 0 };
  m.on = () => !!(m.key || m.bg || m.hair);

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

  // Пошук на малому кадрі; наступний — за тим, скільки тривав цей
  const detect = (run, w, h, sw) => {
    small.width = sw;
    small.height = Math.round(sw * h / w);
    sctx.drawImage(video, 0, 0, small.width, small.height);
    const t0 = performance.now();
    m.lastTs = Math.max(m.lastTs + 1, Math.round(t0));
    let res = null;
    try { res = run(small, m.lastTs); } catch { res = null; }
    m.every = Math.min(DET_MAX_MS, Math.max(DET_MIN_MS, (performance.now() - t0) * 3));
    return res;
  };
  const look = (now, w, h) => {
    if (now - m.lastDet < m.every) return;
    m.lastDet = now;
    const px = (l) => ({ x: l.x * w, y: l.y * h, z: (l.z || 0) * w });
    let p = null;
    m.kp = null;
    if (m.fake) {
      m.kp = m.fake.map(px);
      p = m.isMesh ? kpRig(m.kp) : pose(m.kp);
    } else if (m.isMesh && m.mesh) {
      const lm = detect((img, ts) => m.mesh.detectForVideo(img, ts), w, h, MESH_W)?.faceLandmarks?.[0];
      if (lm?.length >= 468) p = meshRig((i) => px(lm[i]));
      if (p && m.debug) m.kp = RIG_PTS.map((n) => p[n]);
    } else if (!m.isMesh && m.det) {
      const res = detect((img, ts) => m.det.detectForVideo(img, ts), w, h, DET_W);
      const best = res?.detections?.slice().sort((x, y) => (y.categories?.[0]?.score || 0) - (x.categories?.[0]?.score || 0))[0];
      if (best?.keypoints?.length >= 4) {
        m.kp = best.keypoints.map(px);
        p = pose(m.kp);
      }
    }
    m.hits = p ? (m.hits || 0) + 1 : 0;
    // Одиночне «обличчя» в узорі шпалер — не обличчя: маска зʼявляється з другого збігу поспіль
    const sure = p && (m.hits >= 2 || m.alpha > 0 || m.fake);
    if (sure) { m.target = p; m.seenAt = now; }
    m.onFace?.(!!sure);
  };

  // Серьга висить донизу (за тяжінням, а не за нахилом голови) і гойдається, коли голова рухається вбік
  const hang = (now, f, p) => {
    const piv = v3.add(v3.add(f[p.at], f.X, (p.x || 0) * f.d), f.Y, (p.y || 0) * f.d);
    // Вухо ховається за щоку, коли голова повертається від камери цим боком
    const side = p.at === 'earA' ? -1 : 1;
    const vis = Math.max(0, Math.min(1, (side * f.Z.x + 0.45) / 0.15));
    const s = p.sw || (p.sw = { th: 0, om: 0, x: piv.x, vx: 0, t: now });
    const dt = Math.min(0.05, Math.max(0.001, (now - s.t) / 1000));
    s.t = now;
    const vx = (piv.x - s.x) / dt;
    const ax = Math.max(-SWING_G, Math.min(SWING_G, (vx - s.vx) / dt / f.d));
    s.x = piv.x;
    s.vx = vx;
    const len = p.w * 1.4;
    s.om += (-(SWING_G / len) * Math.sin(s.th) - (ax / len) * Math.cos(s.th) - SWING_DAMP * s.om) * dt;
    s.th = Math.max(-0.9, Math.min(0.9, s.th + s.om * dt));
    if (vis <= 0.02) return;
    const pw = p.w * f.d * (p.img.kx || 1);
    const ph = pw * p.img.height / p.img.width;
    const [gx, gy, py] = p.img.hang;
    ctx.globalAlpha = m.alpha * vis;
    ctx.setTransform(Math.cos(s.th), Math.sin(s.th), -Math.sin(s.th), Math.cos(s.th), piv.x, piv.y);
    ctx.drawImage(p.img, -pw / 2, -ph * py, pw, ph);
    // Відблиск пробігає по золоту раз на кілька секунд
    const q = (now % GLINT_MS) / GLINT_MS;
    if (q < 0.16) sprite(m.sprites.fxStar, (gx - 0.5) * pw, (gy - py) * ph, pw * 0.7, Math.sin(q / 0.16 * Math.PI) * vis);
    ctx.globalAlpha = m.alpha;
  };
  // Маска по сітці: кожна частина — від своєї точки (at), зсув x/y/z в одиницях d уздовж осей голови.
  // jaw — тягнеться, коли рот відкривається; flat — у площині екрана (лише нахил); hang — висить і гойдається
  const paintMesh = (now, f) => {
    const fall = Math.max(0, 1 - (now - m.setAt) / DROP_MS);
    const ang = Math.atan2(f.X.y, f.X.x);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    ctx.save();
    ctx.globalAlpha = m.alpha;
    for (const p of m.parts) {
      if (!p.img) continue;
      if (p.hang) { hang(now, f, p); continue; }
      const k = 1 + (p.jaw || 0) * f.open;
      const y = (p.y || 0) * k - (p.drop ? fall * fall * 3.2 : 0);
      const o = v3.add(v3.add(v3.add(f[p.at || 'o'], f.X, (p.x || 0) * f.d), f.Y, y * f.d), f.Z, (p.z || 0) * f.d);
      const pw = p.w * f.d * (p.img.kx || 1);
      const ph = pw * p.img.height / p.img.width * k;
      if (p.flat) ctx.setTransform(ca, sa, -sa, ca, o.x, o.y);
      else ctx.setTransform(f.X.x, f.X.y, f.Y.x, f.Y.y, o.x, o.y);
      if (p.rot) ctx.rotate(p.rot);
      if (p.flip) ctx.scale(-1, 1);
      ctx.drawImage(p.img, -pw / 2, -ph / 2, pw, ph);
    }
    if (m.fx.some((x) => x !== 'glint')) {
      ctx.setTransform(ca, sa, -sa, ca, f.o.x, f.o.y);
      effects(now, f);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();
  };

  const paint = (now) => {
    const t = m.target;
    if (t) {
      const f = m.face;
      if (m.isMesh) m.face = f ? lerpRig(f, t, EASE) : { ...t };
      else m.face = f ? { cx: lerp(f.cx, t.cx, EASE), cy: lerp(f.cy, t.cy, EASE), d: lerp(f.d, t.d, EASE), ang: lerpAng(f.ang, t.ang, EASE), sy: lerp(f.sy, t.sy, EASE) } : { ...t };
    }
    const seen = now - m.seenAt < LOST_MS;
    m.alpha = Math.max(0, Math.min(1, m.alpha + (seen ? 0.25 : -0.12)));
    const f = m.face;
    if (f && m.alpha > 0 && m.isMesh) paintMesh(now, f);
    else if (f && m.alpha > 0) {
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
  // Пофарбований шар — раз на нову маску чи новий колір: колір лише там, де волосся
  const tint = () => {
    hcctx.globalCompositeOperation = 'copy';
    hcctx.filter = 'blur(1px)';
    hcctx.drawImage(hairMask, 0, 0);
    hcctx.filter = 'none';
    hcctx.globalCompositeOperation = 'source-in';
    hcctx.fillStyle = m.hair.c;
    hcctx.fillRect(0, 0, hairCol.width, hairCol.height);
  };
  // Де волосся: як із фоном — не щокадру, тремтіння між разами згладжуємо
  const hairLook = (now, w, h) => {
    if (!m.hairSeg || now - m.lastHair < m.hairEvery) return;
    m.lastHair = now;
    const sw = SEG_W;
    const sh = Math.round(SEG_W * h / w);
    if (hairIn.width !== sw || hairIn.height !== sh) { hairIn.width = sw; hairIn.height = sh; }
    hairInCtx.drawImage(video, 0, 0, sw, sh);
    const t0 = performance.now();
    m.hairTs = Math.max(m.hairTs + 1, Math.round(t0));
    try {
      m.hairSeg.segmentForVideo(hairIn, m.hairTs, (res) => {
        const list = res.confidenceMasks;
        const mk = list?.[list.length - 1];
        if (!mk) return;
        const conf = mk.getAsFloat32Array();
        if (hairMask.width !== mk.width || hairMask.height !== mk.height || !hairImg) {
          hairMask.width = mk.width;
          hairMask.height = mk.height;
          hairCol.width = mk.width;
          hairCol.height = mk.height;
          hairImg = hmctx.createImageData(mk.width, mk.height);
          hairBuf = new Float32Array(mk.width * mk.height);
          m.hasHair = false;
        }
        const px = hairImg.data;
        for (let i = 0; i < conf.length; i++) {
          const v = Math.min(1, Math.max(0, (conf[i] - 0.3) * 2.5));
          const a = m.hasHair ? hairBuf[i] * 0.4 + v * 0.6 : v;
          hairBuf[i] = a;
          px[i * 4 + 3] = a * 255;
        }
        hmctx.putImageData(hairImg, 0, 0);
        tint();
        m.hasHair = true;
      });
    } catch { /* цей кадр без нової маски — лишається попередня */ }
    m.hairEvery = Math.min(SEG_MAX_MS, Math.max(SEG_MIN_MS, (performance.now() - t0) * 2.2));
  };
  const hairPaint = (w, h) => {
    if (!m.hasHair) return;
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = m.hair.a;
    ctx.drawImage(hairCol, 0, 0, w, h);
    ctx.globalCompositeOperation = m.hair.mode;
    ctx.globalAlpha = m.hair.lift;
    ctx.drawImage(hairCol, 0, 0, w, h);
    ctx.restore();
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
      if (m.hair) hairLook(now, w, h);
      if (m.bg && m.hasMask) backdrop(w, h);
      else ctx.drawImage(video, 0, 0, w, h);
      if (m.hair) hairPaint(w, h);
      if (m.key) {
        if (m.tone) tone(w, h);
        look(now, w, h);
        paint(now);
      }
      // Телефон не встигає (кадр довше 30 мс у середньому) — сяйво й затемнення країв вимикаємо, маска й фон лишаються
      // Перші півтори секунди після вибору маски не рахуємо — там разове розігрівання рушія
      if (m.on() && now - m.warmAt > WARM_MS) {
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
    const need = { sparkle: 'fxStar', hearts: 'fxHeart', petals: 'fxPetal', glint: 'fxStar' };
    const isMesh = !!mask.mesh;
    const [det, imgs, spr] = await Promise.all([isMesh ? loadMesh(onProgress) : loadEngine(onProgress), Promise.all(mask.parts.map((p) => art(p.art))),
      Promise.all(fx.map((k) => art(need[k])))]);
    // Поки вантажилось, обрали іншу — лишається та, що обрали останньою
    if (m.stopped || tok !== m.tok) return;
    // Інший рушій — інша будова «обличчя»: старе положення не годиться, маска зʼявиться з наступного пошуку
    if (isMesh !== m.isMesh) { m.target = null; m.face = null; m.hits = 0; m.alpha = 0; }
    m.isMesh = isMesh;
    if (isMesh) m.mesh = det;
    else m.det = det;
    m.parts = mask.parts.map((p, i) => ({ ...p, img: imgs[i] }));
    m.fx = fx;
    m.sprites = Object.fromEntries(fx.map((k, i) => [need[k], spr[i]]));
    m.pts = [];
    m.tone = mask.tone || null;
    m.key = key;
    m.setAt = performance.now();
    m.warmAt = m.setAt;
  };
  // Обрати колір волосся (ключ з HAIRS) або прибрати (null); з маскою й фоном поєднується
  m.setHair = async (key, onProgress) => {
    m.htok = (m.htok || 0) + 1;
    const tok = m.htok;
    const hair = HAIRS.find((x) => x.k === key);
    if (!hair) { m.hair = null; m.hasHair = false; return; }
    const seg = await loadHair(onProgress);
    if (m.stopped || tok !== m.htok) return;
    m.hairSeg = seg;
    m.hair = hair;
    // Маска волосся вже є (міняли колір) — перефарбувати одразу, без кадру зі своїм кольором
    if (m.hasHair) tint();
    m.warmAt = performance.now();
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
    m.warmAt = performance.now();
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
