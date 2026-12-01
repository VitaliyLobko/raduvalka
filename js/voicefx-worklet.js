// Обробка голосу в окремому звуковому потоці. Висота: голос пишемо в кільце, а читаємо двома «зернами», що повзуть
// із іншою швидкістю (ratio > 1 — вище, < 1 — нижче) і плавно змінюють одне одного, — темп мови той самий.
// wobble — висота гойдається (інопланетянин); ring — множимо на синус (робот)
const GRAIN_S = 0.05;

class VoiceFx extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'ratio', defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' },
      { name: 'wobble', defaultValue: 0, minValue: 0, maxValue: 0.5, automationRate: 'k-rate' },
      { name: 'ring', defaultValue: 0, minValue: 0, maxValue: 1000, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.size = 8192;
    this.buf = new Float32Array(this.size);
    this.w = 0;
    this.grain = Math.round(sampleRate * GRAIN_S);
    this.d = 1;
    this.lfo = 0;
    this.ph = 0;
  }

  read(delay) {
    const pos = this.w - delay;
    const i = Math.floor(pos);
    const f = pos - i;
    const n = this.size;
    const a = this.buf[((i % n) + n) % n];
    const b = this.buf[(((i + 1) % n) + n) % n];
    return a + (b - a) * f;
  }

  process(inputs, outputs, params) {
    const out = outputs[0]?.[0];
    if (!out) return true;
    const inp = inputs[0]?.[0];
    if (!inp) { out.fill(0); return true; }
    const ratio0 = params.ratio[0];
    const wob = params.wobble[0];
    const ring = params.ring[0];
    const G = this.grain;
    const lfoStep = (2 * Math.PI * 5.5) / sampleRate;
    const ringStep = (2 * Math.PI * ring) / sampleRate;
    for (let k = 0; k < inp.length; k++) {
      this.buf[this.w % this.size] = inp[k];
      let y = inp[k];
      let ratio = ratio0;
      if (wob) { this.lfo += lfoStep; ratio *= 1 + wob * Math.sin(this.lfo); }
      if (ratio !== 1) {
        // Затримка першого зерна повзе на (1 − ratio) за відлік і загортається в [1, G + 1); друге — на пів зерна далі.
        // Вікна sin / cos: зерно тихне саме там, де перескакує, а сума потужностей стала
        this.d -= ratio - 1;
        while (this.d < 1) this.d += G;
        while (this.d >= G + 1) this.d -= G;
        const d2 = this.d + G / 2 >= G + 1 ? this.d - G / 2 : this.d + G / 2;
        const g1 = Math.sin((Math.PI * (this.d - 1)) / G);
        const g2 = Math.sin((Math.PI * (d2 - 1)) / G);
        y = this.read(this.d) * g1 + this.read(d2) * g2;
      }
      if (ring) { this.ph += ringStep; y *= Math.sin(this.ph); }
      out[k] = y;
      this.w += 1;
      if (this.w >= this.size * 1024) this.w -= this.size * 1024;
    }
    if (this.lfo > 1e6) this.lfo -= 2 * Math.PI * Math.floor(this.lfo / (2 * Math.PI));
    if (this.ph > 1e6) this.ph -= 2 * Math.PI * Math.floor(this.ph / (2 * Math.PI));
    return true;
  }
}

registerProcessor('voice-fx', VoiceFx);
