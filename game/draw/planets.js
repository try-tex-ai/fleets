// Planets: size shown by radius, owner by colour AND shape.
//   blue (you):   a solid double ring
//   red (rival):  a ring with six outward spikes
//   neutral:      a thin plain grey ring

import { COLOUR, SOFT, INK, DARK, FONT } from './colours.js';
import { RULES } from '../rules/index.js';

const TAU = Math.PI * 2;

// Build speed: a small tag below the planet, outside its counts and its
// ships. While it builds, the tag holds one bright pip per size (1, 2 or
// 3), so bigger planets show more. A side that builds slower than normal
// (state.buildRate, the easy rival) has each pip only that part filled,
// from the bottom up, the rest left dark. Once full, the tag turns solid and
// says FULL: the planet has stopped building.
const PIP = 11, PIP_GAP = 4, TAG_H = 18;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// rate: the part of the normal build speed the planet's owner builds at.
function drawBuildMark(ctx, p, full, rate) {
  // Centred below the orbit lanes (RULES.laneMin + laneSpread, plus half a
  // ship), so ships in orbit never cover it.
  const cy = p.y + p.radius + RULES.laneMin + RULES.laneSpread + 7 + 1 + TAG_H / 2;
  ctx.save();
  ctx.lineJoin = 'round';
  if (full) {
    ctx.font = `800 14px ${FONT}`;
    const w = Math.ceil(ctx.measureText('FULL').width) + 14;
    roundRect(ctx, p.x - w / 2, cy - TAG_H / 2, w, TAG_H, TAG_H / 2);
    ctx.fillStyle = COLOUR[p.owner];
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = DARK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FULL', p.x, cy + 1);
  } else {
    const w = p.size * PIP + (p.size - 1) * PIP_GAP + 8;
    roundRect(ctx, p.x - w / 2, cy - TAG_H / 2, w, TAG_H, TAG_H / 2);
    ctx.fillStyle = DARK;
    ctx.fill();
    ctx.strokeStyle = COLOUR[p.owner];
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.strokeStyle = COLOUR[p.owner];
    ctx.lineWidth = 1.5;
    for (let i = 0; i < p.size; i++) {
      const x = p.x - w / 2 + 4 + PIP / 2 + i * (PIP + PIP_GAP);
      ctx.beginPath();
      ctx.arc(x, cy, PIP / 2 - 0.75, 0, TAU);
      if (rate < 1) {
        // Only the bottom `rate` of the pip is bright.
        ctx.save();
        ctx.clip();
        ctx.fillStyle = DARK;
        ctx.fillRect(x - PIP / 2, cy - PIP / 2, PIP, PIP);
        ctx.fillStyle = INK;
        ctx.fillRect(x - PIP / 2, cy + PIP / 2 - PIP * rate, PIP, PIP * rate);
        ctx.restore();
      } else ctx.fill();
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
    drawBuildMark(ctx, p, full, state.buildRate?.[p.owner] ?? 1);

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
    ctx.strokeStyle = DARK;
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
