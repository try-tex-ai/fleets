// Plays whole matches of the rival against itself, spread over the
// machine's cores with worker threads, so the tests that need many matches
// stay quick. Not a test itself: the rival and level tests import it.
//
//   const games = await playMatches([{ seed: 1, blue: 'hard', red: 'normal' }]);
//
// A job: seed, and for each side a level of the rival (default 'normal'), a
// person from people.js ('careful', 'waiting', 'beginner') or a script from
// SCRIPTS below ('idle', 'attentive'); maxTicks, to stop a match early and
// give it to the side ahead (more planets, then ships), as the rules do when
// time runs out. A side on 'easy' gets no shields and its slower build rate,
// as the game gives it (matchRules in game/rival.js). Each match is played to
// the end. Each game, in the order of the jobs:
//   {state, result, msPerCall, orders: {blue, red}}
// orders lists every order each side gave, with the tick it gave it.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { createMatch, step, result, planetsOf, shipsAt } from '../game/rules/index.js';
import { rival, matchRules, LEVELS } from '../game/rival.js';
import { PEOPLE } from './people.js';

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

// Plain players that are neither a level nor a person: one does nothing.
export const SCRIPTS = { idle: () => [], attentive };

export function playMatch({ seed, blue = 'normal', red = 'normal', maxTicks = Infinity }) {
  const players = { blue, red };
  const levels = {}, play = {};
  for (const [side, name] of Object.entries(players)) {
    if (PEOPLE[name]) play[side] = PEOPLE[name];
    else if (SCRIPTS[name]) play[side] = SCRIPTS[name];
    else if (LEVELS[name]) {
      levels[side] = name;
      play[side] = (state) => rival(state, side, name);
    } else throw new Error(`playMatch: '${name}' is neither a level (${Object.keys(LEVELS).join(', ')}), a person (${Object.keys(PEOPLE).join(', ')}) nor a script (${Object.keys(SCRIPTS).join(', ')})`);
  }
  const state = createMatch({ seed, ...matchRules(levels) });
  const orders = { blue: [], red: [] };
  let spent = 0n, calls = 0;
  while (!result(state) && state.tick < maxTicks) {
    const start = process.hrtime.bigint();
    const given = { blue: play.blue(state, 'blue'), red: play.red(state, 'red') };
    spent += process.hrtime.bigint() - start;
    calls += 2;
    for (const side of ['blue', 'red']) for (const o of given[side]) orders[side].push({ ...o, tick: state.tick });
    step(state, [...given.blue, ...given.red]);
  }
  return { state, result: result(state) ?? ahead(state), msPerCall: Number(spent) / 1e6 / calls, orders };
}

// Who is ahead in a match stopped at maxTicks, judged as the rules judge a
// match that runs out of time: more planets, then more ships.
function ahead(state) {
  const score = (side) => [state.planets.filter((p) => p.owner === side).length, state.ships.filter((s) => s.side === side).length];
  const b = score('blue'), r = score('red');
  for (const i of [0, 1]) {
    if (b[i] !== r[i]) return { winner: b[i] > r[i] ? 'blue' : 'red', reason: 'stopped early, ahead', tick: state.tick };
  }
  return { winner: null, reason: 'stopped early, even', tick: state.tick };
}

// The workers take the next job themselves, from a counter they share, so
// they never wait for the main thread, which may be busy with a test.
export function playMatches(jobs) {
  const workers = Math.max(1, Math.min(availableParallelism(), 4, jobs.length));
  const games = new Array(jobs.length);
  const next = new Int32Array(new SharedArrayBuffer(4));
  return Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs, next } });
    worker.on('message', ([i, game]) => { games[i] = game; });
    worker.on('error', reject);
    worker.on('exit', resolve);
  }))).then(() => games);
}

if (!isMainThread) {
  const { jobs, next } = workerData;
  for (let i; (i = Atomics.add(next, 0, 1)) < jobs.length;) parentPort.postMessage([i, playMatch(jobs[i])]);
}
