// What the eye remembers: trails, shots, blasts, debris, a world changing
// hands. All of it follows the match's ticks; chance comes from a hash.

export const hash = (a, b = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const TRAIL = 56; // ticks of path a drive leaves behind it

export function createFx() {
  const ships = new Map(); // id -> {side, path, n, x, y, vx, vy, angle, bank, born, hit}
  let shots = [], blasts = [], falls = [], launches = [], bombs = [];
  const worlds = []; // per planet: {captured, old, from, scars}

  function clear() {
    ships.clear();
    shots = []; blasts = []; falls = []; launches = []; bombs = [];
    worlds.length = 0;
  }

  function add(events, state) {
    const tick = state.tick;
    while (worlds.length < state.planets.length) worlds.push({ captured: -1e9, old: 'neutral', from: [0, 0], scars: [] });
    const byId = new Map(state.ships.map((s) => [s.id, s]));
    for (const s of state.ships) {
      let m = ships.get(s.id);
      if (!m) {
        m = { side: s.side, path: new Float32Array(TRAIL * 2), n: 0, x: s.x, y: s.y, vx: 0, vy: 0, angle: s.heading, bank: 0, born: tick, hit: -99, flying: -999 };
        ships.set(s.id, m);
      }
      m.vx = m.n ? s.x - m.x : 0;
      m.vy = m.n ? s.y - m.y : 0;
      m.x = s.x; m.y = s.y;
      let d = s.heading - m.angle;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = Math.max(-0.11, Math.min(0.11, d * 0.2));
      m.angle += turn;
      const want = Math.max(-0.75, Math.min(0.75, turn * 14 + (s.planet === null ? 0 : s.side === 'blue' ? 0.28 : -0.28)));
      m.bank += (want - m.bank) * 0.08;
      if (s.planet === null) m.flying = tick;
      const i = (m.n % TRAIL) * 2;
      m.path[i] = s.x; m.path[i + 1] = s.y;
      m.n++;
    }
    for (const e of events) {
      if (e.type === 'shot') {
        shots.push({ side: e.side, x: e.x, y: e.y, tx: e.tx, ty: e.ty, born: tick, seed: hash(e.ship, tick), target: e.target });
        const t = ships.get(e.target);
        if (t) t.hit = tick;
      } else if (e.type === 'died') {
        const m = ships.get(e.ship);
        blasts.push({ x: e.x, y: e.y, vx: m?.vx ?? 0, vy: m?.vy ?? 0, side: e.side, born: tick, seed: e.ship, angle: m?.angle ?? 0, bank: m?.bank ?? 0, big: hash(e.ship, 7) < 0.22 ? 1.55 : 1 });
        ships.delete(e.ship);
      } else if (e.type === 'captured') {
        const p = state.planets[e.planet], w = worlds[e.planet];
        let fx = 0.6, fy = -0.4;
        const near = state.ships.find((s) => s.planet === e.planet && s.side === e.to);
        if (near) { const l = Math.hypot(near.x - p.x, near.y - p.y) || 1; fx = (near.x - p.x) / l; fy = (near.y - p.y) / l; }
        w.captured = tick; w.old = e.from; w.from = [fx, fy];
        falls.push({ x: p.x, y: p.y, r: p.radius, side: e.to, old: e.from, born: tick, seed: e.planet * 991 + tick });
      } else if (e.type === 'launch') {
        const p = state.planets[e.from], to = state.planets[e.to];
        launches.push({ x: p.x, y: p.y, r: p.radius, side: e.side, angle: Math.atan2(to.y - p.y, to.x - p.x), born: tick, count: e.count });
      }
    }
    // Fire from orbit while a world is being worn down.
    for (const s of state.ships) {
      if (s.planet === null) continue;
      const p = state.planets[s.planet];
      if (s.side === p.owner || (tick + s.id * 17) % 46 !== 0) continue;
      const a = Math.atan2(s.y - p.y, s.x - p.x) + (hash(s.id, tick) - 0.5) * 1.3;
      const d = p.radius * (0.35 + 0.55 * hash(tick, s.id));
      bombs.push({ side: s.side, x: s.x, y: s.y, tx: p.x + Math.cos(a) * d, ty: p.y + Math.sin(a) * d, born: tick, planet: p.id, seed: hash(s.id, tick + 3) });
    }
    const keep = (list, life) => (list.length && tick - list[0].born >= life ? list.filter((e) => tick - e.born < life) : list);
    shots = keep(shots, 14);
    blasts = keep(blasts, 150);
    falls = keep(falls, 210);
    launches = keep(launches, 50);
    bombs = keep(bombs, 40);
    for (const [id, m] of ships) if (!byId.has(id)) ships.delete(id);
  }

  return {
    clear, add, ships, worlds,
    get shots() { return shots; },
    get blasts() { return blasts; },
    get falls() { return falls; },
    get launches() { return launches; },
    get bombs() { return bombs; },
  };
}
