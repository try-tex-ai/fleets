// The marks: all that has to be read, over the light of the battle. Counts,
// owners, shields and their time, the hold that raises one, build marks and
// FULL, the drag, the top corners, the words of the start and end screens.
// Everything about them is in this file: see index.js for what it is given
// and when it draws. It draws in 2D, on a canvas with every dot the screen has.
//
// Some of it is still the simple look's own, brought in below. That look
// stays as it is, so to change one here, write it anew in this file.
// (game/draw/screens.js also says where the buttons are: buttonAt.)
//
// What a player needs is at least 26 px tall on the 1280x720 map.

import { RULES } from '../../rules/index.js';
import { COLOUR, INK, DARK, FONT } from '../colours.js';
import { createEffects } from '../effects.js';
import { drawAim, drawHud } from '../view.js';
import { drawShields } from '../shields.js';
import { drawTitle, drawEnd } from '../screens.js';

const TAU = Math.PI * 2, W = 1280;
const SHOWN = ['launch', 'shieldEnd']; // the events that leave a mark for a while

// --- what is remembered from tick to tick: plain data, no screen ---

// taken[planet]: the tick it changed hands. fx: marks that fade.
export const remember = () => ({ taken: {}, fx: createEffects() });

export function follow(memory, state, events, t) {
  memory.fx.add(events.filter((e) => SHOWN.includes(e.type)), state);
  memory.fx.tick();
  for (const e of events) if (e.type === 'captured') memory.taken[e.planet] = t;
}

// A click on nothing.
export const click = (memory, x, y) => memory.fx.click(x, y);

// --- on the map ---

export function map(ctx, { state, t, view, screen, reduced }, memory, ui) {
  // Close to, a mark grows less than the map does, and leaves it in view.
  const k = (view[2] / W) ** 0.7, counts = count(state);
  for (const p of state.planets) owner(ctx, p, t - (memory.taken[p.id] ?? -999), k);
  if (screen !== 'play') return;
  memory.fx.drawUnder(ctx);
  drawShields(ctx, state, !reduced);
  drawAim(ctx, state, ui, counts, 38); // its number clears the badge
  for (const p of state.planets) {
    building(ctx, p, counts, state.buildRate?.[p.owner] ?? 1, k);
    badges(ctx, p, counts, k);
  }
  memory.fx.drawOver(ctx);
}

// counts[side][planet]: ships that orbit it.
function count(state) {
  const counts = { blue: [], neutral: [], red: [] };
  for (const side in counts) counts[side] = state.planets.map(() => 0);
  for (const s of state.ships) if (s.planet !== null) counts[s.side][s.planet]++;
  return counts;
}

// Whose it is, by colour and by shape: blue two smooth rings, red one ring
// of teeth, neutral a ring of dots. As much of it is bright as the planet has
// strength left. After it changes hands the new one closes round it.
function owner(ctx, p, since, k) {
  const { x, y, radius: r } = p, top = -Math.PI / 2;
  const grown = Math.min(1, since / 60), part = Math.max(0, Math.min(1, p.strength / p.maxStrength));
  const ring = (end) => {
    ctx.beginPath();
    if (p.owner === 'blue') {
      ctx.lineWidth = 2.4 * k;
      ctx.arc(x, y, r + 3.5 * k, top, top + end * TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.lineWidth = 1.2 * k;
      ctx.arc(x, y, r + 7 * k, top, top + end * TAU);
      ctx.stroke();
    } else {
      const teeth = Math.floor(r * 0.42), step = TAU / teeth;
      ctx.lineWidth = 2.4 * k;
      ctx.arc(x, y, r + 3 * k, top, top + end * TAU);
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < teeth && (i + 0.5) / teeth <= end; i++) {
        const a = top + (i + 0.5) * step, spot = (b, q) => [x + Math.cos(b) * q, y + Math.sin(b) * q];
        ctx.moveTo(...spot(a - step * 0.27, r + 3 * k));
        ctx.lineTo(...spot(a, r + 11 * k));
        ctx.lineTo(...spot(a + step * 0.27, r + 3 * k));
      }
      ctx.fill();
    }
  };
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = COLOUR[p.owner];
  if (p.owner === 'neutral') {
    const dots = Math.floor(r * 0.55);
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * TAU, cx = x + Math.cos(a) * (r + 4 * k), cy = y + Math.sin(a) * (r + 4 * k);
      ctx.moveTo(cx + 1.2 * k, cy);
      ctx.arc(cx, cy, 1.2 * k, 0, TAU);
    }
    ctx.fill();
  } else {
    ctx.globalAlpha = 0.25;
    ring(grown);
    ctx.globalAlpha = 1;
    if (part > 0) ring(grown * part);
  }
  ctx.restore();
}

// How many ships are there, on a badge at the planet's upper edge, one for
// each side that is there: blue on the left with round ends, red on the
// right with pointed ones, neutral square.
function badges(ctx, p, counts, k) {
  const sides = Object.keys(counts).filter((side) => side === p.owner || counts[side][p.id] > 0);
  const h = 34 * k, gap = 5 * k, y = p.y - p.radius - 14 * k;
  ctx.font = `700 ${28 * k}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const wide = sides.map((side) => Math.max(h * 1.3, ctx.measureText(counts[side][p.id]).width + 26 * k));
  let x = p.x - (wide.reduce((a, b) => a + b) + gap * (sides.length - 1)) / 2;
  sides.forEach((side, i) => {
    const w = wide[i];
    plate(ctx, side, x, y - h / 2, w, h);
    ctx.fillStyle = 'rgba(5,8,16,0.9)';
    ctx.fill();
    ctx.strokeStyle = COLOUR[side];
    ctx.lineWidth = 2.6 * k;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(counts[side][p.id], x + w / 2, y + 1.5 * k);
    x += w + gap;
  });
}

function plate(ctx, side, x, y, w, h) {
  ctx.beginPath();
  if (side === 'red') {
    const n = h * 0.32;
    ctx.moveTo(x, y + h / 2);
    for (const [px, py] of [[x + n, y], [x + w - n, y], [x + w, y + h / 2], [x + w - n, y + h], [x + n, y + h]]) ctx.lineTo(px, py);
    ctx.closePath();
  } else rounded(ctx, x, y, w, h, side === 'blue' ? h / 2 : h * 0.12);
}

function rounded(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// How fast it builds, below the ships that circle it: one, two or three
// pips, each filled from the bottom up as far as its owner's `rate` (the easy
// rival builds slower). A planet with all the ships it can hold says FULL.
function building(ctx, p, counts, rate, k) {
  const full = p.owner !== 'neutral' && counts[p.owner][p.id] >= RULES.capacityPerSize * p.size;
  const pip = 15 * k, gap = 5 * k, h = (full ? 32 : 23) * k;
  const y = p.y + p.radius + RULES.laneMin + RULES.laneSpread + 7 + h / 2;
  ctx.save();
  ctx.font = `800 ${26 * k}px ${FONT}`;
  const w = full ? ctx.measureText('FULL').width + 22 * k : p.size * pip + (p.size - 1) * gap + 10 * k;
  ctx.beginPath();
  rounded(ctx, p.x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = full ? COLOUR[p.owner] : 'rgba(5,8,16,0.85)';
  ctx.fill();
  ctx.strokeStyle = full ? INK : COLOUR[p.owner];
  ctx.lineWidth = 2 * k;
  ctx.stroke();
  if (full) {
    ctx.fillStyle = DARK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FULL', p.x, y + 1.5 * k);
  } else for (let i = 0; i < p.size; i++) {
    const x = p.x - w / 2 + 5 * k + pip / 2 + i * (pip + gap), q = pip / 2 - k;
    ctx.beginPath();
    ctx.arc(x, y, q, 0, TAU);
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();
    // The part of the disc below the line `rate` of the way up.
    const a = Math.asin(Math.max(-1, Math.min(1, 1 - 2 * rate)));
    ctx.beginPath();
    ctx.arc(x, y, q, a, Math.PI - a);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  ctx.restore();
}

// --- on the screen ---

export function screen(ctx, frame, memory, ui) {
  const { state, close } = frame;
  if (frame.screen === 'title') return drawTitle(ctx, ui);
  if (!close) {
    // The corners go dark, so that fire behind the words does not hide them.
    for (const x of [0, W]) {
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [far, dark] of [[0, 0.8], [0.6, 0.6], [1, 0]]) shade.addColorStop(far, `rgba(3,5,10,${dark})`);
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(560, 125);
      ctx.fillStyle = shade;
      ctx.fillRect(-1, 0, 2, 1);
      ctx.restore();
    }
    drawHud(ctx, state);
  }
  if (frame.screen === 'end') drawEnd(ctx, state, ui);
}
