// The rival on its default level, normal: it ends matches against itself,
// fairly for both sides and in three to five minutes, beats a side that does
// nothing, loses to a simple attentive player, and repeats from its seed.
// The levels against each other are in levels.test.js.
//
// Self-play on seeds 1-40 (normal, with shields), as of this writing: blue
// wins 18 and red 22, all by conquest, at most 23281 ticks (6.5 minutes of
// game time; median 13564, 3.8 minutes; 34 of 40 between 3 and 5 minutes).
// Round 1's rival (no levels, no shields) gave blue 19, red 21, median 13559.
// Before the rules were made a mirror (round-1/fairness) red won 34 of 40 and
// the median was 6194 ticks, 1.7 minutes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, planetsOf, shipsAt, RULES } from '../game/rules/index.js';
import { rival } from '../game/rival.js';
import { playMatches } from './matches.js';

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

// The rival against itself on seeds 1-40, played once (on several cores)
// and shared by the tests below.
let selfPlayed = null;
function selfPlay() {
  selfPlayed ??= playMatches(Array.from({ length: 40 }, (_, i) => ({ seed: i + 1 })));
  return selfPlayed;
}

test('20 matches of the rival against itself all end, most by conquest', async () => {
  const games = await selfPlay();
  let conquests = 0, slowest = 0, worstMs = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { state, result: r, msPerCall } = games[seed - 1];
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

test('the rival against itself: each side wins 35% to 65% of 40 matches', async () => {
  const wins = { blue: 0, red: 0, draw: 0 };
  for (const { result: r } of await selfPlay()) wins[r.winner ?? 'draw']++;
  console.log(`rival self-play, 40 seeds: blue ${wins.blue}, red ${wins.red}, draws ${wins.draw}`);
  for (const side of ['blue', 'red']) {
    assert.ok(wins[side] >= 14 && wins[side] <= 26, `${side} won ${wins[side]} of 40; the rules or the rival favour a side. Check that both sides are treated as mirror images (test/mirror.test.js)`);
  }
});

test('the rival against itself: most matches take three to five minutes', async () => {
  const ticks = (await selfPlay()).map((m) => m.result.tick).sort((a, b) => a - b);
  const inRange = ticks.filter((t) => t >= 3 * 3600 && t <= 5 * 3600).length;
  const median = ticks[ticks.length >> 1];
  console.log(`rival self-play, 40 seeds: median ${median} ticks, ${inRange} of 40 between 3 and 5 minutes`);
  assert.ok(median >= 3 * 3600 && median <= 5 * 3600, `the median match took ${median} ticks; it should be 10800 to 18000 (3 to 5 minutes)`);
  assert.ok(inRange >= 24, `only ${inRange} of 40 matches took 3 to 5 minutes`);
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

test('the same seed gives the same self-play match twice', async () => {
  const a = (await selfPlay())[4].state; // seed 5, played once already, in a worker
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
