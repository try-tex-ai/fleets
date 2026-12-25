// Every shader of this look, in GLSL ES 3.00. Each program is made and used
// once before the page says it is ready.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const COMMON = `
#define PI 3.14159265359
#define TAU 6.28318530718

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    s += a * vnoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float sdCapsule(vec2 p, vec2 a, vec2 b, float r) {
  return sdSeg(p, a, b) - r;
}
float sdCircle(vec2 p, float r) {
  return length(p) - r;
}
float sdBoxR(vec2 p, vec2 c, vec2 h, float a) {
  vec2 q = rot(-a) * (p - c);
  vec2 d = abs(q) - h;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float sdBoxRound(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = p - c;
  vec2 d = abs(q) - h + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
float sdQuad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  vec2 v[4] = vec2[4](a, b, c, d);
  float best = 1e9;
  int crossings = 0;
  for (int i = 0; i < 4; i++) {
    vec2 pa = v[i], pb = v[(i + 1) & 3];
    vec2 e = pb - pa;
    vec2 w = p - pa;
    float t = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    vec2 q = w - e * t;
    best = min(best, dot(q, q));
    if (((pa.y > p.y) != (pb.y > p.y)) && (p.x < (pb.x - pa.x) * (p.y - pa.y) / (pb.y - pa.y) + pa.x)) crossings++;
  }
  float dist = sqrt(best);
  return (crossings == 1) ? -dist : dist;
}
float sdTri(vec2 p, vec2 a, vec2 b, vec2 c) {
  return sdQuad(p, a, b, c, c);
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float lineMask(float d, float w, float aa) {
  return 1.0 - smoothstep(w, w + aa, abs(d));
}
`;

// The vertex shader of an instanced quad: corner 0 is the quad's corner and
// the rest is one value per instance. Each pass fills in its own attributes.
const QUAD_PARS = `
layout(location = 0) in vec2 aCorner;
uniform vec4 uView;   // centre x, centre y, half width, half height (map units)
uniform float uPixel; // map units in one dot
`;

// ---------------------------------------------------------------- background
// Space itself, drawn at half resolution: a deep field, two nebulae, a far
// galaxy and a dust lane. In world space, so a close-up shows more of it.
export const NEBULA_FRAG = HEAD + COMMON + `
uniform vec4 uView;
uniform vec2 uOut;
uniform float uSeed;
out vec4 outColor;

void main() {
  vec2 world = uView.xy + (gl_FragCoord.xy / uOut - 0.5) * 2.0 * uView.zw;
  vec2 p = world * 0.001;

  // The deep field: darkest away from the light.
  vec3 deep = mix(vec3(0.003, 0.004, 0.010), vec3(0.008, 0.013, 0.032), smoothstep(-1.0, 1.0, -p.x * 1.2 - p.y * 1.4));

  // Two clouds, one cold and one burning, folded into filaments.
  float n1 = fbm(p * 1.7 + vec2(3.1, 1.7), 5);
  float n2 = fbm(p * 3.9 + vec2(-2.4, 5.3), 4);
  float n3 = fbm(p * 11.0 + vec2(8.0, -3.0), 3);
  float cold = pow(smoothstep(0.52, 1.05, n1 * 0.75 + n2 * 0.45), 2.2);
  float warm = pow(smoothstep(0.56, 1.08, n2 * 0.8 + n1 * 0.4), 2.2);
  float filament = pow(smoothstep(0.66, 0.98, n3 * 0.6 + n2 * 0.6), 1.6);
  float dust = smoothstep(0.45, 0.85, fbm(p * 2.3 + vec2(11.0, 2.0), 3));

  vec3 col = deep;
  col += vec3(0.020, 0.070, 0.100) * cold * 0.55;
  col += vec3(0.120, 0.042, 0.020) * warm * 0.32;
  col += vec3(0.06, 0.10, 0.16) * filament * 0.12;
  col *= 1.0 - dust * 0.62;

  // A far galaxy, small and tilted, in the upper right of the map.
  vec2 g = rot(-0.55) * (world - vec2(1050.0, 120.0));
  g.y /= 0.32;
  float gr = length(g) / 210.0;
  float disc = exp(-gr * 2.4) * 0.9;
  float core = exp(-gr * 11.0) * 2.2;
  float lanes = 0.65 + 0.35 * vnoise(vec2(gr * 9.0, 2.0));
  col += vec3(0.14, 0.12, 0.10) * disc * lanes * 0.35;
  col += vec3(0.42, 0.38, 0.33) * core * 0.30;

  // A last breath of light from the upper left, where the sun is.
  col += vec3(0.014, 0.017, 0.024) * smoothstep(1.0, -0.4, length((world - vec2(120.0, 60.0)) / 900.0));
  col += (hash21(gl_FragCoord.xy) - 0.5) * 0.006;
  outColor = vec4(max(col, 0.0), 1.0);
}
`;

export const FULL_VERT = HEAD + `
out vec2 vUV;
void main() {
  vec2 p = vec2(gl_VertexID == 0 ? -1.0 : (gl_VertexID == 1 ? 3.0 : -1.0),
                gl_VertexID == 2 ? 3.0 : -1.0);
  vUV = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Stars, drawn on top of the nebula at full resolution: they are at infinity,
// so they keep their size however close the camera looks.
export const STARS_FRAG = HEAD + COMMON + `
uniform sampler2D uNebula;
uniform vec2 uScreen;
uniform vec4 uView;
uniform float uPixel;
in vec2 vUV;
out vec4 outColor;

vec3 starLayer(vec2 sp, float cells, float seed) {
  vec2 g = sp / cells;
  vec2 id = floor(g);
  vec2 f = fract(g);
  float h = hash21(id + seed);
  vec2 at = vec2(hash21(id + seed + 1.7), hash21(id + seed + 4.3)) * 0.7 + 0.15;
  float d = length(f - at);
  float mag = pow(hash21(id + seed + 9.1), 9.0);
  float size = mix(0.035, 0.11, mag);
  float i = smoothstep(size, 0.0, d) * (0.06 + 1.15 * mag);
  // A cross on the brightest few.
  float cross = step(0.86, h) * (exp(-abs(f.x - at.x) * 90.0) * exp(-abs(f.y - at.y) * 9.0)
                               + exp(-abs(f.y - at.y) * 90.0) * exp(-abs(f.x - at.x) * 9.0)) * 0.9;
  vec3 tint = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.82, 0.62), hash21(id + seed + 2.2));
  return tint * (i + cross * mag);
}

void main() {
  vec3 col = texture(uNebula, vUV).rgb;
  // A little parallax: the stars shift a hair as the camera moves.
  vec2 par = (uView.xy - vec2(640.0, 360.0)) / 1280.0 * 0.6;
  vec2 sp = gl_FragCoord.xy + par * uScreen;
  col += starLayer(sp, 210.0, 1.0) * 0.55;
  col += starLayer(sp, 97.0, 7.0) * 0.75;
  col += starLayer(sp, 41.0, 13.0) * 1.0;
  outColor = vec4(col, 1.0);
}
`;

// ------------------------------------------------------------------- planets
export const PLANET_VERT = HEAD + QUAD_PARS + `
layout(location = 1) in vec4 aPos;    // x, y, radius, owner
layout(location = 2) in vec4 aInfo;    // size, seed, strength, flash
layout(location = 3) in vec4 aExtra;  // palette, ring, 0, 0
out vec2 vLocal;
flat out vec4 vPos;
flat out vec4 vInfo;
flat out vec4 vExtra;
void main() {
  float halfSize = max(aPos.z * 3.2, aPos.z + 40.0);
  vec2 world = aPos.xy + aCorner * halfSize;
  vLocal = (world - aPos.xy) / aPos.z;
  vPos = aPos;
  vInfo = aInfo;
  vExtra = aExtra;
  vec2 clip = (world - uView.xy) / uView.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const PLANET_FRAG = HEAD + COMMON + `
uniform vec3 uLight;
uniform vec3 uGlow[3];
uniform vec3 uTrim[3];
uniform vec3 uPalA[9];
uniform vec3 uPalB[9];
uniform vec4 uLights[4];
uniform float uTick;
uniform float uPixel;
in vec2 vLocal;
flat in vec4 vPos;
flat in vec4 vInfo;
flat in vec4 vExtra;
out vec4 outColor;

vec3 surface(vec2 q, float kind, float seed, vec2 sp, float f1, float f2) {
  vec3 A = uPalA[int(vExtra.x + 0.5)];
  vec3 B = uPalB[int(vExtra.x + 0.5)];
  if (kind < 0.5) {
    // rock: dust, craters, ice at the poles
    vec3 c = mix(A * 0.40, B, smoothstep(0.24, 0.76, f1));
    float craters = smoothstep(0.48, 0.86, vnoise(sp * 9.0 + seed * 5.0));
    c *= 1.0 - craters * 0.30;
    c = mix(c, B * 1.1, smoothstep(0.55, 0.95, vnoise(sp * 22.0)) * 0.25);
    float ice = smoothstep(0.80, 0.95, abs(q.y)) * smoothstep(0.3, 0.6, f2);
    return mix(c, vec3(0.62, 0.68, 0.74), ice * 0.8);
  }
  if (kind < 1.5) {
    // ocean: deep water, land, cloud
    float land = smoothstep(0.44, 0.56, f1);
    vec3 sea = mix(A * 0.35, vec3(0.01, 0.03, 0.07), 0.6);
    vec3 ground = mix(A, B, smoothstep(0.15, 0.85, f2));
    vec3 c = mix(sea, ground, land);
    float cloud = smoothstep(0.50, 0.72, fbm(sp * 3.4 + vec2(4.0, 1.0), 2));
    c = mix(c, vec3(0.78, 0.82, 0.88), cloud * 0.55);
    return c;
  }
  // gas: flowing bands, bright cloud streaks, one storm
  float lat = sp.y * 2.6;
  float turb = fbm(vec2(sp.x * 0.9 + f1 * 1.3, lat), 3);
  float bands = sin(lat * 7.0 + turb * 3.2) * 0.5 + 0.5;
  vec3 c = mix(A * 0.38, B, smoothstep(0.18, 0.82, bands));
  float streak = smoothstep(0.52, 0.92, fbm(vec2(sp.x * 2.6 + f2 * 2.0, lat * 2.4), 2));
  c = mix(c, B * 1.25, streak * 0.55);
  c *= 0.86 + 0.28 * turb;
  vec2 storm = (q - vec2(-0.26, 0.22)) * vec2(1.0, 2.4) / 0.20;
  float eye = exp(-dot(storm, storm));
  c = mix(c, A * 1.6 + vec3(0.06, 0.03, 0.01), eye * 0.85);
  return c;
}

void main() {
  float R = vPos.z;
  int owner = int(vPos.w + 0.5);
  vec3 own = uTrim[owner];
  vec3 glow = uGlow[owner];
  vec2 q = vLocal;
  float r = length(q);
  float aa = uPixel / R;
  float seed = vInfo.y;
  float size = vInfo.x;
  float strength = vInfo.z;
  float flash = vInfo.w;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // The air: a wide, soft breath of the owner's colour.
  float w = max(r - 1.0, 0.0) * R;
  float halo = exp(-w * 0.075) * 0.30 + exp(-w * 0.016) * 0.05;
  halo *= owner == 2 ? 0.5 : 1.0;
  col += glow * halo;

  // The lane where the ships circle, drawn as a faint ring of light.
  float lane = abs(w - 13.0);
  col += glow * (exp(-lane * lane / 2.4) * 0.05 + exp(-lane * lane / 40.0) * 0.02);

  // The ring of a great world, behind and in front at once.
  if (vExtra.y > 0.5) {
    vec2 rq = rot(-0.32) * q;
    rq.y /= 0.46;
    float rr = length(rq);
    float band = smoothstep(1.68, 1.695, rr) * smoothstep(1.775, 1.76, rr);
    band *= 1.0 - step(r, 1.0) * step(0.0, rq.y);
    float gaps = 0.18 + 0.82 * smoothstep(0.34, 0.62, vnoise(vec2(rr * 90.0, seed * 3.0)));
    float lit = 0.35 + 0.65 * smoothstep(-0.5, 0.7, q.x * 0.8 - q.y * 0.3);
    vec3 ringCol = mix(vec3(0.34, 0.38, 0.46), own, 0.10);
    float ra = band * gaps * lit * 0.16;
    col += ringCol * ra;
    alpha = max(alpha, ra * 0.75);
  }

  // The world itself.
  float edge = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  if (edge > 0.001) {
    float z = sqrt(max(0.0, 1.0 - r * r));
    vec3 n = vec3(q, z);
    vec3 L = normalize(uLight);
    float ndl = dot(n, L);
    float day = smoothstep(-0.04, 0.16, ndl);
    float diff = max(ndl, 0.0);
    vec2 sp = q * 1.15 + vec2(seed * 13.0, seed * 7.0);
    float f1 = fbm(sp * 2.2, 3);
    float f2 = fbm(sp * 6.5 + 3.0, 2);
    float kind = size < 1.5 ? 0.0 : (size < 2.5 ? 1.0 : 2.0);
    vec3 surf = surface(q, kind, seed, sp, f1, f2);
    // Light and shadow across the sphere, with a warm line at the terminator.
    float light = 0.015 + 0.95 * pow(diff, 0.85);
    float term = smoothstep(0.0, 0.10, day) * (1.0 - smoothstep(0.10, 0.34, day));
    vec3 disc = surf * light;
    disc += vec3(1.0, 0.48, 0.20) * term * 0.10;
    // Air on the limb.
    float fres = pow(1.0 - z, 4.0);
    disc += mix(own, vec3(0.55, 0.72, 0.95), 0.55) * fres * (0.05 + 0.85 * day) * 0.55;
    // City lights on the night side of a held world.
    if (owner != 2) {
      float night = 1.0 - day;
      float city = smoothstep(0.66, 0.90, fbm(sp * 16.0 + 5.0, 2));
      disc += own * city * night * 0.55;
    }
    // A glint on water and ice.
    vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(n, hv), 0.0), 40.0) * step(0.5, kind) * (1.0 - step(1.5, kind));
    disc += vec3(0.9, 0.95, 1.0) * spec * 0.35;
    // Explosion light on the ground.
    for (int i = 0; i < 4; i++) {
      vec3 lp = uLights[i].xyz - vec3(vPos.xy, 0.0);
      float dist = length(lp);
      float reach = uLights[i].w / (1.0 + dist * dist * 0.0012);
      disc += uPalB[int(vExtra.x + 0.5)] * reach * max(dot(n, normalize(vec3(lp.xy * 0.02, 1.0))), 0.0);
    }
    disc += own * flash * 0.45;
    col = mix(col, disc, edge);
    alpha = mix(alpha, 1.0, edge);
  }

  // Whose it is: a double ring, a spiked crown, or a thin grey line.
  float mark = 0.0;
  vec3 markCol = own;
  if (owner == 0) {
    mark = lineMask(r - 1.09, 0.026, aa * 1.2) * 0.75 + lineMask(r - 1.20, 0.020, aa * 1.2) * 0.40;
  } else if (owner == 1) {
    mark = lineMask(r - 1.10, 0.030, aa * 1.2) * 0.75;
    float ang = atan(q.y, q.x);
    float spike = abs(fract(ang / (PI / 3.0) + 0.5) - 0.5) * (PI / 3.0);
    mark += smoothstep(0.085, 0.035, spike) * smoothstep(1.08, 1.14, r) * smoothstep(1.34, 1.26, r) * 0.85;
  } else {
    mark = lineMask(r - 1.07, 0.018, aa) * 0.45;
    markCol = vec3(0.55, 0.58, 0.62);
  }
  float ma = clamp(mark, 0.0, 1.0);
  col += markCol * ma * 0.9;
  alpha = max(alpha, ma * 0.55);

  // Strength, worn down: an arc just outside the mark, shrinking as it falls.
  if (strength < 0.999) {
    float ang = atan(q.y, q.x) + PI / 2.0;
    ang = mod(ang + TAU, TAU);
    float arc = strength * TAU;
    float on = 1.0 - smoothstep(0.0, aa * 2.0, ang - arc);
    float bandR = lineMask(r - 1.38, 0.05, aa);
    col += mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.35, 0.1), 1.0 - strength) * bandR * on * 0.9;
  }
  outColor = vec4(col, alpha);
}
`;

// --------------------------------------------------------------------- ships
// A designed hull, drawn as a distance field: a bevel lit from the upper left,
// panel lines, a canopy, engines that burn, and an aura of the side's colour.
export const SHIP_VERT = HEAD + QUAD_PARS + `
layout(location = 1) in vec4 aShip;   // x, y, heading, side
layout(location = 2) in vec4 aState;  // health, flash, shielded, seed
out vec2 vLocal;
out vec3 vWorld;
flat out vec4 vShip;
flat out vec4 vState;
void main() {
  float c = cos(aShip.z), s = sin(aShip.z);
  vec2 local = aCorner * vec2(24.0, 14.0);
  vec2 world = aShip.xy + mat2(c, s, -s, c) * local;
  vLocal = local;
  vWorld = vec3(world, 0.0);
  vShip = aShip;
  vState = aState;
  vec2 clip = (world - uView.xy) / uView.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const SHIP_FRAG = HEAD + COMMON + `
uniform vec3 uLight;
uniform vec3 uHull[3];
uniform vec3 uHullDark[3];
uniform vec3 uTrim[3];
uniform vec3 uEngine[3];
uniform vec3 uGlow[3];
uniform vec4 uLights[4];
uniform float uTick;
uniform float uPixel;
in vec2 vLocal;
in vec3 vWorld;
flat in vec4 vShip;
flat in vec4 vState;
out vec4 outColor;

// Blue's hull: a needle nose, wings swept forward, two nacelles behind.
float blueHull(vec2 p) {
  float nose = sdTri(p, vec2(12.0, 0.0), vec2(4.4, 2.3), vec2(4.4, -2.3));
  float body = sdQuad(p, vec2(5.2, 2.35), vec2(5.2, -2.35), vec2(-8.6, -2.0), vec2(-8.6, 2.0));
  float wing = sdQuad(p, vec2(-4.6, 2.1), vec2(2.0, 5.9), vec2(-1.8, 6.4), vec2(-6.9, 3.1));
  wing = min(wing, sdQuad(p, vec2(-4.6, -2.1), vec2(2.0, -5.9), vec2(-1.8, -6.4), vec2(-6.9, -3.1)));
  float tail = sdQuad(p, vec2(-7.4, 1.9), vec2(-8.3, 4.7), vec2(-10.7, 5.0), vec2(-9.7, 2.0));
  tail = min(tail, sdQuad(p, vec2(-7.4, -1.9), vec2(-8.3, -4.7), vec2(-10.7, -5.0), vec2(-9.7, -2.0)));
  float nac = min(sdCircle(p - vec2(-10.3, 2.2), 1.15), sdCircle(p - vec2(-10.3, -2.2), 1.15));
  float d = smin(nose, body, 0.35);
  d = min(d, wing);
  d = min(d, tail);
  d = min(d, nac);
  return d;
}

// Red's hull: a blunt, forked prow, a narrow waist, a broad tail.
float redHull(vec2 p) {
  float prow = sdQuad(p, vec2(11.4, 4.3), vec2(11.4, -4.3), vec2(4.8, -5.3), vec2(4.8, 5.3));
  prow = max(prow, -sdTri(p, vec2(11.9, 0.0), vec2(8.2, 1.7), vec2(8.2, -1.7)));
  float waist = sdQuad(p, vec2(4.8, 2.9), vec2(4.8, -2.9), vec2(-5.6, -2.6), vec2(-5.6, 2.6));
  float tail = sdQuad(p, vec2(-5.6, 4.7), vec2(-5.6, -4.7), vec2(-11.3, -4.7), vec2(-11.3, 4.7));
  float shoulder = min(sdQuad(p, vec2(5.4, 3.3), vec2(5.4, 5.3), vec2(0.2, 4.3), vec2(0.2, 3.0)),
                      sdQuad(p, vec2(5.4, -3.3), vec2(5.4, -5.3), vec2(0.2, -4.3), vec2(0.2, -3.0)));
  float d = min(prow, waist);
  d = min(d, tail);
  d = min(d, shoulder);
  return d;
}

float hull(vec2 p, float side) {
  return mix(blueHull(p), redHull(p), side);
}

void main() {
  float side = vShip.w;
  int s = int(side + 0.5);
  float seed = vState.w;
  vec3 hullCol = uHull[s];
  vec3 darkCol = uHullDark[s];
  vec3 trim = uTrim[s];
  vec3 engine = uEngine[s];
  vec3 glow = uGlow[s];

  float d = hull(vLocal, side);
  float px = uPixel;
  float small = smoothstep(0.28, 0.75, uPixel);
  float aa = max(px * 0.9, 0.30);
  float cov = clamp(0.5 - d / aa, 0.0, 1.0);
  float aura = exp(-max(d, 0.0) * 0.45) * (0.05 + small * 0.85);
  if (cov <= 0.002 && aura < 0.004) discard;

  // The hull as a rounded plate: a bevel, lit from the upper left.
  float h = smoothstep(-1.15, 0.0, d);
  vec2 g = vec2(dFdx(h), dFdy(h)) * (1.15 / max(px, 0.15));
  vec3 n = normalize(vec3(-g, 1.0));
  vec3 L = normalize(uLight);
  float lam = max(dot(n, L), 0.0);
  vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));

  // Panels and seams.
  float seam = 1e9;
  if (side < 0.5) {
    seam = min(seam, sdSeg(vLocal, vec2(-5.6, 2.3), vec2(0.4, 5.2)));
    seam = min(seam, sdSeg(vLocal, vec2(-5.6, -2.3), vec2(0.4, -5.2)));
    seam = min(seam, sdSeg(vLocal, vec2(-8.2, 0.0), vec2(3.6, 0.0)));
    seam = min(seam, sdSeg(vLocal, vec2(1.0, 1.5), vec2(1.0, -1.5)));
  } else {
    seam = min(seam, sdSeg(vLocal, vec2(0.5, 2.1), vec2(0.5, -2.1)));
    seam = min(seam, sdSeg(vLocal, vec2(-6.2, 3.6), vec2(-6.2, -3.6)));
    seam = min(seam, sdSeg(vLocal, vec2(2.2, 2.3), vec2(8.6, 3.2)));
    seam = min(seam, sdSeg(vLocal, vec2(2.2, -2.3), vec2(8.6, -3.2)));
  }
  float groove = lineMask(seam, 0.16, px);

  // Two tones of paint: the plates that stand proud are paler than the body.
  float partWing = 1e9, partNac = 1e9, partTail = 1e9;
  if (side < 0.5) {
    partWing = min(sdQuad(vLocal, vec2(-4.6, 2.1), vec2(2.0, 5.9), vec2(-1.8, 6.4), vec2(-6.9, 3.1)),
                   sdQuad(vLocal, vec2(-4.6, -2.1), vec2(2.0, -5.9), vec2(-1.8, -6.4), vec2(-6.9, -3.1)));
    partNac = min(sdCircle(vLocal - vec2(-10.3, 2.2), 1.15), sdCircle(vLocal - vec2(-10.3, -2.2), 1.15));
  } else {
    partTail = sdQuad(vLocal, vec2(-5.6, 4.7), vec2(-5.6, -4.7), vec2(-11.3, -4.7), vec2(-11.3, 4.7));
  }
  vec3 plateCol = mix(hullCol, vec3(0.20, 0.25, 0.31), 0.55);
  vec3 albedo = mix(darkCol, hullCol, smoothstep(-1.6, 1.4, h));
  albedo = mix(albedo, plateCol, step(partWing, min(partNac, partTail)) * step(partWing, 0.0));
  if (side > 0.5) albedo = mix(albedo, mix(hullCol, vec3(0.50, 0.26, 0.12), 0.38), step(partTail, 0.0));
  vec3 col = albedo;
  col *= 0.08 + 1.34 * smoothstep(0.10, 0.96, lam);
  col *= 1.0 - groove * 0.55;
  // A hair of light on the seam's lip, and a sheen along the bevel.
  col += vec3(0.85, 0.92, 1.0) * lineMask(seam - 0.30, 0.09, px) * 0.22;
  col += vec3(1.0) * pow(max(dot(n, hv), 0.0), 40.0) * 0.08;
  col += hullCol * pow(1.0 - n.z, 2.0) * 0.07;
  // Running lights along the leading edge of each wing, in the side's colour.
  float lead = 1e9;
  if (side < 0.5) {
    lead = min(sdSeg(vLocal, vec2(-4.6, 2.1), vec2(2.0, 5.75)), sdSeg(vLocal, vec2(-4.6, -2.1), vec2(2.0, -5.75)));
  } else {
    lead = min(sdSeg(vLocal, vec2(4.8, 3.4), vec2(9.6, 4.4)), sdSeg(vLocal, vec2(4.8, -3.4), vec2(9.6, -4.4)));
  }
  float lightLine = lineMask(lead, 0.22, px) * (1.0 - smoothstep(-1.0, 0.4, d));
  col += trim * lightLine * 0.9;
  float tips = 1e9;
  if (side < 0.5) {
    tips = min(tips, length(vLocal - vec2(2.0, 5.9)) - 0.45);
    tips = min(tips, length(vLocal - vec2(2.0, -5.9)) - 0.45);
    tips = min(tips, length(vLocal - vec2(-10.3, 2.2)) - 0.55);
    tips = min(tips, length(vLocal - vec2(-10.3, -2.2)) - 0.55);
  } else {
    tips = min(tips, length(vLocal - vec2(11.4, 4.1)) - 0.5);
    tips = min(tips, length(vLocal - vec2(11.4, -4.1)) - 0.5);
    tips = min(tips, length(vLocal - vec2(-11.3, 3.4)) - 0.5);
    tips = min(tips, length(vLocal - vec2(-11.3, -3.4)) - 0.5);
  }
  float spineLight = lineMask(sdSeg(vLocal, vec2(-6.0, 0.0), vec2(5.5, 0.0)), 0.30, px);
  col += vec3(0.75, 0.85, 0.95) * spineLight * 0.35;
  col += trim * (1.0 - smoothstep(0.0, px * 1.1, tips)) * (0.32 + small * 1.1);

  // The canopy: dark glass with a cold gleam.
  if (side < 0.5) {
    vec2 cq = (vLocal - vec2(3.9, 0.0)) / vec2(2.4, 1.35);
    float cd = (length(cq) - 1.0) * 1.35;
    float glass = 1.0 - smoothstep(0.0, px * 1.2, cd);
    float gleam = pow(max(dot(n, hv), 0.0), 10.0);
    vec3 glassCol = mix(vec3(0.015, 0.04, 0.06), vec3(0.30, 0.62, 0.80), gleam * 0.55);
    glassCol += trim * 0.12;
    col = mix(col, glassCol, glass * 0.85);
  } else {
    // Red's raised dorsal plate, with rivets.
    float plate = sdBoxRound(vLocal, vec2(0.4, 0.0), vec2(3.3, 2.0), 0.5);
    float on = 1.0 - smoothstep(0.0, px, plate);
    col = mix(col, col * 1.22 + hullCol * 0.16, on * 0.85);
    float riv = 1e9;
    riv = min(riv, length(vLocal - vec2(-1.9, 1.25)) - 0.26);
    riv = min(riv, length(vLocal - vec2(2.6, 1.25)) - 0.26);
    riv = min(riv, length(vLocal - vec2(-1.9, -1.25)) - 0.26);
    riv = min(riv, length(vLocal - vec2(2.6, -1.25)) - 0.26);
    float rm = 1.0 - smoothstep(0.0, px * 1.2, riv);
    col = mix(col, darkCol * 0.7, rm * 0.8);
    col += vec3(0.9, 0.8, 0.7) * lineMask(riv - 0.13, 0.06, px) * 0.25;
  }

  // The engines: hot rings and a flame behind.
  float eng = 0.0;
  float flame = 0.0;
  if (side < 0.5) {
    for (int i = 0; i < 2; i++) {
      vec2 at = vec2(-10.4, i == 0 ? 2.75 : -2.75);
      float dd = length(vLocal - at);
      eng += exp(-dd * dd * 1.6) * 0.5 + exp(-dd * 4.2) * 1.1;
      float behind = max(0.0, -vLocal.x - 10.4);
      float spread = abs(vLocal.y - at.y);
      flame += exp(-behind * 0.20) * exp(-spread * spread * 1.4) * step(-16.5, vLocal.x);
    }
  } else {
    for (int i = 0; i < 3; i++) {
      vec2 at = vec2(-11.6, (float(i) - 1.0) * 3.4);
      float dd = length(vLocal - at);
      eng += exp(-dd * dd * 1.6) * 0.5 + exp(-dd * 4.2) * 1.1;
      float behind = max(0.0, -vLocal.x - 11.6);
      float spread = abs(vLocal.y - at.y);
      flame += exp(-behind * 0.20) * exp(-spread * spread * 1.4) * step(-17.0, vLocal.x);
    }
  }
  float flicker = 0.80 + 0.20 * sin(uTick * 1.9 + seed * 11.0);
  col += engine * eng * (0.85 + small * 0.7);
  col += engine * flame * 0.55 * flicker;
  col += vec3(1.0, 1.0, 0.95) * exp(-length(vLocal - vec2(side < 0.5 ? -10.4 : -11.6, 0.0)) * 0.9) * 0.10;

  // Hurt: scorch, embers, and a flash when a shot lands.
  float hurt = 1.0 - clamp(vState.x, 0.0, 1.0);
  if (hurt > 0.02) {
    float scorch = smoothstep(0.35, 0.8, vnoise(vLocal * 1.7 + seed * 9.0));
    col *= 1.0 - hurt * scorch * 0.55;
    col += vec3(1.0, 0.35, 0.06) * hurt * scorch * (0.35 + 0.35 * sin(uTick * 3.0 + seed * 7.0));
  }
  col += vec3(1.0, 0.97, 0.92) * vState.y * 0.9;

  // A breath of the side's colour just outside the hull, and the light of
  // explosions falling across it.
  col = mix(col, col * 1.7 + trim * 0.30 + hullCol * 0.40, small * 0.65);
  for (int i = 0; i < 4; i++) {
    vec3 lp = uLights[i].xyz - vWorld;
    float dist = length(lp);
    float reach = uLights[i].w / (1.0 + dist * dist * 0.0016);
    col += uTrim[s] * reach * (0.35 + 0.65 * max(dot(n, normalize(vec3(lp.xy * 0.05, 1.0))), 0.0));
  }
  vec3 outc = col * cov + glow * aura * (1.0 - cov);
  outColor = vec4(outc, cov);
}
`;

// -------------------------------------------------------------------- trails
// A ship's wake, drawn exactly: an arc around its planet, or a line behind it
// in flight. One quad per ship; the shape is worked out from the rules' own
// numbers, so it never disagrees with where the ship is.
export const TRAIL_VERT = HEAD + QUAD_PARS + `
layout(location = 1) in vec4 aShip;   // x, y, heading, mode (0 orbit, 1 flight)
layout(location = 2) in vec4 aPath;   // cx, cy, orbit radius, angle
layout(location = 3) in vec4 aStyle;  // r, g, b, direction
out vec2 vWorld;
flat out vec4 vShip;
flat out vec4 vPath;
flat out vec4 vStyle;
void main() {
  float c = cos(aShip.z), s = sin(aShip.z);
  vec2 local = vec2(aCorner.x * 28.0 - 20.0, aCorner.y * 17.0);
  vec2 world = aShip.xy + mat2(c, s, -s, c) * local;
  vWorld = world;
  vShip = aShip;
  vPath = aPath;
  vStyle = aStyle;
  vec2 clip = (world - uView.xy) / uView.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const TRAIL_FRAG = HEAD + COMMON + `
uniform float uPixel;
in vec2 vWorld;
flat in vec4 vShip;
flat in vec4 vPath;
flat in vec4 vStyle;
out vec4 outColor;

void main() {
  vec3 rgb = vStyle.rgb;
  float dir = vStyle.w;
  vec2 rel = vWorld - vPath.xy;
  float d;
  float fade;
  float head;
  if (vShip.w < 0.5) {
    float r = length(rel);
    float a = atan(rel.y, rel.x) - vPath.w;
    a = mod(a + PI, TAU) - PI;
    float behind = -a * dir;
    fade = smoothstep(1.15, 0.30, behind) * step(0.0, behind);
    d = abs(r - vPath.z);
    head = exp(-max(behind, 0.0) * 1.4);
  } else {
    vec2 fwd = vec2(cos(vShip.z), sin(vShip.z));
    float along = dot(rel, fwd);
    fade = smoothstep(34.0, 16.0, -along) * step(-38.0, along);
    d = abs(dot(rel, vec2(-fwd.y, fwd.x)));
    head = exp(-max(-along, 0.0) * 0.25);
  }
  float w = mix(0.9, 2.6, smoothstep(0.0, 12.0, d));
  float core = exp(-d * d / (0.36 * 0.36));
  float soft = exp(-d * d / (2.4 * 2.4));
  float a = fade * (soft * 0.05 + core * 0.075) * (0.55 + 0.45 * head);
  a *= 1.0 + smoothstep(0.28, 0.75, uPixel) * 2.2;
  outColor = vec4(rgb * a, 0.0);
}
`;

// ----------------------------------------------------------------- effects
// One program, five kinds of short-lived picture: a shot, a death, a world
// taken, a fleet launched, a shield broken.
export const FX_VERT = HEAD + QUAD_PARS + `
layout(location = 1) in vec4 aA;   // x, y, angle, kind
layout(location = 2) in vec4 aB;   // ux, uy, age, life
layout(location = 3) in vec4 aC;   // r, g, b, size
out vec2 vUV;
out vec2 vWorld;
flat out vec4 vA;
flat out vec4 vB;
flat out vec4 vC;
void main() {
  vec2 world;
  if (aA.w < 0.5) {
    vec2 dir = normalize(aB.xy - aA.xy + vec2(0.0001, 0.0));
    vec2 nrm = vec2(-dir.y, dir.x);
    world = mix(aA.xy, aB.xy, aCorner.x * 0.5 + 0.5) + nrm * aCorner.y * aC.w;
  } else {
    world = aA.xy + aCorner * aC.w;
  }
  vUV = aCorner;
  vWorld = world;
  vA = aA;
  vB = aB;
  vC = aC;
  vec2 clip = (world - uView.xy) / uView.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const FX_FRAG = HEAD + COMMON + `
uniform float uTick;
uniform float uPixel;
in vec2 vUV;
in vec2 vWorld;
flat in vec4 vA;
flat in vec4 vB;
flat in vec4 vC;
out vec4 outColor;

void main() {
  int kind = int(vA.w + 0.5);
  float t = clamp(vB.z / max(vB.w, 1.0), 0.0, 1.0);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float seed = fract(vA.x * 0.017 + vA.y * 0.031);

  if (kind == 0) {
    // A shot: a white-hot thread in the side's colour.
    float d = abs(vUV.y);
    float along = vUV.x * 0.5 + 0.5;
    float live = 1.0 - smoothstep(0.55, 1.0, t);
    float core = exp(-d * d * 34.0);
    float glow = exp(-d * d * 2.6);
    float needle = exp(-d * d * 260.0);
    col = (vC.rgb * (glow * 1.4 + core * 3.2) + vec3(1.0, 0.98, 0.92) * needle * 1.6) * live;
    col *= smoothstep(1.0, 0.7, abs(vUV.y)) * smoothstep(0.0, 0.08, vUV.x * 0.5 + 0.5) * smoothstep(1.0, 0.92, vUV.x * 0.5 + 0.5);
    alpha = core * live * 0.55 * smoothstep(1.0, 0.7, abs(vUV.y));
  } else if (kind == 1) {
    // A death: a hot core, a shell of fire, a shockwave, sparks and smoke.
    vec2 p = vUV;
    float r = length(p);
    float win = smoothstep(1.0, 0.55, r);
    float core = exp(-t * 15.0) * exp(-r * r * 10.0);
    float fire = exp(-r * r / (0.05 + 0.20 * t)) * (1.0 - smoothstep(0.45, 1.0, t));
    float shell = exp(-pow((r - (0.10 + 0.86 * t)) * 12.0, 2.0)) * (1.0 - t);
    float smoke = exp(-r * r / (0.10 + 1.0 * t)) * smoothstep(0.08, 0.30, t) * (1.0 - smoothstep(0.55, 1.0, t));
    float sparks = 0.0;
    for (int i = 0; i < 12; i++) {
      float h = hash11(seed * 91.0 + float(i) * 3.7);
      float ang = h * TAU;
      float sp = 0.25 + 0.95 * hash11(seed * 57.0 + float(i) * 7.1);
      vec2 dir = vec2(cos(ang), sin(ang));
      float dd = length(p - dir * sp * (0.15 + 1.25 * t));
      sparks += exp(-dd * dd * 220.0) * (1.0 - smoothstep(0.55, 1.0, t));
    }
    vec3 col = vec3(1.0, 0.94, 0.82) * core * 3.2;
    col += vec3(1.0, 0.44, 0.07) * fire * 1.7;
    col += vec3(1.0, 0.62, 0.20) * shell * 1.8;
    col += vec3(1.0, 0.80, 0.45) * sparks * 1.3;
    col += vC.rgb * shell * 0.35;
    float sm = smoke * 0.5;
    col = mix(col, vec3(0.06, 0.05, 0.055), sm);
    col *= win;
    float alpha = clamp(core + fire * 0.55 + shell * 0.4, 0.0, 1.0);
    alpha = mix(alpha, sm, 0.75) * win;
  } else if (kind == 2) {
    // A world taken: a flash from the whole disc, a ring out to the lane,
    // and rays of the new owner's colour.
    vec2 p = vUV;
    float r = length(p);
    float flash = exp(-t * 6.5) * exp(-r * r * 1.8) * smoothstep(1.0, 0.6, r);
    float ring = exp(-pow((r - (0.16 + 0.80 * t)) * 9.0, 2.0)) * (1.0 - t);
    float ang = atan(p.y, p.x);
    float rays = pow(abs(cos(ang * 6.0 + seed * 6.0)), 14.0) * exp(-r * 1.3) * (1.0 - smoothstep(0.0, 0.6, t));
    float win = smoothstep(1.0, 0.55, r);
    col = (vC.rgb * (flash * 1.5 + ring * 1.5 + rays * 0.6) + vec3(1.0, 0.98, 0.95) * flash * 1.1) * win;
    alpha = clamp(flash + ring * 0.5, 0.0, 1.0) * win * 0.8;
  } else if (kind == 3) {
    // A fleet launched: a dim corridor with a pulse travelling down it.
    float d = abs(vUV.y);
    float along = vUV.x * 0.5 + 0.5;
    float pulse = exp(-pow((along - fract(t * 1.6)) * 7.0, 2.0));
    float live = 1.0 - smoothstep(0.5, 1.0, t);
    col = vC.rgb * (exp(-d * d * 40.0) * 0.35 + exp(-d * d * 5.0) * 0.10 + pulse * 0.7) * live;
    col *= smoothstep(1.0, 0.75, abs(vUV.y));
    alpha = 0.0;
  } else {
    // A shield broken: the bubble's shell, thrown outward in shards.
    vec2 p = vUV;
    float r = length(p);
    float shell = exp(-pow((r - (0.55 + 0.45 * t)) * 12.0, 2.0)) * (1.0 - t);
    float ang = atan(p.y, p.x);
    float shards = smoothstep(0.35, 0.9, abs(cos(ang * 9.0))) * exp(-r * 2.0) * (1.0 - t);
    float win = smoothstep(1.0, 0.5, r);
    col = vC.rgb * (shell * 1.5 + shards * 0.9) * win;
    alpha = shell * 0.45 * win;
  }
  outColor = vec4(col, alpha);
}
`;

// ------------------------------------------------------------------ shields
export const SHIELD_VERT = HEAD + QUAD_PARS + `
layout(location = 1) in vec4 aPos;    // x, y, radius, owner
layout(location = 2) in vec4 aInfo;   // time left (0..1), seed, 0, 0
out vec2 vLocal;
flat out vec4 vPos;
flat out vec4 vInfo;
void main() {
  float reach = aPos.z + 22.0;
  vec2 world = aPos.xy + aCorner * reach;
  vLocal = (world - aPos.xy) / (aPos.z + 12.0);
  vPos = aPos;
  vInfo = aInfo;
  vec2 clip = (world - uView.xy) / uView.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const SHIELD_FRAG = HEAD + COMMON + `
uniform vec3 uTrim[3];
uniform vec3 uGlow[3];
uniform float uTick;
uniform float uPixel;
in vec2 vLocal;
flat in vec4 vPos;
flat in vec4 vInfo;
out vec4 outColor;

void main() {
  int owner = int(vPos.w + 0.5);
  vec2 q = vLocal;
  float r = length(q);
  float aa = uPixel / (vPos.z + 12.0);
  float ang = atan(q.y, q.x);
  float rim = 1.0 - smoothstep(0.02, 0.02 + aa * 2.0, abs(r - 1.0));
  float facet = 0.55 + 0.45 * cos(ang * 6.0 + uTick * 0.5);
  float shimmer = 0.5 + 0.5 * vnoise(q * 7.0 + vec2(uTick * 0.15, 0.0));
  float inner = smoothstep(1.0, 0.55, r) * 0.10 * shimmer;
  vec3 col = uTrim[owner] * (rim * (0.8 + 0.7 * facet) + inner);
  col += uGlow[owner] * rim * 0.6;
  float alpha = rim * 0.5 + inner * 0.6;
  // Time left, as an arc over the top.
  float a2 = mod(ang + PI * 2.5, TAU);
  float on = 1.0 - smoothstep(0.0, aa * 3.0, a2 - vInfo.x * TAU);
  float band = 1.0 - smoothstep(0.03, 0.03 + aa * 2.0, abs(r - 1.10));
  col += vec3(1.0) * band * on * 0.7;
  outColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

// ---------------------------------------------------------------------- text
export const TEXT_VERT = HEAD + QUAD_PARS + `
layout(location = 1) in vec4 aBox;    // x, y, half width, half height
layout(location = 2) in vec4 aGlyph;  // cell, kind, 0, 0
layout(location = 3) in vec4 aStyle;  // r, g, b, outline
out vec2 vUV;
out vec2 vShape;
flat out vec4 vGlyph;
flat out vec4 vStyle;
void main() {
  vec2 world = aBox.xy + aCorner * aBox.zw;
  vUV = aCorner * 0.5 + 0.5;
  vShape = aCorner;
  vGlyph = aGlyph;
  vStyle = aStyle;
  vec2 clip = (world - uView.xy) / uView.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const TEXT_FRAG = HEAD + COMMON + `
uniform sampler2D uAtlas;
uniform float uPixel;
in vec2 vUV;
in vec2 vShape;
flat in vec4 vGlyph;
flat in vec4 vStyle;
out vec4 outColor;

void main() {
  vec3 col;
  float alpha;
  if (vGlyph.y < 0.5) {
    int cell = int(vGlyph.x + 0.5);
    float colx = float(cell % 10);
    vec2 uv = vec2((colx + vUV.x) * 0.1, vUV.y);
    float d = texture(uAtlas, uv).r * 0.32 - 0.16;
    float aa = max(fwidth(d) * 1.1, 0.002);
    float inside = 1.0 - smoothstep(-aa, aa, d);
    float outer = 1.0 - smoothstep(-aa, aa, d - 0.085);
    float glow = exp(-max(d, 0.0) * 16.0) * 0.30;
    vec3 dark = vec3(0.015, 0.02, 0.035);
    col = dark * max(outer - inside, 0.0) + vStyle.rgb * inside + vStyle.rgb * glow;
    alpha = max(inside, outer * 0.85);
  } else {
    if (vGlyph.y > 2.5) {
      float d = sdBoxRound(vShape, vec2(0.0), vec2(0.93, 0.82), 0.4);
      float aa = max(fwidth(d) * 1.2, 0.004);
      float inside = 1.0 - smoothstep(-aa, aa, d);
      outColor = vec4(vStyle.rgb * inside, inside * vGlyph.z);
      return;
    }
    // A pip or a bar: a rounded box, filled from one side.
    vec2 h = vGlyph.y > 1.5 ? vec2(0.97, 0.30) : vec2(0.62, 0.62);
    float d = sdBoxRound(vShape, vec2(0.0), h, 0.24);
    float aa = max(fwidth(d) * 1.2, 0.004);
    float inside = 1.0 - smoothstep(-aa, aa, d);
    float edge = vGlyph.y > 1.5 ? -1.0 + 2.0 * vGlyph.z : 1.0 - 2.0 * vGlyph.z;
    float filled = vGlyph.y > 1.5 ? step(vShape.x, edge) : step(edge, vShape.y);
    vec3 c = mix(vec3(0.05, 0.06, 0.09), vStyle.rgb, filled);
    col = c * inside;
    alpha = inside;
  }
  outColor = vec4(col, alpha);
}
`;

// ---------------------------------------------------------------- glyph bake
// Draws one numeral's distance field into a cell of the atlas.
export const BAKE_FRAG = HEAD + COMMON + `
uniform vec4 uSeg[24];
uniform int uCount;
uniform float uStroke;
in vec2 vUV;
out vec4 outColor;

void main() {
  vec2 p = vec2((vUV.x - 0.5) * 0.9, 1.0 - vUV.y);
  float d = 1e9;
  for (int i = 0; i < 24; i++) {
    if (i >= uCount) break;
    d = min(d, sdSeg(p, uSeg[i].xy, uSeg[i].zw));
  }
  d -= uStroke;
  outColor = vec4(clamp(d / 0.32 + 0.5, 0.0, 1.0), 0.0, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------- bloom
export const BRIGHT_FRAG = HEAD + `
uniform sampler2D uScene;
uniform float uThreshold;
in vec2 vUV;
out vec4 outColor;
void main() {
  vec3 c = texture(uScene, vUV).rgb;
  float l = max(max(c.r, c.g), c.b);
  float k = max(l - uThreshold, 0.0);
  k = k / (1.0 + k);
  outColor = vec4(c * k, 1.0);
}
`;

export const BLUR_FRAG = HEAD + `
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 vUV;
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUV).rgb * 0.227027;
  c += texture(uTex, vUV + uStep * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUV - uStep * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUV + uStep * 3.230769).rgb * 0.070270;
  c += texture(uTex, vUV - uStep * 3.230769).rgb * 0.070270;
  outColor = vec4(c, 1.0);
}
`;

export const COMPOSITE_FRAG = HEAD + COMMON + `
uniform sampler2D uScene;
uniform sampler2D uBloomA;
uniform sampler2D uBloomB;
uniform vec2 uScreen;
uniform float uTick;
uniform float uFade;
uniform float uRaw;
in vec2 vUV;
out vec4 outColor;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 scene = texture(uScene, vUV).rgb;
  if (uRaw > 0.5) { outColor = vec4(pow(clamp(scene, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); return; }
  vec3 bloom = texture(uBloomA, vUV).rgb * 0.55 + texture(uBloomB, vUV).rgb * 1.15;
  vec3 col = scene + bloom * 0.26;
  col = aces(col * 1.05);
  // Grade: cold shadows, warm lights.
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col * vec3(0.92, 1.00, 1.10), col * vec3(1.06, 1.00, 0.94), smoothstep(0.15, 0.85, l));
  col = mix(vec3(l), col, 1.22);
  // Vignette.
  vec2 v = vUV - 0.5;
  float vig = smoothstep(0.95, 0.30, length(v * vec2(1.05, 0.92)));
  col *= mix(0.62, 1.0, vig);
  // Chromatic aberration, a hair at the edges only.
  float ca = length(v) * 0.0016;

  // Grain, from the tick so a scene always draws the same picture.
  float grain = hash21(gl_FragCoord.xy + fract(uTick * 0.618) * 913.0) - 0.5;
  col += grain * 0.018;
  col *= uFade;
  outColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
}
`;
