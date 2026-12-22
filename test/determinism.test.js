// The same seed and the same orders play the same match, every time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, planetsOf, shipsAt, SIDES } from '../game/rules/index.js';

// A plain scripted player, enough to make plenty happen.
function orders(state) {
  if (state.tick % 90 !== 0) return [];
  const out = [];
  for (const side of SIDES) {
    for (const p of planetsOf(state, side)) {
      if (shipsAt(state, p.id, side).length < 8) continue;
      let best = null, bestD = Infinity;
      for (const q of state.planets) {
        if (q.owner === side) continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bestD) [best, bestD] = [q, d];
      }
      if (best) out.push({ side, from: [p.id], to: best.id, fraction: 0.6 });
    }
  }
  return out;
}

function play(seed, ticks, state = createMatch({ seed })) {
  let events = 0;
  for (let i = 0; i < ticks && !result(state); i++) events += step(state, orders(state)).length;
  return { state, events };
}

test('the same seed and orders give an identical match after 3000 ticks', () => {
  const a = play(7, 3000);
  const b = play(7, 3000);
  assert.ok(a.events > 100, 'something happened');
  assert.ok(a.state.tick > 2000);
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
});

test('different seeds give different matches', () => {
  assert.notEqual(JSON.stringify(play(1, 600).state.ships), JSON.stringify(play(2, 600).state.ships));
});

test('the state holds the whole match: a copy carries on exactly like the original', () => {
  const { state } = play(11, 1000);
  const copy = JSON.parse(JSON.stringify(state));
  play(11, 1000, state);
  play(11, 1000, copy);
  assert.equal(JSON.stringify(copy), JSON.stringify(state));
});
