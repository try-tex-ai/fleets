// The two hulls, drawn in code once and kept as textures.
//
// Each hull is built from named parts on a 32x16 map-pixel sheet (16 dots to
// the map pixel), nose towards +x. Every part gives a colour and a height;
// the heights become a normal map, so the light moves across the hull as the
// ship turns. A hull is 24 long and at most 13 wide.
//
//   makeHulls() -> {size, alb, dat}: two 512x256 sheets stacked, blue on top.
//   alb: colour times cover, and cover.  dat: normal x, y; paint mask; glow mask.

const W = 512, H = 256, S = 16;

function sheet() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(S, 0, 0, S, W / 2, H / 2);
  return g;
}

const grey = (v) => {
  const n = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${n},${n},${n})`;
};

// Path makers: (g, s) draws the path, mirrored across the keel when s is -1.
const poly = (pts) => (g, s) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y * s) : g.moveTo(x, y * s)));
  g.closePath();
};
const open = (pts) => (g, s) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y * s) : g.moveTo(x, y * s)));
};
const caps = (x0, x1, y, hw) => (g, s) => {
  g.beginPath();
  g.arc(x1 - hw, y * s, hw, -Math.PI / 2, Math.PI / 2);
  g.arc(x0 + hw, y * s, hw, Math.PI / 2, Math.PI * 1.5);
  g.closePath();
};
const ell = (x, y, rx, ry) => (g, s) => {
  g.beginPath();
  g.ellipse(x, y * s, rx, ry, 0, 0, Math.PI * 2);
};

function layers() {
  const L = { a: sheet(), h: sheet(), p: sheet(), e: sheet(), d: sheet() };
  const sides = (sym) => (sym ? [1, -1] : [1]);
  // A part: colour, and height as a number or {y, w, e, c}: a round back
  // along x, centred on y, half-width w, from height e at the edge to c.
  L.part = (mk, col, ht, sym = true) => {
    for (const s of sides(sym)) {
      mk(L.a, s);
      L.a.fillStyle = col;
      L.a.fill();
      mk(L.h, s);
      if (typeof ht === 'number') L.h.fillStyle = grey(ht);
      else {
        const gr = L.h.createLinearGradient(0, ht.y * s - ht.w, 0, ht.y * s + ht.w);
        gr.addColorStop(0, grey(ht.e));
        gr.addColorStop(0.5, grey(ht.c));
        gr.addColorStop(1, grey(ht.e));
        L.h.fillStyle = gr;
      }
      L.h.fill();
    }
  };
  const mask = (g) => (mk, alpha = 1, sym = true) => {
    for (const s of sides(sym)) {
      mk(g, s);
      g.fillStyle = `rgba(255,255,255,${alpha})`;
      g.fill();
    }
  };
  L.paint = mask(L.p);
  L.glow = mask(L.e);
  L.groove = (mk, width = 0.14, sym = true) => {
    for (const s of sides(sym)) {
      mk(L.d, s);
      L.d.strokeStyle = '#fff';
      L.d.lineWidth = width;
      L.d.stroke();
    }
  };
  return L;
}

function blur(src, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let sum = 0;
    const o = y * W;
    for (let x = -r; x <= r; x++) sum += src[o + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) {
      tmp[o + x] = sum / n;
      sum += src[o + Math.min(W - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = sum / n;
      sum += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return out;
}

function finish(L, alb, dat, row) {
  const get = (g) => g.getImageData(0, 0, W, H).data;
  const A = get(L.a), Hh = get(L.h), P = get(L.p), E = get(L.e), D = get(L.d);
  const n = W * H;
  const h = new Float32Array(n), gv0 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    h[i] = Hh[i * 4] / 255;
    gv0[i] = D[i * 4 + 3] / 255;
  }
  const fine = blur(blur(h, 2), 2), soft = blur(blur(h, 5), 5), wide = blur(blur(h, 12), 12);
  const gv = blur(gv0, 1);
  const h1 = new Float32Array(n);
  for (let i = 0; i < n; i++) h1[i] = 0.6 * fine[i] + 0.4 * soft[i] - gv[i] * 0.09;
  const K = 30;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, o = (row * H * W + i) * 4;
      const dx = (h1[y * W + Math.min(W - 1, x + 1)] - h1[y * W + Math.max(0, x - 1)]) * 0.5;
      const dy = (h1[Math.min(H - 1, y + 1) * W + x] - h1[Math.max(0, y - 1) * W + x]) * 0.5;
      let nx = -dx * K, ny = -dy * K;
      const len = Math.hypot(nx, ny, 1);
      nx /= len;
      ny /= len;
      const a = A[i * 4 + 3] / 255;
      const ao = Math.max(0.35, Math.min(1, 1 - (wide[i] - h1[i]) * 1.7)) * (1 - gv[i] * 0.55);
      alb[o] = A[i * 4] * ao * a;
      alb[o + 1] = A[i * 4 + 1] * ao * a;
      alb[o + 2] = A[i * 4 + 2] * ao * a;
      alb[o + 3] = a * 255;
      dat[o] = (nx * 0.5 + 0.5) * 255;
      dat[o + 1] = (ny * 0.5 + 0.5) * 255;
      dat[o + 2] = P[i * 4 + 3];
      dat[o + 3] = E[i * 4 + 3];
    }
  }
}

// Blue: a courier-built interceptor. A long round fuselage with a glass
// canopy, straight wings carrying an engine pod at each tip, nose fins, a
// swept tail and one main nozzle. Seen from far it is a cross.
function blueHull() {
  const L = layers();
  // wings
  L.part(poly([[4.0, 1.2], [1.4, 5.9], [-3.2, 5.9], [-2.6, 1.2]]), '#7f95b3', 0.36);
  // tail planes
  L.part(poly([[-6.0, 1.2], [-9.0, 4.1], [-10.9, 4.1], [-10.2, 1.0]]), '#768bab', 0.33);
  // nose fins
  L.part(poly([[8.6, 0.8], [7.0, 3.0], [5.9, 3.0], [6.3, 1.0]]), '#8298b6', 0.33);
  // wingtip engine pods
  L.part(caps(-6.6, 2.6, 5.55, 0.95), '#5d6f8c', { y: 5.55, w: 0.95, e: 0.4, c: 0.78 });
  // fuselage
  const fuse = [];
  for (let i = 0; i <= 26; i++) {
    const x = 12 - (22.3 * i) / 26;
    const t = (12 - x) / 22.3;
    let w = 1.85 * Math.min(1, Math.pow(t / 0.32, 0.62));
    if (x < -5) w *= 1 - ((-5 - x) / 5.3) * 0.38;
    fuse.push([x, w]);
  }
  const fusePts = [...fuse, ...fuse.slice().reverse().map(([x, w]) => [x, -w])];
  L.part(poly(fusePts), '#bccadb', { y: 0, w: 1.9, e: 0.42, c: 1 }, false);
  // main nozzle
  L.part(poly([[-10.1, 1.2], [-12, 1.65], [-12, -1.65], [-10.1, -1.2]]), '#2b313c', 0.55, false);
  // pod nozzles
  L.part(poly([[-5.9, 4.75], [-6.6, 4.6], [-6.6, 6.5], [-5.9, 6.35]]), '#2b313c', 0.5);
  // canopy
  L.part(ell(6.9, 0, 2.3, 0.92), '#0a1626', 1, false);
  L.part(ell(7.5, -0.3, 1.1, 0.3), '#6fb6ee', 1, false);
  // dorsal spine
  L.part(poly([[3.6, 0.42], [-8.6, 0.3], [-8.6, -0.3], [3.6, -0.42]]), '#9fb0c6', 1, false);
  // paint: wing bands, tail tips, collar
  L.paint(poly([[2.6, 3.0], [1.3, 5.0], [-3.1, 5.0], [-2.9, 3.0]]));
  L.paint(poly([[8.4, 1.0], [7.0, 3.0], [5.9, 3.0], [6.2, 1.2]]), 0.9);
  L.paint(poly([[-8.4, 3.5], [-9.0, 4.1], [-10.9, 4.1], [-10.7, 3.5]]));
  L.paint(poly([[-4.4, 1.8], [-4.4, -1.8], [-5.5, -1.7], [-5.5, 1.7]]), 0.9, false);
  L.paint(poly([[3.9, 0.42], [-2, 0.36], [-2, -0.36], [3.9, -0.42]]), 0.85, false);
  // glow: nozzles, wing lights
  L.glow(poly([[-11.0, 1.2], [-12, 1.45], [-12, -1.45], [-11.0, -1.2]]), 1, false);
  L.glow(poly([[-6.15, 4.85], [-6.6, 4.8], [-6.6, 6.3], [-6.15, 6.25]]));
  L.glow(ell(2.3, 5.55, 0.32, 0.32), 0.9);
  // panel lines
  L.groove(open([[1.6, 1.6], [-0.2, 4.9]]));
  L.groove(open([[-0.9, 1.6], [-1.6, 4.9]]));
  L.groove(open([[4.2, 1.8], [4.2, -1.8]]), 0.14, false);
  L.groove(open([[-1.2, 1.9], [-1.2, -1.9]]), 0.14, false);
  L.groove(open([[-7.6, 1.5], [-7.6, -1.5]]), 0.14, false);
  L.groove(open([[-3.6, 5.55], [1.2, 5.55]]), 0.1);
  return L;
}

// Red: a foundry-built brawler. Two long rams ahead of a slab of armour, a
// gun port glowing in the gap between them, a raised bridge, side sponsons
// and one wide engine bell with a thruster each side. Seen from far it is a
// fork.
function redHull() {
  const L = layers();
  // sponsons
  L.part(poly([[3.4, 4.6], [1.9, 6.4], [-3.8, 6.4], [-5.4, 4.4]]), '#3a3032', 0.38);
  // main slab
  L.part(poly([[2.6, 0], [2.6, 5.0], [-6.8, 5.0], [-9.6, 3.0], [-9.6, 0]]), '#41363a', 0.56);
  // rams
  L.part(poly([[2.0, 2.3], [10.0, 2.3], [12, 3.5], [12, 4.5], [10.4, 5.3], [2.0, 5.3]]), '#584a4f', { y: 3.8, w: 1.5, e: 0.42, c: 0.84 });
  // ram tips, hardened
  L.part(poly([[9.6, 2.3], [10.0, 2.3], [12, 3.5], [12, 4.5], [10.4, 5.3], [9.6, 5.3]]), '#8d817d', { y: 3.8, w: 1.5, e: 0.5, c: 0.9 });
  // armour plates, set in
  L.part(poly([[1.7, 2.7], [1.7, 4.4], [-6.2, 4.4], [-7.8, 3.2], [-6.8, 2.7]]), '#2b2326', 0.7);
  // bridge
  L.part(poly([[0.7, 0], [0.7, 1.3], [-0.7, 2.15], [-4.7, 2.15], [-5.9, 1.2], [-5.9, 0]]), '#6f6061', 1);
  L.part(poly([[-1.4, 0], [-1.4, 1.2], [-4.2, 1.2], [-4.2, 0]]), '#4b4042', 0.86);
  // engine bell and side thrusters
  L.part(poly([[-9.4, 0], [-9.4, 2.0], [-12, 2.7], [-12, 0]]), '#262224', 0.5);
  L.part(poly([[-8.4, 3.3], [-8.4, 4.5], [-10.7, 4.6], [-10.7, 3.3]]), '#262224', 0.42);
  // paint: ram bands, sponson panels, bridge wings
  L.paint(poly([[7.6, 2.3], [8.8, 2.3], [8.0, 5.3], [6.8, 5.3]]));
  L.paint(poly([[5.4, 2.3], [6.2, 2.3], [5.4, 5.3], [4.6, 5.3]]));
  L.paint(poly([[1.3, 5.4], [0.9, 6.0], [-3.4, 6.0], [-3.9, 5.4]]), 0.9);
  L.paint(poly([[1.2, 3.0], [1.2, 4.1], [-1.9, 4.1], [-1.9, 3.0]]), 0.95);
  L.paint(poly([[-2.9, 3.0], [-2.9, 4.1], [-6.0, 4.1], [-6.9, 3.3], [-6.5, 3.0]]), 0.6);
  // glow: the gun port, bridge slit, engines
  L.glow(poly([[2.1, 0], [2.1, 1.9], [2.75, 1.9], [2.75, 0]]));
  L.glow(poly([[0.2, 0], [0.2, 0.9], [-0.25, 1.1], [-0.25, 0]]), 0.9);
  L.glow(poly([[-10.9, 0], [-10.9, 2.1], [-12, 2.4], [-12, 0]]));
  L.glow(poly([[-10.1, 3.5], [-10.1, 4.4], [-10.7, 4.4], [-10.7, 3.5]]));
  // seams
  L.groove(open([[-2.4, 2.7], [-2.4, 4.4]]));
  L.groove(open([[-0.2, 5.0], [-0.2, 6.4]]), 0.12);
  L.groove(open([[2.0, 3.8], [9.6, 3.8]]), 0.1);
  L.groove(open([[-7.0, 0], [-7.0, 2.6]]), 0.14);
  L.groove(open([[4.0, 2.3], [4.0, 5.3]]), 0.12);
  return L;
}

export function makeHulls() {
  const alb = new Uint8Array(W * H * 2 * 4), dat = new Uint8Array(W * H * 2 * 4);
  finish(blueHull(), alb, dat, 0);
  finish(redHull(), alb, dat, 1);
  return { width: W, height: H * 2, alb, dat };
}

// Where each hull's engines are, in map pixels from its middle: [x, y, size].
export const ENGINES = [
  [[-12.2, 0, 1], [-6.8, 5.55, 0.62], [-6.8, -5.55, 0.62]],
  [[-12.3, 0, 1.35], [-10.9, 3.95, 0.5], [-10.9, -3.95, 0.5]],
];
