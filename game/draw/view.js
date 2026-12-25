// The simple look: draws one frame of the match in 2D, on a 1280x720 canvas
// scaled to fit. picture.js says when. gl/marks.js uses drawAim and drawHud too.
//
//   const view = createView(canvas);
//   view.resize();                 // after the window changes size
//   view.draw(state, fx, ui, part);  // ui: see main.js. part: [x, y, width]
//                                    // of the map to fill it with, or null

import { WIDTH, HEIGHT } from '../rules/index.js';
import { COLOUR, INK, SPACE, FONT } from './colours.js';
import { drawPlanets, ownerMark } from './planets.js';
import { drawShips } from './ships.js';
import { drawTitle, drawEnd } from './screens.js';
import { drawShields, shieldIcon, shieldPath, SHIELD_GAP } from './shields.js';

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

  function count(state) {
    const n = state.planets.length;
    for (const side of ['blue', 'red', 'neutral']) {
      const c = counts[side];
      c.length = n;
      c.fill(0);
    }
    for (const s of state.ships) if (s.planet !== null) counts[s.side][s.planet]++;
  }

  function draw(state, fx, ui, part = null) {
    if (part) {
      const [x, y, width] = part, k = canvas.width / width;
      ctx.setTransform(k, 0, 0, k, -x * k, -y * k);
    } else ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(stars, 0, 0, WIDTH, HEIGHT);
    count(state);
    fx.drawUnder(ctx);
    drawPlanets(ctx, state, counts);
    drawShields(ctx, state);
    if (ui.screen === 'play') drawAim(ctx, state, ui, counts);
    drawShips(ctx, state.ships);
    fx.drawOver(ctx);
    if (part) return;
    if (ui.screen !== 'title') drawHud(ctx, state);
    if (ui.screen === 'title') drawTitle(ctx, ui);
    else if (ui.screen === 'end') drawEnd(ctx, state, ui);
  }

  return { resize, draw, ctx };
}

// The drag: rings round the planets it sends from, lines to the pointer,
// and the number that will fly when the target is under the pointer, `above`
// the target's edge.
export function drawAim(ctx, state, ui, counts, above = 16) {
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
  if (drag.hold) drawHold(ctx, state, drag.hold);
  if (target) {
    const sendsTo = drag.sources.some((id) => id !== target.id);
    ctx.strokeStyle = sendsTo ? COLOUR.blue : INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.radius + 13, 0, TAU);
    ctx.stroke();
    if (sendsTo && sending > 0) {
      ctx.font = `700 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#05070c';
      const label = `+${sending}`;
      ctx.strokeText(label, target.x, target.y - target.radius - above);
      ctx.fillStyle = COLOUR.blue;
      ctx.fillText(label, target.x, target.y - target.radius - above);
    }
  }
}

// Holding still on a planet: the shield's shape fills in where it will
// stand. When it cannot be raised, a grey broken outline instead.
function drawHold(ctx, state, hold) {
  if (hold.time < 0.2) return; // a quick tap or the start of a drag shows nothing
  const p = state.planets[hold.planet];
  const apothem = p.radius + SHIELD_GAP;
  ctx.save();
  ctx.lineJoin = 'round';
  if (hold.blocked) {
    ctx.strokeStyle = COLOUR.neutral;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 8]);
    shieldPath(ctx, 'blue', p.x, p.y, apothem);
    ctx.stroke();
  } else {
    ctx.strokeStyle = COLOUR.blue;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    shieldPath(ctx, 'blue', p.x, p.y, apothem);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    shieldPath(ctx, 'blue', p.x, p.y, apothem, hold.progress);
    ctx.stroke();
  }
  ctx.restore();
}

// The top corners: each side's planets and ships, and below them its
// shields as three icons, the next one filling up. A side with no shields
// at all (the easy rival) shows none. Text is 26 px, readable at half size.
const HUD_FONT = 26;

export function drawHud(ctx, state) {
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
  ctx.font = `700 ${HUD_FONT}px ${FONT}`;
  ctx.lineJoin = 'round';
  ownerMark(ctx, 'blue', 32, 32, 13);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOUR.blue;
  ctx.fillText(`YOU  ${many(bp, 'planet')} · ${many(bs, 'ship')}`, 58, 34);
  ownerMark(ctx, 'red', WIDTH - 32, 32, 13);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOUR.red;
  ctx.fillText(`${many(rs, 'ship')} · ${many(rp, 'planet')}  RIVAL`, WIDTH - 58, 34);
  hudShields(ctx, state, 'blue', 32, 1);
  hudShields(ctx, state, 'red', WIDTH - 32, -1);
}

// A side's shields, from x outwards (dir 1 rightwards, -1 leftwards).
function hudShields(ctx, state, side, x, dir) {
  const store = state.shields?.[side];
  if (!store || store.max === 0) return;
  const y = 80, size = 12, gap = 36;
  for (let i = 0; i < store.max; i++) {
    let fill = i < store.count ? 1 : 0;
    if (i === store.count && store.recharge > 0) fill = 1 - store.recharge / state.shieldRecharge;
    shieldIcon(ctx, side, x + dir * i * gap, y, size, fill);
  }
  ctx.textAlign = dir > 0 ? 'left' : 'right';
  ctx.fillStyle = COLOUR[side];
  ctx.fillText('shields', x + dir * (store.max * gap - 6), y + 1);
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
