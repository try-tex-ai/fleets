// The page itself, played in Node: main.js with a stand-in for the browser
// that draws nothing, and a camera that writes down each frame it is given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { buttonAt } from '../game/draw/screens.js';
import { createMatch } from '../game/rules/index.js';

// gl/index.js gets worlds.js with this camera in place of its own.
const asked = [];
let zoom = null;
globalThis.watchedCamera = (frame) => { asked.push({ ...frame }); return zoom; };
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    return name === './worlds.js' && context.parentURL.endsWith('/gl/index.js') ? { ...found, url: `${found.url}?watched` } : found;
  },
  load(url, context, next) {
    if (!url.endsWith('?watched')) return next(url, context);
    const source = `export * from '${url.replace('?watched', '')}'; export const camera = (frame) => globalThis.watchedCamera(frame);`;
    return { format: 'module', source, shortCircuit: true };
  },
});

// Anything asked of it is a function that gives another such thing.
const anything = (known = {}) => new Proxy(function () {}, {
  get: (_, key) => (key in known ? known[key] : key === Symbol.toPrimitive ? () => 1 : anything()),
  set: (_, key, value) => { known[key] = value; return true; },
  apply: () => anything(),
});
const gl = () => anything({ isContextLost: () => false, getError: () => 0, getProgramParameter: () => 1, getActiveUniform: () => ({ name: 'none', type: 0 }) });
function makeCanvas() {
  const made = {};
  return Object.assign(new EventTarget(), {
    width: 1280, height: 720, style: {}, setAttribute() {}, after() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    getContext: (kind) => (made[kind] ??= kind === 'webgl2' ? gl() : anything({ measureText: () => ({ width: 10 }) })),
  });
}

const canvas = makeCanvas(), errors = [];
let frames = [];
globalThis.window = Object.assign(new EventTarget(), { devicePixelRatio: 1, matchMedia: () => ({ matches: false }) });
globalThis.document = { getElementById: () => canvas, createElement: makeCanvas };
globalThis.location = { search: '?seed=1' };
globalThis.reportError = (e) => errors.push(e);
globalThis.requestAnimationFrame = (work) => frames.push(work);
window.addEventListener('error', (e) => errors.push(e));
// Node reports what a listener throws here, where a browser would call it a page error.
process.on('uncaughtException', (e) => errors.push(e));

let clock = 0;
function frame(ms = 1000 / 60) {
  clock += ms;
  const now = frames;
  frames = [];
  for (const work of now) work(clock);
}
const soon = () => new Promise((done) => setTimeout(done, 5));
// A pointer event on the canvas and then on the window; `at`: when it was begun.
function fire(type, x, y, at = performance.now()) {
  for (const to of [canvas, window]) {
    const e = Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1 });
    Object.defineProperty(e, 'timeStamp', { value: at });
    to.dispatchEvent(e);
  }
}
const tap = (x, y, at) => { fire('pointerdown', x, y, at); fire('pointerup', x, y, at); };
const last = () => { frame(); return asked.at(-1); };

// A place on the button for easy.
const [bx, by] = (() => {
  for (let y = 0; y < 720; y += 10) for (let x = 0; x < 1280; x += 10) if (buttonAt('title', x, y) === 'easy') return [x + 10, y + 10];
  throw new Error('no such button');
})();

test('a tap while the page is loading does nothing, whenever it arrives', async () => {
  await import('../game/main.js');
  tap(bx, by); // there is no match yet
  fire('pointerdown', bx, by); // and one that is held
  const early = performance.now();
  frame();
  await soon(); // the picture is made, and the first match
  fire('pointerup', bx, by);
  tap(bx, by); // made, but not yet drawn
  assert.equal(last().screen, 'title');
  tap(bx, by, early); // begun while the page was held up, and only told now
  assert.equal(last().screen, 'title', 'it pressed no button that came up under it');
  await soon();
  assert.deepEqual(errors, []);
  assert.equal(asked.at(-1).touches, 4, 'they are touches all the same');
  assert.equal(asked.at(-1).finger, false);
  tap(bx, by);
  assert.equal(last().screen, 'play', 'and the next tap does press it');
});

test('touches grows with each touch, also one between two frames, and never else', () => {
  const before = last().touches;
  for (let i = 0; i < 30; i++) assert.equal(last().touches, before);
  tap(640, 20);
  assert.equal(last().touches, before + 1, 'it came and went between two frames');
  fire('pointerdown', 640, 20);
  const n = asked.length;
  frame();
  assert.equal(asked.length, n, 'the camera is not asked while a finger is down');
  fire('pointermove', 700, 40);
  fire('pointerup', 700, 40);
  assert.equal(last().touches, before + 2, 'lifting it and moving it are no touches');
  assert.deepEqual(errors, []);
});

test('from the touch on, the finger lands where the map is drawn', async () => {
  const { createPicture } = await import('../game/draw/picture.js');
  const picture = createPicture(makeCanvas(), {}), state = createMatch({ seed: 1 });
  const ui = { screen: 'play', level: 'normal', pressed: null, drag: null, over: 0 };
  picture.start();
  picture.begin(state);
  zoom = [100, 200, 640, 360];
  picture.draw(state, ui, 16);
  assert.deepEqual(picture.toWorld(640, 360), { x: 420, y: 380 }, 'in the zoom');
  assert.equal(asked.at(-1).touches, 0);
  picture.touched();
  assert.deepEqual(picture.toWorld(640, 360), { x: 640, y: 360 }, 'at once, before the next frame');
  picture.fingers.add(1);
  picture.draw(state, ui, 16);
  assert.deepEqual(picture.toWorld(640, 360), { x: 640, y: 360 });
  picture.fingers.delete(1);
  picture.draw(state, ui, 16);
  assert.equal(asked.at(-1).touches, 1);
  zoom = null;
  assert.deepEqual(errors, []);
});
