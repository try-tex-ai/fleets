export const FULLSCREEN_VERTEX = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = gl_VertexID == 0 ? vec2(-1.0, -1.0) : gl_VertexID == 1 ? vec2(3.0, -1.0) : vec2(-1.0, 3.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const NOISE = `
float hash11(float p) { return fract(sin(p * 127.1) * 43758.5453123); }
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec2 hash22(vec2 p) {
  float n = hash21(p);
  return vec2(n, hash21(p + n + 19.19));
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float value = 0.0, amplitude = 0.5;
  mat2 turn = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise2(p);
    p = turn * p * 2.03 + 7.7;
    amplitude *= 0.5;
  }
  return value;
}`;

export const BACKGROUND_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColour;
uniform vec4 uView;
uniform vec2 uResolution;
${NOISE}
vec3 stars(vec2 world, float cell, float threshold, float brightness) {
  vec2 grid = world / cell;
  vec2 id = floor(grid);
  vec2 rnd = hash22(id);
  vec2 at = id + 0.12 + rnd * 0.76;
  vec2 delta = (grid - at) * cell;
  float present = step(threshold, hash21(id + 31.7));
  float size = mix(0.45, 1.15, hash21(id + 8.1));
  float d = length(delta);
  float core = exp(-d * d / max(0.1, size * size));
  float glow = exp(-d * 0.65) * 0.22;
  float ray = (exp(-abs(delta.x) * 3.0) + exp(-abs(delta.y) * 3.0)) * exp(-d * 0.28) * 0.12;
  float rare = step(0.975, hash21(id + 71.3));
  vec3 tint = mix(vec3(0.48, 0.70, 1.0), vec3(1.0, 0.79, 0.56), hash21(id + 4.9));
  return tint * present * brightness * (core + glow + ray * rare);
}
void main() {
  vec2 world = uView.xy + vec2(vUv.x, 1.0 - vUv.y) * uView.zw;
  vec2 p = world * 0.0022;
  float warp = fbm(p * 0.72 + vec2(4.1, 9.2));
  float cloud = fbm(p + vec2(warp * 1.9, -warp * 1.2));
  float filament = fbm(p * 2.1 + vec2(cloud * 2.4, warp));
  float lane = exp(-pow((world.y - 355.0 - sin(world.x * 0.004) * 105.0) / 300.0, 2.0));
  float veil = smoothstep(0.33, 0.78, cloud) * lane;
  vec3 colour = vec3(0.006, 0.010, 0.026);
  colour += vec3(0.028, 0.036, 0.090) * cloud;
  colour += vec3(0.090, 0.050, 0.180) * veil;
  colour += vec3(0.015, 0.110, 0.130) * pow(max(0.0, filament - 0.34), 1.4) * lane;
  colour += vec3(0.180, 0.060, 0.030) * pow(max(0.0, cloud - 0.54), 1.8) * lane;
  colour += stars(world, 91.0, 0.43, 0.78);
  colour += stars(world + 37.0, 47.0, 0.76, 0.42);
  vec2 centred = vUv - 0.5;
  colour *= 1.0 - dot(centred, centred) * 0.40;
  float dither = hash21(gl_FragCoord.xy) / 255.0;
  outColour = vec4(colour + dither, 1.0);
}`;

export const PLANET_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
layout(location=1) in vec3 aCentre;
layout(location=2) in vec4 aInfo;
layout(location=3) in vec4 aExtra;
uniform vec4 uView;
out vec2 vP;
out vec4 vInfo;
out vec4 vExtra;
void main() {
  vP = aQuad * 2.8;
  vInfo = aInfo;
  vExtra = aExtra;
  vec2 world = aCentre.xy + aQuad * aCentre.z * 2.8;
  vec2 clip = vec2((world.x - uView.x) / uView.z * 2.0 - 1.0,
                   1.0 - (world.y - uView.y) / uView.w * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

export const PLANET_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vP;
in vec4 vInfo;
in vec4 vExtra;
out vec4 outColour;
uniform float uTick;
${NOISE}
vec3 ownerColour(float owner) {
  if (owner < 1.5 && owner > 0.5) return vec3(0.12, 0.83, 1.0);
  if (owner > 1.5) return vec3(1.0, 0.27, 0.15);
  return vec3(0.50, 0.55, 0.65);
}
void main() {
  float radius = length(vP);
  float id = vInfo.y;
  float owner = vInfo.x;
  vec3 faction = ownerColour(owner);
  vec3 colour = vec3(0.0);
  float alpha = 0.0;
  if (radius < 1.015) {
    float z = sqrt(max(0.0, 1.0 - radius * radius));
    vec3 normal = normalize(vec3(vP.x, vP.y, z + 0.001));
    vec3 light = normalize(vec3(-0.62, -0.72, 0.70));
    float diffuse = max(0.0, dot(normal, light));
    float texture = fbm(vP * 3.3 + id * 5.17);
    float detail = fbm(vP * 9.0 - id * 2.31);
    float style = mod(id, 4.0);
    vec3 surface;
    if (style < 0.5) {
      float land = smoothstep(0.48, 0.59, texture + detail * 0.16);
      surface = mix(vec3(0.015, 0.120, 0.220), vec3(0.08, 0.32, 0.28), land);
      surface = mix(surface, vec3(0.29, 0.47, 0.32), smoothstep(0.63, 0.78, detail) * land);
      float clouds = smoothstep(0.57, 0.72, fbm(vP * 5.5 + vec2(id, 3.0)));
      surface = mix(surface, vec3(0.69, 0.83, 0.87), clouds * 0.58);
      float ice = smoothstep(0.70, 0.93, abs(vP.y) + detail * 0.12);
      surface = mix(surface, vec3(0.67, 0.85, 0.91), ice);
    } else if (style < 1.5) {
      float bands = sin((vP.y + (texture - 0.5) * 0.15) * 25.0 + id) * 0.5 + 0.5;
      surface = mix(vec3(0.19, 0.10, 0.14), vec3(0.63, 0.40, 0.25), bands);
      surface += vec3(0.18, 0.12, 0.07) * smoothstep(0.64, 0.79, detail);
      float storm = exp(-length((vP - vec2(0.36, 0.20)) * vec2(2.0, 5.0)) * 5.0);
      surface += vec3(0.35, 0.14, 0.06) * storm;
    } else if (style < 2.5) {
      float ridge = abs(texture * 2.0 - 1.0);
      surface = mix(vec3(0.055, 0.064, 0.09), vec3(0.34, 0.25, 0.20), ridge);
      float lava = smoothstep(0.73, 0.86, detail + (1.0 - diffuse) * 0.08);
      surface += vec3(0.70, 0.12, 0.018) * lava;
    } else {
      float bands = sin(vP.y * 19.0 + texture * 5.0) * 0.5 + 0.5;
      surface = mix(vec3(0.075, 0.12, 0.18), vec3(0.34, 0.50, 0.53), bands * 0.62 + detail * 0.38);
      surface += vec3(0.12, 0.18, 0.20) * smoothstep(0.62, 0.77, texture);
    }
    float lightWrap = 0.10 + diffuse * 1.12;
    vec3 lit = surface * lightWrap;
    float specular = pow(max(0.0, dot(reflect(-light, normal), vec3(0, 0, 1))), 28.0);
    lit += vec3(0.42, 0.60, 0.70) * specular * 0.32;
    float rim = pow(1.0 - z, 3.2);
    lit += faction * rim * (0.10 + diffuse * 0.28);
    float cities = step(0.91, noise2(vP * 35.0 + id)) * (1.0 - smoothstep(0.03, 0.28, diffuse)) * step(0.5, owner);
    lit += faction * cities * 0.75;
    float damage = 1.0 - vExtra.x;
    lit += vec3(0.8, 0.12, 0.025) * damage * smoothstep(0.63, 0.82, detail) * 0.6;
    colour = lit;
    alpha = 1.0 - smoothstep(0.992, 1.015, radius);
  }
  float outside = max(0.0, radius - 1.0);
  float halo = exp(-outside * 4.6) * smoothstep(2.25, 1.0, radius) * (1.0 - step(0.995, radius));
  float atmosphere = exp(-abs(radius - 1.025) * 25.0) * (0.45 + 0.55 * max(0.0, dot(normalize(vec3(vP, 0.2)), normalize(vec3(-0.6, -0.7, 0.5)))));
  float glow = halo * 0.30 + atmosphere * 0.52;
  colour += faction * glow * (0.95 + 0.3 * (1.0 - vExtra.x));
  alpha = max(alpha, glow * 0.72);
  float angle = atan(vP.y, vP.x);
  float ringRadius = 1.29 + vExtra.y * 0.035;
  float ring = exp(-abs(radius - ringRadius) * 90.0);
  float blueRing = exp(-abs(radius - ringRadius - 0.095) * 115.0);
  float redDashes = smoothstep(-0.15, 0.25, sin(angle * 6.0 + 0.4));
  float redSpikes = pow(max(0.0, cos(angle * 6.0)), 24.0) * exp(-abs(radius - ringRadius - 0.09) * 24.0);
  float ownerRing = owner < 1.5 && owner > 0.5 ? ring + blueRing * 0.75 : owner > 1.5 ? ring * redDashes + redSpikes : ring * 0.28;
  colour += faction * ownerRing * 0.75;
  alpha = max(alpha, ownerRing * 0.70);
  float strengthAngle = mod(angle + 1.5707963 + 6.2831853, 6.2831853) / 6.2831853;
  float strengthArc = exp(-abs(radius - 1.43) * 95.0) * step(strengthAngle, vExtra.x) * step(vExtra.x, 0.999);
  colour += mix(vec3(1.0, 0.20, 0.05), vec3(1.0, 0.78, 0.30), vExtra.x) * strengthArc;
  alpha = max(alpha, strengthArc);
  if (vInfo.w > 0.5) {
    float bubble = exp(-abs(radius - 1.57) * 45.0);
    float facets = pow(abs(sin(angle * 9.0 + radius * 8.0 - uTick * 0.018)), 18.0);
    float shield = bubble * (0.45 + facets * 0.55) + exp(-abs(radius - 1.53) * 9.0) * 0.035;
    colour += ownerColour(vInfo.w) * shield * 0.95;
    alpha = max(alpha, shield * 0.45);
  }
  float captureAge = vInfo.z;
  if (captureAge < 150.0) {
    float t = captureAge / 150.0;
    float waveRadius = 1.05 + t * 1.55;
    float wave = exp(-abs(radius - waveRadius) * 32.0) * (1.0 - t);
    colour += faction * wave * 1.1;
    alpha = max(alpha, wave * 0.65);
  }
  if (radius > 2.65) discard;
  outColour = vec4(colour * max(alpha, 0.001), alpha);
}`;

export const SHIP_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
layout(location=1) in vec3 aShip;
layout(location=2) in vec4 aInfo;
uniform vec4 uView;
out vec2 vP;
out vec4 vInfo;
void main() {
  vP = aQuad * vec2(38.0, 20.0);
  vInfo = aInfo;
  float c = cos(aShip.z), s = sin(aShip.z);
  vec2 local = aQuad * vec2(38.0, 20.0);
  vec2 world = aShip.xy + mat2(c, s, -s, c) * local;
  vec2 clip = vec2((world.x - uView.x) / uView.z * 2.0 - 1.0,
                   1.0 - (world.y - uView.y) / uView.w * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

export const SHIP_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vP;
in vec4 vInfo;
out vec4 outColour;
uniform float uTick;
float sdCapsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float sdTriangle(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
  vec2 v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
float ellipse(vec2 p, vec2 r) { return (length(p / r) - 1.0) * min(r.x, r.y); }
void main() {
  float side = vInfo.x;
  float seed = vInfo.y;
  bool blue = side < 1.5;
  vec2 p = vP;
  vec2 q = vec2(p.x, abs(p.y));
  float hull, body, wings, pods;
  if (blue) {
    body = sdCapsule(p, vec2(-8.8, 0.0), vec2(8.6, 0.0), 1.35);
    body = min(body, sdTriangle(p, vec2(3.0, -1.8), vec2(12.0, 0.0), vec2(3.0, 1.8)));
    float prongs = sdCapsule(q, vec2(-1.5, 2.0), vec2(10.7, 1.35), 0.68);
    wings = min(sdTriangle(q, vec2(-9.0, 1.25), vec2(-3.1, 6.0), vec2(1.8, 1.9)),
                sdTriangle(q, vec2(-9.0, 1.25), vec2(-6.8, 4.9), vec2(-3.1, 6.0)));
    pods = sdRoundBox(q - vec2(-8.1, 2.35), vec2(2.5, 1.05), 0.55);
    hull = min(min(body, prongs), min(wings, pods));
  } else {
    body = sdRoundBox(p - vec2(-0.8, 0.0), vec2(8.5, 1.75), 1.15);
    body = min(body, sdTriangle(p, vec2(4.0, -2.35), vec2(12.0, 0.0), vec2(4.0, 2.35)));
    pods = sdRoundBox(q - vec2(-0.8, 4.15), vec2(6.0, 1.45), 0.80);
    wings = sdTriangle(q, vec2(-11.0, 1.7), vec2(-6.8, 6.35), vec2(-3.4, 2.35));
    float stern = sdRoundBox(p - vec2(-9.0, 0.0), vec2(2.6, 3.15), 0.65);
    hull = min(min(body, pods), min(wings, stern));
  }
  float aa = max(0.035, fwidth(hull) * 0.85);
  float mask = 1.0 - smoothstep(-aa, aa, hull);
  vec3 cyan = vec3(0.10, 0.82, 1.0);
  vec3 coral = vec3(1.0, 0.29, 0.15);
  vec3 faction = blue ? cyan : coral;
  if (side < 0.5) faction = vec3(0.58, 0.64, 0.70);
  float engineY = blue ? 2.15 : 3.05;
  float back = -p.x - 10.4;
  float trailLength = mix(28.0, 43.0, vInfo.w);
  float flicker = 0.88 + 0.12 * sin(uTick * 0.42 + seed * 7.1);
  float trail = exp(-pow((q.y - engineY) / (0.72 + max(back, 0.0) * 0.025), 2.0))
              * exp(-max(back, 0.0) * 0.095) * smoothstep(0.0, 2.0, back)
              * (1.0 - smoothstep(trailLength - 8.0, trailLength, back));
  float engine = exp(-length((q - vec2(-10.65, engineY)) * vec2(0.85, 1.3)) * 1.25);
  float engineCore = exp(-length((q - vec2(-10.8, engineY)) * vec2(1.6, 2.4)) * 2.3);
  float shipGlow = exp(-max(hull, 0.0) * 0.65) * 0.12 * (1.0 - mask);
  float trailAlpha = trail * 0.32 * flicker + engine * 0.28 + shipGlow;
  vec3 trailColour = faction * (trail * 0.85 + engine * 1.35 + shipGlow * 0.8) + vec3(0.75, 0.92, 1.0) * engineCore * 1.6;
  float topLight = clamp(0.76 - p.y * 0.072 + p.x * 0.012, 0.18, 1.0);
  float bevel = clamp(-hull / 1.35, 0.0, 1.0);
  vec3 metal = blue ? vec3(0.24, 0.40, 0.48) : vec3(0.38, 0.22, 0.22);
  if (side < 0.5) metal = vec3(0.27, 0.29, 0.31);
  vec3 hullColour = metal * (0.40 + topLight * 0.85);
  float armour = 1.0 - smoothstep(-0.2, 0.25, ellipse(p - vec2(-1.0, -0.25), vec2(6.7, 1.15)));
  hullColour = mix(hullColour, vec3(0.40, 0.55, 0.60) * (0.45 + topLight * 0.70), armour * (blue ? 0.52 : 0.30));
  hullColour += vec3(0.36, 0.46, 0.52) * pow(1.0 - bevel, 2.0) * topLight * 0.65;
  float lowerPlate = smoothstep(0.2, 1.2, p.y) * mask;
  hullColour *= 1.0 - lowerPlate * 0.24;
  float seam = exp(-abs(abs(p.y) - (blue ? 1.65 : 2.25)) * 5.0) * 0.24;
  seam += exp(-abs(p.x + 3.0) * 7.0) * 0.25;
  seam += exp(-abs(p.x - 2.5) * 8.0) * 0.18;
  hullColour *= 1.0 - seam;
  float canopy = 1.0 - smoothstep(-0.08, 0.15, ellipse(p - vec2(4.3, 0.0), blue ? vec2(2.5, 0.88) : vec2(2.1, 1.12)));
  vec3 glass = mix(faction * 0.24, vec3(0.75, 0.95, 1.0), clamp(0.65 - p.y * 0.35, 0.0, 1.0));
  hullColour = mix(hullColour, glass, canopy * 0.92);
  float stripe = exp(-abs(q.y - (blue ? 4.75 : 4.15)) * 2.8) * smoothstep(-7.0, -3.0, p.x) * (1.0 - smoothstep(0.0, 4.0, p.x));
  hullColour += faction * stripe * 0.75;
  float navigation = exp(-length(q - vec2(blue ? -3.1 : -6.8, blue ? 5.65 : 6.0)) * 3.0);
  hullColour += faction * navigation * 1.4;
  hullColour += faction * engine * 1.35 + vec3(1.0, 0.93, 0.72) * engineCore * 1.6;
  float damage = clamp(1.0 - vInfo.z, 0.0, 1.0);
  float scar = smoothstep(0.72, 0.92, sin(p.x * 4.3 + seed) * sin(p.y * 7.1 - seed) * 0.5 + 0.5) * damage;
  hullColour = mix(hullColour, vec3(0.12, 0.055, 0.035), scar * 0.7);
  float rim = exp(-abs(hull + 0.18) * 3.8);
  hullColour += mix(vec3(0.45, 0.59, 0.65), faction, 0.38) * rim * 0.34;
  vec3 premult = trailColour * trailAlpha;
  float alpha = trailAlpha;
  premult = hullColour * mask + premult * (1.0 - mask);
  alpha = mask + alpha * (1.0 - mask);
  if (alpha < 0.004) discard;
  outColour = vec4(premult, alpha);
}`;

export const SHOT_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
layout(location=1) in vec4 aLine;
layout(location=2) in vec4 aInfo;
uniform vec4 uView;
out vec2 vP;
out vec4 vInfo;
out float vLength;
void main() {
  vec2 delta = aLine.zw - aLine.xy;
  vLength = length(delta);
  float angle = atan(delta.y, delta.x);
  float c = cos(angle), s = sin(angle);
  vec2 local = aQuad * vec2(vLength * 0.5 + 4.0, 5.0);
  vP = local;
  vInfo = aInfo;
  vec2 world = (aLine.xy + aLine.zw) * 0.5 + mat2(c, s, -s, c) * local;
  vec2 clip = vec2((world.x - uView.x) / uView.z * 2.0 - 1.0,
                   1.0 - (world.y - uView.y) / uView.w * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

export const SHOT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vP;
in vec4 vInfo;
in float vLength;
out vec4 outColour;
void main() {
  float age = vInfo.y;
  float fade = pow(max(0.0, 1.0 - age / 10.0), 2.0);
  vec3 faction = vInfo.x < 1.5 ? vec3(0.12, 0.82, 1.0) : vec3(1.0, 0.25, 0.10);
  float along = vP.x / max(1.0, vLength) + 0.5;
  float packet = exp(-pow((along - clamp(age / 7.0, 0.0, 1.0)) * 9.0, 2.0));
  float line = exp(-abs(vP.y) * 3.8) * 0.24 + exp(-abs(vP.y) * 14.0) * 0.85;
  float ends = smoothstep(0.0, 0.05, along) * (1.0 - smoothstep(0.94, 1.0, along));
  float impact = exp(-length(vP - vec2(vLength * 0.5, 0.0)) * 1.5) * smoothstep(4.0, 8.0, age);
  vec3 colour = faction * (line * ends * (0.4 + packet) + impact * 1.8) + vec3(0.85, 0.95, 1.0) * line * packet * 0.7;
  outColour = vec4(colour * fade, 0.0);
}`;

export const EXPLOSION_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
layout(location=1) in vec4 aBurst;
layout(location=2) in vec4 aInfo;
uniform vec4 uView;
out vec2 vP;
out vec4 vInfo;
void main() {
  vP = aQuad;
  vInfo = aInfo;
  float scale = aInfo.z > 0.5 ? 145.0 : 34.0;
  vec2 world = aBurst.xy + aQuad * scale;
  vec2 clip = vec2((world.x - uView.x) / uView.z * 2.0 - 1.0,
                   1.0 - (world.y - uView.y) / uView.w * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

export const EXPLOSION_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vP;
in vec4 vInfo;
out vec4 outColour;
${NOISE}
void main() {
  float capture = vInfo.z;
  float age = vInfo.y;
  float duration = capture > 0.5 ? 180.0 : 100.0;
  float t = clamp(age / duration, 0.0, 1.0);
  float r = length(vP);
  float angle = atan(vP.y, vP.x);
  float seed = vInfo.w;
  vec3 faction = vInfo.x < 1.5 ? vec3(0.10, 0.78, 1.0) : vec3(1.0, 0.24, 0.08);
  float n = fbm(vP * 5.0 + seed * 3.7 + t * 1.5);
  vec3 colour = vec3(0.0);
  float alpha = 0.0;
  if (capture < 0.5) {
    float expand = 1.0 - pow(1.0 - min(t * 2.5, 1.0), 3.0);
    float fireRadius = 0.08 + expand * 0.46;
    float distorted = r + (n - 0.5) * 0.34 * expand;
    float torn = smoothstep(0.20, 0.60, n + (1.0 - r / max(fireRadius, 0.01)) * 0.23);
    float fire = (1.0 - smoothstep(fireRadius * 0.38, fireRadius, distorted)) * (1.0 - smoothstep(0.12, 0.53, t)) * (0.35 + torn * 0.85);
    float shell = exp(-abs(distorted - fireRadius) * 18.0) * (1.0 - smoothstep(0.20, 0.64, t)) * (0.4 + n);
    float core = exp(-r * r * 45.0) * (1.0 - smoothstep(0.0, 0.22, t));
    float waveRadius = 0.10 + t * 1.10;
    float wave = exp(-abs(r - waveRadius) * 70.0) * (1.0 - t) * (1.0 - t);
    float spokes = pow(abs(cos(angle * 7.0 + seed * 2.3 + n * 2.0)), 52.0);
    float sparks = spokes * exp(-abs(r - waveRadius * 0.80) * 16.0) * (1.0 - smoothstep(0.2, 0.85, t));
    float ejecta = 0.0;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float a = hash11(seed * 17.0 + fi * 9.3) * 6.2831853;
      vec2 direction = vec2(cos(a), sin(a));
      vec2 at = direction * (0.06 + t * (0.55 + hash11(seed + fi) * 0.60));
      vec2 delta = vP - at;
      float along = dot(delta, direction);
      float across = abs(delta.x * direction.y - delta.y * direction.x);
      float streak = exp(-across * 210.0) * exp(-abs(along + 0.018) * 42.0) * step(-0.07, along) * step(along, 0.025);
      ejecta += streak * (1.0 - smoothstep(0.45, 0.95, t));
    }
    vec3 fireColour = mix(vec3(1.0, 0.16, 0.015), vec3(1.0, 0.88, 0.43), clamp(core * 2.0 + (1.0 - t) * 0.55, 0.0, 1.0));
    colour = fireColour * (fire * 1.05 + shell * 0.72 + core * 2.3 + ejecta * 1.6) + faction * (wave * 0.85 + sparks * 0.85);
    float smoke = (1.0 - smoothstep(fireRadius * 0.65, fireRadius * 1.3 + t * 0.25, distorted))
                * smoothstep(0.12, 0.38, t) * (1.0 - smoothstep(0.55, 1.0, t));
    colour = mix(colour, vec3(0.055, 0.045, 0.065) * smoke, smoke * 0.65);
    alpha = smoke * 0.38;
  } else {
    float waveRadius = 0.05 + (1.0 - pow(1.0 - t, 2.0)) * 1.12;
    float wave = exp(-abs(r - waveRadius) * 45.0) * (1.0 - t);
    float second = exp(-abs(r - waveRadius * 0.72) * 75.0) * (1.0 - t) * 0.5;
    float flash = exp(-r * r * 13.0) * (1.0 - smoothstep(0.0, 0.18, t));
    float rays = pow(abs(cos(angle * 8.0 + seed)), 65.0) * exp(-abs(r - waveRadius * 0.65) * 8.0) * (1.0 - t);
    colour = faction * (wave * 1.35 + second + rays * 0.55) + vec3(1.0, 0.78, 0.40) * flash * 2.0;
    alpha = 0.0;
  }
  if (r > 1.0 || (colour.r + colour.g + colour.b + alpha) < 0.003) discard;
  outColour = vec4(colour, alpha);
}`;

export const BLOOM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColour;
uniform sampler2D uTexture;
uniform vec2 uDirection;
uniform float uExtract;
vec3 bright(vec2 uv) {
  vec3 c = texture(uTexture, uv).rgb;
  float b = max(c.r, max(c.g, c.b));
  return c * smoothstep(0.52, 0.94, b) * uExtract + c * (1.0 - uExtract);
}
void main() {
  vec3 colour = bright(vUv) * 0.227027;
  colour += bright(vUv + uDirection * 1.384615) * 0.316216;
  colour += bright(vUv - uDirection * 1.384615) * 0.316216;
  colour += bright(vUv + uDirection * 3.230769) * 0.070270;
  colour += bright(vUv - uDirection * 3.230769) * 0.070270;
  outColour = vec4(colour, 1.0);
}`;

export const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColour;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uOverlay;
${NOISE}
void main() {
  vec3 scene = texture(uScene, vUv).rgb;
  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 colour = scene + bloom * 0.48;
  colour = colour / (vec3(1.0) + colour * 0.16);
  colour = pow(max(colour, 0.0), vec3(0.94));
  vec2 p = vUv - 0.5;
  colour *= 1.0 - dot(p, p) * 0.24;
  vec4 ui = texture(uOverlay, vUv);
  colour = mix(colour, ui.rgb, ui.a);
  outColour = vec4(colour, 1.0);
}`;
