// The page: a match of you (blue) against the rival (red), on a fixed 1/60 s
// step, drawn by draw/picture.js.
//
//   ?look=simple   round 3's drawing     ?dots=full   no limit on the battle's dots
//
// Step mode, for the checks: ?scene=NAME&seed=N&step=1 opens that scene
// (game/scenes.js) standing still at tick 0, runs no clock of its own, and
// sets window.fleets = {ready, tick, advance(n), look(x, y, width)}: advance
// runs exactly n steps, draws once and returns the new tick; look fills the
// canvas with that part of the map from the next draw on.

import { createMatch, step, TICK } from './rules/index.js';
import { rival, matchRules } from './rival.js';
import { SCENES, startScene } from './scenes.js';
import { createPicture } from './draw/picture.js';
import { buttonAt } from './draw/screens.js';
import { attachDrag } from './input/drag.js';
import { createEnding } from './input/ending.js';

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
const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const picture = createPicture(canvas, {
  simple: params.get('look') === 'simple',
  full: params.get('dots') === 'full',
  still: stepMode,
  reduced: () => lessMotion.matches,
});
const ending = createEnding();

// screen: 'waiting' (the picture is being made), 'title' (the map behind the
// start), 'play', or 'end'. level: the difficulty of the match, 'easy' |
// 'normal' | 'hard'. pressed: the id of the button held down, or null. over:
// ticks since the match ended, while the end screen waits.
const ui = { screen: 'waiting', level: 'normal', pressed: null, drag: null, over: 0 };
let state;
let pending = [];
// When the first picture with something to press on it was drawn, in the time
// that events carry. Making the picture holds the page up, so a tap from
// before may only arrive after it.
let shown = Infinity;

function newMatch(seed) {
  state = sceneName ? startScene(sceneName, seed) : createMatch({ seed, ...matchRules({ [RIVAL]: ui.level }) });
  pending = [];
  ending.clear();
  ui.over = 0;
  picture.begin(state);
}

// One fixed step of 1/60 s: orders in, events out to the picture, which goes
// on moving when the match is over.
function tick() {
  let events = [];
  if (!state.over) {
    let orders;
    if (sceneName) orders = SCENES[sceneName].orders(state);
    else {
      orders = pending.concat(rival(state, RIVAL, ui.level));
      pending = [];
    }
    events = step(state, orders);
  }
  picture.follow(state, events);
  if (!state.over || ui.screen !== 'play') return;
  drag.drag = null;
  if (ending.tick(state.over)) ui.screen = 'end';
  ui.over = ending.waited;
}

const drag = attachDrag(canvas, {
  toWorld: picture.toWorld,
  state: () => state,
  side: PLAYER,
  enabled: () => ui.screen === 'play' && !state.over && !sceneName && !stepMode,
  onSend: (order) => pending.push(order),
  onPress(x, y, planet, e) {
    if (stepMode) return;
    picture.touched();
    picture.fingers.add(e.pointerId);
    if (e.timeStamp < shown) return; // it was meant for no button: none was there yet
    if (ui.screen !== 'play') {
      const at = picture.toScreen(e.clientX, e.clientY);
      ui.pressed = buttonAt(ui.screen, at.x, at.y);
      return;
    }
    // The tap that ends the wait presses no button: none was there yet.
    if (ending.tap(state.over)) ui.screen = 'end';
    else if (!planet || planet.owner !== PLAYER) picture.click(x, y);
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
  const { x, y } = picture.toScreen(e.clientX, e.clientY);
  const hit = buttonAt(ui.screen, x, y);
  if (hit !== null && hit === ui.pressed) choose(hit);
  ui.pressed = null;
});
canvas.addEventListener('pointercancel', () => {
  ui.pressed = null;
});
// A finger may be lifted outside the canvas.
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => picture.fingers.delete(e.pointerId));
// Touch and long press must not open the browser's menu over the game.
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (stepMode || ui.screen === 'waiting') return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (ui.screen === 'play') {
    if (ending.tap(state.over)) ui.screen = 'end';
    return;
  }
  e.preventDefault();
  choose(ui.screen === 'title' ? 'normal' : 'again');
});

// ms: since the last frame, or 0.
function draw(ms) {
  ui.drag = drag.drag;
  picture.draw(state, ui, ms);
}

function open(seed) {
  picture.start();
  newMatch(seed);
  ui.screen = sceneName ? sceneScreen : stepMode ? 'play' : 'title';
}

if (stepMode) {
  open(Number.isSafeInteger(seedParam) ? seedParam : 1);
  draw(0);
  window.fleets = {
    ready: true,
    tick: state.tick,
    advance(n) {
      for (let i = 0; i < n; i++) tick();
      this.tick = state.tick;
      draw(0);
      return state.tick;
    },
    look: picture.look,
  };
} else {
  let last = null;
  let acc = 0;
  const frame = (now) => {
    const ms = last === null ? 0 : now - last;
    acc += Math.min(0.1, ms / 1000);
    last = now;
    // A press held still on your planet raises a shield after HOLD_MS of real time.
    drag.update();
    while (acc >= TICK) {
      // Behind the start screen the rules stand still, and the sky does not.
      if (ui.screen === 'title') picture.follow(state, []);
      else tick();
      acc -= TICK;
    }
    draw(ms);
    if (shown === Infinity) shown = performance.now();
    requestAnimationFrame(frame);
  };
  // Making the picture holds the page up for a moment, so say so first.
  picture.waiting();
  requestAnimationFrame(() => setTimeout(() => {
    open(Number.isSafeInteger(seedParam) ? seedParam : freshSeed());
    requestAnimationFrame(frame);
  }));
}
