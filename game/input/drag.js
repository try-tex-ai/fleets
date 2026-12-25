// Sending ships, and raising shields, with the mouse (or a finger).
//
// Press on one of your planets and drag. Every planet of yours the pointer
// passes over joins in. Let go over any planet: each of the others sends
// half its ships there. Let go over nothing, and nothing is sent.
//
// Press on one of your planets and hold still for HOLD_MS: a shield order
// {side, shield: planetId} is sent. A ring fills while you hold. Moving more
// than HOLD_SLOP starts the drag instead; letting go early, or a quick tap,
// does nothing. If the side has no shield in hand, or the planet already
// has one, the ring does not fill (hold.blocked) and nothing is sent.
//
//   attachDrag(canvas, {toWorld, state(), side, onSend(order), onPress(x, y, planet, event), enabled(), now?()})
//   -> {drag, update()}: call update() every frame, so a
//      hold still fires when the pointer does not move.
//   state() may give nothing while there is no match yet: a press then only
//   goes to onPress, with no planet.
//   drag: null, or {sources: [planetIds], target: planetId|null, x, y,
//         hold: null | {planet, time, progress, blocked}}: time is the part
//         of HOLD_MS held so far (0..1), progress the same but 0 when blocked
//   hold is null once the pointer has moved: it is a drag from then on.

export const SEND_FRACTION = 0.5;
export const HOLD_MS = 500; // real time to hold still to raise a shield
export const HOLD_SLOP = 12; // map pixels a press may wander and still be a hold

// The planet under (x, y), counting its ring of orbiting ships, or null.
export function planetAt(state, x, y) {
  let best = null, bestD = Infinity;
  for (const p of state.planets) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= p.radius + 22 && d < bestD) [best, bestD] = [p, d];
  }
  return best;
}

// What a press is now: 'drag' once it has moved more than HOLD_SLOP from
// where it began, 'shield' once it has been held still HOLD_MS, or 'hold'
// before either. press: {x, y, t, moved}.
export function pressPhase(press, x, y, now) {
  if (press.moved || Math.hypot(x - press.x, y - press.y) > HOLD_SLOP) return 'drag';
  return now - press.t >= HOLD_MS ? 'shield' : 'hold';
}

// Whether `side` may raise a shield on `planet` now (as the rules decide).
export function canShield(state, side, planet) {
  const store = state.shields?.[side];
  return Boolean(store && store.count > 0 && planet.owner === side && !planet.shield);
}

export function attachDrag(canvas, { toWorld, state, side, onSend, onPress, enabled, now = () => performance.now() }) {
  const out = { drag: null, update };
  let pointer = null;
  let press = null; // {x, y, t, moved, planet, fired}

  function end() {
    out.drag = null;
    pointer = null;
    press = null;
  }

  function over(x, y) {
    const s = state();
    const drag = out.drag;
    drag.x = x;
    drag.y = y;
    const p = planetAt(s, x, y);
    drag.target = p ? p.id : null;
    if (p && p.owner === side && !drag.sources.includes(p.id)) drag.sources.push(p.id);
  }

  // Moves the hold on to time t, with the pointer at (x, y). Returns true
  // when the press has become a shield (sent, or refused).
  function advance(x, y, t) {
    if (!press || press.fired) return Boolean(press?.fired);
    const phase = pressPhase(press, x, y, t);
    if (phase === 'drag') {
      press.moved = true;
      if (out.drag) out.drag.hold = null;
      return false;
    }
    const s = state();
    const planet = s.planets[press.planet];
    const ok = canShield(s, side, planet) && enabled();
    if (out.drag?.hold) {
      out.drag.hold.time = Math.max(0, Math.min(1, (t - press.t) / HOLD_MS));
      out.drag.hold.blocked = !ok;
      out.drag.hold.progress = ok ? out.drag.hold.time : 0;
    }
    if (phase !== 'shield' || !ok) return false;
    press.fired = true;
    out.drag = null;
    onSend({ side, shield: planet.id });
    return true;
  }

  function update(t = now()) {
    if (press && out.drag) advance(out.drag.x, out.drag.y, t);
  }

  canvas.addEventListener('pointerdown', (e) => {
    // The planet is the one under the finger as the map is drawn now. onPress
    // may end a zoom, and from then on the finger is somewhere else on the map.
    let { x, y } = toWorld(e.clientX, e.clientY);
    const s = state(), p = s ? planetAt(s, x, y) : null;
    onPress(x, y, p, e);
    if (!s || !enabled() || pointer !== null) return;
    ({ x, y } = toWorld(e.clientX, e.clientY));
    if (p && p.owner === side) {
      pointer = e.pointerId;
      canvas.setPointerCapture?.(e.pointerId);
      press = { x, y, t: now(), moved: false, planet: p.id, fired: false };
      out.drag = { sources: [p.id], target: p.id, x, y, hold: { planet: p.id, time: 0, progress: 0, blocked: false } };
      advance(x, y, press.t);
      e.preventDefault();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer || !out.drag) return;
    const { x, y } = toWorld(e.clientX, e.clientY);
    if (advance(x, y, now())) return;
    if (press.moved) over(x, y);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer) return;
    if (!out.drag) return end();
    const { x, y } = toWorld(e.clientX, e.clientY);
    // A hold that has run its time fires even if no frame came to see it.
    if (advance(x, y, now()) || !press.moved) return end();
    over(x, y);
    const { sources, target } = out.drag;
    const from = sources.filter((id) => id !== target);
    if (target !== null && from.length && enabled()) onSend({ side, from, to: target, fraction: SEND_FRACTION });
    end();
  });
  canvas.addEventListener('pointercancel', (e) => {
    if (e.pointerId === pointer) end();
  });
  return out;
}
