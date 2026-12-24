// The page: a match of you (blue) against the rival (red), drawn on the
// canvas, on a fixed 1/60 s step.
//
// Step mode, for the checks: ?scene=NAME&seed=N&step=1 opens that scene
// (game/scenes.js) standing still at tick 0, runs no clock of its own, and
// sets window.fleets = {ready, tick, advance(n)}: advance runs exactly n
// steps, draws once and returns the new tick.

import { createMatch, step, TICK } from './rules/index.js';
import { rival, matchRules } from './rival.js';
import { SCENES, startScene } from './scenes.js';
import { createView } from './draw/view.js';
import { createEffects } from './draw/effects.js';
import { buttonAt } from './draw/screens.js';
import { attachDrag } from './input/drag.js';

const PLAYER = 'blue';
const RIVAL = 'red';

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');
const stepMode = params.get('step') === '1';
if (sceneName !== null && !SCENES[sceneName]) {
  throw new Error(`No scene '${sceneName}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
}
// The screen a scene opens on: 'title' or 'play' (the default).
const sceneScreen = sceneName ? (SCENES[sceneName].screen ?? 'play') : null;
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);

const canvas = document.getElementById('game');
const view = createView(canvas);
const fx = createEffects();

// screen: 'title' (the map behind the start), 'play', or 'end'. level: the
// difficulty of the match, 'easy' | 'normal' | 'hard'. pressed: the id of the
// button held down, or null.
const ui = { screen: 'title', level: 'normal', pressed: null, drag: null };
let state;
let pending = [];

function newMatch(seed) {
  state = sceneName ? startScene(sceneName, seed) : createMatch({ seed, ...matchRules({ [RIVAL]: ui.level }) });
  pending = [];
  fx.clear();
}

// One fixed step of 1/60 s: orders in, events out to the effects.
function tick() {
  if (!state.over) {
    let orders;
    if (sceneName) orders = SCENES[sceneName].orders(state);
    else {
      orders = pending.concat(rival(state, RIVAL, ui.level));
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
      ui.pressed = buttonAt(ui.screen, x, y);
      return;
    }
    if (!planet || planet.owner !== PLAYER) fx.click(x, y);
  },
});

// Start a match at a level: 'again' replays the last level, and a level name
// starts that level.
function choose(id) {
  const level = id === 'again' ? ui.level : id;
  // A new match on the end screen gets a fresh seed, as before; on the title
  // screen the seed given in the page's address (if any) is kept.
  const seed = ui.screen === 'end' || !Number.isSafeInteger(seedParam) ? freshSeed() : seedParam;
  ui.level = level;
  newMatch(seed);
  ui.screen = 'play';
  ui.pressed = null;
}

function freshSeed() {
  return (Date.now() % 1000000) + 1;
}

canvas.addEventListener('pointerup', (e) => {
  if (stepMode || ui.screen === 'play') return;
  const { x, y } = view.toWorld(e.clientX, e.clientY);
  const hit = buttonAt(ui.screen, x, y);
  if (hit !== null && hit === ui.pressed) choose(hit);
  ui.pressed = null;
});
canvas.addEventListener('pointercancel', () => {
  ui.pressed = null;
});
// Touch and long press must not open the browser's menu over the game.
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (stepMode || ui.screen === 'play') return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  choose(ui.screen === 'title' ? 'normal' : 'again');
});

function draw() {
  ui.drag = drag.drag;
  view.draw(state, fx, ui);
}

if (stepMode) {
  newMatch(Number.isSafeInteger(seedParam) ? seedParam : 1);
  ui.screen = sceneName ? sceneScreen : 'play';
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
  if (sceneName) ui.screen = sceneScreen;
  view.resize();
  window.addEventListener('resize', view.resize);
  let last = null;
  let acc = 0;
  const frame = (now) => {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    if (ui.screen === 'title') acc = 0;
    // A press held still on your planet raises a shield after HOLD_MS of real time.
    drag.update();
    while (acc >= TICK) {
      tick();
      acc -= TICK;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
