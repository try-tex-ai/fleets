// The frame: every pass, every buffer and every uniform, in draw order.
//
//   const pipe = createPipeline(gl, canvas);
//   pipe.resize(w, h);
//   pipe.render({ state, fx, camera, tick, fade });
//
// Camera: {x, y, w} is the part of the 1280x720 map that fills the canvas,
// and the height follows the canvas's own shape.

import { program, use, quadVAO, drawQuads, drawFullscreen, makeTarget, freeTarget, bindTarget, bindTexture } from './gl.js';
import * as S from './shaders.js';
import { FLAT, SIDE_ORDER } from './colours.js';
import { DIGITS, MAX_SEGMENTS, ADVANCE, STROKE, segmentsOf } from './glyphs.js';
import { RULES } from '../../game/rules/index.js';

const MAX_PLANETS = 16;
const MAX_SHIPS = 900;
const MAX_FX = 1200;
const MAX_TEXT = 400;
const MAX_TRAIL = MAX_SHIPS;

const PAL = 9;
const LIGHT = (() => {
  const v = [-0.46, -0.62, 0.64];
  const n = Math.hypot(...v);
  return new Float32Array(v.map((x) => x / n));
})();
const ATLAS = { w: 128, h: 160, n: 10 };

export function createPipeline(gl, canvas) {
  const progs = {
    nebula: program(gl, S.FULL_VERT, S.NEBULA_FRAG, 'nebula'),
    stars: program(gl, S.FULL_VERT, S.STARS_FRAG, 'stars'),
    planet: program(gl, S.PLANET_VERT, S.PLANET_FRAG, 'planet'),
    ship: program(gl, S.SHIP_VERT, S.SHIP_FRAG, 'ship'),
    trail: program(gl, S.TRAIL_VERT, S.TRAIL_FRAG, 'trail'),
    fx: program(gl, S.FX_VERT, S.FX_FRAG, 'fx'),
    shield: program(gl, S.SHIELD_VERT, S.SHIELD_FRAG, 'shield'),
    text: program(gl, S.TEXT_VERT, S.TEXT_FRAG, 'text'),
    bake: program(gl, S.FULL_VERT, S.BAKE_FRAG, 'bake'),
    bright: program(gl, S.FULL_VERT, S.BRIGHT_FRAG, 'bright'),
    blur: program(gl, S.FULL_VERT, S.BLUR_FRAG, 'blur'),
    composite: program(gl, S.FULL_VERT, S.COMPOSITE_FRAG, 'composite'),
  };

  const emptyVAO = gl.createVertexArray();

  // The numerals, baked once into a distance-field atlas.
  const atlas = makeAtlas(gl, progs.bake);

  // Instanced buffers, one per pass, sized for the most the game shows.
  const planetPos = new Float32Array(MAX_PLANETS * 4);
  const planetInfo = new Float32Array(MAX_PLANETS * 4);
  const planetExtra = new Float32Array(MAX_PLANETS * 4);
  const shipPos = new Float32Array(MAX_SHIPS * 4);
  const shipState = new Float32Array(MAX_SHIPS * 4);
  const trailShip = new Float32Array(MAX_TRAIL * 4);
  const trailPath = new Float32Array(MAX_TRAIL * 4);
  const trailStyle = new Float32Array(MAX_TRAIL * 4);
  const fxA = new Float32Array(MAX_FX * 4);
  const fxB = new Float32Array(MAX_FX * 4);
  const fxC = new Float32Array(MAX_FX * 4);
  const shieldPos = new Float32Array(MAX_PLANETS * 4);
  const shieldInfo = new Float32Array(MAX_PLANETS * 4);
  const textBox = new Float32Array(MAX_TEXT * 4);
  const textGlyph = new Float32Array(MAX_TEXT * 4);
  const textStyle = new Float32Array(MAX_TEXT * 4);

  const vaos = {
    planet: quadVAO(gl, [
      { location: 1, size: 4, data: planetPos },
      { location: 2, size: 4, data: planetInfo },
      { location: 3, size: 4, data: planetExtra },
    ]),
    ship: quadVAO(gl, [
      { location: 1, size: 4, data: shipPos },
      { location: 2, size: 4, data: shipState },
    ]),
    trail: quadVAO(gl, [
      { location: 1, size: 4, data: trailShip },
      { location: 2, size: 4, data: trailPath },
      { location: 3, size: 4, data: trailStyle },
    ]),
    fx: quadVAO(gl, [
      { location: 1, size: 4, data: fxA },
      { location: 2, size: 4, data: fxB },
      { location: 3, size: 4, data: fxC },
    ]),
    shield: quadVAO(gl, [
      { location: 1, size: 4, data: shieldPos },
      { location: 2, size: 4, data: shieldInfo },
    ]),
    text: quadVAO(gl, [
      { location: 1, size: 4, data: textBox },
      { location: 2, size: 4, data: textGlyph },
      { location: 3, size: 4, data: textStyle },
    ]),
  };

  let scene = null;
  let nebula = null;
  let bloomA = null;
  let bloomB = null;
  let tempA = null;
  let tempB = null;
  let width = 1;
  let height = 1;

  function resize(w, h) {
    width = Math.max(2, Math.round(w));
    height = Math.max(2, Math.round(h));
    for (const t of [scene, nebula, bloomA, bloomB, tempA, tempB]) freeTarget(gl, t);
    scene = makeTarget(gl, width, height, true);
    nebula = makeTarget(gl, Math.ceil(width / 2), Math.ceil(height / 2), false);
    const qw = Math.ceil(width / 4), qh = Math.ceil(height / 4);
    bloomA = makeTarget(gl, qw, qh, true);
    tempA = makeTarget(gl, qw, qh, true);
    const ew = Math.ceil(width / 8), eh = Math.ceil(height / 8);
    bloomB = makeTarget(gl, ew, eh, true);
    tempB = makeTarget(gl, ew, eh, true);
  }

  function cameraOf(camera) {
    const aspect = width / height;
    const w = camera.w;
    const h = w / aspect;
    return { x: camera.x, y: camera.y, hw: w / 2, hh: h / 2, pixel: w / width };
  }

  const ownerIndex = (owner) => (owner === 'blue' ? 0 : owner === 'red' ? 1 : 2);
  const glowOf = (side) => FLAT.glow[ownerIndex(side)];
  const trimOf = (side) => FLAT.trim[ownerIndex(side)];
  const engineOf = (side) => FLAT.engine[ownerIndex(side)];

  function render(frame) {
    const { state, fx, tick } = frame;
    const cam = cameraOf(frame.camera);
    const view = [cam.x, cam.y, cam.hw, cam.hh];
    const hud = frame.hud !== false;

    // ---- instanced data, written straight into the arrays ------------------
    let np = 0, ns = 0, nt = 0, nf = 0, nx = 0, ntxt = 0;
    const counts = { blue: new Array(state.planets.length).fill(0), red: new Array(state.planets.length).fill(0), neutral: new Array(state.planets.length).fill(0) };
    for (const s of state.ships) {
      if (s.planet !== null) counts[s.side][s.planet]++;
    }

    for (const p of state.planets) {
      const owner = ownerIndex(p.owner);
      const i = np * 4;
      planetPos[i] = p.x; planetPos[i + 1] = p.y; planetPos[i + 2] = p.radius; planetPos[i + 3] = owner;
      planetInfo[i] = p.size; planetInfo[i + 1] = (p.id * 2.399) % 7; planetInfo[i + 2] = p.strength / p.maxStrength;
      planetInfo[i + 3] = fx.planetFlash?.(p.id) ?? 0;
      planetExtra[i] = (p.id * 5 + 3) % PAL; planetExtra[i + 1] = p.size >= 3 ? 1 : 0;
      planetExtra[i + 2] = 0; planetExtra[i + 3] = 0;
      np++;
      if (p.shield) {
        const j = nx * 4;
        shieldPos[j] = p.x; shieldPos[j + 1] = p.y; shieldPos[j + 2] = p.radius; shieldPos[j + 3] = ownerIndex(p.shield.side);
        const left = (p.shield.until - tick) / (RULES.shieldSeconds / (1 / 60));
        shieldInfo[j] = Math.max(0, Math.min(1, left)); shieldInfo[j + 1] = p.id;
        shieldInfo[j + 2] = 0; shieldInfo[j + 3] = 0;
        nx++;
      }
    }

    for (const s of state.ships) {
      const side = ownerIndex(s.side);
      const i = ns * 4;
      shipPos[i] = s.x; shipPos[i + 1] = s.y; shipPos[i + 2] = s.heading; shipPos[i + 3] = side;
      const hurt = Math.max(0, Math.min(1, s.hp / 10));
      shipState[i] = hurt;
      shipState[i + 1] = Math.max(0, 1 - (tick - (fx.hit?.(s.id) ?? -999)) / 7);
      shipState[i + 2] = s.planet !== null && state.planets[s.planet].shield ? 1 : 0;
      shipState[i + 3] = (s.id * 0.618) % 1;
      ns++;

      const t = nt * 4;
      trailShip[t] = s.x; trailShip[t + 1] = s.y; trailShip[t + 2] = s.heading;
      trailShip[t + 3] = s.planet === null ? 1 : 0;
      const glow = FLAT.trail[side];
      const dir = s.side === 'blue' ? 1 : s.side === 'red' ? -1 : 0;
      if (s.planet !== null) {
        const p = state.planets[s.planet];
        trailPath[t] = p.x; trailPath[t + 1] = p.y; trailPath[t + 2] = p.radius + s.lane; trailPath[t + 3] = s.angle;
      } else {
        trailPath[t] = 0; trailPath[t + 1] = 0; trailPath[t + 2] = 0; trailPath[t + 3] = 0;
      }
      trailStyle[t] = glow[0]; trailStyle[t + 1] = glow[1]; trailStyle[t + 2] = glow[2]; trailStyle[t + 3] = dir;
      nt++;
    }

    // The four most recent explosions, as light for the worlds and hulls.
    const lights = [];
    for (const e of fx.list()) {
      if (e.type !== 'died' && e.type !== 'captured') continue;
      const age = tick - e.born;
      if (age < 0 || age > 26) continue;
      const life = e.type === 'died' ? 34 : 62;
      const power = (e.type === 'died' ? 0.85 : 2.6) * (1 - age / life) * (1 - age / life);
      lights.push({ x: e.x, y: e.y, power, type: e.type });
    }
    lights.sort((a, b) => b.power - a.power);
    const lightData = new Float32Array(16);
    const lightCol = new Float32Array(12);
    for (let i = 0; i < 4; i++) {
      const l = lights[i];
      if (l) {
        lightData[i * 4] = l.x; lightData[i * 4 + 1] = l.y; lightData[i * 4 + 2] = 0;
        lightData[i * 4 + 3] = l.power;
        const c = FLAT.engine[l.type === 'died' ? 1 : 0];
        lightCol[i * 3] = c[0]; lightCol[i * 3 + 1] = c[1]; lightCol[i * 3 + 2] = c[2];
      } else {
        lightData[i * 4 + 3] = 0;
      }
    }

    for (const e of fx.list()) {
      const age = tick - e.born;
      const life = e.type === 'shot' ? 8 : e.type === 'died' ? 34 : e.type === 'captured' ? 62 : e.type === 'launch' ? 30 : 26;
      if (age < 0 || age >= life) continue;
      const i = nf * 4;
      let kind = 0;
      let size = 3;
      let colour = trimOf(e.side);
      if (e.type === 'shot') { kind = 0; size = 3.2; }
      else if (e.type === 'died') { kind = 1; size = 26; colour = FLAT.engine[ownerIndex(e.side)]; }
      else if (e.type === 'captured') { kind = 2; size = e.radius * 2.6; colour = trimOf(e.side); }
      else if (e.type === 'launch') { kind = 3; size = 5; colour = glowOf(e.side); }
      else if (e.type === 'shieldEnd') { kind = 4; size = e.radius + 20; colour = trimOf(e.side); }
      fxA[i] = e.x; fxA[i + 1] = e.y; fxA[i + 2] = 0; fxA[i + 3] = kind;
      fxB[i] = e.tx ?? e.x; fxB[i + 1] = e.ty ?? e.y; fxB[i + 2] = age; fxB[i + 3] = life;
      fxC[i] = colour[0]; fxC[i + 1] = colour[1]; fxC[i + 2] = colour[2]; fxC[i + 3] = size;
      nf++;
    }

    // ---- words and marks ---------------------------------------------------
    const pushText = (x, y, w, h, cell, kind, fill, rgb, outline) => {
      const i = ntxt * 4;
      textBox[i] = x; textBox[i + 1] = y; textBox[i + 2] = w / 2; textBox[i + 3] = h / 2;
      textGlyph[i] = cell; textGlyph[i + 1] = kind; textGlyph[i + 2] = fill; textGlyph[i + 3] = 0;
      textStyle[i] = rgb[0]; textStyle[i + 1] = rgb[1]; textStyle[i + 2] = rgb[2]; textStyle[i + 3] = outline;
      ntxt++;
    };
    const number = (value, x, y, height, rgb, outline) => {
      const text = String(value);
      const w = text.length * ADVANCE * height;
      pushText(x, y + height * 0.03, w + height * 0.5, height * 1.15, 0, 3, 0.62, [0.02, 0.025, 0.045], 0);
      let cx = x - w / 2 + (ADVANCE * height) / 2;
      for (const ch of text) {
        pushText(cx, y, 0.9 * height, height, Number(ch), 0, 0, rgb, outline);
        cx += ADVANCE * height;
      }
    };

    if (hud) {
      // A thin line along the top: whose fleets are heavier, at a glance.
      const blue = state.ships.filter((s) => s.side === 'blue').length + state.planets.filter((p) => p.owner === 'blue').length * 12;
      const red = state.ships.filter((s) => s.side === 'red').length + state.planets.filter((p) => p.owner === 'red').length * 12;
      const share = blue + red > 0 ? blue / (blue + red) : 0.5;
      const x0 = 250, x1 = 1030, y = 17, hgt = 3.4;
      pushText((x0 + x1) / 2, y, x1 - x0, hgt, 0, 2, 0, [0.05, 0.06, 0.09], 0);
      const split = x0 + (x1 - x0) * share;
      pushText((x0 + split) / 2, y, Math.max(1, split - x0), hgt, 0, 2, 1, FLAT.trim[0], 0);
      pushText((split + x1) / 2, y, Math.max(1, x1 - split), hgt, 0, 2, 1, FLAT.trim[1], 0);
      pushText(split, y, 7, 7, 0, 1, 1, [0.92, 0.95, 1.0], 0);
    }

    for (const p of state.planets) {
      const own = counts[p.owner][p.id];
      let other = null;
      for (const side of ['blue', 'red', 'neutral']) {
        if (side !== p.owner && counts[side][p.id] > 0 && (!other || counts[side][p.id] > counts[other][p.id])) other = side;
      }
      const rgb = [0.96, 0.98, 1.0];
      if (other) {
        number(own, p.x, p.y - 14, 26, rgb, 1);
        number(counts[other][p.id], p.x, p.y + 15, 26, FLAT.trim[ownerIndex(other)], 1);
      } else {
        number(own, p.x, p.y + 1, 26, rgb, 1);
      }
      // Build: one pip per size, filled while the world still makes ships.
      const full = (p.owner === 'blue' || p.owner === 'red') && own >= RULES.capacityPerSize * p.size;
      const rate = state.buildRate?.[p.owner] ?? 1;
      const tagY = p.y + p.radius + 34;
      for (let k = 0; k < p.size; k++) {
        const px = p.x + (k - (p.size - 1) / 2) * 15;
        pushText(px, tagY, 8, 8, 0, 1, full ? 1 : rate, full ? [0.95, 0.97, 1.0] : FLAT.trim[ownerIndex(p.owner)], 0);
      }
    }

    // ---- pass 1: space, at half resolution ----------------------------------
    bindTarget(gl, nebula);
    gl.disable(gl.BLEND);
    let u = use(gl, progs.nebula);
    gl.uniform4fv(u.uView, view);
    gl.uniform2f(u.uOut, nebula.width, nebula.height);
    gl.uniform1f(u.uSeed, state.seed % 97);
    drawFullscreen(gl);

    // ---- pass 2: stars over it, into the scene ----------------------------
    bindTarget(gl, scene);
    u = use(gl, progs.stars);
    gl.uniform4fv(u.uView, view);
    gl.uniform2f(u.uScreen, width, height);
    gl.uniform1f(u.uPixel, cam.pixel);
    gl.uniform1i(u.uNebula, bindTexture(gl, 0, nebula.tex));
    drawFullscreen(gl);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // ---- pass 3: worlds ----------------------------------------------------
    u = use(gl, progs.planet);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPixel, cam.pixel);
    gl.uniform1f(u.uTick, tick);
    gl.uniform3fv(u.uLight, LIGHT);
    gl.uniform3fv(u.uGlow, new Float32Array(FLAT.glow.flat()));
    gl.uniform3fv(u.uTrim, new Float32Array(FLAT.trim.flat()));
    gl.uniform3fv(u.uPalA, paletteA());
    gl.uniform3fv(u.uPalB, paletteB());
    gl.uniform4fv(u.uLights, lightData);
    upload(vaos.planet, [planetPos, planetInfo, planetExtra], np);
    drawQuads(gl, vaos.planet, np);

    // ---- pass 4: wakes ----------------------------------------------------
    u = use(gl, progs.trail);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPixel, cam.pixel);
    upload(vaos.trail, [trailShip, trailPath, trailStyle], nt);
    gl.blendFunc(gl.ONE, gl.ONE);
    drawQuads(gl, vaos.trail, nt);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // ---- pass 5: ships ----------------------------------------------------
    u = use(gl, progs.ship);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPixel, cam.pixel);
    gl.uniform1f(u.uTick, tick);
    gl.uniform3fv(u.uLight, LIGHT);
    gl.uniform3fv(u.uHull, new Float32Array(FLAT.hull.flat()));
    gl.uniform3fv(u.uHullDark, new Float32Array(FLAT.hullDark.flat()));
    gl.uniform3fv(u.uTrim, new Float32Array(FLAT.trim.flat()));
    gl.uniform3fv(u.uEngine, new Float32Array(FLAT.engine.flat()));
    gl.uniform3fv(u.uGlow, new Float32Array(FLAT.glow.flat()));
    gl.uniform4fv(u.uLights, lightData);
    upload(vaos.ship, [shipPos, shipState], ns);
    drawQuads(gl, vaos.ship, ns);

    // ---- pass 6: what just happened ---------------------------------------
    u = use(gl, progs.fx);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPixel, cam.pixel);
    gl.uniform1f(u.uTick, tick);
    upload(vaos.fx, [fxA, fxB, fxC], nf);
    drawQuads(gl, vaos.fx, nf);

    // ---- pass 7: shields --------------------------------------------------
    u = use(gl, progs.shield);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPixel, cam.pixel);
    gl.uniform1f(u.uTick, tick);
    gl.uniform3fv(u.uTrim, new Float32Array(FLAT.trim.flat()));
    gl.uniform3fv(u.uGlow, new Float32Array(FLAT.glow.flat()));
    upload(vaos.shield, [shieldPos, shieldInfo], nx);
    drawQuads(gl, vaos.shield, nx);

    // ---- pass 8: counts and marks, over the ships -------------------------
    u = use(gl, progs.text);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPixel, cam.pixel);
    gl.uniform1i(u.uAtlas, bindTexture(gl, 0, atlas.tex));
    upload(vaos.text, [textBox, textGlyph, textStyle], ntxt);
    drawQuads(gl, vaos.text, ntxt);

    // ---- bloom ------------------------------------------------------------
    gl.disable(gl.BLEND);
    bindTarget(gl, bloomA);
    u = use(gl, progs.bright);
    gl.uniform1i(u.uScene, bindTexture(gl, 0, scene.tex));
    gl.uniform1f(u.uThreshold, 1.05);
    drawFullscreen(gl);

    u = use(gl, progs.blur);
    gl.uniform1i(u.uTex, bindTexture(gl, 0, bloomA.tex));
    gl.uniform2f(u.uStep, 1.5 / bloomA.width, 0);
    bindTarget(gl, tempA);
    drawFullscreen(gl);
    gl.uniform1i(u.uTex, bindTexture(gl, 0, tempA.tex));
    gl.uniform2f(u.uStep, 0, 1.5 / bloomA.height);
    bindTarget(gl, bloomA);
    drawFullscreen(gl);

    gl.uniform1i(u.uTex, bindTexture(gl, 0, bloomA.tex));
    gl.uniform2f(u.uStep, 2.0 / bloomA.width, 0);
    bindTarget(gl, tempB);
    drawFullscreen(gl);
    gl.uniform1i(u.uTex, bindTexture(gl, 0, tempB.tex));
    gl.uniform2f(u.uStep, 0, 2.0 / bloomA.height);
    bindTarget(gl, bloomB);
    drawFullscreen(gl);

    // ---- the last pass: tone, grade, grain --------------------------------
    bindTarget(gl, null);
    gl.viewport(0, 0, width, height);
    u = use(gl, progs.composite);
    gl.uniform1i(u.uScene, bindTexture(gl, 0, scene.tex));
    gl.uniform1i(u.uBloomA, bindTexture(gl, 1, bloomA.tex));
    gl.uniform1i(u.uBloomB, bindTexture(gl, 2, bloomB.tex));
    gl.uniform2f(u.uScreen, width, height);
    gl.uniform1f(u.uTick, tick);
    gl.uniform1f(u.uFade, frame.fade ?? 1);
    gl.uniform1f(u.uRaw, frame.raw ? 1 : 0);
    drawFullscreen(gl);
    gl.bindVertexArray(null);
  }

  function upload(vao, arrays, count) {
    for (let i = 0; i < arrays.length; i++) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vao.buffers[i].buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, arrays[i].subarray(0, count * 4));
    }
  }

  // Draw one frame of nothing in particular, so that every shader is made and
  // used before the page says it is ready.
  function warm() {
    const wasW = width, wasH = height;
    resize(64, 36);
    const state = {
      planets: [{ id: 0, x: 640, y: 360, radius: 30, size: 3, owner: 'blue', strength: 10, maxStrength: 10, shield: { side: 'blue', until: 900 } }],
      ships: [{ id: 1, x: 640, y: 360, heading: 0.3, side: 'red', hp: 10, planet: null, lane: 10, angle: 0 }],
      seed: 3,
    };
    const fx = {
      list: () => [
        { type: 'shot', side: 'blue', x: 600, y: 300, tx: 620, ty: 320, born: 0 },
        { type: 'died', side: 'red', x: 650, y: 340, born: 0 },
        { type: 'captured', side: 'blue', x: 600, y: 320, radius: 30, born: 0 },
        { type: 'launch', side: 'blue', x: 600, y: 320, tx: 700, ty: 300, born: 0 },
        { type: 'shieldEnd', side: 'blue', x: 600, y: 320, radius: 30, born: 0 },
      ],
      hit: () => -999,
      planetFlash: () => 0.5,
    };
    render({ state, fx, camera: { x: 640, y: 360, w: 1280 }, tick: 4, fade: 1, hud: true });
    resize(wasW, wasH);
  }

  return { resize, render, warm, atlas };
}

const paletteA = () => {
  const out = new Float32Array(27);
  const list = [
    [0.34, 0.24, 0.13], [0.16, 0.26, 0.30], [0.32, 0.17, 0.12], [0.26, 0.30, 0.18],
    [0.40, 0.41, 0.44], [0.22, 0.19, 0.30], [0.34, 0.24, 0.18], [0.15, 0.24, 0.21], [0.42, 0.31, 0.16],
  ];
  list.forEach((c, i) => out.set(c, i * 3));
  return out;
};
const paletteB = () => {
  const out = new Float32Array(27);
  const list = [
    [0.55, 0.42, 0.26], [0.30, 0.44, 0.48], [0.56, 0.30, 0.22], [0.46, 0.50, 0.32],
    [0.62, 0.63, 0.66], [0.38, 0.33, 0.52], [0.56, 0.42, 0.32], [0.28, 0.42, 0.36], [0.66, 0.50, 0.28],
  ];
  list.forEach((c, i) => out.set(c, i * 3));
  return out;
};

function makeAtlas(gl, bake) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, ATLAS.w * ATLAS.n, ATLAS.h, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.disable(gl.BLEND);
  const u = use(gl, bake);
  gl.uniform1f(u.uStroke, STROKE);
  const segs = new Float32Array(MAX_SEGMENTS * 4);
  DIGITS.forEach((digit, cell) => {
    const seg = segmentsOf(digit);
    segs.fill(0);
    seg.forEach((s, i) => segs.set(s, i * 4));
    gl.uniform4fv(u.uSeg, segs);
    gl.uniform1i(u.uCount, seg.length);
    gl.viewport(cell * ATLAS.w, 0, ATLAS.w, ATLAS.h);
    drawFullscreen(gl);
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);
  gl.viewport(0, 0, 1, 1);
  return { tex };
}
