// The mender's ability: it repairs friendly ships near it, never above full
// health, and it does not repair enemies, far friends or itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fighter from '../game/ships/fighter.js';
import mender from '../game/ships/mender.js';

const MAX = fighter.stats.health;

// A stand-in for the match: only what the mender's hook uses. heal caps at
// full health, as the match does.
function fakeApi(ships) {
  return {
    dt: 1 / 60,
    shipsNear: (x, y, r) => ships.filter((s) => Math.hypot(s.x - x, s.y - y) <= r),
    heal: (s, amount) => {
      if (s.hp <= 0) return;
      s.hp = Math.min(MAX, s.hp + Math.max(0, amount));
    },
  };
}

function ship(side, x, y, hp) {
  return { side, x, y, hp, data: {} };
}

// Run the mender's tick hook for the given number of seconds.
function run(api, me, seconds) {
  for (let t = 0; t < Math.round(seconds * 60); t++) mender.hooks.onTick(me, api);
}

test('a damaged friendly ship near a mender regains health over time', () => {
  const me = ship('blue', 0, 0, MAX);
  const friend = ship('blue', 20, 0, 4);
  const api = fakeApi([me, friend]);
  run(api, me, 1);
  assert.ok(Math.abs(friend.hp - 6) < 1e-9, `after one second the friend should have 6 hp, has ${friend.hp}`);
  run(api, me, 1);
  assert.ok(friend.hp > 6, 'the friend should keep regaining health');
  assert.equal(me.hp, MAX, 'the mender does not repair itself');
});

test('a repaired ship never goes above full health', () => {
  const me = ship('blue', 0, 0, MAX);
  const hurt = ship('blue', 10, 0, MAX - 0.5);
  const full = ship('blue', -10, 0, MAX);
  const api = fakeApi([me, hurt, full]);
  run(api, me, 10);
  assert.equal(hurt.hp, MAX);
  assert.equal(full.hp, MAX);
});

test('an enemy ship near a mender is not repaired', () => {
  const me = ship('blue', 0, 0, MAX);
  const enemy = ship('red', 10, 0, 4);
  const api = fakeApi([me, enemy]);
  run(api, me, 10);
  assert.equal(enemy.hp, 4);
});

test('a friendly ship far from the mender is not repaired', () => {
  const me = ship('blue', 0, 0, MAX);
  const far = ship('blue', 200, 0, 4);
  const api = fakeApi([me, far]);
  run(api, me, 10);
  assert.equal(far.hp, 4);
});
