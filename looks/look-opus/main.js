// Fleets as look-opus draws it. Plays a scene of game/scenes.js through the
// real rules and draws it with WebGL2.
//
//   ?scene=NAME&seed=N          plays it from two seconds before its moment,
//                               over and over. A tap goes close and back.
//   ?scene=NAME&seed=N&step=1   stands still; window.fleets moves it.
//   window.fleets = {ready, tick, advance(n), look(x, y, width)}

import { step } from '../../game/rules/index.js';
import { SCENES, startScene } from '../../game/scenes.js';
import { start } from './gl.js';
import { digits, CELL } from './digits.js';
import { HULL_FS, HULL_CELL, ROLLS } from './hulls.js';
import { theatre, follow, stage, WHO } from './theatre.js';
import * as S from './shaders.js';

const W = 1280, H = 720;
// The moment of each scene, how long to play, its seed, and where to go close:
// scenes.json, which a page of its own cannot count on reading.
const MOMENTS = {
  'wide-battle': [5640, 300, 16], 'planet-close': [5200, 360, 16, [10, 288, 260]], 'planet-taken': [7735, 330, 16, [800, 225, 480]],
  chain: [8990, 300, 16, [400, 115, 480]], 'last-planet': [9250, 330, 16], ships: [8834, 240, 16, [560, 240, 240]], crowd: [150, 480, 16],
  battle: [590, 300, 1], capture: [667, 240, 1], shield: [400, 300, 1], opening: [0, 300, 1], start: [0, 300, 1],
};
const KIND = [0, 3, 4, 5, 1, 3, 4, 5, 2]; // what each planet of the map is made of

const params = new URLSearchParams(location.search);
const name = params.get('scene') ?? 'chain', stepping = params.get('step') === '1';
if (!SCENES[name]) throw new Error(`No scene '${name}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
const [moment, lasts, itsSeed, near] = MOMENTS[name] ?? [0, 300, 1];
const seed = Number.parseInt(params.get('seed') ?? '', 10) || itsSeed;

const canvas = document.getElementById('map');
const { gl, program, target, into, full, quads, blend } = start(canvas);

const P = {};
for (const [k, vs, fs] of [
  ['tile', S.FULL_VS, S.TILE_FS], ['hull', S.FULL_VS, HULL_FS], ['sky', S.FULL_VS, S.SKY_FS], ['back', S.FULL_VS, S.BACK_FS],
  ['light', S.LIGHT_VS, S.LIGHT_FS], ['planet', S.PLANET_VS, S.PLANET_FS], ['trail', S.TRAIL_VS, S.TRAIL_FS], ['ship', S.SHIP_VS, S.SHIP_FS],
  ['fx', S.FX_VS, S.FX_FS], ['down', S.FULL_VS, S.DOWN_FS], ['up', S.FULL_VS, S.UP_FS], ['film', S.FULL_VS, S.FILM_FS], ['text', S.TEXT_VS, S.TEXT_FS],
]) P[k] = program(vs, fs);

// Made once: the noise, the hulls, the numbers.
const tile = target(512, 512, { hdr: false, mips: true, repeat: true });
into(tile); blend('off'); P.tile.use({}); full(); tile.mip();
const hulls = target(HULL_CELL[0] * 2, HULL_CELL[1] * ROLLS, { hdr: false, count: 2, mips: true });
into(hulls); P.hull.use({}); full(); hulls.mip();
const glyphs = digits(gl);

const out = { lights: quads(2, 2400), trails: quads(3, 9000), ships: quads(3, 1200), smoke: quads(3, 700), fire: quads(3, 700), fx: quads(3, 5000) };
const planets = quads(3, 32), text = quads(3, 200);

let view = [0, 0, W, H], sized = '', T = null, sky = null, skyFor = '';
const same = '0,0,1280,720';

function resize() {
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  const w = Math.max(16, Math.round(r.width * dpr)), h = Math.max(9, Math.round(r.height * dpr));
  if (sized === `${w}x${h}`) return;
  sized = `${w}x${h}`;
  canvas.width = w; canvas.height = h;
  if (T) for (const t of [T.scene, T.light, ...T.bloom]) t.drop();
  sky?.drop();
  T = { scene: target(w, h), light: target(Math.ceil(w / 4), Math.ceil(h / 4)), bloom: [] };
  for (let i = 0, a = w, b = h; i < 5; i++) { a = Math.max(2, Math.ceil(a / 2)); b = Math.max(2, Math.ceil(b / 2)); T.bloom.push(target(a, b)); }
  sky = target(w, h); skyFor = '';
}

function number(n, x, y, size, c) {
  const s = String(n), k = size / 44, wide = 37 * k;
  [...s].forEach((d, i) => text.add(x + (i - (s.length - 1) / 2) * wide, y, CELL.w / 2 * k, CELL.h / 2 * k, +d, 0, 0, 0, ...c, 1));
}
const INKS = [[0.80, 0.93, 1], [1, 0.86, 0.80], [0.80, 0.82, 0.86]], BARS = [[0.16, 0.56, 1], [1, 0.2, 0.14], [0.5, 0.53, 0.58]];

let drawn = false;
function draw() {
  drawn = true;
  resize();
  const th = play.th, state = play.state, t = th.t, dot1 = view[2] / canvas.width;
  for (const k in out) out[k].clear();
  const waves = stage(th, state, out);
  while (waves.length < 3) waves.push([0, 0, 0, 0]);
  planets.clear(); text.clear();
  const whole = view.join() === same, total = [0, 0, 0];
  for (const p of state.planets) {
    const c = [0, 0, 0], who = WHO[p.owner], took = th.taken[p.id];
    for (const s of state.ships) if (s.planet === p.id) c[WHO[s.side]]++;
    const foes = who === 0 ? 1 : who === 1 ? 0 : c[0] >= c[1] ? 0 : 1;
    planets.add(p.x, p.y, p.radius, KIND[p.id] ?? 5, who, took ? took.from : who, took ? t - took.t : 999, p.strength / p.maxStrength, th.siege[p.id] ?? 0, p.shield ? 1 : 0, p.id * 0.77 + 0.3, c[foes]);
    const big = (p.size === 1 ? 24 : 29) * (view[2] / W) ** 0.32; // close to, a number leaves the ground in view
    if (c[foes]) { number(c[who], p.x, p.y - big * 0.5, big * 0.86, INKS[who]); number(c[foes], p.x, p.y + big * 0.62, big * 0.86, BARS[foes].map((v) => v * 0.75 + 0.25)); } else number(c[who], p.x, p.y, big, INKS[who]);
  }
  if (whole) { // who is winning: every ship of each side, as one bar
    for (const s of state.ships) total[WHO[s.side]]++;
    const all = Math.max(1, total[0] + total[1]), b = 300 * total[0] / all, y = 26;
    text.add(640, y, 154, 5.5, -1, 0, 0, 0, 0.01, 0.015, 0.03, 0.7);
    if (total[0]) text.add(490 + b / 2 - 1, y, Math.max(3, b / 2 - 1), 3, -1, 0, 0, 0, ...BARS[0], 1);
    if (total[1]) text.add(490 + b + (300 - b) / 2 + 1, y, Math.max(3, (300 - b) / 2 - 1), 3, -1, 0, 0, 0, ...BARS[1], 1);
    number(total[0], 455, y, 21, BARS[0].map((v) => v * 0.7 + 0.3)); number(total[1], 825, y, 21, BARS[1].map((v) => v * 0.7 + 0.3));
  }
  for (const k in out) out[k].send();
  planets.send(); text.send();

  if (skyFor !== view.join()) { skyFor = view.join(); into(sky); blend('off'); P.sky.use({ view, dot1 }); full(); }
  const light = T.light.tex, tl = tile.tex;
  into(T.light); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  blend('add'); P.light.use({ view }); out.lights.draw();

  into(T.scene); blend('off'); P.back.use({ sky: sky.tex, light, tile: tl, view, t }); full();
  blend('over');
  P.planet.use({ view, light, tile: tl, t, dot1 }); planets.draw();
  P.trail.use({ view }); out.trails.draw();
  P.fx.use({ view, tile: tl, light, dot1 }); out.smoke.draw();
  P.ship.use({ view, light, face: hulls.all[0], made: hulls.all[1], tile: tl, t }); out.ships.draw();
  P.fx.use({ view, tile: tl, light, dot1 }); out.fire.draw(); out.fx.draw();

  blend('off');
  let from = T.scene;
  T.bloom.forEach((b, i) => { into(b); P.down.use({ src: from.tex, px: [1 / from.w, 1 / from.h], first: i ? 0 : 1 }); full(); from = b; });
  blend('add');
  for (let i = T.bloom.length - 1; i > 0; i--) { const s = T.bloom[i], d = T.bloom[i - 1]; into(d); P.up.use({ src: s.tex, px: [1 / s.w, 1 / s.h], gain: 0.8 }); full(); }
  into(null, canvas.width, canvas.height); blend('off');
  P.film.use({ scene: T.scene.tex, bloom: T.bloom[0].tex, view, t, w0: waves[0], w1: waves[1], w2: waves[2] }); full();
  blend('over'); P.text.use({ view, glyphs, dot1 }); text.draw();
}

const opening = startScene(name, seed);
let play = { state: opening, th: theatre(opening) };
function run(n) {
  for (let i = 0; i < n; i++) {
    const { state, th } = play;
    follow(th, state, state.over ? [] : step(state, SCENES[name].orders(state)));
  }
}

const fleets = {
  ready: false,
  get tick() { return play.th.t; },
  advance(n) { run(n); draw(); return play.th.t; },
  look(x, y, width) { view = [x, y, width, width * H / W]; },
};
window.fleets = fleets;

// Every shader draws something once before anyone waits for it.
for (const q of [...Object.values(out), planets, text]) { q.clear(); q.add(...new Array(12).fill(0).slice(0, q === out.lights ? 8 : 12)); q.send(); }
resize();
into(T.bloom[4]); blend('off'); // the full screen ones, on the smallest target
P.sky.use({ view, dot1: 1 }); full();
P.back.use({ sky: glyphs, light: glyphs, tile: tile.tex, view }); full();
P.down.use({ src: glyphs }); full(); P.up.use({ src: glyphs }); full(); P.film.use({ scene: glyphs, bloom: glyphs, view }); full();
blend('over');
for (const [p, q] of [['light', out.lights], ['planet', planets], ['trail', out.trails], ['ship', out.ships], ['fx', out.fx], ['text', text]]) { P[p].use({ view, dot1: 1, light: glyphs, tile: tile.tex, face: hulls.all[0], made: hulls.all[1], glyphs }); q.draw(); }

if (stepping) requestAnimationFrame(() => { if (!drawn) draw(); });
else {
  const first = Math.max(0, moment - 120), length = moment - first + lasts;
  run(first);
  const kept = structuredClone(play);
  play = structuredClone(kept);
  draw();
  let last = 0, owed = 0;
  const frame = (now) => {
    owed = Math.min(5, owed + (last ? (now - last) * 0.06 : 0)); last = now;
    const n = Math.floor(owed + 1e-3); owed -= n;
    if (play.th.t >= first + length) play = structuredClone(kept);
    if (n > 0 || sized === '') { run(n); draw(); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  if (near) canvas.addEventListener('click', () => { view = view.join() === same ? [near[0], near[1], near[2], near[2] * H / W] : [0, 0, W, H]; });
}
gl.finish();
fleets.ready = true;
