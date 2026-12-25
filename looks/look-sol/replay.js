import { SCENES, startScene } from '../../game/scenes.js';
import { step } from '../../game/rules/index.js';
import { makeRenderer } from './render.js';

const query = new URLSearchParams(location.search);
// Loop cues from scenes.json. Manual captures supply their own tick and camera.
const cues = {
  opening: [0, 1],
  battle: [590, 1],
  capture: [667, 1],
  start: [0, 1],
  shield: [400, 1],
  'wide-battle': [5640, 16],
  'planet-close': [5200, 16, 20, [10, 288, 260]],
  'planet-taken': [7735, 16, 15, [800, 225, 480]],
  chain: [8990, 16, 12, [400, 115, 480]],
  'last-planet': [9250, 16],
  ships: [8834, 16, 2, [600, 270, 160]],
  crowd: [150, 16, 30],
};
const requested = query.get('scene');
const name = Object.hasOwn(cues, requested) ? requested : 'chain';
const [targetTick, defaultSeed, interval = 15, closeup] = cues[name];
const seedParam = Number(query.get('seed') ?? defaultSeed);
const seed = Number.isSafeInteger(seedParam) ? seedParam : defaultSeed;
const manual = query.get('step') === '1';
const fullMap = [0, 0, 1280];
let camera = manual ? fullMap : closeup ?? fullMap;
let state = startScene(name, seed);
const render = makeRenderer(document.getElementById('map'), state.planets);
const effects = [];

function simulate(ticks) {
  for (let i = 0; i < ticks && !state.over; i++) {
    const events = step(state, SCENES[name].orders(state));
    for (const event of events) {
      if (event.type === 'shot' || event.type === 'died' || event.type === 'captured') {
        effects.push({ ...event, tick: state.tick });
      }
    }
    while (effects.length && effects[0].tick < state.tick - 110) effects.shift();
  }
}

function draw() {
  render(state, camera, effects);
}

const start = Math.max(0, targetTick - 120);
const duration = targetTick - start + Math.max(180, interval * 11);
if (!manual) simulate(start);
draw();
window.fleets = {
  ready: true,
  get tick() { return state.tick; },
  advance(n) {
    simulate(n);
    draw();
    return state.tick;
  },
  look(x, y, width) { camera = [x, y, width]; },
};
window.addEventListener('resize', draw);

if (!manual) {
  const initialState = structuredClone(state);
  const initialEffects = effects.slice();
  let origin;
  let last = -1;
  function animate(now) {
    origin ??= now;
    const elapsed = Math.floor((now - origin) * .06);
    if (elapsed !== last) {
      if (Math.floor(elapsed / duration) > Math.floor(Math.max(0, last) / duration)) {
        state = structuredClone(initialState);
        effects.length = 0;
        effects.push(...initialEffects);
      }
      simulate(start + elapsed % duration - state.tick);
      draw();
      last = elapsed;
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}
