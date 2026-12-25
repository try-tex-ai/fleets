// The battle in WebGL2, and the marks over it. This file only puts the parts
// together; what they look like is in three files, each with its own shaders,
// lists and textures, and each to be changed alone:
//
//   marks.js    all that has to be read: counts, owners, shields, build marks,
//               the drag, the corners, the words. 2D, on a canvas of its own
//   worlds.js   planets, how one changes hands, the sky and sun, the camera
//   battle.js   ships and hulls, engines, trails, shots, explosions, wreckage
//
// What each has:
//
//   remember(state, t) -> memory          a new match. Plain data
//   follow(memory, state, events, t)      after every tick, with what the
//                                         rules' step() returned; after the
//                                         last blow, and behind the start
//                                         screen, with no events
//   create(kit)                           worlds, battle: makes its programs,
//                                         lists and targets (webgl.js)
//
// A frame, in order. `frame` is below, `memory` the part's own:
//
//   worlds.camera(frame, memory)          the part of the map to show, or null
//   worlds.stage(frame, memory)           fill your lists; add light, shock
//   battle.stage(frame, memory)           waves and shake; draw targets of your own
//   -- the pools of light are drawn into frame.light --
//   worlds.under(frame)                   the sky, the planets
//   battle.draw(frame)                    trails, smoke, ships, fire
//   worlds.over(frame)                    a planet's fall
//   -- finish.js: glow, shock waves, film, onto the battle's canvas --
//   marks.map(ctx, frame, memory, ui)     in the map's pixels, through the camera
//   marks.screen(ctx, frame, memory, ui)  in the screen's 1280x720, never moved
//
// The frame each is given:
//
//   state     the match, only to read
//   t         ticks since the page opened: all that moves goes by it, or by
//             hash() (shared.js), never by a clock or Math.random()
//   view      [x, y, width, height]: the part of the map that is shown
//   dot1      how many of the map's pixels one dot of the battle is wide
//   w, h      the battle's dots
//   screen    'title', 'play' or 'end'; over: ticks since the match ended, or 0
//   finger    whether one is down. The camera is not asked while one is
//   touches   how many times the screen was touched or clicked since the page
//             opened. It only grows. A zoom that was going when it grew is over
//             and does not start again when the finger lifts: keep, with a
//             zoom, the touches it began at. A tap that comes and goes between
//             two frames shows only here
//   close     whether a scene looks closely (fleets.look)
//   reduced   whether less motion was asked for: no shake, flash or zoom
//   tile      a texture of noise that repeats (r, g, b, a: four kinds)
//   light     in under, draw and over: the light that falls on a place
//   lights    in stage: lights.add(x, y, radius, 0, red, green, blue, 0)
//   waves     in stage: waves.push([x, y, radius, strength]), a shock wave
//             that bends the picture. The three strongest are drawn
//   shake     in stage: shake[0] += pixels; shake[1] += pixels. It moves the
//             battle, not the marks, and not while a finger is down
//
// A part that throws is left out of that frame, the rest is drawn, and the
// error is reported once. One that cannot be made at all (a shader that does
// not compile) leaves the match to the simple look: see ../picture.js.

import { createMatch } from '../../rules/index.js';
import { webgl } from './webgl.js';
import { createFinish } from './finish.js';
import { FULL_VS, TILE_FS, PLACE } from './shared.js';
import * as worlds from './worlds.js';
import * as battle from './battle.js';
import * as marks from './marks.js';

const W = 1280, H = 720;
export const WHOLE = [0, 0, W, H];

// Pools of light, drawn small and soft, that everything else is lit by.
const LIGHT_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 c; out vec2 q; out vec3 col; ${PLACE}
void main(){ q=corner(); col=c.rgb; gl_Position=place(a.xy+q*a.z); }`;
const LIGHT_FS = `in vec2 q; in vec3 col; out vec4 o; void main(){ float d=dot(q,q); float f=max(0.,1.-d); o=vec4(col*f*f/(1.+d*14.),0.); }`;

// What happened, as each part remembers it. It lives apart from the drawing,
// so it outlasts a lost WebGL context.
export function createStory(guard) {
  const parts = { worlds, battle, marks }, memory = {};
  const story = {
    t: 0,
    memory,
    begin(state) {
      for (const k in parts) guard(k, () => { memory[k] = parts[k].remember(state, story.t); });
    },
    follow(state, events) {
      story.t++;
      for (const k in parts) guard(k, () => parts[k].follow(memory[k], state, events, story.t));
    },
  };
  return story;
}

// Makes the battle on `canvas`, or throws. guard(name, work) runs work and
// reports what it throws.
export function createBattle(canvas, guard) {
  const kit = webgl(canvas), { gl, program, target, into, full, quads, blend } = kit;
  const tilePass = program(FULL_VS, TILE_FS), lightPass = program(LIGHT_VS, LIGHT_FS);
  const finish = createFinish(kit), lights = quads(2, 2400);
  const W1 = worlds.create(kit), B1 = battle.create(kit);
  kit.checked();
  const tile = target(512, 512, { hdr: false, mips: true, repeat: true });
  into(tile); blend('off'); tilePass.use({}); full(); tile.mip();
  let sizes = [];

  const it = {
    camera: (frame, memory) => worlds.camera(frame, memory.worlds),

    // sizes: the dots it may be drawn with, the finest first (dots.js).
    resize(to) {
      if (String(to) === String(sizes)) return;
      sizes = to;
      finish.resize(sizes);
      W1.resize(...sizes[0]);
    },

    // The rest of the frame is as above; memory: a story's.
    draw(frame, level, memory) {
      const [w, h] = sizes[level], { scene, light } = finish.targets(level);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      lights.clear();
      Object.assign(frame, { w, h, dot1: frame.view[2] / w, tile: tile.tex, light: light.tex, lights, waves: [], shake: [0, 0] });
      guard('worlds', () => W1.stage(frame, memory.worlds));
      guard('battle', () => B1.stage(frame, memory.battle));
      if (frame.reduced) frame.waves = [];
      if (frame.reduced || frame.finger) frame.shake = [0, 0];
      lights.send();
      into(light); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      blend('add'); lightPass.use({ view: frame.view }); lights.draw();
      into(scene); gl.clear(gl.COLOR_BUFFER_BIT);
      guard('worlds', () => W1.under(frame));
      guard('battle', () => B1.draw(frame));
      guard('worlds', () => W1.over(frame));
      finish.draw(level, frame);
    },

    // Draws all there is once, at every size, so that nothing is compiled,
    // made or sent for the first time during a match. It plays a small made-up
    // match through the same code: an effect drawn from an event that is in
    // here needs nothing more. A new kind of event, or a state of a planet or
    // ship that draws in another way, gets a line in rehearsal().
    rehearse(drawFrame) {
      const { state, events } = rehearsal();
      const fail = (_, work) => work(); // a mistake here sends the match to the simple look
      const story = createStory(fail);
      story.begin(state);
      story.follow(state, events);
      let drawn = 0;
      for (const age of [2, 12, 40]) {
        while (story.t < age) story.follow(state, []);
        drawFrame(state, story, Math.min(drawn++, sizes.length - 1), fail);
      }
      while (drawn < sizes.length) drawFrame(state, story, drawn++, fail);
    },

    // Makes the browser really draw what is on a 2D canvas, by taking it as a
    // texture. Left alone, it drops what is cleared before it was shown, and
    // then a mark that was rehearsed is still drawn for the first time in a match.
    press(canvas2d) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
      gl.deleteTexture(t);
    },

    // Waits until all that was asked for is drawn.
    settle: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),

    // Throws if WebGL refused anything since it was last asked. It waits too,
    // so not in a match.
    checkErrors() {
      const error = gl.getError();
      if (error) throw new Error(`WebGL error 0x${error.toString(16)}`);
    },
  };
  return it;
}

// One of everything a match can show, and the events of one busy tick.
function rehearsal() {
  const state = createMatch({ seed: 1, buildRate: { red: 0.4 } }), events = [], { planets, ships } = state;
  const side = (i) => ['blue', 'red', 'neutral'][i % 3];
  planets.forEach((p, i) => { p.owner = side(i); p.strength = p.maxStrength * (i + 1) / 9; });
  for (const s of ['blue', 'red']) Object.assign(state.shields[s], { count: 1, recharge: state.shieldRecharge / 2 });
  planets[3].size = 0.05; // so small that one ship makes it FULL
  planets[0].shield = { side: 'blue', until: 800 };
  planets[1].shield = { side: 'red', until: 100 };
  ships.forEach((s, i) => {
    if (s.planet !== 1) s.side = side(i); // planet 1, red's, is under siege by neutrals alone
    if (i % 4 === 0) s.hp = 3;
    if (i % 5 === 0) { s.dest = 8; s.planet = null; }
  });
  ships.slice(0, 9).forEach((s, i) => {
    const to = ships[i + 9];
    events.push({ type: 'shot', ship: s.id, target: to.id, side: s.side, x: s.x, y: s.y, tx: to.x, ty: to.y });
    events.push({ type: 'died', ship: 900 + i, kind: s.kind, side: s.side, x: s.x + 200, y: s.y });
    events.push({ type: 'built', planet: 0, side: s.side, ship: s.id, kind: s.kind });
  });
  for (const [planet, from, to] of [[3, 'red', 'blue'], [4, 'neutral', 'red'], [5, 'blue', 'red']]) {
    events.push({ type: 'captured', planet, from, to });
    planets[planet].owner = to;
  }
  events.push({ type: 'launch', side: 'blue', from: 0, to: 8, count: 2, ships: [ships[0].id, ships[1].id] });
  events.push({ type: 'shield', planet: 0, side: 'blue', until: 800 }, { type: 'shieldEnd', planet: 6, side: 'blue' }, { type: 'shieldEnd', planet: 7, side: 'red' });
  events.push({ type: 'shieldBack', side: 'blue', count: 2 });
  return { state, events };
}

export { marks };
