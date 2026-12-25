// Fleets, as this look draws it: the real rules, the recorded scenes, and a
// battle lit by one star. WebGL2 throughout; everything on screen is drawn by
// the shaders beside this file.

import { TICK, WIDTH, HEIGHT } from '../../game/rules/index.js';
import { SCENES } from '../../game/scenes.js';
import { createProgram, createLayer, createTarget, makeNoise, makeTextAtlas } from './gl.js';
import * as W from './world.js';
import * as F from './fleet.js';
import { createPlay, TRAIL_N, TRAIL_TICKS } from './play.js';

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');
const stepMode = params.get('step') === '1';
if (sceneName !== null && !SCENES[sceneName]) throw new Error(`No scene '${sceneName}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const name = sceneName ?? 'opening';

// Where each scene is filmed, if scenes.json cannot be read (a phone opening
// this page from somewhere else).
const LISTED = {
  'wide-battle': [16, 5640], 'planet-close': [16, 5200], 'planet-taken': [16, 7735], chain: [16, 8990],
  'last-planet': [16, 9250], ships: [16, 8834], crowd: [16, 150], opening: [1, 0], battle: [1, 590],
  capture: [1, 667], start: [1, 0], shield: [1, 400],
};

const canvas = document.getElementById('map');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: stepMode, powerPreference: 'high-performance' });
if (!gl) throw new Error('This look needs WebGL2.');
const hdr = !!gl.getExtension('EXT_color_buffer_float');

// ---- the palette ---------------------------------------------------------------
const BLUE = [0.24, 0.62, 1.0], RED = [1.0, 0.30, 0.10], GREY = [0.70, 0.74, 0.80];
const SIDE = { blue: BLUE, red: RED, neutral: GREY };
const IDX = { blue: 0, red: 1, neutral: 2 };
const INK = { blue: [0.60, 0.88, 1.0], red: [1.0, 0.62, 0.30], neutral: [0.80, 0.82, 0.86] };
const WHITE = [1.0, 1.0, 1.0];
const SUN = [640, -34, 220];          // where the light comes from (x, y, height)
const SHIP_LIGHT = 420;               // the ships take it a little higher, so their decks stay readable
const PAL = new Float32Array([...BLUE, ...RED, ...GREY]);

// ---- programs, buffers, textures: all made now, before anything is shown -------
const P = {
  sky: createProgram(gl, W.VS_FULL, W.FS_SKY, 'sky'),
  planet: createProgram(gl, W.VS_PLANET, W.FS_PLANET, 'planet'),
  down: createProgram(gl, W.VS_FULL, W.FS_DOWN, 'down'),
  down4: createProgram(gl, W.VS_FULL, W.FS_DOWN4, 'down4'),
  copy: createProgram(gl, W.VS_FULL, W.FS_COPY, 'copy'),
  up: createProgram(gl, W.VS_FULL, W.FS_UP, 'up'),
  final: createProgram(gl, W.VS_FULL, W.FS_FINAL, 'final'),
  ship: createProgram(gl, F.VS_SHIP, F.FS_SHIP, 'ship'),
  trail: createProgram(gl, F.VS_TRAIL, F.FS_TRAIL, 'trail'),
  streak: createProgram(gl, F.VS_STREAK, F.FS_STREAK, 'streak'),
  glow: createProgram(gl, F.VS_GLOW, F.FS_GLOW, 'glow'),
  boom: createProgram(gl, F.VS_BOOM, F.FS_BOOM, 'boom'),
  ring: createProgram(gl, F.VS_RING, F.FS_RING, 'ring'),
  text: createProgram(gl, F.VS_TEXT, F.FS_TEXT, 'text'),
};
const L = {
  ship: createLayer(gl, [4, 4, 2], 800),
  streak: createLayer(gl, [4, 4, 2], 4000),
  glow: createLayer(gl, [4, 4, 2], 1500),
  plate: createLayer(gl, [4, 4, 2], 200),
  boom: createLayer(gl, [4, 2], 400),
  ring: createLayer(gl, [4, 4, 2], 200),
  text: createLayer(gl, [4, 4, 4], 1500),
};
const emptyVao = gl.createVertexArray();
const quadVao = gl.createVertexArray();
gl.bindVertexArray(quadVao);
gl.bindBuffer(gl.ARRAY_BUFFER, null);
{
  const q = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, q);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}
gl.bindVertexArray(null);

// engine trails: ribbons of TRAIL_N points, two to a ship
const RIBBONS = 1100;
const trail = {
  data: new Float32Array(RIBBONS * TRAIL_N * 2 * 5),
  vao: gl.createVertexArray(),
  buf: gl.createBuffer(),
};
gl.bindVertexArray(trail.vao);
gl.bindBuffer(gl.ARRAY_BUFFER, trail.buf);
gl.bufferData(gl.ARRAY_BUFFER, trail.data.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
{
  const idx = new Uint16Array(RIBBONS * (TRAIL_N - 1) * 6);
  let o = 0;
  for (let r = 0; r < RIBBONS; r++) {
    for (let i = 0; i < TRAIL_N - 1; i++) {
      const v = (r * TRAIL_N + i) * 2;
      idx[o++] = v; idx[o++] = v + 1; idx[o++] = v + 2; idx[o++] = v + 1; idx[o++] = v + 3; idx[o++] = v + 2;
    }
  }
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
}
gl.bindVertexArray(null);

const noiseTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, noiseTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeNoise(512));
gl.generateMipmap(gl.TEXTURE_2D);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
const atlas = makeTextAtlas(gl);

// ---- what each world is made of ------------------------------------------------
// kind (0 rock, 1 living, 2 gas, 3 molten), three surface colours, air, cloud, spin
const STYLES = [
  { kind: 1, a: [0.015, 0.085, 0.300], b: [0.10, 0.30, 0.16], c: [0.50, 0.44, 0.36], air: [0.30, 0.62, 1.0], cloud: 0.48, spin: 0.004 },
  { kind: 0, a: [0.42, 0.52, 0.62], b: [0.80, 0.88, 0.95], c: [0.25, 0.45, 0.62], air: [0.55, 0.78, 0.95], cloud: 0, spin: 0.003 },
  { kind: 1, a: [0.020, 0.150, 0.200], b: [0.20, 0.42, 0.12], c: [0.75, 0.62, 0.30], air: [0.35, 0.85, 0.65], cloud: 0.50, spin: 0.005 },
  { kind: 0, a: [0.22, 0.19, 0.18], b: [0.50, 0.44, 0.40], c: [0.12, 0.10, 0.10], air: [0.65, 0.62, 0.60], cloud: 0, spin: 0.002 },
  { kind: 3, a: [0.160, 0.060, 0.045], b: [0.62, 0.26, 0.13], c: [1.00, 0.42, 0.08], air: [1.0, 0.45, 0.22], cloud: 0, spin: 0.004 },
  { kind: 0, a: [0.40, 0.50, 0.66], b: [0.84, 0.90, 0.96], c: [0.20, 0.40, 0.70], air: [0.55, 0.78, 0.95], cloud: 0, spin: 0.0035 },
  { kind: 1, a: [0.180, 0.070, 0.030], b: [0.62, 0.36, 0.14], c: [0.42, 0.20, 0.10], air: [0.95, 0.72, 0.40], cloud: 0.38, spin: 0.0045 },
  { kind: 0, a: [0.26, 0.20, 0.22], b: [0.56, 0.46, 0.44], c: [0.10, 0.08, 0.10], air: [0.70, 0.62, 0.66], cloud: 0, spin: 0.0025 },
  { kind: 2, a: [0.92, 0.74, 0.46], b: [0.30, 0.34, 0.58], c: [0.80, 0.38, 0.30], air: [0.85, 0.72, 0.95], cloud: 0, spin: 0.006 },
];
const styleOf = (id) => STYLES[id % STYLES.length];

// ---- the camera: what part of the 1280x720 map fills the canvas ----------------
const cam = { x: WIDTH / 2, y: HEIGHT / 2, w: WIDTH / 2, h: HEIGHT / 2, whole: true };
const lookParam = params.get('look');
if (lookParam) {
  const [x, y, w] = lookParam.split(',').map(Number);
  if ([x, y, w].every(Number.isFinite) && w > 0) { cam.x = x + w / 2; cam.y = y + (w * 9) / 32; cam.w = w / 2; cam.h = (w * 9) / 32; cam.whole = false; }
}

let targets = null;
let quality = 1;          // size of the drawn picture beside the canvas; lowered if frames come late
let skyDirty = true;      // the sky does not change from frame to frame: it is drawn once per view
function allocate() {
  if (targets) {
    gl.deleteTexture(targets.scene.tex); gl.deleteFramebuffer(targets.scene.fbo);
    gl.deleteTexture(targets.sky.tex); gl.deleteFramebuffer(targets.sky.fbo);
    for (const t of targets.bloom) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); }
  }
  const w = Math.max(1, Math.round(canvas.width * quality)), h = Math.max(1, Math.round(canvas.height * quality));
  targets = {
    scene: createTarget(gl, w, h, hdr),
    sky: createTarget(gl, w, h, hdr),
    bloom: [2, 4, 8, 16].map((d) => createTarget(gl, Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)), hdr)),
  };
  skyDirty = true;
}
function fit() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(rect.width * dpr)), h = Math.max(1, Math.round(rect.height * dpr));
  if (!targets || canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; allocate(); }
}

let play;
window.__look = { gl, targets: () => targets, L, cam, canvas, atlas, get play() { return play; }, off: {} };   // for the probe
// ---- gathering one frame -------------------------------------------------------
const fr = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const counts = [];
const totals = { blue: [0, 0], red: [0, 0] };

function use(prog) {
  gl.useProgram(prog.p);
  if (prog.u.u_cam) gl.uniform4f(prog.u.u_cam, cam.x, cam.y, cam.w, cam.h);
  if (prog.u.u_tick) gl.uniform1f(prog.u.u_tick, play.now);
  if (prog.u.u_px) gl.uniform1f(prog.u.u_px, (cam.w * 2) / (targets ? targets.scene.w : canvas.width));
  if (prog.u.u_noise) gl.uniform1i(prog.u.u_noise, 0);
}

function push(layer, a, b, c) {
  if (layer.count >= layer.max) return;
  const o = layer.count++ * layer.stride, d = layer.data;
  if (a) { d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = a[3]; }
  if (b) { d[o + 4] = b[0]; d[o + 5] = b[1]; d[o + 6] = b[2]; d[o + 7] = b[3]; }
  if (c) { d[o + 8] = c[0]; d[o + 9] = c[1]; }
  else if (layer.stride > 8) { d[o + 8] = 0; d[o + 9] = 0; }
}
function glow(x, y, r, col, k, soft = 0.4) {
  if (L.glow.count >= L.glow.max) return;
  const o = L.glow.count++ * L.glow.stride, d = L.glow.data;
  d[o] = x; d[o + 1] = y; d[o + 2] = r; d[o + 3] = r; d[o + 4] = col[0] * k; d[o + 5] = col[1] * k; d[o + 6] = col[2] * k; d[o + 7] = 1; d[o + 8] = soft; d[o + 9] = -1;
}
function streak(x0, y0, x1, y1, col, k, width, kind) { push(L.streak, [x0, y0, x1, y1], [col[0], col[1], col[2], k], [width, kind]); }
function ring(x, y, r, w, col, k, seed = 0, tail = 0.3) { push(L.ring, [x, y, r, w], [col[0], col[1], col[2], k], [seed, tail]); }
function plate(x, y, hw, hh, col, alpha, border = 1, corner = 3) { push(L.plate, [x, y, hw, hh], [col[0], col[1], col[2], alpha], [border, corner]); }

function text(str, x, y, size, col, align = 0, alpha = 1) {
  const k = size / atlas.px, pad = 9;
  let w = 0;
  for (const ch of str) w += (atlas.glyphs[ch] ?? atlas.glyphs[' ']).adv * k;
  let cx = x - w * (0.5 + align * 0.5) - pad * k;
  const top = y - (atlas.ascent * 0.5 + pad) * k;
  for (const ch of str) {
    const g = atlas.glyphs[ch] ?? atlas.glyphs[' '];
    if (ch !== ' ' && L.text.count < L.text.max) {
      const o = L.text.count++ * L.text.stride, d = L.text.data;
      d[o] = cx; d[o + 1] = top; d[o + 2] = g.w * k; d[o + 3] = g.h * k;
      d[o + 4] = (g.x - pad) / atlas.W; d[o + 5] = (g.y - pad) / atlas.H; d[o + 6] = (g.x - pad + g.w) / atlas.W; d[o + 7] = (g.y - pad + g.h) / atlas.H;
      d[o + 8] = col[0]; d[o + 9] = col[1]; d[o + 10] = col[2]; d[o + 11] = alpha;
    }
    cx += g.adv * k;
  }
}

const tpts = new Float32Array(TRAIL_N * 3), thead = new Float32Array(4);
let ribbons = 0;
function ribbon(pts, kind, width) {
  if (ribbons >= RIBBONS) return;
  const d = trail.data, base = ribbons * TRAIL_N * 2;
  const k = kind === 0 ? 0 : kind === 1 ? 1 : 2;
  for (let i = 0; i < TRAIL_N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(TRAIL_N - 1, i + 1);
    let dx = pts[b * 3] - pts[a * 3], dy = pts[b * 3 + 1] - pts[a * 3 + 1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
    const t = pts[i * 3 + 2], w = t >= 1 ? 0 : width * (0.3 + 0.7 * (1 - t));
    const x = pts[i * 3], y = pts[i * 3 + 1];
    let o = (base + i * 2) * 5;
    d[o] = x - dy * w; d[o + 1] = y + dx * w; d[o + 2] = t; d[o + 3] = -1; d[o + 4] = k;
    o += 5;
    d[o] = x + dy * w; d[o + 1] = y - dx * w; d[o + 2] = t; d[o + 3] = 1; d[o + 4] = k;
  }
  ribbons++;
}

function assemble() {
  const { state, now, recs, fx, marks } = play;
  for (const l of Object.values(L)) l.count = 0;
  ribbons = 0;
  const np = state.planets.length;
  for (let i = 0; i < np; i++) counts[i] = { blue: 0, red: 0, neutral: 0 };
  totals.blue[0] = totals.blue[1] = totals.red[0] = totals.red[1] = 0;
  for (const p of state.planets) if (totals[p.owner]) totals[p.owner][0]++;

  // ships and their trails
  const sd = L.ship.data;
  for (const s of state.ships) {
    const r = recs.get(s.id);
    if (totals[s.side]) totals[s.side][1]++;
    if (s.planet !== null) counts[s.planet][s.side]++;
    if (!r || L.ship.count >= L.ship.max) continue;
    const o = L.ship.count++ * L.ship.stride;
    const born = now - r.born, hit = now - r.hitAt;
    sd[o] = s.x; sd[o + 1] = s.y; sd[o + 2] = s.heading; sd[o + 3] = r.kind;
    sd[o + 4] = Math.max(0, Math.min(1, s.hp / 10)); sd[o + 5] = Math.max(0, Math.min(1, (r.boostUntil - now) / 30));
    sd[o + 6] = s.id % 97; sd[o + 7] = Math.max(0, Math.min(1, born / 14));
    sd[o + 8] = s.planet === null ? 1 : 0; sd[o + 9] = hit >= 0 ? Math.exp(-hit / 2.2) : 0;
  }
  for (const r of recs.values()) {
    const alive = r.seen === now;
    if (!alive && now - r.seen > TRAIL_TICKS) continue;
    if (alive) {
      const c = Math.cos(r.h), s = Math.sin(r.h);
      if (r.kind === 0 || r.kind === 2) {
        thead[0] = r.x - c * 11.6 - s * 3.5; thead[1] = r.y - s * 11.6 + c * 3.5; thead[2] = r.x - c * 11.6 + s * 3.5; thead[3] = r.y - s * 11.6 - c * 3.5;
      } else { thead[0] = thead[2] = r.x - c * 12.2; thead[1] = thead[3] = r.y - s * 12.2; }
    } else { thead[0] = r.buf[0]; thead[1] = r.buf[1]; thead[2] = r.buf[2]; thead[3] = r.buf[3]; }
    const lastTick = alive ? now : r.buf[4];
    const twin = r.kind === 0 || r.kind === 2;
    const width = twin ? 0.95 : r.kind === 1 ? 1.8 : 1.2;
    const sweep = r.flying ? TRAIL_TICKS : TRAIL_TICKS * 0.3;   // slower round a planet: a shorter wake
    for (let e = 0; e < (twin ? 2 : 1); e++) {
      const off = e * 2;
      const headAge = alive ? 0 : (now - lastTick) / sweep;
      if (e === 0) { tpts[0] = thead[0]; tpts[1] = thead[1]; tpts[2] = headAge; }
      const start = e === 0 ? 1 : 0;
      if (e === 1) { tpts[0] = thead[2]; tpts[1] = thead[3]; tpts[2] = headAge; }
      for (let i = start; i < TRAIL_N; i++) {
        const j = Math.min(i - 1, r.n - 1), q = (i - 1) * 5 + off;
        const k = i * 3;
        if (i - 1 < r.n) { tpts[k] = r.buf[q]; tpts[k + 1] = r.buf[q + 1]; tpts[k + 2] = (now - r.buf[(i - 1) * 5 + 4]) / sweep; }
        else { tpts[k] = tpts[k - 3]; tpts[k + 1] = tpts[k - 2]; tpts[k + 2] = 1; }
      }
      ribbon(tpts, r.kind, width);
    }
  }

  // what is afire
  for (const s of fx.shots) {
    const age = now - s.b;
    const col = SIDE[s.side];
    const dx = s.tx - s.x, dy = s.ty - s.y, dist = Math.hypot(dx, dy) || 1;
    const head = Math.min(dist, ((age + 0.5) / s.T) * dist), tail = Math.max(0, head - 21);
    if (tail < dist && age >= 0) {
      const hx = s.x + (dx / dist) * head, hy = s.y + (dy / dist) * head;
      streak(s.x + (dx / dist) * tail, s.y + (dy / dist) * tail, hx, hy, col, 1.6, 1.15, 0);
      glow(hx, hy, 2.4, col, 1.8, 0.8);
    }
    if (age < 5) glow(s.x, s.y, 6, col, 2.0 * Math.exp(-age / 1.6), 0.8);
  }
  for (const h of fx.hits) {
    const age = now - h.b;
    if (age < 0) continue;
    const col = SIDE[h.side];
    glow(h.x, h.y, 8, col, 2.6 * Math.exp(-age / 2.2), 0.6);
    for (let k = 0; k < 3; k++) {
      const a = fr(h.seed + k * 3.1) * 6.2832, v = 12 + 20 * fr(h.seed + k * 5.7), t = age / 60, t0 = Math.max(0, t - 0.035);
      streak(h.x + Math.cos(a) * v * t0, h.y + Math.sin(a) * v * t0, h.x + Math.cos(a) * v * t, h.y + Math.sin(a) * v * t, col, 1.3 * Math.exp(-age / 3.5), 1.0, 1);
    }
  }
  for (const b of fx.booms) {
    const age = now - b.b;
    if (age < 0 || age > 110) continue;
    const t = age / 60, col = SIDE[b.side];
    push(L.boom, [b.x, b.y, age, b.seed % 89], [IDX[b.side], 1]);
    ring(b.x, b.y, 6 + 32 * (1 - Math.exp(-t * 3.6)), 1.7, col, 1.1 * Math.exp(-t * 4.2), fr(b.seed) * 7, 0.5);
    if (age > 14) glow(b.x, b.y, 15, col, 1.3 * Math.exp(-(t - 0.23) * 2.6), 0.2);
    for (let k = 0; k < 10; k++) {
      const a = fr(b.seed * 1.37 + k * 2.3) * 6.2832, v = 45 + 95 * fr(b.seed * 0.71 + k * 4.1), life = 0.45 + 0.5 * fr(b.seed + k * 9.7);
      if (t > life) continue;
      const pos = (tt) => v * 0.42 * (1 - Math.exp(-tt / 0.42));
      const d1 = pos(t), d0 = pos(Math.max(0, t - 0.04));
      const cx = Math.cos(a), cy = Math.sin(a);
      streak(b.x + cx * d0, b.y + cy * d0, b.x + cx * d1, b.y + cy * d1, col, 1.7 * Math.pow(1 - t / life, 1.4), 1.15, 1);
    }
  }
  for (const c of fx.caps) {
    const p = state.planets[c.planet], age = now - c.b, col = SIDE[c.to];
    if (age < 0 || age > 150) continue;
    ring(p.x, p.y, p.radius + 4 + 170 * (1 - Math.exp(-age / 42)), 2.5 + 5 * Math.exp(-age / 28), col, 1.4 * Math.exp(-age / 50), fr(c.planet + 3) * 5, 0.35);
    if (age > 12) ring(p.x, p.y, p.radius + 4 + 120 * (1 - Math.exp(-(age - 12) / 42)), 2 + 4 * Math.exp(-(age - 12) / 28), col, 0.8 * Math.exp(-(age - 12) / 50), fr(c.planet + 8) * 5, 0.25);
    glow(p.x, p.y, p.radius * 2.6, col, 0.9 * Math.exp(-age / 9), 0.1);
  }
  for (const q of fx.pops) {
    const age = now - q.b;
    if (age >= 0 && age < 26) glow(q.x, q.y, 12, SIDE[q.side], 1.5 * Math.exp(-age / 6), 0.5);
  }

  // figures: how many ships circle each world, over the ships
  for (const p of state.planets) {
    const c = counts[p.id];
    const own = c[p.owner];
    let other = null;
    for (const s of ['blue', 'red', 'neutral']) if (s !== p.owner && c[s] > 0 && (!other || c[s] > c[other])) other = s;
    if (other) {
      text(String(own), p.x, p.y - 12, 26, WHITE);
      text(String(c[other]), p.x, p.y + 13, 26, INK[other]);
    } else text(String(own), p.x, p.y + 1, 30, WHITE);
    if (p.shield) ring(p.x, p.y, p.radius + 21, 1.6, SIDE[p.shield.side], 0.8 + 0.25 * Math.sin(now * 0.1), 3, 0.15);
  }
  // the corners: who is winning
  if (cam.whole) {
    text('\u0001', 34, 34, 30, INK.blue);
    text(`${totals.blue[1]} SHIPS · ${totals.blue[0]} PLANETS`, 56, 35, 22, INK.blue, -1);
    text('\u0002', WIDTH - 34, 34, 30, INK.red);
    text(`${totals.red[0]} PLANETS · ${totals.red[1]} SHIPS`, WIDTH - 56, 35, 22, INK.red, 1);
    const b = totals.blue[1], r = totals.red[1], share = b + r ? b / (b + r) : 0.5, half = 190, y = HEIGHT - 22;
    const x0 = WIDTH / 2 - half, x1 = WIDTH / 2 + half, mid = x0 + (x1 - x0) * share;
    plate(WIDTH / 2, y, half + 5, 7, [0.02, 0.03, 0.06], 0.85, 1.2, 7);
    if (mid - x0 > 2) plate((x0 + mid) / 2, y, (mid - x0) / 2, 3.5, BLUE, 1, 0.6, 3.5);
    if (x1 - mid > 2) plate((mid + x1) / 2, y, (x1 - mid) / 2, 3.5, RED, 1, 0.6, 3.5);
    glow(mid, y, 16, [1, 1, 1], 0.9, 0.6);
  }
}

function drawPlanets() {
  const { state, now, marks } = play;
  const u = P.planet.u;
  for (const p of state.planets) {
    const st = styleOf(p.id), mk = marks[p.id];
    const mark = p.owner === 'blue' ? 1 : p.owner === 'red' ? 2 : 3;
    const prev = mk.prev === 'blue' ? 1 : mk.prev === 'red' ? 2 : 3;
    const a = now - mk.born;
    const t = Math.max(0, Math.min(1, a / 40)), blend = t * t * (3 - 2 * t);
    const owned = p.owner === 'neutral' ? 0 : 1;
    const own = owned ? SIDE[p.owner] : SIDE.neutral;
    const natural = st.air;
    const air = owned ? natural.map((v, i) => v * 0.45 + own[i] * 0.55) : natural.map((v) => v * 0.8);
    const worn = 1 - p.strength / p.maxStrength;
    let attacker = null;
    for (const s of ['blue', 'red']) if (s !== p.owner && counts[p.id][s] > 0) attacker = s;
    gl.uniform2f(u.u_c, p.x, p.y);
    gl.uniform1f(u.u_R, p.radius);
    gl.uniform1f(u.u_ext, 14);
    gl.uniform3f(u.u_L, SUN[0] - p.x, SUN[1] - p.y, SUN[2]);
    gl.uniform4f(u.u_def, st.kind, p.id * 1.618 + 0.37, st.spin, st.cloud);
    gl.uniform3fv(u.u_a, st.a); gl.uniform3fv(u.u_b, st.b); gl.uniform3fv(u.u_c3, st.c);
    gl.uniform3fv(u.u_atmo, air);
    gl.uniform3fv(u.u_own, owned ? own : SIDE.neutral);
    gl.uniform4f(u.u_mark, mark, a < 40 ? prev : mark, a < 40 ? blend : 1, owned ? 1 : 0);
    gl.uniform3fv(u.u_siegeCol, attacker ? SIDE[attacker] : GREY);
    gl.uniform1f(u.u_siege, worn > 0.001 ? Math.min(1, worn * 1.4) : 0);
    gl.uniform1f(u.u_flash, a >= 0 && a < 60 ? Math.exp(-a / 7) : 0);
    gl.uniform1f(u.u_pulse, now - mk.builtAt < 40 ? 0.7 * Math.exp(-(now - mk.builtAt) / 10) : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

const full = () => { gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); };

function render() {
  const T = targets, t = play.now;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.fbo);
  gl.viewport(0, 0, T.scene.w, T.scene.h);
  const off = window.__look.off;
  gl.disable(gl.BLEND);
  if (!off.sky) {
    if (skyDirty) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.sky.fbo);
      gl.viewport(0, 0, T.sky.w, T.sky.h);
      use(P.sky); gl.bindTexture(gl.TEXTURE_2D, noiseTex); full();
      skyDirty = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.fbo);
    }
    use(P.copy); gl.bindTexture(gl.TEXTURE_2D, T.sky.tex); full();
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (!off.planet) { use(P.planet); gl.bindVertexArray(quadVao); drawPlanets(); }

  gl.blendFunc(gl.ONE, gl.ONE);
  use(P.trail); gl.uniform3fv(P.trail.u.u_pal, PAL);
  if (ribbons && !off.trail) {
    gl.bindBuffer(gl.ARRAY_BUFFER, trail.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, trail.data, 0, ribbons * TRAIL_N * 2 * 5);
    gl.bindVertexArray(trail.vao);
    gl.drawElements(gl.TRIANGLES, ribbons * (TRAIL_N - 1) * 6, gl.UNSIGNED_SHORT, 0);
  }

  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  use(P.ship); gl.uniform3f(P.ship.u.u_sun, SUN[0], SUN[1], SHIP_LIGHT); if (!off.ship) L.ship.draw();

  gl.blendFunc(gl.ONE, gl.ONE);
  use(P.glow); if (!off.fx) { L.glow.draw(); use(P.streak); L.streak.draw(); use(P.boom); gl.uniform3fv(P.boom.u.u_pal, PAL); L.boom.draw(); use(P.ring); L.ring.draw(); }

  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  use(P.glow); L.plate.draw();
  use(P.text); gl.bindTexture(gl.TEXTURE_2D, atlas.tex); gl.uniform1i(P.text.u.u_atlas, 0); L.text.draw();

  // bloom: take the bright parts down, then bring them back up softer
  gl.disable(gl.BLEND);
  if (!off.bloom) {
  let src = T.scene;
  for (let i = 0; i < T.bloom.length; i++) {
    const dst = T.bloom[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, dst.w, dst.h);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    if (i === 0) {
      use(P.down);
      gl.uniform2f(P.down.u.u_texel, 1 / src.w, 1 / src.h);
      gl.uniform1f(P.down.u.u_thresh, hdr ? 1.0 : 0.8);
      gl.uniform1f(P.down.u.u_knee, 0.3);
    } else {
      use(P.down4);
      gl.uniform2f(P.down4.u.u_texel, 1 / src.w, 1 / src.h);
    }
    full();
    src = dst;
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  use(P.up);
  for (let i = T.bloom.length - 1; i > 0; i--) {
    const s = T.bloom[i], dst = T.bloom[i - 1];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, dst.w, dst.h);
    gl.bindTexture(gl.TEXTURE_2D, s.tex);
    gl.uniform2f(P.up.u.u_texel, 1 / s.w, 1 / s.h);
    gl.uniform1f(P.up.u.u_gain, 0.65);
    full();
  }
  }

  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  use(P.final);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.scene.tex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.bloom[0].tex);
  gl.uniform1i(P.final.u.u_scene, 0); gl.uniform1i(P.final.u.u_bloom, 1);
  gl.uniform1f(P.final.u.u_bloomAmt, 0.5);
  gl.uniform1f(P.final.u.u_tick, t);
  full();
  gl.activeTexture(gl.TEXTURE0);
}

function draw() {
  fit();
  assemble();
  if (window.__look.after) window.__look.after();
  render();
}

// Draws one of everything once, so no frame later waits for a shader or a buffer.
function warm() {
  draw();
  const whole = cam.whole;
  cam.whole = true;
  assemble();
  cam.whole = whole;
  for (let k = 0; k < 4; k++) push(L.ship, [10 + k * 20, 10, k, k], [1, 0, k + 1, 1], [0, 0]);
  if (!ribbons) { tpts.fill(0); ribbon(tpts, 0, 1); }
  glow(10, 10, 5, BLUE, 1); streak(0, 0, 5, 5, RED, 1, 1, 0); streak(0, 0, 5, 5, RED, 1, 1, 1);
  push(L.boom, [10, 10, 5, 1], [0, 1]); ring(10, 10, 10, 1, BLUE, 1); plate(10, 10, 5, 2, BLUE, 1);
  text('0123456789 SHIPS PLANETS ·', 10, 10, 10, WHITE); text('\u0001', 30, 10, 10, WHITE); text('\u0002', 50, 10, 10, WHITE);
  render();
}

// ---- playing -------------------------------------------------------------------
function api() {
  return {
    ready: true,
    tick: play.now,
    advance(n) { play.run(n); this.tick = play.now; draw(); return this.tick; },
    look(x, y, width) {
      cam.x = x + width / 2; cam.y = y + (width * 9) / 32; cam.w = width / 2; cam.h = (width * 9) / 32; cam.whole = false;
      skyDirty = true;
      draw();
    },
  };
}

if (stepMode) {
  play = createPlay(name, Number.isSafeInteger(seedParam) ? seedParam : 1);
  warm();
  window.fleets = api();
} else {
  // For a person: play in real time from two seconds before the scene's moment, over and over.
  window.fleets = { ready: false };
  (async () => {
    let listed = LISTED[name] ?? [1, 0];
    try {
      const found = await (await fetch('../../scenes.json', { cache: 'no-store' })).json();
      const s = Array.isArray(found) ? found.find((q) => q && q.name === name) : null;
      if (s && Number.isSafeInteger(s.ticks)) listed = [Number.isSafeInteger(s.seed) ? s.seed : listed[0], s.ticks];
    } catch { /* the table above will do */ }
    const seed = Number.isSafeInteger(seedParam) ? seedParam : listed[0];
    const from = Math.max(0, listed[1] - 120), to = listed[1] + 420;
    play = createPlay(name, seed);
    play.run(from);
    const again = play.snapshot();
    warm();
    window.fleets = api();
    window.addEventListener('resize', () => draw());
    let last = null, acc = 0, late = 0, frames = 0;
    const frame = (time) => {
      if (last !== null) acc += Math.min(0.1, (time - last) / 1000);
      // a phone that cannot keep up gets a smaller picture to draw, never a smaller canvas
      if (last !== null && ++frames >= 45) {
        const mean = (time - (frame.mark ?? time)) / frames;
        frame.mark = time; frames = 0;
        if (mean > 30 && quality > 0.5) { quality = Math.max(0.5, quality - 0.25); allocate(); }
      }
      last = time;
      let n = 0;
      while (acc >= TICK && n < 5) { play.tick(); acc -= TICK; n++; }
      if (n === 5) acc = 0;
      if (play.now >= to) { play.restore(again); acc = 0; frame.mark = time; frames = 0; }
      window.fleets.tick = play.now;
      draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  })();
}
