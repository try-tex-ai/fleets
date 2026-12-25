import { SCENES, startScene } from '../../game/scenes.js';
import { step, TICK } from '../../game/rules/index.js';
import { Renderer } from './renderer.js';

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene') || 'wide-battle';
if (!SCENES[sceneName]) throw new Error(`Unknown scene: ${sceneName}`);
const parsedSeed = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isSafeInteger(parsedSeed) ? parsedSeed : 1;
const scene = SCENES[sceneName];
const listed = await (await fetch('../../scenes.json')).json();
const moment = listed.find((entry) => entry.name === sceneName);
const targetTick = moment?.ticks || 0;
const stepMode = params.get('step') === '1';
const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);

let state;
let shots = [];
let explosions = [];
let captures = [];

function reset(tick = 0) {
  state = startScene(sceneName, seed);
  shots = [];
  explosions = [];
  captures = [];
  for (let i = 0; i < tick; i++) tickOnce();
}

function tickOnce() {
  if (state.over) return;
  const events = step(state, scene.orders(state));
  for (const event of events) {
    const stamped = { ...event, tick: state.tick };
    if (event.type === 'shot') shots.push(stamped);
    else if (event.type === 'died') explosions.push(stamped);
    else if (event.type === 'captured') {
      captures.push(stamped);
      explosions.push({ ...stamped, x: state.planets[event.planet].x, y: state.planets[event.planet].y, side: event.to, capture: 1 });
    }
  }
  shots = shots.filter((event) => state.tick - event.tick < 11);
  explosions = explosions.filter((event) => state.tick - event.tick < (event.capture ? 181 : 101));
  captures = captures.filter((event) => state.tick - event.tick < 181);
}

function draw() {
  renderer.render(state, { shots, explosions, captures });
}

function advance(n) {
  for (let i = 0; i < n; i++) tickOnce();
  window.fleets.tick = state.tick;
  draw();
  return state.tick;
}

renderer.resize();
reset();
draw();

window.fleets = {
  ready: true,
  tick: state.tick,
  advance,
  look(x, y, width) {
    renderer.look(x, y, width);
    draw();
  },
};

if (!stepMode) {
  const firstTick = Math.max(0, targetTick - 120);
  const lastTick = targetTick + 180;
  reset(firstTick);
  window.fleets.tick = state.tick;
  let previous = null;
  let accumulator = 0;
  let overSince = null;
  const frame = (now) => {
    if (previous !== null) accumulator += Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (state.over) {
      overSince ??= now;
      accumulator = 0;
      if (now - overSince > 2000) {
        reset(firstTick);
        overSince = null;
      }
    } else {
      overSince = null;
      while (accumulator >= TICK) {
        if (state.tick >= lastTick) {
          reset(firstTick);
          accumulator = 0;
          break;
        }
        tickOnce();
        accumulator -= TICK;
      }
    }
    window.fleets.tick = state.tick;
    draw();
    requestAnimationFrame(frame);
  };
  window.addEventListener('resize', () => {
    renderer.resize();
    draw();
  });
  requestAnimationFrame(frame);
}
