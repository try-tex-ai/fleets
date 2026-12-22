// Every kind of ship in the game, one line each.
//
// To add a ship: write game/ships/<id>.js and add one line below,
//   export { default as <id> } from './<id>.js';
// where <id> is the ship's id, its file name and its export name, all the same.
// Nothing else changes. `npm test` checks the ship against the rules below
// and says what to fix.
//
// A ship file default-exports one plain object:
//
//   {
//     id: 'fighter',          // lowercase letters, same as the file name
//     name: 'Fighter',        // for people; names what it does
//     about: '...',           // one sentence: its ability, when to send it
//     stats: {
//       speed,    // pixels per second in flight (10..300)
//       health,   // hit points (> 0)
//       damage,   // hit points taken from the target per shot (>= 0)
//       reload,   // seconds between shots (> 0)
//       range,    // pixels it can shoot (10..200)
//       cost,     // production points to build one; a planet of size s
//                 // makes s points a second (> 0)
//       capture,  // planet strength it wears down per second (>= 0)
//     },
//     draw(ctx, x, y, heading, colour) { ... },
//     hooks: { ... },         // optional; only the names below
//   }
//
// To change a few numbers of another ship, import it and spread its stats:
//   import fighter from './fighter.js';
//   stats: { ...fighter.stats, speed: 90 },
//
// draw: draw the ship on a CanvasRenderingContext2D, centred on (x, y),
// nose pointing at `heading` (radians, 0 = +x, screen y grows down), about
// 12 pixels across, filled with `colour`. Draw only the ship's own shape:
// the screen adds whatever tells the sides apart. Leave ctx as you found it
// (ctx.save() first, ctx.restore() last). No text, no images.
//
// hooks: each is optional, and is called as hook(ship, ..., api).
//   onSpawn(ship, api)                   just built, or placed at the start
//   onTick(ship, api)                    every tick, before it moves
//   onFire(ship, target, damage, api)    it shoots `target`; return the damage
//                                        to deal (a number), or nothing to keep it
//   onDamaged(ship, amount, source, api) it is about to lose `amount`; return
//                                        the amount to take, or nothing to keep it.
//                                        `source` is a ship, or null
//   onArrive(ship, planet, api)          it reached the planet it was sent to
//   onDeath(ship, api)                   its health reached 0; it is removed after
//
// `ship` is the ship's own record: {id, kind, side, x, y, heading, hp,
// planet, dest, hidden, data, ...}. Keep what the ability needs to remember
// in ship.data, as plain numbers, strings and booleans. Set ship.hidden =
// true and enemies will not aim at it.
//
// `api` is how a hook acts on the match:
//   api.dt                        seconds in one tick (1/60)
//   api.tick                      the tick number
//   api.random()                  a number in [0, 1) from the match's seed
//   api.stats(ship)               the stats of that ship's kind
//   api.shipsNear(x, y, radius)   living ships within radius, itself included
//   api.damage(target, amount, source)
//   api.heal(target, amount)      up to its kind's health
//   api.slow(target, factor, seconds)  its speed is multiplied by factor
//   api.planet(id)                a planet record
//   api.emit(event)               add an event for the screen: {type, ...}
//
// A hook must not use Math.random, the clock or anything outside the
// match: the same seed and orders must play the same match.

export { default as fighter } from './fighter.js';
export { default as mender } from './mender.js';
