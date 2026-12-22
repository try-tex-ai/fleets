// Sending ships with the mouse (or a finger).
//
// Press on one of your planets and drag. Every planet of yours the pointer
// passes over joins in. Let go over any planet: each of the others sends
// half its ships there. Let go over nothing, and nothing is sent.
//
//   attachDrag(canvas, {toWorld, state(), side, onSend(order), onPress(x, y, planet), enabled()})
//   -> ui.drag: null, or {sources: [planetIds], target: planetId|null, x, y}

export const SEND_FRACTION = 0.5;

// The planet under (x, y), counting its ring of orbiting ships, or null.
export function planetAt(state, x, y) {
  let best = null, bestD = Infinity;
  for (const p of state.planets) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= p.radius + 22 && d < bestD) [best, bestD] = [p, d];
  }
  return best;
}

export function attachDrag(canvas, { toWorld, state, side, onSend, onPress, enabled }) {
  const out = { drag: null };
  let pointer = null;

  function over(e) {
    const { x, y } = toWorld(e.clientX, e.clientY);
    const s = state();
    const drag = out.drag;
    drag.x = x;
    drag.y = y;
    const p = planetAt(s, x, y);
    drag.target = p ? p.id : null;
    if (p && p.owner === side && !drag.sources.includes(p.id)) drag.sources.push(p.id);
  }

  canvas.addEventListener('pointerdown', (e) => {
    const { x, y } = toWorld(e.clientX, e.clientY);
    const p = planetAt(state(), x, y);
    onPress(x, y, p);
    if (!enabled() || pointer !== null) return;
    if (p && p.owner === side) {
      pointer = e.pointerId;
      canvas.setPointerCapture?.(e.pointerId);
      out.drag = { sources: [p.id], target: p.id, x, y };
      e.preventDefault();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === pointer && out.drag) over(e);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer || !out.drag) return;
    over(e);
    const { sources, target } = out.drag;
    const from = sources.filter((id) => id !== target);
    if (target !== null && from.length && enabled()) onSend({ side, from, to: target, fraction: SEND_FRACTION });
    out.drag = null;
    pointer = null;
  });
  canvas.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== pointer) return;
    out.drag = null;
    pointer = null;
  });
  return out;
}
