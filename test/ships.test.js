// The rules of the house for every ship in game/ships/. A ship that breaks
// one fails here with a message saying what to fix. How a ship file looks:
// the comment at the top of game/ships/index.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createMatch, step, result, SHIP_KINDS, checkShip, WIDTH, HEIGHT } from '../game/rules/index.js';

const dir = new URL('../game/ships/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'index.js');
const index = readFileSync(new URL('index.js', dir), 'utf8');

test('every ship file is listed in game/ships/index.js by one line, and every line has a file', () => {
  const lines = index.split('\n').filter((l) => /^\s*(export|import)\b/.test(l));
  const listed = [];
  for (const line of lines) {
    const m = line.match(/^export \{ default as ([a-z][a-z0-9]*) \} from '\.\/([a-z][a-z0-9]*)\.js';$/);
    assert.ok(m, `game/ships/index.js: "${line}" should look like: export { default as name } from './name.js';`);
    assert.equal(m[1], m[2], `game/ships/index.js: "${line}" exports ${m[1]} from ${m[2]}.js; use the same name for both`);
    listed.push(m[1]);
  }
  for (const f of files) {
    const id = f.slice(0, -3);
    assert.ok(listed.includes(id), `game/ships/${f} is not listed; add to game/ships/index.js: export { default as ${id} } from './${f}';`);
  }
  for (const id of listed) assert.ok(files.includes(`${id}.js`), `game/ships/index.js lists ${id}, but there is no game/ships/${id}.js`);
  assert.ok(listed.includes('fighter'), 'the basic ship, fighter, must stay');
});

for (const [id, ship] of Object.entries(SHIP_KINDS)) {
  test(`ship ${id}: its definition follows the rules`, () => {
    const problems = checkShip(ship, id);
    assert.equal(problems.length, 0, problems.join('\n'));
  });

  test(`ship ${id}: uses nothing outside the match`, () => {
    const source = readFileSync(new URL(`${id}.js`, dir), 'utf8');
    const banned = [
      [/Math\.random/, 'Math.random (use api.random())'],
      [/\bDate\b|performance\.now|setTimeout|setInterval|requestAnimationFrame/, 'the clock (count ticks with api.dt in ship.data)'],
      [/\bdocument\b|\bwindow\b|globalThis/, 'the page (draw only on the ctx given to draw)'],
      [/^\s*import\b(?!.*from '\.\/[a-z0-9]+\.js')/m, 'imports other than another ship in game/ships/'],
      [/new Image|drawImage|fillText|strokeText|\.(png|jpe?g|gif|svg|mp3|wav|ogg|woff2?|ttf)\b/i, 'images, sound or text (draw shapes in code)'],
    ];
    for (const [pattern, what] of banned) assert.ok(!pattern.test(source), `game/ships/${id}.js uses ${what}`);
  });

  test(`ship ${id}: draws a shape and leaves the canvas as it found it`, () => {
    const calls = [];
    const ctx = new Proxy({}, {
      get: (_, name) => (...args) => calls.push(name),
      set: () => true,
    });
    for (const heading of [0, 1, Math.PI]) ship.draw(ctx, 100, 100, heading, '#4af');
    const count = (n) => calls.filter((c) => c === n).length;
    assert.ok(count('fill') + count('stroke') + count('fillRect') + count('strokeRect') > 0, `game/ships/${id}.js: draw() must fill or stroke a shape`);
    assert.equal(count('save'), count('restore'), `game/ships/${id}.js: draw() must call ctx.restore() once for each ctx.save()`);
  });

  test(`ship ${id}: plays a match the same way twice, with sound numbers`, () => {
    const play = () => {
      const state = createMatch({ seed: 3, map: { name: id, width: WIDTH, height: HEIGHT, planets: [
        { x: 300, y: 360, size: 3, owner: 'blue', ships: 20, build: id },
        { x: 640, y: 360, size: 2, owner: 'neutral', ships: 6, build: 'fighter' },
        { x: 980, y: 360, size: 3, owner: 'red', ships: 20, build: 'fighter' },
      ] } });
      for (let t = 0; t < 2400 && !result(state); t++) {
        const orders = t % 300 === 0 ? [
          { side: 'blue', from: [0], to: t < 900 ? 1 : 2, fraction: 0.7 },
          { side: 'red', from: [2], to: t < 900 ? 1 : 0, fraction: 0.7 },
        ] : [];
        step(state, orders);
        for (const s of state.ships) {
          assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.hp), `game/ships/${id}.js: ship ${s.id} has a position or health that is not a number at tick ${state.tick}`);
        }
      }
      return JSON.stringify(state);
    };
    assert.equal(play(), play(), `game/ships/${id}.js: the same seed played differently; keep all of the ship's memory in ship.data and use api.random()`);
  });
}
