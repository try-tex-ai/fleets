// Shields: a side raises one on its own planet, and for 15 s its ships
// orbiting there take half damage. Each side starts with 2, holds at most 3,
// and gets one back every 60 s while below 3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, result, shipsAt, RULES, WIDTH, HEIGHT } from '../game/rules/index.js';

const map = (planets) => ({ name: 'test', width: WIDTH, height: HEIGHT, planets });
const SECONDS = (s) => Math.round(s * 60);

function run(state, ticks, orders = () => []) {
  const events = [];
  for (let i = 0; i < ticks && !result(state); i++) events.push(...step(state, orders(state)));
  return events;
}

// A quiet map: no ships, so nothing fights and nothing changes hands.
const quiet = () => map([
  { x: 200, y: 150, size: 1, owner: 'blue', ships: 0 },
  { x: 200, y: 550, size: 1, owner: 'blue', ships: 0 },
  { x: 400, y: 360, size: 1, owner: 'blue', ships: 0 },
  { x: 640, y: 360, size: 1, owner: 'neutral', ships: 0 },
  { x: 1100, y: 360, size: 1, owner: 'red', ships: 0 },
]);

// Blue's planet 0 is attacked by red from planet 2, and blue (optionally)
// shields it as red sets off. Once red orbits planet 0, blue sends help from
// planet 1, which red shoots in flight. Every shot is checked: what its target lost must match
// where the target was. Returns how many hits of each sort were seen.
function besiege(shield) {
  const state = createMatch({ seed: 5, map: map([
    { x: 300, y: 360, size: 2, owner: 'blue', ships: 8 },
    { x: 300, y: 100, size: 1, owner: 'blue', ships: 10 },
    { x: 520, y: 360, size: 1, owner: 'red', ships: 14 },
    { x: 1100, y: 600, size: 1, owner: 'red', ships: 0 },
  ]) });
  const seen = { blueShielded: 0, blueOpen: 0, blueFlying: 0, red: 0 };
  const damage = RULES.shieldDamage * 2; // fighters hit for 2
  let sent = false;
  step(state, [{ side: 'red', from: [2], to: 0, fraction: 1 }, ...(shield ? [{ side: 'blue', shield: 0 }] : [])]);
  for (let t = 0; t < SECONDS(14); t++) {
    const orders = [];
    if (!sent && shipsAt(state, 0, 'red').length > 0) {
      sent = true;
      orders.push({ side: 'blue', from: [1], to: 0, fraction: 1 });
    }
    const hp = new Map(state.ships.map((s) => [s.id, s.hp]));
    const events = step(state, orders);
    if (shield) assert.equal(state.planets[0].shield?.side, 'blue', 'the shield stays up for 15 s');
    const hits = new Map();
    for (const e of events) if (e.type === 'shot') hits.set(e.target, (hits.get(e.target) ?? 0) + 1);
    for (const [id, n] of hits) {
      const ship = state.ships.find((s) => s.id === id);
      if (!ship) continue; // died: its loss is not measured
      const lost = hp.get(id) - ship.hp;
      if (ship.side === 'blue' && ship.planet === 0) {
        const per = shield ? damage : 2;
        assert.equal(lost, n * per, `blue ship ${id} orbiting planet 0 took ${lost} from ${n} shots`);
        seen[shield ? 'blueShielded' : 'blueOpen']++;
      } else if (ship.side === 'blue' && ship.planet === null) {
        assert.equal(lost, n * 2, `blue ship ${id} in flight took ${lost} from ${n} shots: a shield does not cover it`);
        seen.blueFlying++;
      } else if (ship.side === 'red' && ship.planet === 0) {
        assert.equal(lost, n * 2, `red ship ${id} at blue's shielded planet took ${lost} from ${n} shots`);
        seen.red++;
      }
    }
  }
  return seen;
}

test('under a shield, its side\'s ships orbiting the planet take half damage; the other side and ships in flight take full', () => {
  const seen = besiege(true);
  assert.ok(seen.blueShielded > 5, `shielded blue ships were hit ${seen.blueShielded} times`);
  assert.ok(seen.red > 5, `red ships at the planet were hit ${seen.red} times`);
  assert.ok(seen.blueFlying > 0, `blue ships in flight were hit ${seen.blueFlying} times`);
});

test('without a shield, ships orbiting the planet take full damage', () => {
  const seen = besiege(false);
  assert.ok(seen.blueOpen > 5, `blue ships were hit ${seen.blueOpen} times`);
});

test('a shield lasts 15 seconds, then ends on its own', () => {
  const state = createMatch({ seed: 1, map: quiet() });
  run(state, 10);
  const events = step(state, [{ side: 'blue', shield: 1 }]);
  const until = 10 + SECONDS(RULES.shieldSeconds);
  assert.deepEqual(events.filter((e) => e.type.startsWith('shield')), [{ type: 'shield', planet: 1, side: 'blue', until }]);
  assert.deepEqual(state.planets[1].shield, { side: 'blue', until });
  assert.equal(state.shields.blue.count, RULES.shieldStart - 1);
  const during = run(state, until - state.tick);
  assert.equal(state.tick, until);
  assert.ok(!during.some((e) => e.type === 'shieldEnd'));
  assert.deepEqual(state.planets[1].shield, { side: 'blue', until }, 'still up after 15 s minus a tick');
  const end = step(state);
  assert.deepEqual(end.filter((e) => e.type === 'shieldEnd'), [{ type: 'shieldEnd', planet: 1, side: 'blue' }]);
  assert.equal(state.planets[1].shield, null);
});

test('a shield ends at once when the planet changes hands', () => {
  const state = createMatch({ seed: 2, map: map([
    { x: 300, y: 360, size: 1, owner: 'blue', ships: 0 },
    { x: 1100, y: 600, size: 1, owner: 'blue', ships: 0 },
    { x: 420, y: 360, size: 1, owner: 'red', ships: 20 },
  ]) });
  step(state, [{ side: 'red', from: [2], to: 0, fraction: 1 }, { side: 'blue', shield: 0 }]);
  let captured = null;
  for (let t = 0; t < SECONDS(14) && !captured; t++) {
    const events = step(state);
    captured = events.find((e) => e.type === 'captured');
    if (captured) {
      assert.deepEqual(events.filter((e) => e.type === 'shieldEnd'), [{ type: 'shieldEnd', planet: 0, side: 'blue' }]);
    } else {
      assert.ok(state.planets[0].shield, 'up until the capture');
    }
  }
  assert.ok(captured, 'red took the planet within 14 s');
  assert.equal(state.planets[0].owner, 'red');
  assert.equal(state.planets[0].shield, null);
});

test('shield orders that make no sense are skipped, and sends in the same list still work', () => {
  const state = createMatch({ seed: 3, map: map([
    { x: 200, y: 150, size: 1, owner: 'blue', ships: 4 },
    { x: 200, y: 550, size: 1, owner: 'blue', ships: 0 },
    { x: 400, y: 360, size: 1, owner: 'blue', ships: 0 },
    { x: 640, y: 360, size: 1, owner: 'neutral', ships: 0 },
    { x: 1100, y: 360, size: 1, owner: 'red', ships: 0 },
  ]) });
  const shieldEvents = (events) => events.filter((e) => e.type === 'shield');
  let events = step(state, [
    { side: 'blue', shield: 3 }, // neutral's
    { side: 'blue', shield: 4 }, // red's
    { side: 'red', shield: 0 }, // blue's
    { side: 'blue', shield: 99 }, // no such planet
    { side: 'green', shield: 0 }, // no such side
    { side: 'blue', from: [0], to: 3, fraction: 0.5 },
  ]);
  assert.deepEqual(shieldEvents(events), []);
  assert.equal(events.filter((e) => e.type === 'launch').length, 1, 'the send still went');
  assert.deepEqual([state.shields.blue.count, state.shields.red.count], [2, 2]);
  assert.ok(state.planets.every((p) => p.shield === null));

  events = step(state, [{ side: 'blue', shield: 0 }, { side: 'blue', shield: 0 }]);
  assert.equal(shieldEvents(events).length, 1, 'one shield at a time on a planet');
  assert.equal(state.shields.blue.count, 1);
  events = step(state, [{ side: 'blue', shield: 0 }]);
  assert.deepEqual(shieldEvents(events), [], 'already shielded');
  assert.equal(state.shields.blue.count, 1);

  events = step(state, [{ side: 'blue', shield: 1 }, { side: 'blue', shield: 2 }]);
  assert.deepEqual(shieldEvents(events).map((e) => e.planet), [1], 'the second has no shield left');
  assert.equal(state.shields.blue.count, 0);
  assert.equal(state.planets[2].shield, null);
});

test('each side starts with 2, gets one back every 60 s up to 3, and the timer restarts only below 3', () => {
  const state = createMatch({ seed: 4, map: quiet() });
  const full = SECONDS(RULES.shieldRecharge);
  assert.deepEqual(state.shields.blue, { count: 2, max: 3, recharge: full });
  assert.deepEqual(state.shields.red, { count: 2, max: 3, recharge: full });
  const backs = (events) => events.filter((e) => e.type === 'shieldBack');

  assert.deepEqual(backs(run(state, full - 1)), []);
  assert.deepEqual(backs(step(state)), [{ type: 'shieldBack', side: 'blue', count: 3 }, { type: 'shieldBack', side: 'red', count: 3 }]);
  assert.equal(state.tick, full, 'back after exactly 60 s');
  assert.deepEqual(state.shields.blue, { count: 3, max: 3, recharge: 0 });
  assert.deepEqual(backs(run(state, full * 2)), [], 'none beyond 3');
  assert.equal(state.shields.blue.count, 3);

  // Used at 3: the timer starts. Another used later does not restart it.
  const start = state.tick;
  step(state, [{ side: 'blue', shield: 0 }]);
  assert.deepEqual(state.shields.blue, { count: 2, max: 3, recharge: full - 1 });
  run(state, 999);
  step(state, [{ side: 'blue', shield: 1 }]);
  assert.equal(state.shields.blue.count, 1);
  const got = [];
  for (let i = 0; i < full * 3 && got.length < 2; i++) {
    for (const e of backs(step(state))) got.push({ tick: state.tick - start, count: e.count, side: e.side });
  }
  assert.deepEqual(got, [{ tick: full, count: 2, side: 'blue' }, { tick: 2 * full, count: 3, side: 'blue' }]);
  assert.equal(state.shields.red.count, 3, 'red, who used none, is untouched');
});

test('noShields gives the listed sides no shields and no recharge, ever', () => {
  const state = createMatch({ seed: 5, map: quiet(), noShields: ['red'] });
  assert.deepEqual(state.shields.red, { count: 0, max: 0, recharge: 0 });
  assert.equal(state.shields.blue.count, 2);
  const events = step(state, [{ side: 'red', shield: 4 }]);
  assert.ok(!events.some((e) => e.type === 'shield'));
  const later = run(state, SECONDS(RULES.shieldRecharge) * 3);
  assert.ok(!later.some((e) => e.type === 'shieldBack' && e.side === 'red'));
  assert.ok(later.some((e) => e.type === 'shieldBack' && e.side === 'blue'));
  assert.equal(state.shields.red.count, 0);
  assert.throws(() => createMatch({ map: quiet(), noShields: ['green'] }), /noShields/);
});

test('shieldRecharge sets how fast shields come back in that match', () => {
  const state = createMatch({ seed: 6, map: quiet(), shieldRecharge: 10 });
  assert.equal(state.shields.blue.recharge, 600);
  run(state, 599);
  assert.equal(state.shields.blue.count, 2);
  step(state);
  assert.equal(state.shields.blue.count, 3);
  assert.equal(createMatch({ map: quiet() }).shields.blue.recharge, SECONDS(RULES.shieldRecharge), 'others keep the default');
  assert.throws(() => createMatch({ map: quiet(), shieldRecharge: 0 }), /shieldRecharge/);
});

test('a match with shield orders repeats from its seed, and its state is plain data', () => {
  // Each side shields any planet of its own where enemies orbit, and attacks.
  const orders = (state) => {
    const out = [];
    for (const side of ['blue', 'red']) {
      for (const p of state.planets) {
        if (p.owner !== side || p.shield) continue;
        if (state.ships.some((s) => s.planet === p.id && s.side !== side && s.side !== 'neutral')) out.push({ side, shield: p.id });
      }
      if (state.tick % 300 === 0) {
        const home = state.planets.filter((p) => p.owner === side).map((p) => p.id);
        const target = state.planets.find((p) => p.owner !== side);
        if (target) out.push({ side, from: home, to: target.id, fraction: 0.7 });
      }
    }
    return out;
  };
  const play = (state, ticks) => {
    const events = run(state, ticks, orders);
    return events.filter((e) => e.type === 'shield').length;
  };
  const a = createMatch({ seed: 8, shieldRecharge: 20 });
  const b = createMatch({ seed: 8, shieldRecharge: 20 });
  const raised = play(a, 3000);
  play(b, 3000);
  assert.ok(raised >= 2, `${raised} shields were raised`);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const copy = JSON.parse(JSON.stringify(a));
  play(a, 1500);
  play(copy, 1500);
  assert.equal(JSON.stringify(copy), JSON.stringify(a));
});
