// The rules of Fleets. They know nothing of the screen: no DOM, no canvas,
// no clock, no Math.random. Everything runs in fixed ticks of 1/60 s from a
// seed, so the same seed and the same orders give the same match.
//
//   import { createMatch, step, result } from './rules/index.js';
//   const state = createMatch({ seed: 1, mapName: 'mirror' });
//   const events = step(state, [{ side: 'blue', from: [0], to: 3, fraction: 0.5 }]);
//   result(state);   // null, or {winner, loser, reason, tick}
//
// createMatch({seed, mapName, map, noShields, shieldRecharge, buildRate}) -> state
//   map (a map object, see maps.js) overrides mapName. Default map: 'mirror'.
//   noShields: ['red'] gives the listed sides no shields and no recharge,
//   ever (the easy rival). shieldRecharge: seconds for one shield to come
//   back in this match, instead of RULES.shieldRecharge. buildRate: {red: 0.5}
//   makes the planets a side owns build at that part (above 0, up to 1) of the
//   normal speed, for the whole match (the easy rival); a side not listed
//   builds at 1. A planet builds at the rate of the side that owns it now.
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
// A shield order: {side, shield: planetId}   (no from/to)
//   Raises a shield on that planet for RULES.shieldSeconds (15). While it is
//   up, ships of `side` orbiting that planet take RULES.shieldDamage (half)
//   of any damage, after the ship's own hooks; ships in flight are not
//   covered. It ends on its own, or at once if the planet changes hands.
//   One shield at a time on a planet. Skipped if `side` does not own the
//   planet, has no shields left, or the planet already has one up. Each side
//   starts with RULES.shieldStart (2) and holds at most RULES.shieldMax (3);
//   below that, one comes back every RULES.shieldRecharge (60) seconds, the
//   timer starting when it drops below the most. Both kinds of order may be
//   in the same list.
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
//              build (ship kind it makes), progress, strength, maxStrength,
//              shield (null, or {side, until}: until is the tick it ends)}]
//   shields: {blue: {count, max, recharge}, red: {...}}  shields in hand, the
//            most it can hold (0 with noShields), and ticks until the next
//            comes back (0 when full)
//   shieldRecharge: ticks for one shield to come back in this match
//   buildRate: {blue, red}  part of the normal build speed each side's planets
//            build at (1 unless createMatch was given less)
//   ships:   [{id, kind, side, x, y, heading, hp, planet (id it orbits, or
//              null in flight), dest (id it flies to, or null), hidden, ...}]
//
// events, each {type, ...}:
//   launch   {side, from, to, count, ships: [ids]}   ships left a planet
//   built    {planet, side, ship, kind}              a planet made a ship
//   shot     {ship, target, side, x, y, tx, ty}      one ship shot another
//   died     {ship, kind, side, x, y}                a ship was destroyed
//   captured {planet, from, to}                      a planet changed hands
//   shield   {planet, side, until}                   a shield went up
//   shieldEnd {planet, side}                         a shield ended (time or capture)
//   shieldBack {side, count}                         a side got a shield back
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
