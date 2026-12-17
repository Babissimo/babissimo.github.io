// The cells background: a power diagram of drifting seeds that repel one
// another while their masses swell and shrink, with the visitor's pointer as
// one more seed. Holding the pointer down draws every cell in and heats the
// pointer's own until it blows.
//
// Two canvases share one simulation. The cells canvas sits under the landing
// chart and draws everything; the lines canvas sits over it and draws only the
// gaps and the light effects, clipped to the chart's box, so the name reads as
// lettered on the cells with the lines running over it.

const TAU = Math.PI * 2, PHI = (1 + Math.sqrt(5)) / 2;
// MC is the pointer's mass in the physics; MW the mass its cell is sized from.
const MAXN = 48, DT = 1 / 120, MC = 2.4, MW = 1.7;
const AMP = 0.6, TEMPO = 1, PUSH = 1, DRAG = 1.6, SIZE = 0.6, TINT = 2.5;
const LAG = 0.35, ROOM = 0.16, PULL = 1.5, CHARGE = 4, SHAKE = 1, BLAST = 1.5;
const IMPLODE = 0.14, SHARDS = 7;
// The world has the same area on every screen, 1.6 square units (a 1.6 × 1 frame),
// so the cells take the same share of a phone as of a desktop.
const AREA = 1.6, N = 24;
// Gap and corner radius in CSS px where a world unit is 625 px; they scale with it.
const GAP = 6, ROUND = 14, REF_UNIT = 625;
const rand = (a, b) => a + Math.random() * (b - a);

// Each shape runs in [-1, 1], so mass 1 + AMP·g stays positive.
const sine = (t, n) => Math.sin(n.b * t + n.c);
const sum = (t, n) => 0.6 * Math.sin(n.b * t + n.c) + 0.4 * Math.sin(PHI * n.b * t + n.c2);
const product = (t, n) => Math.sin(n.b * t + n.c) * Math.sin(n.b * 0.27 * t + n.c2);
const SHAPES = [sine, sum, product];

// Effect colours, not site palette. On paper they run dark: the cell charges to
// black, the glow is a shadow, the flash goes dark and a spent cell is
// bleached. On the dark ground they run light.
const EFFECTS = {
  light: { heat: ["#7A2A3A", "#4A1A24", "#24100F", "#0A0807"], glow: "#2A1418", flash: "#14100E", ash: "#FFFFFF" },
  dark:  { heat: ["#D2503A", "#F08A3C", "#FFD36A", "#FFFFFF"], glow: "#F08A3C", flash: "#FFF6E0", ash: "#080706" },
};
const HEAT_AT = [0, 0.3, 0.55, 0.78, 1];

const rgb = (h) => {
  const v = h.trim().replace(/^#/, "");
  const x = v.length === 3 ? [...v].map((c) => c + c).join("") : v;
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
};
const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);
const heatColour = (h, cool, ramp) => {
  const stops = [cool, ...ramp];
  let i = 1;
  while (i < HEAT_AT.length - 1 && h > HEAT_AT[i]) i++;
  const s = (h - HEAT_AT[i - 1]) / (HEAT_AT[i] - HEAT_AT[i - 1]);
  return mix(stops[i - 1], stops[i], Math.min(Math.max(s, 0), 1));
};

// The site's palette comes from the stylesheet of whichever theme is active.
function readPalette() {
  const css = getComputedStyle(document.body), v = (k) => rgb(css.getPropertyValue(k));
  const fx = EFFECTS[document.body.classList.contains("quarto-dark") ? "dark" : "light"];
  return {
    paper: v("--paper"), ox: v("--oxblood"),
    // Ink and ochre, two shades each.
    tints: [v("--ink"), v("--buoy-ochre")],
    heat: fx.heat.map(rgb), glow: rgb(fx.glow), flash: rgb(fx.flash), ash: rgb(fx.ash),
  };
}
const shadeOf = (n) => 0.07 + 0.10 * Math.floor(n.shade * 2);

// ---- WebGL 2 ----
const VS = `#version 300 es
in vec2 v; void main(){ gl_Position = vec4(v, 0.0, 1.0); }`;
// Power diagram: the nearest seed minimises |p − x|² − w. The signed distance from p to the
// edge it shares with seed j is (pd_j − pd_i) / (2|x_j − x_i|), and a smooth minimum over
// those distances rounds the corners of the inset cell. With uLines set, only what lies over
// the name is drawn (gaps, glow, shockwave, flash), premultiplied over transparency; the cells
// canvas leaves those effects out of the same box, uSkip, so they are never laid on twice.
const FS = `#version 300 es
precision highp float;
uniform vec4 uN[${MAXN}];
uniform vec3 uC[${MAXN}];
uniform int uCount;
uniform vec2 uRes;
uniform vec3 uGap;
uniform float uHalf, uK, uGlow, uGlowR;
uniform vec3 uHot;
uniform vec2 uCur, uBoom;
uniform vec3 uWave, uFlashCol;
uniform float uFlash;
uniform bool uLines;
uniform vec4 uSkip;
out vec4 o;
vec4 over(vec4 under, vec3 c, float a) { return vec4(c * a + under.rgb * (1.0 - a), a + under.a * (1.0 - a)); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float best = 1e20; int bi = 0;
  for (int i = 0; i < ${MAXN}; i++) {
    if (i >= uCount) break;
    vec2 d = p - uN[i].xy; float pd = dot(d, d) - uN[i].z;
    if (pd < best) { best = pd; bi = i; }
  }
  vec2 xi = uN[bi].xy;
  float e = 1e5;
  for (int j = 0; j < ${MAXN}; j++) {
    if (j >= uCount) break;
    if (j == bi) continue;
    vec2 d = p - uN[j].xy; float pd = dot(d, d) - uN[j].z;
    float dj = (pd - best) / (2.0 * max(length(uN[j].xy - xi), 1e-3));
    float h = max(uK - abs(e - dj), 0.0) / max(uK, 1e-4);
    e = min(e, dj) - h * h * uK * 0.25;
  }
  float gap = 1.0 - smoothstep(uHalf - 0.75, uHalf + 0.75, e);
  vec4 col = uLines ? vec4(uGap * gap, gap) : vec4(mix(uC[bi], uGap, gap), 1.0);
  if (all(greaterThanEqual(p, uSkip.xy)) && all(lessThan(p, uSkip.zw))) { o = col; return; }
  if (bi != 0) col = over(col, uHot, uGlow * exp(-length(p - uCur) / uGlowR));
  // Shockwave: a Gaussian ring of radius uWave.x and width uWave.y, at strength uWave.z.
  float q = (length(p - uBoom) - uWave.x) / max(uWave.y, 1.0);
  col = over(col, uFlashCol, uWave.z * exp(-q * q));
  o = over(col, uFlashCol, uFlash);
}`;

const UNIFORMS = ["uN", "uC", "uCount", "uRes", "uGap", "uHalf", "uK", "uGlow", "uGlowR", "uHot", "uCur", "uBoom", "uWave", "uFlashCol", "uFlash", "uLines", "uSkip"];

function makeGL(canvas, lines) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: lines, powerPreference: "low-power" });
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "v");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(u.uLines, lines ? 1 : 0);
  if (lines) gl.enable(gl.SCISSOR_TEST);
  return { gl, u, canvas };
}

// ---- Simulation ----
// Critically damped spring on one value: velocity stays continuous, so a jump in the
// target eases in as well as out.
function spring(o, k, vk, target, tau, dt) {
  const w = 2 / tau, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = o[k] - target, tmp = (o[vk] + w * ch) * dt;
  o[vk] = (o[vk] - w * tmp) * e;
  o[k] = target + (ch + tmp) * e;
}

// The world is s.w × s.h units, in the viewport's proportions.
function seed(s) {
  s.t = rand(0, 100); s.acc = 0;
  s.nodes = Array.from({ length: N }, () => ({
    x: rand(0.08, s.w - 0.08), y: rand(0.08, s.h - 0.08), vx: 0, vy: 0, m: 1,
    b: TAU / rand(6, 16), c: rand(0, TAU), c2: rand(0, TAU), shape: SHAPES[Math.floor(rand(0, 3))],
    hue: Math.floor(rand(0, 2)), shade: Math.random(),
  }));
  s.cur = { x: s.w / 2, y: s.h / 2, vx: 0, vy: 0, tx: s.w / 2, ty: s.h / 2, u: 0, vu: 0, jx: 0, jy: 0 };
  s.held = false; s.spent = false; s.heat = 0; s.rt = 0;
  s.imp = null; s.boomT = null; s.boom = { x: 0, y: 0 }; s.ash = 0; s.shards = [];
  for (let i = 0; i < 360; i++) step(s, DT);
}

function explode(s) {
  const c = s.cur, ox = c.x + c.jx, oy = c.y + c.jy;
  s.boomT = 0; s.boom = { x: ox, y: oy }; s.heat = 0; s.ash = 1;
  for (const n of s.nodes) {
    // Outward kick, strongest close in but felt across the whole frame.
    const dx = n.x - ox, dy = n.y - oy, r = Math.hypot(dx, dy) + 1e-3;
    const k = 2.2 * BLAST * (0.35 + 0.65 * Math.exp(-r / 0.35));
    n.vx += (dx / r) * k; n.vy += (dy / r) * k;
  }
  s.shards = Array.from({ length: SHARDS }, (_, i) => {
    const a = (TAU * (i + rand(-0.3, 0.3))) / SHARDS, v = rand(1.2, 2.6) * BLAST;
    return { x: ox, y: oy, vx: v * Math.cos(a), vy: v * Math.sin(a), t: 0, life: rand(0.9, 1.6) };
  });
}

function step(s, dt) {
  const ns = s.nodes, c = s.cur, W = s.w, Hw = s.h;
  s.t += dt * TEMPO;
  for (const n of ns) n.m = 1 + AMP * n.shape(s.t, n);
  spring(c, "x", "vx", c.tx, LAG, dt);
  spring(c, "y", "vy", c.ty, LAG, dt);
  // A hold charges for CHARGE seconds, implodes and blows; it cannot charge again until
  // the pointer is released. u eases between 0 (repelling) and 1 (attracting).
  const charging = s.held && !s.spent;
  if (charging) {
    s.heat = Math.min(1, s.heat + dt / CHARGE);
    if (s.heat >= 1) { s.spent = true; s.imp = 0; }
  } else if (s.imp !== null) {
    s.imp += dt;
    if (s.imp >= IMPLODE) { s.imp = null; explode(s); }
  } else s.heat = Math.max(0, s.heat - dt / 1.5);
  spring(c, "u", "vu", charging || s.imp !== null ? 1 : 0, 0.25, dt);
  if (s.boomT !== null) { s.boomT += dt; if (s.boomT > 3) s.boomT = null; }
  s.ash = Math.max(0, s.ash - dt / 2.5);
  // Shards fly ballistically with heavy drag and bounce off the frame; they push nobody.
  s.shards = s.shards.filter((sh) => (sh.t += dt) < sh.life);
  for (const sh of s.shards) {
    const d = Math.exp(-2.4 * dt);
    sh.vx *= d; sh.vy *= d; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
    if (sh.x < 0 || sh.x > W) { sh.vx = -sh.vx; sh.x = Math.min(Math.max(sh.x, 0), W); }
    if (sh.y < 0 || sh.y > Hw) { sh.vy = -sh.vy; sh.y = Math.min(Math.max(sh.y, 0), Hw); }
  }
  // The shake grows as heat², from two incommensurate tremors plus a little grit.
  s.rt += dt;
  const J = 0.03 * SHAKE * (s.imp !== null ? 1.6 : s.heat * s.heat), rt = s.rt;
  c.jx = J * (0.5 * Math.sin(53 * rt) + 0.3 * Math.sin(87 * rt + 1.7) + 0.4 * (Math.random() - 0.5));
  c.jy = J * (0.5 * Math.sin(61 * rt + 0.4) + 0.3 * Math.sin(79 * rt + 2.9) + 0.4 * (Math.random() - 0.5));
  const cx = c.x + c.jx, cy = c.y + c.jy;
  const u = Math.min(Math.max(c.u, 0), 1);
  // The pull has the same strength at any distance, so every seed on screen feels it.
  // The core equals it at the room's edge and rises as r⁻⁶ inside, keeping the pointer's cell open.
  const K = 1.5 * PULL, Kc = Math.max(1.5, K);
  const G = 0.006 * PUSH, Gw = 0.3 * G, eps2 = 0.0016, damp = Math.exp(-DRAG * dt);
  // Seeds may move faster while pulled, so the gather reads as one gesture, and faster
  // still just after a blast, which decays over about half a second.
  const blast = s.boomT === null ? 0 : Math.exp(-s.boomT / 0.5);
  const vmax = 0.3 + 1.2 * u + 3.5 * BLAST * blast;
  const wall = (d) => Gw / Math.max(d, 0.01) ** 2;
  for (let i = 0; i < ns.length; i++) {
    const a = ns[i];
    let ax = 0, ay = 0;
    const push = (x, y, m) => {
      const dx = a.x - x, dy = a.y - y, r2 = dx * dx + dy * dy + eps2, f = (G * m) / (r2 * Math.sqrt(r2));
      ax += dx * f; ay += dy * f;
    };
    for (let j = 0; j < ns.length; j++) if (j !== i) push(ns[j].x, ns[j].y, ns[j].m);
    push(cx, cy, MC * (1 - u));
    const dx = a.x - cx, dy = a.y - cy, r = Math.sqrt(dx * dx + dy * dy + eps2);
    const f = (Kc * (ROOM / r) ** 6 - u * K) / r;
    ax += dx * f; ay += dy * f;
    // Walls repel like a row of seeds, so nobody piles up against the frame.
    ax += wall(a.x) - wall(W - a.x);
    ay += wall(a.y) - wall(Hw - a.y);
    a.vx = (a.vx + ax * dt) * damp;
    a.vy = (a.vy + ay * dt) * damp;
    // Soft speed limit: tanh eases into the cap rather than clipping at it.
    const sp = Math.hypot(a.vx, a.vy);
    if (sp > 1e-9) { const k = (vmax * Math.tanh(sp / vmax)) / sp; a.vx *= k; a.vy *= k; }
    a.x = Math.min(Math.max(a.x + a.vx * dt, 0.004), W - 0.004);
    a.y = Math.min(Math.max(a.y + a.vy * dt, 0.004), Hw - 0.004);
  }
}

// ---- Drawing ----
// Fills the uniform arrays once per frame; both canvases draw from them. H is device
// pixels per world unit.
const nodes = new Float32Array(MAXN * 4), cols = new Float32Array(MAXN * 3);
function frameData(s, pal, H) {
  const ws = (SIZE * AREA) / (s.nodes.length + 1);
  const put = (i, x, y, w, col) => { nodes.set([x * H, y * H, w * H * H, 0], i * 4); cols.set(col, i * 3); };
  const pull = Math.min(Math.max(s.cur.u, 0), 1), h = s.heat;
  // After a blast the cell is burnt out, and recovers its colour over a few seconds.
  const cool = mix(mix(pal.paper, pal.ox, Math.min((0.28 + 0.22 * pull) * TINT, 0.9)), pal.ash, 0.85 * s.ash);
  const cx = s.cur.x + s.cur.jx, cy = s.cur.y + s.cur.jy;
  // Outweighing the heaviest seed by ROOM²/2 keeps the pointer's cell from closing up,
  // and it swells a little as it heats.
  let wCur = Math.max(ws * (MW - 1), ws * AMP + 0.5 * ROOM * ROOM) + 0.6 * h * ROOM * ROOM;
  // Imploding, the cell's weight falls through zero, so it shrinks to a point.
  if (s.imp !== null) { const k = Math.min(s.imp / IMPLODE, 1) ** 2; wCur += (-0.03 - wCur) * k; }
  wCur -= 0.03 * s.ash;
  put(0, cx, cy, wCur, heatColour(s.imp !== null ? 1 : h, cool, pal.heat));
  s.nodes.forEach((n, i) => put(i + 1, n.x, n.y, ws * (n.m - 1), mix(pal.paper, pal.tints[n.hue], Math.min(shadeOf(n) * TINT, 0.9))));
  // Shards start at full heat, run back down the ramp, and their weight sinks until the cell vanishes.
  const base = s.nodes.length + 1;
  s.shards.forEach((sh, i) => {
    const k = sh.t / sh.life;
    put(base + i, sh.x, sh.y, 0.4 * ROOM * ROOM - 0.12 * k ** 1.3, heatColour(Math.max(0, 1 - 1.4 * k), cool, pal.heat));
  });
  const bt = s.boomT ?? 9, imp = s.imp === null ? 0 : s.imp / IMPLODE;
  return {
    nodes, cols, count: base + s.shards.length, cx, cy, h, bt,
    flash: Math.max(0.25 * imp * imp, 0.9 * Math.exp(-bt / 0.11)),
  };
}

// For the lines canvas, `clip` is where it draws; for the cells canvas, where it leaves the
// effects to the lines canvas. Both are in CSS px.
function render(r, s, pal, f, dpr, H, clip, lines) {
  const { gl, u, canvas } = r;
  const x0 = clip ? Math.max(0, Math.floor(clip.left * dpr)) : 0, x1 = clip ? Math.ceil((clip.left + clip.width) * dpr) : 0;
  const y0 = clip ? Math.max(0, Math.floor((clip.bottom - clip.height) * dpr)) : 0, y1 = clip ? Math.ceil(clip.bottom * dpr) : 0;
  if (lines) {
    gl.clearColor(0, 0, 0, 0);
    gl.scissor(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // The scissor box is in GL's bottom-up pixels.
    gl.scissor(x0, canvas.height - y1, x1 - x0, y1 - y0);
  }
  gl.uniform4f(u.uSkip, ...(lines ? [0, 0, 0, 0] : [x0, y0, x1, y1]));
  const k = Math.min(Math.max(H / dpr / REF_UNIT, 0.75), 1.5) * dpr;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform4fv(u.uN, f.nodes);
  gl.uniform3fv(u.uC, f.cols);
  gl.uniform1i(u.uCount, f.count);
  gl.uniform2f(u.uRes, canvas.width, canvas.height);
  gl.uniform3f(u.uGap, ...pal.paper);
  gl.uniform1f(u.uHalf, (GAP * k) / 2);
  gl.uniform1f(u.uK, ROUND * k);
  gl.uniform1f(u.uGlow, 0.55 * f.h ** 1.5);
  gl.uniform1f(u.uGlowR, ROOM * H * (0.6 + 1.4 * f.h));
  gl.uniform3f(u.uHot, ...pal.glow);
  gl.uniform2f(u.uCur, f.cx * H, f.cy * H);
  gl.uniform2f(u.uBoom, s.boom.x * H, s.boom.y * H);
  gl.uniform3f(u.uWave, 2.4 * f.bt * H, (0.03 + 0.08 * f.bt) * H, 0.85 * Math.max(0, 1 - f.bt / 0.9) ** 2);
  gl.uniform3f(u.uFlashCol, ...pal.flash);
  gl.uniform1f(u.uFlash, f.flash);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ---- Page ----
// Builds the background into `container`. Throws if WebGL 2 will not start, so
// the caller can fall back to another background.
export function mount(container) {
  const below = document.createElement("canvas");
  below.className = "cells";
  const cells = makeGL(below, false);
  if (!cells) throw new Error("WebGL 2 is unavailable");
  container.append(below);

  // The lines are a nicety; without a second context the name simply sits on top.
  const above = document.createElement("canvas");
  above.className = "cells-lines";
  above.setAttribute("aria-hidden", "true");
  let lines = null;
  try { lines = makeGL(above, true); } catch { lines = null; }

  const chart = document.querySelector("h1.chart-mark");
  const dims = () => { const L = Math.sqrt((window.innerWidth * window.innerHeight) / AREA); return [window.innerWidth / L, window.innerHeight / L]; };
  const s = {};
  [s.w, s.h] = dims();
  let pal = readPalette();
  // Pixel ratio steps down a level when frames run long, and never climbs back.
  const levels = [1.5, 1, 0.75].filter((d) => d <= Math.max(devicePixelRatio || 1, 0.75));
  let level = 0, dpr = levels[0], clip = null;

  const size = () => {
    const [w, h] = dims();
    if (s.nodes) {
      // A resize stretches the world to the new proportions rather than reseeding it.
      const kx = w / s.w, ky = h / s.h;
      for (const o of [...s.nodes, s.cur, ...s.shards, s.boom]) { o.x *= kx; o.y *= ky; }
      s.cur.tx *= kx; s.cur.ty *= ky;
    }
    s.w = w; s.h = h;
    for (const r of [cells, lines]) {
      if (!r) continue;
      r.canvas.width = Math.round(window.innerWidth * dpr);
      r.canvas.height = Math.round(window.innerHeight * dpr);
    }
    measure();
  };
  // The name and anchor swell a little beyond the chart's box, so the clip is padded.
  const measure = () => {
    if (!chart) return;
    const b = chart.getBoundingClientRect(), pad = 0.06 * b.width;
    clip = { left: b.left - pad, width: b.width + 2 * pad, bottom: b.bottom + pad, height: b.height + 2 * pad };
  };

  const draw = () => {
    const H = cells.canvas.height / s.h, f = frameData(s, pal, H);
    const over = lines && clip;
    render(cells, s, pal, f, dpr, H, over ? clip : null, false);
    if (over) render(lines, s, pal, f, dpr, H, clip, true);
  };

  seed(s);
  size();
  // Added only once everything above has started, so a failed start leaves nothing behind.
  if (lines) document.body.append(above);

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0, last = null, slow = [], acc = 0, frames = 0, cadence = Infinity;

  const frame = (now) => {
    const gap = last === null ? 0 : now - last;
    last = now;
    // Capped so a backgrounded tab resumes where it left off rather than jumping.
    const dt = Math.min(gap / 1000, 0.1);
    acc += dt;
    while (acc >= DT) { step(s, DT); acc -= DT; }
    if (++frames % 30 === 0) pal = readPalette();
    draw();
    // Screen shake: random jolts that die away over about a quarter of a second. The slight
    // zoom keeps the canvas edges out of sight while it moves.
    const jolt = s.boomT !== null ? 9 * BLAST * Math.exp(-s.boomT / 0.22) : 0;
    const shake = jolt > 0.2
      ? `translate(${((Math.random() - 0.5) * 2 * jolt).toFixed(1)}px, ${((Math.random() - 0.5) * 2 * jolt).toFixed(1)}px) scale(${(1 + Math.min(jolt, 12) / 200).toFixed(3)})`
      : "";
    below.style.transform = above.style.transform = shake;
    // The shortest frame seen is the display's own cadence (a phone saving power may hold
    // it at 30 Hz). Averaging half as long again over 60 frames drops the pixel ratio a
    // level. Gaps over 100 ms are a paused tab, not a slow one.
    if (gap > 0 && gap < 100) { slow.push(gap); cadence = Math.min(cadence, Math.max(gap, 6)); }
    if (slow.length === 60) {
      if (slow.reduce((a, b) => a + b) / 60 > 1.5 * cadence && level < levels.length - 1) { dpr = levels[++level]; size(); }
      slow = [];
    }
    raf = requestAnimationFrame(frame);
  };

  const sync = () => {
    cancelAnimationFrame(raf);
    last = null;
    if (still.matches) { s.held = false; draw(); return; }
    raf = requestAnimationFrame(frame);
  };

  // ---- Pointer ----
  const aim = (e) => { const k = s.h / window.innerHeight; s.cur.tx = e.clientX * k; s.cur.ty = e.clientY * k; };
  const release = () => { s.held = false; s.spent = false; };
  window.addEventListener("pointermove", (e) => {
    if (still.matches) return;
    if (e.pointerType === "mouse" || s.held) aim(e);
  });
  window.addEventListener("pointerdown", (e) => {
    if (still.matches || e.button !== 0) return;
    aim(e);
    // Presses on the page's controls are theirs.
    if (e.target.closest("a, button, input, select, textarea, .navbar, .nav-footer")) return;
    s.held = true; s.spent = false;
  });
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  // With no mouse on the page the pointer's cell drifts back to the centre.
  document.documentElement.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    release();
    s.cur.tx = s.w / 2; s.cur.ty = s.h / 2;
  });
  // A long press on a phone would otherwise open a menu mid-charge.
  window.addEventListener("contextmenu", (e) => { if (s.held) e.preventDefault(); });

  window.addEventListener("resize", () => { size(); if (still.matches) draw(); });
  window.addEventListener("scroll", measure, { passive: true });
  if (chart) new ResizeObserver(measure).observe(chart);
  // Quarto switches theme by swapping stylesheets and the body's class.
  // Quarto marks the body before the new sheet has applied, so the palette is read
  // again once it has; a running loop also rereads it every half second.
  const repaint = () => { pal = readPalette(); if (still.matches) draw(); };
  new MutationObserver(() => { requestAnimationFrame(repaint); setTimeout(repaint, 300); })
    .observe(document.body, { attributes: true, attributeFilter: ["class"] });
  still.addEventListener("change", sync);
  sync();
}
