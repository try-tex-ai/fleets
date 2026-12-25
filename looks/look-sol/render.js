const TAU = Math.PI * 2;
const colors = {
  blue: { light: '#93f8ff', rgb: '65,222,255', metal: '#549cba', shade: '#10283c' },
  red: { light: '#ffd2a0', rgb: '255,113,68', metal: '#ac4e3b', shade: '#401d29' },
  neutral: { light: '#d8dcec', rgb: '169,177,202', metal: '#686e80', shade: '#272937' },
};
const clamp = x => Math.min(1, Math.max(0, x));
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const a = x - i, b = y - j;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const n = i + j * 157;
  const top = hash(n) * (1 - u) + hash(n + 1) * u;
  const bottom = hash(n + 157) * (1 - u) + hash(n + 158) * u;
  return top * (1 - v) + bottom * v;
}
function cloud(x, y) {
  return noise(x, y) * .55 + noise(x * 2.15, y * 2.15) * .27
    + noise(x * 4.6, y * 4.6) * .12 + noise(x * 10.3, y * 10.3) * .06;
}
function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}
function texture(width, height, sample) {
  const c = surface(width, height);
  const pixels = c.createImageData(width, height);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const rgba = sample(x, y);
      pixels.data.set(rgba, i);
    }
  }
  c.putImageData(pixels, 0, 0);
  return c.canvas;
}
function disc(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}
function glow(c, x, y, r, rgb, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${clamp(alpha)})`);
  g.addColorStop(.27, `rgba(${rgb},${clamp(alpha * .4)})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function sky() {
  const c = surface(1280, 720);
  const nebula = texture(640, 360, (x, y) => {
    const spine = y - 223 + x * .19 + 19 * Math.sin(x / 110);
    const band = Math.exp(-Math.abs(spine) / 54);
    const warp = cloud(x / 100, y / 85);
    const gas = cloud(x / 73 + warp * 3.4, y / 37 + warp * 4.5);
    const folds = cloud(x / 44 + gas * 2.6, y / 13 + warp * 6);
    const veil = Math.pow(clamp((folds - .39) * 1.67), 2.5) * band;
    const seam = Math.exp(-Math.abs(spine + 22 + 23 * Math.sin(x / 49)) / 22) * veil;
    const filament = Math.pow(clamp((gas - .28) * 1.52), 2) * band;
    const dust = Math.exp(-Math.abs(spine + (warp - .5) * 110) / 11) * .48;
    const rim = Math.exp(-Math.abs(spine - 36) / 37) * warp;
    const grain = hash(x + y * 640) * 2;
    return [5 + grain + 160 * filament * (1 - dust) + 24 * rim + 180 * seam,
      7 + grain + 52 * filament * (1 - dust) + 16 * rim + 101 * seam,
      17 + grain + 98 * filament * (1 - dust) + 48 * rim + 76 * seam, 255];
  });
  c.drawImage(nebula, 0, 0, 1280, 720);
  for (let i = 0; i < 1600; i++) {
    const x = hash(i * 3) * 1280, y = hash(i * 3 + 1) * 720, b = hash(i * 3 + 2);
    c.fillStyle = `rgba(223,229,255,${b ** 3 * .64})`;
    const r = .2 + b ** 5 * .85;
    disc(c, x, y, r);
    c.fill();
    if (i % 101 === 0) {
      glow(c, x, y, 8, '177,165,255', .65);
      c.fillStyle = '#d9deff';
      c.fillRect(x - 2.8, y - .22, 5.6, .44);
      c.fillRect(x - .22, y - 2.8, .44, 5.6);
    }
  }
  glow(c, 362, 158, 112, '255,165,121', .32);
  glow(c, 362, 158, 21, '255,203,165', .9);
  c.fillStyle = '#fff0d9';
  c.fillRect(344, 157.65, 36, .7);
  c.fillRect(361.55, 151, .9, 14);
  return c.canvas;
}

const minerals = [
  [90, 188, 200], [213, 133, 95], [167, 156, 232],
  [192, 180, 156], [228, 124, 86], [155, 190, 209],
  [146, 180, 139], [189, 149, 175], [217, 159, 112],
];
function globe(id) {
  const tint = minerals[id % minerals.length];
  const giant = id === 8 || id === 2 || id === 6;
  const size = 272;
  return texture(size, size, (px, py) => {
    const x = (px + .5 - size / 2) / (size / 2);
    const y = (py + .5 - size / 2) / (size / 2);
    const rr = x * x + y * y;
    if (rr >= 1) return [0, 0, 0, 0];
    const z = Math.sqrt(1 - rr);
    const lon = Math.atan2(x, z), lat = Math.asin(y * .94 + x * .25);
    const u = lon * 3.8 + id * 29, v = lat * 3.8 + id * 9;
    const warp = cloud(u, v);
    const terrain = cloud(u + warp * 3.8, v + warp * 2.4);
    const fine = noise(u * 28, v * 28);
    const strata = Math.sin(lat * 71 + warp * 6 + Math.sin(lat * 21) * 1.8);
    const ridge = Math.pow(1 - Math.abs(terrain - .49) * 2, 12);
    const pigment = giant ? .34 + strata * .13 + terrain * .73 + fine * .12
      : .22 + terrain * .82 + ridge * .32 + fine * .1;
    const cloudCover = clamp((cloud(u * 1.1 + 47, v * 2.6) - .56) * 4.5);
    const incidence = -.53 * x - .65 * y + .54 * z;
    const light = .06 + .94 * Math.pow(clamp(incidence), .8);
    const air = (1 - z) ** 4 * (.14 + .86 * clamp(incidence + .24));
    const night = clamp(-incidence * 3 + .12);
    const cities = giant ? 0 : night * clamp((fine - .72) * 4) * clamp((ridge - .45) * 2);
    const glint = giant ? 0 : (1 - clamp(Math.hypot(x + .28, y + .36) * 2.4)) ** 4;
    return tint.map((value, channel) => value * pigment * light
      + cloudCover * light * (giant ? 45 : 105) + glint * 44
      + air * [148, 188, 222][channel] + cities * [140, 99, 53][channel] + [7, 8, 18][channel])
      .concat(clamp((1 - Math.sqrt(rr)) * size / 2) * 255);
  });
}

function polygon(c, points, color) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function plate(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function hull(side) {
  const { light, metal, shade } = colors[side];
  const c = surface(144, 78);
  c.scale(6, 6);
  c.translate(12, 6.5);
  const alloy = c.createLinearGradient(0, -6.5, 0, 6.5);
  alloy.addColorStop(0, '#ecf5ff');
  alloy.addColorStop(.26, metal);
  alloy.addColorStop(.5, shade);
  alloy.addColorStop(.66, metal);
  alloy.addColorStop(1, '#0d101b');

  if (side === 'red') {
    // A split prow with armored rails around a recessed bridge.
    polygon(c, [[-12,-3],[-8,-6.5],[9,-6.5],[12,-4.5],[12,-2.6],
      [4,-2.1],[4,2.1],[12,2.6],[12,4.5],[9,6.5],[-8,6.5],[-12,3]], alloy);
    plate(c, -7, -5.6, 16, .8, light);
    plate(c, -6, 4.2, 15, .85, '#f19672');
    polygon(c, [[-9,-2.3],[-5,-3.5],[2,-2.7],[5,0],[2,2.7],[-8,2.8]], shade);
    plate(c, -4, -1.4, 6, 1.5, light);
    plate(c, 6, -3.8, 5, 1, '#fff2d7');
    plate(c, 6, 2.9, 5, 1, '#e49970');
    plate(c, -12, -2, 2, 4, light);
  } else {
    // A long keel and separate aft nacelles on a transverse spar.
    polygon(c, [[-10,-2.7],[-5,-3.9],[6,-3.2],[12,-1.8],[12,1.7],
      [6,3],[-5,3.6],[-10,2.5]], alloy);
    plate(c, -7, -5.1, 4, 10.2, shade);
    for (const y of [-6.5, 3.5]) {
      polygon(c, [[-12,y+.45],[-10,y],[-2,y],[-.3,y+1.5],[-2.4,y+3.65],[-12,y+3.65]], alloy);
      plate(c, -12, y+.74, 2.1, 1.6, light);
      plate(c, -9, y+.28, 6, .72, light);
      plate(c, -9.4, y+1.4, 1.15, 1.7, shade);
      plate(c, -7.3, y+1.4, 1.15, 1.7, shade);
    }
    polygon(c, [[-3,-2.5],[3,-2.5],[7,-1.1],[6,.8],[-3,.8]], '#132536');
    plate(c, -.5, -2.05, 4.8, 1.1, light);
    plate(c, 8, -.9, 4, .65, '#f3fcff');
    plate(c, -7, 1.7, 8, .8, metal);
  }
  return c.canvas;
}

function plume(side) {
  const { rgb, light } = colors[side];
  const c = surface(192, 60);
  c.scale(6, 6);
  c.translate(31, 5);
  const g = c.createLinearGradient(0, 0, -30, 0);
  g.addColorStop(0, light);
  g.addColorStop(.18, `rgba(${rgb},.58)`);
  g.addColorStop(.5, `rgba(${rgb},.19)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  glow(c, -.9, 0, 4.8, rgb, .54);
  polygon(c, [[1,-.75],[-4,-1.05],[-30,0],[-8,.73],[1,.75]], g);
  return c.canvas;
}

function exhaust(c, ship, tick, image) {
  const phase = tick * .36 + ship.id * 1.7;
  const length = (ship.planet === null ? 25 : 15) + 2.5 * Math.sin(phase);
  c.globalAlpha = .82 + .16 * Math.sin(phase * .83);
  const x = -11.6 - length * 31 / 32;
  if (ship.side === 'red') {
    c.drawImage(image, x, -4.25, length, 8.5);
  } else {
    c.drawImage(image, x, -8.5, length, 7.2);
    c.drawImage(image, x, 1, length, 7.2);
  }
  c.globalAlpha = 1;
}

function orbit(c, p) {
  const { rgb } = colors[p.owner];
  c.save();
  c.translate(p.x, p.y);
  const r = p.radius;
  c.strokeStyle = `rgba(${rgb},.22)`;
  c.lineWidth = .7;
  disc(c, 0, 0, r + 13);
  c.stroke();
  c.strokeStyle = `rgba(${rgb},.58)`;
  c.lineWidth = 1.2;
  const parts = p.owner === 'red' ? 4 : p.owner === 'blue' ? 2 : 8;
  for (let i = 0; i < parts; i++) {
    const a = i * TAU / parts - Math.PI / 4;
    c.beginPath();
    c.arc(0, 0, r + 11, a, a + TAU / parts * .53);
    c.stroke();
  }
  c.restore();
}

function strength(c, p) {
  if (p.strength >= p.maxStrength) return;
  c.strokeStyle = `rgba(${colors[p.owner].rgb},.88)`;
  c.lineWidth = 2.15;
  c.beginPath();
  c.arc(p.x, p.y, p.radius + 5, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p.strength / p.maxStrength));
  c.stroke();
}

function planetArt(p) {
  const extent = Math.ceil(p.radius * 2);
  const c = surface(extent * 6, extent * 6);
  c.scale(3, 3);
  c.translate(extent, extent);
  const ringed = p.id === 8 || p.id === 2 || p.id === 6;
  if (ringed) rings(c, p, false);
  c.drawImage(globe(p.id), -p.radius, -p.radius, 2 * p.radius, 2 * p.radius);
  if (ringed) rings(c, p, true);
  return { image: c.canvas, extent };
}

function planet(c, p, { image, extent }, halo) {
  const r = p.radius;
  c.globalAlpha = .36;
  c.drawImage(halo, p.x - r * 2.33, p.y - r * 2.31, r * 4.2, r * 4.2);
  c.globalAlpha = 1;
  orbit(c, p);
  c.drawImage(image, p.x - extent, p.y - extent, extent * 2, extent * 2);
}

function haloArt(rgb) {
  const c = surface(144, 144);
  glow(c, 72, 72, 72, rgb, .59);
  return c.canvas;
}
function rings(c, p, near) {
  c.save();
  c.rotate(p.id === 6 ? .3 : -.23);
  c.scale(1, .34);
  const r = p.radius;
  for (let i = 0; i < 19; i++) {
    const radius = r * (1.23 + i * .033 + (i > 8 ? .055 : 0));
    c.strokeStyle = `rgba(221,183,155,${(.10 + hash(i + p.id * 20) * .24) * (near ? 1 : .58)})`;
    c.lineWidth = r * .028;
    c.beginPath();
    c.arc(0, 0, radius, near ? 0 : Math.PI, near ? Math.PI : TAU);
    c.stroke();
  }
  c.restore();
}

// Draw the scoreboard numerals as strokes so the replay carries its own glyphs.
const digits = [
  'M 3 0 H 9 Q 12 0 12 4 V 18 Q 12 22 9 22 H 3 Q 0 22 0 18 V 4 Q 0 0 3 0 Z',
  'M 2 4 L 6 0 V 22 M 1 22 H 11',
  'M 0 4 Q 0 0 4 0 H 8 Q 12 0 12 4 V 7 Q 12 9 9 11 L 0 19 V 22 H 12',
  'M 0 2 Q 2 0 5 0 H 8 Q 12 0 12 4 V 6 Q 12 10 7 10 H 4 M 7 10 Q 12 10 12 14 V 18 Q 12 22 8 22 H 4 Q 1 22 0 20',
  'M 9 0 L 0 14 V 16 H 12 M 10 7 V 22',
  'M 12 0 H 1 V 10 H 8 Q 12 10 12 14 V 18 Q 12 22 8 22 H 4 Q 1 22 0 20',
  'M 11 1 Q 0 -2 0 9 V 18 Q 0 22 4 22 H 8 Q 12 22 12 18 V 14 Q 12 10 8 10 H 4 Q 1 10 0 13',
  'M 0 0 H 12 V 3 L 4 22',
  'M 4 10 Q 0 10 0 6 V 4 Q 0 0 4 0 H 8 Q 12 0 12 4 V 6 Q 12 10 8 10 H 4 Q 0 10 0 14 V 18 Q 0 22 4 22 H 8 Q 12 22 12 18 V 14 Q 12 10 8 10',
  'M 1 21 Q 12 25 12 13 V 4 Q 12 0 8 0 H 4 Q 0 0 0 4 V 8 Q 0 12 4 12 H 8 Q 11 12 12 9',
].map(path => new Path2D(path));

function drawNumber(c, number, x, y) {
  const characters = String(number);
  c.save();
  c.translate(x - (characters.length * 17 - 5) / 2, y - 11);
  c.strokeStyle = '#f7f8ff';
  c.lineWidth = 3.2;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const digit of characters) {
    c.stroke(digits[digit]);
    c.translate(17, 0);
  }
  c.restore();
}

function shield(c, p) {
  c.lineWidth = 2.3;
  c.strokeStyle = colors[p.owner].light;
  disc(c, p.x, p.y, p.radius + 18);
  c.stroke();
}

function badge(c, x, y, count, side, w) {
  const { light, rgb } = colors[side];
  c.fillStyle = 'rgba(6,9,19,.92)';
  c.strokeStyle = `rgba(${rgb},.75)`;
  c.lineWidth = 1.15;
  c.beginPath();
  c.roundRect(x - w / 2, y - 16, w, 32, side === 'blue' ? 16 : side === 'red' ? 3 : 8);
  c.fill();
  c.stroke();
  const marker = x - w / 2 + 11;
  if (side === 'red') polygon(c, [[marker,y-5],[marker+5,y],[marker,y+5],[marker-5,y]], light);
  else {
    disc(c, marker, y, side === 'blue' ? 4.2 : 2.6);
    c.fillStyle = light;
    c.fill();
  }
  drawNumber(c, count, x + 7, y);
}

function labels(c, p, counts, left, top, width) {
  const bottom = top + width * 9 / 16;
  const right = left + width;
  if (p.x < left || p.x > right || p.y < top || p.y > bottom) return;
  const sides = [p.owner, ...Object.keys(counts).filter(side => side !== p.owner && counts[side] > 0)];
  const widths = sides.map(side => counts[side] >= 100 ? 78 : 61);
  const span = widths.reduce((sum, w) => sum + w, (sides.length - 1) * 4);
  const y = Math.max(top + 20, p.y - p.radius - 15);
  let x = Math.max(left + 4, Math.min(p.x - widths[0] / 2, right - span - 4));
  for (const [i, side] of sides.entries()) {
    badge(c, x + widths[i] / 2, y, counts[side], side, widths[i]);
    x += widths[i] + 4;
  }
}

function tally(c, side, x, ships, planets, image) {
  const { rgb, light } = colors[side];
  const top = 21;
  c.beginPath();
  c.roundRect(x, top, 150, 38, side === 'blue' ? 19 : 4);
  c.fillStyle = 'rgba(6,9,19,.89)';
  c.fill();
  c.strokeStyle = `rgba(${rgb},.58)`;
  c.lineWidth = 1;
  c.stroke();
  c.drawImage(image, x + 9, top + 11, 30, 16.25);
  drawNumber(c, ships, x + 64, top + 19);

  c.strokeStyle = `rgba(${rgb},.52)`;
  c.beginPath();
  c.moveTo(x + 93, top + 6);
  c.lineTo(x + 93, top + 32);
  c.stroke();
  c.fillStyle = light;
  disc(c, x + 108, top + 19, 6.2);
  c.fill();
  c.fillStyle = colors[side].shade;
  disc(c, x + 110, top + 17, 4.6);
  c.fill();
  drawNumber(c, planets, x + 130, top + 19);
}

function fire(c, e, age, planets) {
  if (e.type === 'shot') {
    if (age >= 9) return;
    const { rgb, light } = colors[e.side];
    const t = age / 9;
    const dx = e.tx - e.x, dy = e.ty - e.y;
    const head = Math.min(1, .25 + t * 2.2), tail = Math.max(0, head - .34);
    c.globalAlpha = 1 - t;
    c.beginPath();
    c.moveTo(e.x + dx * tail, e.y + dy * tail);
    c.lineTo(e.x + dx * head, e.y + dy * head);
    c.strokeStyle = `rgba(${rgb},.45)`;
    c.lineWidth = 4;
    c.stroke();
    c.strokeStyle = light;
    c.lineWidth = 1.15;
    c.stroke();
    c.globalAlpha = 1;
    if (head === 1) glow(c, e.tx, e.ty, 8, rgb, (1 - t) * .75);
    return;
  }

  const capture = e.type === 'captured';
  const p = capture ? planets[e.planet] : e;
  const life = capture ? 110 : 88;
  if (age >= life) return;
  const t = age / life, kick = 1 - Math.exp(-age / 13);
  const { light, rgb } = colors[capture ? e.to : e.side];
  const scale = capture ? p.radius * 2.4 : 24;
  const core = Math.exp(-age / (capture ? 15 : 8));
  glow(c, p.x, p.y, scale * (1.1 + kick), rgb, core * .95);
  glow(c, p.x, p.y, scale * (.35 + kick * .32), '255,229,169', core);
  if (core > .04) {
    const flare = scale * (.65 + kick) * core;
    const streak = c.createLinearGradient(p.x - flare, p.y, p.x + flare, p.y);
    streak.addColorStop(0, `rgba(${rgb},0)`);
    streak.addColorStop(.43, `rgba(${rgb},.38)`);
    streak.addColorStop(.5, '#fff6dd');
    streak.addColorStop(.57, `rgba(${rgb},.38)`);
    streak.addColorStop(1, `rgba(${rgb},0)`);
    polygon(c, [[p.x-flare,p.y],[p.x,p.y-flare*.11],[p.x+flare,p.y],
      [p.x,p.y+flare*.11]], streak);
  }
  c.strokeStyle = `rgba(${rgb},${(1 - t) ** 3 * .72})`;
  c.lineWidth = capture ? 2.8 : .75;
  disc(c, p.x, p.y, Math.max(.1, (capture ? p.radius : 1) + scale * (kick + t * .44)));
  c.stroke();

  if (capture) {
    const crown = Math.exp(-age / 26);
    const halo = c.createRadialGradient(p.x, p.y, p.radius * .54, p.x, p.y, p.radius * 1.47);
    halo.addColorStop(0, `rgba(${rgb},0)`);
    halo.addColorStop(.44, `rgba(${rgb},${crown * .16})`);
    halo.addColorStop(.51, `rgba(${rgb},${crown * .73})`);
    halo.addColorStop(.65, `rgba(${rgb},${crown * .17})`);
    halo.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = halo;
    disc(c, p.x, p.y, p.radius * 1.47);
    c.fill();
    c.strokeStyle = `rgba(${rgb},${crown * .6})`;
    c.lineWidth = 1;
    disc(c, p.x, p.y, p.radius + scale * (.22 + kick * .56));
    c.stroke();
  }

  const seed = (e.ship ?? e.planet) * 63;
  for (let i = 0; i < (capture ? 64 : 17); i++) {
    const k = seed + i * 10;
    const a = hash(k) * TAU;
    const speed = .25 + hash(k + 1) * 1.1;
    const distance = scale * speed * (kick * .54 + t * 1.5);
    const x = p.x + Math.cos(a) * distance, y = p.y + Math.sin(a) * distance;
    const length = (.7 + hash(k + 2) * 4.8) * (capture ? 2 : 1) * (1 - t);
    c.globalAlpha = (1 - t) ** (.8 + hash(k + 3) * 1.6);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - Math.cos(a) * length, y - Math.sin(a) * length);
    c.lineWidth = .55 + hash(k + 4) * 1.1;
    c.strokeStyle = i % 4 === 0 ? '#fff1c0' : light;
    c.stroke();
    if (i % 5 === 0) {
      const spin = age * (.1 + hash(k + 5) * .15) + a;
      c.save();
      c.translate(x, y);
      c.rotate(spin);
      polygon(c, [[-2.4,-.6],[.9,-1.05],[2.6,.55],[-.7,.9]], light);
      c.restore();
    }
  }
  c.globalAlpha = 1;
}

export function makeRenderer(canvas, planets) {
  const c = canvas.getContext('2d', { alpha: false });
  const background = sky();
  const backdrop = surface(1, 1);
  let backdropKey;
  const globes = planets.map(planetArt);
  const halos = Object.fromEntries(Object.entries(colors).map(([side, color]) => [side, haloArt(color.rgb)]));
  const plumes = Object.fromEntries(Object.keys(colors).map(side => [side, plume(side)]));
  const hulls = Object.fromEntries(Object.keys(colors).map(side => [side, hull(side)]));
  return (state, [left, top, width], effects) => {
    const box = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width * devicePixelRatio));
    const h = Math.max(1, Math.round(box.height * devicePixelRatio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = w / width, sy = h / (width * 9 / 16);
    const key = [w, h, left, top, width, ...state.planets.map(p => p.owner)].join('/');
    if (key !== backdropKey) {
      if (backdrop.canvas.width !== w || backdrop.canvas.height !== h) {
        backdrop.canvas.width = w;
        backdrop.canvas.height = h;
      }
      backdrop.setTransform(scale, 0, 0, sy, -left * scale, -top * sy);
      backdrop.drawImage(background, 0, 0);
      for (const p of state.planets) planet(backdrop, p, globes[p.id], halos[p.owner]);
      backdropKey = key;
    }
    c.resetTransform();
    c.drawImage(backdrop.canvas, 0, 0);
    c.setTransform(scale, 0, 0, sy, -left * scale, -top * sy);
    for (const p of state.planets) strength(c, p);

    const totals = { blue: 0, red: 0, neutral: 0 };
    const counts = state.planets.map(() => ({ blue: 0, red: 0, neutral: 0 }));
    for (const s of state.ships) {
      totals[s.side]++;
      if (s.planet !== null) counts[s.planet][s.side]++;
      if (s.hidden || s.x < left - 55 || s.x > left + width + 55
          || s.y < top - 55 || s.y > top + width * 9 / 16 + 55) continue;
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.heading);
      exhaust(c, s, state.tick, plumes[s.side]);
      c.drawImage(hulls[s.side], -12, -6.5, 24, 13);
      c.restore();
    }

    for (const e of effects) {
      const p = e.type === 'captured' ? state.planets[e.planet] : e;
      const margin = e.type === 'captured' ? 165 : 75;
      if (p.x < left - margin || p.x > left + width + margin
          || p.y < top - margin || p.y > top + width * 9 / 16 + margin) continue;
      fire(c, e, state.tick - e.tick, state.planets);
    }
    for (const p of state.planets) {
      if (p.shield) shield(c, p);
      labels(c, p, counts[p.id], left, top, width);
    }
    if (width === 1280 && left === 0 && top === 0) {
      const owned = { blue: 0, red: 0, neutral: 0 };
      for (const p of state.planets) owned[p.owner]++;
      tally(c, 'blue', 22, totals.blue, owned.blue, hulls.blue);
      tally(c, 'red', 1108, totals.red, owned.red, hulls.red);
    }
  };
}
