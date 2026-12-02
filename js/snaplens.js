// Лінзи Snap у відеодзвінку (Camera Kit): SDK, рушій і самі лінзи — із серверів Snap, вантажаться лише тепер.
// Камера йде в сесію Snap, другому — її полотно (як у масок); звуки лінз вимкнені, звук дзвінка — окремо
const SDK = 'https://esm.sh/@snap/camera-kit@1.23.1?bundle';
const FPS = 24;
// Довша сторона кадру лінзи — не більша за камеру дзвінка: телефону легше, другому — те саме, що й без лінзи
const MAX_SIDE = 640;

let kitP = null;
let ready = false;
export const loaded = () => ready;

// Раз на запуск: SDK, вхід із токеном (з нашого сервера) і лінзи групи
export function loadKit(cfg) {
  if (!kitP) {
    kitP = (async () => {
      const ck = await import(SDK);
      const kit = await ck.bootstrapCameraKit({ apiToken: cfg.token });
      // Порожня група — не збій: вкладка скаже «Линз пока нет»
      const { lenses } = await kit.lensRepository.loadLensGroups([cfg.group]);
      ready = true;
      return { ck, kit, lenses: lenses.map((l) => ({ id: l.id, name: l.name.trim(), icon: l.iconUrl || '', lens: l })) };
    })().catch((e) => { kitP = null; throw e; });
  }
  return kitP;
}

const fit = (w, h) => {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  return [Math.round(w * k), Math.round(h * k)];
};

// Одна сесія на дзвінок. track — камера дзвінка: сесія її лише читає, вимикає камеру сам дзвінок
export async function lenser(boot, track, facing) {
  const { ck, kit } = boot;
  const session = await kit.createSession();
  session.mute?.();
  const out = session.output.live.captureStream(FPS).getVideoTracks()[0];
  const l = { key: null, track: out, view: new MediaStream([out]), stopped: false, tok: 0 };
  l.source = async (t, face = facing) => {
    facing = face;
    const src = ck.createMediaStreamSource(new MediaStream([t]), { cameraType: face === 'environment' ? 'environment' : 'user' });
    await session.setSource(src);
    const s = t.getSettings();
    await src.setRenderSize(...fit(s.width || 640, s.height || 480));
  };
  await l.source(track);
  l.on = () => !!l.key && !l.stopped;
  // Обрати лінзу (null — без лінзи); поки вантажилась, обрали іншу — лишається остання
  l.set = async (item) => {
    l.tok += 1;
    const tok = l.tok;
    if (!item) {
      l.key = null;
      await session.removeLens().catch(() => {});
      if (tok === l.tok) session.pause();
      return;
    }
    await session.applyLens(item.lens);
    if (l.stopped || tok !== l.tok) return;
    await session.play('live');
    l.key = item.id;
  };
  l.stop = () => {
    if (l.stopped) return;
    l.stopped = true;
    l.key = null;
    out.stop();
    session.destroy?.().catch?.(() => {});
  };
  return l;
}
