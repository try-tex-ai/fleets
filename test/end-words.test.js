// What the end screen tells the player, for every way the rules end a match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, RULES } from '../game/rules/index.js';
import { tellReason } from '../game/draw/screens.js';

// Ends a match with these planets and ships left to each side.
function end({ planets, ships, late = false }) {
  const state = createMatch({ seed: 1 });
  const left = { blue: planets[0], red: planets[1] };
  for (const planet of state.planets) {
    planet.owner = left.blue > 0 ? 'blue' : left.red > 0 ? 'red' : 'neutral';
    if (planet.owner !== 'neutral') left[planet.owner]--;
  }
  const kept = (side, count) => state.ships.filter((s) => s.side === side).slice(0, count);
  state.ships = [...kept('blue', ships[0]), ...kept('red', ships[1])];
  if (late) state.tick = RULES.maxTicks - 1;
  step(state, []);
  return state.over;
}

const ENDINGS = [
  ['a win', { planets: [1, 0], ships: [1, 0] }, 'blue', 'The rival lost every planet and ship.'],
  ['a loss', { planets: [0, 1], ships: [0, 1] }, 'red', 'You lost every planet and ship.'],
  ['both wiped out', { planets: [0, 0], ships: [0, 0] }, null, 'You and the rival wiped each other out.'],
  ['time out, more planets', { planets: [2, 1], ships: [1, 1], late: true }, 'blue', 'Time ran out, and you held more planets.'],
  ['time out, fewer planets', { planets: [1, 2], ships: [1, 1], late: true }, 'red', 'Time ran out, and the rival held more planets.'],
  ['time out, more ships', { planets: [1, 1], ships: [2, 1], late: true }, 'blue', 'Time ran out, and you had more ships.'],
  ['time out, fewer ships', { planets: [1, 1], ships: [1, 2], late: true }, 'red', 'Time ran out, and the rival had more ships.'],
  ['time out, level', { planets: [1, 1], ships: [1, 1], late: true }, null, 'Time ran out with you and the rival level.'],
];

for (const [name, left, winner, words] of ENDINGS) {
  test(`the end screen's words: ${name}`, () => {
    const over = end(left);
    assert.ok(over, 'the match ended');
    assert.equal(over.winner, winner);
    assert.equal(tellReason(over.reason), words,
      `the rules say "${over.reason}": give it a sentence in REASON, in game/draw/screens.js`);
  });
}
