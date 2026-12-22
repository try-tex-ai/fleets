// The kinds of ship, from game/ships/index.js, checked against the rules of
// the house (described at the top of that file).

import * as SHIPS from '../ships/index.js';

export const STAT_RANGES = {
  speed: [10, 300],
  health: [0.001, 10000],
  damage: [0, 10000],
  reload: [0.001, 600],
  range: [10, 200],
  cost: [0.001, 1000],
  capture: [0, 1000],
};

export const HOOKS = ['onSpawn', 'onTick', 'onFire', 'onDamaged', 'onArrive', 'onDeath'];

const FIELDS = ['id', 'name', 'about', 'stats', 'draw', 'hooks'];

// Returns a list of problems with one ship definition, each saying what to do.
export function checkShip(def, exportName) {
  const where = `game/ships/${exportName}.js`;
  const out = [];
  if (!def || typeof def !== 'object') return [`${where}: export default one object describing the ship`];
  for (const key of Object.keys(def)) {
    if (!FIELDS.includes(key)) out.push(`${where}: unknown field '${key}'; the fields are ${FIELDS.join(', ')}`);
  }
  if (typeof def.id !== 'string' || !/^[a-z][a-z0-9]*$/.test(def.id)) {
    out.push(`${where}: id must be lowercase letters and digits, like 'fighter'`);
  } else if (def.id !== exportName) {
    out.push(`${where}: id is '${def.id}' but game/ships/index.js exports it as '${exportName}'; use the same word for the id, the file name and the export`);
  }
  if (typeof def.name !== 'string' || !def.name.trim()) out.push(`${where}: give it a name, a string saying what it does`);
  if (typeof def.about !== 'string' || !def.about.trim()) out.push(`${where}: give it 'about', one sentence on its ability`);
  if (!def.stats || typeof def.stats !== 'object') {
    out.push(`${where}: stats must be an object with ${Object.keys(STAT_RANGES).join(', ')}`);
  } else {
    for (const [stat, [lo, hi]] of Object.entries(STAT_RANGES)) {
      const v = def.stats[stat];
      if (typeof v !== 'number' || !Number.isFinite(v)) out.push(`${where}: stats.${stat} is missing; it must be a number from ${lo} to ${hi}`);
      else if (v < lo || v > hi) out.push(`${where}: stats.${stat} is ${v}; it must be from ${lo} to ${hi}`);
    }
    for (const stat of Object.keys(def.stats)) {
      if (!(stat in STAT_RANGES)) out.push(`${where}: unknown stat '${stat}'; the stats are ${Object.keys(STAT_RANGES).join(', ')}. Keep other numbers as constants in the ship file`);
    }
  }
  if (typeof def.draw !== 'function') out.push(`${where}: draw(ctx, x, y, heading, colour) must be a function`);
  if (def.hooks !== undefined) {
    if (!def.hooks || typeof def.hooks !== 'object') out.push(`${where}: hooks must be an object`);
    else {
      for (const [name, fn] of Object.entries(def.hooks)) {
        if (!HOOKS.includes(name)) out.push(`${where}: unknown hook '${name}'; the hooks are ${HOOKS.join(', ')}`);
        else if (typeof fn !== 'function') out.push(`${where}: hooks.${name} must be a function`);
      }
    }
  }
  return out;
}

const problems = Object.entries(SHIPS).flatMap(([name, def]) => checkShip(def, name));
if (problems.length) throw new Error(`A ship breaks the rules of the house:\n${problems.join('\n')}`);

// id -> ship definition, for every kind in game/ships/index.js.
export const SHIP_KINDS = Object.freeze({ ...SHIPS });
export const DEFAULT_KIND = 'fighter';

export function kind(id) {
  const k = SHIP_KINDS[id];
  if (!k) throw new Error(`No ship kind '${id}'. Kinds: ${Object.keys(SHIP_KINDS).join(', ')}`);
  return k;
}
