// Shaders for the sky, the planets and the lens.

export const VS_FULL = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const CAM = `
uniform vec4 u_cam;
vec4 toClip(vec2 w) { vec2 n = (w - u_cam.xy) / u_cam.zw; return vec4(n.x, -n.y, 0.0, 1.0); }
`;

export const VS_QUAD = `#version 300 es
layout(location=0) in vec2 a_c;
${CAM}
void main() { gl_Position = toClip(a_c); }`;

// ---- the sky: two nebulae meeting under a star --------------------------------
export const FS_SKY = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_noise;
uniform vec4 u_cam;
uniform float u_tick, u_px;
out vec4 o;
const vec2 SUN = vec2(640.0, -34.0);

vec4 hash42(vec2 p) {
  uvec2 u = uvec2(ivec2(p));
  uint a = u.x * 0x9E3779B1u ^ (u.y * 0x85EBCA77u + 0xC2B2AE3Du);
  a ^= a >> 15; a *= 0x2C1B3C6Du; a ^= a >> 12; a *= 0x297A2D39u; a ^= a >> 15;
  uint b = a * 0x9E3779B1u + 0x7F4A7C15u; b ^= b >> 16; b *= 0x85EBCA6Bu; b ^= b >> 13;
  uint c = b * 0xC2B2AE35u + 0x165667B1u; c ^= c >> 16; c *= 0x27D4EB2Fu; c ^= c >> 15;
  uint d = c * 0x9E3779B1u + 0x3C6EF372u; d ^= d >> 16; d *= 0x85EBCA6Bu; d ^= d >> 13;
  return vec4(float(a & 0xFFFFFFu), float(b & 0xFFFFFFu), float(c & 0xFFFFFFu), float(d & 0xFFFFFFu)) / 16777216.0;
}

vec3 stars(vec2 mp, float cell, float rad, float dens, float seed, float sparkle) {
  vec2 g = mp / cell;
  vec2 id = floor(g);
  vec2 f = (fract(g) - 0.5) * cell;
  vec4 h = hash42(id + seed);
  vec4 k = hash42(id + seed + 71.0);
  if (k.x > dens) return vec3(0.0);
  vec2 d = f - (h.xy - 0.5) * cell * 0.56;
  float m = h.z * h.z * h.z;
  float rr = rad * (0.75 + 1.5 * m);
  float tw = 1.0;
  vec3 tint = mix(vec3(1.0, 0.74, 0.50), vec3(0.62, 0.80, 1.0), smoothstep(0.15, 0.85, k.y));
  vec3 c = tint * exp(-dot(d, d) / (rr * rr)) * (0.16 + 0.9 * m) * tw;
  if (m > 0.82) {   // only the very brightest get rays
    float s = (m - 0.82) / 0.18;
    c += tint * s * 0.7 * (exp(-abs(d.y) / (rr * 0.35)) * exp(-abs(d.x) / (rr * 4.5)) + exp(-abs(d.x) / (rr * 0.35)) * exp(-abs(d.y) / (rr * 4.5)));
  }
  return c;
}

// rgb: the gas. a: how much dark dust lies in front. Most of the sky is left
// empty, so that ships and worlds stand out against it.
vec4 nebula(vec2 mp) {
  vec2 p = mp / 1280.0;
  vec2 w1 = texture(u_noise, p * 0.37 + vec2(0.13, 0.57)).rg - 0.5;
  vec2 w2 = texture(u_noise, p * 1.13 + w1 * 0.35 + vec2(0.71, 0.23)).gb - 0.5;
  float c1 = texture(u_noise, p * 0.53 + w1 * 0.25 + w2 * 0.07 + vec2(0.2, 0.4)).r;
  float c2 = texture(u_noise, p * 1.71 + w2 * 0.18 + vec2(0.3, 0.8)).g;
  float rid = texture(u_noise, p * 0.83 + w1 * 0.2 + vec2(0.5, 0.1)).b;
  float fine = texture(u_noise, p * 4.3 + w2 * 0.06).a;
  float d = c1 * 0.62 + c2 * 0.38 + (fine - 0.5) * 0.10;
  float bx = (mp.x - 640.0 + (mp.y - 360.0) * 0.5) / 640.0;
  float band = exp(-bx * bx);
  float side = smoothstep(0.0, 1.0, (mp.x - 640.0) / 820.0 + 0.5 + w1.x * 0.5);
  float dens = smoothstep(0.58, 1.0, d - 0.10 * band);
  dens = dens * sqrt(dens);
  float fil = smoothstep(0.66, 0.96, rid) * dens;
  float dust = smoothstep(0.45, 0.8, c2) * smoothstep(0.35, 0.7, c1) * (0.35 + 0.65 * band);
  vec3 cool = mix(vec3(0.0022, 0.0055, 0.0160), vec3(0.070, 0.400, 0.850), dens);
  cool = mix(cool, vec3(0.22, 0.62, 0.95), fil * 0.55);
  vec3 warm = mix(vec3(0.0090, 0.0030, 0.0085), vec3(0.780, 0.120, 0.180), dens);
  warm = mix(warm, vec3(1.00, 0.42, 0.20), fil * 0.55);
  vec3 col = mix(cool, warm, side);
  col += vec3(0.16, 0.08, 0.34) * dens * band * 0.5;
  col *= 1.0 - 0.8 * dust;
  return vec4(col, dust);
}

void main() {
  vec2 mp = u_cam.xy + vec2(v_uv.x - 0.5, 0.5 - v_uv.y) * 2.0 * u_cam.zw;
  vec4 neb = nebula(mp);
  vec3 col = neb.rgb;
  float zr = pow(u_px, 0.8);
  vec3 st = stars(mp, 15.0, 0.55 * zr, 0.30, 3.0, 0.5)
          + stars(mp, 37.0, 0.80 * zr, 0.26, 17.0, 0.4)
          + stars(mp, 113.0, 1.15 * zr, 0.40, 41.0, 0.3);
  col += st * (1.0 - 0.7 * neb.a);
  vec2 ds = mp - SUN;
  float rs = length(ds);
  vec3 sun = vec3(1.0, 0.84, 0.62) * (0.40 * exp(-rs / 70.0) + 0.055 * exp(-rs / 230.0) + 0.006 * exp(-rs / 600.0));
  sun += vec3(1.0, 0.96, 0.88) * smoothstep(42.0, 26.0, rs) * 14.0;
  float rays = exp(-abs(ds.y) * 0.11) * exp(-abs(ds.x) / 420.0);
  sun += vec3(1.0, 0.80, 0.58) * rays * 0.5 * smoothstep(30.0, 70.0, rs);
  o = vec4(col + sun, 1.0);
}`;

// ---- planets -------------------------------------------------------------------
export const VS_PLANET = `#version 300 es
layout(location=0) in vec2 a_c;
${CAM}
uniform vec2 u_c;
uniform float u_R, u_ext;
out vec2 v_q;
void main() {
  vec2 l = (a_c * 2.0 - 1.0) * (u_R + u_ext);
  v_q = l / u_R;
  gl_Position = toClip(u_c + l);
}`;

export const FS_PLANET = `#version 300 es
precision highp float;
in vec2 v_q;
uniform sampler2D u_noise;
uniform float u_R, u_px, u_tick;
uniform vec3 u_L;
uniform vec4 u_def;     // kind (0 rock, 1 living, 2 gas, 3 molten), seed, spin, cloud
uniform vec3 u_a, u_b, u_c3, u_atmo;
uniform vec3 u_own;     // the owner's colour
uniform vec4 u_mark;    // mark now, mark before, blend, owned (0/1)
uniform vec3 u_siegeCol;
uniform float u_siege, u_flash, u_pulse;
out vec4 o;

float aaStep(float e, float x) { return smoothstep(e - u_px, e + u_px, x); }
float band(float x, float c, float hw) { return 1.0 - aaStep(hw, abs(x - c)); }

// The owner's mark round the limb, d px outside it. Two shapes a colour-blind
// player can tell apart: a smooth double ring, and a ring with teeth.
float mark(float shape, float d, float ang) {
  float m = 0.0;
  if (shape > 2.5) {
    float dash = step(0.42, fract(ang * 3.8197186 + u_tick * 0.0005));
    m = dash * band(d, 2.3, 0.38);
  } else if (shape > 1.5) {
    float t = abs(fract(ang * 1.2732395 + u_tick * 0.0006) - 0.5) * 2.0;
    float hgt = max(0.0, 1.0 - t * 2.1);
    float tooth = (1.0 - aaStep(2.9 + 6.0 * hgt, d)) * aaStep(1.8, d);
    m = max(band(d, 2.4, 0.7), tooth);
  } else if (shape > 0.5) {
    m = band(d, 2.6, 0.6) + 0.6 * band(d, 5.4, 0.36);
  }
  return m;
}

void main() {
  float R = u_R, aa = max(u_px, 1e-3);
  float r = length(v_q);
  float dpx = (r - 1.0) * R;
  vec2 dir = v_q / max(r, 1e-4);
  vec3 L = normalize(u_L);
  float lit = smoothstep(-0.55, 0.85, dot(dir, normalize(L.xy)));
  float disc = clamp(0.5 - dpx / aa, 0.0, 1.0);

  // round the limb: air, then the mark
  vec3 glow = u_atmo * (0.04 + 0.55 * lit) * exp(-max(dpx, 0.0) / (1.2 + 0.07 * R));
  float ang = atan(v_q.y, v_q.x);
  float m = mix(mark(u_mark.y, dpx, ang), mark(u_mark.x, dpx, ang), u_mark.z) * u_mark.w;
  vec3 ring = u_own * m * 1.15 + vec3(m * m * 0.05);
  glow += u_own * 0.14 * exp(-max(dpx, 0.0) / 2.5) * u_mark.w * step(0.5, u_mark.x);
  glow *= 1.0 + 1.2 * u_flash + 0.9 * u_pulse;

  // the globe
  float rc = min(r, 0.9995);
  float z = sqrt(1.0 - rc * rc);
  vec3 n = vec3(dir * rc, z);
  float seed = u_def.y;
  float tilt = 0.25 + fract(seed * 7.31) * 0.5;
  float ct = cos(tilt), st = sin(tilt);
  vec3 nr = vec3(ct * n.x - st * n.y, st * n.x + ct * n.y, n.z);
  float lat = asin(clamp(nr.y, -1.0, 1.0));
  vec2 uv = vec2((atan(nr.x, nr.z) + u_def.z * u_tick) * 0.15915494, lat * 0.31830989);
  // gradients by hand, so the texture has no seam where the longitude wraps
  vec3 dx3 = dFdx(nr), dy3 = dFdy(nr);
  float den = max(nr.x * nr.x + nr.z * nr.z, 1e-4);
  vec2 gl = vec2(nr.z * dx3.x - nr.x * dx3.z, nr.z * dy3.x - nr.x * dy3.z) / den;
  vec2 ga = vec2(dx3.y, dy3.y) / max(cos(lat), 0.08);
  vec3 col = vec3(0.0);
  if (r < 1.0 + 2.0 * aa / R) {
    vec2 so = vec2(seed * 0.37, seed * 0.61);
    // the noise is looked up with these gradients, so it stays sharp under any zoom
    vec2 dux = vec2(gl.x, ga.x), duy = vec2(gl.y, ga.y);
    #define S(k) textureGrad(u_noise, uv * (k) + so, dux * (k), duy * (k))
    vec3 alb; vec3 emi = vec3(0.0); float spec = 0.0, bump = 0.0, lights = 0.0;
    if (u_def.x < 0.5) {
      float h1 = S(vec2(2.0, 1.0)).r;
      float h2 = S(vec2(6.0, 3.0)).g;
      float rd = S(vec2(4.0, 2.0)).b;
      alb = mix(u_a, u_b, smoothstep(0.3, 0.75, h1));
      alb = mix(alb, u_c3, smoothstep(0.55, 0.9, rd) * 0.7);
      alb *= 0.75 + 0.5 * h2;
      bump = h2;
    } else if (u_def.x < 1.5) {
      float h1 = S(vec2(2.0, 1.0)).r;
      float h2 = S(vec2(8.0, 4.0)).g;
      float land = smoothstep(0.50, 0.56, h1 + (h2 - 0.5) * 0.22);
      vec3 sea = mix(u_a, u_a * 2.2 + 0.02, smoothstep(0.36, 0.5, h1));
      vec3 gnd = mix(u_b, u_c3, smoothstep(0.56, 0.8, h1 + (h2 - 0.5) * 0.3));
      alb = mix(sea, gnd, land);
      float ice = smoothstep(0.78, 0.9, abs(nr.y) + (h2 - 0.5) * 0.25);
      alb = mix(alb, vec3(0.9, 0.95, 1.0), ice);
      spec = (1.0 - land) * (1.0 - ice);
      bump = land * h2;
      float cl = S(vec2(3.0, 1.5) + vec2(u_tick * 0.00035, 0.0)).g * 0.75 + S(vec2(6.9, 3.45)).a * 0.35;
      float cloud = smoothstep(1.0 - u_def.w, 1.22 - u_def.w, cl);
      alb = mix(alb, vec3(0.72, 0.76, 0.82), cloud * 0.9);
      spec *= 1.0 - cloud;
      lights = land * (1.0 - ice) * (1.0 - cloud) * smoothstep(0.4, 0.7, h2);
    } else if (u_def.x < 2.5) {
      float t1 = S(vec2(1.0, 3.0)).g - 0.5;
      float t2 = S(vec2(4.0, 6.0)).r - 0.5;
      float bl = lat * 7.0 + t1 * 1.6 + t2 * 0.5;
      alb = mix(u_a, u_b, smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(bl)));
      alb = mix(alb, u_c3, smoothstep(0.55, 0.95, 0.5 + 0.5 * sin(bl * 3.0 + t2 * 4.0)) * 0.45);
      alb *= 0.8 + 0.4 * S(vec2(6.0, 9.0)).a;
    } else {
      float h1 = S(vec2(2.0, 1.0)).r;
      float rd = S(vec2(5.0, 2.5)).b;
      float h2 = S(vec2(9.0, 4.5)).a;
      alb = mix(u_a, u_b, smoothstep(0.3, 0.8, h1));
      float crack = smoothstep(0.62, 0.9, rd);
      float sea = smoothstep(0.62, 0.75, h1 + (h2 - 0.5) * 0.2);
      emi += u_c3 * (crack * 2.2 + sea * 3.2) * (0.8 + 0.2 * sin(u_tick * 0.03 + h1 * 40.0));
      alb = mix(alb, vec3(0.03, 0.01, 0.0), max(crack, sea));
      bump = h2;
    }
    vec3 n2 = normalize(n + vec3(-dFdx(bump), dFdy(bump), 0.0) * (3.0 / aa) * (1.0 - smoothstep(0.75, 1.0, r)));
    float nl = dot(n2, L);
    float day = smoothstep(-0.10, 0.35, nl);
    vec3 surf = alb * (vec3(1.0, 0.92, 0.80) * 1.4 * day * (0.3 + 0.7 * max(nl, 0.0)) + vec3(0.022, 0.034, 0.075));
    vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));
    surf += vec3(1.0, 0.95, 0.85) * pow(max(dot(n2, hv), 0.0), 48.0) * spec * 2.0 * day;
    surf += u_atmo * pow(1.0 - z, 3.0) * (0.04 + 0.55 * day);
    float night = 1.0 - smoothstep(-0.15, 0.12, nl);
    float lt = pow(S(vec2(13.0, 6.5)).a, 5.0) * lights;
    surf += u_own * lt * night * 2.2 * u_mark.w * step(u_mark.x, 1.5);
    float sg = pow(S(vec2(6.0, 3.0)).b, 3.0);
    surf += u_siegeCol * sg * u_siege * 5.0 * (0.55 + 0.45 * sin(u_tick * 0.5 + sg * 25.0));
    surf = mix(surf, u_own * 1.8 + 0.3, u_flash * 0.6);
    col = surf;
  }
  o = vec4(col * disc + (glow + ring) * (1.0 - disc), disc);
}`;

// ---- the lens: bloom and the last pass -----------------------------------------
export const FS_DOWN = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
uniform vec2 u_texel;
uniform float u_thresh, u_knee;
out vec4 o;
void main() {
  // thirteen taps, so that a single hot pixel spreads round, not as a cross
  vec2 t = u_texel;
  vec3 a = texture(u_src, v_uv + t * vec2(-2.0, 2.0)).rgb, b = texture(u_src, v_uv + t * vec2(0.0, 2.0)).rgb, c2 = texture(u_src, v_uv + t * vec2(2.0, 2.0)).rgb;
  vec3 d = texture(u_src, v_uv + t * vec2(-2.0, 0.0)).rgb, f = texture(u_src, v_uv + t * vec2(2.0, 0.0)).rgb;
  vec3 g = texture(u_src, v_uv + t * vec2(-2.0, -2.0)).rgb, h = texture(u_src, v_uv + t * vec2(0.0, -2.0)).rgb, i = texture(u_src, v_uv + t * vec2(2.0, -2.0)).rgb;
  vec3 j = texture(u_src, v_uv + t * vec2(-1.0, 1.0)).rgb, k = texture(u_src, v_uv + t * vec2(1.0, 1.0)).rgb;
  vec3 l = texture(u_src, v_uv + t * vec2(-1.0, -1.0)).rgb, m = texture(u_src, v_uv + t * vec2(1.0, -1.0)).rgb;
  vec3 c = texture(u_src, v_uv).rgb * 0.125 + (a + c2 + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (u_thresh > 0.0) {
    float br = max(c.r, max(c.g, c.b));
    float knee = u_knee;
    float soft = clamp(br - u_thresh + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    c *= max(soft, br - u_thresh) / max(br, 1e-4);
  }
  o = vec4(c, 1.0);
}`;

export const FS_DOWN4 = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
uniform vec2 u_texel;
out vec4 o;
void main() {
  vec2 h = u_texel * 0.5;
  o = vec4((texture(u_src, v_uv - h).rgb + texture(u_src, v_uv + h).rgb + texture(u_src, v_uv + vec2(h.x, -h.y)).rgb + texture(u_src, v_uv - vec2(h.x, -h.y)).rgb) * 0.25, 1.0);
}`;

export const FS_COPY = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
out vec4 o;
void main() { o = texture(u_src, v_uv); }`;

export const FS_UP = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
uniform vec2 u_texel;
uniform float u_gain;
out vec4 o;
void main() {
  vec2 h = u_texel * 0.5;
  vec3 c = texture(u_src, v_uv + vec2(-h.x * 2.0, 0.0)).rgb + texture(u_src, v_uv + vec2(h.x * 2.0, 0.0)).rgb
         + texture(u_src, v_uv + vec2(0.0, h.y * 2.0)).rgb + texture(u_src, v_uv + vec2(0.0, -h.y * 2.0)).rgb;
  c += 2.0 * (texture(u_src, v_uv + vec2(-h.x, h.y)).rgb + texture(u_src, v_uv + vec2(h.x, h.y)).rgb
            + texture(u_src, v_uv + vec2(h.x, -h.y)).rgb + texture(u_src, v_uv + vec2(-h.x, -h.y)).rgb);
  o = vec4(c / 12.0 * u_gain, 1.0);
}`;

export const FS_FINAL = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_scene, u_bloom;
uniform float u_tick, u_bloomAmt;
out vec4 o;
// A shoulder that leaves the darks alone, so faint gas stays visible; applied
// partly per colour and partly to the brightest one, so fire keeps its colour.
float shoulder(float x) { return x < 0.6 ? x : 0.6 + 0.4 * (1.0 - exp(-(x - 0.6) / 0.4)); }
vec3 tone(vec3 c) {
  float m = max(c.r, max(c.g, c.b));
  vec3 kept = c * (shoulder(m) / max(m, 1e-5));
  return mix(vec3(shoulder(c.r), shoulder(c.g), shoulder(c.b)), min(kept, 1.0), 0.6);
}
float grain(vec2 p, float k) {
  uvec2 u = uvec2(p);
  uint a = u.x * 0x9E3779B1u ^ (u.y * 0x85EBCA77u + uint(k) * 0xC2B2AE3Du);
  a ^= a >> 15; a *= 0x2C1B3C6Du; a ^= a >> 12; a *= 0x297A2D39u; a ^= a >> 15;
  return float(a & 0xFFFFu) / 65536.0;
}
void main() {
  vec2 d = v_uv - 0.5;
  vec3 c = texture(u_scene, v_uv).rgb;
  c += texture(u_bloom, v_uv).rgb * u_bloomAmt;
  c *= 1.0 - 0.40 * smoothstep(0.30, 0.95, length(d * vec2(1.0, 1.2)));
  c = tone(c);
  c = pow(c, vec3(1.0 / 2.2));
  c += (grain(gl_FragCoord.xy, floor(u_tick / 2.0)) - 0.5) / 90.0;
  o = vec4(c, 1.0);
}`;
