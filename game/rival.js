// The rival: the computer's side.
//
//   rival(state, side) -> orders
//
// state is the match state from rules/index.js (read it, never change it);
// side is 'blue' or 'red'. Return a list of orders for this tick, each
// {side, from: [planetIds], to: planetId, fraction}, or [] to do nothing.
// It is deterministic: no Math.random and no clock, so a match repeats from
// its seed. Call it every tick; it decides only every DECIDE_EVERY ticks
// (about two thirds of a second) and returns [] in between.
//
// It plays fair: it reads only what the player can see on the screen (who
// owns each planet, the ships orbiting it and the ships in flight with where
// they head), and sends ships with the same orders the player gives. At each
// decision it gives at most one order to defend and one to attack or expand:
//
// 1. Defend: a planet of its own that enemy ships are at or flying to, and
//    that would fall, gets help from its nearest planets that can spare it.
// 2. Expand or attack: of the planets it does not own, it picks the one
//    worth most for the force needed to take it and the distance, and sends
//    that force, plus a margin, from its nearest planets, once it has it.
//    Each planet keeps a small guard at home, which is what an attentive
//    player can exploit.
// 3. When its planets are nearly full (they stop building), it accepts a
//    thinner margin rather than wait for ever.

import { RULES, kind, DEFAULT_KIND } from './rules/index.js';

const DECIDE_EVERY = 40; // ticks between decisions, 2/3 of a second
const SHIP = kind(DEFAULT_KIND).stats;
const SPEED = SHIP.speed; // pixels a second a ship flies; for guessing arrival
const MARGIN = 1.4; // send this many times the defenders...
const MARGIN_FULL = 1.1; // ...or this many, once its planets are nearly full
const EXTRA = 3; // ...plus this many ships
const GUARD = 2; // ships each planet keeps home, plus GUARD_PER_SIZE a size
const GUARD_PER_SIZE = 1;
const CAPACITY_PER_SIZE = RULES.capacityPerSize;
const BUILD_RATE = RULES.productionPerSize / SHIP.cost; // ships a second a planet makes per size

export function rival(state, side) {
  if (state.over) return [];
  // When in the cycle this side decides: varies with the seed, never the same
  // tick for both sides.
  const phase = ((state.seed >>> 0) * 7 + (side === 'red' ? DECIDE_EVERY / 2 : 0)) % DECIDE_EVERY;
  if (state.tick % DECIDE_EVERY !== phase) return [];

  const planets = state.planets;
  const n = planets.length;
  const mine = new Array(n).fill(0); // my ships orbiting
  const foes = new Array(n).fill(0); // enemy ships orbiting
  const neutrals = new Array(n).fill(0); // neutral ships orbiting
  const toMine = new Array(n).fill(0); // my ships flying there
  const toFoe = new Array(n).fill(0); // enemy ships flying there
  for (const s of state.ships) {
    if (s.hp <= 0) continue;
    if (s.planet !== null) {
      if (s.side === side) mine[s.planet]++;
      else if (s.side === 'neutral') neutrals[s.planet]++;
      else foes[s.planet]++;
    } else if (s.dest !== null) {
      if (s.side === side) toMine[s.dest]++;
      else toFoe[s.dest]++;
    }
  }

  const own = planets.filter((p) => p.owner === side);
  if (!own.length) return [];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // What each of my planets needs to hold, and what it can spare.
  const threat = new Array(n).fill(0);
  const spare = new Array(n).fill(0);
  for (const p of own) {
    threat[p.id] = foes[p.id] + toFoe[p.id];
    const keep = Math.ceil(threat[p.id] * 1.2) + GUARD + GUARD_PER_SIZE * p.size;
    spare[p.id] = Math.max(0, mine[p.id] - keep);
  }

  const orders = [];
  // Sends `count` ships to `target`, nearest planets first. Returns whether
  // it could.
  const gather = (target, count, exclude = -1) => {
    const from = own.filter((p) => p.id !== target.id && p.id !== exclude && spare[p.id] > 0);
    from.sort((a, b) => dist(a, target) - dist(b, target) || a.id - b.id);
    if (from.reduce((sum, p) => sum + spare[p.id], 0) < count) return false;
    let left = count;
    for (const p of from) {
      if (left <= 0) break;
      const take = Math.min(left, spare[p.id]);
      orders.push({ side, from: [p.id], to: target.id, fraction: take / mine[p.id] });
      spare[p.id] -= take;
      mine[p.id] -= take;
      left -= take;
    }
    return true;
  };

  // 1. Defend the most valuable planet in danger.
  let worst = null, worstNeed = 0;
  for (const p of own) {
    if (!threat[p.id]) continue;
    const need = Math.ceil(threat[p.id] * 1.3 + 2 - mine[p.id] - toMine[p.id]);
    if (need > 0 && (!worst || p.size > worst.size || (p.size === worst.size && need < worstNeed))) {
      worst = p;
      worstNeed = need;
    }
  }
  if (worst) gather(worst, worstNeed, worst.id);

  // 2. Expand or attack: the best value for the force and the distance.
  let full = 0, room = 0;
  for (const p of own) {
    full += mine[p.id];
    room += CAPACITY_PER_SIZE * p.size;
  }
  const margin = full >= room * 0.8 ? MARGIN_FULL : MARGIN;
  const available = own.reduce((sum, p) => sum + spare[p.id], 0);
  let best = null, bestNeed = 0, bestScore = -Infinity;
  for (const t of planets) {
    if (t.owner === side) continue;
    let near = Infinity;
    for (const p of own) near = Math.min(near, dist(p, t));
    const seconds = near / SPEED;
    let defenders;
    if (t.owner === 'neutral') defenders = neutrals[t.id] + foes[t.id] + toFoe[t.id];
    else defenders = foes[t.id] + toFoe[t.id] + BUILD_RATE * t.size * seconds;
    const need = Math.ceil(defenders * margin + EXTRA + t.size) - toMine[t.id];
    if (need <= 0) continue; // enough on the way already
    const value = t.size * (t.owner === 'neutral' ? 1 : 1.5);
    // A small tie-break from the seed, so matches differ. It counts
    // decisions, not ticks, and names a planet by its mirror pair, so both
    // sides get the same tie-breaks on their own halves.
    const decision = Math.floor(state.tick / DECIDE_EVERY);
    const jitter = (((state.seed + t.twin * 31 + decision * 7) % 13) / 13) * 0.05;
    const score = value / (need + seconds * 2) + jitter * value / (need + 1);
    if (score > bestScore) [best, bestNeed, bestScore] = [t, need, score];
  }
  if (best && available >= bestNeed) gather(best, bestNeed);

  // 3. A full planet moves its spare ships to its planet nearest the enemy,
  // where they are of more use than idling.
  const enemy = planets.filter((p) => p.owner !== side && p.owner !== 'neutral');
  if (enemy.length && own.length > 1) {
    const front = (p) => Math.min(...enemy.map((e) => dist(p, e)));
    const forward = own.reduce((a, b) => (front(b) < front(a) ? b : a));
    for (const p of own) {
      if (p === forward || mine[p.id] < CAPACITY_PER_SIZE * p.size - 1 || spare[p.id] <= 0) continue;
      if (mine[forward.id] + toMine[forward.id] >= CAPACITY_PER_SIZE * forward.size) continue;
      const take = Math.min(spare[p.id], Math.ceil(p.size * 3));
      orders.push({ side, from: [p.id], to: forward.id, fraction: take / mine[p.id] });
      spare[p.id] -= take;
      mine[p.id] -= take;
    }
  }
  return orders;
}

export default rival;
