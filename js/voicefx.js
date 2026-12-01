// Смішний голос у дзвінку: мікрофон → обробка на самому телефоні → нова звукова доріжка, яку й чує другий.
// Рушій звуку створюємо лише тоді, коли голос обрали, і закриваємо, щойно повернули звичайний
const WORKLET = new URL('./voicefx-worklet.js', import.meta.url).href;

export const VOICES = [
  { k: 'chipmunk', name: 'Бурундук', icon: '🐿️' },
  { k: 'giant', name: 'Великан', icon: '🧌' },
  { k: 'robot', name: 'Робот', icon: '🤖' },
  { k: 'alien', name: 'Инопланетянин', icon: '👽' },
  { k: 'radio', name: 'Рация', icon: '📻' },
  { k: 'cave', name: 'Пещера', icon: '🦇' },
];

// Відлуння печери: шум, що згасає за ~2 с (свій «зал», без чужих записів)
function caveImpulse(ctx) {
  const len = Math.round(ctx.sampleRate * 2.2);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  return ir;
}

// Хрип рації: мʼяке обрізання верхівок
function crunch(ctx, k) {
  const ws = ctx.createWaveShaper();
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k); }
  ws.curve = curve;
  return ws;
}

export function voicer(mic) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ latencyHint: 'interactive' });
  const src = ctx.createMediaStreamSource(new MediaStream([mic]));
  const dest = ctx.createMediaStreamDestination();
  const [track] = dest.stream.getAudioTracks();
  let nodes = [];
  let worklet = null;
  const v = { track, key: null, ctx, onstate: null };
  ctx.onstatechange = () => v.onstate?.();
  // Голос справді йде лише тоді, коли рушій працює (телефон міг його приспати) — інакше дзвінок мовчав би
  v.live = () => !!v.key && ctx.state === 'running';
  const fx = async () => {
    if (!worklet) worklet = ctx.audioWorklet.addModule(WORKLET).catch((e) => { worklet = null; throw e; });
    await worklet;
    return new AudioWorkletNode(ctx, 'voice-fx', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
  };
  const chain = async (key) => {
    const set = (node, p) => { for (const [k, x] of Object.entries(p)) node.parameters.get(k).value = x; return node; };
    if (key === 'chipmunk') return [set(await fx(), { ratio: 1.6 })];
    if (key === 'giant') {
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = 220;
      shelf.gain.value = 5;
      return [set(await fx(), { ratio: 0.68 }), shelf];
    }
    if (key === 'robot') {
      const g = ctx.createGain();
      g.gain.value = 1.4;
      return [set(await fx(), { ring: 55 }), g];
    }
    if (key === 'alien') return [set(await fx(), { ratio: 1.3, wobble: 0.08 })];
    if (key === 'radio') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 450;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2800;
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.value = 1500;
      peak.gain.value = 8;
      const g = ctx.createGain();
      g.gain.value = 0.25;
      return [hp, peak, crunch(ctx, 4), lp, g];
    }
    if (key === 'cave') {
      // Сухий голос + зал + коротке «ехо» від стін; усе сходиться в одному вузлі
      const inp = ctx.createGain();
      const out = ctx.createGain();
      const wet = ctx.createGain();
      wet.gain.value = 0.55;
      const conv = ctx.createConvolver();
      conv.buffer = caveImpulse(ctx);
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.26;
      const back = ctx.createGain();
      back.gain.value = 0.32;
      inp.connect(out);
      inp.connect(conv).connect(wet).connect(out);
      inp.connect(delay).connect(back).connect(delay);
      back.connect(out);
      return [inp, out];
    }
    return [];
  };
  // Обрати голос: старий ланцюжок відʼєднуємо, новий ставимо між мікрофоном і доріжкою
  v.set = async (key) => {
    v.tok = (v.tok || 0) + 1;
    const tok = v.tok;
    const next = key ? await chain(key) : [];
    if (tok !== v.tok) return;
    src.disconnect();
    nodes.forEach((n) => n.disconnect());
    nodes = next;
    if (nodes.length) {
      let at = src;
      for (const n of nodes) { at.connect(n); at = n; }
      at.connect(dest);
    }
    v.key = key || null;
    if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  };
  v.resume = () => (ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {}));
  v.stop = () => {
    v.key = null;
    track.stop();
    ctx.close().catch(() => {});
  };
  return v;
}
