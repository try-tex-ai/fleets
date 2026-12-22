// Planets: size shown by radius, owner by colour AND shape.
//   blue (you):   a solid double ring
//   red (rival):  a ring with six outward spikes
//   neutral:      a thin plain grey ring

import { COLOUR, SOFT, INK, FONT } from './colours.js';

const TAU = Math.PI * 2;

// Draws the owner's mark around (x, y) at radius r. Also used for the
// little side markers in the corners of the screen.
export function ownerMark(ctx, owner, x, y, r) {
  ctx.strokeStyle = COLOUR[owner];
  ctx.fillStyle = COLOUR[owner];
  if (owner === 'blue') {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r - 5, 0, TAU);
    ctx.stroke();
  } else if (owner === 'red') {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2;
      const c = Math.cos(a), s = Math.sin(a);
      const w = 0.22;
      ctx.moveTo(x + Math.cos(a - w) * (r - 1), y + Math.sin(a - w) * (r - 1));
      ctx.lineTo(x + c * (r + 7), y + s * (r + 7));
      ctx.lineTo(x + Math.cos(a + w) * (r - 1), y + Math.sin(a + w) * (r - 1));
    }
    ctx.fill();
  } else {
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
}

// counts[side][planetId]: living ships of that side orbiting it.
export function drawPlanets(ctx, state, counts) {
  for (const p of state.planets) {
    ctx.fillStyle = '#141a28';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, TAU);
    ctx.fill();
    ctx.fillStyle = SOFT[p.owner];
    ctx.fill();
    ownerMark(ctx, p.owner, p.x, p.y, p.radius);

    // Strength, when worn down: an arc just outside, shrinking as it falls.
    if (p.strength < p.maxStrength - 1e-6) {
      const f = Math.max(0, p.strength / p.maxStrength);
      ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 4, -Math.PI / 2, -Math.PI / 2 + f * TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Ship counts: the owner's big in the middle, any attackers' small below.
    const own = counts[p.owner][p.id];
    let other = null, otherCount = 0;
    for (const side of ['blue', 'red', 'neutral']) {
      if (side !== p.owner && counts[side][p.id] > otherCount) [other, otherCount] = [side, counts[side][p.id]];
    }
    const big = 13 + 3 * p.size;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${big}px ${FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#05070c';
    const y = other ? p.y - big * 0.3 : p.y;
    ctx.strokeText(String(own), p.x, y);
    ctx.fillStyle = INK;
    ctx.fillText(String(own), p.x, y);
    if (other) {
      ctx.font = `700 ${Math.round(big * 0.7)}px ${FONT}`;
      const y2 = p.y + big * 0.55;
      ctx.strokeText(String(otherCount), p.x, y2);
      ctx.fillStyle = COLOUR[other];
      ctx.fillText(String(otherCount), p.x, y2);
    }
  }
}
