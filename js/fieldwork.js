// Малює лаванду під вітром (js/field.js): зазвичай в окремому потоці, щоб сторінка цього не відчувала;
// де полотно в потік не віддати (старий браузер) — той самий рушій працює на сторінці
const FPS = 60;

const VERT = 'attribute vec2 p; varying vec2 v; void main() { v = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }';
const FRAG = `precision highp float;
varying vec2 v; uniform sampler2D art; uniform vec4 box; uniform float cx, sway, t; uniform vec4 gust[3];
float violet(vec3 c) { return smoothstep(.05, .16, c.b - c.g); }
void main() {
  vec2 px = vec2(v.x * box.x, box.z + v.y * (box.y - box.z));
  float d = v.y; float near = d + .05;
  // Місце на землі: ряди сходяться до обрію
  vec2 land = vec2((px.x - cx) / box.x, .35) / near;
  float wave = sin(land.x * 2.2 - t * .8 + land.y * .9) * .66 + sin(land.x * 3.9 - t * 1.25 - land.y * 1.5) * .24 + sin(px.x * .012 + px.y * .019 + t * 1.5) * .1;
  float lean = .35 + wave * (.7 + .3 * sin(t * .23));
  float shine = max(0., wave) * .5;
  for (int i = 0; i < 3; i++) {
    float age = t - gust[i].z; if (age < 0. || age > 7.) continue;
    vec2 off = land - gust[i].xy; off.y *= 1.6; float r = length(off); float front = age * 1.05;
    float g = exp(-pow((r - front) / .62, 2.)) * smoothstep(0., .9, age) * (1. - smoothstep(2., 7., age)) * gust[i].w;
    lean += g * 2. * off.x / (abs(off.x) + .35) + g * .3 * sin(t * 2.6 - r * 2.5);
    shine += g * .85;
  }
  float move = lean * sway * (d * .93 + .07);
  vec2 at = vec2(px.x - move, px.y + abs(move) * .1) / box.xy;
  vec3 still = texture2D(art, px / box.xy).rgb; vec3 bent = texture2D(art, at).rgb;
  float k = max(violet(still), violet(bent));
  vec3 c = mix(still, bent, k) * (1. + shine * .13 * k);
  float a = smoothstep(.018, .06, d);
  gl_FragColor = vec4(c * a, a);
}`;


export function engine(cv, ready) {
  const gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(prog, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const u = Object.fromEntries(['box', 'cx', 'sway', 't', 'gust'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  const t0 = performance.now(); const now = () => (performance.now() - t0) / 1000;
  const gusts = Array.from({ length: 3 }, () => [0, 0, -99, 0]); let turn = 0;
  let shown = ''; let on = false; let next = 0; let last = 0; let dead = false;
  const draw = () => { gl.uniform1f(u.t, now()); gl.uniform4fv(u.gust, gusts.flat()); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(() => fn(performance.now()), 1000 / FPS);
  const frame = (ms) => { next = 0; if (!on || dead) return; if (ms - last > 1000 / FPS - 4) { last = ms; draw(); } next = later(frame); };
  cv.addEventListener('webglcontextlost', () => { dead = true; ready(''); });
  return {
    // Інша картина чи розмір: { url, p, w, h }
    async dress({ url, p, w, h }) {
      if (url !== shown) {
        shown = url;
        let img;
        try { img = await createImageBitmap(await (await fetch(url)).blob()); } catch { if (shown === url) shown = ''; return; }
        if (shown !== url || dead) return;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        img.close();
      }
      cv.width = w; cv.height = h; gl.viewport(0, 0, w, h);
      gl.uniform4f(u.box, p.w, p.h, p.top, 0); gl.uniform1f(u.cx, p.cx); gl.uniform1f(u.sway, p.sway);
      draw(); ready(url);
    },
    run(v) { on = v; if (on && !next) next = later(frame); },
    gust([x, y, power]) { turn = (turn + 1) % gusts.length; gusts[turn] = [x, y, now(), power]; },
  };
}

// У потоці: перше повідомлення — полотно, далі { do, v }
if (typeof document === 'undefined') {
  let e = null;
  onmessage = ({ data }) => { if (data.cv) { e = engine(data.cv, (url) => postMessage({ url })); if (!e) postMessage({ url: '' }); } else e?.[data.do](data.v); };
}
