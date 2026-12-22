// The mender: weak in a fight, but slowly repairs nearby friendly ships.

import fighter from './fighter.js';

const REPAIR_RADIUS = 40;
const REPAIR_AMOUNT = 1;
const REPAIR_EVERY = 1;

export default {
  id: 'mender',
  name: 'Mender',
  about: 'Slowly repairs friendly ships near it; send it with a fleet for a long fight.',

  stats: { ...fighter.stats, damage: 1, cost: 5 },

  // A ring with a cross through its centre.
  draw(ctx, x, y, heading, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(4, 0);
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 4);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },

  hooks: {
    onSpawn(ship) {
      ship.data.wait = REPAIR_EVERY;
    },
    onTick(ship, api) {
      ship.data.wait -= api.dt;
      if (ship.data.wait > 1e-9) return;
      ship.data.wait += REPAIR_EVERY;
      for (const friend of api.shipsNear(ship.x, ship.y, REPAIR_RADIUS)) {
        if (friend.side === ship.side && friend !== ship) api.heal(friend, REPAIR_AMOUNT);
      }
    },
  },
};
