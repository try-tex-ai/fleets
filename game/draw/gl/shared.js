// What worlds.js and battle.js both stand on: whose is whose, chances that
// repeat, and pieces of shader. Change it only for all of them.

export const TAU = Math.PI * 2;
export const WHO = { blue: 0, red: 1, neutral: 2 };
// Each side's light, by WHO.
export const FIRE = [[0.18, 0.55, 1], [1, 0.2, 0.09], [0.6, 0.6, 0.6]];
// Where the sun stands on the map: everything is lit from there.
export const SUN = [640, 500];

// A number from 0 to 1 that depends only on what it is given. Never
// Math.random() or a clock: the same tick must draw the same picture.
export function hash(a, b = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (x) => 1 - (1 - clamp(x)) ** 3;

// --- pieces of shader ---

export const NOISE = `
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s/.97; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p.yzx*2.03+3.1; a*=.5; } return s/.94; }
`;
export const SUNP = `const vec2 SUN=vec2(${SUN[0]}.,${SUN[1]}.);\n`;
// For full(): uv is 0 to 1, from the bottom left.
export const FULL_VS = `out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0.,1.); }`;
// For quads(): corner() is -1 to 1, place() takes a point of the map.
export const PLACE = `uniform vec4 view; vec4 place(vec2 p){ vec2 q=(p-view.xy)/view.zw; return vec4(q.x*2.-1.,1.-q.y*2.,0.,1.); }
vec2 corner(){ return vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; }`;

// A tile of noise that repeats, for smoke and dust: frame.tile.
export const TILE_FS = `in vec2 uv; out vec4 o; ${NOISE}
float tn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+vec2(1,1),n)),f.x),f.y); }
float tf(vec2 p,float n){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*tn(p*n+float(i)*17.,n); n*=2.; a*=.5; } return s/.97; }
void main(){ float a=tf(uv,4.), b=tf(uv+.37,4.);
  float w=tf(uv+vec2(a,b)*.35,4.); float r=1.-abs(2.*tf(uv+.71,5.)-1.);
  o=vec4(a,b,w,r*r); }`;
