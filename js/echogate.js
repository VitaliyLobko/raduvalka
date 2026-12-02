// «Громко» без придушення луни: телефон чує з динаміка голос другого і відсилає йому назад — той чує себе.
// Робимо як гучномовець: поки говорить другий, а мій мікрофон не набагато гучніший за його голос — мікрофон
// притишуємо; замовк — за мить повертаємо. Говорять обоє разом — мій голос голосніший за луну і проходить.
// ponytail: поріг NEAR підібраний на око; луна гучніша (дуже гучний динамік впритул) — підняти NEAR або DUCK
const NEAR = 1.6;     // у скільки разів мій мікрофон гучніший за звук другого, щоб вважати, що говорю я
const FAR_MIN = 0.008; // тихіше — другий мовчить
const DUCK = 0.06;    // гучність мікрофона, поки говорить другий
const HOLD_MS = 350;  // ще стільки після його слів: хвіст луни в кімнаті

export function echoGate(mic, remote) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ latencyHint: 'interactive' });
  const src = ctx.createMediaStreamSource(new MediaStream([mic]));
  const far = ctx.createMediaStreamSource(new MediaStream([remote]));
  const gain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();
  const aMic = ctx.createAnalyser();
  const aFar = ctx.createAnalyser();
  aMic.fftSize = aFar.fftSize = 512;
  src.connect(aMic);
  src.connect(gain).connect(dest);
  far.connect(aFar); // лише слухаємо — у динамік звук другого йде звичайним відео
  const buf = new Float32Array(512);
  const rms = (a) => { a.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return Math.sqrt(s / buf.length); };
  let until = 0;
  let ducked = false;
  const timer = setInterval(() => {
    const m = rms(aMic);
    const f = rms(aFar);
    const now = performance.now();
    if (f > FAR_MIN && m < f * NEAR) until = now + HOLD_MS;
    const duck = now < until;
    if (duck === ducked) return;
    ducked = duck;
    gain.gain.setTargetAtTime(duck ? DUCK : 1, ctx.currentTime, duck ? 0.01 : 0.08);
  }, 20);
  const [track] = dest.stream.getAudioTracks();
  return {
    track,
    input: mic,
    live: () => ctx.state === 'running',
    resume: () => (ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {})),
    stop: () => { clearInterval(timer); track.stop(); ctx.close().catch(() => {}); },
  };
}
