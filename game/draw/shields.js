// Shields: a bright mark round a planet whose shield is up, and the shapes
// the HUD and the effects reuse.
//
//   blue: a hexagon        red: a diamond (a square on its point)
//
// The mark sits outside the planet's ring of orbiting ships. Its bright
// outline runs out round the shape as the shield's time runs out; a dim
// copy shows the whole shape. It pops in when raised, and effects.js draws
// the fading pop when it ends. Everything comes from state.tick, so step
// mode draws the same picture every time.

import { RULES, TICK } from '../rules/index.js';
import { COLOUR, INK } from './colours.js';

const TAU = Math.PI * 2;
const SIDES = { blue: 6, red: 4 };
const POP = 12; // ticks the mark takes to settle when raised

// The gap between a planet's edge and the inside of its shield mark: just
// outside the ships in orbit (RULES.laneMin + RULES.laneSpread).
export const SHIELD_GAP = RULES.laneMin + RULES.laneSpread + 5;

// Traces the side's shield shape, its edges `apothem` from (x, y). With
// part < 1, traces only that part of the outline, starting at the top
// and running clockwise.
export function shieldPath(ctx, side, x, y, apothem, part = 1) {
  const n = SIDES[side] ?? 6;
  const v = apothem / Math.cos(Math.PI / n);
  const corner = (i) => {
    const a = -Math.PI / 2 + (i / n) * TAU;
    return [x + Math.cos(a) * v, y + Math.sin(a) * v];
  };
  ctx.beginPath();
  let [px, py] = corner(0);
  ctx.moveTo(px, py);
  let left = Math.max(0, Math.min(1, part)) * n;
  for (let i = 1; i <= n && left > 0; i++) {
    const [qx, qy] = corner(i);
    const f = Math.min(1, left);
    ctx.lineTo(px + (qx - px) * f, py + (qy - py) * f);
    left -= 1;
    [px, py] = [qx, qy];
  }
  if (part >= 1) ctx.closePath();
}

// A small shield icon for the HUD: filled when `fill` is 1, a dim outline
// when 0. In between (the next shield coming back), it fills from the
// bottom up and a bright outline runs round it clockwise from the top.
export function shieldIcon(ctx, side, x, y, size, fill) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = COLOUR[side];
  ctx.strokeStyle = COLOUR[side];
  if (fill >= 1) {
    shieldPath(ctx, side, x, y, size);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  shieldPath(ctx, side, x, y, size);
  ctx.stroke();
  if (fill > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - size * 1.5, y + size * 1.5 - size * 3 * fill, size * 3, size * 3 * fill);
    ctx.clip();
    ctx.globalAlpha = 0.45;
    shieldPath(ctx, side, x, y, size);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    shieldPath(ctx, side, x, y, size, fill);
    ctx.stroke();
  }
  ctx.restore();
}

// Every shield that is up, drawn round its planet. blinks: whether the mark
// blinks before it ends.
export function drawShields(ctx, state, blinks = true) {
  const total = Math.round(RULES.shieldSeconds / TICK);
  for (const p of state.planets) {
    const sh = p.shield;
    if (!sh) continue;
    const left = Math.max(0, sh.until - state.tick);
    const age = total - left;
    const pop = Math.min(1, age / POP);
    const apothem = p.radius + SHIELD_GAP + (1 - pop) * 14;
    // In its last three seconds the mark blinks, so its end is no surprise.
    const blink = blinks && left < 180 && Math.floor(left / 10) % 2 === 0 ? 0.55 : 1;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.globalAlpha = pop * blink;
    // A soft glowing band, then the whole shape dim, then the time left bright.
    ctx.strokeStyle = COLOUR[sh.side];
    ctx.globalAlpha = 0.18 * pop * blink;
    ctx.lineWidth = 12;
    shieldPath(ctx, sh.side, p.x, p.y, apothem);
    ctx.stroke();
    ctx.globalAlpha = 0.45 * pop * blink;
    ctx.lineWidth = 2;
    shieldPath(ctx, sh.side, p.x, p.y, apothem);
    ctx.stroke();
    ctx.globalAlpha = pop * blink;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    shieldPath(ctx, sh.side, p.x, p.y, apothem, left / total);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}
