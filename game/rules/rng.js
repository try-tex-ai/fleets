// A small seeded random number generator. Its whole state is one 32-bit
// number, kept in the match state so that a saved state carries on exactly.

export function seedToState(seed) {
  // Spread nearby seeds apart so seed 1 and seed 2 start far from each other.
  let h = (Number(seed) | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// Advances holder.rng and returns a number in [0, 1).
export function nextRandom(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// A number in [0, 1) from the seed and some whole numbers, with no state:
// the same arguments always give the same number. Used where two mirrored
// planets must draw the same numbers, whatever happened elsewhere first.
export function hashRandom(seed, ...keys) {
  let h = seedToState(seed);
  for (const k of keys) {
    h = Math.imul(h ^ (k | 0), 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h ^= h >>> 13;
  }
  return seedToState(h) / 4294967296;
}
