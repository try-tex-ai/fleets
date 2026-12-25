// Our ships, built as small solid models in code. x is forward, y is to the
// side, z is up toward the viewer; one unit is one map pixel. A hull is 24
// long and at most 13 wide.
//
// Vertex: position 3, normal 3, material 1, outward 2.

// Materials: 0 ceramic/plate, 1 side paint, 2 dark trim, 3 glass (lit),
// 4 reactor glow, 5 nozzle glow, 6 bright metal edge.

function area(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function triangulate(p) {
  const idx = p.map((_, i) => i), out = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 500) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(p[a], p[b], p[c]) <= 1e-6) continue;
      const inside = idx.some((j) => j !== a && j !== b && j !== c
        && cross(p[a], p[b], p[j]) >= 0 && cross(p[b], p[c], p[j]) >= 0 && cross(p[c], p[a], p[j]) >= 0);
      if (inside) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx.slice());
  return out;
}

// Each corner moved `d` inward along its two edges.
function inset(p, d) {
  return p.map((v, i) => {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length];
    const n = (u, w) => { const dx = w[0] - u[0], dy = w[1] - u[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    const n1 = n(a, v), n2 = n(v, c);
    const k = Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [v[0] + ((n1[0] + n2[0]) / k) * d, v[1] + ((n1[1] + n2[1]) / k) * d];
  });
}

function builder() {
  const v = [];
  const push = (p, n, m) => {
    const l = Math.hypot(p[0] * 0.45, p[1]) || 1;
    v.push(p[0], p[1], p[2], n[0], n[1], n[2], m, (p[0] * 0.45) / l, p[1] / l);
  };
  const tri = (a, b, c, m) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((x) => x / l);
    if (n[2] < 0) n = n.map((x) => -x);
    push(a, n, m); push(b, n, m); push(c, n, m);
  };
  // A plate: an outline raised from z to z+h with a sloped edge `bevel` wide.
  const plate = (outline, z, h, bevel, top, side = top) => {
    const p = area(outline) < 0 ? outline.slice().reverse() : outline;
    const q = inset(p, bevel);
    const low = p.map(([x, y]) => [x, y, z]), high = q.map(([x, y]) => [x, y, z + h]);
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length;
      tri(low[i], low[j], high[j], side);
      tri(low[i], high[j], high[i], side);
    }
    for (const [a, b, c] of triangulate(q)) tri(high[a], high[b], high[c], top);
  };
  // A smooth half ellipsoid.
  const dome = (cx, cy, cz, rx, ry, rz, m, us = 10, vs = 3) => {
    const at = (i, j) => {
      const a = (i / us) * Math.PI * 2, b = (j / vs) * Math.PI / 2;
      const nx = Math.cos(a) * Math.cos(b), ny = Math.sin(a) * Math.cos(b), nz = Math.sin(b);
      const n = [nx / rx, ny / ry, nz / rz], l = Math.hypot(...n) || 1;
      return [[cx + nx * rx, cy + ny * ry, cz + nz * rz], n.map((x) => x / l)];
    };
    for (let i = 0; i < us; i++) {
      for (let j = 0; j < vs; j++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        for (const [p, n] of [a, b, c, a, c, d]) push(p, n, m);
      }
    }
  };
  return { v, plate, dome };
}

const mirror = (p) => p.map(([x, y]) => [x, -y]);
const both = (fn, outline, ...rest) => { fn(outline, ...rest); fn(mirror(outline), ...rest); };

// Blue, "Warden": a broad hammer bow, an armoured midship, swept wings and
// two long engine pods.
function warden() {
  const { v, plate, dome } = builder();
  // keel: a broad armoured midship, stepped up to a spine
  plate([[7, -2.0], [7, 2.0], [2, 2.6], [-3, 3.0], [-9, 2.0], [-9, -2.0], [-3, -3.0], [2, -2.6]], 0, 2.3, 0.9, 0, 2);
  plate([[5.5, -1.1], [5.5, 1.1], [-7, 1.6], [-7, -1.6]], 2.1, 0.9, 0.35, 2);
  // wings out to the pods
  both(plate, [[2.0, 2.0], [-2.2, 5.4], [-6.8, 5.4], [-5.6, 2.2]], 0.2, 1.3, 0.55, 1, 6);
  both(plate, [[-1.6, 3.0], [-3.0, 4.2], [-5.4, 4.2], [-4.6, 2.9]], 1.3, 0.5, 0.15, 0);
  // hammer bow: a broad blunt prow across the front
  plate([[12, -2.2], [12, 2.2], [11.0, 5.2], [9.4, 6.4], [7.2, 6.2], [6.2, 2.4], [6.2, -2.4], [7.2, -6.2], [9.4, -6.4], [11.0, -5.2]], 0.5, 2.3, 0.9, 0, 6);
  both(plate, [[10.8, 2.6], [9.9, 5.0], [8.8, 5.4], [7.6, 5.2], [7.3, 2.6]], 2.5, 0.7, 0.2, 1);
  plate([[11.7, -1.7], [11.7, 1.7], [10.7, 1.7], [10.7, -1.7]], 2.6, 0.6, 0.15, 3);
  dome(7.8, 0, 2.7, 2.3, 1.5, 1.6, 3);
  // engine pods
  for (const y of [-4.6, 4.6]) {
    dome(-6.4, y, 0.4, 4.9, 1.8, 2.8, 0);
    plate([[-4.6, y - 1.3], [-4.6, y + 1.3], [-6.4, y + 1.55], [-6.4, y - 1.55]], 2.4, 1.0, 0.35, 1);
    plate([[-9.8, y - 1.5], [-9.8, y + 1.5], [-11.8, y + 1.15], [-11.8, y - 1.15]], 0.4, 1.9, 0.4, 2);
    plate([[-11.2, y - 0.9], [-11.2, y + 0.9], [-12, y + 0.8], [-12, y - 0.8]], 1.6, 1.2, 0.2, 5);
  }
  // spine fin and lamp
  plate([[0.5, -0.45], [0.5, 0.45], [-8.5, 0.75], [-8.5, -0.75]], 2.8, 2.0, 0.25, 1, 6);
  dome(2.6, 0, 3.0, 1.1, 0.9, 0.9, 4, 8, 3);
  return new Float32Array(v);
}

// Red, "Reaver": two long claws reaching past the bow with open space between
// them, an armoured heart and one great drive.
function reaver() {
  const { v, plate, dome } = builder();
  both(plate, [[-6, 3.0], [-5.5, 6.0], [1, 6.5], [6.5, 5.6], [12, 2.7], [6, 3.7], [1.5, 3.4], [-2, 2.4]], 0.3, 2.0, 0.7, 1, 2);
  both(plate, [[-3.5, 4.3], [1, 5.0], [6, 4.6], [10, 3.2], [5.5, 4.2], [0, 4.1]], 2.1, 0.7, 0.15, 6);
  // the heart
  plate([[4.2, 0], [1.2, 3.0], [-5, 3.9], [-9.4, 2.7], [-9.4, -2.7], [-5, -3.9], [1.2, -3.0]], 0.8, 2.3, 1.0, 2, 6);
  plate([[3.0, 0], [0.4, 1.9], [-6.6, 2.4], [-8.4, 0], [-6.6, -2.4], [0.4, -1.9]], 2.9, 0.9, 0.55, 1);
  dome(-1.0, 0, 3.6, 1.8, 1.45, 1.6, 4);
  // rear spurs
  both(plate, [[-4.5, 3.3], [-9.5, 6.4], [-12, 6.4], [-9, 2.8]], 0.2, 1.3, 0.45, 1, 6);
  // drive
  plate([[-8, -2.6], [-8, 2.6], [-11.4, 2.2], [-11.4, -2.2]], 0.4, 2.4, 0.55, 2);
  plate([[-10.8, -1.8], [-10.8, 1.8], [-12, 1.6], [-12, -1.6]], 2.0, 1.2, 0.2, 5);
  // bridge slit
  plate([[-4, -0.5], [-4, 0.5], [-7, 0.7], [-7, -0.7]], 3.5, 0.8, 0.15, 3);
  return new Float32Array(v);
}

export const SHIPS = [warden(), reaver()];
export const STRIDE = 9;
// Where each hull's drives are: [x, y, width].
export const DRIVES = [[[-12, -4.6, 1.7], [-12, 4.6, 1.7]], [[-12, 0, 3.0]]];
