// Plays whole matches of the rival against itself, spread over the
// machine's cores with worker threads, so the tests that need many matches
// stay quick. Not a test itself: the rival and level tests import it.
//
//   const games = await playMatches([{ seed: 1, blue: 'hard', red: 'normal' }]);
//
// A job: seed, and for each side a level of the rival (default 'normal') or
// a person from people.js ('careful', 'waiting', 'beginner'); maxTicks, to
// stop a match early and give it to the side ahead (more planets, then
// ships), as the rules do when time runs out. A side on
// 'easy' gets no shields and its slower build rate, as the game gives it
// (matchRules in game/rival.js). Each match is played to the
// end. Each game, in the order of the jobs:
//   {state, result, msPerCall, orders: {blue, red}}
// orders lists every order each side gave, with the tick it gave it.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { createMatch, step, result } from '../game/rules/index.js';
import { rival, matchRules, LEVELS } from '../game/rival.js';
import { PEOPLE } from './people.js';

export function playMatch({ seed, blue = 'normal', red = 'normal', maxTicks = Infinity }) {
  const players = { blue, red };
  const levels = {}, play = {};
  for (const [side, name] of Object.entries(players)) {
    if (PEOPLE[name]) play[side] = PEOPLE[name];
    else if (LEVELS[name]) {
      levels[side] = name;
      play[side] = (state) => rival(state, side, name);
    } else throw new Error(`playMatch: '${name}' is neither a level (${Object.keys(LEVELS).join(', ')}) nor a person (${Object.keys(PEOPLE).join(', ')})`);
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

export function playMatches(jobs) {
  const workers = Math.max(1, Math.min(availableParallelism(), 4, jobs.length));
  const games = new Array(jobs.length);
  let next = 0;
  return Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    const give = () => {
      if (next >= jobs.length) return worker.terminate().then(resolve, reject);
      const i = next++;
      worker.once('message', (game) => {
        games[i] = game;
        give();
      });
      worker.postMessage(jobs[i]);
    };
    worker.on('error', reject);
    give();
  }))).then(() => games);
}

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage(playMatch(job)));
}
