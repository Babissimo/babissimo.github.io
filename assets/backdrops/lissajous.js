// The Lissajous background: a closed Lissajous figure whose frequencies, phase,
// amplitudes and tilt all wander, trailed by a ghost of itself and lit by a glow that a
// ring of springs carries. The name and the anchor are lettered in with it, and the lot is
// printed through an ordered dither under a slowly floating fisheye lens. The figure and
// the lens are both larger than the screen, which looks out from inside them.
//
// Each frame draws the line, the ghost and the glow as segments into two small textures;
// one full-screen pass then bends the lookup through the lens and thresholds it.

const TAU = Math.PI * 2, DT = 1 / 120;
const NODES = 240, FINE = 3, POINTS = NODES * FINE;
// The world has the same area on every screen, as in cells.js: 1.6 square units.
const AREA = 1.6;
const PAIRS = [[2, 3], [3, 4], [3, 2], [5, 4], [3, 5], [4, 5], [1, 2], [5, 3], [4, 3]];
const HOLD = 7, MORPH = 5;

// LENS is the half-angle of the fisheye in radians; much above 0.7 it pushes the name off a
// phone. SPRING runs from 0, settling at once, to 1, ringing on. LAG is how far behind the
// ghost's last echo runs, in the figure's own seconds.
const LENS = 0.7, SPRING = 0.25, GLOW = 0.3, TYPE_GLOW = 0.8, TEMPO = 0.5, GHOST = 0.7, LAG = 1.8;
const DOT = 3; // CSS px
const ECHOES = [0.85, 0.55, 0.3], SNAP = 0.1;


// Jacquarda Bastarda 9 is drawn 13 pixels to the em, and the name is 67 of them wide.
const NAME = "Babissimo", FACE = '"Jacquarda Bastarda 9"', EM = 13, NAME_W = 67;
const ANCHOR = [
  "...###...",
  "...#.#...",
  "...###...",
  "....#....",
  "..#####..",
  "....#....",
  "#...#...#",
  "##..#..##",
  ".#..#..#.",
  ".##.#.##.",
  "..#####..",
  "....#....",
];
// Where the figure and the anchor are centred, as a share of the screen's height.
const MIDDLE = 0.46;

const rgb = (h) => {
  const v = h.trim().replace(/^#/, "");
  const x = v.length === 3 ? [...v].map((c) => c + c).join("") : v;
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
};
// The site's palette comes from the stylesheet of whichever theme is active.
const palette = () => {
  const css = getComputedStyle(document.body), v = (k) => rgb(css.getPropertyValue(k));
  return { paper: v("--paper"), ink: v("--ink"), ox: v("--oxblood"), ochre: v("--buoy-ochre") };
};

// ---- Shaders ----
// One quad per segment, grown by uGrow on every side. Points are x, y, spring value.
const SEG_VS = `#version 300 es
in vec2 q; in vec3 a, b;
uniform vec2 uView; uniform float uGrow;
out vec2 p; flat out vec3 A, B;
void main(){
  vec2 d = b.xy - a.xy; float l = length(d);
  vec2 t = l > 1e-5 ? d / l : vec2(1.0, 0.0), n = vec2(-t.y, t.x);
  p = mix(a.xy, b.xy, q.x * 0.5 + 0.5) + t * q.x * uGrow + n * q.y * uGrow;
  A = a; B = b;
  vec2 c = p / uView * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
const SEG_FS = `#version 300 es
precision highp float;
in vec2 p; flat in vec3 A, B;
uniform bool uCore; uniform float uGrow, uPx, uMin, uEcho;
out vec4 o;
void main(){
  vec2 d = B.xy - A.xy; float l2 = max(dot(d, d), 1e-9);
  float t = clamp(dot(p - A.xy, d) / l2, 0.0, 1.0);
  float r = length(p - A.xy - d * t), h = mix(A.z, B.z, t);
  if (uCore) {
    // Never thinner than the dots can carry, or the line breaks into dashes.
    float w = max(0.0035 + 0.0022 * clamp(h, -1.0, 1.6), uMin);
    // The line goes in red; an echo, wider and softer, in green.
    if (uEcho > 0.0) { w *= 1.6; o = vec4(0.0, uEcho * (1.0 - smoothstep(w * 0.4, w * 2.2, r)), 0.0, 1.0); }
    else o = vec4(1.0 - smoothstep(w - uPx * 0.5, w + uPx, r), 0.0, 0.0, 1.0);
    return;
  }
  // Added up along the line, so the glow is smooth and gathers at the crossings.
  float win = max(1.0 - r * r / (uGrow * uGrow), 0.0); win *= win;
  float len = sqrt(l2), s = 0.05 * (1.0 + 0.55 * clamp(h, -0.9, 1.8));
  float body = max(0.42 + 0.5 * h, 0.04) * exp(-r / s) / s;
  float hot = pow(max(h, 0.0), 1.5) * exp(-r / (s * 2.1)) / (s * 2.1);
  o = vec4(body, hot, 0.0, 1.0) * win * len;
}`;
const FULL_VS = `#version 300 es
in vec2 q; void main(){ gl_Position = vec4(q, 0.0, 1.0); }`;
// The lens takes radius r (0 to 1) to tan(ra)/tan(a). Everything is laid out flat and looked
// up through it, dots included.
const DITHER_FS = `#version 300 es
precision highp float;
uniform sampler2D uCoreT, uGlowT, uTypeT, uMaskT; uniform float uType;
uniform vec2 uRes, uView, uAt; uniform float uUnit, uCell, uR, uA, uGlow;
uniform vec4 uCalm, uMark;
uniform vec3 uPaper, uInk, uOx, uOchre;
out vec4 o;
vec2 lens(vec2 p){
  vec2 d = p - uAt; float r = length(d) / uR;
  return uAt + d * (r < 1e-4 ? uA : tan(r * uA) / r) / tan(uA);
}
float bayer(ivec2 g){
  int v = 0, x = g.x ^ g.y, y = g.y;
  for (int i = 0; i < 3; i++) v |= (((x >> i) & 1) << (5 - 2 * i)) | (((y >> i) & 1) << (4 - 2 * i));
  return (float(v) + 0.5) / 64.0;
}
vec3 ink(vec2 px){
  float c = uCell / uUnit;
  vec2 q = lens(px / uUnit);
  ivec2 g = ivec2(floor(q / c));
  vec2 m = (vec2(g) + 0.5) * c;                     // the dot's centre
  vec2 uv = vec2(m.x, uView.y - m.y) / uView;
  // Quiet the figure around the name and over the anchor, so both read.
  vec2 k = max(max(uCalm.xy - m, m - uCalm.zw), 0.0);
  float calm = mix(0.3, 1.0, smoothstep(0.0, 0.2, length(k)));
  vec2 lines = texture(uCoreT, uv).rg * mix(0.45, 1.0, calm);
  float over = mix(0.16, 1.0, smoothstep(0.6, 1.5, length((m - uMark.xy) / uMark.zw)));
  lines.g *= over; calm *= over;
  float core = lines.r;
  vec2 e = texture(uGlowT, uv).rg * uGlow;
  float body = (1.0 - exp(-0.62 * e.r)) * calm, hot = (1.0 - exp(-1.1 * e.g)) * 0.8 * calm;
  // The name's own glow.
  float type = texture(uTypeT, m / uView).r * uType;
  body = max(body, 0.8 * type); hot = max(hot, 0.75 * type * type);
  float th = bayer(g);
  // The name and the anchor are solid, not dithered, so their edges stay sharp. The
  // anchor lies under every other ink, the name over them.
  vec2 mark = smoothstep(0.35, 0.65, texture(uMaskT, q / uView).rg);
  vec3 col = mix(uPaper, uOx, mark.g);
  if (hot - 0.012 > bayer(g + ivec2(3, 6))) col = uOchre;
  if (body - 0.012 > th) col = uOx;
  if (lines.g - 0.012 > bayer(g + ivec2(5, 2))) col = mix(uOx, uInk, 0.35);
  if (core > 0.12 + 0.76 * th) col = uInk;
  col = mix(col, uInk, mark.r);
  return col;
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  // Bent dots and letters cross the pixel grid, so each pixel averages two samples.
  o = vec4((ink(px + vec2(0.25, 0.12)) + ink(px - vec2(0.25, 0.12))) * 0.5, 1.0);
}`;

function program(gl, vs, fs, names) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) };
}

// ---- Simulation ----
const smooth = (x) => { const u = Math.min(Math.max(x, 0), 1); return u * u * u * (u * (u * 6 - 15) + 10); };

function create() {
  return {
    t: 0, pair: 0, next: 1, m: 0, delta: 0.9,
    h: new Float32Array(NODES), v: new Float32Array(NODES),
    fine: new Float32Array((POINTS + 1) * 3), coarse: new Float32Array((NODES + 1) * 3),
    lens: { x: 0, y: 0 },
    // Past figures, oldest first, which the ghost is drawn from.
    past: [], since: 0, echo: new Float32Array((POINTS + 1) * 3),
  };
}

// The farthest the lens gets from a corner of the screen, as a share of the diagonal.
const REACH = 0.77;
// The lens floats on a slow Lissajous path of its own.
function drift(s, w, h) {
  s.lens.x = w * (0.5 + 0.26 * Math.sin(s.t * 0.15 + 0.6));
  s.lens.y = h * (0.44 + 0.2 * Math.sin(s.t * 0.23 + 1.1));
}

function step(s, w, h) {
  const dt = DT * TEMPO;
  s.t += dt;
  s.m += dt;
  if (s.m > HOLD + MORPH) {
    s.m = 0; s.pair = s.next;
    s.next = (s.pair + 1 + Math.floor(Math.random() * (PAIRS.length - 1))) % PAIRS.length;
  }
  s.delta += dt * (0.17 + 0.08 * Math.sin(s.t * 0.23));

  // The glow: a ring of coupled springs chasing a squared-off sine. The target turns
  // faster than they can follow, so they overshoot and ring before they settle.
  const K = 34, C = 70, D = 2 * Math.sqrt(K) * (0.62 - 0.54 * SPRING);
  const all = Math.tanh(3 * Math.sin((TAU * s.t) / 5.2));
  for (let i = 0; i < NODES; i++) {
    const a = s.h[(i + NODES - 1) % NODES], b = s.h[(i + 1) % NODES], y = s.h[i];
    const run = Math.tanh(3 * Math.sin(TAU * ((2 * i) / NODES - s.t / 3.7)));
    s.v[i] += (K * (0.45 * all + 0.55 * run - y) + C * (a + b - 2 * y) - D * s.v[i]) * dt;
  }
  for (let i = 0; i < NODES; i++) s.h[i] += s.v[i] * dt;

  s.since += dt;
  if (s.since >= SNAP) {
    s.since -= SNAP;
    trace(s, w, h);
    const old = s.past.length > LAG / SNAP + 2 ? s.past.shift() : new Float32Array(s.fine.length);
    old.set(s.fine); s.past.push(old);
  }

  drift(s, w, h);
}

// Changing a frequency outright would tear the figure open, so each axis cross-fades
// between two whole frequencies: every frame in between is still a closed curve.
function trace(s, w, h) {
  // The figure is larger than the screen, which looks out from inside it.
  const m = smooth((s.m - HOLD) / MORPH), [a0, b0] = PAIRS[s.pair], [a1, b1] = PAIRS[s.next], t = s.t;
  const ax = w * (0.6 + 0.035 * Math.sin(t * 0.37)), ay = h * (0.57 + 0.03 * Math.sin(t * 0.29 + 2));
  const tilt = 0.13 * Math.sin(t * 0.16), c = Math.cos(tilt), n = Math.sin(tilt);
  const e = 0.35 * Math.sin(t * 0.19);
  const at = (th) => {
    const x = ax * ((1 - m) * Math.sin(a0 * th + s.delta) + m * Math.sin(a1 * th + s.delta));
    const y = ay * ((1 - m) * Math.sin(b0 * th + e) + m * Math.sin(b1 * th + e));
    return [w / 2 + x * c - y * n, h * MIDDLE + x * n + y * c];
  };
  for (let i = 0; i <= POINTS; i++) {
    const th = (TAU * (i % POINTS)) / POINTS, [x, y] = at(th), [x2, y2] = at(th + 1e-3);
    const j = (i / FINE) % NODES, j0 = Math.floor(j), f = j - j0;
    const g = s.h[j0] * (1 - f) + s.h[(j0 + 1) % NODES] * f;
    // The springs also push the line a little to its side.
    const dx = x2 - x, dy = y2 - y, r = Math.hypot(dx, dy) + 1e-5, push = 0.011 * g;
    s.fine.set([x - (dy / r) * push, y + (dx / r) * push, g], i * 3);
    if (i % FINE === 0) s.coarse.set(s.fine.subarray(i * 3, i * 3 + 3), i);
  }
}

// The figure as it was `ago` seconds back, between the two nearest snapshots.
function recall(s, ago) {
  const n = s.past.length, at = Math.min(Math.max(n - 1 - (ago - s.since) / SNAP, 0), n - 1);
  const i = Math.floor(at), f = at - i, a = s.past[i], b = s.past[Math.min(i + 1, n - 1)];
  for (let k = 0; k < a.length; k++) s.echo[k] = a[k] + (b[k] - a[k]) * f;
  return s.echo;
}

// Three box blurs each way, which is close to a Gaussian.
function blur(src, w, h, r) {
  let a = src;
  const pass = (n, lines, along, across) => {
    const b = new Float32Array(a.length);
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      const at = (i) => (i < 0 || i >= n ? 0 : a[l * across + i * along]);
      for (let i = -r; i < r; i++) sum += at(i);
      for (let i = 0; i < n; i++) { sum += at(i + r); b[l * across + i * along] = sum / (2 * r + 1); sum -= at(i - r); }
    }
    a = b;
  };
  for (let i = 0; i < 3; i++) { pass(w, h, 1, w); pass(h, w, w, 1); }
  return a;
}

// ---- Page ----
// Builds the background into `container`. Throws if WebGL 2 will not start, so the
// caller can fall back to another background.
export function mount(container) {
  const canvas = document.createElement("canvas");
  canvas.className = "lissajous";
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL 2");
  const s = create();
  let pal = palette(), dpr = 1, W = 1, H = 1, unit = 1, w = 1, h = 1, name, anchor;
  // The pixel ratio steps down a level when frames run long, and never climbs back.
  const levels = [Math.min(devicePixelRatio || 1, 2), 1, 0.75].filter((d, i, a) => i === 0 || d < a[i - 1]);
  let level = 0;
  let seg, print, quad, fine, coarse, core, halo, type, mask;

  const start = () => {
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))
      throw new Error("no float targets");
    seg = program(gl, SEG_VS, SEG_FS, ["uView", "uGrow", "uCore", "uPx", "uMin", "uEcho"]);
    print = program(gl, FULL_VS, DITHER_FS, ["uCoreT", "uGlowT", "uTypeT", "uMaskT", "uType", "uRes", "uView", "uAt", "uUnit", "uCell", "uR", "uA", "uGlow", "uCalm", "uMark", "uPaper", "uInk", "uOx", "uOchre"]);
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const strip = (data) => {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      const q = gl.getAttribLocation(seg.p, "q");
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      // Consecutive points of one buffer are the two ends of each segment.
      ["a", "b"].forEach((name, i) => {
        const l = gl.getAttribLocation(seg.p, name);
        gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 12, 12 * i);
        gl.vertexAttribDivisor(l, 1);
      });
      return { vao, buf };
    };
    fine = strip(s.fine); coarse = strip(s.coarse);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const q = gl.getAttribLocation(print.p, "q");
    gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
    print.vao = vao;
    const target = () => {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]])
        gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl[v]);
      return { tex, fb, w: 0, h: 0 };
    };
    core = target(); halo = target(); type = target(); mask = target();
  };

  const fit = (T, tw, th) => {
    T.w = Math.max(1, Math.round(tw)); T.h = Math.max(1, Math.round(th));
    gl.bindTexture(gl.TEXTURE_2D, T.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, T.w, T.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("no float targets");
  };

  const resize = () => {
    const box = container.getBoundingClientRect(), old = [w, h];
    W = Math.max(box.width, 1); H = Math.max(box.height, 1);
    dpr = levels[level];
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    unit = Math.sqrt((W * H) / AREA); w = W / unit; h = H / unit;
    drift(s, w, h);
    for (const p of s.past) for (let i = 0; i < p.length; i += 3) { p[i] *= w / old[0]; p[i + 1] *= h / old[1]; }
    fit(core, W / 1.5, H / 1.5); fit(halo, W / 9, H / 9);
    letter();
  };
  // The name (red) and the anchor (green) are drawn on the dot grid: once sharp, and once
  // small and blurred, close and wide, for the glow. They hold still, so this is done only
  // when the page changes size.
  const letter = () => {
    const snap = (v) => Math.round(v / DOT) * DOT, fits = (W * 0.75) / NAME_W;
    // A letter pixel is four dots, or whole CSS pixels where that is too wide. The name
    // keeps clear of the footer, with room for the lens to push it down.
    const cell = fits >= 4 * DOT ? 4 * DOT : Math.max(1, Math.floor(fits)), nw = cell * NAME_W, nh = cell * EM;
    const foot = document.querySelector(".nav-footer")?.getBoundingClientRect().top ?? H;
    name = { x: snap((W - nw) / 2), y: snap(Math.min(foot, H) - 0.09 * H - nh), w: nw, h: nh };
    const a = Math.max(2, Math.min(2 * cell, Math.floor(H * 0.03))), aw = a * ANCHOR[0].length, ah = a * ANCHOR.length;
    anchor = { x: snap((W - aw) / 2), y: snap(H * MIDDLE - ah / 2), w: aw, h: ah };
    const paint = (tw, th) => {
      const cv = document.createElement("canvas"); cv.width = tw; cv.height = th;
      const c = cv.getContext("2d");
      c.fillRect(0, 0, tw, th);
      c.scale(tw / W, th / H);
      c.font = `${nh}px ${FACE}, serif`;
      c.fillStyle = "#f00";
      c.fillText(NAME, name.x, name.y + cell * 10);
      c.fillStyle = "#0f0";
      ANCHOR.forEach((row, y) => [...row].forEach((on, x) => {
        if (on === "#") c.fillRect(anchor.x + x * a, anchor.y + y * a, a, a);
      }));
      return c;
    };
    gl.bindTexture(gl.TEXTURE_2D, mask.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paint(canvas.width, canvas.height).canvas);
    const tw = Math.ceil(W / 4), th = Math.ceil(H / 4), px = paint(tw, th).getImageData(0, 0, tw, th).data;
    const ink = new Float32Array(tw * th), out = new Uint8Array(tw * th);
    for (let i = 0; i < ink.length; i++) ink[i] = px[i * 4] / 255;
    const near = blur(ink, tw, th, 2), far = blur(near, tw, th, 7);
    for (let i = 0; i < ink.length; i++) out[i] = 255 * Math.min(1, 0.75 * near[i] + 1.1 * far[i]);
    gl.bindTexture(gl.TEXTURE_2D, type.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, tw, th, 0, gl.RED, gl.UNSIGNED_BYTE, out);
  };

  const segments = (T, S, data, n, grow, isCore, echo = 0) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
    gl.viewport(0, 0, T.w, T.h);
    if (!echo) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindVertexArray(S.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.uniform2f(seg.u.uView, w, h); gl.uniform1f(seg.u.uGrow, grow);
    gl.uniform1i(seg.u.uCore, isCore ? 1 : 0); gl.uniform1f(seg.u.uPx, w / T.w);
    gl.uniform1f(seg.u.uEcho, echo);
    gl.uniform1f(seg.u.uMin, (0.5 * DOT) / unit);
    gl.blendEquation(isCore ? gl.MAX : gl.FUNC_ADD);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  };
  const draw = () => {
    trace(s, w, h);
    gl.useProgram(seg.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    segments(core, fine, s.fine, POINTS, 0.02, true);
    if (s.past.length) ECHOES.forEach((e, i) =>
      segments(core, fine, recall(s, (LAG * (i + 1)) / ECHOES.length), POINTS, 0.04, true, e * GHOST));
    segments(halo, coarse, s.coarse, NODES, 0.34, false);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(print.p);
    gl.bindVertexArray(print.vao);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, mask.tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, type.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, halo.tex);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, core.tex);
    const u = print.u;
    gl.uniform1i(u.uCoreT, 0); gl.uniform1i(u.uGlowT, 1); gl.uniform1i(u.uTypeT, 2); gl.uniform1i(u.uMaskT, 3);
    // It breathes with the springs, on their average.
    const breath = s.h.reduce((a, b) => a + b, 0) / NODES;
    gl.uniform1f(u.uType, TYPE_GLOW * (0.8 + 0.7 * breath));
    gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform2f(u.uView, w, h);
    gl.uniform1f(u.uUnit, unit * dpr); gl.uniform1f(u.uCell, Math.max(1, Math.round(DOT * dpr)));
    gl.uniform2f(u.uAt, s.lens.x, s.lens.y); gl.uniform1f(u.uR, REACH * Math.hypot(w, h)); gl.uniform1f(u.uA, LENS);
    gl.uniform1f(u.uGlow, GLOW);
    gl.uniform4f(u.uCalm, ...[name.x, name.y, name.x + name.w, name.y + name.h].map((v) => v / unit));
    gl.uniform4f(u.uMark, ...[anchor.x + anchor.w / 2, anchor.y + anchor.h / 2, anchor.w / 2, anchor.h / 2].map((v) => v / unit));
    gl.uniform3f(u.uPaper, ...pal.paper); gl.uniform3f(u.uInk, ...pal.ink);
    gl.uniform3f(u.uOx, ...pal.ox); gl.uniform3f(u.uOchre, ...pal.ochre);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  start();
  container.append(canvas);
  try { resize(); } catch (e) { canvas.remove(); throw e; }
  for (let i = 0; i < 720; i++) step(s, w, h);

  // Under prefers-reduced-motion it holds one frame.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0, last = null, acc = 0, lost = false, slow = [], cadence = Infinity;
  const frame = (now) => {
    const gap = last === null ? 0 : now - last;
    last = now;
    // Capped so a backgrounded tab resumes where it left off rather than jumping.
    acc += Math.min(gap / 1000, 0.1);
    while (acc >= DT) { step(s, w, h); acc -= DT; }
    // As in cells.js: the shortest frame seen is the display's own cadence, and averaging
    // half as long again over 60 frames drops the pixel ratio a level.
    if (gap > 0 && gap < 250) { slow.push(gap); cadence = Math.min(cadence, Math.max(gap, 6)); }
    if (slow.length === 60) {
      if (slow.reduce((a, b) => a + b) / 60 > 1.5 * Math.min(cadence, 34) && level < levels.length - 1) { level++; resize(); }
      slow = [];
    }
    draw();
    raf = requestAnimationFrame(frame);
  };
  const sync = () => {
    cancelAnimationFrame(raf); last = null;
    if (lost) return;
    if (still.matches) draw(); else raf = requestAnimationFrame(frame);
  };
  still.addEventListener("change", sync);
  new ResizeObserver(() => { if (!lost) { resize(); draw(); } }).observe(container);
  // Nothing in the page uses the face, so it is asked for here.
  document.fonts.load(`26px ${FACE}`, NAME).then(() => { if (!lost) { letter(); if (still.matches) draw(); } }, () => {});
  // Quarto marks the body before the new theme's sheet has applied, so the palette is read
  // again once it has.
  const repaint = () => { pal = palette(); if (still.matches && !lost) draw(); };
  new MutationObserver(() => { requestAnimationFrame(repaint); setTimeout(repaint, 300); })
    .observe(document.body, { attributes: true, attributeFilter: ["class"] });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; sync(); });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; start(); resize(); sync(); });
  sync();
}
