// The battle's own parts, as far as they run without a screen: how many dots
// it takes, and what marks.js, worlds.js and battle.js remember of a match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sizesFor, pace, START } from '../game/draw/gl/dots.js';
import { createStory } from '../game/draw/gl/index.js';
import * as worlds from '../game/draw/gl/worlds.js';
import * as battle from '../game/draw/gl/battle.js';
import * as marks from '../game/draw/gl/marks.js';
import { step } from '../game/rules/index.js';
import { SCENES, startScene } from '../game/scenes.js';

const run = (ms, frames, from = START, last = 2) => {
  let p = from;
  for (let i = 0; i < frames; i++) p = pace(p, typeof ms === 'function' ? ms(i) : ms, last);
  return p;
};

test('dots: at most 1600x900, then 1280x720 and 960x540, never more than the screen has', () => {
  assert.deepEqual(sizesFor(2080, 1170), [[1600, 900], [1280, 720], [960, 540]]);
  assert.deepEqual(sizesFor(1280, 720), [[1280, 720], [960, 540]]);
  assert.deepEqual(sizesFor(693, 390), [[693, 390]]);
  assert.deepEqual(sizesFor(2560, 1440, true), [[2560, 1440]], '?dots=full lifts the limit');
});

test('dots: frames that keep coming late drop the battle, twice at most', () => {
  assert.equal(run(33, 45).level, 1, '30 frames a second, for a second and a half');
  assert.equal(run(33, 30).level, 0, 'one second is not enough');
  assert.equal(run(33, 2000).level, 2);
  assert.equal(run(33, 2000, START, 0).level, 0, 'nothing smaller to drop to');
});

test('dots: one slow frame, a hidden tab, or a late frame now and then does not', () => {
  assert.equal(run((i) => (i === 50 ? 250 : 16.7), 400).level, 0);
  assert.equal(run((i) => (i === 50 ? 60000 : 16.7), 400).level, 0, 'back from a hidden tab');
  assert.equal(run((i) => (i % 10 ? 16.7 : 33), 5000).level, 0);
  assert.equal(run(16.7, 5000).level, 0);
});

test('dots: it stays where it dropped to', () => {
  const dropped = run(33, 60);
  assert.equal(dropped.level, 1);
  assert.equal(run(16.7, 5000, dropped).level, 1);
});

test('worlds, battle and marks each remember a match without a screen, the same way every time', () => {
  const play = () => {
    const fail = (_, work) => work();
    const story = createStory(fail), state = startScene('capture', 1);
    story.begin(state);
    let most = 0;
    for (let i = 0; i < 700; i++) {
      story.follow(state, step(state, SCENES.capture.orders(state)));
      most = Math.max(most, story.memory.battle.fx.length);
    }
    return { story, state, most };
  };
  const a = play(), b = play();
  assert.ok(a.most > 0, 'battle.js saw shots and deaths');
  assert.equal(a.story.memory.worlds.falls.length, 1, 'worlds.js saw the planet fall');
  assert.ok(a.story.memory.marks.taken[3] > 0, 'marks.js knows when it fell');
  assert.equal(JSON.stringify(a.story.memory), JSON.stringify(b.story.memory));
  a.story.begin(startScene('opening', 1));
  assert.deepEqual([a.story.memory.worlds.falls, a.story.memory.battle.fx, a.story.memory.marks.taken], [[], [], {}], 'a new match starts with no effects left');
});

test('effects go on after the last blow, and end', () => {
  const story = createStory((_, work) => work()), state = startScene('battle', 1);
  story.begin(state);
  while (!story.memory.battle.fx.length) story.follow(state, step(state, SCENES.battle.orders(state)));
  state.over = { winner: 'blue', loser: 'red', reason: '', tick: state.tick };
  for (let i = 0; i < 200; i++) story.follow(state, step(state));
  assert.equal(story.memory.battle.fx.length, 0);
});

test('a part that throws does not stop the others', () => {
  const told = [];
  const story = createStory((name, work) => { try { work(); } catch { told.push(name); } });
  const state = startScene('opening', 1);
  story.begin(state);
  story.memory.battle = null;
  story.follow(state, []);
  assert.deepEqual(told, ['battle']);
  assert.ok(story.memory.worlds.siege[0] === 0);
});

test('the parts have what index.js asks of them, and use no chance or clock', () => {
  for (const [name, part, its] of [['worlds', worlds, ['create', 'camera']], ['battle', battle, ['create']], ['marks', marks, ['map', 'screen', 'click']]]) {
    for (const f of ['remember', 'follow', ...its]) assert.equal(typeof part[f], 'function', `game/draw/gl/${name}.js must export ${f}(); see index.js`);
    const code = readFileSync(new URL(`../game/draw/gl/${name}.js`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /Math\.random|Date\b|performance\.now|setTimeout/, `${name}.js: take chances from hash() in shared.js and time from t`);
  }
});
