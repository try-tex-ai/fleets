// Ships: each kind draws its own shape (game/ships/*.js) in its side's
// colour. The rival's ships also get a dark hole in the middle, so the
// sides differ in shape as well as colour. No allocation per ship.

import { SHIP_KINDS } from '../rules/index.js';
import { COLOUR, SPACE } from './colours.js';

export function drawShips(ctx, ships) {
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    SHIP_KINDS[s.kind].draw(ctx, s.x, s.y, s.heading, COLOUR[s.side]);
  }
  // One path for every rival ship's mark.
  ctx.fillStyle = SPACE;
  ctx.beginPath();
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.side === 'red') ctx.rect(s.x - 1.5, s.y - 1.5, 3, 3);
  }
  ctx.fill();
}
