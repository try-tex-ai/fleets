// Plays a scene through the real rules, one tick at a time, and remembers what
// a picture needs of each tick: where every engine has been, and what happened.
// Everything here counts in ticks and uses the rules' own events, so a scene
// draws the same picture every time.

import { step } from '../../game/rules/index.js';
import { SCENES, startScene } from '../../game/scenes.js';

export const TRAIL_N = 20;      // engine positions kept per ship
export const TRAIL_EVERY = 3;   // ticks between them
export const TRAIL_TICKS = TRAIL_N * TRAIL_EVERY;
const BOLT_SPEED = 6;           // map px per tick
export const LIFE = { shot: 14, hit: 9, boom: 110, cap: 150, pop: 26 };

export function createPlay(sceneName, seed) {
  const scene = SCENES[sceneName];
  if (!scene) throw new Error(`No scene '${sceneName}'. Scenes: ${Object.keys(SCENES).join(', ')}`);
  let state = startScene(sceneName, seed);
  let now = 0;
  const recs = new Map();     // ship id -> what we draw it from
  const hp0 = new Float32Array(1 << 15);
  const fx = { shots: [], hits: [], booms: [], caps: [], pops: [] };
  // per planet: when it last changed hands (and to whom it belonged before),
  // when a ship was last built there, when a shield went up
  let marks = state.planets.map(() => ({ born: -9999, prev: null, builtAt: -9999, shieldAt: -9999, shieldSide: null }));

  function kindOf(s) {
    if (s.side === 'blue') return 0;
    if (s.side === 'red') return 1;
    const p = state.planets[s.planet];
    if (!p || p.x * 2 === state.width) return s.id & 1 ? 3 : 2;   // the middle world: both outlines
    return p.x * 2 < state.width ? 2 : 3;
  }
  const engines = (kind, x, y, h, out, o) => {
    const c = Math.cos(h), s = Math.sin(h);
    if (kind === 0 || kind === 2) {
      const ex = -11.6, ey = 3.5;
      out[o] = x + c * ex - s * ey; out[o + 1] = y + s * ex + c * ey;
      out[o + 2] = x + c * ex + s * ey; out[o + 3] = y + s * ex - c * ey;
    } else {
      out[o] = out[o + 2] = x - c * 12.2; out[o + 1] = out[o + 3] = y - s * 12.2;
    }
  };

  // Which shot finished each ship this tick? Shots land in the order the rules
  // give them, so the first one that takes the ship below zero is the killer.
  function killers(events, before) {
    const byId = new Map();
    for (const s of before) byId.set(s.id, s);
    const hp = new Map(), kill = new Map();
    for (const e of events) {
      if (e.type !== 'shot') continue;
      const t = byId.get(e.target);
      if (!t) continue;
      if (!hp.has(e.target)) hp.set(e.target, hp0[e.target]);
      const pl = t.planet !== null ? state.planets[t.planet] : null;
      const v = hp.get(e.target) - (pl && pl.shield && pl.shield.side === t.side ? 1 : 2);
      hp.set(e.target, v);
      if (v <= 0 && !kill.has(e.target)) kill.set(e.target, e);
    }
    return kill;
  }

  function prune(list, life) {
    let w = 0;
    for (let i = 0; i < list.length; i++) if (now - list[i].b <= life) list[w++] = list[i];
    list.length = w;
  }

  function tick() {
    if (state.over) return;
    const before = state.ships;
    for (let i = 0; i < before.length; i++) hp0[before[i].id] = before[i].hp;
    const events = step(state, scene.orders(state));
    now = state.tick;
    const kill = events.some((e) => e.type === 'died') ? killers(events, before) : null;
    for (const e of events) {
      if (e.type === 'shot') {
        const dist = Math.hypot(e.tx - e.x, e.ty - e.y);
        e.T = Math.max(2, Math.min(10, Math.round(dist / BOLT_SPEED)));
        fx.shots.push({ b: now, x: e.x, y: e.y, tx: e.tx, ty: e.ty, side: e.side, T: e.T, target: e.target });
      } else if (e.type === 'died') {
        const k = kill ? kill.get(e.ship) : null;
        fx.booms.push({ b: now + (k ? k.T : 2), x: e.x, y: e.y, side: e.side, seed: e.ship });
      } else if (e.type === 'captured') {
        fx.caps.push({ b: now, planet: e.planet, from: e.from, to: e.to });
        marks[e.planet].born = now;
        marks[e.planet].prev = e.from;
      } else if (e.type === 'launch') {
        for (const id of e.ships) { const r = recs.get(id); if (r) r.boostUntil = now + 60; }
      } else if (e.type === 'built') {
        const s = state.ships.find((q) => q.id === e.ship);
        if (s) fx.pops.push({ b: now, x: s.x, y: s.y, side: e.side });
        marks[e.planet].builtAt = now;
      } else if (e.type === 'shield') {
        marks[e.planet].shieldAt = now;
        marks[e.planet].shieldSide = e.side;
      } else if (e.type === 'shieldEnd') {
        marks[e.planet].shieldAt = -9999;
      }
    }
    // a bolt that lands this tick: a spark where it hits, and the ship it struck
    for (const s of fx.shots) {
      if (now - s.b !== s.T) continue;
      fx.hits.push({ b: now, x: s.tx, y: s.ty, side: s.side, seed: s.b * 7 + fx.hits.length });
      const r = recs.get(s.target);
      if (r) r.hitAt = now;
    }
    // follow every ship, and remember where its engines were
    const ships = state.ships;
    const sample = now % TRAIL_EVERY === 0;
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      let r = recs.get(s.id);
      if (!r) {
        r = { id: s.id, kind: kindOf(s), n: 0, buf: new Float32Array(TRAIL_N * 5), born: now, boostUntil: 0, hitAt: -9999, seen: now, x: 0, y: 0, h: 0, flying: s.planet === null };
        recs.set(s.id, r);
      }
      r.seen = now; r.x = s.x; r.y = s.y; r.h = s.heading; r.flying = s.planet === null;
      if (sample) {
        r.buf.copyWithin(5, 0, (TRAIL_N - 1) * 5);
        engines(r.kind, s.x, s.y, s.heading, r.buf, 0);
        r.buf[4] = now;
        if (r.n < TRAIL_N) r.n++;
      }
    }
    if ((now & 31) === 0) for (const [id, r] of recs) if (now - r.seen > TRAIL_TICKS + 8) recs.delete(id);
    prune(fx.shots, LIFE.shot); prune(fx.hits, LIFE.hit); prune(fx.booms, LIFE.boom); prune(fx.caps, LIFE.cap); prune(fx.pops, LIFE.pop);
  }

  return {
    get state() { return state; },
    get now() { return now; },
    get marks() { return marks; },
    recs, fx, tick,
    run(n) { for (let i = 0; i < n; i++) tick(); },
    // the whole play, as text, to start a loop again without replaying it
    snapshot() {
      return JSON.stringify({
        state, now, fx, marks,
        recs: [...recs].map(([id, r]) => [id, { ...r, buf: Array.from(r.buf) }]),
      });
    },
    restore(text) {
      const o = JSON.parse(text);
      state = o.state; now = o.now; fx.shots = o.fx.shots; fx.hits = o.fx.hits; fx.booms = o.fx.booms; fx.caps = o.fx.caps; fx.pops = o.fx.pops; marks = o.marks;
      recs.clear();
      for (const [id, r] of o.recs) recs.set(id, { ...r, buf: Float32Array.from(r.buf) });
    },
  };
}
