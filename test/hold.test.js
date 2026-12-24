// Holding still on your planet raises a shield; moving drags; a tap or an
// early release does nothing. Runs game/input/drag.js on a stand-in canvas
// with a stand-in clock, in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { attachDrag, pressPhase, HOLD_MS, HOLD_SLOP, SEND_FRACTION } from '../game/input/drag.js';
import { createMatch } from '../game/rules/index.js';

// A canvas that takes pointer events, a clock we move by hand, and the
// orders sent. The map is the mirror map: planet 0 is blue's home (140, 360),
// 3 a neutral at (480, 390), 4 red's home.
function setup({ enabled = true } = {}) {
  const canvas = new EventTarget();
  const state = createMatch({ seed: 1 });
  const sent = [];
  const clock = { t: 1000 };
  const drag = attachDrag(canvas, {
    toWorld: (x, y) => ({ x, y }),
    state: () => state,
    side: 'blue',
    enabled: () => enabled,
    onSend: (o) => sent.push(o),
    onPress: () => {},
    now: () => clock.t,
  });
  const fire = (type, x, y, id = 1) => {
    const e = new Event(type);
    Object.assign(e, { clientX: x, clientY: y, pointerId: id });
    canvas.dispatchEvent(e);
  };
  const wait = (ms) => {
    clock.t += ms;
    drag.update();
  };
  return { state, sent, drag, fire, wait, clock };
}

test('pressPhase: hold, then shield after HOLD_MS; drag once moved past HOLD_SLOP', () => {
  const press = { x: 100, y: 100, t: 0, moved: false };
  assert.equal(pressPhase(press, 100, 100, HOLD_MS - 1), 'hold');
  assert.equal(pressPhase(press, 100 + HOLD_SLOP - 1, 100, HOLD_MS), 'shield');
  assert.equal(pressPhase(press, 100 + HOLD_SLOP + 1, 100, 10), 'drag');
  assert.equal(pressPhase({ ...press, moved: true }, 100, 100, HOLD_MS), 'drag');
});

test('holding still on your planet sends one shield order, with no frame needed to move', () => {
  const { sent, drag, fire, wait } = setup();
  fire('pointerdown', 140, 360);
  wait(HOLD_MS / 2);
  assert.equal(sent.length, 0);
  assert.ok(drag.drag.hold.progress > 0.4 && drag.drag.hold.progress < 0.6, 'the ring is half full');
  wait(HOLD_MS / 2);
  assert.deepEqual(sent, [{ side: 'blue', shield: 0 }]);
  assert.equal(drag.drag, null, 'the ring is gone once the shield is asked for');
  fire('pointermove', 300, 360);
  fire('pointerup', 480, 390);
  assert.equal(sent.length, 1, 'nothing more is sent by that press');
});

test('a hold that ran its time fires on release even if no frame saw it', () => {
  const { sent, fire, clock } = setup();
  fire('pointerdown', 140, 360);
  clock.t += HOLD_MS + 10; // no update(): no frame came
  fire('pointerup', 141, 360);
  assert.deepEqual(sent, [{ side: 'blue', shield: 0 }]);
});

test('a quick tap, or letting go early, does nothing', () => {
  const { sent, fire, wait } = setup();
  fire('pointerdown', 140, 360);
  wait(50);
  fire('pointerup', 141, 360);
  fire('pointerdown', 140, 360);
  wait(HOLD_MS - 20);
  fire('pointerup', 140, 360);
  wait(HOLD_MS);
  assert.deepEqual(sent, []);
});

test('moving past the threshold drags and sends half, as before, and cancels the hold', () => {
  const { sent, drag, fire, wait } = setup();
  fire('pointerdown', 140, 360);
  fire('pointermove', 140 + HOLD_SLOP + 5, 360);
  assert.equal(drag.drag.hold, null, 'no ring once it is a drag');
  wait(HOLD_MS * 2);
  fire('pointermove', 470, 390);
  wait(HOLD_MS * 2);
  fire('pointerup', 480, 390);
  assert.deepEqual(sent, [{ side: 'blue', from: [0], to: 3, fraction: SEND_FRACTION }]);
});

test('a small wobble while holding still is still a hold', () => {
  const { sent, fire, wait } = setup();
  fire('pointerdown', 140, 360);
  fire('pointermove', 140 + HOLD_SLOP - 2, 362);
  wait(HOLD_MS);
  assert.deepEqual(sent, [{ side: 'blue', shield: 0 }]);
});

test('the ring does not fill, and nothing is sent, with no shield in hand or one already up', () => {
  const a = setup();
  a.state.shields.blue.count = 0;
  a.fire('pointerdown', 140, 360);
  a.wait(HOLD_MS * 2);
  assert.equal(a.drag.drag.hold.blocked, true);
  assert.equal(a.drag.drag.hold.progress, 0);
  a.fire('pointerup', 140, 360);
  assert.deepEqual(a.sent, []);

  const b = setup();
  b.state.planets[0].shield = { side: 'blue', until: 9999 };
  b.fire('pointerdown', 140, 360);
  b.wait(HOLD_MS * 2);
  assert.equal(b.drag.drag.hold.blocked, true);
  b.fire('pointerup', 140, 360);
  assert.deepEqual(b.sent, []);
});

test('holding on a planet that is not yours, or while input is off, does nothing', () => {
  const a = setup();
  a.fire('pointerdown', 1140, 360);
  a.wait(HOLD_MS * 2);
  a.fire('pointerup', 1140, 360);
  assert.deepEqual(a.sent, []);
  const b = setup({ enabled: false });
  b.fire('pointerdown', 140, 360);
  b.wait(HOLD_MS * 2);
  b.fire('pointerup', 140, 360);
  assert.deepEqual(b.sent, []);
});

test('a second finger does not disturb the first one\'s hold', () => {
  const { sent, fire, wait } = setup();
  fire('pointerdown', 140, 360, 1);
  fire('pointerdown', 480, 390, 2);
  fire('pointermove', 600, 300, 2);
  fire('pointerup', 600, 300, 2);
  wait(HOLD_MS);
  assert.deepEqual(sent, [{ side: 'blue', shield: 0 }]);
});
