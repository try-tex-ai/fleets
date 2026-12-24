// The rival's levels: hard beats normal and normal beats easy in most
// matches, and easy keeps its promises (no shields, and the opponent's home
// planet left alone for the first two minutes).
//
// Each pairing is played to the end on seeds 1-10, the stronger level once
// as blue and once as red: 40 matches, spread over the machine's cores. As of
// this writing hard wins 20 of 20 against normal, and normal 20 of 20 against
// easy (16 of 20 before round 3 made easy build at 40% of the normal speed).
// How each level fares against people is in people.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, MAPS } from '../game/rules/index.js';
import { rival, matchRules } from '../game/rival.js';
import { playMatches } from './matches.js';

const HOME_SAFE = 2 * 60 * 60; // ticks easy leaves the home planet alone
const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
const PAIRS = [['hard', 'normal'], ['normal', 'easy']];

// Every pairing on every seed, `strong` as blue and as red, played once (on
// several cores) and shared by the tests below.
let played = null;
async function matches(strong, weak) {
  const jobs = PAIRS.flatMap(([s, w]) => SEEDS.flatMap((seed) => ['blue', 'red'].map((side) => ({
    seed, side, strong: s, weak: w,
    blue: side === 'blue' ? s : w, red: side === 'blue' ? w : s,
  }))));
  played ??= playMatches(jobs).then((games) => games.map((game, i) => ({ ...jobs[i], ...game })));
  return (await played).filter((g) => g.strong === strong && g.weak === weak);
}

const won = (g) => g.result.winner === g.side;

for (const [strong, weak] of PAIRS) {
  test(`${strong} beats ${weak} in most matches, from either side`, async () => {
    const games = await matches(strong, weak);
    const wins = games.filter(won).length;
    const lost = games.filter((g) => !won(g)).map((g) => `seed ${g.seed} as ${g.side}`);
    console.log(`${strong} against ${weak}: won ${wins} of ${games.length}${lost.length ? `; lost ${lost.join(', ')}` : ''}`);
    assert.ok(wins > games.length / 2, `${strong} won only ${wins} of ${games.length} against ${weak}; the levels in game/rival.js are not in order of strength`);
  });
}

test('easy raises no shields and leaves the opponent\'s home planet alone for two minutes', async () => {
  for (const g of await matches('normal', 'easy')) {
    const home = MAPS.mirror.planets.findIndex((p) => p.owner === g.side);
    const easy = g.side === 'blue' ? 'red' : 'blue';
    assert.ok(g.orders[easy].length > 0, `seed ${g.seed}: easy gave no orders`);
    for (const o of g.orders[easy]) {
      assert.equal(o.shield, undefined, `seed ${g.seed}: easy raised a shield at tick ${o.tick}`);
      if (o.tick < HOME_SAFE) assert.notEqual(o.to, home, `seed ${g.seed}: easy sent ships to the opponent's home planet ${home} at tick ${o.tick}`);
    }
  }
});

// Since round 3 easy builds so slowly that against normal it seldom lives to
// attack a home planet, so this match makes sure it does, and that the check
// above looks at the right planet: easy (red) with a big fleet, against a
// side that does nothing.
test('easy attacks the opponent\'s home planet once its two minutes are up', () => {
  const map = { ...MAPS.mirror, planets: MAPS.mirror.planets.map((p) => (p.owner === 'red' ? { ...p, ships: 60 } : p)) };
  const home = map.planets.findIndex((p) => p.owner === 'blue');
  const state = createMatch({ seed: 1, map, ...matchRules({ red: 'easy' }) });
  let first = null;
  while (first === null && state.tick < HOME_SAFE + 60 * 60 && !result(state)) {
    const orders = rival(state, 'red', 'easy');
    if (orders.some((o) => o.to === home)) first = state.tick;
    step(state, orders);
  }
  assert.ok(first !== null, 'easy never attacked the opponent\'s home planet, even after two minutes');
  assert.ok(first >= HOME_SAFE, `easy attacked the opponent's home planet at tick ${first}, before ${HOME_SAFE}`);
});

test('an unknown level is an error that names the levels', () => {
  assert.throws(() => rival(createMatch({ seed: 1 }), 'blue', 'medium'), /easy, normal, hard/);
});
