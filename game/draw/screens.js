// The start screen and the end screen, drawn over the map.

import { WIDTH, HEIGHT } from '../rules/index.js';
import { COLOUR, INK, FONT } from './colours.js';
import { ownerMark } from './planets.js';

// The one button on each screen: {x, y, w, h}.
export const BUTTON = { x: WIDTH / 2 - 110, y: 430, w: 220, h: 60 };

export function inButton(x, y) {
  return x >= BUTTON.x && x <= BUTTON.x + BUTTON.w && y >= BUTTON.y && y <= BUTTON.y + BUTTON.h;
}

function button(ctx, label, pressed, colour) {
  const { x, y, w, h } = BUTTON;
  ctx.fillStyle = pressed ? '#ffffff' : colour;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.fillStyle = '#06101c';
  ctx.font = `800 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTitle(ctx, ui) {
  ctx.fillStyle = 'rgba(4,6,14,0.62)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = `800 96px ${FONT}`;
  ctx.fillText('FLEETS', WIDTH / 2, 220);
  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = '#c4cde0';
  ctx.fillText('Take every planet from the rival.', WIDTH / 2, 300);
  ctx.fillText('Drag from your planets to any planet to send half their ships.', WIDTH / 2, 334);
  ownerMark(ctx, 'blue', WIDTH / 2 - 150, 380, 11);
  ownerMark(ctx, 'red', WIDTH / 2 + 60, 380, 11);
  ctx.font = `700 18px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOUR.blue;
  ctx.fillText('You', WIDTH / 2 - 128, 381);
  ctx.fillStyle = COLOUR.red;
  ctx.fillText('Rival', WIDTH / 2 + 82, 381);
  button(ctx, 'Play', ui.pressed, COLOUR.blue);
}

// "blue took every planet and ship of red" -> "You took every planet and ship of the rival"
export function tellReason(reason) {
  const said = String(reason).replace(/\bblue\b/g, 'you').replace(/\bred\b/g, 'the rival');
  return said.charAt(0).toUpperCase() + said.slice(1) + '.';
}

export function drawEnd(ctx, state, ui) {
  const over = state.over;
  const won = over.winner === 'blue';
  const lost = over.winner === 'red';
  // A lost match goes dark and red; a won one opens up in blue.
  ctx.fillStyle = lost ? 'rgba(40,0,4,0.72)' : won ? 'rgba(4,20,40,0.55)' : 'rgba(10,10,14,0.65)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 104px ${FONT}`;
  ctx.fillStyle = lost ? '#ff5a3a' : won ? COLOUR.blue : INK;
  ctx.fillText(lost ? 'DEFEAT' : won ? 'VICTORY' : 'DRAW', WIDTH / 2, 240);
  if (lost) {
    // A crack through the word.
    ctx.strokeStyle = 'rgba(40,0,4,0.95)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2 - 250, 225);
    ctx.lineTo(WIDTH / 2 - 60, 250);
    ctx.lineTo(WIDTH / 2 + 30, 228);
    ctx.lineTo(WIDTH / 2 + 250, 258);
    ctx.stroke();
  }
  ctx.font = `500 24px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.fillText(tellReason(over.reason), WIDTH / 2, 330);
  const secs = Math.round(over.tick / 60);
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = '#aab3c6';
  ctx.fillText(`The match lasted ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}.`, WIDTH / 2, 370);
  button(ctx, 'Play again', ui.pressed, lost ? '#ff8a5a' : COLOUR.blue);
}
