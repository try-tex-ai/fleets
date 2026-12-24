// The rival: the computer's side.
//
//   rival(state, side, level = 'normal') -> orders
//
// state is the match state from rules/index.js (read it, never change it);
// side is 'blue' or 'red'; level is 'easy', 'normal' or 'hard' (see LEVELS).
// Return a list of orders for this tick, each
// {side, from: [planetIds], to: planetId, fraction} or a shield order
// {side, shield: planetId}, or [] to do nothing.
// It is deterministic: no Math.random and no clock, so a match repeats from
// its seed. Call it every tick; it decides only every `decideEvery` ticks of
// its level and returns [] in between.
//
// It plays fair: it reads only what the player can see on the screen (who
// owns each planet, the ships orbiting it, the ships in flight with where
// they head, and its own shields), and gives the same orders the player gives. At each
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
// 4. Shield (normal and hard): a planet of its own where enemy ships are, or
//    are about to arrive, that would fall but could hold with half damage.

import { RULES, MAPS, kind, DEFAULT_KIND } from './rules/index.js';

// What each level changes: decideEvery (ticks between decisions), margin
// (it attacks with this many times the defenders, plus EXTRA), shields
// (whether it raises them), homeSafeTicks (how long it leaves the
// opponent's home planet alone) and buildRate (the part of the normal build
// speed its planets build at). shields and buildRate are rules of the match
// for the rival's side: matchRules() turns them into createMatch's options.
//
// - hard is round 1's rival, but attacking with a thinner margin (1.2, not
//   1.4), which in self-play is stronger: it takes planets sooner and keeps
//   the pressure on. Plus shields. It beat round 1's rival in 20 of 20
//   matches (seeds 1-10, from both sides).
// - normal is round 1's rival reacting three times slower: every 2 s, not
//   2/3 s. Its attacks come late and its help arrives late, so a player who
//   pays attention can strike a planet and take it before help comes, or
//   reinforce before its attack lands. Plus shields.
// - easy decides every 3 s, keeps more ships idle at home, never raises a
//   shield (an easy match gives it none) and leaves the opponent's home
//   planet alone for the first two minutes.
export const LEVELS = {
  easy: { decideEvery: 360, margin: 1.4, shields: false, homeSafeTicks: 2 * 60 * 60, buildRate: 0.4 },
  normal: { decideEvery: 100, margin: 1.6, shields: true, homeSafeTicks: 0, buildRate: 1 },
  hard: { decideEvery: 40, margin: 1.2, shields: true, homeSafeTicks: 0, buildRate: 1 },
};

// The rules a match needs for the rival's levels, as createMatch's options:
//   createMatch({ seed, ...matchRules({ red: 'easy' }) })
// gives red no shields and its build rate. levels: {side: level}; a side
// not listed (the player) plays by the plain rules.
export function matchRules(levels) {
  const noShields = [];
  const buildRate = {};
  for (const [side, level] of Object.entries(levels)) {
    const L = LEVELS[level];
    if (!L) throw new Error(`matchRules: no level '${level}'. Levels: ${Object.keys(LEVELS).join(', ')}`);
    if (!L.shields) noShields.push(side);
    if (L.buildRate !== 1) buildRate[side] = L.buildRate;
  }
  return { noShields, buildRate };
}

const SHIP = kind(DEFAULT_KIND).stats;
const SPEED = SHIP.speed; // pixels a second a ship flies; for guessing arrival
const MARGIN_FULL = 1.1; // send the level's margin times the defenders, or this many once its planets are nearly full
const EXTRA = 3; // ...plus this many ships
const GUARD = 2; // ships each planet keeps home, plus GUARD_PER_SIZE a size
const GUARD_PER_SIZE = 1;
const CAPACITY_PER_SIZE = RULES.capacityPerSize;
const BUILD_RATE = RULES.productionPerSize / SHIP.cost; // ships a second a planet makes per size, at the normal build speed

// A shield goes up on a planet where enemy ships orbit, or arrive within
// SHIELD_SOON seconds, and the attackers (orbiting, or arriving while the
// shield would be up) number at least SHIELD_LOW times the defenders
// (counted the same way), so the planet would likely fall, and at most
// SHIELD_HIGH times plus SHIELD_PLUS, so half damage could save it. Measured
// with the rules: unshielded, a planet falls to about 0.85-1 times its
// defenders; shielded it holds to about 1.2-1.6 times (more for small
// fights). test/rival-shields.test.js checks both ends.
const SHIELD_SOON = 3;
const SHIELD_LOW = 0.85;
const SHIELD_HIGH = 1.25;
const SHIELD_PLUS = 2;
const SHIELD_MIN = 3; // no shield for fewer defenders than this

export function rival(state, side, level = 'normal') {
  if (state.over) return [];
  const L = LEVELS[level];
  if (!L) throw new Error(`rival: no level '${level}'. Levels: ${Object.keys(LEVELS).join(', ')}`);
  const every = L.decideEvery;
  // When in the cycle this side decides: varies with the seed, never the same
  // tick for both sides on the same level.
  const phase = ((state.seed >>> 0) * 7 + (side === 'red' ? every / 2 : 0)) % every;
  if (state.tick % every !== phase) return [];

  const planets = state.planets;
  const n = planets.length;
  const mine = new Array(n).fill(0); // my ships orbiting
  const soonFoe = new Array(n).fill(0); // enemy ships arriving within SHIELD_SOON seconds
  const inTimeMine = new Array(n).fill(0); // my ships arriving while a shield raised now is up
  const inTimeFoe = new Array(n).fill(0); // enemy ships arriving while a shield raised now is up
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
      const d = planets[s.dest];
      const seconds = (Math.hypot(s.x - d.x, s.y - d.y) - d.radius) / SPEED;
      if (s.side === side) {
        toMine[s.dest]++;
        if (seconds <= RULES.shieldSeconds) inTimeMine[s.dest]++;
      } else {
        toFoe[s.dest]++;
        if (seconds <= RULES.shieldSeconds) inTimeFoe[s.dest]++;
        if (seconds <= SHIELD_SOON) soonFoe[s.dest]++;
      }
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
  const margin = full >= room * 0.8 ? MARGIN_FULL : L.margin;
  const available = own.reduce((sum, p) => sum + spare[p.id], 0);
  // The opponent's home planet, as the map starts (on a map not in MAPS
  // there is none), is left alone early on easy.
  const homes = state.tick < L.homeSafeTicks ? (MAPS[state.map]?.planets ?? []) : [];
  let best = null, bestNeed = 0, bestScore = -Infinity;
  for (const t of planets) {
    if (t.owner === side) continue;
    if (homes[t.id] && homes[t.id].owner !== side && homes[t.id].owner !== 'neutral') continue;
    let near = Infinity;
    for (const p of own) near = Math.min(near, dist(p, t));
    const seconds = near / SPEED;
    let defenders;
    if (t.owner === 'neutral') defenders = neutrals[t.id] + foes[t.id] + toFoe[t.id];
    else defenders = foes[t.id] + toFoe[t.id] + BUILD_RATE * (state.buildRate?.[t.owner] ?? 1) * t.size * seconds;
    const need = Math.ceil(defenders * margin + EXTRA + t.size) - toMine[t.id];
    if (need <= 0) continue; // enough on the way already
    const value = t.size * (t.owner === 'neutral' ? 1 : 1.5);
    // A small tie-break from the seed, so matches differ. It counts
    // decisions, not ticks, and names a planet by its mirror pair, so both
    // sides get the same tie-breaks on their own halves.
    const decision = Math.floor(state.tick / every);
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

  // 4. Shield the most valuable planet a shield could save.
  if (L.shields && state.shields?.[side]?.count > 0) {
    let pick = null;
    for (const p of own) {
      if (p.shield) continue;
      if (!foes[p.id] && !soonFoe[p.id]) continue;
      const attackers = foes[p.id] + inTimeFoe[p.id];
      const defenders = mine[p.id] + inTimeMine[p.id]; // after what it sent above
      if (defenders < SHIELD_MIN) continue;
      if (attackers < defenders * SHIELD_LOW || attackers > defenders * SHIELD_HIGH + SHIELD_PLUS) continue;
      if (!pick || p.size > pick.size || (p.size === pick.size && p.id < pick.id)) pick = p;
    }
    if (pick) orders.push({ side, shield: pick.id });
  }
  return orders;
}

export default rival;
