// The fighter: the plain ship. No special ability; every other kind is
// measured against it. See game/ships/index.js for what each field means.

export default {
  id: 'fighter',
  name: 'Fighter',
  about: 'The plain all-round ship, with no special ability.',

  stats: {
    speed: 50,
    health: 10,
    damage: 2,
    reload: 1,
    range: 50,
    cost: 12,
    capture: 1,
  },

  // A dart: pointed nose, notched tail.
  draw(ctx, x, y, heading, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.restore();
  },

  hooks: {},
};
