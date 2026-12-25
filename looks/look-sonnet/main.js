// The look: the recorded match, played through the real rules and drawn in
// WebGL2 with our own shaders and models.

import { step, TICK, RULES } from '../../game/rules/index.js';
import { SCENES, startScene } from '../../game/scenes.js';
import { createRenderer } from './render.js';
import { createFx } from './fx.js';

const params = new URLSearchParams(location.search);
const name = params.get('scene') ?? 'wide-battle';
if (!SCENES[name]) throw new Error(`No scene '${name}'`);
const seed = Number.isSafeInteger(Number(params.get('seed') ?? NaN)) ? Number(params.get('seed')) : 16;
const stepMode = params.get('step') === '1';
// The tick each scene is filmed at (scenes.json).
const AT = { 'wide-battle': 5640, 'planet-close': 5200, 'planet-taken': 7735, chain: 8990, 'last-planet': 9250, ships: 8834, crowd: 150 };

const canvas = document.getElementById('game');
const fx = createFx();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = createRenderer(canvas, { calm });
let state = startScene(name, seed);

function tick() {
  if (state.over) {
    // the fire still burns after the last planet falls
    state.tick++;
    fx.add([], state);
    return;
  }
  fx.add(step(state, SCENES[name].orders(state)), state);
}

if (stepMode) {
  renderer.draw(state, fx);
  renderer.warm(state);
  window.fleets = {
    ready: true,
    tick: state.tick,
    advance(n) {
      for (let i = 0; i < n; i++) tick();
      this.tick = state.tick;
      renderer.draw(state, fx);
      return state.tick;
    },
    look(x, y, width) { renderer.look(x, y, width); },
  };
} else {
  const at = AT[name] ?? (SCENES[name].screen ? 0 : 400);
  const from = Math.max(0, at - 120), to = at + 480;
  // Run up to a little before the loop starts, and keep the match as it is there.
  while (state.tick < from - 240 && !state.over) step(state, SCENES[name].orders(state));
  const saved = structuredClone(state);
  const restart = () => {
    state = structuredClone(saved);
    fx.clear();
    while (state.tick < from) tick();
  };
  restart();
  renderer.draw(state, fx);
  renderer.warm(state);
  let last = null, acc = 0;
  const frame = (now) => {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    let stepped = 0;
    while (acc >= TICK && stepped < 6) { tick(); acc -= TICK; stepped++; }
    if (stepped === 6) acc = 0;
    if (state.tick >= to) restart();
    renderer.draw(state, fx);
    requestAnimationFrame(frame);
  };
  window.fleets = { ready: true, get tick() { return state.tick; }, look(x, y, width) { renderer.look(x, y, width); } };
  requestAnimationFrame(frame);
}
