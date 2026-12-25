// Plays the rival against itself and writes down every order, so that a scene
// can play that match again whatever the rival becomes later:
//
//   node tools/record-match.js 16 > game/recorded.js
import { createMatch, step } from '../game/rules/index.js';
import { rival } from '../game/rival.js';

const seed = Number(process.argv[2]);
if (!Number.isSafeInteger(seed)) throw new Error('usage: node tools/record-match.js SEED');
const state = createMatch({ seed });
const lines = [];
while (!state.over) {
  const orders = [...rival(state, 'blue', 'hard'), ...rival(state, 'red', 'hard')];
  if (orders.length) lines.push(`  ${state.tick}: ${JSON.stringify(orders)},`);
  step(state, orders);
}
console.log(`// One whole match, written by tools/record-match.js: the hard rival against
// itself on the mirror map. ORDERS[tick] is what both sides ordered at that
// tick. Played with the rules from SEED it always ends the same way:
// ${state.over.winner} wins at tick ${state.tick}. The showpiece scenes are moments of it.
// Do not edit it by hand, or record it again: it is how a round's pictures
// are compared with the last one's.

export const SEED = ${seed};
export const ENDS = { winner: '${state.over.winner}', tick: ${state.tick} };
export const ORDERS = {
${lines.join('\n')}
};`);
