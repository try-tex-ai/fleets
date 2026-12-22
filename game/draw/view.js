// Draws one frame of the match on a 1280x720 canvas, scaled to fit.
//
//   const view = createView(canvas);
//   view.resize();                 // after the window changes size
//   view.draw(state, fx, ui);      // ui: see main.js
//   view.toWorld(clientX, clientY) -> {x, y} in map pixels

import { WIDTH, HEIGHT } from '../rules/index.js';
import { COLOUR, INK, SPACE, FONT } from './colours.js';
import { drawPlanets, ownerMark } from './planets.js';
import { drawShips } from './ships.js';
import { drawTitle, drawEnd } from './screens.js';

const TAU = Math.PI * 2;

export function createView(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = makeStars();
  const counts = { blue: [], red: [], neutral: [] };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((clientX - rect.left) / rect.width) * WIDTH, y: ((clientY - rect.top) / rect.height) * HEIGHT };
  }

  function count(state) {
    const n = state.planets.length;
    for (const side of ['blue', 'red', 'neutral']) {
      const c = counts[side];
      c.length = n;
      c.fill(0);
    }
    for (const s of state.ships) if (s.planet !== null) counts[s.side][s.planet]++;
  }

  function draw(state, fx, ui) {
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(stars, 0, 0, WIDTH, HEIGHT);
    count(state);
    fx.drawUnder(ctx);
    drawPlanets(ctx, state, counts);
    if (ui.screen === 'play') drawAim(ctx, state, ui, counts);
    drawShips(ctx, state.ships);
    fx.drawOver(ctx);
    if (ui.screen !== 'title') drawHud(ctx, state);
    if (ui.screen === 'title') drawTitle(ctx, ui);
    else if (ui.screen === 'end') drawEnd(ctx, state, ui);
  }

  return { resize, draw, toWorld, ctx };
}

// The drag: rings round the planets it sends from, lines to the pointer,
// and the number that will fly when the target is under the pointer.
function drawAim(ctx, state, ui, counts) {
  const drag = ui.drag;
  if (!drag) return;
  const target = drag.target === null ? null : state.planets[drag.target];
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  let sending = 0;
  for (const id of drag.sources) {
    const p = state.planets[id];
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 9, 0, TAU);
    ctx.stroke();
    if (target && target.id === id) continue;
    const n = counts.blue[id];
    if (p.owner === 'blue' && n > 0) sending += Math.max(1, Math.floor(n * 0.5 + 1e-9));
    const tx = target ? target.x : drag.x, ty = target ? target.y : drag.y;
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  if (target) {
    const sendsTo = drag.sources.some((id) => id !== target.id);
    ctx.strokeStyle = sendsTo ? COLOUR.blue : INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.radius + 13, 0, TAU);
    ctx.stroke();
    if (sendsTo && sending > 0) {
      ctx.font = `700 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#05070c';
      const label = `+${sending}`;
      ctx.strokeText(label, target.x, target.y - target.radius - 16);
      ctx.fillStyle = COLOUR.blue;
      ctx.fillText(label, target.x, target.y - target.radius - 16);
    }
  }
}

function drawHud(ctx, state) {
  let bp = 0, rp = 0, bs = 0, rs = 0;
  for (const p of state.planets) {
    if (p.owner === 'blue') bp++;
    else if (p.owner === 'red') rp++;
  }
  for (const s of state.ships) {
    if (s.side === 'blue') bs++;
    else if (s.side === 'red') rs++;
  }
  ctx.textBaseline = 'middle';
  ctx.font = `700 15px ${FONT}`;
  ownerMark(ctx, 'blue', 28, 26, 10);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOUR.blue;
  ctx.fillText(`YOU   ${many(bp, 'planet')} · ${many(bs, 'ship')}`, 48, 27);
  ownerMark(ctx, 'red', WIDTH - 28, 26, 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOUR.red;
  ctx.fillText(`${many(rs, 'ship')} · ${many(rp, 'planet')}   RIVAL`, WIDTH - 50, 27);
}

const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// A fixed starfield, from a fixed sequence: no Math.random.
function makeStars() {
  const c = document.createElement('canvas');
  c.width = WIDTH;
  c.height = HEIGHT;
  const g = c.getContext('2d');
  g.fillStyle = SPACE;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = g.createRadialGradient(WIDTH / 2, HEIGHT / 2, 50, WIDTH / 2, HEIGHT / 2, WIDTH * 0.7);
  glow.addColorStop(0, 'rgba(40,52,90,0.35)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  let seed = 12345;
  const next = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 260; i++) {
    const x = next() * WIDTH, y = next() * HEIGHT, r = next() < 0.9 ? 0.8 : 1.4;
    g.globalAlpha = 0.25 + next() * 0.5;
    g.fillStyle = '#cfd8ff';
    g.fillRect(x, y, r, r);
  }
  return c;
}
