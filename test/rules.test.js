// The rules: production, sending, fighting, taking planets, winning.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, shipsAt, MAPS, WIDTH, HEIGHT, SIDES } from '../game/rules/index.js';

const map = (planets) => ({ name: 'test', width: WIDTH, height: HEIGHT, planets });

function run(state, ticks, orders = () => []) {
  const events = [];
  for (let i = 0; i < ticks && !result(state); i++) events.push(...step(state, orders(state)));
  return events;
}

test('the map has about nine planets, fits the screen and is the same for both sides', () => {
  for (const m of Object.values(MAPS)) {
    assert.ok(m.planets.length >= 7 && m.planets.length <= 11, `${m.name} has ${m.planets.length} planets`);
    for (const p of m.planets) {
      const r = 14 + 8 * p.size;
      assert.ok(p.x - r >= 0 && p.x + r <= m.width && p.y - r >= 0 && p.y + r <= m.height, `${m.name}: planet at ${p.x},${p.y} is off the screen`);
    }
    const flip = { blue: 'red', red: 'blue', neutral: 'neutral' };
    for (const p of m.planets) {
      const twin = m.planets.find((q) => q.x === m.width - p.x && q.y === p.y);
      assert.ok(twin, `${m.name}: planet at ${p.x},${p.y} has no mirror twin`);
      assert.deepEqual([twin.size, twin.owner, twin.ships ?? 0], [p.size, flip[p.owner], p.ships ?? 0]);
    }
    for (const side of SIDES) assert.ok(m.planets.some((p) => p.owner === side), `${m.name}: ${side} has no planet`);
    assert.ok(m.planets.some((p) => p.owner === 'neutral' && p.ships > 0), `${m.name}: neutral planets need defenders`);
  }
});

test('bigger planets build ships faster', () => {
  const state = createMatch({ seed: 1, map: map([
    { x: 200, y: 150, size: 1, owner: 'blue', ships: 0 },
    { x: 200, y: 550, size: 3, owner: 'blue', ships: 0 },
    { x: 1100, y: 360, size: 1, owner: 'red', ships: 1 },
  ]) });
  const built = run(state, 60 * 60).filter((e) => e.type === 'built');
  const small = built.filter((e) => e.planet === 0).length;
  const large = built.filter((e) => e.planet === 1).length;
  assert.ok(small >= 2, `a size-1 planet built ${small} ships in 60 s`);
  assert.ok(Math.abs(large - 3 * small) <= 1, `size 3 built ${large}, size 1 built ${small}: expected three times as many`);
  assert.equal(shipsAt(state, 1, 'blue').length, large);
  assert.ok(built.every((e) => e.kind === 'fighter'));
});

test('neutral planets do not build', () => {
  const state = createMatch({ seed: 1, map: map([
    { x: 200, y: 360, size: 1, owner: 'blue', ships: 1 },
    { x: 640, y: 360, size: 3, owner: 'neutral', ships: 2 },
    { x: 1100, y: 360, size: 1, owner: 'red', ships: 1 },
  ]) });
  run(state, 600);
  assert.equal(shipsAt(state, 1, 'neutral').length, 2);
});

test('sending moves the right part of the ships, from several planets at once', () => {
  const state = createMatch({ seed: 2, map: map([
    { x: 200, y: 150, size: 1, owner: 'blue', ships: 10 },
    { x: 200, y: 550, size: 1, owner: 'blue', ships: 4 },
    { x: 640, y: 360, size: 1, owner: 'neutral', ships: 0 },
    { x: 1100, y: 360, size: 1, owner: 'red', ships: 6 },
  ]) });
  const events = step(state, [
    { side: 'blue', from: [0, 1], to: 2, fraction: 0.5 },
    { side: 'blue', from: [3], to: 2, fraction: 1 }, // not blue's: skipped
  ]);
  const launches = events.filter((e) => e.type === 'launch');
  assert.deepEqual(launches.map((e) => [e.from, e.to, e.count]), [[0, 2, 5], [1, 2, 2]]);
  assert.equal(shipsAt(state, 0, 'blue').length, 5);
  assert.equal(shipsAt(state, 1, 'blue').length, 2);
  assert.equal(shipsAt(state, 3, 'red').length, 6);
  const flying = state.ships.filter((s) => s.dest === 2);
  assert.equal(flying.length, 7);
  assert.ok(flying.every((s) => s.side === 'blue' && s.planet === null));

  step(state, [{ side: 'blue', from: [1], to: 2, fraction: 0.01 }]);
  assert.equal(shipsAt(state, 1, 'blue').length, 1, 'a small fraction still sends one ship');

  run(state, 60 * 12);
  assert.equal(state.planets[2].owner, 'blue', 'the ships arrived and took the empty planet');
});

test('ships of opposing sides fight and die when they meet', () => {
  const state = createMatch({ seed: 3, map: map([
    { x: 300, y: 360, size: 1, owner: 'blue', ships: 12 },
    { x: 980, y: 360, size: 1, owner: 'red', ships: 12 },
  ]) });
  step(state, [
    { side: 'blue', from: [0], to: 1, fraction: 1 },
    { side: 'red', from: [1], to: 0, fraction: 1 },
  ]);
  const events = run(state, 60 * 10);
  const died = events.filter((e) => e.type === 'died');
  assert.ok(died.some((e) => e.side === 'blue') && died.some((e) => e.side === 'red'), 'both sides lost ships');
  assert.ok(events.some((e) => e.type === 'shot'));
  for (const e of died) assert.ok(!state.ships.some((s) => s.id === e.ship), 'a dead ship is removed');
});

test('a planet changes hands only after its defenders and then its strength are worn down', () => {
  const state = createMatch({ seed: 4, map: map([
    { x: 300, y: 360, size: 1, owner: 'blue', ships: 20 },
    { x: 600, y: 360, size: 2, owner: 'red', ships: 4 },
    { x: 1200, y: 650, size: 1, owner: 'red', ships: 0 },
  ]) });
  const target = state.planets[1];
  step(state, [{ side: 'blue', from: [0], to: 1, fraction: 1 }]);
  let lastDefender = null, captured = null, strengthAtLastDefender = null;
  for (let t = 0; t < 60 * 30 && captured === null; t++) {
    const before = target.strength;
    for (const e of step(state)) {
      if (e.type === 'captured') captured = { tick: state.tick, ...e };
    }
    if (lastDefender === null && shipsAt(state, 1, 'red').length === 0) {
      lastDefender = state.tick;
      strengthAtLastDefender = target.strength;
      assert.equal(target.owner, 'red', 'the planet holds while it has defenders');
    }
    if (lastDefender === null) assert.ok(target.strength >= before, 'strength is not worn while defenders orbit');
  }
  assert.ok(captured, 'the planet was taken');
  assert.deepEqual([captured.planet, captured.from, captured.to], [1, 'red', 'blue']);
  assert.equal(target.owner, 'blue');
  assert.ok(strengthAtLastDefender > 0);
  const attackers = shipsAt(state, 1, 'blue').length;
  const atLeast = Math.floor((strengthAtLastDefender / attackers) * 60) - 2;
  assert.ok(captured.tick - lastDefender >= atLeast, `taken ${captured.tick - lastDefender} ticks after the last defender died; wearing its strength needs ${atLeast}`);
});

test('the match ends when a side has no planets and no ships, and says why', () => {
  const state = createMatch({ seed: 5, map: map([
    { x: 300, y: 360, size: 1, owner: 'blue', ships: 10 },
    { x: 600, y: 360, size: 1, owner: 'red', ships: 0 },
  ]) });
  assert.equal(result(state), null);
  step(state, [{ side: 'blue', from: [0], to: 1, fraction: 1 }]);
  const events = run(state, 60 * 30);
  const over = result(state);
  assert.ok(over, 'the match ended');
  assert.equal(over.winner, 'blue');
  assert.equal(over.loser, 'red');
  assert.match(over.reason, /blue/);
  assert.match(over.reason, /red/);
  assert.deepEqual(events.at(-1), { type: 'over', ...over });
  const tick = state.tick;
  assert.deepEqual(step(state, [{ side: 'blue', from: [0], to: 1, fraction: 1 }]), []);
  assert.equal(state.tick, tick, 'nothing moves once it is over');
});

test('the default map starts both sides alike', () => {
  const state = createMatch({ seed: 9 });
  assert.equal(state.planets.length, 9);
  for (const side of SIDES) {
    const homes = state.planets.filter((p) => p.owner === side);
    assert.equal(homes.length, 1);
    assert.ok(shipsAt(state, homes[0].id, side).length > 0);
  }
  assert.ok(JSON.parse(JSON.stringify(state)), 'the state is plain data');
});
