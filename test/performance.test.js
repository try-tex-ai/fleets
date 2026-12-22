// A battle of 200 ships must step well within a frame (16 ms).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, WIDTH, HEIGHT } from '../game/rules/index.js';

test('a battle of 200 ships steps in well under 16 ms a tick', () => {
  const state = createMatch({ seed: 1, map: { name: 'battle', width: WIDTH, height: HEIGHT, planets: [
    { x: 400, y: 360, size: 3, owner: 'blue', ships: 100 },
    { x: 880, y: 360, size: 3, owner: 'red', ships: 100 },
  ] } });
  assert.equal(state.ships.length, 200);
  step(state, [
    { side: 'blue', from: [0], to: 1, fraction: 1 },
    { side: 'red', from: [1], to: 0, fraction: 1 },
  ]);
  for (let i = 0; i < 200; i++) step(state); // warm up; the fleets meet
  const ticks = 300;
  const start = process.hrtime.bigint();
  let shots = 0;
  for (let i = 0; i < ticks; i++) shots += step(state).filter((e) => e.type === 'shot').length;
  const ms = Number(process.hrtime.bigint() - start) / 1e6 / ticks;
  assert.ok(shots > 100, `the fleets fought (${shots} shots)`);
  console.log(`200 ships: ${ms.toFixed(3)} ms a tick, ${shots} shots`);
  assert.ok(ms < 4, `a tick took ${ms.toFixed(2)} ms on average`);
});
