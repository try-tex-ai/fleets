// Shaders for the ships, their trails and everything that burns.

const CAM = `
uniform vec4 u_cam;
vec4 toClip(vec2 w) { vec2 n = (w - u_cam.xy) / u_cam.zw; return vec4(n.x, -n.y, 0.0, 1.0); }
`;

// ---- a ship: one quad, the hull drawn from its own shape ----------------------
export const VS_SHIP = `#version 300 es
layout(location=0) in vec2 a_c;
layout(location=1) in vec4 i_a;   // x, y, heading, kind (0 blue, 1 red, 2 grey-blue, 3 grey-red)
layout(location=2) in vec4 i_b;   // health, boost, seed, appear
layout(location=3) in vec2 i_c;   // flying, struck
${CAM}
uniform vec3 u_sun;
out vec2 v_p; out vec4 v_a; out vec4 v_b; out vec2 v_c; out vec3 v_L;
void main() {
  vec2 l = mix(vec2(-36.0, -18.0), vec2(15.0, 18.0), a_c) * (0.55 + 0.45 * i_b.w);
  float c = cos(i_a.z), s = sin(i_a.z);
  v_p = l; v_a = i_a; v_b = i_b; v_c = i_c;
  vec3 L = normalize(vec3(u_sun.xy - i_a.xy, u_sun.z));
  v_L = vec3(c * L.x + s * L.y, -s * L.x + c * L.y, L.z);
  gl_Position = toClip(i_a.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y));
}`;

export const FS_SHIP = `#version 300 es
precision highp float;
in vec2 v_p; in vec4 v_a; in vec4 v_b; in vec2 v_c; in vec3 v_L;
uniform sampler2D u_noise;
uniform float u_tick, u_px;
out vec4 o;

float circ(float t) { t = clamp(t, 0.0, 1.0); return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t))); }
// a tapering tube from radius r1 at 0 to r2 at h along y
float tube(vec2 p, float r1, float r2, float h) {
  float b = (r1 - r2) / h, a = sqrt(1.0 - b * b);
  float k = dot(p, vec2(-b, a));
  if (k < 0.0) return length(p) - r1;
  if (k > a * h) return length(p - vec2(0.0, h)) - r2;
  return dot(p, vec2(a, b)) - r1;
}
// a straight edge a->b; negative on the side where c0 lies
float edge(vec2 p, vec2 a, vec2 b, vec2 c0) {
  vec2 e = b - a, n = normalize(vec2(e.y, -e.x));
  if (dot(n, a - c0) < 0.0) n = -n;   // make n point away from c0
  return dot(p - a, n);
}
float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, vec2 c0) {
  c0 = (a + b + c + d) * 0.25;
  return max(max(edge(p, a, b, c0), edge(p, b, c, c0)), max(edge(p, c, d, c0), edge(p, d, a, c0)));
}
float penta(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, vec2 e, vec2 c0) {
  c0 = (a + b + c + d + e) * 0.2;
  return max(max(max(edge(p, a, b, c0), edge(p, b, c, c0)), max(edge(p, c, d, c0), edge(p, d, e, c0))), edge(p, e, a, c0));
}
float groove(float x, float at) { float t = (x - at) / 0.17; return exp(-t * t); }

// x: distance to the hull, y: height, z: part (0 outer blade or wing, 1 body,
// 2 engine, 3 canopy, 4 barb)
vec3 model(vec2 p, bool red) {
  vec2 q = vec2(p.x, abs(p.y));
  float d, h, mat;
  if (red) {
    // Two prongs, a kite of a body, barbs at the shoulders, one flared bell.
    float dP = quad(q, vec2(4.4, 0.0), vec2(11.6, 2.25), vec2(11.65, 3.55), vec2(2.6, 5.2), vec2(7.0, 2.6));
    float dB = penta(q, vec2(5.0, 0.0), vec2(2.6, 5.2), vec2(-3.2, 4.9), vec2(-7.6, 2.6), vec2(-8.4, 0.0), vec2(-1.0, 0.0));
    float dE = quad(q, vec2(-6.4, 0.0), vec2(-6.4, 2.4), vec2(-12.2, 3.3), vec2(-12.2, 0.0), vec2(-9.0, 0.0));
    float dK = quad(q, vec2(3.0, 4.8), vec2(-1.7, 6.3), vec2(-2.6, 4.2), vec2(1.0, 4.0), vec2(0.0, 4.6));
    float dC = (abs(q.x - 0.8) / 2.8 + q.y / 1.4 - 1.0) * 1.2;
    float hP = dP < 0.0 ? 1.2 * clamp(-dP / 1.5, 0.0, 1.0) : 0.0;
    float hB = dB < 0.0 ? 0.9 + 1.5 * clamp(-dB / 2.2, 0.0, 1.0) : 0.0;
    float hE = dE < 0.0 ? 0.2 + 1.2 * clamp(-dE / 2.0, 0.0, 1.0) : 0.0;
    float hK = dK < 0.0 ? 0.6 * clamp(-dK / 1.2, 0.0, 1.0) : 0.0;
    h = max(max(max(hP, hB), hE), hK);
    mat = hK > hB && hK > hP ? 4.0 : (hP >= hB && hP >= hE ? 0.0 : (hE > hB ? 2.0 : 1.0));
    h -= 0.22 * groove(q.x, -3.4) * step(mat, 1.5) * step(0.5, mat);
    if (mat == 1.0) h += 0.45 * clamp(1.0 - q.y / 1.1, 0.0, 1.0);
    if (dC < 0.0) { h += 0.4 * clamp(-dC / 0.8, 0.0, 1.0); mat = 3.0; }
    d = min(min(min(dP, dB), dE), dK);
  } else {
    // A round nose, broad wings swept back, an engine pod on each wing.
    float dF = tube(vec2(q.y, q.x + 6.0), 2.45, 1.7, 16.6);
    float dW = quad(q, vec2(4.0, 2.0), vec2(-4.2, 5.9), vec2(-6.9, 5.7), vec2(-6.6, 2.0), vec2(0.0, 4.0)) - 0.6;
    float dN = tube(vec2(q.y - 3.5, -q.x - 3.0), 1.3, 1.7, 7.3);
    dN = max(dN, -(q.x + 11.5));
    vec2 ce = (q - vec2(5.8, 0.0)) / vec2(2.6, 1.15);
    float dC = (length(ce) - 1.0) * 1.15;
    float hW = dW < 0.0 ? 0.9 * circ(-dW / 1.8) : 0.0;
    float hN = dN < 0.0 ? 0.6 + 1.2 * circ(-dN / 1.6) : 0.0;
    float hF = dF < 0.0 ? 0.8 + 1.7 * circ(-dF / 2.6) : 0.0;
    h = max(max(hW, hN), hF);
    mat = hW >= hF && hW >= hN ? 0.0 : (hN >= hF ? 2.0 : 1.0);
    if (mat == 0.0) h -= 0.2 * groove(q.x, -1.8);
    if (mat == 1.0) h -= 0.2 * groove(q.x, -1.0) * step(q.y, 1.6);
    if (dC < 0.0) { h += 0.5 * circ(-dC / 1.15); mat = 3.0; }
    d = min(min(dF, dW), dN);
  }
  return vec3(d, h, mat);
}
float heightAt(vec2 p, bool red) {
  if (p.x > 13.5 || p.x < -13.5 || p.y > 8.0 || p.y < -8.0) return 0.0;
  return model(p, red).y;
}

void main() {
  vec2 p = v_p;
  bool red = v_a.w == 1.0 || v_a.w == 3.0;
  float seed = v_b.z, appear = v_b.w;
  vec3 side = red ? vec3(1.0, 0.30, 0.10) : vec3(0.24, 0.62, 1.0);
  if (v_a.w > 1.5) side = vec3(0.72, 0.76, 0.82);
  vec2 q = vec2(p.x, abs(p.y));

  // Only where the hull can be is its shape worked out; the rest of the quad is flame and glow.
  float aa = 1.5 * u_px;
  float d = max(abs(p.y) - 6.6, abs(p.x - 0.05) - 12.35);
  vec3 m = vec3(d, 0.0, 0.0);
  if (d < 2.0 * aa) { m = model(p, red); d = m.x; }
  float alpha = clamp(0.5 - d / aa, 0.0, 1.0);
  vec3 col = vec3(0.0);

  if (d < aa) {
    float h = m.y, mat = m.z;
    const float e = 0.22;
    vec3 n = normalize(vec3(-(heightAt(p + vec2(e, 0.0), red) - h) / e, -(heightAt(p + vec2(0.0, e), red) - h) / e, 1.0));
    vec3 L = normalize(v_L);
    // tall parts throw a shadow down the sun's way
    float sh = 1.0;
    vec2 ld = L.xy / max(length(L.xy), 1e-3);
    float rise = L.z / max(length(L.xy), 1e-3);
    float hs1 = heightAt(p + ld * 1.3, red) - (h + rise * 1.3);
    float hs2 = heightAt(p + ld * 3.0, red) - (h + rise * 3.0);
    sh = 1.0 - smoothstep(0.0, 0.45, max(hs1, hs2));

    vec3 alb; float gloss = 1.0;
    vec3 emi = vec3(0.0);
    float lamp;
    if (red) {
      alb = mat < 0.5 ? vec3(0.80, 0.17, 0.09) : mat < 1.5 ? vec3(0.42, 0.07, 0.06) : mat < 2.5 ? vec3(0.16, 0.09, 0.09) : mat < 3.5 ? vec3(0.12, 0.03, 0.01) : vec3(0.56, 0.10, 0.07);
      if (mat > 2.5 && mat < 3.5) gloss = 2.6;
      float e1 = edge(q, vec2(4.4, 0.0), vec2(11.6, 2.25), vec2(7.0, 2.6));
      float slit = (1.0 - smoothstep(0.26 - aa, 0.26 + aa, abs(e1 + 1.1))) * step(5.2, q.x) * step(e1, -0.3);
      lamp = exp(-pow(length((q - vec2(-11.7, 0.0)) / vec2(1.5, 2.3)), 2.0) * 1.5);
      emi += side * (slit * 1.1 + lamp * 0.8) + vec3(1.0, 0.95, 0.88) * lamp * lamp * 0.9;
    } else {
      alb = mat < 0.5 ? vec3(0.13, 0.30, 0.78) : mat < 1.5 ? vec3(0.42, 0.62, 0.95) : mat < 2.5 ? vec3(0.30, 0.46, 0.80) : vec3(0.02, 0.06, 0.14);
      if (mat > 2.5) gloss = 2.6;
      float e1 = edge(q, vec2(4.0, 2.0), vec2(-4.2, 5.9), vec2(0.0, 4.0));
      float strip = (1.0 - smoothstep(0.24 - aa, 0.24 + aa, abs(e1 + 1.3))) * step(2.4, q.y);
      lamp = exp(-pow(length((q - vec2(-11.4, 3.5)) / vec2(1.3, 1.35)), 2.0) * 1.5);
      vec2 wt = q - vec2(-5.2, 6.0);
      emi += side * (strip * 1.1 + lamp * 0.8 + exp(-dot(wt, wt) / 0.35) * 1.6) + vec3(1.0, 0.95, 0.88) * lamp * lamp * 0.9;
    }
    if (v_a.w > 1.5) {
      float g = dot(alb, vec3(0.3, 0.5, 0.2));
      alb = mix(vec3(g), vec3(0.40, 0.42, 0.46), 0.5);   // nobody's ships: quieter than either side's
      emi *= 0.4;
    }
    // hurt ships: scorched plates and embers
    float dmg = 1.0 - v_b.x;
    float nz = texture(u_noise, p * 0.021 + vec2(seed * 0.137, seed * 0.291)).a;
    float hurt = smoothstep(0.15, 0.7, dmg);
    alb *= 1.0 - 0.6 * smoothstep(0.50, 0.72, nz) * hurt;
    emi += vec3(1.0, 0.32, 0.06) * 2.6 * smoothstep(0.70, 0.90, nz) * smoothstep(0.3, 0.9, dmg) * (0.55 + 0.45 * sin(u_tick * 0.9 + seed * 50.0));

    float ndl = max(dot(n, L), 0.0);
    col = alb * (vec3(1.0, 0.94, 0.84) * 1.35 * ndl * sh + vec3(0.06, 0.08, 0.14) + side * 0.06);
    col += vec3(1.0, 0.97, 0.92) * pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 70.0) * sh * 0.5 * gloss;
    col += emi * appear;
    col += vec3(1.0, 0.95, 0.88) * v_c.y * (0.35 + 0.5 * smoothstep(0.0, 1.4, -d));   // struck: the plates light up, brightest at the rim
    col *= mix(0.35, 1.0, smoothstep(0.0, 0.7, -d));   // a dark rim keeps packed ships apart
  }

  // engines: a hot core, a breath of light, and the flame behind
  float flick = 0.88 + 0.12 * sin(u_tick * 1.7 + seed * 12.9898);
  float es = red ? 1.5 : 1.0;
  vec2 dp = q - (red ? vec2(-12.2, 0.0) : vec2(-11.6, 3.5));
  float len = (3.0 + 2.5 * v_c.x + 4.5 * v_b.y) * flick * (red ? 1.25 : 1.0) * (v_a.w > 1.5 ? 0.5 : 1.0);   // grey ships loiter
  float t = -dp.x / len;
  float wd = es * mix(1.55, 0.3, clamp(t, 0.0, 1.0));
  float prof = exp(-(dp.y * dp.y) / (wd * wd));
  float flame = prof * step(0.0, -dp.x) * pow(max(1.0 - t, 0.0), 1.3) * step(t, 1.0);
  float halo = exp(-dot(dp, dp) / (5.0 * es * es)) * 0.2;
  vec3 glow = (side * (halo + flame * 1.0) + vec3(1.0, 0.95, 0.9) * flame * prof * prof * 0.5 * max(1.0 - t * 1.6, 0.0)) * appear * (1.0 + 0.6 * v_b.y) * (v_a.w > 1.5 ? 0.55 : 1.0);
  o = vec4(col * alpha + glow, alpha);
}`;

// ---- engine trails: ribbons through where each ship has been -------------------
export const VS_TRAIL = `#version 300 es
layout(location=0) in vec4 a_v;   // x, y, age 0..1, across -1..1
layout(location=1) in float a_k;  // 0 blue, 1 red, 2 grey
${CAM}
out vec3 v_v;
void main() { v_v = vec3(a_v.z, a_v.w, a_k); gl_Position = toClip(a_v.xy); }`;

export const FS_TRAIL = `#version 300 es
precision highp float;
in vec3 v_v;
uniform vec3 u_pal[3];
out vec4 o;
void main() {
  float w = max(0.0, 1.0 - v_v.y * v_v.y), f = max(0.0, 1.0 - v_v.x);
  vec3 c = v_v.z < 0.5 ? u_pal[0] : (v_v.z < 1.5 ? u_pal[1] : u_pal[2]);
  o = vec4(c * w * w * f * f * 0.9, 0.0);
}`;

// ---- bolts and sparks: a streak from one point to another ----------------------
export const VS_STREAK = `#version 300 es
layout(location=0) in vec2 a_c;
layout(location=1) in vec4 i_a;   // tail xy, head xy
layout(location=2) in vec4 i_b;   // rgb, strength
layout(location=3) in vec2 i_c;   // width, kind (0 bolt, 1 spark)
${CAM}
out vec2 v_u; out vec4 v_col; out float v_k;
void main() {
  vec2 d = i_a.zw - i_a.xy;
  vec2 t = d / max(length(d), 1e-3), nr = vec2(-t.y, t.x);
  float u = a_c.x, v = a_c.y * 2.0 - 1.0;
  v_u = vec2(u, v); v_col = i_b; v_k = i_c.y;
  gl_Position = toClip(mix(i_a.xy, i_a.zw, u) + nr * v * i_c.x + t * (u * 2.0 - 1.0) * i_c.x);
}`;

export const FS_STREAK = `#version 300 es
precision highp float;
in vec2 v_u; in vec4 v_col; in float v_k;
out vec4 o;
void main() {
  float taper = v_k < 0.5 ? v_u.x * v_u.x : sin(v_u.x * 3.14159265);   // a bolt thins out behind it
  float prof = exp(-v_u.y * v_u.y * 4.5), core = exp(-v_u.y * v_u.y * 26.0);
  o = vec4((v_col.rgb * prof * 1.5 + vec3(1.0, 0.97, 0.92) * core * 1.7) * taper * v_col.a, 0.0);
}`;

// ---- soft lights, and flat plates for the HUD ----------------------------------
export const VS_GLOW = `#version 300 es
layout(location=0) in vec2 a_c;
layout(location=1) in vec4 i_a;   // x, y, half width, half height
layout(location=2) in vec4 i_b;   // rgb, alpha
layout(location=3) in vec2 i_c;   // softness (light) or corner + border (plate)
${CAM}
out vec2 v_l; out vec2 v_r; out vec4 v_col; out vec2 v_c;
void main() {
  v_r = i_a.zw; v_l = (a_c * 2.0 - 1.0) * i_a.zw; v_col = i_b; v_c = i_c;
  gl_Position = toClip(i_a.xy + v_l);
}`;

export const FS_GLOW = `#version 300 es
precision highp float;
in vec2 v_l; in vec2 v_r; in vec4 v_col; in vec2 v_c;
out vec4 o;
void main() {
  if (v_c.y < 0.0) {
    float k = 2.5 + 4.0 * v_c.x;
    float i = exp(-dot(v_l / v_r, v_l / v_r) * k) - exp(-k);
    o = vec4(v_col.rgb * v_col.a * max(i, 0.0) / (1.0 - exp(-k)), 0.0);
  } else {
    vec2 q = abs(v_l) - v_r + v_c.y;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - v_c.y;
    float inside = clamp(0.5 - sd / max(fwidth(sd), 1e-3), 0.0, 1.0);
    float edge = clamp(0.5 + (sd + v_c.x) / max(fwidth(sd), 1e-3), 0.0, 1.0) * inside;   // a brighter line round the rim
    vec3 c = v_col.rgb * (1.0 + 1.2 * edge) + 0.25 * edge;
    o = vec4(c * v_col.a * inside, v_col.a * inside);
  }
}`;

// ---- a ship dying: flash, fireball, embers -------------------------------------
export const VS_BOOM = `#version 300 es
layout(location=0) in vec2 a_c;
layout(location=1) in vec4 i_a;   // x, y, age in ticks, seed
layout(location=2) in vec2 i_b;   // colour (0..2), size
${CAM}
out vec2 v_l; out vec4 v_a; out vec2 v_b;
void main() {
  v_l = (a_c * 2.0 - 1.0) * 50.0 * i_b.y; v_a = i_a; v_b = i_b;
  gl_Position = toClip(i_a.xy + v_l);
}`;

export const FS_BOOM = `#version 300 es
precision highp float;
in vec2 v_l; in vec4 v_a; in vec2 v_b;
uniform sampler2D u_noise;
uniform vec3 u_pal[3];
out vec4 o;
void main() {
  if (v_a.z < 0.0) discard;
  float t = v_a.z / 60.0, sc = v_b.y;
  vec3 side = v_b.x < 0.5 ? u_pal[0] : (v_b.x < 1.5 ? u_pal[1] : u_pal[2]);
  float r = length(v_l);
  vec2 nuv = v_l * (0.022 / sc) + vec2(v_a.w * 0.137, v_a.w * 0.291);
  float nn = texture(u_noise, nuv).g * 0.6 + texture(u_noise, nuv * 2.7 + 0.37).r * 0.4;
  // the ball grows fast, then swells slowly; noise eats it away as it cools
  float R = (4.0 + 15.0 * (1.0 - exp(-t * 9.0))) * sc;
  float k = r / R;
  float cool = 1.0 - exp(-t * 3.0);
  float heat = max(0.0, 1.0 - k) * (1.0 - 0.85 * cool) + (nn - 0.5) * 0.9 * (0.4 + k);
  float body = smoothstep(0.02, 0.22, heat) * (1.0 - smoothstep(0.95, 1.2, k));
  vec3 fire = (side * (0.55 * smoothstep(0.02, 0.3, heat) + 1.6 * smoothstep(0.25, 0.7, heat)) + vec3(1.0, 0.97, 0.92) * 3.0 * smoothstep(0.75, 1.15, heat)) * body;
  float flash = exp(-r * r / (110.0 * sc * sc)) * exp(-t * 26.0) * 7.0;
  float sm = exp(-t * 1.8) * smoothstep(0.05, 0.35, t);
  vec3 embers = mix(vec3(0.9, 0.22, 0.04), side, 0.3) * sm * 1.1 * smoothstep(0.5, 0.8, nn) * exp(-k * k * 1.4);
  o = vec4(fire + vec3(1.0, 0.97, 0.92) * flash + embers, 0.0);
}`;

// ---- rings: the wave a hit or a fallen planet sends out ------------------------
export const VS_RING = `#version 300 es
layout(location=0) in vec2 a_c;
layout(location=1) in vec4 i_a;   // x, y, radius, width
layout(location=2) in vec4 i_b;   // rgb, alpha
layout(location=3) in vec2 i_c;   // seed, how much glow trails inside
${CAM}
out vec2 v_l; out vec4 v_a; out vec4 v_b; out vec2 v_c;
void main() {
  float ext = i_a.z + i_a.w * 6.0 + 2.0;
  v_l = (a_c * 2.0 - 1.0) * ext; v_a = i_a; v_b = i_b; v_c = i_c;
  gl_Position = toClip(i_a.xy + v_l);
}`;

export const FS_RING = `#version 300 es
precision highp float;
in vec2 v_l; in vec4 v_a; in vec4 v_b; in vec2 v_c;
uniform sampler2D u_noise;
out vec4 o;
void main() {
  float d = length(v_l) - v_a.z, w = v_a.w;
  float a = exp(-d * d / (w * w));
  if (d < 0.0) a += exp(d / (w * 3.5)) * v_c.y;
  float n = texture(u_noise, v_l / (v_a.z + 8.0) * 0.35 + v_c.x).g;
  o = vec4(v_b.rgb * a * (0.45 + 1.0 * n) * v_b.a, 0.0);
}`;

// ---- figures -------------------------------------------------------------------
export const VS_TEXT = `#version 300 es
layout(location=0) in vec2 a_c;
layout(location=1) in vec4 i_a;   // x, y, width, height (top-left corner)
layout(location=2) in vec4 i_b;   // u0, v0, u1, v1
layout(location=3) in vec4 i_c;   // rgb, alpha
${CAM}
out vec2 v_uv; out vec4 v_col;
void main() {
  v_uv = mix(i_b.xy, i_b.zw, a_c); v_col = i_c;
  gl_Position = toClip(i_a.xy + a_c * i_a.zw);
}`;

export const FS_TEXT = `#version 300 es
precision highp float;
in vec2 v_uv; in vec4 v_col;
uniform sampler2D u_atlas;
out vec4 o;
void main() {
  vec4 t = texture(u_atlas, v_uv);
  float core = t.r, edge = max(t.g, t.r);
  o = vec4((v_col.rgb * core + vec3(0.010, 0.014, 0.028) * (edge - core)) * v_col.a, edge * v_col.a);
}`;
