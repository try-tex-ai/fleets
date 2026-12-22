// The rival: the computer's side.
//
//   rival(state, side) -> orders
//
// state is the match state from rules/index.js (read it, never change it);
// side is 'blue' or 'red'. Return a list of orders for this tick, each
// {side, from: [planetIds], to: planetId, fraction}, or [] to do nothing.
// It must be deterministic: no Math.random and no clock, so a match repeats
// from its seed. It is called every tick, so keep it cheap or act only every
// few ticks (state.tick).
//
// This one is a placeholder that does nothing.

export function rival(state, side) {
  return [];
}

export default rival;
