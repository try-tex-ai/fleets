// The wait between the last blow and the end screen, and what a touch means
// while the map is drawn another way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnding, END_WAIT } from '../game/input/ending.js';
import { attachDrag, HOLD_MS } from '../game/input/drag.js';
import { createMatch } from '../game/rules/index.js';

const over = { winner: 'blue' };

test('the end screen comes two seconds after the match ends, once', () => {
  const ending = createEnding();
  assert.equal(END_WAIT, 120);
  for (let i = 0; i < 500; i++) assert.equal(ending.tick(null), false, 'the match goes on');
  for (let i = 1; i < END_WAIT; i++) assert.equal(ending.tick(over), false, `tick ${i}`);
  assert.equal(ending.tick(over), true);
  assert.equal(ending.tick(over), false);
  assert.equal(ending.tap(over), false, 'a tap on the end screen is for its buttons');
});

test('a tap ends the wait, but not a match', () => {
  const ending = createEnding();
  assert.equal(ending.tap(null), false);
  ending.tick(over);
  assert.equal(ending.tap(over), true);
  assert.equal(ending.tick(over), false);
  ending.clear();
  assert.equal(ending.waited, 0);
  assert.equal(ending.tick(over), false, 'the next match waits again');
});

test('a press in a zoom takes the planet under the finger, and holding still there still holds', () => {
  const canvas = new EventTarget(), state = createMatch({ seed: 1 }), sent = [];
  let zoomed = true, now = 0;
  // Zoomed twice on blue's home: (140, 360) is drawn at (280, 720).
  const drag = attachDrag(canvas, {
    toWorld: (x, y) => (zoomed ? { x: x / 2, y: y / 2 } : { x, y }),
    state: () => state, side: 'blue', enabled: () => true, onSend: (o) => sent.push(o), now: () => now,
    onPress: () => { zoomed = false; },
  });
  const fire = (type, x, y) => canvas.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1 }));
  fire('pointerdown', 280, 720);
  assert.deepEqual(drag.drag.sources, [0]);
  now = 50;
  fire('pointermove', 281, 720);
  assert.ok(drag.drag.hold, 'the zoom that ended is not a move of the finger');
  now = HOLD_MS;
  drag.update();
  assert.deepEqual(sent, [{ side: 'blue', shield: 0 }]);
});
