// «Громко»: голос другого — через підсилення на самому телефоні (~3×, з обмежувачем, щоб не хрипів).
// Придушення луни Chrome лишається ввімкненим — як у месенджерах, другий не чує себе.
// ponytail: GAIN на око; тихо чи хрипить на її телефоні — міняти GAIN
const GAIN = 3;

export function loudBoost(remote) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ latencyHint: 'interactive' });
  const src = ctx.createMediaStreamSource(new MediaStream([remote]));
  const pre = ctx.createGain();
  pre.gain.value = GAIN;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.003;
  lim.release.value = 0.15;
  src.connect(pre).connect(lim).connect(ctx.destination);
  return {
    input: remote,
    live: () => ctx.state === 'running',
    resume: () => (ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {})),
    stop: () => { src.disconnect(); ctx.close().catch(() => {}); },
  };
}
