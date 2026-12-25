// This look's page. It plays a scene of the recorded match through the real
// rules and draws it with the pipeline beside it.
//
//   ?scene=NAME&seed=N&step=1   one standing still: window.fleets.advance(n)
//   ?scene=NAME&seed=N         plays it in real time, two seconds before its
//                              tick, over and over
//
// window.fleets = {ready, tick, advance(n), look(x, y, width)}

import { SCENES, startScene } from '../../game/scenes.js';
import { step, TICK, RULES } from '../../game/rules/index.js';
import { createContext } from './gl.js';
import { createPipeline } from './pipeline.js';
import { createEffects } from './effects.js';

const WIDTH = 1280;
const HEIGHT = 720;

// The moment each scene is filmed at, as scenes.json says, so that the real
// time loop can start two seconds before it.
const SCENE_TICKS = {
  opening: 0, battle: 590, capture: 667, start: 0, shield: 400,
  'wide-battle': 5640, 'planet-close': 5200, 'planet-taken': 7735,
  chain: 8990, 'last-planet': 9250, ships: 8834, crowd: 150,
};

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');
const stepMode = params.get('step') === '1';
if (sceneName !== null && !SCENES[sceneName]) {
  throw new Error(`No scene '${sceneName}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
}
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isSafeInteger(seedParam) ? seedParam : 1;
const sceneTick = SCENE_TICKS[sceneName] ?? 0;

const canvas = document.getElementById('game');
const gl = createContext(canvas);
const pipe = createPipeline(gl, canvas);
const fx = createEffects();

const camera = { x: WIDTH / 2, y: HEIGHT / 2, w: WIDTH };
let hud = true;
let state = null;

function newMatch() {
  state = sceneName ? startScene(sceneName, seed) : startScene('opening', seed);
  fx.clear(state.tick);
}

// One fixed step of a sixtieth of a second: orders in, events out.
function tickOnce() {
  if (!state.over) {
    const orders = sceneName ? SCENES[sceneName].orders(state) : [];
    fx.add(step(state, orders), state);
  }
  fx.tick();
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  pipe.resize(w, h);
}

function fadeAt(tick) {
  if (stepMode) return 1;
  const from = Math.max(0, sceneTick - 120);
  const into = Math.min(1, (tick - from) / 18);
  const out = Math.min(1, (sceneTick + 150 - tick) / 26);
  return Math.max(0, Math.min(into, out));
}

function draw() {
  pipe.render({ state, fx, camera, tick: state.tick, fade: fadeAt(state.tick), hud, noFx: params.get('nofx') === '1' });
}

// ---- a workbench, for looking at one hull close up ----------------------
const lab = params.get('lab');
if (lab) {
  const ships = [];
  const row = (side, y, heading) => {
    for (let i = 0; i < 3; i++) ships.push({ id: ships.length + 1, kind: 'fighter', side, x: 600 + i * 30, y, heading, hp: 10, planet: null, dest: null, lane: 10, angle: i, hidden: false });
  };
  row('blue', 330, 0.0);
  row('red', 360, 0.0);
  row('neutral', 390, 0.0);
  const labState = { planets: [], ships, seed: 4, buildRate: {} };
  const labFx = { list: () => [], hit: () => -999, planetFlash: () => 0 };
  resize();
  pipe.warm();
  resize();
  const w = Number(params.get('w') ?? 130);
  camera.x = 640; camera.y = 360; camera.w = w;
  hud = false;
  pipe.render({ state: labState, fx: labFx, camera, tick: 30, fade: 1, hud: false, raw: true });
  window.fleets = { ready: true, tick: 0, advance() { return 0; }, look() {} };
}

// ---- still, for the checks ------------------------------------------------
if (stepMode && !lab) {
  newMatch();
  resize();
  pipe.warm();
  resize();
  draw();
  window.fleets = {
    ready: true,
    tick: state.tick,
    advance(n) {
      for (let i = 0; i < n; i++) tickOnce();
      this.tick = state.tick;
      draw();
      return state.tick;
    },
    look(x, y, width) {
      camera.x = x + width / 2;
      camera.y = y + (width * HEIGHT) / WIDTH / 2;
      camera.w = width;
      hud = false;
      draw();
    },
  };
} else if (!lab) {
  // ---- moving, for a person ----------------------------------------------
  newMatch();
  resize();
  pipe.warm();
  resize();
  const from = Math.max(0, sceneTick - 120);
  while (state.tick < from) tickOnce();
  let snapshot = structuredClone(state);
  let last = null;
  let acc = 0;

  const loop = (now) => {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= TICK) {
      tickOnce();
      acc -= TICK;
      if (state.tick >= sceneTick + 150) {
        state = structuredClone(snapshot);
        fx.clear(state.tick);
      }
    }
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  window.fleets = {
    ready: true,
    get tick() {
      return state.tick;
    },
    advance(n) {
      for (let i = 0; i < n; i++) tickOnce();
      draw();
      return state.tick;
    },
    look(x, y, width) {
      camera.x = x + width / 2;
      camera.y = y + (width * HEIGHT) / WIDTH / 2;
      camera.w = width;
      hud = false;
      draw();
    },
  };
}

window.addEventListener('resize', () => {
  resize();
  draw();
});
