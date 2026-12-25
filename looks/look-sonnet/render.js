// Draws a match: sky, worlds, drive trails, ships, fire, glow, and the counts.

import { SOURCES } from './shaders.js';
import { program, layout, texture } from './gl.js';
import { SHIPS, STRIDE, DRIVES } from './mesh.js';
import { hash, TRAIL } from './fx.js';

const SIDE = { blue: 0, red: 1, neutral: 2 };
const TEAM = { blue: [0.12, 0.55, 1.0], red: [1.0, 0.25, 0.05], neutral: [0.45, 0.5, 0.6] };
const MARK = { blue: [0.28, 0.72, 1.0], red: [1.0, 0.43, 0.14], neutral: [0.58, 0.62, 0.72] };
const DRIVE = { blue: [0.1, 0.55, 1.0], red: [1.0, 0.33, 0.04], neutral: [0.3, 0.35, 0.45] };
const SURFACE = [0, 3, 5, 4, 1, 3, 5, 4, 2]; // which kind of world each planet of the map is

export function createRenderer(canvas, { calm = false } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This look needs WebGL2');
  const float = !!gl.getExtension('EXT_color_buffer_float');
  const prog = {};
  for (const [k, [vs, fs]] of Object.entries(SOURCES)) prog[k] = program(gl, vs, fs);
  const empty = gl.createVertexArray();

  const hulls = SHIPS.map((data) => {
    const mesh = layout(gl, [[0, 3], [1, 3], [2, 1], [3, 2]]);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const inst = layout(gl, [[4, 4], [5, 4]], 1, mesh);
    return { vao: mesh.vao, count: data.length / STRIDE, inst };
  });
  const fxBuf = layout(gl, [[0, 4], [1, 4], [2, 4]], 1);
  const uiBuf = layout(gl, [[0, 4], [1, 4], [2, 4]], 1);
  const trailBuf = layout(gl, [[0, 2], [1, 4], [2, 1]]);

  // Growing lists of floats, reused each frame.
  const list = () => ({ a: new Float32Array(4096), n: 0 });
  const put = (l, ...v) => {
    if (l.n + v.length > l.a.length) { const b = new Float32Array(l.a.length * 2); b.set(l.a); l.a = b; }
    for (let i = 0; i < v.length; i++) l.a[l.n++] = v[i];
  };
  const L = { under: list(), fx: list(), trail: list(), ui: list(), ship: [list(), list()] };

  const digits = digitTexture(gl);
  const maps = []; // per planet: its two painted maps

  function bake(p) {
    const w = 1024, h = 512;
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const tex = [0, 1].map((i) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(prog.bake.p);
    gl.uniform1f(prog.bake.u.uKind, SURFACE[p.id % SURFACE.length]);
    gl.uniform1f(prog.bake.u.uSeed, (p.id * 1.37) % 6.28);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.deleteFramebuffer(fb);
    for (const t of tex) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
    return tex;
  }

  let view = [0, 0, 1280, 720], close = false;
  let size = '', sky, scene, msaa, mips = [];

  function targets() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = Math.max(2, Math.round((box.width || 1280) * dpr)), ch = Math.max(2, Math.round((box.height || 720) * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const w = Math.min(cw, 1600), h = Math.round((ch * w) / cw);
    const key = `${w}x${h}:${view}`;
    if (key === size) return;
    const resized = !size.startsWith(`${w}x${h}:`);
    size = key;
    if (resized) {
      for (const t of [sky, scene, ...mips]) if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.fb); }
      if (msaa) { gl.deleteFramebuffer(msaa.fb); gl.deleteRenderbuffer(msaa.c); gl.deleteRenderbuffer(msaa.d); }
      sky = texture(gl, w, h, float);
      scene = texture(gl, w, h, float);
      mips = [2, 4, 8, 16, 32].map((k) => texture(gl, Math.max(1, w >> Math.log2(k)), Math.max(1, h >> Math.log2(k)), float));
      const samples = Math.min(w > 1300 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES));
      msaa = { fb: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() };
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaa.fb);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaa.c);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, float ? gl.RGBA16F : gl.RGBA8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaa.c);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaa.d);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaa.d);
    }
    // The sky does not move, so it is painted once for each view.
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sky.fb);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.sky.p);
    gl.uniform4f(prog.sky.u.uView, ...view);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Sprites of light and fire.
  const sprite = (l, x, y, hl, hw, angle, type, age, seed, c, s = 1) => put(l, x, y, hl, hw, angle, type, age, seed, c[0], c[1], c[2], s);

  function buildScene(state, fx) {
    for (const l of [L.under, L.fx, L.trail, L.ui, ...L.ship]) l.n = 0;
    const tick = state.tick;
    const lights = [], waves = [], smoke = list(), fire = list(), glow = list();
    const light = (x, y, z, r, c, k) => lights.push({ x, y, z, r, c: [c[0] * k, c[1] * k, c[2] * k], w: r * k });
    let flash = 0;

    // Ships, their drives and trails.
    const sorted = [...state.ships].sort((a, b) => a.id - b.id);
    for (const s of sorted) {
      const m = fx.ships.get(s.id);
      const angle = m?.angle ?? s.heading, bank = m?.bank ?? 0;
      const side = SIDE[s.side];
      const outline = s.side === 'neutral' ? s.id % 2 : side;
      const age = m && m.born > 0 ? tick - m.born : 99;
      const grow = age < 24 ? 0.35 + 0.65 * (age / 24) : 1;
      const hit = m && tick - m.hit < 5 ? (1 - (tick - m.hit) / 5) * 0.55 : 0;
      const depth = ((s.id * 7919) % 101) * 14 - 700;
      put(L.ship[outline], s.x, s.y, angle, bank, side, depth, hit, grow);
      if (age < 24) sprite(glow, s.x, s.y, 16, 16, 0, 0, 0, 0, DRIVE[s.side], 1 - age / 24);

      const flying = m ? Math.max(0, 1 - (tick - m.flying) / 40) : 0;
      const col = DRIVE[s.side];
      const thrust = s.side === 'neutral' ? 0.25 : 0.75 + 0.25 * flying;
      const c = Math.cos(angle), sn = Math.sin(angle), cb = Math.cos(bank);
      const flick = hash(s.id, tick >> 1);
      for (const [dx, dy, w] of DRIVES[outline]) {
        const x = s.x + (c * dx - sn * dy * cb) * grow, y = s.y + (sn * dx + c * dy * cb) * grow;
        const len = (3.2 + 6 * flying + flick * 1.6) * (s.side === 'neutral' ? 0.4 : 1) * (outline ? 1.2 : 1);
        sprite(L.under, x - c * len * 0.85, y - sn * len * 0.85, len, w * 1.15, angle, 6, 0, flick, col, thrust);
        sprite(glow, x, y, w * 2.2, w * 2.2, 0, 0, 0, 0, col, (0.2 + 0.3 * flying) * thrust);
        // the path this drive has flown
        if (!m || s.side === 'neutral') continue;
        const count = Math.min(m.n, flying > 0 ? Math.round(22 + (TRAIL - 22) * flying) : 22);
        let px = x, py = y, pnx = -sn, pny = c, pa = 1;
        for (let k = 3; k < count; k += 3) {
          const i = (((m.n - 1 - k) % TRAIL) + TRAIL) % TRAIL * 2;
          // offset of this drive from the middle carried back along the path
          const qx = m.path[i] + (x - s.x), qy = m.path[i + 1] + (y - s.y);
          const ddx = px - qx, ddy = py - qy, l = Math.hypot(ddx, ddy);
          if (l < 0.3) continue;
          const nx = -ddy / l, ny = ddx / l;
          const a = 1 - k / count;
          const w0 = w * (0.35 + 0.65 * pa), w1 = w * (0.35 + 0.65 * a);
          const k0 = pa * pa * (0.25 + 0.45 * flying), k1 = a * a * (0.25 + 0.45 * flying);
          const v = (X, Y, al, e) => put(L.trail, X, Y, col[0], col[1], col[2], al, e);
          v(px + pnx * w0, py + pny * w0, k0, 1); v(px - pnx * w0, py - pny * w0, k0, -1); v(qx + nx * w1, qy + ny * w1, k1, 1);
          v(qx + nx * w1, qy + ny * w1, k1, 1); v(px - pnx * w0, py - pny * w0, k0, -1); v(qx - nx * w1, qy - ny * w1, k1, -1);
          px = qx; py = qy; pnx = nx; pny = ny; pa = a;
        }
      }
    }

    // Shots: blue throws thin cyan lances, red throws burning bolts.
    for (const e of fx.shots) {
      const t = tick - e.born;
      const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx);
      const c = DRIVE[e.side];
      const sx = e.x + (dx / d) * 10, sy = e.y + (dy / d) * 10;
      const reach = Math.max(4, d - 10);
      if (e.side === 'blue') {
        if (t < 7) {
          const k = 1 - t / 7;
          sprite(fire, sx + (dx / d) * reach / 2, sy + (dy / d) * reach / 2, reach / 2 + 3, 1.1 + 2.2 * k, a, 7, t / 14, e.seed, c, 1.9 * k);
        }
      } else if (t < 8) {
        const f = Math.min(1, (t + 1) / 7), len = Math.min(17, reach * f);
        const at = reach * f - len / 2;
        sprite(fire, sx + (dx / d) * at, sy + (dy / d) * at, len / 2 + 2, 3.6, a, 3, 0, e.seed, c, 2.6);
        sprite(glow, sx + (dx / d) * reach * f, sy + (dy / d) * reach * f, 7, 7, 0, 0, 0, 0, c, 1.0);
      }
      if (t < 4) {
        sprite(glow, sx, sy, 7, 7, 0, 0, 0, 0, c, 0.9 * (1 - t / 4));
        light(sx, sy, 8, 30, c, 0.5 * (1 - t / 4));
      }
      const hitAt = e.side === 'blue' ? 0 : 6;
      const h = t - hitAt;
      if (h >= 0 && h < 8) {
        const k = 1 - h / 8;
        sprite(glow, e.tx, e.ty, 5 + h * 0.6, 5 + h * 0.6, 0, 0, 0, 0, c, 0.8 * k);
        for (let i = 0; i < 3; i++) {
          const b = a + Math.PI + (hash(e.born + i, e.target) - 0.5) * 2.6;
          const r = 3 + h * (1.3 + hash(i, e.born) * 1.6);
          sprite(fire, e.tx + Math.cos(b) * r, e.ty + Math.sin(b) * r, 1.5 + 3 * k, 0.9, b, 3, 0, 0, [1, 0.7, 0.35], 1.8 * k);
        }
      }
    }

    // Fire from orbit onto a world.
    const scars = state.planets.map(() => []);
    for (const e of fx.bombs) {
      const t = tick - e.born, c = DRIVE[e.side];
      const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx);
      if (t < 12) {
        const f = (t + 1) / 12, len = Math.min(14, d * f);
        sprite(fire, e.x + (dx / d) * (d * f - len / 2), e.y + (dy / d) * (d * f - len / 2), len / 2, 2.6, a, 3, 0, e.seed, c, 2.2);
      } else {
        const h = t - 12, p = state.planets[e.planet];
        const k = Math.max(0, 1 - h / 28);
        if (h < 22) sprite(fire, e.tx, e.ty, 3 + 4 * Math.min(1, h / 8), 3 + 4 * Math.min(1, h / 8), e.seed * 6, 1, h / 22, e.seed, [1, 0.6, 0.3], 1);
        if (h < 6) sprite(glow, e.tx, e.ty, 12, 12, 0, 0, 0, 0, [1, 0.6, 0.25], 0.6 * (1 - h / 6));
        scars[e.planet].push([(e.tx - p.x) / p.radius, (e.ty - p.y) / p.radius, k]);
      }
    }

    // A world close to falling spits fire.
    for (const p of state.planets) {
      const hurt = 1 - p.strength / p.maxStrength;
      if (hurt < 0.45 || !state.ships.some((s) => s.planet === p.id && s.side !== p.owner)) continue;
      for (let i = 0; i < 5; i++) {
        const span = 34, at = tick + i * 7 + p.id * 13, round = Math.floor(at / span), q = (at % span) / span;
        if (hash(round, p.id * 31 + i) > hurt) continue;
        const a = hash(round, i + p.id) * 6.283, d = p.radius * (0.4 + 0.6 * hash(i, round));
        const r = p.radius * (0.14 + 0.22 * q) * (0.6 + hurt);
        sprite(fire, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r, r, a, 1, q, hash(round, i), [1, 0.6, 0.3], 1);
        sprite(fire, p.x + Math.cos(a) * (d + q * 18), p.y + Math.sin(a) * (d + q * 18), 6, 1, a, 3, 0, 0, [1, 0.6, 0.2], 2 * (1 - q));
      }
    }

    // Light breaking out of a world in its last moments.
    for (const p of state.planets) {
      const near = (1 - p.strength / p.maxStrength - 0.62) / 0.38;
      if (near <= 0 || !state.ships.some((s) => s.planet === p.id && s.side !== p.owner)) continue;
      for (let i = 0; i < 9; i++) {
        if (hash(p.id, i + 300) > 0.35 + near * 0.65) continue;
        const a = hash(p.id, i + 320) * 6.283 + tick * 0.003;
        const len = p.radius * (0.5 + 1.1 * near * hash(p.id, i + 340)) * (0.85 + 0.15 * Math.sin(tick * 0.21 + i * 2));
        const d = p.radius * 0.55 + len * 0.5;
        sprite(glow, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, len * 0.75, 1.5 + 3 * near, a, 0, 0, 0, [1, 0.72, 0.4], 0.9 * near);
      }
      light(p.x, p.y, 20, p.radius * 3, [1, 0.5, 0.2], near);
    }

    // A ship dying: white flash, fireball, ring, sparks, pieces, smoke.
    for (const b of fx.blasts) {
      const t = tick - b.born, big = b.big, seed = hash(b.seed, 1);
      const drift = (1 - Math.exp(-t / 30)) * 30;
      const x = b.x + b.vx * drift, y = b.y + b.vy * drift;
      const c = TEAM[b.side];
      if (t < 9) {
        const k = 1 - t / 9;
        sprite(glow, x, y, (22 + t * 2) * big, (22 + t * 2) * big, 0, 0, 0, 0, b.side === 'blue' ? [0.3, 0.7, 1] : [1, 0.62, 0.3], 1.4 * k * k);
        sprite(glow, x, y, 44 * big * k, 1.8, seed * 6, 0, 0, 0, b.side === 'blue' ? [0.6, 0.85, 1] : [1, 0.85, 0.7], 1.5 * k);
      }
      if (t < 44) {
        const q = t / 44, r = (8 + 15 * (1 - Math.exp(-t / 7))) * big;
        sprite(fire, x, y, r, r, seed * 6.3, 1, q, seed, c, 1);
        if (b.side === 'blue' && t < 30) sprite(glow, x, y, r * 1.5, r * 1.5, 0, 0, 0, 0, [0.1, 0.4, 1], 0.5 * (1 - t / 30));
        if (big > 1) {
          for (let i = 0; i < 3; i++) {
            const a = hash(b.seed, 20 + i) * 6.28, d = (7 + t * 0.35), late = t - 4 - i * 4;
            if (late > 0 && late < 34) sprite(fire, x + Math.cos(a) * d, y + Math.sin(a) * d, 6 + late * 0.3, 6 + late * 0.3, a, 1, late / 34, hash(b.seed, 30 + i), c, 1);
          }
        }
      }
      if (t < 26) {
        const r = (8 + 40 * big * (1 - Math.exp(-t / 9)));
        sprite(fire, x, y, r, r, 0, 4, t / 26, seed, [0.6 + c[0] * 0.4, 0.55 + c[1] * 0.4, 0.5 + c[2] * 0.4], 0.55 * big);
        if (t < 16 && waves.length < 8) waves.push([x, y, r, 3.2 * big * (1 - t / 16)]);
      }
      // the hull breaks in two, and the halves tumble away
      if (t > 1 && t < 100) {
        const outline = b.side === 'neutral' ? b.seed % 2 : SIDE[b.side];
        const shrink = t < 70 ? 1 : 1 - (t - 70) / 30;
        for (const half of [1, 2]) {
          const go = half === 1 ? 1 : -1;
          const a = b.angle + (hash(b.seed, 170 + half) - 0.5) * 1.6;
          const dist = go * (half === 1 ? 5 : -6 * go) + go * (0.45 + 0.4 * hash(b.seed, 180 + half)) * 32 * (1 - Math.exp(-t / 34));
          const spin = (hash(b.seed, 190 + half) - 0.5) * 9 * (1 - Math.exp(-t / 60));
          put(L.ship[outline], x + Math.cos(a) * dist, y + Math.sin(a) * dist, b.angle + spin, b.bank + spin * 1.7,
            SIDE[b.side] + 4 * half, 720 - (b.seed % 17) * 3, Math.exp(-t / 28), shrink);
          if (t < 60 && t % 2 === 0) sprite(glow, x + Math.cos(a) * dist, y + Math.sin(a) * dist, 6, 6, 0, 0, 0, 0, DRIVE[b.side], 0.9 * Math.exp(-t / 24));
        }
      }
      const sparks = big > 1 ? 16 : 10;
      if (t < 36) {
        for (let i = 0; i < sparks; i++) {
          const a = hash(b.seed, 40 + i) * 6.283, v = (1.2 + hash(b.seed, 60 + i) * 2.6) * big;
          const life = 16 + hash(b.seed, 80 + i) * 20;
          if (t >= life) continue;
          const dist = v * 14 * (1 - Math.exp(-t / 14));
          const speed = v * Math.exp(-t / 14);
          const k = 1 - t / life;
          sprite(fire, x + Math.cos(a) * dist, y + Math.sin(a) * dist, 1.2 + speed * 2.8, 0.9, a, 3, 0, 0, b.side === 'blue' ? [0.25 + 0.4 * k * k, 0.6 + 0.3 * k, 1] : [1, 0.45 + 0.4 * k, 0.12 + 0.4 * k * k], 2.4 * k);
        }
      }
      for (let i = 0; i < (big > 1 ? 7 : 4); i++) {
        const life = 70 + hash(b.seed, 100 + i) * 75;
        if (t >= life) continue;
        const a = hash(b.seed, 110 + i) * 6.283, v = 0.5 + hash(b.seed, 120 + i) * 1.1;
        const dist = v * 28 * (1 - Math.exp(-t / 28));
        const px = x + Math.cos(a) * dist, py = y + Math.sin(a) * dist;
        const s = 1.4 + hash(b.seed, 130 + i) * 1.8;
        const hull = b.side === 'blue' ? [0.45, 0.6, 0.85] : b.side === 'red' ? [0.8, 0.2, 0.08] : [0.4, 0.42, 0.48];
        sprite(fire, px, py, s, s * 0.8, a * 3 + t * (hash(b.seed, 140 + i) - 0.5) * 0.3, 5, t / life, hash(b.seed, i), hull, 1);
        if (t < 34) sprite(glow, px, py, 5, 5, 0, 0, 0, 0, [1, 0.4, 0.1], 0.8 * (1 - t / 34));
      }
      if (t > 8) {
        for (let i = 0; i < 2; i++) {
          const q = (t - 8) / 142;
          const a = hash(b.seed, 150 + i) * 6.283, r = (10 + 16 * Math.sqrt(q)) * big;
          sprite(smoke, x + Math.cos(a) * (4 + q * 9), y + Math.sin(a) * (4 + q * 9), r, r, a + q, 2, q, hash(b.seed, 160 + i), [0.7 + c[0] * 0.3, 0.5 + c[1] * 0.3, 0.45 + c[2] * 0.3], 0.55);
        }
      }
      if (t < 34) light(x, y, 14, 95 * big, b.side === 'blue' ? [0.2, 0.55, 1] : [1, 0.55, 0.22], 1.5 * Math.exp(-t / 11));
    }

    // A world changes hands: the largest thing that happens.
    for (const f of fx.falls) {
      const t = tick - f.born, c = DRIVE[f.side], R = f.r;
      const bigness = R / 30;
      if (t < 40) {
        const k = 1 - t / 40;
        sprite(glow, f.x, f.y, R * 4.2, R * 4.2, 0, 0, 0, 0, c, 0.9 * k * k);
        sprite(glow, f.x, f.y, R * 9 * k + R, 3.5, 0, 0, 0, 0, [c[0] + 0.4, c[1] + 0.4, c[2] + 0.4], 1.8 * k);
        light(f.x, f.y, 40, R * 7, c, 1.6 * k);
      }
      if (t < 12) sprite(glow, f.x, f.y, R * 2.2, R * 2.2, 0, 0, 0, 0, [1, 0.9, 0.8], 2.2 * (1 - t / 12));
      for (const [delay, speed, strength] of [[0, 1, 2.0], [20, 0.6, 1.0]]) {
        const u = t - delay;
        if (u < 0 || u >= 90) continue;
        const r = R + 250 * bigness * speed * (1 - Math.exp(-u / 36));
        sprite(fire, f.x, f.y, r, r, 0, 9, u / 90, hash(f.seed, delay), [c[0] + 0.2, c[1] + 0.2, c[2] + 0.2], strength);
        if (delay === 0 && u < 50 && waves.length < 8) waves.unshift([f.x, f.y, r * 0.9, 9 * (1 - u / 50)]);
      }
      // the crust goes up: fire bursting outward, then its smoke
      for (let i = 0; i < 16; i++) {
        const u = t - 2 - (i % 8) * 4, a = hash(f.seed, 200 + i) * 6.283;
        const life = 44 + hash(f.seed, 250 + i) * 30;
        if (u < 0) continue;
        const d = R * (0.25 + 0.6 * hash(f.seed, 220 + i)) + R * 0.8 * (1 - Math.exp(-u / 24));
        const x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d;
        const r = R * (0.3 + 0.25 * hash(f.seed, 230 + i)) + Math.min(u, 40) * 0.35;
        if (u < life) sprite(fire, x, y, r, r, a, 1, u / life, hash(f.seed, 240 + i), [1, 0.6, 0.3], 1);
        if (u > 20 && u < 170 && i % 2) sprite(smoke, x, y, r * 1.2, r * 1.2, a, 2, (u - 20) / 150, hash(f.seed, 260 + i), [0.6, 0.45, 0.45], 0.7);
      }
      // the world's own pieces
      for (let i = 0; i < 26; i++) {
        const life = 60 + hash(f.seed, i) * 100;
        if (t >= life) continue;
        const a = hash(f.seed, 30 + i) * 6.283, v = 0.6 + hash(f.seed, 60 + i) * 2.4;
        const dist = R * 0.8 + v * 40 * (1 - Math.exp(-t / 40));
        const k = 1 - t / life;
        const px = f.x + Math.cos(a) * dist, py = f.y + Math.sin(a) * dist;
        sprite(fire, px - Math.cos(a) * 9 * k, py - Math.sin(a) * 9 * k, 3 + 16 * Math.exp(-t / 30), 1.6, a, 3, 0, 0, [1, 0.55, 0.2], 2 * k);
        const size = 2.6 + 4 * hash(f.seed, 70 + i) ** 3;
        sprite(fire, px, py, size, size * 0.8, a + t * 0.09 * (hash(f.seed, 80 + i) - 0.5), 5, t / life, hash(f.seed, 90 + i), [0.3, 0.2, 0.17], 1);
      }
      light(f.x, f.y, 30, R * 3, [1, 0.55, 0.2], t < 100 ? 1.2 * (1 - t / 100) : 0);
      if (t < 6 && !calm) flash = Math.max(flash, 0.12 * (1 - t / 6) * bigness);
    }

    // A fleet setting out.
    for (const e of fx.launches) {
      const t = tick - e.born, c = DRIVE[e.side], k = 1 - t / 50;
      const x = e.x + Math.cos(e.angle) * (e.r + 14), y = e.y + Math.sin(e.angle) * (e.r + 14);
      sprite(glow, x, y, 34, 34, 0, 0, 0, 0, c, 0.8 * k * k);
      sprite(fire, e.x, e.y, e.r + 20 + t, e.r + 20 + t, 0, 4, t / 50, 0.3, c, 0.6);
    }

    // Shields.
    for (const p of state.planets) {
      if (!p.shield) continue;
      const left = p.shield.until - tick;
      const k = Math.min(1, left / 60);
      const r = p.radius + 25;
      sprite(fire, p.x, p.y, r, r, 0, 8, tick / 3600, 0, p.shield.side === 'blue' ? [0.35, 0.8, 1.2] : [1.2, 0.55, 0.2], k);
    }

    // Order: smoke under, then fire, then pure light.
    for (const l of [smoke, fire, glow]) {
      for (let i = 0; i < l.n; i += 12) put(L.fx, ...l.a.subarray(i, i + 12));
    }
    lights.sort((a, b) => b.w - a.w);
    return { lights: lights.slice(0, 12), waves: waves.slice(0, 8), scars, flash };
  }

  // Counts over everything: whose by shape and colour, how many in figures.
  function buildUi(state) {
    const unit = Math.min(1, Math.max(0.26, (view[2] / 1280) ** 0.65));
    const tag = (x, y, side, n, k = 1) => {
      k *= unit;
      const text = String(n);
      const c = MARK[side];
      const hh = 20 * k, adv = 18 * k;
      const hw = Math.max(hh * (side === 'red' ? 1.55 : 1.1), (text.length * adv) / 2 + (side === 'red' ? 14 : 9) * k);
      put(L.ui, x, y, hw + 2 * k, hh + 2 * k, SIDE[side], 0, 0, 0, c[0], c[1], c[2], 1);
      for (let i = 0; i < text.length; i++) {
        put(L.ui, x + (i - (text.length - 1) / 2) * adv, y, 13 * k, 19 * k, 3, Number(text[i]), 0, 0, 1, 1, 1, 1);
      }
    };
    const here = state.planets.map(() => ({ blue: 0, red: 0, neutral: 0 }));
    for (const s of state.ships) if (s.planet !== null) here[s.planet][s.side]++;
    for (const p of state.planets) {
      const c = here[p.id];
      // the count hangs under its world, so the world itself is seen
      const y = p.y + p.radius + 17 * unit;
      tag(p.x, y, p.owner, c[p.owner]);
      const others = ['blue', 'red'].filter((s) => s !== p.owner && c[s] > 0);
      others.forEach((s, i) => tag(p.x + (others.length > 1 ? (i ? 34 : -34) * unit : 0), p.y - p.radius - 18 * unit, s, c[s], 0.9));
      // how fast it builds: one spark for each size
      if (p.owner !== 'neutral') {
        const m = MARK[p.owner];
        for (let i = 0; i < p.size; i++) {
          put(L.ui, p.x + (i - (p.size - 1) / 2) * 11 * unit, y + 26 * unit, 4 * unit, 2.2 * unit, 4, 0, 0, 0, m[0], m[1], m[2], 1);
        }
      }
    }
    if (close) return;
    // Who is winning: one bar, the two fleets pushing against each other.
    const total = { blue: 0, red: 0 };
    for (const s of state.ships) if (s.side !== 'neutral') total[s.side]++;
    const sum = total.blue + total.red || 1;
    const w = 340, x0 = 640 - w / 2, y = 34, split = Math.max(0.02, Math.min(0.98, total.blue / sum));
    const bar = (x, hw, hh, c, a = 1) => put(L.ui, x, y, hw, hh, 4, 0, 0, 0, c[0], c[1], c[2], a);
    bar(640, w / 2 + 3, 8, [0.01, 0.015, 0.03], 0.85);
    bar(x0 + (w * split) / 2, (w * split) / 2, 5, MARK.blue);
    // red is striped, so the two differ without colour
    const rw = w * (1 - split);
    for (let x = 0; x < rw; x += 10) bar(x0 + w * split + x + Math.min(7, rw - x) / 2, Math.min(7, rw - x) / 2, 5, MARK.red);
    bar(x0 + w * split, 1.5, 11, [1, 1, 1]);
    tag(x0 - 46, y, 'blue', total.blue);
    tag(x0 + w + 46, y, 'red', total.red);
  }

  function upload(buf, l) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, l.a.subarray(0, l.n), gl.DYNAMIC_DRAW);
    return l.n / buf.floats;
  }

  const lightPos = new Float32Array(48), lightCol = new Float32Array(36), waveData = new Float32Array(32), scarData = new Float32Array(18);

  function draw(state, fx) {
    targets();
    for (const p of state.planets) maps[p.id] ??= bake(p);
    // the picture behind the counts is drawn no finer than 1920 wide, which a phone can afford
    const w = scene.w, h = scene.h;
    const px = view[2] / w, fine = view[2] / canvas.width;
    const { lights, waves, scars, flash } = buildScene(state, fx);
    lightPos.fill(0); lightCol.fill(0); waveData.fill(0);
    lights.forEach((l, i) => { lightPos.set([l.x, l.y, l.z, l.r], i * 4); lightCol.set(l.c, i * 3); });
    waves.forEach((v, i) => waveData.set(calm ? [0, 0, 0, 0] : v, i * 4));
    const tick = state.tick;

    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa.fb);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog.copy.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sky.t);
    gl.uniform1i(prog.copy.u.uT, 0);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const P = prog.planet;
    gl.useProgram(P.p);
    gl.uniform4f(P.u.uView, ...view);
    gl.uniform4fv(P.u.uLightPos, lightPos);
    gl.uniform3fv(P.u.uLightCol, lightCol);
    gl.uniform1f(P.u.uTick, tick);
    gl.uniform1f(P.u.uPx, px);
    for (const p of state.planets) {
      const world = fx.worlds[p.id];
      const wipe = world ? Math.min(1, (tick - world.captured) / 80) : 1;
      const old = wipe < 1 ? world.old : p.owner;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maps[p.id][1]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, maps[p.id][0]);
      gl.uniform1i(P.u.uMap0, 0); gl.uniform1i(P.u.uMap1, 1);
      gl.uniform4f(P.u.uQuad, p.x, p.y, p.radius * (p.id === 8 ? 2.1 : 1.75), p.radius);
      gl.uniform1f(P.u.uKind, SURFACE[p.id % SURFACE.length]);
      gl.uniform1f(P.u.uSeed, (p.id * 1.37) % 6.28);
      const strength = Math.max(0, p.strength / p.maxStrength);
      const attacked = state.ships.some((s) => s.planet === p.id && s.side !== p.owner);
      gl.uniform1f(P.u.uStrength, attacked ? strength : 1);
      // the burns stay on a new owner's world and heal with its strength
      const healed = Math.min(1, (tick - (world?.captured ?? -1e9)) / 200);
      gl.uniform1f(P.u.uDamage, Math.max(0, 1 - strength) * (attacked ? 1 : 1 - 0.72 * healed));
      gl.uniform3f(P.u.uOwner, ...TEAM[p.owner]);
      gl.uniform3f(P.u.uFire, ...(p.owner === 'blue' ? [0.12, 0.8, 2.2] : [2.6, 0.55, 0.08]));
      gl.uniform3f(P.u.uOld, ...TEAM[old]);
      gl.uniform1f(P.u.uSide, p.owner === 'blue' ? 1 : p.owner === 'red' ? 2 : 0);
      gl.uniform1f(P.u.uOldSide, old === 'blue' ? 1 : old === 'red' ? 2 : 0);
      gl.uniform1f(P.u.uWipe, wipe);
      gl.uniform2f(P.u.uFrom, ...(world?.from ?? [0, 0]));
      scarData.fill(0);
      scars[p.id].slice(-6).forEach((s, i) => scarData.set(s, i * 3));
      gl.uniform3fv(P.u.uScars, scarData);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // Trails and drive flames lie under the hulls.
    gl.useProgram(prog.trail.p);
    gl.uniform4f(prog.trail.u.uView, ...view);
    gl.bindVertexArray(trailBuf.vao);
    let n = upload(trailBuf, L.trail);
    if (n) gl.drawArrays(gl.TRIANGLES, 0, n);
    const F = prog.fx;
    gl.useProgram(F.p);
    gl.uniform4f(F.u.uView, ...view);
    gl.uniform1f(F.u.uPx, px);
    gl.bindVertexArray(fxBuf.vao);
    n = upload(fxBuf, L.under);
    if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);

    // Hulls, each with a dark edge so that it stands clear of the next.
    const S = prog.ship;
    gl.useProgram(S.p);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.uniform4f(S.u.uView, ...view);
    gl.uniform4fv(S.u.uLightPos, lightPos);
    gl.uniform3fv(S.u.uLightCol, lightCol);
    gl.uniform1f(S.u.uTick, tick);
    gl.uniform1f(S.u.uPx, px);
    hulls.forEach((hull, i) => {
      gl.bindVertexArray(hull.vao);
      const count = upload(hull.inst, L.ship[i]);
      if (!count) return;
      for (const edge of [1, 0]) {
        gl.uniform1f(S.u.uEdge, edge);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, hull.count, count);
      }
    });
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);

    gl.useProgram(F.p);
    gl.bindVertexArray(fxBuf.vao);
    n = upload(fxBuf, L.fx);
    if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    // Glow: down through smaller pictures and back up.
    gl.bindVertexArray(empty);
    gl.disable(gl.BLEND);
    gl.useProgram(prog.down.p);
    gl.uniform1i(prog.down.u.uT, 0);
    let from = scene;
    mips.forEach((m, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb);
      gl.viewport(0, 0, m.w, m.h);
      gl.bindTexture(gl.TEXTURE_2D, from.t);
      gl.uniform2f(prog.down.u.uTexel, 0.75 / from.w, 0.75 / from.h);
      gl.uniform1f(prog.down.u.uCut, i ? 0 : float ? 0.85 : 0.7);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = m;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(prog.up.p);
    gl.uniform1i(prog.up.u.uT, 0);
    for (let i = mips.length - 1; i > 0; i--) {
      const m = mips[i - 1], s = mips[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb);
      gl.viewport(0, 0, m.w, m.h);
      gl.bindTexture(gl.TEXTURE_2D, s.t);
      gl.uniform2f(prog.up.u.uTexel, 1 / s.w, 1 / s.h);
      gl.uniform1f(prog.up.u.uK, 0.72);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const C = prog.final;
    gl.useProgram(C.p);
    gl.bindTexture(gl.TEXTURE_2D, scene.t);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mips[0].t);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(C.u.uT, 0);
    gl.uniform1i(C.u.uB, 1);
    gl.uniform4f(C.u.uView, ...view);
    gl.uniform4fv(C.u.uWave, waveData);
    gl.uniform1f(C.u.uFlash, flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    buildUi(state);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const U = prog.ui;
    gl.useProgram(U.p);
    gl.uniform4f(U.u.uView, ...view);
    gl.uniform1f(U.u.uPx, fine);
    gl.bindTexture(gl.TEXTURE_2D, digits);
    gl.uniform1i(U.u.uT, 0);
    gl.bindVertexArray(uiBuf.vao);
    n = upload(uiBuf, L.ui);
    if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
  }

  // Use every program once, with something to draw, before the page is ready.
  function warm(state) {
    const fake = {
      // a path, so that the trail shader is used too
      ships: new Map([[-1, { angle: 0, bank: 0, born: 0, hit: -99, flying: state.tick, n: 12, path: Float32Array.from({ length: TRAIL * 2 }, (_, i) => i * 3) }]]),
      worlds: [], shots: [{ side: 'blue', x: 0, y: 0, tx: 9, ty: 9, born: state.tick, seed: 0.5, target: 1 }],
      blasts: [{ x: 5, y: 5, vx: 0, vy: 0, side: 'red', born: state.tick - 10, seed: 3, big: 1.5 }], falls: [], launches: [], bombs: [],
    };
    const one = { ...state, ships: [...state.ships, { id: -1, side: 'red', planet: null, x: 3, y: 3, heading: 0 }] };
    draw(one, fake);
    draw(state, { ...fake, shots: [], blasts: [] });
    gl.finish();
  }

  window.addEventListener('resize', () => { size = ''; });

  return {
    draw, warm,
    look(x, y, width) {
      view = [x, y, width, (width * 720) / 1280];
      close = width < 1279;
    },
  };
}

// Our own figures, stroked with cut corners, drawn once into a texture.
function digitTexture(gl) {
  const cw = 88, ch = 128;
  const c = document.createElement('canvas');
  c.width = cw * 10; c.height = ch;
  const g = c.getContext('2d');
  // points on a grid 4 wide and 6 high
  const GLYPH = [
    ['10 30 41 45 36 16 05 01 10'],
    ['11 20 26', '06 46'],
    ['01 10 30 41 42 06 46'],
    ['00 30 41 42 33 13', '33 44 45 36 06'],
    ['30 04 44', '30 36'],
    ['40 00 03 33 44 45 36 06'],
    ['30 10 01 05 16 36 45 44 33 03'],
    ['00 40 41 16'],
    ['10 30 41 42 33 13 02 01 10', '13 04 05 16 36 45 44 33'],
    ['43 13 02 01 10 30 41 45 36 16'],
  ];
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let d = 0; d < 10; d++) {
    const path = new Path2D();
    for (const line of GLYPH[d]) {
      line.split(' ').forEach((p, i) => {
        const x = d * cw + 20 + Number(p[0]) * 12, y = 22 + Number(p[1]) * 14;
        if (i) path.lineTo(x, y); else path.moveTo(x, y);
      });
    }
    g.strokeStyle = '#000'; g.lineWidth = 30; g.stroke(path);
    g.strokeStyle = '#0f0'; g.lineWidth = 14; g.stroke(path);
  }
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
