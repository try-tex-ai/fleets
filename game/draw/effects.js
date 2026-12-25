// Short-lived pictures of what just happened, made from step()'s events:
// shots, deaths (a burst), captures (a flash and a ring), launches (a
// fading line), shields ending (the mark swells and fades). Ages count in ticks, not the clock, so step mode draws the
// same picture every time.

import { COLOUR, INK } from './colours.js';
import { shieldPath, SHIELD_GAP } from './shields.js';

const LIFE = { shot: 7, died: 26, captured: 70, launch: 30, click: 12, shieldEnd: 24 };
const MAX = 800;
const TAU = Math.PI * 2;

// reduced(): whether less motion is asked for, so that nothing flashes white.
export function createEffects({ reduced = () => false } = {}) {
  let list = [];
  let now = 0;
  return {
    get now() {
      return now;
    },
    tick() {
      now++;
      if (list.length && now - list[0].born > 80) list = list.filter((e) => now - e.born < LIFE[e.type]);
    },
    add(events, state) {
      for (const e of events) {
        if (e.type === 'shot') push({ type: 'shot', side: e.side, x: e.x, y: e.y, tx: e.tx, ty: e.ty, seed: 0 });
        else if (e.type === 'died') push({ type: 'died', side: e.side, x: e.x, y: e.y, tx: 0, ty: 0, seed: e.ship });
        else if (e.type === 'captured') {
          const p = state.planets[e.planet];
          push({ type: 'captured', side: e.to, x: p.x, y: p.y, tx: p.radius, ty: 0, seed: 0 });
        } else if (e.type === 'launch') {
          const a = state.planets[e.from], b = state.planets[e.to];
          push({ type: 'launch', side: e.side, x: a.x, y: a.y, tx: b.x, ty: b.y, seed: 0 });
        } else if (e.type === 'shieldEnd') {
          const p = state.planets[e.planet];
          push({ type: 'shieldEnd', side: e.side, x: p.x, y: p.y, tx: p.radius, ty: 0, seed: 0 });
        }
      }
    },
    click(x, y) {
      push({ type: 'click', side: 'neutral', x, y, tx: 0, ty: 0, seed: 0 });
    },
    clear() {
      list = [];
    },
    // Under the ships: launch lines and capture flashes.
    drawUnder(ctx) {
      for (const e of list) {
        const age = now - e.born;
        if (age >= LIFE[e.type] || age < 0) continue;
        const f = age / LIFE[e.type];
        if (e.type === 'launch') {
          ctx.strokeStyle = COLOUR[e.side];
          ctx.globalAlpha = (1 - f) * 0.5;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.tx, e.ty);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (e.type === 'captured') {
          // The planet flashes white, then a ring of the new owner's colour spreads.
          if (age < 16 && !reduced()) {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.8 * (1 - age / 16);
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.tx + 2, 0, TAU);
            ctx.fill();
          }
          ctx.strokeStyle = COLOUR[e.side];
          ctx.globalAlpha = 1 - f;
          for (let k = 0; k < 2; k++) {
            ctx.lineWidth = 5 - 3 * f;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.tx + 6 + (60 - k * 22) * Math.sqrt(f), 0, TAU);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
    },
    // Over the ships: shots, bursts and clicks.
    drawOver(ctx) {
      ctx.lineWidth = 1.5;
      for (const e of list) {
        const age = now - e.born;
        if (age >= LIFE[e.type] || age < 0) continue;
        const f = age / LIFE[e.type];
        if (e.type === 'shot') {
          ctx.strokeStyle = COLOUR[e.side];
          ctx.globalAlpha = 1 - f;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.tx, e.ty);
          ctx.stroke();
        } else if (e.type === 'died') {
          if (age < 5 && !reduced()) {
            ctx.fillStyle = '#fff6d8';
            ctx.globalAlpha = 1 - age / 5;
            ctx.beginPath();
            ctx.arc(e.x, e.y, 3 + age * 1.5, 0, TAU);
            ctx.fill();
          }
          ctx.strokeStyle = COLOUR[e.side];
          ctx.globalAlpha = 1 - f;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          const spin = (e.seed * 2.39996) % TAU;
          for (let k = 0; k < 7; k++) {
            const a = spin + (k / 7) * TAU;
            const c = Math.cos(a), s = Math.sin(a);
            const r0 = 2 + 10 * f, r1 = 5 + 16 * f;
            ctx.moveTo(e.x + c * r0, e.y + s * r0);
            ctx.lineTo(e.x + c * r1, e.y + s * r1);
          }
          ctx.stroke();
        } else if (e.type === 'click') {
          ctx.strokeStyle = INK;
          ctx.globalAlpha = 0.7 * (1 - f);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 6 + 14 * f, 0, TAU);
          ctx.stroke();
        } else if (e.type === 'shieldEnd') {
          ctx.strokeStyle = COLOUR[e.side];
          ctx.globalAlpha = 1 - f;
          ctx.lineWidth = 4 * (1 - f) + 1;
          shieldPath(ctx, e.side, e.x, e.y, e.tx + SHIELD_GAP + 26 * Math.sqrt(f));
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    },
  };

  function push(e) {
    e.born = now;
    list.push(e);
    if (list.length > MAX) list.splice(0, list.length - MAX);
  }
}
