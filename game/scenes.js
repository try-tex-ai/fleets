// The fixed scenes that the checks take pictures of (listed in scenes.json).
// Each plays a map with scripted orders, never the rival, so a scene looks
// the same however the rival changes. This file knows nothing of the screen:
// test/scenes.test.js runs it in Node.
//
//   SCENES[name] = {about, map, orders(state) -> orders for both sides, screen?}
//   screen: 'title' to show the start screen over the map (default: play)
//   startScene(name, seed) -> state at tick 0
//   playScene(name, seed, ticks, onEvents?) -> state after `ticks` steps

import { createMatch, step, MAPS } from './rules/index.js';

const MIRROR = MAPS.mirror;

// The mirror map with some planets' starting ships changed: {planetId: ships}.
function withShips(map, ships) {
  return { ...map, planets: map.planets.map((p, id) => (id in ships ? { ...p, ships: ships[id] } : p)) };
}

// The mirror map with some planets' owners and ships changed: {planetId: {owner, ships}}.
function withPlanets(map, changes) {
  return { ...map, planets: map.planets.map((p, id) => (id in changes ? { ...p, ...changes[id] } : p)) };
}

// Orders given once, at one tick.
const at = (tick, orders) => (state) => (state.tick === tick ? orders : []);

// Planets of the mirror map: 0 blue home, 4 red home, 3 and 7 the small
// neutrals nearest each home, 8 the large prize in the middle.
export const SCENES = {
  opening: {
    about: 'Both sides before the first move',
    map: MIRROR,
    orders: () => [],
  },
  battle: {
    about: 'Forty-five ships from each home meet head-on in the middle',
    map: withShips(MIRROR, { 0: 45, 4: 45 }),
    orders: at(0, [
      { side: 'blue', from: [0], to: 4, fraction: 1 },
      { side: 'red', from: [4], to: 0, fraction: 1 },
    ]),
  },
  capture: {
    about: 'Blue takes the small neutral planet next to its home',
    map: MIRROR,
    orders: at(0, [{ side: 'blue', from: [0], to: 3, fraction: 1 }]),
  },
  shield: {
    about: 'A shield up on a blue planet under attack',
    map: withPlanets(MIRROR, { 3: { owner: 'blue', ships: 10 }, 7: { owner: 'red', ships: 34 } }),
    orders: (state) => [
      ...at(0, [{ side: 'red', from: [7], to: 3, fraction: 1 }])(state),
      ...at(90, [{ side: 'blue', shield: 3 }])(state),
    ],
  },
  start: {
    about: 'The start screen with the three difficulty buttons',
    map: MIRROR,
    screen: 'title',
    orders: () => [],
  },
};

export function startScene(name, seed) {
  const scene = SCENES[name];
  if (!scene) throw new Error(`No scene '${name}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
  return createMatch({ seed, map: scene.map });
}

export function playScene(name, seed, ticks, onEvents) {
  const state = startScene(name, seed);
  for (let i = 0; i < ticks; i++) {
    const events = step(state, SCENES[name].orders(state));
    onEvents?.(events, state);
  }
  return state;
}
