// The camera of game/draw/gl/worlds.js: where it goes, that it never jumps or
// leaves the map, and that a touch ends it for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import { remember, follow, camera } from '../game/draw/gl/worlds.js';
import { createMatch } from '../game/rules/index.js';

const WHOLE = [0, 0, 1280, 720];

// Plays the screen on its own: `at` is the story's tick.
function player(t = 0) {
  const state = createMatch({ seed: 1 });
  const it = {
    state, t, touches: 0, screen: 'title', over: 0, memory: remember(state, t),
    tick(n = 1, events = []) {
      for (let i = 0; i < n; i++) {
        it.t++;
        follow(it.memory, state, i ? [] : events, it.t);
        if (state.over) it.over++;
      }
      return it;
    },
    look: () => camera({ state, t: it.t, screen: it.screen, over: it.over, touches: it.touches }, it.memory) ?? WHOLE,
    begin() { state.over = null; it.over = 0; it.memory = remember(state, it.t); it.screen = 'play'; },
    // The last planet falls.
    end(planet = 4) {
      const event = { type: 'captured', planet, from: 'red', to: 'blue' };
      state.over = { winner: 'blue', loser: 'red', reason: '', tick: 1 };
      return it.tick(1, [event]);
    },
  };
  return it;
}

// Looks at every tick, and checks each step on the way.
function film(it, ticks) {
  let was = it.look();
  for (let i = 0; i < ticks; i++) {
    const now = it.tick().look(), [x, y, w, h] = now;
    assert.ok(x >= -1e-6 && y >= -1e-6 && x + w <= 1280 + 1e-6 && y + h <= 720 + 1e-6, `outside the map: ${now}`);
    assert.ok(Math.abs(h / w - 0.5625) < 1e-9, `not the screen's shape: ${now}`);
    assert.ok(Math.abs(Math.log(w / was[2])) < 0.035, `too fast a zoom at ${it.t}: ${was} to ${now}`);
    for (const k of [0, 1]) assert.ok(Math.abs(now[k] + now[k + 2] / 2 - was[k] - was[k + 2] / 2) < 14, `a jump at ${it.t}: ${was} to ${now}`);
    was = now;
  }
  return was;
}

test('camera: the start opens on the whole map and goes in, slowly', () => {
  const it = player();
  assert.deepEqual(it.look(), WHOLE);
  const end = film(it, 3000);
  assert.ok(end[2] < 800, `it went in: ${end}`);
});

test('camera: a match is the whole map, from its first tick in step mode', () => {
  const it = player();
  it.screen = 'play';
  assert.deepEqual(it.look(), WHOLE);
  for (let i = 0; i < 500; i++) assert.deepEqual(it.tick().look(), WHOLE);
});

test('camera: begun with a key, a match glides out to the whole map and stays', () => {
  const it = player();
  const was = film(it, 1500);
  it.begin();
  assert.ok(Math.abs(it.look()[2] - was[2]) < 1, 'no jump as it opens');
  assert.deepEqual(film(it, 200), WHOLE);
});

test('camera: a touch ends the start for good, and no way out is played', () => {
  const it = player();
  film(it, 1000);
  it.touches = 1; // it came and went between two frames
  for (let i = 0; i < 1000; i++) assert.deepEqual(it.tick().look(), WHOLE);
  const other = player();
  film(other, 1000);
  other.touches = 1;
  other.begin();
  for (let i = 0; i < 200; i++) assert.deepEqual(other.tick().look(), WHOLE);
});

test('camera: a touch while it glides out ends that too', () => {
  const it = player();
  film(it, 1500);
  it.begin();
  film(it, 10);
  it.touches = 1;
  for (let i = 0; i < 200; i++) assert.deepEqual(it.tick().look(), WHOLE);
});

test('camera: it goes in on the planet that fell last, then draws back', () => {
  for (const planet of [0, 1, 4, 6, 8]) {
    const it = player();
    it.screen = 'play';
    it.touches = 7;
    it.look();
    it.end(planet);
    const close = film(it, 119), p = it.state.planets[planet];
    assert.ok(close[2] < 600, `close: ${close}`);
    assert.ok(p.x > close[0] && p.x < close[0] + close[2] && p.y > close[1] && p.y < close[1] + close[3], 'the planet is in view');
    it.screen = 'end';
    const calm = film(it, 2000);
    assert.ok(calm[2] > 700 && calm[2] < 800, `calm: ${calm}`);
  }
});

test('camera: a touch at any moment of the end leaves the whole map, for good', () => {
  for (const when of [0, 5, 40, 119, 300, 900]) {
    const it = player();
    it.screen = 'play';
    it.look();
    it.end();
    film(it, when);
    it.touches++;
    it.screen = 'end';
    for (let i = 0; i < 700; i++) assert.deepEqual(it.tick().look(), WHOLE);
  }
});

test('camera: a finger held as the last planet falls keeps the whole map after it lifts', () => {
  const it = player();
  it.screen = 'play';
  it.look();
  it.touches++; // down: the camera is not asked
  it.tick(30);
  it.end().tick(20);
  for (let i = 0; i < 500; i++) assert.deepEqual(it.tick().look(), WHOLE);
});

test('camera: the same tick is the same view, however the ticks are split', () => {
  const run = (steps) => {
    const it = player();
    it.screen = 'play';
    it.end(8);
    for (const n of steps) it.tick(n).look();
    return it.look();
  };
  assert.deepEqual(run([200]), run([1, 60, 100, 39]));
});

test('camera: before the page counts touches, it works as if there were none', () => {
  const it = player();
  it.touches = undefined;
  assert.ok(film(it, 1500)[2] < 800);
});
