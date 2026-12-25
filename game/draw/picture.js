// What is on the screen: the battle in WebGL2 (gl/index.js) with the marks on
// a second canvas over it, or the simple look (view.js), which draws all of
// it in 2D.
//
//   const picture = createPicture(canvas, {simple, full, still, reduced()});
//   picture.waiting();                a word on the screen until it is ready
//   picture.start();                  makes all of it, and draws it all once
//   picture.begin(state);             a new match: nothing is left of the last
//   picture.follow(state, events);    after every tick
//   picture.draw(state, ui, ms);      ui: see main.js; ms: since the last frame
//   picture.toWorld(clientX, clientY) -> {x, y} on the map as it is drawn now
//   picture.toScreen(clientX, clientY) -> {x, y} in the screen's 1280x720
//   picture.touched(), picture.fingers    a finger or the mouse went down: it
//                                     ends any zoom at once, and is counted
//   picture.look(x, y, width)         from the next draw on, only that part
//
// The simple look takes over with ?look=simple, where there is no WebGL2,
// when anything fails while it is made, and while its context is lost. A
// context that comes back is made ready again when no match is being played.

import { createView } from './view.js';
import { createEffects } from './effects.js';
import { SPACE, INK, FONT } from './colours.js';
import { createBattle, createStory, marks, WHOLE } from './gl/index.js';
import { sizesFor, pace, START } from './gl/dots.js';

const [, , W, H] = WHOLE;

export function createPicture(canvas, { simple = false, full = false, still = false, reduced = () => false }) {
  // Over the battle, as large as it is, and not in the way of a finger.
  const top = simple ? canvas : document.createElement('canvas');
  if (!simple) {
    top.style.pointerEvents = 'none';
    top.setAttribute('aria-hidden', 'true');
    canvas.after(top);
  }
  const view = createView(top), fx = createEffects({ reduced });

  // Runs work, and reports what it throws, once for each part. In the checks
  // a reported error fails the scene.
  const told = new Set();
  function guard(name, work) {
    try { return work(); } catch (e) {
      if (!told.has(name)) { told.add(name); reportError(e); }
      return undefined;
    }
  }

  const story = simple ? null : createStory(guard);
  let battle = null, back = false, speed = START, sizes = [], part = null, seen = WHOLE, drawn = 0, touches = 0;
  const fingers = new Set();

  function make() {
    battle = null;
    if (simple) return;
    try {
      const made = createBattle(canvas, guard);
      made.resize(sizes = wanted());
      made.rehearse((state, from, level, fail) => {
        const drag = { sources: [0, 3], target: 8, x: 640, y: 250, hold: null }, hold = { planet: 0, time: 0.5, progress: 0.5, blocked: false };
        const over = { winner: 'red', reason: 'red took every planet and ship of blue', tick: 60 };
        if (from.t < 5) for (const [screen, dragged] of [['play', drag], ['play', { ...drag, hold }], ['play', { ...drag, hold: { ...hold, progress: 0, blocked: true } }], ['end', null], ['title', null]]) {
          drawMarks({ ...state, over }, from, { screen, over: 0, view: WHOLE, t: from.t, touches: 0 }, { screen, level: 'easy', pressed: null, drag: dragged }, fail);
          made.press(top);
        }
        made.draw({ state, t: from.t, view: WHOLE, screen: 'play', over: 0, finger: false, touches: 0, close: false, reduced: false }, level, from.memory);
      });
      if (!still) { made.settle(); made.checkErrors(); } // standing still, the first advance does it
      battle = made;
      back = false;
    } catch (e) {
      // No WebGL2 is no mistake. Anything else is ours, so say it.
      if (e.missing) console.warn(`${e.message} The simple look is drawn instead.`); else reportError(e);
    }
  }
  if (!simple) {
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); battle = null; });
    canvas.addEventListener('webglcontextrestored', () => { back = true; });
  }

  // The dots the battle may take on this screen.
  function wanted() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    return sizesFor(Math.max(16, Math.round(r.width * dpr)), Math.max(9, Math.round(r.height * dpr)), full);
  }

  function drawMarks(state, from, frame, ui, keep) {
    const { ctx } = view, k = top.width / W, [x, y, w] = frame.view, z = top.width / w;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, top.width, top.height);
    for (const [draw, ...m] of [[marks.map, z, 0, 0, z, -x * z, -y * z], [marks.screen, k, 0, 0, k, 0, 0]]) {
      ctx.save();
      ctx.setTransform(...m);
      keep('marks', () => draw(ctx, { ...frame, state }, from.memory.marks, ui));
      ctx.restore();
    }
  }

  const at = (clientX, clientY, [x, y, w, h]) => {
    const r = canvas.getBoundingClientRect();
    return { x: x + ((clientX - r.left) / r.width) * w, y: y + ((clientY - r.top) / r.height) * h };
  };

  return {
    fingers,
    waiting() {
      view.resize();
      const { ctx } = view;
      ctx.setTransform(top.width / W, 0, 0, top.height / H, 0, 0);
      ctx.fillStyle = SPACE;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = INK;
      ctx.font = `800 96px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FLEETS', W / 2, 150);
    },
    start: () => { view.resize(); make(); },
    begin(state) { fx.clear(); story?.begin(state); },
    follow(state, events) { fx.add(events, state); fx.tick(); story?.follow(state, events); },
    // A click on nothing answers with a ring.
    click(x, y) { fx.click(x, y); if (story) guard('marks', () => marks.click(story.memory.marks, x, y)); },
    toWorld: (x, y) => at(x, y, seen),
    toScreen: (x, y) => at(x, y, WHOLE),
    touched() { touches++; seen = part ?? WHOLE; },
    look(x, y, width) { part = [x, y, width, width * H / W]; },

    draw(state, ui, ms = 0) {
      view.resize();
      const playing = ui.screen === 'play' && !still;
      if (back && !playing) make();
      if (!battle) {
        seen = part ?? WHOLE;
        view.draw(state, fx, ui, part);
        return;
      }
      // During a match the battle keeps its dots, unless the screen has grown
      // by half: a phone's address bar comes and goes.
      const now = wanted();
      if (!playing || now[0][0] > sizes[0][0] * 1.5) battle.resize(sizes = now);
      // Once dropped, it stays so until the page is loaded again, not only for
      // this match. That is on purpose: a slow phone would else stutter again
      // at each start, until it had dropped once more.
      if (playing) speed = pace(speed, ms, sizes.length - 1);
      const frame = { state, t: story.t, view: WHOLE, screen: ui.screen, over: ui.over, finger: fingers.size > 0, touches, close: part !== null, reduced: reduced() };
      seen = part ?? ((!frame.finger && !frame.reduced && guard('worlds', () => battle.camera(frame, story.memory))) || WHOLE);
      frame.view = seen;
      battle.draw(frame, Math.min(speed.level, sizes.length - 1), story.memory);
      if (still && drawn++) guard('webgl', battle.checkErrors);
      drawMarks(state, story, frame, ui, guard);
    },
  };
}
