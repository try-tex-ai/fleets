// The match: its state, and one step of it. See index.js for the API.

import { hashRandom, nextRandom, seedToState } from './rng.js';
import { MAPS, DEFAULT_MAP } from './maps.js';
import { kind, DEFAULT_KIND } from './kinds.js';

export const TICK = 1 / 60;
export const SIDES = ['blue', 'red'];
export const NEUTRAL = 'neutral';

// The numbers of the world, apart from the ships' own.
export const RULES = {
  // Radians a second each side circles a planet. Red's is blue's mirrored,
  // so that enemies orbiting the same planet keep passing each other and
  // neither side's turn is the better one. Neutral ships hold still.
  orbitSpeed: { blue: 0.6, red: -0.6, neutral: 0 },
  laneMin: 8, // a ship orbits this many pixels outside its planet's edge...
  laneSpread: 10, // ...plus up to this many more
  capacityPerSize: 15, // a planet stops building with this many ships per size orbiting
  strengthPerSize: 10, // a planet's strength, worn down by attackers before it changes hands
  regenPerSize: 1, // strength a second it regains while no one attacks it
  capturedStrength: 0.25, // part of its strength a planet has just after changing hands
  productionPerSize: 1, // production points a second per size
  maxTicks: 60 * 60 * 10, // after ten minutes the side holding more wins
  shieldSeconds: 15, // how long a shield stays up on a planet
  shieldDamage: 0.5, // part of the damage a shielded side's ships orbiting that planet take
  shieldStart: 2, // shields each side has at the start
  shieldMax: 3, // most shields a side can hold
  shieldRecharge: 60, // seconds for one shield to come back, while below shieldMax
};

const radiusOf = (size) => 14 + 8 * size;

// The lower id of a planet and its mirror twin (the planet at the same
// height on the other side), or its own id when it has none. Twins share
// their random numbers, so a mirrored match plays out mirrored.
function twinOf(m, p, id) {
  const twin = m.planets.findIndex((q) => q.x === m.width - p.x && q.y === p.y);
  return twin < 0 ? id : Math.min(id, twin);
}

// Creates a match. `map` (a map object, see maps.js) overrides `mapName`.
export function createMatch({ seed = 1, mapName = DEFAULT_MAP, map, noShields = [], shieldRecharge = RULES.shieldRecharge, buildRate = {} } = {}) {
  const m = map ?? MAPS[mapName];
  if (!m) throw new Error(`No map '${mapName}'. Maps: ${Object.keys(MAPS).join(', ')}`);
  if (!Array.isArray(noShields) || noShields.some((side) => !SIDES.includes(side))) {
    throw new Error(`noShields must be a list of sides (${SIDES.join(', ')}), not ${JSON.stringify(noShields)}`);
  }
  if (!(shieldRecharge > 0)) throw new Error(`shieldRecharge must be a number of seconds above 0, not ${shieldRecharge}`);
  if (typeof buildRate !== 'object' || buildRate === null || Object.keys(buildRate).some((side) => !SIDES.includes(side))
    || Object.values(buildRate).some((r) => !(r > 0 && r <= 1))) {
    throw new Error(`buildRate must be {side: part of the normal build speed, above 0 and up to 1}, as {red: 0.5}, not ${JSON.stringify(buildRate)}`);
  }
  const rechargeTicks = Math.max(1, Math.round(shieldRecharge / TICK));
  const state = {
    seed,
    tick: 0,
    rng: seedToState(seed),
    map: m.name ?? 'custom',
    width: m.width,
    height: m.height,
    planets: [],
    ships: [],
    nextShipId: 1,
    events: [],
    over: null,
    shieldRecharge: rechargeTicks,
    shields: {},
    buildRate: {},
  };
  for (const side of SIDES) {
    state.buildRate[side] = buildRate[side] ?? 1;
    const max = noShields.includes(side) ? 0 : RULES.shieldMax;
    const count = Math.min(max, RULES.shieldStart);
    state.shields[side] = { count, max, recharge: count < max ? rechargeTicks : 0 };
  }
  m.planets.forEach((p, id) => {
    const build = p.build ?? DEFAULT_KIND;
    kind(build);
    const max = RULES.strengthPerSize * p.size;
    state.planets.push({
      id,
      x: p.x,
      y: p.y,
      size: p.size,
      radius: radiusOf(p.size),
      owner: p.owner,
      build,
      progress: 0,
      strength: max,
      maxStrength: max,
      twin: twinOf(m, p, id),
      made: 0,
      shield: null,
    });
  });
  const api = makeApi(state);
  for (const planet of state.planets) {
    const count = m.planets[planet.id].ships ?? 0;
    for (let i = 0; i < count; i++) spawn(state, planet, planet.build, planet.owner, api);
  }
  return state;
}

// A new ship's place in orbit and first cooldown come from the seed, the
// planet's twin and how many ships the planet has made, and its angle is
// mirrored on the right half: twin planets make mirrored ships.
function spawn(state, planet, kindId, side, api) {
  const k = kind(kindId);
  const n = planet.made++;
  const draw = (i) => hashRandom(state.seed, planet.twin, n, i);
  let angle = draw(0) * Math.PI * 2;
  if (planet.x * 2 > state.width) angle = Math.PI - angle;
  const lane = RULES.laneMin + draw(1) * RULES.laneSpread;
  const ship = {
    id: state.nextShipId++,
    kind: kindId,
    side,
    x: 0,
    y: 0,
    heading: 0,
    hp: k.stats.health,
    cooldown: draw(2) * k.stats.reload,
    planet: planet.id,
    dest: null,
    angle,
    lane,
    slowTicks: 0,
    slowFactor: 1,
    hidden: false,
    data: {},
  };
  placeInOrbit(ship, planet);
  state.ships.push(ship);
  k.hooks?.onSpawn?.(ship, api);
  return ship;
}

function placeInOrbit(ship, planet) {
  const r = planet.radius + ship.lane;
  ship.x = planet.x + Math.cos(ship.angle) * r;
  ship.y = planet.y + Math.sin(ship.angle) * r;
  ship.heading = ship.angle + (Math.sign(RULES.orbitSpeed[ship.side]) * Math.PI) / 2;
}

// --- spatial buckets, rebuilt each time they are needed ---

const CELL = 64;
const cellKey = (cx, cy) => (cx + 512) * 4096 + (cy + 512);

function buildGrid(ships) {
  const cells = new Map();
  for (const s of ships) {
    if (s.hp <= 0) continue;
    const key = cellKey(Math.floor(s.x / CELL), Math.floor(s.y / CELL));
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    list.push(s);
  }
  return cells;
}

function shipsNear(cells, x, y, radius) {
  const out = [];
  const r2 = radius * radius;
  const x0 = Math.floor((x - radius) / CELL), x1 = Math.floor((x + radius) / CELL);
  const y0 = Math.floor((y - radius) / CELL), y1 = Math.floor((y + radius) / CELL);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      const list = cells.get(cellKey(cx, cy));
      if (!list) continue;
      for (const s of list) {
        if (s.hp <= 0) continue;
        const dx = s.x - x, dy = s.y - y;
        if (dx * dx + dy * dy <= r2) out.push(s);
      }
    }
  }
  return out;
}

// Whether `a` may shoot `b`. Neutral ships stay home and fight only ships
// orbiting their own planet, and only such ships fight them.
export function hostile(a, b) {
  if (a.side === b.side) return false;
  if (a.side === NEUTRAL || b.side === NEUTRAL) return a.planet !== null && a.planet === b.planet;
  return true;
}

// --- what a ship's hooks may do ---

function makeApi(state) {
  const api = {
    dt: TICK,
    cells: null,
    get tick() {
      return state.tick;
    },
    random: () => nextRandom(state),
    stats: (ship) => kind(ship.kind).stats,
    shipsNear: (x, y, radius) => shipsNear(api.cells ?? buildGrid(state.ships), x, y, radius),
    planet: (id) => state.planets[id],
    emit: (event) => state.events.push(event),
    damage(target, amount, source = null) {
      return target.hp > 0 ? hurt(state, api, target, amount, source) : 0;
    },
    heal(target, amount) {
      if (target.hp <= 0) return;
      target.hp = Math.min(kind(target.kind).stats.health, target.hp + Math.max(0, amount));
    },
    slow(target, factor, seconds) {
      target.slowFactor = Math.max(0, Math.min(1, factor));
      target.slowTicks = Math.max(target.slowTicks, Math.round(seconds / TICK));
    },
  };
  return api;
}

// Takes `amount` from target's health, after its onDamaged hook and then
// its planet's shield, if its side has one up there. In a volley this lands even on a ship another shot of the same tick finished.
function hurt(state, api, target, amount, source) {
  const onDamaged = kind(target.kind).hooks?.onDamaged;
  if (onDamaged) {
    const changed = onDamaged(target, amount, source, api);
    if (typeof changed === 'number') amount = changed;
  }
  amount = Math.max(0, amount);
  if (target.planet !== null && state.planets[target.planet].shield?.side === target.side) amount *= RULES.shieldDamage;
  target.hp -= amount;
  return amount;
}

// --- one step ---

// Advances the match one tick (1/60 s), applying `orders` first. Returns
// this tick's events, which are also left in state.events.
export function step(state, orders = []) {
  state.events = [];
  if (state.over) return state.events;
  const api = makeApi(state);

  for (const order of orders) {
    if (order?.shield !== undefined) raiseShield(state, order);
    else send(state, order);
  }
  tickShields(state);
  produce(state, api);

  api.cells = buildGrid(state.ships);
  for (const ship of state.ships) {
    if (ship.hp > 0) kind(ship.kind).hooks?.onTick?.(ship, api);
  }
  move(state, api);

  api.cells = buildGrid(state.ships);
  fight(state, api);
  bury(state, api);
  siege(state);

  state.tick++;
  judge(state);
  return state.events;
}

// Order: {side, from: [planetIds], to: planetId, fraction}. Each `from`
// planet that `side` owns sends that part of the ships orbiting it (at
// least one, if it has any). Anything else in the order is ignored.
function send(state, order) {
  const to = state.planets[order?.to];
  if (!to || !SIDES.includes(order.side)) return;
  const fraction = Math.min(1, Math.max(0, Number(order.fraction) || 0));
  if (fraction <= 0) return;
  const from = Array.isArray(order.from) ? order.from : [order.from];
  for (const id of new Set(from)) {
    const planet = state.planets[id];
    if (!planet || planet === to || planet.owner !== order.side) continue;
    const here = state.ships.filter((s) => s.planet === planet.id && s.side === order.side && s.hp > 0);
    if (!here.length) continue;
    const count = Math.max(1, Math.floor(here.length * fraction + 1e-9));
    const sent = here.slice(0, count);
    for (const ship of sent) {
      ship.planet = null;
      ship.dest = to.id;
      ship.heading = Math.atan2(to.y - ship.y, to.x - ship.x);
    }
    state.events.push({ type: 'launch', side: order.side, from: planet.id, to: to.id, count, ships: sent.map((s) => s.id) });
  }
}

// Order: {side, shield: planetId}. Raises a shield on that planet for
// RULES.shieldSeconds, if `side` owns it, has a shield left, and the planet
// has none up.
function raiseShield(state, order) {
  const planet = state.planets[order.shield];
  const store = state.shields[order.side];
  if (!planet || !store || planet.owner !== order.side || store.count <= 0 || planet.shield) return;
  if (store.count >= store.max) store.recharge = state.shieldRecharge;
  store.count--;
  planet.shield = { side: order.side, until: state.tick + Math.round(RULES.shieldSeconds / TICK) };
  state.events.push({ type: 'shield', planet: planet.id, side: order.side, until: planet.shield.until });
}

function endShield(state, planet) {
  state.events.push({ type: 'shieldEnd', planet: planet.id, side: planet.shield.side });
  planet.shield = null;
}

// Shields whose time is up end; a side below its most gets one back every
// state.shieldRecharge ticks.
function tickShields(state) {
  for (const planet of state.planets) {
    if (planet.shield && state.tick >= planet.shield.until) endShield(state, planet);
  }
  for (const side of SIDES) {
    const store = state.shields[side];
    if (store.count >= store.max) continue;
    if (--store.recharge > 0) continue;
    store.count++;
    store.recharge = store.count < store.max ? state.shieldRecharge : 0;
    state.events.push({ type: 'shieldBack', side, count: store.count });
  }
}

function produce(state, api) {
  const counts = orbitCounts(state);
  for (const planet of state.planets) {
    if (!SIDES.includes(planet.owner)) continue;
    if ((counts[planet.id]?.[planet.owner] ?? 0) >= RULES.capacityPerSize * planet.size) continue;
    planet.progress += RULES.productionPerSize * planet.size * state.buildRate[planet.owner] * TICK;
    const cost = kind(planet.build).stats.cost;
    if (planet.progress >= cost - 1e-9) {
      planet.progress -= cost;
      const ship = spawn(state, planet, planet.build, planet.owner, api);
      state.events.push({ type: 'built', planet: planet.id, side: planet.owner, ship: ship.id, kind: ship.kind });
    }
  }
}

// planet id -> side -> living ships orbiting it.
function orbitCounts(state) {
  const counts = state.planets.map(() => ({}));
  for (const s of state.ships) {
    if (s.planet !== null && s.hp > 0) counts[s.planet][s.side] = (counts[s.planet][s.side] ?? 0) + 1;
  }
  return counts;
}

function move(state, api) {
  for (const ship of state.ships) {
    if (ship.hp <= 0) continue;
    let factor = 1;
    if (ship.slowTicks > 0) {
      ship.slowTicks--;
      factor = ship.slowFactor;
    }
    if (ship.planet !== null) {
      const planet = state.planets[ship.planet];
      ship.angle += RULES.orbitSpeed[ship.side] * factor * TICK;
      if (ship.angle > Math.PI * 2) ship.angle -= Math.PI * 2;
      else if (ship.angle < 0) ship.angle += Math.PI * 2;
      placeInOrbit(ship, planet);
      continue;
    }
    const planet = state.planets[ship.dest];
    const dx = planet.x - ship.x, dy = planet.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const travel = kind(ship.kind).stats.speed * factor * TICK;
    const orbit = planet.radius + ship.lane;
    if (dist - travel <= orbit) {
      ship.planet = planet.id;
      ship.dest = null;
      ship.angle = Math.atan2(-dy, -dx);
      placeInOrbit(ship, planet);
      kind(ship.kind).hooks?.onArrive?.(ship, planet, api);
    } else {
      ship.x += (dx / dist) * travel;
      ship.y += (dy / dist) * travel;
      ship.heading = Math.atan2(dy, dx);
    }
  }
}

// Every ship picks its target first, then all shots land at once, so no
// side gains from being first in the list.
function fight(state, api) {
  const shots = [];
  for (const ship of state.ships) {
    if (ship.hp <= 0) continue;
    ship.cooldown -= TICK;
    if (ship.cooldown > 0) continue;
    const k = kind(ship.kind);
    let target = null;
    let best = Infinity;
    for (const other of shipsNear(api.cells, ship.x, ship.y, k.stats.range)) {
      if (other.hidden || !hostile(ship, other)) continue;
      const d = (other.x - ship.x) ** 2 + (other.y - ship.y) ** 2;
      if (d < best || (d === best && other.id < target.id)) {
        best = d;
        target = other;
      }
    }
    if (!target) {
      ship.cooldown = 0;
      continue;
    }
    ship.cooldown += k.stats.reload;
    shots.push(ship, target);
  }
  for (let i = 0; i < shots.length; i += 2) {
    const ship = shots[i], target = shots[i + 1];
    const k = kind(ship.kind);
    let damage = k.stats.damage;
    const changed = k.hooks?.onFire?.(ship, target, damage, api);
    if (typeof changed === 'number') damage = changed;
    state.events.push({ type: 'shot', ship: ship.id, target: target.id, side: ship.side, x: ship.x, y: ship.y, tx: target.x, ty: target.y });
    hurt(state, api, target, damage, ship);
  }
}

function bury(state, api) {
  if (!state.ships.some((s) => s.hp <= 0)) return;
  for (const ship of state.ships) {
    if (ship.hp > 0) continue;
    kind(ship.kind).hooks?.onDeath?.(ship, api);
    state.events.push({ type: 'died', ship: ship.id, kind: ship.kind, side: ship.side, x: ship.x, y: ship.y });
  }
  state.ships = state.ships.filter((s) => s.hp > 0);
}

// Attackers orbiting a planet wear it down once nothing else orbits it.
function siege(state) {
  const counts = orbitCounts(state);
  const wear = state.planets.map(() => 0);
  for (const s of state.ships) {
    if (s.planet !== null && s.side !== state.planets[s.planet].owner) wear[s.planet] += kind(s.kind).stats.capture;
  }
  for (const planet of state.planets) {
    const sides = Object.keys(counts[planet.id]);
    const attackers = sides.filter((side) => side !== planet.owner);
    if (!attackers.length) {
      planet.strength = Math.min(planet.maxStrength, planet.strength + RULES.regenPerSize * planet.size * TICK);
      continue;
    }
    if (sides.length > 1) continue; // still fighting
    planet.strength -= wear[planet.id] * TICK;
    if (planet.strength <= 0) {
      const was = planet.owner;
      planet.owner = attackers[0];
      planet.strength = planet.maxStrength * RULES.capturedStrength;
      planet.progress = 0;
      state.events.push({ type: 'captured', planet: planet.id, from: was, to: planet.owner });
      if (planet.shield) endShield(state, planet);
    }
  }
}

function judge(state) {
  const alive = SIDES.filter((side) => state.planets.some((p) => p.owner === side) || state.ships.some((s) => s.side === side));
  let over = null;
  if (alive.length === 0) {
    over = { winner: null, loser: null, reason: 'both sides were wiped out at once' };
  } else if (alive.length === 1) {
    const winner = alive[0];
    const loser = SIDES.find((s) => s !== winner);
    over = { winner, loser, reason: `${winner} took every planet and ship of ${loser}` };
  } else if (state.tick >= RULES.maxTicks) {
    over = timeUp(state);
  }
  if (over) {
    state.over = { ...over, tick: state.tick };
    state.events.push({ type: 'over', ...state.over });
  }
}

function timeUp(state) {
  const score = (side) => [state.planets.filter((p) => p.owner === side).length, state.ships.filter((s) => s.side === side).length];
  const [b, r] = SIDES.map(score);
  for (const [i, what] of [[0, 'planets'], [1, 'ships']]) {
    if (b[i] !== r[i]) {
      const [winner, loser] = b[i] > r[i] ? SIDES : [...SIDES].reverse();
      return { winner, loser, reason: `time ran out and ${winner} held more ${what}` };
    }
  }
  return { winner: null, loser: null, reason: 'time ran out with both sides even' };
}

// The result: null while the match goes on, else {winner, loser, reason, tick}.
// winner and loser are null for a draw.
export function result(state) {
  return state.over;
}
