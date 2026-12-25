// What just happened, kept for a moment and drawn as light: shots, deaths,
// worlds taken, fleets launched, shields broken. Ages count in ticks, never in
// the clock, so a scene draws the same picture every time.

import { RULES } from '../../game/rules/index.js';

const LIFE = { shot: 10, died: 34, captured: 62, launch: 30, shieldEnd: 26 };

export function createEffects() {
  let list = [];
  let hits = new Map();
  let flashes = new Map();
  let now = 0;

  return {
    get now() {
      return now;
    },
    list: () => list,
    hit: (id) => hits.get(id) ?? -999,
    planetFlash: (id) => {
      const born = flashes.get(id);
      return born === undefined ? 0 : Math.max(0, 1 - (now - born) / 22);
    },
    clear(tick = 0) {
      list = [];
      hits = new Map();
      flashes = new Map();
      now = tick;
    },
    tick() {
      now++;
      if (list.length) list = list.filter((e) => now - e.born < LIFE[e.type] + 2);
      if (hits.size > 500) hits = new Map([...hits].filter(([, t]) => now - t < 10));
      if (flashes.size > 32) flashes = new Map([...flashes].filter(([, t]) => now - t < 30));
    },
    add(events, state) {
      for (const e of events) {
        if (e.type === 'shot') {
          hits.set(e.target, now);
          list.push({ type: 'shot', side: e.side, x: e.x, y: e.y, tx: e.tx, ty: e.ty, born: now });
        } else if (e.type === 'died') {
          list.push({ type: 'died', side: e.side, x: e.x, y: e.y, seed: e.ship, born: now });
        } else if (e.type === 'captured') {
          const p = state.planets[e.planet];
          flashes.set(p.id, now);
          list.push({ type: 'captured', side: e.to, x: p.x, y: p.y, radius: p.radius, born: now });
        } else if (e.type === 'launch') {
          const a = state.planets[e.from];
          const b = state.planets[e.to];
          list.push({ type: 'launch', side: e.side, x: a.x, y: a.y, tx: b.x, ty: b.y, born: now });
        } else if (e.type === 'shieldEnd') {
          const p = state.planets[e.planet];
          list.push({ type: 'shieldEnd', side: e.side, x: p.x, y: p.y, radius: p.radius, born: now });
        }
      }
    },
  };
}
