// The start screen and the end screen, drawn over the map.
//
// Buttons are {x, y, w, h} in game pixels, and each has an id:
//   title: 'easy', 'normal', 'hard'
//   end:   'again' (same level), then 'easy', 'normal', 'hard'
// Every word a player needs on these screens is at least 26 px tall.

import { WIDTH, HEIGHT } from '../rules/index.js';
import { COLOUR, INK, FONT, LEVEL_COLOUR } from './colours.js';
import { ownerMark } from './planets.js';

export const LEVELS = ['easy', 'normal', 'hard'];
const LEVEL_LABEL = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
// A line under a level's name, for the levels that need one.
const LEVEL_NOTE = { easy: 'Rival is slow' };

const LEVEL_W = 260;
const LEVEL_H = 110;
const LEVEL_GAP = 40;
const LEVEL_X0 = (WIDTH - (3 * LEVEL_W + 2 * LEVEL_GAP)) / 2;

// The three level buttons along one row, at height y.
function levelRects(y) {
  return LEVELS.map((id, i) => [id, { x: LEVEL_X0 + i * (LEVEL_W + LEVEL_GAP), y, w: LEVEL_W, h: LEVEL_H }]);
}

const TITLE_Y = 392;
const AGAIN = { x: WIDTH / 2 - 200, y: 320, w: 400, h: 100 };
const END_LEVELS_Y = 460;

// The buttons on the screen, as [id, rect] pairs.
function rects(screen) {
  if (screen === 'title') return levelRects(TITLE_Y);
  if (screen === 'end') return [['again', AGAIN], ...levelRects(END_LEVELS_Y)];
  return [];
}

// The id of the button under (x, y) on this screen, or null.
export function buttonAt(screen, x, y) {
  for (const [id, r] of rects(screen)) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return id;
  }
  return null;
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

// A button: filled with colour (white while pressed); `marked` adds a white ring.
// `note`, if given, is a smaller line under the label.
function button(ctx, { x, y, w, h }, label, { pressed, colour, marked, size, note }) {
  ctx.fillStyle = pressed ? '#ffffff' : colour;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  if (marked) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 18);
    ctx.stroke();
  }
  ctx.fillStyle = '#06101c';
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (note) {
    ctx.fillText(label, x + w / 2, y + h / 2 - 17);
    ctx.fillStyle = '#06101c';
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(note, x + w / 2, y + h / 2 + 27);
  } else {
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  }
}

function levelButtons(ctx, rectList, ui, marked) {
  for (const [id, r] of rectList) {
    button(ctx, r, LEVEL_LABEL[id], { pressed: ui.pressed === id, colour: LEVEL_COLOUR[id], marked: id === marked, size: 44, note: LEVEL_NOTE[id] });
  }
}

export function drawTitle(ctx, ui) {
  ctx.fillStyle = 'rgba(4,6,14,0.62)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = `800 96px ${FONT}`;
  ctx.fillText('FLEETS', WIDTH / 2, 150);
  ctx.font = `500 28px ${FONT}`;
  ctx.fillStyle = '#c4cde0';
  ctx.fillText('Take every planet from the rival.', WIDTH / 2, 240);
  ctx.font = `600 26px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.fillText('Drag from your planet to another: each drag sends half of its ships.', WIDTH / 2, 288);
  ctx.fillText('Press and hold still on one of your planets to raise a shield.', WIDTH / 2, 320);
  ownerMark(ctx, 'blue', WIDTH / 2 - 150, 356, 11);
  ownerMark(ctx, 'red', WIDTH / 2 + 60, 356, 11);
  ctx.font = `700 26px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOUR.blue;
  ctx.fillText('You', WIDTH / 2 - 128, 357);
  ctx.fillStyle = COLOUR.red;
  ctx.fillText('Rival', WIDTH / 2 + 82, 357);
  levelButtons(ctx, rects('title'), ui, null);
  ctx.font = `500 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c4cde0';
  ctx.fillText('Press Enter for Normal.', WIDTH / 2, 550);
}

// What the player reads for each way a match ends, by the rules' own reason
// (judge and timeUp in rules/match.js). One short line, at 32 px or less.
const REASON = {
  'blue took every planet and ship of red': 'The rival lost every planet and ship.',
  'red took every planet and ship of blue': 'You lost every planet and ship.',
  'both sides were wiped out at once': 'You and the rival wiped each other out.',
  'time ran out and blue held more planets': 'Time ran out, and you held more planets.',
  'time ran out and red held more planets': 'Time ran out, and the rival held more planets.',
  'time ran out and blue held more ships': 'Time ran out, and you had more ships.',
  'time ran out and red held more ships': 'Time ran out, and the rival had more ships.',
  'time ran out with both sides even': 'Time ran out with you and the rival level.',
};

export function tellReason(reason) {
  return REASON[reason] ?? 'The match is over.';
}

// The end screen; ui.level is the level just played, and is marked.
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
  ctx.fillText(lost ? 'DEFEAT' : won ? 'VICTORY' : 'DRAW', WIDTH / 2, 170);
  if (lost) {
    // A crack through the word.
    ctx.strokeStyle = 'rgba(40,0,4,0.95)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2 - 250, 155);
    ctx.lineTo(WIDTH / 2 - 60, 180);
    ctx.lineTo(WIDTH / 2 + 30, 158);
    ctx.lineTo(WIDTH / 2 + 250, 188);
    ctx.stroke();
  }
  ctx.font = `500 28px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.fillText(tellReason(over.reason), WIDTH / 2, 245);
  const secs = Math.round(over.tick / 60);
  ctx.font = `500 26px ${FONT}`;
  ctx.fillStyle = '#aab3c6';
  ctx.fillText(`The match lasted ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}.`, WIDTH / 2, 290);
  const [, again] = rects('end')[0];
  button(ctx, again, 'Play again', { pressed: ui.pressed === 'again', colour: lost ? '#ff8a5a' : COLOUR.blue, marked: false, size: 40 });
  levelButtons(ctx, rects('end').slice(1), ui, ui.level);
  ctx.font = `500 26px ${FONT}`;
  ctx.fillStyle = '#c4cde0';
  ctx.fillText('Press Enter to play again.', WIDTH / 2, 610);
}
