// The maps. A map is {name, width, height, planets: [{x, y, size, owner,
// ships, build?}]}: size is 1 (small) to 3 (large), owner is 'blue', 'red'
// or 'neutral', ships is how many orbit it at the start, and build is the
// kind of ship it makes (default 'fighter').
//
// Maps are made fair by mirroring: list blue's half (left of centre) and
// the planets on the centre line; red gets blue's half reflected.

export const WIDTH = 1280;
export const HEIGHT = 720;

function mirrored(name, left, centre) {
  const flip = { blue: 'red', red: 'blue', neutral: 'neutral' };
  const right = left.map((p) => ({ ...p, x: WIDTH - p.x, owner: flip[p.owner] }));
  return { name, width: WIDTH, height: HEIGHT, planets: [...left, ...right, ...centre] };
}

export const MAPS = {
  // Nine planets: two homes, three neutral pairs, and a large prize in the middle.
  mirror: mirrored(
    'mirror',
    [
      { x: 140, y: 360, size: 3, owner: 'blue', ships: 12 },
      { x: 330, y: 150, size: 1, owner: 'neutral', ships: 4 },
      { x: 330, y: 575, size: 2, owner: 'neutral', ships: 8 },
      { x: 480, y: 390, size: 1, owner: 'neutral', ships: 5 },
    ],
    [{ x: 640, y: 250, size: 3, owner: 'neutral', ships: 16 }],
  ),
};

export const DEFAULT_MAP = 'mirror';
