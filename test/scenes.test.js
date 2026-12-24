// The scenes in scenes.json: each exists in game/scenes.js, and each shows
// what it says at its tick. Run headless through the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES, playScene } from '../game/scenes.js';
import { hostile, kind, RULES } from '../game/rules/index.js';

const listed = JSON.parse(readFileSync(new URL('../scenes.json', import.meta.url), 'utf8'));
const byName = Object.fromEntries(listed.map((s) => [s.name, s]));

test('every scene in scenes.json is in game/scenes.js, and well formed', () => {
  assert.ok(listed.length <= 12, 'scenes.json lists at most 12 scenes');
  for (const s of listed) {
    assert.match(s.name, /^[a-z0-9][a-z0-9-]{0,39}$/, `${s.name}: a name of lowercase letters, digits and dashes`);
    assert.ok(SCENES[s.name], `scenes.json lists '${s.name}', but game/scenes.js has no such scene; add it to SCENES there`);
    assert.ok(Number.isSafeInteger(s.seed), `${s.name}: seed must be a whole number`);
    assert.ok(Number.isSafeInteger(s.ticks) && s.ticks >= 0 && s.ticks <= 100000, `${s.name}: ticks from 0 to 100000`);
    assert.equal(typeof s.about, 'string', `${s.name}: give it 'about'`);
  }
  for (const name of ['opening', 'battle', 'capture', 'start', 'shield']) assert.ok(byName[name], `scenes.json must keep the scene '${name}'`);
});

test('start: opens on the title screen; the others open on play', () => {
  assert.equal(SCENES.start.screen, 'title');
  for (const name of ['opening', 'battle', 'capture', 'shield']) assert.equal(SCENES[name].screen ?? 'play', 'play', name);
});

test('opening: both sides hold a planet and nothing has moved', () => {
  const { seed, ticks } = byName.opening;
  let launched = 0;
  const state = playScene('opening', seed, ticks, (events) => {
    launched += events.filter((e) => e.type === 'launch').length;
  });
  assert.equal(launched, 0);
  for (const side of ['blue', 'red']) assert.ok(state.planets.some((p) => p.owner === side), `${side} holds a planet`);
  assert.ok(state.ships.every((s) => s.planet !== null), 'every ship still orbits its planet');
});

test('battle: at least 60 ships are within range of an enemy at its tick', () => {
  const { seed, ticks } = byName.battle;
  const state = playScene('battle', seed, ticks);
  const fighting = state.ships.filter((a) => {
    const range = kind(a.kind).stats.range;
    return state.ships.some((b) => hostile(a, b) && Math.hypot(a.x - b.x, a.y - b.y) <= range);
  });
  assert.ok(fighting.length >= 60, `only ${fighting.length} ships are in range of an enemy at tick ${ticks}`);
  for (const s of state.ships) assert.ok(s.x >= 0 && s.x <= state.width && s.y >= 0 && s.y <= state.height, 'every ship is on screen');
});

test('capture: a planet changes hands within a few ticks of the moment shown', () => {
  const { seed, ticks } = byName.capture;
  const when = [];
  playScene('capture', seed, ticks + 5, (events, state) => {
    if (events.some((e) => e.type === 'captured')) when.push(state.tick);
  });
  assert.ok(when.some((t) => Math.abs(t - ticks) <= 5), `captures at ticks [${when}], none within 5 of ${ticks}`);
});

test('shield: a blue planet under attack has its shield up, and blue holds one shield fewer', () => {
  const { seed, ticks } = byName.shield;
  const state = playScene('shield', seed, ticks);
  const shielded = state.planets.filter((p) => p.shield);
  assert.equal(shielded.length, 1, 'one planet has a shield up');
  const p = shielded[0];
  assert.equal(p.owner, 'blue');
  assert.equal(p.shield.side, 'blue');
  assert.ok(p.shield.until - state.tick >= 60, 'the shield has a while left, so the mark shows clearly');
  const at = (side) => state.ships.filter((s) => s.planet === p.id && s.side === side).length;
  assert.ok(at('red') >= 10, `red attacks it with ${at('red')} ships in orbit`);
  assert.ok(at('blue') >= 1, 'blue still defends it');
  assert.equal(state.shields.blue.count, RULES.shieldStart - 1, 'the HUD shows blue one shield fewer');
  assert.equal(state.shields.red.count, RULES.shieldStart, 'red has its shields');
});

test('a scene plays the same every time', () => {
  for (const { name, seed, ticks } of listed) {
    assert.equal(JSON.stringify(playScene(name, seed, ticks)), JSON.stringify(playScene(name, seed, ticks)), name);
  }
});
