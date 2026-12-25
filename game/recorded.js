// One whole match, written by tools/record-match.js: the hard rival against
// itself on the mirror map. ORDERS[tick] is what both sides ordered at that
// tick. Played with the rules from SEED it always ends the same way:
// blue wins at tick 9304. The showpiece scenes are moments of it.
// Do not edit it by hand, or record it again: it is how a round's pictures
// are compared with the last one's.

export const SEED = 16;
export const ENDS = { winner: 'blue', tick: 9304 };
export const ORDERS = {
  1932: [{"side":"red","from":[4],"to":6,"fraction":0.75}],
  1952: [{"side":"blue","from":[0],"to":2,"fraction":0.75}],
  5052: [{"side":"red","from":[6],"to":8,"fraction":0.7894736842105263},{"side":"red","from":[4],"to":8,"fraction":0.6111111111111112}],
  5072: [{"side":"blue","from":[2],"to":6,"fraction":0.65}],
  5192: [{"side":"blue","from":[2],"to":6,"fraction":0.14285714285714285}],
  5492: [{"side":"red","from":[4],"to":8,"fraction":0.125}],
  5552: [{"side":"blue","from":[2],"to":6,"fraction":0.14285714285714285}],
  5712: [{"side":"blue","from":[2],"to":6,"fraction":0.14285714285714285}],
  5752: [{"side":"blue","from":[2],"to":6,"fraction":0.3333333333333333},{"side":"blue","from":[0],"to":6,"fraction":0.3}],
  6052: [{"side":"red","from":[8],"to":2,"fraction":0.5652173913043478}],
  6072: [{"side":"blue","from":[0],"to":2,"fraction":0.6875},{"side":"blue","from":[6],"to":2,"fraction":0.23076923076923078}],
  6792: [{"side":"blue","from":[6],"to":4,"fraction":0.7894736842105263},{"side":"blue","from":[2],"to":4,"fraction":0.6363636363636364},{"side":"blue","from":[0],"to":4,"fraction":0.25}],
  6992: [{"side":"blue","from":[2],"to":4,"fraction":0.14285714285714285}],
  7272: [{"side":"blue","from":[6],"to":4,"fraction":0.2},{"side":"blue","from":[2],"to":4,"fraction":0.42857142857142855},{"side":"blue","from":[0],"to":4,"fraction":0.375}],
  8432: [{"side":"blue","from":[2],"to":8,"fraction":0.42857142857142855},{"side":"blue","from":[6],"to":8,"fraction":0.42857142857142855},{"side":"blue","from":[0],"to":8,"fraction":0.5},{"side":"blue","from":[4],"to":8,"fraction":0.8076923076923077}],
  8472: [{"side":"blue","from":[2],"to":8,"fraction":0.2}],
  8712: [{"side":"blue","from":[6],"to":8,"fraction":0.2}],
  9232: [{"side":"blue","from":[2],"to":8,"fraction":0.3333333333333333},{"side":"blue","from":[6],"to":8,"fraction":0.2},{"side":"blue","from":[0],"to":8,"fraction":0.375},{"side":"blue","from":[4],"to":8,"fraction":0.3333333333333333}],
};
