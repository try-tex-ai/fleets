// How many dots the battle is drawn with. At most 1600x900, and fewer when
// frames keep coming late. Plain sums, tested in Node (test/gl.test.js).

export const CAPS = [[1600, 900], [1280, 720], [960, 540]];

// The sizes the battle may take on a screen of w by h dots, the finest first.
// full: no limit, and no smaller ones.
export function sizesFor(w, h, full = false) {
  if (full) return [[w, h]];
  const out = [];
  for (const [cw, ch] of CAPS) {
    const k = Math.min(1, cw / w, ch / h), size = [Math.max(16, Math.round(w * k)), Math.max(9, Math.round(h * k))];
    if (!out.length || size[0] < out.at(-1)[0]) out.push(size);
  }
  return out;
}

const LATE = 22; // ms: at 60 a second, a frame that missed its turn
const MOST = 100; // the most one frame counts for, so that one long stop is only one
const DROP = 1200; // this much lateness, not made good, and the battle drops

export const START = { level: 0, late: 0 };

// The pace after a frame that came `ms` after the one before it, with sizes
// 0 to `last` to choose from. A late frame adds the time it took, one on time
// takes back half its own. So 30 frames a second drops in a bit over a
// second, one frame in ten late never does, and it never climbs back.
export function pace({ level, late }, ms, last) {
  if (!(ms > 0) || level >= last) return { level, late: 0 };
  late = ms > LATE ? late + Math.min(ms, MOST) : Math.max(0, late - ms / 2);
  return late > DROP ? { level: level + 1, late: 0 } : { level, late };
}
