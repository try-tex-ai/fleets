// Every level of the rival against simulated people (test/people.js), in
// real matches from the rules: the person is blue, the rival red, as in the
// game. On easy the people must win: the careful and the waiting player
// nearly always, the slow beginner in most matches, and attacking from the
// start at least as often as waiting two minutes. Normal and hard are only
// printed, for the next round to act on.
//
// To keep npm test under a minute a match stops at STOP and goes to the side
// ahead (more planets, then ships), as the rules judge one that runs out of
// time; the printout says how many ended by conquest. Tune by hand, with
// more seeds, in tools/people-vs-rival.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PEOPLE } from './people.js';
import { playMatches } from './matches.js';

const STOP = 6 * 60 * 60; // ticks: six minutes
const SEEDS = { easy: [1, 2, 3, 4, 5, 6], normal: [1, 2], hard: [1, 2] };

const jobs = Object.entries(SEEDS).flatMap(([level, seeds]) => Object.keys(PEOPLE).flatMap((person) =>
  seeds.map((seed) => ({ seed, person, level, blue: person, red: level, maxTicks: STOP }))));
let played = null;
async function wins(level, person) {
  played ??= playMatches(jobs).then((games) => games.map((game, i) => ({ ...jobs[i], ...game })));
  const games = (await played).filter((g) => g.level === level && g.person === person);
  const won = games.filter((g) => g.result.winner === 'blue');
  const conquests = won.filter((g) => g.result.reason.includes('took every')).length;
  const minutes = games.map((g) => (g.result.tick / 3600).toFixed(1)).join(' ');
  console.log(`${level}, ${person}: won ${won.length} of ${games.length} (${conquests} by conquest); minutes: ${minutes}`);
  return won.length;
}

test('easy: the careful and the waiting player nearly always win, and attacking early wins at least as often as waiting', async () => {
  const n = SEEDS.easy.length;
  const careful = await wins('easy', 'careful');
  const waiting = await wins('easy', 'waiting');
  assert.ok(careful >= n - 1, `the careful player won only ${careful} of ${n} on easy; easy is too strong (LEVELS.easy in game/rival.js)`);
  assert.ok(waiting >= n - 1, `the waiting player won only ${waiting} of ${n} on easy; easy is too strong (LEVELS.easy in game/rival.js)`);
  assert.ok(careful >= waiting, `on easy, attacking from the start won ${careful} of ${n} but waiting two minutes won ${waiting}; attacking early should pay at least as well`);
});

test('easy: the slow beginner wins most matches', async () => {
  const n = SEEDS.easy.length;
  const beginner = await wins('easy', 'beginner');
  assert.ok(beginner > n / 2, `the slow beginner won only ${beginner} of ${n} on easy; easy is too strong (LEVELS.easy in game/rival.js)`);
});

test('normal and hard against the people (printed, not checked)', async () => {
  for (const level of ['normal', 'hard']) {
    for (const person of Object.keys(PEOPLE)) await wins(level, person);
  }
});
