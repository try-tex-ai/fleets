import { SCENES, startScene } from '../../game/scenes.js';
import { step } from '../../game/rules/index.js';
import { makeRenderer } from './render.js';

const query = new URLSearchParams(location.search);
const scenes = await fetch('../../scenes.json').then(response => response.json());
const scene = scenes.find(entry => entry.name === query.get('scene'))
  ?? scenes.find(entry => entry.name === 'chain');
const seed = Number(query.get('seed') ?? scene.seed);
const manual = query.get('step') === '1';
let camera = manual ? [0, 0, 1280] : scene.motion?.look ?? [0, 0, 1280];
let state = startScene(scene.name, seed);
const render = makeRenderer(document.getElementById('map'), state.planets);
const effects = [];

function simulate(ticks) {
  for (let i = 0; i < ticks && !state.over; i++) {
    const events = step(state, SCENES[scene.name].orders(state));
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

const start = Math.max(0, scene.ticks - 120);
const duration = scene.ticks - start + Math.max(180, (scene.motion?.every ?? 15) * 11);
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
  let origin;
  let last = -1;
  function animate(now) {
    origin ??= now;
    const phase = Math.floor((now - origin) * .06) % duration;
    if (phase !== last) {
      if (phase < last) {
        state = startScene(scene.name, seed);
        effects.length = 0;
        simulate(start);
      }
      simulate(start + phase - state.tick);
      draw();
      last = phase;
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}
