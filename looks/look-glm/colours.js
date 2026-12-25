// The colours of this look. Everything is lit in linear space and toned at
// the end, so these are deliberately a little darker than they look.

export const SIDES = {
  blue: {
    hull: [0.085, 0.13, 0.185],
    hullDark: [0.012, 0.02, 0.032],
    trim: [0.10, 0.80, 1.00],
    engine: [0.62, 1.00, 1.00],
    glow: [0.12, 0.55, 1.00],
    trail: [0.18, 0.62, 1.00],
  },
  red: {
    hull: [0.20, 0.085, 0.045],
    hullDark: [0.025, 0.012, 0.008],
    trim: [1.00, 0.42, 0.08],
    engine: [1.00, 0.62, 0.18],
    glow: [1.00, 0.26, 0.05],
    trail: [1.00, 0.40, 0.08],
  },
  neutral: {
    hull: [0.13, 0.145, 0.165],
    hullDark: [0.02, 0.022, 0.028],
    trim: [0.68, 0.74, 0.80],
    engine: [0.80, 0.86, 0.92],
    glow: [0.45, 0.50, 0.58],
    trail: [0.50, 0.55, 0.62],
  },
};

// The same three, as flat arrays for shaders: [r,g,b] per side, in the order
// blue, red, neutral.
export const SIDE_ORDER = ['blue', 'red', 'neutral'];
export const FLAT = {};
for (const key of ['hull', 'hullDark', 'trim', 'engine', 'glow', 'trail']) {
  FLAT[key] = SIDE_ORDER.map((side) => SIDES[side][key]);
}

export const INK = [0.93, 0.96, 1.0];
export const DARK = [0.02, 0.025, 0.04];

// The world's light: from the upper left, a little in front of the screen.
export const LIGHT = [-0.46, -0.62, 0.64];

// Nine planets, each with a surface of its own. A hash of the planet's id
// picks one; the owner's colour is laid over it as lights and air.
export const PLANET_HUES = [
  [0.62, 0.44, 0.24], // ochre
  [0.30, 0.46, 0.50], // cold sea
  [0.54, 0.30, 0.22], // rust
  [0.44, 0.48, 0.30], // olive
  [0.60, 0.60, 0.62], // ice
  [0.34, 0.30, 0.46], // violet dust
  [0.50, 0.38, 0.30], // sand
  [0.26, 0.38, 0.34], // green
  [0.66, 0.50, 0.28], // amber giant
];
