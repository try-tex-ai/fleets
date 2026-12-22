// The mender: weak in a fight, but it slowly repairs the friendly ships near
// it. Send it with a big fleet that will be in a long fight.

import fighter from './fighter.js';

const REPAIR_RADIUS = 40; // pixels
const REPAIR_PER_SECOND = 2; // hit points a second, to each friend in range

export default {
  id: 'mender',
  name: 'Mender',
  about: 'Slowly repairs the friendly ships near it; send it with a fleet for a long fight.',

  stats: { ...fighter.stats, damage: 1 },

  // A hollow ring with a cross inside it.
  draw(ctx, x, y, heading, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(3, 0);
    ctx.moveTo(0, -3);
    ctx.lineTo(0, 3);
    ctx.stroke();
    ctx.restore();
  },

  hooks: {
    onTick(ship, api) {
      const amount = REPAIR_PER_SECOND * api.dt;
      for (const friend of api.shipsNear(ship.x, ship.y, REPAIR_RADIUS)) {
        if (friend !== ship && friend.side === ship.side) api.heal(friend, amount);
      }
    },
  },
};
