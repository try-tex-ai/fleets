// Tunes RULES.shieldRecharge: the computer plays itself (both sides the same
// level, normal and hard, both using shields) with each recharge time over a
// set of seeds, and says how close the matches were. Run it once by hand,
// not in npm test (it takes a few minutes):
//
//   node tools/tune-shields.js [firstSeed] [lastSeed]      default 1 20
//
// The measure: the gap at three minutes (or at the end, if sooner) between
// the two sides' planets + ships, as a part of both together:
// |blue - red| / (blue + red), 0 for dead level, 1 when one side has
// everything. The smallest average gap wins; on a tie, the most matches that
// lasted three to five minutes; then the value the rules have now. It also
// prints the median length, blue's wins and the shields raised.
import { createMatch, step, result, RULES } from '../game/rules/index.js';
import { rival } from '../game/rival.js';

const RECHARGES = [45, 60, 90];
const LEVELS = ['normal', 'hard'];
const AT = 3 * 60 * 60; // ticks: three minutes
const [first = 1, last = 20] = process.argv.slice(2).map(Number);

const score = (state, side) =>
  state.planets.filter((p) => p.owner === side).length + state.ships.filter((s) => s.side === side).length;
const gapOf = (state) => {
  const b = score(state, 'blue'), r = score(state, 'red');
  return b + r ? Math.abs(b - r) / (b + r) : 0;
};

function play(seed, level, shieldRecharge) {
  const state = createMatch({ seed, shieldRecharge });
  let gap = null, shields = 0;
  while (!result(state)) {
    const orders = [...rival(state, 'blue', level), ...rival(state, 'red', level)];
    shields += orders.filter((o) => o.shield !== undefined).length;
    step(state, orders);
    if (state.tick === AT) gap = gapOf(state);
  }
  return { ticks: state.tick, gap: gap ?? gapOf(state), shields, winner: result(state).winner };
}

const rows = [];
for (const recharge of RECHARGES) {
  const all = [];
  for (const level of LEVELS) {
    const games = [];
    for (let seed = first; seed <= last; seed++) games.push(play(seed, level, recharge));
    all.push(...games);
    rows.push({ recharge, level, ...summary(games) });
  }
  rows.push({ recharge, level: 'both', ...summary(all) });
}

function summary(games) {
  const ticks = games.map((g) => g.ticks).sort((a, b) => a - b);
  return {
    gap: +(games.reduce((s, g) => s + g.gap, 0) / games.length).toFixed(3),
    in3to5: `${games.filter((g) => g.ticks >= 3 * 3600 && g.ticks <= 5 * 3600).length}/${games.length}`,
    medianTicks: ticks[ticks.length >> 1],
    blueWins: games.filter((g) => g.winner === 'blue').length,
    shieldsPerMatch: +(games.reduce((s, g) => s + g.shields, 0) / games.length).toFixed(1),
    mostShields: Math.max(...games.map((g) => g.shields)),
  };
}

console.log(`seeds ${first}-${last}; gap = mean |blue - red| / (blue + red) of planets + ships at 3 minutes`);
console.table(rows);
// Closest first: the smallest gap, then the most matches of 3 to 5 minutes,
// then the value the rules have now (no change without a reason).
const lasting = (r) => +r.in3to5.split('/')[0];
const both = rows.filter((r) => r.level === 'both').sort((a, b) =>
  a.gap - b.gap || lasting(b) - lasting(a) || (b.recharge === RULES.shieldRecharge) - (a.recharge === RULES.shieldRecharge));
const [win, next] = both;
const why = win.gap < next.gap ? 'smallest gap' : lasting(win) > lasting(next) ? 'same gap, most matches of 3-5 minutes' : 'a tie, so the rules keep their value';
console.log(`closest matches: shieldRecharge ${win.recharge} s (${why})`);
