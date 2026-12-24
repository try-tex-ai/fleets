// Planets: size shown by radius, owner by colour AND shape.
//   blue (you):   a solid double ring
//   red (rival):  a ring with six outward spikes
//   neutral:      a thin plain grey ring

import { COLOUR, SOFT, INK, FONT } from './colours.js';
import { RULES } from '../rules/index.js';

const TAU = Math.PI * 2;

// The build rate is one pip per planet size. Keep the marks on the planet's
// face, inside its edge, so they stay clear of ships in orbit.
function drawBuildMark(ctx, p, full) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.owner === 'neutral') ctx.globalAlpha = 0.45;

  const x = -p.radius + 1;
  if (full) {
    // A solid badge with pause bars means this planet has stopped building.
    ctx.fillStyle = COLOUR[p.owner];
    ctx.strokeStyle = '#05070c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(x, -9, 10, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#05070c';
    ctx.fillRect(x + 2, -5, 2, 10);
    ctx.fillRect(x + 6, -5, 2, 10);
  } else {
    // One small, inward-pointing pip per size: 1, 2 or 3.
    ctx.fillStyle = INK;
    ctx.strokeStyle = '#05070c';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < p.size; i++) {
      const y = (i - (p.size - 1) / 2) * 7 - 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6, y + 3);
      ctx.lineTo(x, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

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

    const own = counts[p.owner][p.id];
    const full = (p.owner === 'blue' || p.owner === 'red')
      && own >= RULES.capacityPerSize * p.size;
    drawBuildMark(ctx, p, full);

    // Ship counts: the owner's big in the middle, any attackers' small below.
    let other = null, otherCount = 0;
    for (const side of ['blue', 'red', 'neutral']) {
      if (side !== p.owner && counts[side][p.id] > otherCount) [other, otherCount] = [side, counts[side][p.id]];
    }
    const big = 26;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${big}px ${FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#05070c';
    const y = other ? p.y - 14 : p.y;
    ctx.strokeText(String(own), p.x, y);
    ctx.fillStyle = INK;
    ctx.fillText(String(own), p.x, y);
    if (other) {
      ctx.font = `700 ${big}px ${FONT}`;
      const y2 = p.y + 14;
      ctx.strokeText(String(otherCount), p.x, y2);
      ctx.fillStyle = COLOUR[other];
      ctx.fillText(String(otherCount), p.x, y2);
    }
  }
}
