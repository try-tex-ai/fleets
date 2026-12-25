# Adding a kind of ship

How to add one kind of ship to Fleets. Read it all once; it is short. The
same facts, in brief, are in the comment at the top of `game/ships/index.js`.

## The rules of the house

- **One file and one line.** Write `game/ships/<id>.js` and add one line to
  `game/ships/index.js`. You may add one test, `test/<id>.test.js`. Change
  nothing else: no other ship, no rules, no drawing code, no map, no test
  someone else wrote.
- **`<id>`** is lowercase letters and digits (`mender`, `lancer2`), and is the
  same word for the id, the file name and the export.
- **Name it for what it does**: Mender, Raider, Shield. No name from another
  game, film or book, and do not copy or imitate another game's ships or
  numbers.
- **The same seed plays the same match.** In the ship file: no
  `Math.random` (use `api.random()`), no clock (`Date`, `performance.now`,
  `setTimeout`...; count time with `api.dt`), no `document` or `window`.
  Keep what the ship remembers in `ship.data`, as plain numbers, strings
  and booleans.
- **Plain JavaScript, drawn in code.** No library, no images, sound, fonts
  or text. The only `import` allowed is another ship in `game/ships/`, as
  `import fighter from './fighter.js';`.

`npm test` checks all of this and says what to fix.

## The ship file

It default-exports one object with exactly these fields:

| field | what |
| --- | --- |
| `id` | the id, as above |
| `name` | for people, says what it does: `'Mender'` |
| `about` | one sentence: its ability and when to send it |
| `stats` | the seven numbers below, all required, no others |
| `draw` | `draw(ctx, x, y, heading, colour)`, below |
| `hooks` | optional object of the hooks below |

Other numbers the ability needs (a radius, a timer) are constants at the
top of the file, not stats.

### Stats

| stat | meaning | allowed | fighter |
| --- | --- | --- | --- |
| `speed` | pixels a second in flight | 10 to 300 | 50 |
| `health` | hit points | above 0, up to 10000 | 10 |
| `damage` | hit points taken from the target per shot | 0 to 10000 | 2 |
| `reload` | seconds between shots | above 0, up to 600 | 1 |
| `range` | pixels it can shoot | 10 to 200 | 50 |
| `cost` | production points to build one; a planet of size s makes s a second | above 0, up to 1000 | 12 |
| `capture` | planet strength it wears down a second while besieging | 0 to 1000 | 1 |

The fighter (`game/ships/fighter.js`) is the plain ship everything is
measured against. To start from its numbers:
`stats: { ...fighter.stats, speed: 90 }`.

A ship shoots the nearest enemy in range by itself; the player only
chooses where ships fly. A planet's strength is 10 per size.

### draw(ctx, x, y, heading, colour)

This is how the ship looks in the simple look (`?look=simple`, and wherever
WebGL2 is missing or fails). The battle itself draws every ship with the hulls
in `game/draw/gl/battle.js`; see "How the battle is drawn", below.

Draw the ship on the canvas `ctx`, centred on `(x, y)`, nose pointing at
`heading` (radians, 0 = right, y grows downward), about 12 pixels across,
filled with `colour`. Draw only the ship's own shape: the screen adds what
tells the sides apart. Call `ctx.save()` first and `ctx.restore()` last.
Give each kind a shape of its own, so kinds differ by more than colour.
It must fill or stroke something. No text, no images.

### Hooks

Each is optional and is called as `hook(ship, ..., api)`:

| hook | called when | return |
| --- | --- | --- |
| `onSpawn(ship, api)` | just built, or placed at the start | nothing |
| `onTick(ship, api)` | every tick (1/60 s), before it moves | nothing |
| `onFire(ship, target, damage, api)` | it shoots `target` for `damage` | a number to deal instead, or nothing to keep it |
| `onDamaged(ship, amount, source, api)` | it is about to lose `amount`; `source` is a ship or null. A shield on the planet it orbits then halves what it returns | a number to take instead, or nothing to keep it |
| `onArrive(ship, planet, api)` | it reached the planet it was sent to | nothing |
| `onDeath(ship, api)` | its health reached 0; it is removed after | nothing |

`ship` is the ship's own record: `{id, kind, side, x, y, heading, hp,
planet, dest, hidden, data, ...}`. `side` is `'blue'`, `'red'` or
`'neutral'`; `planet` is the id of the planet it orbits, or null in flight;
`dest` is where it flies. Read these; change only `hp` (better through
`api.heal`/`api.damage`), `hidden` and `data`. `ship.hidden = true` means
enemies will not aim at it. A planet record is `{id, x, y, size, radius,
owner, build, strength, maxStrength, ...}`.

`api` is how a hook acts on the match:

| api | does |
| --- | --- |
| `api.dt` | seconds in one tick (1/60) |
| `api.tick` | the tick number |
| `api.random()` | a number in [0, 1) from the match's seed |
| `api.stats(ship)` | the stats of that ship's kind |
| `api.shipsNear(x, y, radius)` | living ships within radius, itself included, of every side |
| `api.damage(target, amount, source)` | hurts target (its `onDamaged` runs); returns what it took |
| `api.heal(target, amount)` | heals, up to its kind's health |
| `api.slow(target, factor, seconds)` | multiplies its speed by factor (0..1) for that long |
| `api.planet(id)` | a planet record |
| `api.emit(event)` | an event for the screen, `{type: 'yours', ...}` |

`api.shipsNear` returns enemies and friends alike: check `other.side`.
Neutral ships are not your enemies unless they orbit with you; use
`other.side !== ship.side && other.side !== 'neutral'` for "enemy" unless
you mean otherwise.

## A worked example: the Mender

A ship that is weaker in a fight but repairs the friends near it once a
second. This ship is not in the game; it only shows the way.

`game/ships/mender.js`:

```js
// The mender: weak in a fight, but every second it repairs the friendly
// ships near it. Send it with a large fleet that will take a long fight.

import fighter from './fighter.js';

const REPAIR_RADIUS = 40; // pixels
const REPAIR_AMOUNT = 1; // hit points per friend per repair
const REPAIR_EVERY = 1; // seconds

export default {
  id: 'mender',
  name: 'Mender',
  about: 'Repairs friendly ships near it every second; send it with a big fleet.',

  stats: { ...fighter.stats, damage: 1, cost: 14 },

  // A ring with a cross through it.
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
      if (ship.data.wait > 0) return;
      ship.data.wait += REPAIR_EVERY;
      for (const friend of api.shipsNear(ship.x, ship.y, REPAIR_RADIUS)) {
        if (friend.side === ship.side && friend !== ship) api.heal(friend, REPAIR_AMOUNT);
      }
    },
  },
};
```

Its line, added at the end of `game/ships/index.js`:

```js
export { default as mender } from './mender.js';
```

Then `npm test`. Every ship listed gets four checks in `test/ships.test.js`
for free.

## Testing

`npm test` runs every file in `test/` with Node's own runner; it needs no
install and no network. Run it before every push. For one file:
`node --test test/mender.test.js`.

What `test/ships.test.js` checks: the first once, the other four for every ship.

1. Every file in `game/ships/` has its line in `index.js`, in exactly the
   form above, and every line has its file.
2. The definition follows the rules: fields, id, every stat present and in
   range, `draw` a function, only known hooks (`checkShip` in
   `game/rules/kinds.js`). A bad ship also stops the rules from loading,
   with the same message.
3. The file uses no `Math.random`, clock, page, images, text, or imports
   other than another ship.
4. `draw` fills or strokes, and calls `restore` once per `save`.
5. A short match with a planet building it plays the same twice from one
   seed, with no position or health that is not a number.

Then test the ability itself in `test/<id>.test.js`. The simplest way is
to call the hook with a small stand-in for `api`, holding only what the hook
uses. `test/mender.test.js`:

```js
// The mender's ability: it repairs friends near it, and no one else.
import test from 'node:test';
import assert from 'node:assert/strict';
import mender from '../game/ships/mender.js';

// A stand-in for the match: only what the mender's hooks use.
function fakeApi(ships) {
  return {
    dt: 1 / 60,
    shipsNear: (x, y, r) => ships.filter((s) => Math.hypot(s.x - x, s.y - y) <= r),
    heal: (s, amount) => { s.hp = Math.min(10, s.hp + amount); },
  };
}

test('mender repairs hurt friends near it once a second, and not enemies or far friends', () => {
  const me = { side: 'blue', x: 0, y: 0, hp: 10, data: {} };
  const near = { side: 'blue', x: 20, y: 0, hp: 4, data: {} };
  const far = { side: 'blue', x: 200, y: 0, hp: 4, data: {} };
  const enemy = { side: 'red', x: 10, y: 0, hp: 4, data: {} };
  const api = fakeApi([me, near, far, enemy]);
  mender.hooks.onSpawn(me, api);
  for (let t = 0; t < 59; t++) mender.hooks.onTick(me, api);
  assert.equal(near.hp, 4, 'no repair before a second has passed');
  for (let t = 0; t < 2; t++) mender.hooks.onTick(me, api);
  assert.equal(near.hp, 5);
  assert.equal(far.hp, 4);
  assert.equal(enemy.hp, 4);
});
```

You can also play a real match: `createMatch({seed, map})` and
`step(state, orders)` from `game/rules/index.js`, with a map whose planet
has `build: '<id>'` (see the last test in `test/ships.test.js`).

### Balance

Round 2 adds a test that plays every kind against the fighter, 30 matches
each with the same spending, and fails if one wins fewer than 25% or more
than 75%. Aim for a kind that is better at some things and worse at others,
paid for with its stats: if it wins too often, raise `cost` or lower
`health`/`damage`; if too seldom, the opposite. Change your own ship's
numbers, never the test or the fighter.

### The rest of npm test

`npm test` also runs the game's own checks, which a ship does not change:
the rules, the rival's levels against each other (`test/levels.test.js`),
and every level against three simulated people from `test/people.js`
(`test/people.test.js`: a careful player, the same player waiting two
minutes, and a slow beginner, who on easy must win). To see how people fare
against a level with more seeds, or with a level's numbers changed for one
run: `node tools/people-vs-rival.js easy 16 buildRate=0.5`.

## How the battle is drawn

`game/draw/picture.js` decides which look is on the screen. The simple look is
`game/draw/view.js`, in 2D. The other is `game/draw/gl/`, in WebGL2, with the
marks on a second canvas over it:

| file | holds |
| --- | --- |
| `marks.js` | counts, owners, shields, build marks, the drag, the corners, the words |
| `worlds.js` | planets, how one changes hands, the sky and sun, the camera |
| `battle.js` | ships and hulls, engines, trails, shots, explosions, wreckage |
| `index.js` | the order of a frame, and what each part is given |
| `finish.js` | the targets, the glow, shock waves and film |
| `dots.js` | how many dots the battle takes, and when it drops |
| `shared.js` | `hash`, the sides' lights, pieces of shader |
| `webgl.js` | programs, targets, lists of quads |

Each of the first three has its own shaders, lists and textures, so change one
without touching the others. The comment at the top of `index.js` is the whole
agreement between them. In short, a frame is: `worlds.camera`; `stage` of worlds
and battle; the pools of light; `worlds.under`; `battle.draw`; `worlds.over`;
`finish.js`; `marks.map`; `marks.screen`.

**To add an effect:** in `follow`, keep what happened as plain data with the
tick `t` it happened at. In `stage`, add quads to your lists for its age. There
too it can add light (`frame.lights.add(x, y, radius, 0, r, g, b, 0)`), a shock
wave (`frame.waves.push([x, y, radius, strength])`) or a shake of the battle
(`frame.shake[0] += pixels`). To move the camera, return `[x, y, width, height]`
from `camera` in `worlds.js`. A touch ends a zoom for good: `camera` is not asked
while a finger is down, and `frame.touches`, how many times the screen was
touched or clicked since the page opened, has grown when it is asked again. A
zoom that was going when `touches` grew is over and does not start again, so
keep the `touches` it began at in your memory and compare. Take chances from
`hash()` and time from `t`, never `Math.random()` or a clock. When
`frame.reduced` is true, draw no flash: shock waves, shake and camera are
already off.

**To warm it up:** nothing may be drawn for the first time during a match, or
that frame stalls. `rehearse` plays one busy, made-up tick through the same code
before the start screen takes a tap. An effect of an event that is in
`rehearsal()` in `index.js`, and that shows at 2, 12 or 40 ticks old, needs
nothing more. For a new event, or a planet, ship or shield that draws in a new
way, add a line there. The marks are rehearsed too, once.

**When it breaks:** a part that throws is left out of the frame and the rest is
drawn; the error is reported, and fails the pictures. A shader that does not
compile sends the page to the simple look, and is reported too.

**To watch it:**

```
node .github/eyes/see.mjs chain --out /tmp/look                  # add --reduced, or --query look=simple
node .github/eyes/see.mjs --touch --out /tmp/look                # a finger plays
```

The page has at most 1600x900 dots for the battle; `--query dots=full` lifts that.
When frames keep coming late in a match it drops to fewer, and stays there until
the page is loaded again, not only for that match. That is on purpose: a slow
phone would else stutter again at each start.

## Pictures

The checks on a pull request take pictures of the scenes in `scenes.json`
(see `.github/CHECKS.md`). A scene lives in `scenes.json` and in
`game/scenes.js`, so a new ship does not appear in a picture unless your
task asks you to add a scene; then add it as the task says and never rename
or remove one. Look at the pictures with `.github/look.sh <pr number>`.

## What a reviewer sends back

- Any change to `.github/`, `BRIEF.md` or `swarm/`.
- A test removed, skipped or weakened, or a scene removed or renamed.
- Changes to files other than your ship, its line, and its test.
- A name from another game, film or book, or art copied from anywhere.
- `Math.random`, the clock, or state kept outside `ship.data`.
- A ship that wins under 25% or over 75% against the fighter.
