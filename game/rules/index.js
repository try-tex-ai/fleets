// The rules of Fleets. They know nothing of the screen: no DOM, no canvas,
// no clock, no Math.random. Everything runs in fixed ticks of 1/60 s from a
// seed, so the same seed and the same orders give the same match.
//
//   import { createMatch, step, result } from './rules/index.js';
//   const state = createMatch({ seed: 1, mapName: 'mirror' });
//   const events = step(state, [{ side: 'blue', from: [0], to: 3, fraction: 0.5 }]);
//   result(state);   // null, or {winner, loser, reason, tick}
//
// createMatch({seed, mapName, map}) -> state
//   map (a map object, see maps.js) overrides mapName. Default map: 'mirror'.
//
// step(state, orders) -> events
//   Applies the orders, then advances one tick. Changes state in place. The
//   events are also in state.events until the next step. Does nothing once
//   the match is over.
//
// An order: {side: 'blue'|'red', from: [planetId, ...], to: planetId, fraction}
//   Each `from` planet that `side` owns sends that part (0..1] of its own
//   ships orbiting it to `to`, at least one if it has any. Orders that make
//   no sense now (a planet not yours, no ships) are skipped, not errors.
//
// result(state) -> null | {winner, loser, reason, tick}
//   e.g. {winner: 'blue', loser: 'red', reason: 'blue took every planet and
//   ship of red'}. A side loses when it has no planets and no ships. After
//   RULES.maxTicks the side with more planets (then ships) wins. winner is
//   null for a draw.
//
// state (plain data; JSON.stringify gives the whole match):
//   tick, seed, map, width, height, over
//   planets: [{id, x, y, size (1-3), radius, owner ('blue'|'red'|'neutral'),
//              build (ship kind it makes), progress, strength, maxStrength}]
//   ships:   [{id, kind, side, x, y, heading, hp, planet (id it orbits, or
//              null in flight), dest (id it flies to, or null), hidden, ...}]
//
// events, each {type, ...}:
//   launch   {side, from, to, count, ships: [ids]}   ships left a planet
//   built    {planet, side, ship, kind}              a planet made a ship
//   shot     {ship, target, side, x, y, tx, ty}      one ship shot another
//   died     {ship, kind, side, x, y}                a ship was destroyed
//   captured {planet, from, to}                      a planet changed hands
//   over     {winner, loser, reason, tick}           the match ended
//   A ship's hooks may add events of their own types.
//
// Also exported: SHIP_KINDS (id -> ship definition, with draw()), MAPS,
// SIDES, NEUTRAL, TICK, RULES, and the queries below.

export { createMatch, step, result, hostile, TICK, SIDES, NEUTRAL, RULES } from './match.js';
export { MAPS, DEFAULT_MAP, WIDTH, HEIGHT } from './maps.js';
export { SHIP_KINDS, DEFAULT_KIND, kind, checkShip, HOOKS, STAT_RANGES } from './kinds.js';

// Ships of `side` orbiting planet `planetId`.
export function shipsAt(state, planetId, side) {
  return state.ships.filter((s) => s.planet === planetId && s.side === side);
}

// Planets `side` owns.
export function planetsOf(state, side) {
  return state.planets.filter((p) => p.owner === side);
}

// All ships of `side`, orbiting or in flight.
export function shipsOf(state, side) {
  return state.ships.filter((s) => s.side === side);
}
