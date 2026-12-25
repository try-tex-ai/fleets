// What battle.js remembers of the ships where the rules do not say: after the
// match, while they stand still, and when a ship leaves a planet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { remember, follow, breakAt } from '../game/draw/gl/battle.js';
import { createMatch, step } from '../game/rules/index.js';

const places = (memory) => Object.fromEntries(Object.entries(memory.ships).map(([id, o]) => [id, [o.x, o.y]]));
// The furthest any ship is drawn from where it was a tick before.
const furthest = (a, b) => Math.max(...Object.keys(b).filter((id) => a[id]).map((id) => Math.hypot(a[id][0] - b[id][0], a[id][1] - b[id][1])));

function played(ticks, orders = {}) {
  const state = createMatch({ seed: 5 }), memory = remember(state);
  let t = 0;
  const go = () => follow(memory, state, step(state, orders[state.tick] ?? []), ++t);
  for (let i = 0; i < ticks; i++) go();
  return { state, memory, follow: () => follow(memory, state, [], ++t), go };
}

test('while the match is on, a ship is drawn exactly where the rules have it', () => {
  const { state, memory } = played(200, { 20: [{ side: 'blue', from: [0], to: 4, fraction: 0.5 }] });
  for (const s of state.ships) assert.deepEqual([memory.ships[s.id].x, memory.ships[s.id].y], [s.x, s.y]);
});

test('when the match ends the drawn ships go on, with no jump, and the match is not touched', () => {
  const run = played(90, { 60: [{ side: 'blue', from: [0], to: 4, fraction: 0.5 }] }), { state, memory } = run;
  assert.ok(state.ships.some((s) => s.planet === null), 'some are on their way');
  const before = places(memory);
  run.go();
  const usual = furthest(before, places(memory));
  state.over = { winner: 'blue', loser: 'red', reason: '', tick: state.tick };
  const kept = JSON.stringify(state);
  for (let i = 0; i < 4000; i++) {
    const was = places(memory);
    run.follow();
    const now = places(memory), far = furthest(was, now);
    assert.ok(far > 0, 'they never stand still');
    // One that arrives is put on its circle, as the rules do.
    assert.ok(far <= usual * 2.2, `a jump of ${far} at ${i}`);
  }
  assert.equal(JSON.stringify(state), kept);
  assert.ok(Object.values(memory.ships).every((o) => o.planet !== null), 'those on their way have arrived');
});

test('a ship that leaves a planet comes out from behind it, and forgets it when it arrives', () => {
  const run = played(61, { 60: [{ side: 'blue', from: [0], to: 1, fraction: 0.5 }] }), { state, memory } = run;
  const away = state.ships.filter((s) => s.planet === null);
  assert.ok(away.length > 0);
  for (const s of state.ships) assert.equal(memory.ships[s.id].from, s.planet === null ? 0 : null);
  for (let i = 0; i < 1500 && state.ships.some((s) => s.planet === null); i++) run.go();
  for (const s of state.ships) assert.equal(memory.ships[s.id].from, null);
});

test('many deaths in one place each burn less bright than one alone', () => {
  const state = createMatch({ seed: 1 }), memory = remember(state), [a, b, c] = state.ships;
  const died = (s, x, y) => ({ type: 'died', ship: s.id, kind: s.kind, side: s.side, x, y });
  follow(memory, state, [died(a, 400, 300), died(b, 410, 300), died(c, 900, 300)], 1);
  const [one, two, alone] = memory.fx.filter((f) => f.k === 'died');
  assert.equal(one.calm, 1);
  assert.ok(two.calm < 1);
  assert.equal(alone.calm, 1);
});

test("red's ships on one circle lie bow over stern, and keep that order", () => {
  const run = played(5), { state, memory } = run, home = state.planets.findIndex((p) => p.owner === 'red'), p = state.planets[home];
  const reds = state.ships.filter((s) => s.side === 'red' && s.planet === home), kept = reds.map((s) => memory.ships[s.id].tile);
  assert.ok(reds.length > 2);
  const angle = (s) => Math.atan2(memory.ships[s.id].y - p.y, memory.ships[s.id].x - p.x);
  // From each to the next above it, once round: they turn the other way, so the one above comes behind.
  const order = [...reds].sort((a, b) => memory.ships[a.id].tile - memory.ships[b.id].tile);
  let round = 0;
  order.forEach((s, i) => { if (i) round += (angle(s) - angle(order[i - 1]) + Math.PI * 4) % (Math.PI * 2); });
  assert.ok(round < Math.PI * 2, `${round} is more than once round`);
  for (let i = 0; i < 300; i++) run.go();
  reds.forEach((s, i) => { if (memory.ships[s.id]) assert.equal(memory.ships[s.id].tile, kept[i]); });
});

test("the order of red's ships breaks in an empty stretch of the circle, and stays there", () => {
  const arc = [0.9, 0.95, 0.99, 0.01, 0.03, 0.08], cut = breakAt(arc);
  assert.ok(cut > 0.08 && cut < 0.9, `${cut} is inside the arc`);
  assert.equal(breakAt([...arc, 0.3], cut), cut, 'one more ship does not move it');
  const moved = breakAt([0.4, 0.45, 0.48, 0.5, 0.55], 0.49);
  assert.ok(moved > 0.55 || moved < 0.4, 'it leaves a stretch that has filled');
  const { state, memory } = played(5), home = state.planets.findIndex((p) => p.owner === 'red');
  const reds = state.ships.filter((s) => s.side === 'red' && s.planet === home).map((s) => memory.ships[s.id]).sort((a, b) => a.lie - b.lie);
  const gaps = reds.map((o, i) => (reds[(i + 1) % reds.length].tile - o.tile + 1) % 1);
  assert.ok(gaps.at(-1) >= Math.max(...gaps) / 2, 'from the top ship to the lowest is a long way');
});
