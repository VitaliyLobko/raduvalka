// Маски на себе у відеодзвінку: кадр камери малюємо на полотно, зверху — маску по шести точках обличчя (очі, ніс,
// рот, вуха; MediaPipe, рахує сам телефон, на сервер нічого не йде), і другому йде вже полотно. Рушій важить ~9,5 МБ —
// качається раз, при першій масці; поки вантажиться, розмова йде звичайною камерою
import { ART, MASKS } from './mask-art.js';

export { MASKS };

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

const flag = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const setFlag = (k) => { try { localStorage.setItem(k, '1'); } catch { /* приватне вікно */ } };

// ── Рушій: один на сесію, наступний дзвінок бере вже готовий
let engine = null;
export const loaded = () => flag(READY);
export function loadEngine(onProgress) {
  if (!engine) {
    engine = (async () => {
      const { FilesetResolver, FaceDetector } = await import('../vendor/mediapipe/vision_bundle.js');
      const files = await FilesetResolver.forVisionTasks(`${LIB}wasm`);
      // Уперше — качаємо рушій самі, щоб показати відсотки; далі бібліотека бере його з кешу браузера
      if (!flag(READY)) await prefetch(files.wasmBinaryPath, onProgress);
      const det = await FaceDetector.createFromOptions(files, {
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
function art(key) {
  if (!raster.has(key)) {
    raster.set(key, (async () => {
      const url = URL.createObjectURL(new Blob([ART[key].src], { type: 'image/svg+xml' }));
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = RASTER_W;
        cv.height = Math.round(RASTER_W * img.naturalHeight / img.naturalWidth);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        cv.kx = ART[key].kx;
        return cv;
      } finally { URL.revokeObjectURL(url); }
    })());
  }
  return raster.get(key);
}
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
  const view = canvas.captureStream();
  const [track] = view.getVideoTracks();
  const m = { track, view, key: null, parts: [], det: null, target: null, face: null, seenAt: 0, alpha: 0, lastDet: 0, lastTs: 0,
    every: 120, setAt: 0, stopped: false, fake: null, kp: null, debug: flag(DEBUG), onFace: null };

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

  const frame = () => {
    if (m.stopped) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (w && h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; ctx.imageSmoothingQuality = 'high'; }
      ctx.drawImage(video, 0, 0, w, h);
      if (m.key) {
        const now = performance.now();
        look(now, w, h);
        paint(now);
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
    if (!mask) { m.key = null; m.parts = []; return; }
    const [det, imgs] = await Promise.all([loadEngine(onProgress), Promise.all(mask.parts.map((p) => art(p.art)))]);
    // Поки вантажилось, обрали іншу — лишається та, що обрали останньою
    if (m.stopped || tok !== m.tok) return;
    m.det = det;
    m.parts = mask.parts.map((p, i) => ({ ...p, img: imgs[i] }));
    m.key = key;
    m.setAt = performance.now();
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
