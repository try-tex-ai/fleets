// A side's build rate (createMatch's buildRate, the easy rival's slower
// building): its planets build at that part of the normal speed, a planet
// builds at its owner's rate, the game sets it from the level, and the build
// pips under the planet show it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, WIDTH, HEIGHT } from '../game/rules/index.js';
import { LEVELS, matchRules } from '../game/rival.js';
import { drawPlanets } from '../game/draw/planets.js';

const map = (planets) => ({ name: 'test', width: WIDTH, height: HEIGHT, planets });
const twoHomes = () => map([
  { x: 200, y: 360, size: 3, owner: 'blue', ships: 0 },
  { x: 1080, y: 360, size: 3, owner: 'red', ships: 0 },
]);

function built(state, ticks, orders = () => []) {
  const count = { blue: 0, red: 0 };
  for (let i = 0; i < ticks && !result(state); i++) {
    for (const e of step(state, orders(state))) if (e.type === 'built') count[e.side]++;
  }
  return count;
}

test('a side with buildRate 0.4 builds 40% as many ships; the other side builds as before', () => {
  const plain = built(createMatch({ seed: 1, map: twoHomes() }), 60 * 60);
  const slow = built(createMatch({ seed: 1, map: twoHomes(), buildRate: { red: 0.4 } }), 60 * 60);
  assert.equal(plain.blue, 15, 'a size-3 planet builds 3 points a second, a fighter costs 12: 15 a minute');
  assert.equal(slow.blue, plain.blue, 'blue is not slowed');
  assert.equal(slow.red, 6, 'red at 0.4 builds 6 a minute');
});

test('a planet builds at the rate of the side that owns it now', () => {
  const state = createMatch({ seed: 2, buildRate: { red: 0.4 }, map: map([
    { x: 200, y: 360, size: 1, owner: 'blue', ships: 40 },
    { x: 500, y: 360, size: 3, owner: 'red', ships: 0 },
    { x: 1080, y: 360, size: 1, owner: 'red', ships: 0 },
  ]) });
  step(state, [{ side: 'blue', from: [0], to: 1, fraction: 1 }]);
  while (state.planets[1].owner !== 'blue' && state.tick < 60 * 60) step(state);
  assert.equal(state.planets[1].owner, 'blue', 'blue took the planet');
  const mine = (side) => state.ships.filter((s) => s.planet === 1 && s.side === side).length;
  const before = mine('blue');
  for (let i = 0; i < 60 * 20; i++) step(state);
  assert.equal(mine('blue') - before, 5, 'in blue\'s hands it builds at the full speed: 3 points a second, 5 fighters in 20 s');
});

test('buildRate must name sides, each above 0 and up to 1', () => {
  for (const bad of [{ green: 0.5 }, { red: 0 }, { red: 1.5 }, { red: 'slow' }, null]) {
    assert.throws(() => createMatch({ buildRate: bad }), /buildRate/, JSON.stringify(bad));
  }
  assert.deepEqual(createMatch({}).buildRate, { blue: 1, red: 1 });
});

test('the game gives the easy rival its build rate and no shields, and normal and hard the plain rules', () => {
  assert.ok(LEVELS.easy.buildRate >= 0.4 && LEVELS.easy.buildRate <= 0.6, 'easy builds at 40% to 60% of the normal speed');
  assert.deepEqual(matchRules({ red: 'easy' }), { noShields: ['red'], buildRate: { red: LEVELS.easy.buildRate } });
  for (const level of ['normal', 'hard']) assert.deepEqual(matchRules({ red: level }), { noShields: [], buildRate: {} });
  assert.throws(() => matchRules({ red: 'medium' }), /easy, normal, hard/);
});

// A canvas that records what is drawn: fillRect calls, with the colour.
function recorder() {
  const rects = [];
  const ctx = new Proxy({}, {
    get(target, name) {
      if (name in target) return target[name];
      if (name === 'measureText') return (text) => ({ width: text.length * 8 });
      if (name === 'fillRect') return (x, y, w, h) => rects.push({ x, y, w, h, fill: target.fillStyle });
      return () => {};
    },
    set(target, name, value) {
      target[name] = value;
      return true;
    },
  });
  return { ctx, rects };
}

test('the build pips show a slower side\'s true speed, and are unchanged for a side at full speed', () => {
  const state = createMatch({ seed: 1, map: twoHomes(), buildRate: { red: 0.4 } });
  const counts = { blue: { 0: 0, 1: 0 }, red: { 0: 0, 1: 0 }, neutral: { 0: 0, 1: 0 } };
  const { ctx, rects } = recorder();
  drawPlanets(ctx, state, counts);
  const near = (p) => rects.filter((r) => Math.abs(r.x - p.x) < 60);
  assert.equal(near(state.planets[0]).length, 0, 'blue, at full speed, has plain round pips');
  const red = near(state.planets[1]);
  const bright = red.filter((r, i) => i % 2 === 1); // each pip: the dark back, then the bright part
  assert.equal(bright.length, 3, 'a size-3 planet still has three pips');
  for (const [i, r] of bright.entries()) {
    const back = red[i * 2];
    assert.ok(Math.abs(r.h / back.h - 0.4) < 1e-9, `pip ${i} is 40% bright, not ${(r.h / back.h).toFixed(2)}`);
  }
});
