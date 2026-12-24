// Simulated people: players made from the rules alone, to see how a person
// fares against each level of the rival. Not a test itself:
// test/people.test.js and tools/ use it.
//
//   import { PEOPLE } from './people.js';
//   const orders = PEOPLE.careful(state, 'blue');   // call it every tick, like rival()
//
// Each reads only what the screen shows (owners, ships orbiting and in
// flight, its own shields), gives the orders a person gives with the mouse
// (a drag sends half of each planet it starts from; a hold raises a shield)
// and gives at most one order a decision. Deterministic: no Math.random, no
// clock.
//
// - careful: one order every 4 s. If one of its planets is attacked and
//   would fall, it raises a shield there (if it has one and the attackers are
//   close), or else sends half from its nearest safe planets to help.
//   Otherwise it sends half from one or more of its planets, nearest first,
//   to the planet where that beats what is there by the most for the
//   distance.
// - waiting: the careful player, but sending nothing for the first two
//   minutes (it still raises shields).
// - beginner: waits 15 s, then one order every 7 s: half of its fullest
//   planet to the nearest planet it does not own, without counting what is
//   there. Never defends, never raises a shield.

import { RULES, kind, DEFAULT_KIND } from '../game/rules/index.js';

const SHIP = kind(DEFAULT_KIND).stats;
const BUILD = RULES.productionPerSize / SHIP.cost; // ships a second per size, at the normal speed
const SECOND = 60; // ticks
const HALF = 0.5; // what a drag sends
const SOON = 3; // seconds: attackers this close are worth a shield

// What the screen shows, counted per planet, for `side`.
function look(state, side) {
  const n = state.planets.length;
  const v = { mine: new Array(n).fill(0), foes: new Array(n).fill(0), neutrals: new Array(n).fill(0),
    toMine: new Array(n).fill(0), toFoe: new Array(n).fill(0), soonFoe: new Array(n).fill(0) };
  for (const s of state.ships) {
    if (s.hp <= 0) continue;
    if (s.planet !== null) {
      if (s.side === side) v.mine[s.planet]++;
      else if (s.side === 'neutral') v.neutrals[s.planet]++;
      else v.foes[s.planet]++;
    } else if (s.dest !== null) {
      if (s.side === side) v.toMine[s.dest]++;
      else {
        v.toFoe[s.dest]++;
        const d = state.planets[s.dest];
        if (Math.hypot(s.x - d.x, s.y - d.y) - d.radius <= SHIP.speed * SOON) v.soonFoe[s.dest]++;
      }
    }
  }
  return v;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const half = (n) => (n > 0 ? Math.max(1, Math.floor(n * HALF + 1e-9)) : 0); // what a drag sends from n ships

// Picks the nearest of `from` (planet records) until half of each, added
// up, is more than `need`. Returns their ids, or null if all of them are
// not enough.
function nearestEnough(from, target, mine, need) {
  const sorted = [...from].sort((a, b) => dist(a, target) - dist(b, target) || a.id - b.id);
  const ids = [];
  let sum = 0;
  for (const p of sorted) {
    ids.push(p.id);
    sum += half(mine[p.id]);
    if (sum > need) return ids;
  }
  return null;
}

// The careful player; quietTicks: how long it sends nothing at the start.
export function carefulPlayer({ every = 4 * SECOND, quietTicks = 0 } = {}) {
  return (state, side) => {
    if (state.over || state.tick % every !== 0) return [];
    const v = look(state, side);
    const own = state.planets.filter((p) => p.owner === side);
    if (!own.length) return [];
    const threat = (p) => v.foes[p.id] + v.toFoe[p.id];
    const quiet = state.tick < quietTicks;

    // 1. Defend the biggest planet that would fall.
    const danger = own
      .filter((p) => threat(p) > 0 && threat(p) >= (v.mine[p.id] + v.toMine[p.id]) * 0.85)
      .sort((a, b) => b.size - a.size || a.id - b.id);
    for (const p of danger) {
      const have = v.mine[p.id] + v.toMine[p.id];
      if (!p.shield && state.shields[side].count > 0 && v.mine[p.id] >= 3 && (v.foes[p.id] || v.soonFoe[p.id])) {
        return [{ side, shield: p.id }];
      }
      if (quiet) continue;
      const safe = own.filter((q) => q !== p && threat(q) === 0 && v.mine[q.id] >= 2);
      const ids = nearestEnough(safe, p, v.mine, threat(p) * 1.2 - have);
      if (ids) return [{ side, from: ids, to: p.id, fraction: HALF }];
    }
    if (quiet) return [];

    // 2. Attack or expand where half of its nearest planets beats what is there.
    const ready = own.filter((p) => threat(p) === 0 && v.mine[p.id] >= 2);
    let best = null, bestScore = -Infinity;
    for (const t of state.planets) {
      if (t.owner === side) continue;
      const near = Math.min(...own.map((p) => dist(p, t)));
      const seconds = near / SHIP.speed;
      let there = v.foes[t.id] + v.toFoe[t.id];
      if (t.owner === 'neutral') there += v.neutrals[t.id];
      else there += BUILD * (state.buildRate?.[t.owner] ?? 1) * t.size * seconds;
      const need = there * 1.1 + 1 - v.toMine[t.id];
      if (need <= 0) continue;
      const ids = nearestEnough(ready, t, v.mine, need);
      if (!ids) continue;
      const score = (t.size * (t.owner === 'neutral' ? 1 : 1.5)) / (need + seconds * 2);
      if (score > bestScore) [best, bestScore] = [{ side, from: ids, to: t.id, fraction: HALF }, score];
    }
    return best ? [best] : [];
  };
}

// The slow beginner.
export function beginnerPlayer({ start = 15 * SECOND, every = 7 * SECOND } = {}) {
  return (state, side) => {
    if (state.over || state.tick < start || (state.tick - start) % every !== 0) return [];
    const v = look(state, side);
    const own = state.planets.filter((p) => p.owner === side);
    if (!own.length) return [];
    const from = own.reduce((a, b) => (v.mine[b.id] > v.mine[a.id] ? b : a));
    if (!v.mine[from.id]) return [];
    let target = null;
    for (const t of state.planets) {
      if (t.owner === side) continue;
      if (!target || dist(from, t) < dist(from, target)) target = t;
    }
    return target ? [{ side, from: [from.id], to: target.id, fraction: HALF }] : [];
  };
}

export const PEOPLE = {
  careful: carefulPlayer(),
  waiting: carefulPlayer({ quietTicks: 2 * 60 * SECOND }),
  beginner: beginnerPlayer(),
};
