// Shields in a fight, and the rival's use of them: a shield lets a somewhat
// outnumbered defender hold, never makes a planet impossible to take, and
// the rival raises one only where it could save the planet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, WIDTH, HEIGHT } from '../game/rules/index.js';
import { rival } from '../game/rival.js';

// Blue holds planet 0 (size 2) with `defenders`; red sends `attackers` from
// planet 1, 200 px away. Red's planet 2 is far off, so red never runs out.
const siegeMap = (defenders, attackers) => ({ name: 'test', width: WIDTH, height: HEIGHT, planets: [
  { x: 300, y: 360, size: 2, owner: 'blue', ships: defenders },
  { x: 500, y: 360, size: 1, owner: 'red', ships: attackers },
  { x: 1200, y: 700, size: 1, owner: 'red', ships: 0 },
] });

// Whether blue still holds planet 0 after 40 s, with blue's shield raised
// as red sets off or not.
function holds(defenders, attackers, shield) {
  const state = createMatch({ seed: 3, map: siegeMap(defenders, attackers) });
  step(state, [{ side: 'red', from: [1], to: 0, fraction: 1 }, ...(shield ? [{ side: 'blue', shield: 0 }] : [])]);
  for (let i = 0; i < 40 * 60; i++) {
    step(state, []);
    if (state.planets[0].owner !== 'blue') return false;
  }
  return true;
}

test('a shield lets 8 defenders hold against 10 attackers, who take the planet without one', () => {
  assert.equal(holds(8, 10, false), false, 'unshielded, 8 defenders should lose to 10');
  assert.equal(holds(8, 10, true), true, 'shielded, 8 defenders should hold against 10');
});

test('a shield never makes a planet impossible to take: 20 attackers take it from 8 shielded defenders', () => {
  assert.equal(holds(8, 20, true), false);
});

// The rival as blue, deciding while red's fleet of `attackers` closes in on
// its planet of `defenders`. Returns the shield orders it gave.
function rivalShields(defenders, attackers, level) {
  const state = createMatch({ seed: 3, map: siegeMap(defenders, attackers) });
  step(state, [{ side: 'red', from: [1], to: 0, fraction: 1 }]);
  const shields = [];
  for (let i = 0; i < 8 * 60; i++) {
    const orders = rival(state, 'blue', level).filter((o) => o.shield !== undefined);
    shields.push(...orders);
    step(state, orders);
  }
  return shields;
}

test('on normal and hard the rival shields a planet a shield could save', () => {
  for (const level of ['normal', 'hard']) {
    const shields = rivalShields(8, 10, level);
    assert.deepEqual(shields.slice(0, 1), [{ side: 'blue', shield: 0 }], `${level}: no shield on planet 0 against 10 attackers`);
  }
});

test('the rival does not waste a shield on a safe or a hopeless planet', () => {
  for (const level of ['normal', 'hard']) {
    assert.deepEqual(rivalShields(12, 4, level), [], `${level}: shielded 12 defenders against 4`);
    assert.deepEqual(rivalShields(8, 30, level), [], `${level}: shielded 8 defenders against 30`);
  }
});

test('on easy the rival never raises a shield', () => {
  assert.deepEqual(rivalShields(8, 10, 'easy'), []);
});
