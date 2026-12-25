// The end of a frame: the glow round what is bright, then shock waves and
// film, onto the canvas. It holds the targets a frame is drawn into, one set
// for each size the battle may drop to, all made before the match.

import { FULL_VS } from './shared.js';

// Bloom: halve and blur, then add back up.
const DOWN_FS = `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float first;
void main(){ vec3 c=texture(src,uv+px*vec2(-1,-1)).rgb+texture(src,uv+px*vec2(1,-1)).rgb+texture(src,uv+px*vec2(-1,1)).rgb+texture(src,uv+px*vec2(1,1)).rgb; c*=.25;
  if(first>.5){ float b=max(c.r,max(c.g,c.b)); c*=smoothstep(.6,2.4,b); c=min(c,vec3(5.)); } o=vec4(c,1.); }`;
const UP_FS = `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float gain;
void main(){ vec3 c=vec3(0.); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ float w=(2.-abs(float(x)))*(2.-abs(float(y))); c+=texture(src,uv+px*vec2(x,y)).rgb*w; } o=vec4(c/16.*gain,1.); }`;

// The last pass: shock waves bend it, then film. waves: x y radius strength
const FILM_FS = `in vec2 uv; out vec4 o; uniform sampler2D scene,bloom; uniform vec4 view,w0,w1,w2; uniform vec2 shake; uniform float t;
vec2 bend(vec2 p,vec4 w){ if(w.w<=0.) return vec2(0.); vec2 d=p-w.xy; float r=length(d)+1e-3; float k=(r-w.z)/(w.z*.10+5.); return d/r*exp(-k*k)*w.w; }
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 p=view.xy+vec2(uv.x,1.-uv.y)*view.zw; vec2 b=bend(p,w0)+bend(p,w1)+bend(p,w2)+shake; vec2 u=uv-vec2(b.x,-b.y)/view.zw;
  vec3 c=texture(scene,u).rgb+texture(bloom,u).rgb*.24;
  float v=length((uv-.5)*vec2(1.,.8)); c*=1.-.55*smoothstep(.35,.85,v);
  c=max(c*1.16-vec3(.0042,.0040,.0032),0.); float top=max(c.r,max(c.g,c.b)); c=mix(c,vec3(top),smoothstep(2.5,14.,top)*.45); // the hottest light goes white
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=clamp(mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.16),0.,1.); c=pow(c,vec3(1./2.05));
  c+=(h(gl_FragCoord.xy+fract(t*.618)*91.)-.5)*.018; o=vec4(c,1.); }`;

const NONE = [0, 0, 0, 0];

export function createFinish({ program, target, into, full, blend }) {
  const down = program(FULL_VS, DOWN_FS), up = program(FULL_VS, UP_FS), film = program(FULL_VS, FILM_FS);
  let sets = [];
  return {
    // Makes the targets for each of these sizes, and drops the ones before.
    resize(sizes) {
      for (const s of sets) for (const t of [s.scene, s.light, ...s.bloom]) t.drop();
      sets = sizes.map(([w, h]) => {
        const bloom = [];
        for (let i = 0, a = w, b = h; i < 5; i++) { a = Math.max(2, Math.ceil(a / 2)); b = Math.max(2, Math.ceil(b / 2)); bloom.push(target(a, b)); }
        return { scene: target(w, h), light: target(Math.ceil(w / 4), Math.ceil(h / 4)), bloom };
      });
    },
    targets: (level) => sets[level],
    draw(level, { view, t, w, h, waves, shake }) {
      const { scene, bloom } = sets[level];
      blend('off');
      let from = scene;
      bloom.forEach((b, i) => { into(b); down.use({ src: from.tex, px: [1 / from.w, 1 / from.h], first: i ? 0 : 1 }); full(); from = b; });
      blend('add');
      for (let i = bloom.length - 1; i > 0; i--) { const s = bloom[i], d = bloom[i - 1]; into(d); up.use({ src: s.tex, px: [1 / s.w, 1 / s.h], gain: 0.8 }); full(); }
      into(null, w, h);
      blend('off');
      const [w0 = NONE, w1 = NONE, w2 = NONE] = waves.sort((p, q) => q[3] - p[3]);
      film.use({ scene: scene.tex, bloom: bloom[0].tex, view, t, w0, w1, w2, shake });
      full();
    },
  };
}
