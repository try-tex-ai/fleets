// The mender repairs hurt friends near it, and leaves everyone else alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import mender from '../game/ships/mender.js';

function setup(ships) {
  const me = ships.find((ship) => ship.kind === 'mender');
  const api = {
    dt: 1 / 60,
    shipsNear: (x, y, radius) => ships.filter((ship) => Math.hypot(ship.x - x, ship.y - y) <= radius),
    heal: (ship, amount) => { ship.hp = Math.min(ship.maxHp, ship.hp + amount); },
  };
  mender.hooks.onSpawn(me, api);
  return { me, api };
}

function tick(me, api, count = 60) {
  for (let i = 0; i < count; i++) mender.hooks.onTick(me, api);
}

test('mender repairs a damaged friendly ship nearby over time', () => {
  const me = { kind: 'mender', side: 'blue', x: 0, y: 0, hp: 10, maxHp: 10, data: {} };
  const friend = { kind: 'fighter', side: 'blue', x: 20, y: 0, hp: 4, maxHp: 10, data: {} };
  const { api } = setup([me, friend]);

  tick(me, api, 59);
  assert.equal(friend.hp, 4);
  tick(me, api, 1);
  assert.equal(friend.hp, 5);
});

test('mender never repairs a ship above full health', () => {
  const me = { kind: 'mender', side: 'blue', x: 0, y: 0, hp: 10, maxHp: 10, data: {} };
  const friend = { kind: 'fighter', side: 'blue', x: 20, y: 0, hp: 9.5, maxHp: 10, data: {} };
  const { api } = setup([me, friend]);

  tick(me, api);
  assert.equal(friend.hp, 10);
});

test('mender does not repair an enemy ship nearby', () => {
  const me = { kind: 'mender', side: 'blue', x: 0, y: 0, hp: 10, maxHp: 10, data: {} };
  const enemy = { kind: 'fighter', side: 'red', x: 20, y: 0, hp: 4, maxHp: 10, data: {} };
  const { api } = setup([me, enemy]);

  tick(me, api);
  assert.equal(enemy.hp, 4);
});

test('mender does not repair a friendly ship outside its radius', () => {
  const me = { kind: 'mender', side: 'blue', x: 0, y: 0, hp: 10, maxHp: 10, data: {} };
  const farFriend = { kind: 'fighter', side: 'blue', x: 41, y: 0, hp: 4, maxHp: 10, data: {} };
  const { api } = setup([me, farFriend]);

  tick(me, api);
  assert.equal(farFriend.hp, 4);
});
