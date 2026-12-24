// Plays whole matches of the rival against itself, spread over the
// machine's cores with worker threads, so the tests that need many matches
// stay quick. Not a test itself: the rival and level tests import it.
//
//   const games = await playMatches([{ seed: 1, blue: 'hard', red: 'normal' }]);
//
// A job: seed, and the level for each side (default 'normal'). A side on
// 'easy' gets noShields, as the game gives it. Each match is played to the
// end. Each game, in the order of the jobs:
//   {state, result, msPerCall, orders: {blue, red}}
// orders lists every order each side gave, with the tick it gave it.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { createMatch, step, result } from '../game/rules/index.js';
import { rival } from '../game/rival.js';

export function playMatch({ seed, blue = 'normal', red = 'normal' }) {
  const level = { blue, red };
  const state = createMatch({ seed, noShields: ['blue', 'red'].filter((side) => level[side] === 'easy') });
  const orders = { blue: [], red: [] };
  let spent = 0n, calls = 0;
  while (!result(state)) {
    const start = process.hrtime.bigint();
    const given = { blue: rival(state, 'blue', blue), red: rival(state, 'red', red) };
    spent += process.hrtime.bigint() - start;
    calls += 2;
    for (const side of ['blue', 'red']) for (const o of given[side]) orders[side].push({ ...o, tick: state.tick });
    step(state, [...given.blue, ...given.red]);
  }
  return { state, result: result(state), msPerCall: Number(spent) / 1e6 / calls, orders };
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
