// The rival: it ends matches against itself, beats a side that does nothing,
// loses to a simple attentive player, and repeats from its seed.
//
// Self-play on seeds 1-20, as of this writing: all 20 end by conquest, none by
// the time limit, between 5373 and 15107 ticks (1.5 to 4.2 minutes of game
// time; 19 of them under 2.3). Red wins 18 of them: the rules favour red slightly
// (the same simple script on both sides wins more often as blue, so the bias
// depends on how a side plays, likely from the orbit directions).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, planetsOf, shipsAt, RULES } from '../game/rules/index.js';
import { rival } from '../game/rival.js';

function play(seed, blue, red) {
  const state = createMatch({ seed });
  let spent = 0n, calls = 0;
  while (!result(state)) {
    const start = process.hrtime.bigint();
    const orders = [...blue(state, 'blue'), ...red(state, 'red')];
    spent += process.hrtime.bigint() - start;
    calls += 2;
    step(state, orders);
  }
  return { state, result: result(state), msPerCall: Number(spent) / 1e6 / calls };
}

const idle = () => [];

// A greedy player that pays attention: every half second, each planet with
// ships to spare sends nearly all of them to the cheapest planet to take,
// counting the ships there and the distance, once it has half again as many.
function attentive(state, side) {
  if (state.tick % 30 !== 0) return [];
  const enemy = side === 'blue' ? 'red' : 'blue';
  const out = [];
  for (const p of planetsOf(state, side)) {
    const n = shipsAt(state, p.id, side).length;
    if (n < 6) continue;
    let best = null, bestCost = Infinity, bestDef = 0;
    for (const q of state.planets) {
      if (q.owner === side) continue;
      const def = shipsAt(state, q.id, q.owner === 'neutral' ? 'neutral' : enemy).length;
      const cost = def + Math.hypot(q.x - p.x, q.y - p.y) / 60 + (q.owner === 'neutral' ? 0 : 5);
      if (cost < bestCost) [best, bestCost, bestDef] = [q, cost, def];
    }
    if (best && n - 2 >= bestDef * 1.5 + 4) out.push({ side, from: [p.id], to: best.id, fraction: (n - 2) / n });
  }
  return out;
}

test('20 matches of the rival against itself all end, most by conquest', () => {
  let conquests = 0, slowest = 0, worstMs = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { state, result: r, msPerCall } = play(seed, rival, rival);
    assert.ok(r, `seed ${seed} ended`);
    assert.ok(state.tick <= RULES.maxTicks, `seed ${seed} ended within the rules' time limit`);
    if (r.reason.includes('took every')) conquests++;
    slowest = Math.max(slowest, state.tick);
    worstMs = Math.max(worstMs, msPerCall);
  }
  console.log(`rival self-play: ${conquests} of 20 by conquest, longest ${slowest} ticks, worst ${(worstMs * 1000).toFixed(1)} µs a call`);
  assert.ok(conquests >= 15, `only ${conquests} of 20 ended by conquest`);
  assert.ok(worstMs < 1, `the rival took ${worstMs.toFixed(3)} ms a call on average`);
});

test('the rival beats a side that does nothing, as either side', () => {
  for (const seed of [1, 2, 3]) {
    assert.equal(play(seed, rival, idle).result.winner, 'blue', `as blue, seed ${seed}`);
    assert.equal(play(seed, idle, rival).result.winner, 'red', `as red, seed ${seed}`);
  }
});

test('the rival is beatable: an attentive script wins on some seeds', () => {
  const wins = [];
  for (const seed of [1, 2, 3, 4]) {
    const rivalSide = seed % 2 ? 'blue' : 'red';
    const r = seed % 2 ? play(seed, rival, attentive).result : play(seed, attentive, rival).result;
    if (r.winner && r.winner !== rivalSide) wins.push(`seed ${seed} against the rival as ${rivalSide}`);
  }
  console.log(`attentive script won: ${wins.join(', ') || 'none'}`);
  assert.ok(wins.length >= 1, 'the attentive script never beat the rival; make the rival weaker');
});

test('the same seed gives the same self-play match twice', () => {
  const a = play(5, rival, rival).state;
  const b = play(5, rival, rival).state;
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('the rival leaves the state alone and gives well-formed orders', () => {
  const state = createMatch({ seed: 9 });
  for (let i = 0; i < 3000 && !result(state); i++) {
    const before = JSON.stringify(state);
    const orders = [...rival(state, 'blue'), ...rival(state, 'red')];
    assert.equal(JSON.stringify(state), before, `tick ${state.tick}: rival changed the state`);
    for (const o of orders) {
      assert.ok(state.planets[o.to] && Array.isArray(o.from) && o.fraction > 0 && o.fraction <= 1, JSON.stringify(o));
      for (const id of o.from) assert.equal(state.planets[id].owner, o.side, JSON.stringify(o));
    }
    step(state, orders);
  }
});
