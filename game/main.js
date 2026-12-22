// The page: a match of you (blue) against the rival (red), drawn on the
// canvas, on a fixed 1/60 s step.
//
// Step mode, for the checks: ?scene=NAME&seed=N&step=1 opens that scene
// (game/scenes.js) standing still at tick 0, runs no clock of its own, and
// sets window.fleets = {ready, tick, advance(n)}: advance runs exactly n
// steps, draws once and returns the new tick.

import { createMatch, step, TICK } from './rules/index.js';
import { rival } from './rival.js';
import { SCENES, startScene } from './scenes.js';
import { createView } from './draw/view.js';
import { createEffects } from './draw/effects.js';
import { inButton } from './draw/screens.js';
import { attachDrag } from './input/drag.js';

const PLAYER = 'blue';
const RIVAL = 'red';

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');
const stepMode = params.get('step') === '1';
if (sceneName !== null && !SCENES[sceneName]) {
  throw new Error(`No scene '${sceneName}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
}
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);

const canvas = document.getElementById('game');
const view = createView(canvas);
const fx = createEffects();

// screen: 'title' (the map behind the start), 'play', or 'end'.
const ui = { screen: 'title', pressed: false, drag: null };
let state;
let pending = [];

function newMatch(seed) {
  state = sceneName ? startScene(sceneName, seed) : createMatch({ seed });
  pending = [];
  fx.clear();
}

// One fixed step of 1/60 s: orders in, events out to the effects.
function tick() {
  if (!state.over) {
    let orders;
    if (sceneName) orders = SCENES[sceneName].orders(state);
    else {
      orders = pending.concat(rival(state, RIVAL));
      pending = [];
    }
    fx.add(step(state, orders), state);
  }
  fx.tick();
  if (state.over && ui.screen === 'play') {
    ui.screen = 'end';
    ui.drag = null;
    drag.drag = null;
  }
}

const drag = attachDrag(canvas, {
  toWorld: view.toWorld,
  state: () => state,
  side: PLAYER,
  enabled: () => ui.screen === 'play' && !sceneName && !stepMode,
  onSend: (order) => pending.push(order),
  onPress(x, y, planet) {
    if (stepMode) return;
    if (ui.screen !== 'play') {
      if (inButton(x, y)) ui.pressed = true;
      return;
    }
    if (!planet || planet.owner !== PLAYER) fx.click(x, y);
  },
});

function begin() {
  if (ui.screen === 'end') newMatch(freshSeed());
  ui.screen = 'play';
  ui.pressed = false;
}

function freshSeed() {
  return (Date.now() % 1000000) + 1;
}

canvas.addEventListener('pointerup', (e) => {
  if (stepMode || ui.screen === 'play') return;
  const { x, y } = view.toWorld(e.clientX, e.clientY);
  if (ui.pressed && inButton(x, y)) begin();
  ui.pressed = false;
});
window.addEventListener('keydown', (e) => {
  if (stepMode || ui.screen === 'play') return;
  if (e.key === 'Enter' || e.key === ' ') begin();
});

function draw() {
  ui.drag = drag.drag;
  view.draw(state, fx, ui);
}

if (stepMode) {
  newMatch(Number.isSafeInteger(seedParam) ? seedParam : 1);
  ui.screen = 'play';
  view.resize();
  draw();
  window.fleets = {
    ready: true,
    tick: state.tick,
    advance(n) {
      for (let i = 0; i < n; i++) tick();
      this.tick = state.tick;
      draw();
      return state.tick;
    },
  };
} else {
  newMatch(Number.isSafeInteger(seedParam) ? seedParam : freshSeed());
  if (sceneName) ui.screen = 'play';
  view.resize();
  window.addEventListener('resize', view.resize);
  let last = null;
  let acc = 0;
  const frame = (now) => {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    if (ui.screen === 'title') acc = 0;
    while (acc >= TICK) {
      tick();
      acc -= TICK;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
