// Plays the simulated people (test/people.js) against a level of the rival,
// from the rules alone, and prints each person's wins and the match lengths.
// For tuning a level by hand; not part of npm test.
//
//   node tools/people-vs-rival.js [level] [seeds] [key=value ...]
//   node tools/people-vs-rival.js easy 8 buildRate=0.4 decideEvery=360 homeSafeTicks=7200
//
// key=value overrides that level's numbers in game/rival.js for this run.
import { LEVELS } from '../game/rival.js';
import { PEOPLE } from '../test/people.js';
import { playMatch } from '../test/matches.js';

const [level = 'easy', seeds = '8', ...overrides] = process.argv.slice(2);
const first = Number(process.env.FIRST ?? 1);
for (const kv of overrides) {
  const [k, v] = kv.split('=');
  if (!(k in LEVELS[level])) throw new Error(`${level} has no '${k}'; it has ${Object.keys(LEVELS[level]).join(', ')}`);
  LEVELS[level][k] = Number(v);
}
console.log(level, JSON.stringify(LEVELS[level]));
for (const person of Object.keys(PEOPLE)) {
  let wins = 0;
  const lengths = [];
  for (let seed = first; seed < first + Number(seeds); seed++) {
    const g = playMatch({ seed, blue: person, red: level });
    if (g.result.winner === 'blue') wins++;
    lengths.push(`${g.result.winner?.[0] ?? '='}${(g.result.tick / 3600).toFixed(1)}`);
  }
  console.log(`${person.padEnd(9)} won ${wins} of ${seeds}   ${lengths.join(' ')}`);
}
