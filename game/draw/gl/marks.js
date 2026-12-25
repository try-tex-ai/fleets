// The marks: all that has to be read, over the light of the battle. Counts,
// owners, shields and their time, the hold that raises one, build marks and
// FULL, the drag, the top corners, the words of the start and end screens.
// Everything about them is in this file: see index.js for what it is given
// and when it draws. It draws in 2D, on a canvas with every dot the screen has.
//
// It is judged at a phone's size, where the 1280x720 map is about half as
// large: counts are 40 px, all other words at least 26.
//
//   blue      round: smooth rings, plates with round ends, a hexagon shield
//   red       pointed: a ring of teeth, plates with points, a diamond shield
//   neutral   square plates, a ring of dots
//
// Round a planet, from its edge outwards: the owner's ring, the ships that
// circle it (to CLEAR), then its shield, the counts above, build marks below.
//
// What costs much to draw (the large words, their glow, the buttons) is drawn
// once, to a small canvas of its own: see sprite(). Those are for the start
// and end screens only: to stamp one canvas on another made each frame of a
// match about 45 ms longer, where there is no graphics card.

import { RULES, TICK, WIDTH as W, HEIGHT as H } from '../../rules/index.js';
import { COLOUR as SIDES, INK, FONT, LEVEL_COLOUR } from '../colours.js';
import { LEVELS, tellReason } from '../screens.js';
import { hash, clamp, ease } from './shared.js';

const TAU = Math.PI * 2, TOP = -Math.PI / 2;
// Red's marks are the red of its ships; the simple look's are more orange.
const COLOUR = { ...SIDES, red: '#ff5c3e' };
const NIGHT = '#040813';
const PLATE = { blue: 'rgba(5,17,38,0.94)', red: 'rgba(38,7,6,0.94)', neutral: 'rgba(13,16,24,0.94)' };

// Ships circle up to 18 px outside a planet's edge, and a hull is 13 wide.
export const CLEAR = RULES.laneMin + RULES.laneSpread + 8;
const SHIELD = CLEAR + 1; // the inside of a shield, from the planet's edge
// The middle of the ring round a planet that is pressed or sends: outside its
// ships, and wholly outside the corners of its shield when one is up.
export const rim = (p) => (p.shield ? (p.radius + SHIELD + 3) / Math.cos(Math.PI / 6) + 13 : p.radius + CLEAR + 5);
const COUNT = { size: 40, h: 46, gap: 5 };
export const FINGER = 48; // what a fingertip hides, from its middle

// --- what is remembered from tick to tick: plain data, no screen ---

// taken[planet]: the tick it changed hands. fx: marks that fade. dim: how far
// the map is dimmed under a drag, 0 to 1, as of tick `dimmed`.
export const remember = (state, t = 0) => ({ taken: {}, fx: [], t, dim: 0, dimmed: t });

const LIFE = { launch: 34, shieldEnd: 28, click: 16, taken: 70 };

export function follow(memory, state, events, t) {
  memory.t = t;
  if (memory.fx.length) memory.fx = memory.fx.filter((e) => t - e.born < LIFE[e.type]);
  for (const e of events) {
    if (e.type === 'captured') {
      memory.taken[e.planet] = t;
      memory.fx.push({ type: 'taken', side: e.to, planet: e.planet, born: t });
    } else if (e.type === 'launch') memory.fx.push({ type: 'launch', side: e.side, from: e.from, to: e.to, born: t });
    else if (e.type === 'shieldEnd') memory.fx.push({ type: 'shieldEnd', side: e.side, planet: e.planet, born: t });
  }
}

// A click on nothing.
export const click = (memory, x, y) => { memory.fx.push({ type: 'click', x, y, born: memory.t }); };

// --- where things go: plain numbers, tested in test/marks.test.js ---

// The parts of the map under the corners' words: [x, y, width, height].
export const CORNERS = [[0, 0, 530, 46], [0, 46, 286, 54], [W - 530, 0, 530, 46], [W - 286, 46, 286, 54]];

const meet = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
export const reaches = ([x, y, w, h], cx, cy, r) => Math.hypot(cx - clamp(cx, x, x + w), cy - clamp(cy, y, y + h)) < r;

// Where a planet's counts stand, `w` wide in all: above the ships that circle
// it, moved aside where a corner, another planet or the other half's counts are.
export function countsAt(p, planets, w, k = 1) {
  const h = COUNT.h * k, y = p.y - p.radius - CLEAR - 2 - h;
  let x = p.x - w / 2, least = 6, most = W - 6 - w;
  if (y < 100) { least = 292; most = W - 292 - w; }
  if (p.x < W / 2 - 1) most = Math.min(most, W / 2 - 4 - w);
  if (p.x > W / 2 + 1) least = Math.max(least, W / 2 + 4);
  for (const q of planets) {
    if (q === p) continue;
    const reach = q.radius + CLEAR, dy = q.y - clamp(q.y, y, y + h), low = q.y + reach;
    const half = Math.max(Math.abs(dy) < reach ? Math.sqrt(reach * reach - dy * dy) : 0, y < low + 32 && y + h > low ? 52 : 0);
    if (!half || x > q.x + half || x + w < q.x - half) continue;
    if (p.x < q.x) most = Math.min(most, q.x - half - w); else least = Math.max(least, q.x + half);
  }
  x = Math.max(least, Math.min(most, x));
  return [clamp(x, 6, Math.max(6, W - 6 - w)), y, w, h];
}

// Where the number that will fly stands, w x h: near the target, or near the
// finger where there is none, and never under the finger, a corner or a count.
export function sendAt(drag, target, rows, planets, w, h) {
  const { x: fx, y: fy } = drag, spots = [];
  const from = planets[drag.sources[0]], away = from && from.x > (target ?? drag).x ? -1 : 1;
  const beside = (cx, cy, half, side) => spots.push([cx + side * half + (side < 0 ? -w : 0), cy - h / 2, w, h]);
  if (target) {
    const [rx, ry, rw, rh] = rows[target.id], far = target.radius + CLEAR + 14;
    spots.push([target.x - w / 2, ry - h - 7, w, h]);
    for (const side of [away, -away]) beside(rx + rw / 2, ry + rh / 2, rw / 2 + 8, side);
    for (const side of [away, -away]) beside(target.x, target.y, Math.max(far, 70), side);
  }
  for (const far of [0, 60, 130, 220]) {
    for (const [side, up] of [[0, 1], [away, 0.6], [-away, 0.6], [away, 0], [-away, 0], [0, -1]]) {
      if (side) beside(fx, fy - up * 60, FINGER + 14 + far, side);
      else spots.push([fx - w / 2, up > 0 ? fy - FINGER - 14 - far - h : fy + FINGER + 14 + far, w, h]);
    }
  }
  for (const s of spots) { s[0] = clamp(s[0], 5, W - 5 - w); s[1] = clamp(s[1], 5, H - 5 - h); }
  // Places along the lines, better left in view.
  const end = target ?? drag, line = [];
  for (const id of drag.sources) for (let i = 1; i < 16; i++) line.push([planets[id].x + ((end.x - planets[id].x) * i) / 16, planets[id].y + ((end.y - planets[id].y) * i) / 16]);
  const cost = (s) => (reaches(s, fx, fy, FINGER) ? 1e5 : 0)
    + [...CORNERS, ...rows].reduce((sum, [bx, by, bw, bh]) => sum + 20 * meet(s, [bx - 6, by - 6, bw + 12, bh + 12]), 0)
    + planets.reduce((sum, p) => sum + (reaches(s, p.x, p.y, p.radius + CLEAR) ? 900 : 0), 0)
    + line.reduce((sum, [px, py]) => sum + (reaches(s, px, py, 16) ? 60 : 0), 0);
  let best = spots[0], least = Infinity;
  spots.forEach((s, i) => { const c = cost(s) + i * 40; if (c < least) [best, least] = [s, c]; });
  return best;
}

// How many ships a drag sends: half of each source's, as the rules count.
export const sends = (state, drag, blue) => drag.sources.reduce((sum, id) =>
  sum + (id !== drag.target && state.planets[id].owner === 'blue' && blue[id] > 0 ? Math.max(1, Math.floor(blue[id] * 0.5 + 1e-9)) : 0), 0);

// --- drawing, for all of it ---

// A picture drawn once, w x h, at the screen's own dots, and kept.
const kept = new Map();
let keptAt = 0;
function sprite(ctx, key, w, h, paint) {
  const z = Math.min(3, ctx.getTransform().a);
  if (z !== keptAt) { kept.clear(); keptAt = z; }
  let c = kept.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.ceil(w * z); c.height = Math.ceil(h * z);
    const g = c.getContext('2d');
    g.scale(c.width / w, c.height / h);
    paint(g);
    kept.set(key, c);
  }
  return c;
}

const font = (size, weight = 700) => `${weight} ${size}px ${FONT}`;

function text(ctx, words, x, y, { size = 28, weight = 700, colour = INK, align = 'center', edge = 5 } = {}) {
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (edge) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = edge;
    ctx.strokeStyle = 'rgba(3,6,14,0.85)';
    ctx.strokeText(words, x, y);
  }
  ctx.fillStyle = colour;
  ctx.fillText(words, x, y);
}

// Strokes the path that is there with a dark edge, so it shows on fire too.
function edged(ctx, colour, width, edge = 5) {
  ctx.strokeStyle = 'rgba(3,6,14,0.75)';
  ctx.lineWidth = width + edge;
  ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
}

function shape(ctx, points) {
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function plate(ctx, side, x, y, w, h) {
  ctx.beginPath();
  if (side === 'red') {
    const n = h * 0.3;
    shape(ctx, [[x, y + h / 2], [x + n, y], [x + w - n, y], [x + w, y + h / 2], [x + w - n, y + h], [x + n, y + h]]);
  } else {
    const r = side === 'blue' ? h / 2 : h * 0.12;
    ctx.moveTo(x + r, y);
    for (const [ax, ay, bx, by] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) ctx.arcTo(ax, ay, bx, by, r);
    ctx.closePath();
  }
}

// --- on the map ---

export function map(ctx, frame, memory, ui) {
  const { state, t, view, screen, reduced, over = 0 } = frame, { planets } = state;
  // Close to, a mark grows less than the map does, and leaves it in view.
  const k = (view[2] / W) ** 0.7;
  const drag = screen === 'play' ? ui.drag : null, aiming = drag !== null && !drag.hold;
  dim(ctx, view, memory, t, aiming);
  if (screen !== 'title' && !frame.close) shades(ctx, view);
  for (const p of planets) owner(ctx, p, t - (memory.taken[p.id] ?? -999), k);
  if (screen !== 'play') return;
  const counts = count(state), rows = [], sides = [];
  ctx.font = font(COUNT.size * k, 800);
  for (const p of planets) {
    sides[p.id] = Object.keys(counts).filter((side) => side === p.owner || counts[side][p.id] > 0)
      .map((side) => [side, Math.max(58 * k, ctx.measureText(counts[side][p.id]).width + (side === 'red' ? 34 : 28) * k)]);
    rows[p.id] = countsAt(p, planets, sides[p.id].reduce((sum, s) => sum + s[1], COUNT.gap * k * (sides[p.id].length - 1)), k);
  }
  fading(ctx, state, memory, t, reduced, k);
  shields(ctx, state, reduced, k);
  if (drag?.hold) hold(ctx, planets[drag.hold.planet], drag.hold, k);
  if (aiming) aim(ctx, state, drag, t, reduced);
  for (const p of planets) {
    building(ctx, p, counts, state.buildRate?.[p.owner] ?? 1, k);
    // After the last blow the counts go out, before the zoom takes them under
    // the corners' words.
    ctx.globalAlpha = 1 - clamp(over / 18);
    if (over < 18) badges(ctx, sides[p.id], rows[p.id], counts, p.id, k);
    ctx.globalAlpha = 1;
  }
  if (aiming) sending(ctx, state, drag, rows, sends(state, drag, counts.blue));
}

// While a finger drags, the map under the marks goes a little darker.
function dim(ctx, [x, y, w, h], memory, t, aiming) {
  const step = Math.max(0, t - memory.dimmed) / 8;
  memory.dim = clamp(memory.dim + (aiming ? step : -step));
  memory.dimmed = t;
  if (!memory.dim) return;
  ctx.fillStyle = `rgba(2,4,12,${0.42 * memory.dim})`;
  ctx.fillRect(x, y, w, h);
}

// counts[side][planet]: ships that orbit it.
function count(state) {
  const counts = { blue: [], neutral: [], red: [] };
  for (const side in counts) counts[side] = state.planets.map(() => 0);
  for (const s of state.ships) if (s.planet !== null) counts[s.side][s.planet]++;
  return counts;
}

// Whose it is, by colour and by shape: blue two smooth rings, red a ring of
// teeth, neutral a ring of dots. The inner ring is always whole and bright.
// Its strength is how much of the outer ring, or how many of the teeth, are.
// Just taken, it is drawn heavier and settles.
function owner(ctx, p, since, k) {
  const { x, y, radius: r } = p, part = clamp(p.strength / p.maxStrength), fresh = 1 - ease(since / 110);
  const colour = COLOUR[p.owner];
  ctx.save();
  ctx.lineJoin = 'round';
  if (p.owner === 'neutral') {
    const dots = Math.round(r * 0.45);
    ctx.fillStyle = '#b4bccb';
    ctx.beginPath();
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * TAU, cx = x + Math.cos(a) * (r + 4.5 * k), cy = y + Math.sin(a) * (r + 4.5 * k);
      ctx.moveTo(cx + 1.7 * k, cy);
      ctx.arc(cx, cy, 1.7 * k, 0, TAU);
    }
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, r + 3 * k, 0, TAU);
    edged(ctx, colour, (4.2 + 2.5 * fresh) * k, 3 * k);
    if (p.owner === 'blue') {
      ctx.strokeStyle = colour;
      ctx.lineWidth = (2.6 + 2 * fresh) * k;
      for (const [end, alpha] of [[1, 0.5 + 0.5 * fresh], [part, 1]]) {
        if (!end) continue;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x, y, r + (9 + 4 * fresh) * k, TOP, TOP + end * TAU);
        ctx.stroke();
      }
    } else {
      const teeth = Math.round(r * 0.36), step = TAU / teeth, long = 12 + 4 * fresh;
      const spot = (b, q) => [x + Math.cos(b) * q, y + Math.sin(b) * q];
      ctx.fillStyle = colour;
      for (const [lit, alpha] of [[false, 0.45 + 0.55 * fresh], [true, 1]]) {
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let i = 0; i < teeth; i++) {
          if ((i + 0.5) / teeth <= part !== lit) continue;
          const a = TOP + (i + 0.5) * step;
          shape(ctx, [spot(a - step * 0.3, r + 3 * k), spot(a, r + long * k), spot(a + step * 0.3, r + 3 * k)]);
        }
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// The top corners go dark, so that fire behind their words does not hide them.
// The words come last of all; this is under the counts near them.
// One gradient, kept: a small canvas would cost more here, each frame (see
// sprite()).
let shade = null;
function shades(ctx, [x, y, w]) {
  if (!shade) {
    shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [far, dark] of [[0, 0.88], [0.65, 0.7], [1, 0]]) shade.addColorStop(far, `rgba(3,5,12,${dark})`);
  }
  const z = w / W;
  ctx.fillStyle = shade;
  for (const dir of [1, -1]) {
    ctx.save();
    ctx.translate(dir > 0 ? x : x + w, y);
    ctx.scale(dir * z * 660, z * 135);
    ctx.fillRect(0, 0, 1, 1);
    ctx.restore();
  }
}

// How many ships are there, one plate for each side that is there: blue's on
// the left with round ends, red's on the right with points, neutral's square.
function badges(ctx, sides, [x, y, , h], counts, id, k) {
  for (const [side, w] of sides) {
    plate(ctx, side, x, y, w, h);
    ctx.fillStyle = PLATE[side];
    ctx.fill();
    edged(ctx, side === 'neutral' ? '#a3abba' : COLOUR[side], 3.4 * k, 3 * k);
    ctx.fillStyle = PLATE[side];
    ctx.fill();
    text(ctx, counts[side][id], x + w / 2, y + h / 2 + 2 * k, { size: COUNT.size * k, weight: 800, colour: '#fff', edge: 0 });
    x += w + COUNT.gap * k;
  }
}

// How fast it builds, below the ships that circle it: one, two or three
// pips, each filled from the bottom up as far as its owner's `rate` (the easy
// rival builds slower). A planet with all the ships it can hold says FULL.
function building(ctx, p, counts, rate, k) {
  const full = p.owner !== 'neutral' && counts[p.owner][p.id] >= RULES.capacityPerSize * p.size;
  const colour = p.owner === 'neutral' ? '#a3abba' : COLOUR[p.owner];
  const pip = 19 * k, gap = 5 * k, h = (full ? 36 : 29) * k, y = p.y + p.radius + CLEAR + 2 + h / 2;
  ctx.font = font(30 * k, 800);
  const w = full ? ctx.measureText('FULL').width + 32 * k : p.size * pip + (p.size - 1) * gap + (p.owner === 'red' ? 20 : 12) * k;
  plate(ctx, p.owner, p.x - w / 2, y - h / 2, w, h);
  edged(ctx, full ? '#fff' : colour, 2.4 * k, 3 * k);
  ctx.fillStyle = full ? colour : PLATE[p.owner];
  ctx.fill();
  if (full) return text(ctx, 'FULL', p.x, y + 1.5 * k, { size: 30 * k, weight: 800, colour: NIGHT, edge: 0 });
  // The part of a disc below the line `rate` of the way up.
  const a = Math.asin(clamp(1 - 2 * rate, -1, 1)), q = pip / 2 - 1.4 * k;
  ctx.fillStyle = INK;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2 * k;
  for (let i = 0; i < p.size; i++) {
    const x = p.x + (i - (p.size - 1) / 2) * (pip + gap);
    ctx.beginPath();
    ctx.arc(x, y, q, a, Math.PI - a);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, q, 0, TAU);
    ctx.stroke();
  }
}

// --- shields ---

// A side's shield, its edges `apothem` from (x, y): blue a hexagon with a flat
// top, red a diamond. It runs clockwise from its right-hand corner, which no
// count or build mark covers, and as far as `part`.
export function shieldPath(ctx, side, x, y, apothem, part = 1) {
  const n = side === 'red' ? 4 : 6, v = apothem / Math.cos(Math.PI / n);
  const corner = (i) => [x + Math.cos((i / n) * TAU) * v, y + Math.sin((i / n) * TAU) * v];
  ctx.beginPath();
  ctx.moveTo(...corner(0));
  for (let i = 1, left = clamp(part) * n; i <= n && left > 0; i++, left--) {
    const a = corner(i - 1), b = corner(i), f = Math.min(1, left);
    ctx.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
  }
  if (part >= 1) ctx.closePath();
}

// What is left of a shield, `f` of the way from broken to gone: pieces of its
// edges with gaps between them, that shrink, turn and drift outwards.
function splinters(ctx, side, x, y, apothem, f, seed) {
  const n = side === 'red' ? 4 : 6, each = 12 / n, v = apothem / Math.cos(Math.PI / n);
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const edge = Math.floor(i / each), a = (edge / n) * TAU, b = ((edge + 1) / n) * TAU, chance = hash(i, seed);
    const at = ((i % each) + 0.5) / each, out = 1 + (0.04 + 0.16 * chance) * f;
    const cx = x + (Math.cos(a) * (1 - at) + Math.cos(b) * at) * v * out, cy = y + (Math.sin(a) * (1 - at) + Math.sin(b) * at) * v * out;
    const turn = (a + b) / 2 + Math.PI / 2 + (chance - 0.5) * 1.6 * f;
    const half = (v * Math.sin(Math.PI / n) / each) * (0.45 + 0.25 * chance) * (1 - 0.6 * f);
    ctx.moveTo(cx - Math.cos(turn) * half, cy - Math.sin(turn) * half);
    ctx.lineTo(cx + Math.cos(turn) * half, cy + Math.sin(turn) * half);
  }
}

// Every shield that is up. What is bright of it is the time it has left.
function shields(ctx, state, reduced, k) {
  const total = Math.round(RULES.shieldSeconds / TICK);
  for (const p of state.planets) {
    if (!p.shield) continue;
    const { side, until } = p.shield, left = Math.max(0, until - state.tick), pop = ease((total - left) / 14);
    const apothem = p.radius + SHIELD + 3 * k + (reduced ? 0 : (1 - pop) * 16);
    // In its last three seconds it blinks, so its end is no surprise.
    const blink = !reduced && left < 180 && Math.floor(left / 10) % 2 === 0 ? 0.5 : 1;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.07 * pop;
    ctx.fillStyle = COLOUR[side];
    shieldPath(ctx, side, p.x, p.y, apothem);
    ctx.fill();
    ctx.globalAlpha = 0.6 * pop;
    edged(ctx, COLOUR[side], 2 * k, 6 * k);
    ctx.globalAlpha = pop * blink;
    shieldPath(ctx, side, p.x, p.y, apothem, left / total);
    ctx.strokeStyle = COLOUR[side];
    ctx.lineWidth = 8 * k;
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3 * k;
    ctx.stroke();
    ctx.restore();
  }
}

// A press on a planet rings it at once. Held still, the shield closes round
// it, outside the finger. When it cannot be raised: grey, broken, and barred.
function hold(ctx, p, { time, blocked, progress }, k) {
  const refused = blocked && time >= 0.2, apothem = p.radius + SHIELD + 22;
  if (!refused || !p.shield) ring(ctx, p);
  if (time < 0.2) return; // a quick tap or the start of a drag: no more than that
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (refused && p.shield) {
    // It has one: the ring round that one breaks.
    ctx.beginPath();
    ctx.arc(p.x, p.y, rim(p), 0, TAU);
  } else shieldPath(ctx, 'blue', p.x, p.y, apothem);
  if (blocked) {
    ctx.setLineDash([12, 14]);
    edged(ctx, '#c3cad6', 5 * k, 5 * k);
    ctx.setLineDash([]);
    // The bars stand at both sides, where the finger is not.
    ctx.beginPath();
    for (const side of [-1, 1]) {
      const x = p.x + side * ((p.shield ? rim(p) : apothem * 1.155) + 24);
      ctx.moveTo(x - 10, p.y - 10); ctx.lineTo(x + 10, p.y + 10);
      ctx.moveTo(x + 10, p.y - 10); ctx.lineTo(x - 10, p.y + 10);
    }
    edged(ctx, '#fff', 6 * k, 6 * k);
  } else {
    edged(ctx, 'rgba(92,182,255,0.55)', 4 * k, 8 * k);
    shieldPath(ctx, 'blue', p.x, p.y, apothem, progress);
    ctx.strokeStyle = COLOUR.blue;
    ctx.lineWidth = 11 * k;
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5 * k;
    ctx.stroke();
  }
  ctx.restore();
}

// --- the drag ---

const BEAM = '#46b0ff';

// One line from each planet that sends, from outside its ships to where they
// will go, and never under the finger: to the ring round the target, or to
// the ring round the finger.
function aim(ctx, state, drag, t, reduced) {
  const target = drag.target === null ? null : state.planets[drag.target];
  const from = drag.sources.filter((id) => id !== drag.target).map((id) => state.planets[id]);
  const end = target ?? drag, reach = target ? Math.max(target.radius + CLEAR + 9, FINGER + 13) : FINGER + 6;
  const move = reduced ? 0 : t * 1.5;
  const lines = [];
  for (const p of from) {
    const dx = end.x - p.x, dy = end.y - p.y, d = Math.hypot(dx, dy) || 1, a = rim(p) + 2, b = d - reach - 4;
    if (b - a > 6) lines.push([p.x + (dx / d) * a, p.y + (dy / d) * a, Math.atan2(dy, dx), b - a]);
  }
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  // All the dark edges first, so that no line cuts another.
  for (const edge of [true, false]) {
    for (const [x, y, turn, long] of lines) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      beam(ctx, long, edge, move);
      ctx.restore();
    }
  }
  for (const id of drag.sources) {
    const p = state.planets[id];
    if (p === target && from.length) continue;
    ring(ctx, p);
  }
  if (!target || from.length) {
    // The target's ring is in four pieces that close in on it.
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * (TAU / 4) + move * 0.006, half = target ? 0.6 : 0.5;
      ctx.moveTo(end.x + Math.cos(a - half) * reach, end.y + Math.sin(a - half) * reach);
      ctx.arc(end.x, end.y, reach, a - half, a + half);
    }
    edged(ctx, target ? BEAM : '#bfe2ff', target ? 11 : 5, 7);
    if (target) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke(); }
  }
  ctx.restore();
}

// A line `long` to the right of (0, 0), with a head, and arrows that run along
// it. First its dark edge and glow, then the light.
function beam(ctx, long, edge, move) {
  const head = Math.min(34, long), body = long - head * 0.8, every = 40;
  const tip = () => { ctx.beginPath(); shape(ctx, [[long, 0], [long - head, -23], [long - head * 0.72, 0], [long - head, 23]]); };
  if (edge) {
    ctx.strokeStyle = 'rgba(70,176,255,0.22)';
    ctx.lineWidth = 42;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(body, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(2,5,16,0.8)';
    ctx.lineWidth = 22;
    ctx.stroke();
    tip();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 11;
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = BEAM;
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(body, 0);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let x = (move % every) - every; x < body - 12; x += every) {
    const a = Math.max(0, x);
    if (x + 24 < 14) continue;
    shape(ctx, [[a, -12], [x + 13, -12], [x + 25, 0], [x + 13, 12], [a, 12], [Math.max(a, x + 12), 0]]);
  }
  ctx.fill();
  tip();
  ctx.fill();
}

// Round a planet that sends, and from the first moment round one that is pressed.
function ring(ctx, p) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, rim(p), 0, TAU);
  edged(ctx, BEAM, 8, 6);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.stroke();
}

// The number that will fly. Over a target it is solid: let go and it goes.
function sending(ctx, state, drag, rows, n) {
  if (!n) return;
  const target = drag.target === null ? null : state.planets[drag.target], size = 44, h = 52;
  ctx.font = font(size, 800);
  const w = ctx.measureText(`+${n}`).width + 34;
  const [x, y] = sendAt(drag, target, rows, state.planets, w, h);
  plate(ctx, 'blue', x, y, w, h);
  edged(ctx, target ? '#fff' : BEAM, 4, 6);
  ctx.fillStyle = target ? '#8fd0ff' : PLATE.blue;
  ctx.fill();
  text(ctx, `+${n}`, x + w / 2, y + h / 2 + 2, { size, weight: 800, colour: target ? NIGHT : '#fff', edge: 0 });
}

// What just happened, going out.
function fading(ctx, state, { fx, taken }, t, reduced, k) {
  ctx.save();
  ctx.lineJoin = 'round';
  for (const e of fx) {
    const f = (t - e.born) / LIFE[e.type], p = state.planets[e.planet];
    if (f < 0 || f >= 1) continue;
    ctx.globalAlpha = 1 - f;
    ctx.strokeStyle = COLOUR[e.side] ?? INK;
    if (e.type === 'launch') {
      // The line they were sent along, gone from its near end on.
      const a = state.planets[e.from], b = state.planets[e.to], d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const at = (q) => [a.x + ((b.x - a.x) * q) / d, a.y + ((b.y - a.y) * q) / d];
      const near = a.radius + CLEAR, far = Math.max(near, d - b.radius - CLEAR);
      ctx.globalAlpha *= e.side === 'blue' ? 0.8 : 0.45;
      ctx.lineWidth = e.side === 'blue' ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(...at(near + (far - near) * (reduced ? 0 : ease(f))));
      ctx.lineTo(...at(far));
      ctx.stroke();
    } else if (e.type === 'click') {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, reduced ? 24 : 10 + 24 * ease(f), 0, TAU);
      ctx.stroke();
    } else if (e.type === 'shieldEnd') {
      // It breaks, and never closes again: whole and growing, it looked like a
      // new one. Lost with its planet, only pale splinters are left of it: the
      // one owner's colour there is the new owner's.
      const lost = taken[e.planet] >= e.born;
      ctx.globalAlpha *= lost ? 0.65 : 0.9;
      if (lost) ctx.strokeStyle = INK;
      ctx.lineWidth = (lost ? 2.8 : 4) * k;
      splinters(ctx, e.side, p.x, p.y, p.radius + SHIELD + 3 * k, reduced ? 0.3 : ease(f), p.id);
      ctx.stroke();
    } else if (!reduced) {
      // Taken: the new owner's ring goes out from it.
      ctx.lineWidth = 7 * (1 - f) + 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 24 + 44 * ease(f), 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// --- on the screen ---

export function screen(ctx, frame, memory, ui) {
  if (frame.screen === 'title') return title(ctx, ui);
  if (!frame.close) corners(ctx, frame.state);
  if (frame.screen === 'end') end(ctx, frame, ui);
}

const many = (n, word) => `${word}${n === 1 ? '' : 's'}`;

// The side's own mark, small: blue two rings, red a ring of teeth.
function sideMark(ctx, side, x, y, r) {
  ctx.strokeStyle = ctx.fillStyle = COLOUR[side];
  ctx.lineWidth = r * 0.27;
  ctx.beginPath();
  if (side === 'blue') {
    ctx.arc(x, y, r, 0, TAU);
    ctx.moveTo(x + r * 0.45, y);
    ctx.arc(x, y, r * 0.45, 0, TAU);
    ctx.stroke();
    return;
  }
  ctx.arc(x, y, r * 0.7, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, at = (b, q) => [x + Math.cos(b) * q * r, y + Math.sin(b) * q * r];
    shape(ctx, [at(a - 0.3, 0.75), at(a, 1.35), at(a + 0.3, 0.75)]);
  }
  ctx.fill();
}

// The top corners: each side's planets and ships, and below them its shields,
// the next one filling. A side with no shields at all (the easy rival) has none.
function corners(ctx, state) {
  for (const [side, x, dir] of [['blue', 0, 1], ['red', W, -1]]) {
    const planets = state.planets.filter((p) => p.owner === side).length;
    const ships = state.ships.reduce((n, s) => n + (s.side === side), 0);
    sideMark(ctx, side, x + dir * 30, 27, 15);
    const own = COLOUR[side], numbers = (n, word) => [[n, '#fff', 8], [many(n, word), own, 11]];
    const words = dir > 0 ? [['YOU', own, 18], ...numbers(planets, 'planet'), ['·', own, 11], ...numbers(ships, 'ship')]
      : [['RIVAL', own, 18], ...numbers(planets, 'planet').reverse(), ['·', own, 11], ...numbers(ships, 'ship').reverse()];
    let at = x + dir * 56;
    for (const [word, colour, gap] of words) {
      const number = colour === '#fff';
      text(ctx, word, at, 28, { size: number ? 34 : 29, weight: number ? 800 : 700, colour, align: dir > 0 ? 'left' : 'right' });
      at += dir * (ctx.measureText(word).width + gap);
    }
    const store = state.shields?.[side];
    if (!store || store.max === 0) continue;
    for (let i = 0; i < store.max; i++) {
      const filling = i === store.count && store.recharge > 0 ? 1 - store.recharge / state.shieldRecharge : 0;
      shieldIcon(ctx, side, x + dir * (30 + i * 41), 74, 14, i < store.count ? 1 : filling);
    }
  }
}

// One shield in hand: solid; none: hollow; the next one: rising from below.
function shieldIcon(ctx, side, x, y, size, fill) {
  ctx.save();
  ctx.lineJoin = 'round';
  shieldPath(ctx, side, x, y, size);
  ctx.fillStyle = PLATE[side];
  ctx.fill();
  if (fill > 0) {
    ctx.save();
    ctx.clip();
    const v = side === 'red' ? size * Math.SQRT2 : size;
    ctx.globalAlpha = fill < 1 ? 0.75 : 1;
    ctx.fillStyle = COLOUR[side];
    ctx.fillRect(x - size * 1.5, y + v - 2 * v * fill, size * 3, 2 * v * fill);
    ctx.restore();
  }
  ctx.globalAlpha = fill >= 1 ? 1 : 0.7;
  ctx.strokeStyle = fill >= 1 ? '#fff' : COLOUR[side];
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
}

// --- the large words ---

// Our own letters, as strokes, 1 high: [width, stroke, ...]. A stroke that
// ends where it began is closed.
const RING = [[0.14, 0], [0.54, 0], [0.68, 0.14], [0.68, 0.86], [0.54, 1], [0.14, 1], [0, 0.86], [0, 0.14], [0.14, 0]];
const LETTERS = {
  A: [0.8, [[0, 1.08], [0.4, 0.04], [0.8, 1.08]], [[0.17, 0.7], [0.63, 0.7]]],
  C: [0.64, [[0.64, 0], [0.14, 0], [0, 0.14], [0, 0.86], [0.14, 1], [0.64, 1]]],
  D: [0.68, [[0, 0], [0.5, 0], [0.68, 0.18], [0.68, 0.82], [0.5, 1], [0, 1], [0, 0]]],
  E: [0.62, [[0.62, 0], [0, 0], [0, 1], [0.62, 1]], [[0, 0.5], [0.52, 0.5]]],
  F: [0.6, [[0.62, 0], [0, 0], [0, 1.1]], [[0, 0.52], [0.5, 0.52]]],
  I: [0, [[0, -0.1], [0, 1.1]]],
  L: [0.56, [[0, -0.1], [0, 1], [0.58, 1]]],
  O: [0.68, RING],
  R: [0.66, [[0, 1.1], [0, 0], [0.52, 0], [0.66, 0.14], [0.66, 0.42], [0.52, 0.56], [0, 0.56]], [[0.36, 0.56], [0.66, 1.1]]],
  S: [0.66, [[0.66, 0], [0.13, 0], [0, 0.13], [0, 0.37], [0.13, 0.5], [0.53, 0.5], [0.66, 0.63], [0.66, 0.87], [0.53, 1], [0, 1]]],
  T: [0.76, [[-0.04, 0], [0.8, 0]], [[0.38, 0], [0.38, 1.1]]],
  V: [0.8, [[0, -0.1], [0.4, 0.98], [0.8, -0.1]]],
  W: [1.1, [[0, -0.1], [0.28, 0.96], [0.55, 0.2], [0.82, 0.96], [1.1, -0.1]]],
  Y: [0.8, [[0, -0.1], [0.4, 0.52], [0.8, -0.1]], [[0.4, 0.5], [0.4, 1.1]]],
};

// Traces a word, `h` high between the middles of its strokes, centred on x.
function letters(g, word, x, y, h) {
  const gap = 0.42, wide = [...word].reduce((sum, c) => sum + LETTERS[c][0] + gap, -gap);
  g.beginPath();
  let at = -wide / 2;
  for (const c of word) {
    const [w, ...strokes] = LETTERS[c];
    for (const s of strokes) {
      const closed = s.length > 2 && s[0].join() === s[s.length - 1].join();
      (closed ? s.slice(0, -1) : s).forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](x + (at + px) * h, y + (py - 0.5) * h));
      if (closed) g.closePath();
    }
    at += w + gap;
  }
}

const METAL = {
  blue: [[0, '#ffffff'], [0.42, '#d9f0ff'], [0.5, '#6fc0ff'], [1, '#2a7fe0']],
  red: [[0, '#ffd0a8'], [0.42, '#ff8a5c'], [0.5, '#e8402a'], [1, '#7d120e']],
  neutral: [[0, '#ffffff'], [0.42, '#d5dbe6'], [0.5, '#98a2b5'], [1, '#5c6577']],
};
const GLOW = { blue: '#2f95ff', red: '#ff3a1c', neutral: '#8b93a3' };

// A large word, leaning forward, W x 240, its middle at (W / 2, 120). `trail`,
// so many times, leaves light behind it, as engines do; `broken` cracks it in two.
function wordmark(ctx, word, tone, { h = 100, trail = 0, broken = false } = {}) {
  return sprite(ctx, `word ${word}`, W, 240, (g) => {
    const wide = h * 0.24, face = document.createElement('canvas');
    face.width = g.canvas.width; face.height = g.canvas.height;
    const f = face.getContext('2d');
    f.scale(face.width / W, face.height / 240);
    f.transform(1, 0, -0.18, 1, 0.18 * 120, 0);
    f.lineJoin = 'miter';
    f.miterLimit = 2.2;
    letters(f, word, W / 2, 120, h);
    const metal = f.createLinearGradient(0, 120 - h * 0.62, 0, 120 + h * 0.62);
    for (const stop of METAL[tone]) metal.addColorStop(...stop);
    f.lineWidth = wide;
    f.strokeStyle = metal;
    f.stroke();
    const whole = (dx = 0, dy = 0) => g.drawImage(face, dx, dy, W, 240);
    if (trail) {
      // The word itself in its light's colour, many times, ever fainter.
      const light = document.createElement('canvas');
      light.width = face.width; light.height = face.height;
      const l = light.getContext('2d');
      l.drawImage(face, 0, 0);
      l.globalCompositeOperation = 'source-in';
      l.fillStyle = GLOW[tone];
      l.fillRect(0, 0, light.width, light.height);
      for (let i = trail; i > 0; i--) { g.globalAlpha = 0.075 * (1 - i / (trail + 1)) ** 2; g.drawImage(light, -i * 4, 0, W, 240); }
    }
    g.globalAlpha = 1;
    g.shadowColor = GLOW[tone];
    g.shadowBlur = 34 * (g.canvas.width / W);
    const cut = [[0, 128], [430, 112], [540, 138], [640, 106], [750, 136], [860, 110], [W, 122]];
    for (const half of broken ? [-1, 1] : [0]) {
      g.save();
      if (half) {
        g.beginPath();
        shape(g, [...cut.map(([x, y]) => [x + half * 5, y + half * 4]), [W, 120 + half * 120], [0, 120 + half * 120]]);
        g.clip();
      }
      whole(half * 5, half * 4);
      g.restore();
    }
  });
}

// A soft dark band for words to stand on, so that the map need not be dark.
function band(ctx, y, h, tint = '3,6,15', dark = 0.62) {
  const c = sprite(ctx, `band ${tint}`, 160, 40, (g) => {
    g.translate(80, 20);
    g.scale(80, 20);
    const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [far, a] of [[0, 1], [0.6, 0.85], [1, 0]]) s.addColorStop(far, `rgba(${tint},${a})`);
    g.fillStyle = s;
    g.fillRect(-1, -1, 2, 2);
  });
  ctx.globalAlpha = dark;
  ctx.drawImage(c, W / 2 - 760, y - h / 2, 1520, h);
  ctx.globalAlpha = 1;
}

// --- buttons: where buttonAt in ../screens.js says, and as large ---

const LEVEL_LABEL = { easy: 'Easy', normal: 'Normal', hard: 'Hard' }, LEVEL_NOTE = { easy: 'Rival is slow' };
const levelRow = (y) => LEVELS.map((id, i) => [id, [W / 2 - 430 + i * 300, y, 260, 110]]);
export const BUTTONS = { title: levelRow(392), end: [['again', [W / 2 - 200, 320, 400, 100]], ...levelRow(460)] };

const AGAIN = { blue: COLOUR.blue, red: '#ff8a5a', neutral: COLOUR.blue }, PAD = 24;

function buttons(ctx, which, ui, marked, tone) {
  for (const [id, [x, y, w, h]] of BUTTONS[which]) {
    ctx.drawImage(button(ctx, id, w, h, ui.pressed === id, id === marked, tone), x - PAD, y - PAD, w + 2 * PAD, h + 2 * PAD);
  }
}

function button(ctx, id, w, h, pressed, marked, tone) {
  const level = LEVELS.indexOf(id), colour = level < 0 ? AGAIN[tone] : LEVEL_COLOUR[id];
  const pad = PAD;
  return sprite(ctx, `button ${id} ${colour} ${pressed} ${marked}`, w + 2 * pad, h + 2 * pad, (g) => {
    g.translate(pad, pad);
    const cut = (out) => {
      const n = 22, a = -out, r = w + out, b = h + out;
      g.beginPath();
      shape(g, [[a + n, a], [r, a], [r, b - n], [r - n, b], [a, b], [a, a + n]]);
    };
    if (marked) { cut(9); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); }
    cut(0);
    g.save();
    g.shadowColor = colour;
    g.shadowBlur = 14 * (g.canvas.width / (w + 2 * pad));
    g.fillStyle = NIGHT;
    g.fill();
    g.restore();
    const glass = g.createLinearGradient(0, 0, 0, h);
    for (const [far, a] of [[0, 0.95], [0.49, 0.78], [0.51, 0.66], [1, 0.88]]) {
      glass.addColorStop(far, pressed ? '#fff' : colour + Math.round(a * 255).toString(16));
    }
    g.fillStyle = glass;
    g.fill();
    cut(-1.5);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    g.stroke();
    // As many arrows as the level is hard.
    const small = LEVEL_NOTE[id];
    const label = level < 0 ? 'Play again' : LEVEL_LABEL[id];
    text(g, label, w / 2, small ? 36 : level < 0 ? h / 2 + 2 : 40, { size: 46, weight: 800, colour: NIGHT, edge: 0 });
    if (small) text(g, small, w / 2, 82, { size: 29, colour: NIGHT, edge: 0 });
    else if (level >= 0) {
      g.beginPath();
      for (let i = 0; i <= level; i++) {
        const ax = w / 2 + (i - level / 2) * 24 - 8;
        shape(g, [[ax, 71], [ax + 8, 71], [ax + 19, 82], [ax + 8, 93], [ax, 93], [ax + 11, 82]]);
      }
      g.fillStyle = NIGHT;
      g.fill();
    }
  });
}

// --- the start and the end ---

const ending = (ctx, tone) => ({
  red: () => wordmark(ctx, 'DEFEAT', 'red', { broken: true }),
  blue: () => wordmark(ctx, 'VICTORY', 'blue', { trail: 30 }),
  neutral: () => wordmark(ctx, 'DRAW', 'neutral'),
})[tone]();

// Makes every word and button of both screens, with the first start screen, so
// that none is made when a match ends. Each is really drawn, as one dot.
let madeAt = 0;
function makeAll(ctx) {
  const z = ctx.getTransform().a;
  if (z === madeAt) return;
  madeAt = z;
  const all = [];
  for (const tone in AGAIN) {
    all.push(ending(ctx, tone));
    for (const [id, [, , w, h]] of BUTTONS.end) for (const pressed of [false, true]) for (const marked of id === 'again' ? [false] : [false, true]) all.push(button(ctx, id, w, h, pressed, marked, tone));
  }
  for (const c of all) ctx.drawImage(c, 0, 0, 1, 1);
}

function title(ctx, ui) {
  makeAll(ctx);
  ctx.fillStyle = 'rgba(3,6,15,0.22)';
  ctx.fillRect(0, 0, W, H);
  band(ctx, 285, 330);
  ctx.drawImage(wordmark(ctx, 'FLEETS', 'blue', { trail: 90 }), 0, 0, W, 240);
  text(ctx, 'Take every planet from the rival.', W / 2, 217, { size: 34, colour: '#bfe2ff' });
  text(ctx, 'Drag from your planet to another: each drag sends half of its ships.', W / 2, 268, { size: 29, weight: 600 });
  text(ctx, 'Press and hold still on one of your planets to raise a shield.', W / 2, 306, { size: 29, weight: 600 });
  for (const [side, word, x] of [['blue', 'You', W / 2 - 150], ['red', 'Rival', W / 2 + 60]]) {
    sideMark(ctx, side, x, 353, 14);
    text(ctx, word, x + 26, 354, { size: 32, weight: 800, colour: COLOUR[side], align: 'left' });
  }
  buttons(ctx, 'title', ui, null);
  text(ctx, 'Press Enter for Normal.', W / 2, 545, { size: 26, weight: 600, colour: '#d5deef' });
}

// Won: the map stays light, and sparks rise. Lost: it goes dark and red, the
// word is broken, and embers fall.
function end(ctx, { state, t, reduced }, ui) {
  const { winner, reason, tick } = state.over;
  const tone = winner === 'blue' || winner === 'red' ? winner : 'neutral', lost = tone === 'red';
  ctx.fillStyle = { blue: 'rgba(6,30,66,0.28)', red: 'rgba(26,2,4,0.62)', neutral: 'rgba(8,10,16,0.45)' }[tone];
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = lost ? '#ff6a3c' : '#a8dcff';
  if (tone !== 'neutral' && !reduced) for (let i = 0; i < 46; i++) {
    const long = 260 + 340 * hash(i, 1), f = (t / long + hash(i, 2)) % 1, size = 1.5 + 3 * hash(i, 3);
    ctx.globalAlpha = 0.8 * Math.sin(f * Math.PI);
    ctx.fillRect(W * hash(i, 4) + 26 * Math.sin(f * 5 + i), H * (lost ? f : 1 - f), size, lost ? size : size * 5);
  }
  ctx.globalAlpha = 1;
  band(ctx, 215, 270, lost ? '14,1,3' : '3,10,26');
  ctx.drawImage(ending(ctx, tone), 0, 24, W, 240);
  text(ctx, tellReason(reason), W / 2, 238, { size: 32 });
  const secs = Math.round(tick / 60);
  text(ctx, `The match lasted ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}.`, W / 2, 284, { size: 29, weight: 600, colour: lost ? '#ffc9b8' : '#c9e6ff' });
  buttons(ctx, 'end', ui, ui.level, tone);
  text(ctx, 'Press Enter to play again.', W / 2, 610, { size: 26, weight: 600, colour: '#d5deef' });
}
