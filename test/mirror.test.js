// Fairness in the rules: the map is a mirror, and the rules treat the two
// sides as mirror images. The same orders given to blue, and mirrored for red,
// play out mirrored: every blue ship has a red twin at the mirrored place
// with the same health, and every planet's twin has the other owner and the
// same strength. If this fails, something in the rules favours one side: a
// number that is not mirrored, or one side handled before the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result } from '../game/rules/index.js';

const FLIP = { blue: 'red', red: 'blue', neutral: 'neutral' };
const EPS = 1e-6;

// Planet id -> its mirror twin's id (itself on the centre line).
function twins(state) {
  return state.planets.map((p) => state.planets.findIndex((q) => q.x === state.width - p.x && q.y === p.y));
}

function mirrorOrder(order, twin) {
  return { side: FLIP[order.side], from: order.from.map((id) => twin[id]), to: twin[order.to], fraction: order.fraction };
}

// What is not mirrored in the state, or null. Neutral ships of a planet on
// the centre line are left out: they have no twin.
function asymmetry(state, twin) {
  for (const p of state.planets) {
    const q = state.planets[twin[p.id]];
    if (q.owner !== FLIP[p.owner]) return `planet ${p.id} is ${p.owner} but its twin ${q.id} is ${q.owner}`;
    if (Math.abs(q.strength - p.strength) > EPS) return `planet ${p.id} has strength ${p.strength}, its twin ${q.id} ${q.strength}`;
  }
  const ships = state.ships.filter((s) => !(s.side === 'neutral' && s.planet !== null && twin[s.planet] === s.planet));
  for (const a of ships) {
    const b = ships.find((s) => s.side === FLIP[a.side] && Math.abs(s.x - (state.width - a.x)) < EPS && Math.abs(s.y - a.y) < EPS);
    if (!b) return `${a.side} ship ${a.id} at ${a.x.toFixed(2)},${a.y.toFixed(2)} has no ${FLIP[a.side]} twin at the mirrored place`;
    if (Math.abs(b.hp - a.hp) > EPS) return `${a.side} ship ${a.id} has ${a.hp} health, its twin ${b.id} ${b.hp}`;
  }
  return null;
}

// Blue's script on the default map (0 its home, 1-3 the neutrals on its
// half): expand, then send a fleet that meets red's mirrored one head-on.
const BLUE_SCRIPT = {
  0: [{ side: 'blue', from: [0], to: 3, fraction: 0.7 }],
  600: [{ side: 'blue', from: [0], to: 1, fraction: 0.8 }],
  1500: [{ side: 'blue', from: [3], to: 2, fraction: 1 }],
  2400: [{ side: 'blue', from: [0, 1], to: 2, fraction: 0.6 }],
  3600: [{ side: 'blue', from: [0, 1, 2, 3], to: 6, fraction: 0.9 }],
};

test('the same orders for blue, mirrored for red, play out mirrored', () => {
  for (const seed of [1, 2, 3]) {
    const state = createMatch({ seed });
    const twin = twins(state);
    assert.ok(twin.every((t) => t >= 0), 'every planet has a twin');
    assert.equal(asymmetry(state, twin), null, `seed ${seed}: the start is not mirrored`);
    const counts = { captured: { blue: 0, red: 0 }, died: { blue: 0, red: 0 } };
    while (state.tick < 6000 && !result(state)) {
      const blue = BLUE_SCRIPT[state.tick] ?? [];
      const events = step(state, [...blue, ...blue.map((o) => mirrorOrder(o, twin))]);
      for (const e of events) {
        if (e.type === 'captured') counts.captured[e.to]++;
        if (e.type === 'died' && e.side !== 'neutral') counts.died[e.side]++;
      }
      const wrong = asymmetry(state, twin);
      assert.equal(wrong, null, `seed ${seed}, tick ${state.tick}: ${wrong}`);
    }
    assert.ok(counts.captured.blue >= 3, `seed ${seed}: blue took only ${counts.captured.blue} planets; the script should take three`);
    assert.ok(counts.died.blue > 10, `seed ${seed}: the fleets should have met and fought`);
    assert.deepEqual(counts.captured.red, counts.captured.blue, `seed ${seed}: planets taken`);
    assert.deepEqual(counts.died.red, counts.died.blue, `seed ${seed}: ships lost`);
  }
});

test('a side does not gain from being listed first in the orders', () => {
  const play = (flipOrder) => {
    const state = createMatch({ seed: 4 });
    const twin = twins(state);
    while (state.tick < 4000) {
      const blue = BLUE_SCRIPT[state.tick] ?? [];
      const red = blue.map((o) => mirrorOrder(o, twin));
      step(state, flipOrder ? [...red, ...blue] : [...blue, ...red]);
    }
    return asymmetry(state, twin);
  };
  assert.equal(play(false), null);
  assert.equal(play(true), null);
});

// Shields are mirror-fair too: each side shields its own home while the
// other attacks it, and both play out alike.
test('shields given to both sides, mirrored, play out mirrored', () => {
  const half = [
    { x: 300, y: 360, size: 2, owner: 'blue', ships: 10 },
    { x: 420, y: 160, size: 1, owner: 'blue', ships: 12 },
  ];
  const flip = { blue: 'red', red: 'blue', neutral: 'neutral' };
  const map = { name: 'test', width: 1280, height: 720, planets: [...half, ...half.map((p) => ({ ...p, x: 1280 - p.x, owner: flip[p.owner] }))] };
  const state = createMatch({ seed: 6, map, shieldRecharge: 20 });
  const twin = twins(state);
  const blue = {
    0: [{ side: 'blue', from: [1], to: 2, fraction: 1 }],
    400: [{ side: 'blue', shield: 0 }],
    1700: [{ side: 'blue', shield: 0 }],
  };
  let shields = 0, died = 0;
  while (state.tick < 3000 && !result(state)) {
    const mine = blue[state.tick] ?? [];
    const theirs = mine.map((o) => (o.shield === undefined ? mirrorOrder(o, twin) : { side: FLIP[o.side], shield: twin[o.shield] }));
    for (const e of step(state, [...theirs, ...mine])) {
      if (e.type === 'shield') shields++;
      if (e.type === 'died') died++;
    }
    const wrong = asymmetry(state, twin);
    assert.equal(wrong, null, `tick ${state.tick}: ${wrong}`);
    for (const p of state.planets) {
      const q = state.planets[twin[p.id]];
      assert.deepEqual(q.shield && { ...q.shield, side: FLIP[q.shield.side] }, p.shield, `tick ${state.tick}: planet ${p.id}'s shield is not mirrored`);
    }
    assert.deepEqual(state.shields.red, state.shields.blue, `tick ${state.tick}: shields in hand`);
  }
  assert.equal(shields, 4, 'both sides raised two shields');
  assert.ok(died > 10, 'the fleets fought under the shields');
});

// A build rate given to both sides alike (createMatch's buildRate) keeps
// the match a mirror.
test('the same build rate for both sides plays out mirrored', () => {
  const state = createMatch({ seed: 2, buildRate: { blue: 0.5, red: 0.5 } });
  const twin = twins(state);
  let built = 0;
  while (state.tick < 4000 && !result(state)) {
    const blue = BLUE_SCRIPT[state.tick] ?? [];
    built += step(state, [...blue, ...blue.map((o) => mirrorOrder(o, twin))]).filter((e) => e.type === 'built').length;
    const wrong = asymmetry(state, twin);
    assert.equal(wrong, null, `tick ${state.tick}: ${wrong}`);
  }
  assert.ok(built > 10, 'both sides built ships');
});
