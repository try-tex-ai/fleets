// What the match looks like from one tick to the next: how each ship leans,
// where it has been, and what is still burning. Plain data that follows the
// match's ticks, so the same tick always gives the same picture.
//
//   const th = theatre();  follow(th, state, events);  after every step
//   stage(th, state, out);  fills the lists of quads for one picture

const TAU = Math.PI * 2, STERN = 4, MOST = 17;
export const WHO = { blue: 0, red: 1, neutral: 2 };
const FIRE = [[0.18, 0.55, 1], [1, 0.2, 0.09], [0.6, 0.6, 0.6]];

// A number from 0 to 1 that depends only on what it is given.
export function hash(a, b = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const wrap = (a) => a - TAU * Math.round(a / TAU);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;

const fresh = (s) => ({ h: s.heading, roll: 0, x: s.x, y: s.y, vx: 0, vy: 0, past: [], burn: 1, form: s.side === 'neutral' ? (s.x < 640 ? 0 : 1) : WHO[s.side] });
export const theatre = (state) => ({ t: 0, ships: Object.fromEntries(state.ships.map((s) => [s.id, fresh(s)])), fx: [], taken: {}, siege: {} });

export function follow(th, state, events) {
  const t = ++th.t;
  for (const e of events) {
    if (e.type === 'shot') th.fx.push({ k: 'shot', t, side: WHO[e.side], ship: e.ship, target: e.target, x: e.x, y: e.y, tx: e.tx, ty: e.ty, n: e.ship * 31 + t });
    else if (e.type === 'died') {
      const s = th.ships[e.ship];
      th.fx.push({ k: 'died', t, x: e.x, y: e.y, side: WHO[e.side], n: e.ship, h: s?.h ?? 0, roll: s?.roll ?? 0, vx: s?.vx ?? 0, vy: s?.vy ?? 0, past: s?.past ?? [], form: s?.form ?? WHO[e.side] });
    } else if (e.type === 'captured') {
      const p = state.planets[e.planet];
      th.taken[e.planet] = { t, from: WHO[e.from] };
      th.fx.push({ k: 'taken', t, x: p.x, y: p.y, r: p.radius, side: WHO[e.to], n: e.planet * 7 + t });
    } else if (e.type === 'built') {
      const p = state.planets[e.planet];
      th.fx.push({ k: 'built', t, x: p.x, y: p.y, side: WHO[e.side], ship: e.ship, n: e.ship });
    }
  }
  for (const e of events) if (e.type === 'launch') for (const id of e.ships) if (th.ships[id]) th.ships[id].burn = 2.2; // a push to get away
  const life = { shot: 26, died: 170, taken: 260, built: 40, hit: 50 };
  th.fx = th.fx.filter((f) => t - f.t < life[f.k]);

  // Ships: turn and lean, though the rules turn them at once.
  const now = {};
  for (const s of state.ships) {
    const o = th.ships[s.id] ?? fresh(s);
    const d = wrap(s.heading - o.h) * 0.12;
    o.h = wrap(o.h + d);
    o.burn += (clamp(1.25 - Math.abs(d) * 28) - o.burn) * 0.15; // engines ease off in a hard turn
    const lean = s.side === 'neutral' ? 0 : clamp(d * 30, -0.62, 0.62) + 0.13 * Math.sin(t * 0.021 + s.id * 2.4);
    o.roll += (lean - o.roll) * 0.07;
    o.vx = s.x - o.x; o.vy = s.y - o.y; o.x = s.x; o.y = s.y;
    if (t % STERN === 0 && s.side !== 'neutral') { o.past.unshift(s.x, s.y, o.h, o.burn); o.past.length = Math.min(o.past.length, MOST * 4); }
    now[s.id] = o;
  }
  th.ships = now;

  // Sieges: a planet wears down under ships that have it to themselves.
  for (const p of state.planets) {
    const here = state.ships.filter((s) => s.planet === p.id);
    const foe = here.filter((s) => s.side !== p.owner);
    const alone = foe.length > 0 && foe.length === here.length;
    th.siege[p.id] = clamp((th.siege[p.id] ?? 0) + (alone ? 0.012 : -0.006));
    if (alone) for (const s of foe) {
      if ((t + Math.floor(hash(s.id) * 38)) % 38) continue;
      const a = hash(s.id, t) * TAU, r = p.radius * 0.75 * Math.sqrt(hash(t, s.id));
      th.fx.push({ k: 'shot', ground: 1, t, side: WHO[s.side], ship: s.id, target: -1, x: s.x, y: s.y, tx: p.x + Math.cos(a) * r, ty: p.y + Math.sin(a) * r, n: s.id * 17 + t });
    }
  }
}

function trail(out, side, x, y, h, past, k) {
  const c = FIRE[side], lines = side === 0 ? [-4.85, 4.85] : [0];
  for (const off of lines) {
    let ax = x - Math.cos(h) * 11 - Math.sin(h) * off, ay = y - Math.sin(h) * 11 + Math.cos(h) * off;
    const n = past.length / 4, wide = side === 0 ? 1.35 : 2.7;
    for (let i = 0; i < n; i++) {
      const ph = past[i * 4 + 2], b = past[i * 4 + 3], bx = past[i * 4] - Math.cos(ph) * 11 - Math.sin(ph) * off, by = past[i * 4 + 1] - Math.sin(ph) * 11 + Math.cos(ph) * off;
      const f0 = 1 - i / MOST, f1 = 1 - (i + 1) / MOST;
      out.trails.add(ax, ay, bx, by, wide * (0.55 + 0.45 * f0), wide * (0.55 + 0.45 * f1), k * f0 * f0 * b * b, k * f1 * f1 * b * b, c[0], c[1], c[2], 0);
      ax = bx; ay = by;
    }
  }
}

const GLOW = 0, SPARK = 1, BALL = 2, SMOKE = 3, RING = 4, BEAM = 5, GLARE = 6;

export function stage(th, state, out) {
  const t = th.t, { lights, trails, ships, smoke, fire, fx } = out;
  const at = new Map(state.ships.map((s) => [s.id, s]));

  for (const p of state.planets) {
    const c = FIRE[WHO[p.owner]], k = p.owner === 'neutral' ? 0.03 : 0.3;
    lights.add(p.x, p.y, p.radius * 4.6, 0, c[0] * k, c[1] * k, c[2] * k, 0);
    const s = th.siege[p.id];
    if (s > 0) lights.add(p.x, p.y, p.radius * 3, 0, 1.6 * s, 0.6 * s, 0.15 * s, 0);
  }

  for (const s of state.ships) {
    const o = th.ships[s.id], side = WHO[s.side], hurt = clamp(1 - s.hp / 10);
    ships.add(s.x, s.y, o.h, o.roll, o.form, side, hurt > 0.35 ? hurt : 0, -1, 0, 0, 0, 1);
    if (side === 2) continue;
    const c = FIRE[side], co = Math.cos(o.h), si = Math.sin(o.h), fl = 0.8 + 0.4 * hash(s.id, t >> 1), away = (s.planet === null ? 1.2 : 0.6) * (0.3 + 0.7 * o.burn);
    trail(out, side, s.x, s.y, o.h, o.past, away * (s.planet === null ? 0.7 : 0.45));
    lights.add(s.x - co * 13, s.y - si * 13, 20, 0, c[0] * 0.2, c[1] * 0.2, c[2] * 0.2, 0);
    for (const off of side === 0 ? [-4.85, 4.85] : [0]) {
      const w = side === 0 ? 1.7 : 3.1, l = (side === 0 ? 5 : 6.5) * fl * away;
      const x = s.x - co * (11 + l * 0.8) - si * off, y = s.y - si * (11 + l * 0.8) + co * off;
      fx.add(x, y, l, w, o.h, SPARK, 0, 0, c[0], c[1] * 0.92 + 0.04, c[2] * 0.96 + 0.02, side ? 1.15 : 1.5);
      fx.add(s.x - co * 11.5 - si * off, s.y - si * 11.5 + co * off, w * 3, w * 3, 0, GLOW, 0, 0, ...c, 0.3 * away);
    }
    // A badly hurt ship leaks fire.
    if (hurt > 0.45) for (let i = 0; i < 3; i++) {
      const a = ((t + i * 9 + s.id * 5) % 27) / 27;
      const px = s.x - o.vx * a * 27 - co * 3, py = s.y - o.vy * a * 27 - si * 3;
      smoke.add(px, py, 3 + a * 6, 3 + a * 6, s.id, SMOKE, a, hash(s.id, i), 1, 1, 1, (1 - a) * hurt * 0.9);
      if (a < 0.4) fire.add(px, py, 3.2, 3.2, s.id + i, BALL, a * 2, hash(s.id, i + 7), ...c, hurt);
    }
  }

  const waves = [];
  for (const f of th.fx) {
    const a = t - f.t, c = FIRE[f.side];
    if (f.k === 'shot') shot(f, a, c, at, out);
    else if (f.k === 'built') {
      const s = at.get(f.ship);
      if (s) fx.add(s.x, s.y, 10 + a * 0.5, 10 + a * 0.5, 0, RING, a / 40, f.n % 9, ...c, 0.7 * (1 - a / 40));
    } else if (f.k === 'died') died(f, a, c, out, t, waves);
    else if (f.k === 'taken') taken(f, a, c, out, waves);
  }
  waves.sort((p, q) => q[3] - p[3]);
  return waves;
}

function shot(f, a, c, at, { fx, fire, lights }) {
  const from = at.get(f.ship), to = at.get(f.target);
  const x = from?.x ?? f.x, y = from?.y ?? f.y;
  let tx = to?.x ?? f.tx, ty = to?.y ?? f.ty;
  if (!f.ground) { tx += (hash(f.n, 1) - 0.5) * 5; ty += (hash(f.n, 2) - 0.5) * 5; }
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1, h = Math.atan2(dy, dx), ux = dx / d, uy = dy / d;
  let land;
  if (f.side === 0) { // a lance of light, there at once
    land = 1;
    if (a < 9) {
      const k = (1 - a / 9) ** 1.5, s = Math.min(9, d * 0.3);
      fx.add(x + ux * (s + d) / 2, y + uy * (s + d) / 2, Math.max(1, (d - s) / 2), 1.1 + 1.7 * k, h, BEAM, 0, 0, 0.12, 0.5, 1, 3.6 * k);
      fx.add(x + ux * s, y + uy * s, 6, 6, 0, GLOW, 0, 0, 0.2, 0.6, 1, 1.1 * k);
      lights.add((x + tx) / 2, (y + ty) / 2, 34, 0, 0.12 * k, 0.45 * k, 0.9 * k, 0);
    }
  } else { // two heavy slugs
    land = 9;
    for (const lag of [0, 3]) {
      const g = (a - lag) / 8;
      if (g < 0 || g > 1) continue;
      const m = 6 + (d - 6) * g;
      fx.add(x + ux * m, y + uy * m, 7.5, 1.7, h, SPARK, 0, 0, 1, 0.34, 0.12, 7);
      fx.add(x + ux * (m + 4), y + uy * (m + 4), 5.5, 5.5, 0, GLOW, 0, 0, 1, 0.2, 0.08, 1.3);
      lights.add(x + ux * m, y + uy * m, 26, 0, 1.5, 0.35, 0.1, 0);
    }
    if (a < 6) fx.add(x + ux * 11, y + uy * 11, 8, 8, 0, GLOW, 0, 0, 1, 0.45, 0.15, 2 * (1 - a / 6));
  }
  const b = a - land;
  if (b < 0) return;
  if (b < 8) {
    fx.add(tx, ty, 9, 9, hash(f.n) * 3, GLARE, 0, 0, c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.4, c[2] * 0.5 + 0.2, 0.55 * (1 - b / 8));
    lights.add(tx, ty, 30, 0, 0.8 * (1 - b / 8), 0.45 * (1 - b / 8), 0.2 * (1 - b / 8), 0);
  }
  if (b < 15) for (let i = 0; i < 4; i++) {
    const g = h + Math.PI + (hash(f.n, i + 5) - 0.5) * 2.4, v = 6 + 15 * hash(f.n, i + 9), m = v * ease(b / 15);
    fx.add(tx + Math.cos(g) * m, ty + Math.sin(g) * m, 2.6 * (1 - b / 17), 0.55, g, SPARK, 0, 0, 1, 0.65, 0.3, 4 * (1 - b / 15));
  }
  if (f.ground && b < 17) fire.add(tx, ty, 2 + b * 0.35, 2 + b * 0.35, f.n % 6, BALL, b / 17, hash(f.n), ...c, 1.3);
}

function died(f, a, c, { fx, fire, smoke, ships, lights, ...out }, t, waves) {
  const z = 1 + 0.5 * hash(f.n, 1), { x, y } = f, slow = (n) => 40 * (1 - Math.exp(-n / 40));
  const cx = x + f.vx * slow(a) * 0.6, cy = y + f.vy * slow(a) * 0.6;
  if (a < 60) trail({ trails: out.trails }, f.side, x, y, f.h, f.past, 0.6 * (1 - a / 60));
  // The flash, and its light on everything near.
  if (a < 10) {
    const k = (1 - a / 10) ** 2;
    fx.add(x, y, 46 * z, 46 * z, 0.12, GLARE, 0, 0, c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.42, c[2] * 0.5 + 0.28, 1.05 * k);
  }
  const l = a < 4 ? 1.2 : Math.exp(-(a - 4) / 15) * (0.85 + 0.3 * hash(f.n, t));
  if (a < 75) { lights.add(cx, cy, 100 * z, 0, 3.4 * l, 1.6 * l, 0.6 * l, 0); if (a < 12) lights.add(cx, cy, 60 * z, 0, c[0] * 1.5 * (1 - a / 12), c[1] * 1.5 * (1 - a / 12), c[2] * 1.5 * (1 - a / 12), 0); }
  // Fire in four bursts, the first the largest.
  for (let i = 0; i < 5; i++) {
    const b = a - [0, 3, 6, 11, 17][i], life = [52, 42, 38, 34, 30][i];
    if (b < 0 || b >= life) continue;
    const g = hash(f.n, 20 + i) * TAU, off = i ? 5 + 7 * hash(f.n, 30 + i) : 0, r = (i ? 8 + 5 * hash(f.n, 40 + i) : 19) * z * (0.35 + 0.65 * ease(b / life * 1.5));
    fire.add(cx + Math.cos(g) * off * (1 + b / 60), cy + Math.sin(g) * off * (1 + b / 60), r, r, g, BALL, b / life, hash(f.n, 50 + i), ...c, 1);
  }
  for (let i = 0; i < 3; i++) {
    const b = a - 12 - i * 7, life = 135 - i * 15;
    if (b < 0 || b >= life) continue;
    const g = hash(f.n, 60 + i) * TAU, m = 4 + b * 0.09, r = (9 + 12 * ease(b / life)) * z;
    smoke.add(cx + Math.cos(g) * m, cy + Math.sin(g) * m, r, r, g + b * 0.004, SMOKE, b / life, hash(f.n, 70 + i), 1, 1, 1, Math.min(1, b / 10) * (1 - b / life) ** 1.3 * 0.95);
  }
  if (a < 20) fx.add(x, y, 10 + 46 * z * ease(a / 20), 4 + 17 * z * ease(a / 20), 0.12, RING, a / 20, hash(f.n, 3), c[0] * 0.7 + 0.3, c[1] * 0.7 + 0.25, c[2] * 0.7 + 0.15, 0.95 * (1 - a / 20) ** 1.4);
  for (let i = 0; i < 22; i++) {
    const life = 18 + 44 * hash(f.n, 100 + i);
    if (a >= life) continue;
    const g = hash(f.n, 120 + i) * TAU, v = (16 + 62 * hash(f.n, 140 + i) ** 2) * z, m = v * ease(a / life), k = 1 - a / life;
    fx.add(cx + Math.cos(g) * m, cy + Math.sin(g) * m, 1 + 6 * k * k, 0.7, g, SPARK, 0, 0, 1, 0.3 + 0.35 * k, 0.05 + 0.25 * k * k, 7 * k * clamp(a / 7));
  }
  // The hull breaks in four. The pieces drift, turn and cool.
  for (let i = 0; i < 4; i++) {
    const life = 110 + 55 * hash(f.n, 160 + i);
    if (a >= life) continue;
    const px = [7, 0, 0, -7][i], py = [0, 3.4, -3.4, 0][i], co = Math.cos(f.h), si = Math.sin(f.h), v = 7 + 10 * hash(f.n, 170 + i), m = 1 + v * (1 - Math.exp(-a / 34));
    const g = f.h + Math.atan2(py, px) + (hash(f.n, 180 + i) - 0.5) * 0.9;
    ships.add(cx + co * px - si * py + Math.cos(g) * m, cy + si * px + co * py + Math.sin(g) * m, f.h + (hash(f.n, 190 + i) - 0.5) * 0.085 * slow(a) * 1.5, f.roll + Math.sin(a * 0.05 * hash(f.n, 200 + i)) * 0.6, f.form, f.side, 0, i, px, py, Math.exp(-a / 36) * 1.1, clamp((life - a) / 30));
  }
  if (a < 20) waves.push([x, y, 6 + a * 2.6, 3 * (1 - a / 20)]);
}

function taken(f, a, c, { fx, fire, lights }, waves) {
  const { x, y, r } = f;
  const k = Math.exp(-a / 26), w = c.map((v) => v * 0.8 + 0.2);
  lights.add(x, y, r * 9, 0, w[0] * 5 * k, w[1] * 5 * k, w[2] * 5 * k, 0);
  if (a < 34) fx.add(x, y, r * 5.5, r * 3.2, 0, GLARE, 0, 0, ...w, 3.2 * (1 - a / 34) ** 2);
  for (const [lag, size, power, life, flat] of [[0, 8.5, 6, 100, 0.34], [5, 5.6, 2.6, 60, 0.34], [0, 3.4, 1.7, 34, 1]]) {
    const b = a - lag;
    if (b >= 0 && b < life) { const s = r * (1 + size * ease(b / life)); fx.add(x, y, s, s * flat, 0.12, RING, b / life, f.n % 7 / 7 + lag, ...w, power * (1 - b / life) ** 1.5); }
  }
  for (let i = 0; i < 70; i++) {
    const life = 45 + 100 * hash(f.n, i), g = hash(f.n, 100 + i) * TAU, m = r + r * (1 + 4 * hash(f.n, 200 + i) ** 2) * ease(a / life), q = 1 - a / life;
    if (q > 0) fx.add(x + Math.cos(g) * m, y + Math.sin(g) * m, 2 + 8 * q * q, 0.8, g, SPARK, 0, 0, ...w, 5 * q);
  }
  for (let i = 0; i < 9; i++) {
    const b = a - i * 3, g = hash(f.n, 300 + i) * TAU, m = r * (0.5 + 0.5 * hash(f.n, 310 + i));
    if (b >= 0 && b < 46) { const s = r * 0.42 * (0.4 + 0.6 * ease(b / 30)); fire.add(x + Math.cos(g) * m, y + Math.sin(g) * m, s, s, g, BALL, b / 46, hash(f.n, 320 + i), ...c, 1.2); }
  }
  if (a < 70) waves.push([x, y, r + r * 5.6 * ease(a / 85), 12 * (1 - a / 70)]);
}
