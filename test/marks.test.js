// Where the marks go (game/draw/gl/marks.js): the counts clear of the ships
// that circle, the corners and each other, and the number that will fly never
// under the finger. What they look like is judged from the pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, RULES, WIDTH, HEIGHT } from '../game/rules/index.js';
import { buttonAt } from '../game/draw/screens.js';
import { BUTTONS, CORNERS, CLEAR, FINGER, countsAt, sendAt, sends, reaches, rim, map, remember, follow, click } from '../game/draw/gl/marks.js';

const { planets } = createMatch({ seed: 1 });
const apart = (a, b) => a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1];
const inside = ([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= WIDTH && y + h <= HEIGHT;
// As wide as one count, and two and three counts of two digits.
const WIDTHS = [58, 175, 265];

test('counts stand clear of the ships that circle any planet, the corners and each other', () => {
  assert.ok(CLEAR >= RULES.laneMin + RULES.laneSpread + 6.5, 'half a hull outside the last lane');
  for (const w of WIDTHS) {
    const rows = planets.map((p) => countsAt(p, planets, w));
    rows.forEach((row, i) => {
      assert.ok(inside(row), `planet ${i}, ${w} wide: on the map`);
      for (const p of planets) assert.ok(!reaches(row, p.x, p.y, p.radius + CLEAR), `planet ${i}, ${w} wide: clear of planet ${p.id}`);
      for (const c of CORNERS) assert.ok(apart(row, c), `planet ${i}, ${w} wide: clear of the corners`);
      rows.forEach((other, j) => assert.ok(i === j || apart(row, other), `planets ${i} and ${j}, ${w} wide`));
      assert.ok(row[0] <= planets[i].x && row[0] + w >= planets[i].x, `planet ${i}, ${w} wide: still over its own planet`);
    });
  }
});

test('the number that will fly shows outside the finger, on the map, over no count', () => {
  const rows = planets.map((p) => countsAt(p, planets, 58)), w = 125, h = 52;
  const check = (drag, target) => {
    const at = sendAt(drag, target, rows, planets, w, h), said = JSON.stringify({ drag, at });
    assert.ok(inside(at), `on the map: ${said}`);
    assert.ok(!reaches(at, drag.x, drag.y, FINGER), `not under the finger: ${said}`);
    for (const b of [...rows, ...CORNERS]) assert.ok(apart(at, b), `over no count or corner: ${said}`);
  };
  for (const p of planets) for (const [dx, dy] of [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]]) {
    if (p.id !== 0) check({ sources: [0], target: p.id, x: p.x + dx, y: p.y + dy }, p);
  }
  for (let x = 20; x < WIDTH; x += 60) for (let y = 20; y < HEIGHT; y += 50) check({ sources: [0], target: null, x, y }, null);
});

test('the number is what the rules will send: half of each, one at least, none from the target', () => {
  const state = createMatch({ seed: 1 });
  for (const id of [2, 3]) state.planets[id].owner = 'blue';
  const blue = [13, 0, 1, 0, 0, 0, 0, 0, 0];
  assert.equal(sends(state, { sources: [0, 2, 3], target: 8 }, blue), 7);
  assert.equal(sends(state, { sources: [0, 2], target: 0 }, blue), 1);
  assert.equal(sends(state, { sources: [0], target: null }, blue), 6);
});

test('the buttons are drawn where a tap finds them', () => {
  for (const screen of ['title', 'end']) for (const [id, [x, y, w, h]] of BUTTONS[screen]) {
    for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) assert.equal(buttonAt(screen, px, py), id);
    for (const [px, py] of [[x - 1, y], [x, y - 1], [x + w + 1, y], [x, y + h + 1]]) assert.notEqual(buttonAt(screen, px, py), id);
  }
});

test('marks that fade are gone in the end', () => {
  const memory = remember({}, 5);
  click(memory, 10, 10);
  follow(memory, {}, [{ type: 'captured', planet: 1, to: 'red' }, { type: 'launch', side: 'blue', from: 0, to: 1 }, { type: 'shieldEnd', planet: 1, side: 'blue' }, { type: 'shot' }], 6);
  assert.equal(memory.fx.length, 4);
  assert.equal(memory.taken[1], 6);
  for (let t = 7; t < 100; t++) follow(memory, {}, [], t);
  assert.deepEqual(memory.fx, []);
});

// How many times the marks on the map draw something, with this drag.
function drawn(state, drag) {
  let n = 0;
  const ctx = new Proxy({}, {
    get: (to, name) => to[name] ?? (name === 'measureText' ? (words) => ({ width: 25 * String(words).length })
      : name === 'createRadialGradient' ? () => ({ addColorStop() {} })
        : () => { if (/^(stroke|fill)/.test(name)) n++; }),
    set: (to, name, value) => { to[name] = value; return true; },
  });
  const frame = { state, t: 1, view: [0, 0, WIDTH, HEIGHT], screen: 'play', close: false, reduced: false };
  map(ctx, frame, remember(state, 1), { drag });
  return n;
}

test('a press on a planet of yours shows from the first frame, whether or not a shield can be raised', () => {
  for (const shield of [null, { side: 'blue', until: 600 }]) for (const blocked of [false, true]) {
    const state = createMatch({ seed: 1 });
    state.planets[0].shield = shield;
    for (const time of [0, 0.1, 0.19, 0.5]) {
      const drag = { sources: [0], target: 0, x: 140, y: 360, hold: { planet: 0, time, progress: blocked ? 0 : time, blocked } };
      assert.ok(drawn(state, drag) > drawn(state, null), `time ${time}, blocked ${blocked}, shield ${Boolean(shield)}`);
    }
  }
});

test('the ring round a planet that sends is clear of its ships, and of its shield', () => {
  const half = 7; // of the ring and its dark edge
  for (const { radius } of planets) {
    assert.ok(rim({ radius }) - half >= radius + RULES.laneMin + RULES.laneSpread + 5);
    // A shield's hexagon runs at CLEAR + 4 from the edge, 8 wide.
    const corner = (radius + CLEAR + 4) / Math.cos(Math.PI / 6) + 4;
    assert.ok(rim({ radius, shield: { side: 'blue', until: 1 } }) - half >= corner, `radius ${radius}`);
  }
});

// The colours and the words the marks on the map are drawn with.
function used(state, memory, over = 0) {
  const seen = new Set();
  const ctx = new Proxy({}, {
    get: (to, name) => to[name] ?? (name === 'measureText' ? (words) => ({ width: 25 * String(words).length })
      : name === 'createRadialGradient' ? () => ({ addColorStop() {} })
        : (words) => { if (name === 'fillText') seen.add(words); else if (name === 'stroke') seen.add(to.strokeStyle); }),
    set: (to, name, value) => { to[name] = value; return true; },
  });
  map(ctx, { state, t: memory.t, over, view: [0, 0, WIDTH, HEIGHT], screen: 'play', close: false, reduced: false }, memory, { drag: null });
  return seen;
}

test("a shield lost with its planet leaves nothing in the old owner's colour", () => {
  for (const [from, to] of [['blue', 'red'], ['red', 'blue']]) {
    const state = createMatch({ seed: 1 });
    state.ships = [];
    for (const p of state.planets) p.owner = from;
    const memory = remember(state, 1), old = [...used(state, memory)];
    for (const p of state.planets) p.owner = to;
    const clean = used(state, memory), gone = old.filter((c) => !clean.has(c));
    assert.ok(gone.length > 0);
    const end = { type: 'shieldEnd', planet: 3, side: from };
    follow(memory, state, [end], 2); // run out: it breaks in its own colour
    assert.ok(gone.some((c) => used(state, memory).has(c)));
    follow(memory, state, [{ type: 'captured', planet: 3, from, to }, end], 3);
    for (let t = 3; t < 40; t++) {
      if (t > 3) follow(memory, state, [], t);
      const now = used(state, memory);
      assert.ok(!gone.some((c) => now.has(c)), `${from} to ${to}, tick ${t}`);
    }
  }
});

test('the counts are out before the zoom after the last blow brings them to the corners', () => {
  const state = createMatch({ seed: 1 }), memory = remember(state, 1);
  const count = state.ships.filter((s) => s.planet === 0).length;
  assert.ok(used(state, memory).has(count));
  assert.ok(!used(state, memory, 20).has(count));
});
