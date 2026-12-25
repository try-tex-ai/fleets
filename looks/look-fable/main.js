// Fleets, drawn the look-fable way: the recorded match played through the real
// rules, and every picture made in our own WebGL2 shaders.
//
//   ?scene=NAME&seed=N&step=1   stands still; window.fleets = {ready, tick,
//                               advance(n), look(x, y, width)}
//   ?scene=NAME                 plays from two seconds before the scene's
//                               tick, over and over
//
// A frame is: space (baked once per view), planets, engine trails, hulls,
// fire; then a small bloom chain and one pass that puts it on the screen,
// with the counts drawn sharp on top. What moves follows the match's ticks.

import { step, TICK, WIDTH, HEIGHT } from '../../game/rules/index.js';
import { SCENES, startScene } from '../../game/scenes.js';
import { makeHulls, ENGINES } from './hulls.js';

// The scenes of scenes.json: [seed, tick].
const MOMENTS = {
  opening: [1, 0], battle: [1, 590], capture: [1, 667], start: [1, 0], shield: [1, 400],
  'wide-battle': [16, 5640], 'planet-close': [16, 5200], 'planet-taken': [16, 7735], chain: [16, 8990],
  'last-planet': [16, 9250], ships: [16, 8834], crowd: [16, 150],
};

const params = new URLSearchParams(location.search);
const sceneName = SCENES[params.get('scene')] ? params.get('scene') : 'chain';
const stepMode = params.get('step') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isSafeInteger(seedParam) ? seedParam : (MOMENTS[sceneName]?.[0] ?? 1);

const canvas = document.getElementById('game');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: stepMode, powerPreference: 'high-performance' });
if (!gl) throw new Error('This look needs WebGL2');

const TAU = Math.PI * 2;
const SIDE = { blue: [0.3, 0.66, 1.0], red: [1.0, 0.43, 0.12], neutral: [0.5, 0.53, 0.6] };
const HOT = { blue: [0.55, 0.85, 1.0], red: [1.0, 0.62, 0.25], neutral: [0.7, 0.7, 0.7] };
const rnd = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------------------------------------------------------------- shaders

const NOISE = `
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
`;
const HEAD = '#version 300 es\nprecision highp float;\n';
const LIGHT = 'const vec3 SUN=vec3(-0.50,-0.60,0.62);\n';

// One quad per thing: centre, the half-length along its own axis, half-width.
const VS_QUAD = `${HEAD}
layout(location=0) in vec2 aC;
layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; layout(location=3) in vec4 iC; layout(location=4) in vec4 iD;
uniform vec4 uView;
out vec2 vUv; out vec4 vB; out vec4 vC; out vec4 vD; out vec2 vAx; out vec2 vW;
void main(){
  vec2 ax=iA.zw; float l=max(length(ax),1e-5); vec2 n=vec2(-ax.y,ax.x)/l;
  vec2 p=iA.xy+aC.x*ax+aC.y*iB.x*n;
  vUv=aC; vB=iB; vC=iC; vD=iD; vAx=ax/l; vW=p;
  vec2 c=(p-uView.xy)/uView.zw; gl_Position=vec4(c.x*2.-1.,1.-c.y*2.,0.,1.);
}`;
const QIN = 'in vec2 vUv; in vec4 vB; in vec4 vC; in vec4 vD; in vec2 vAx; in vec2 vW; out vec4 o; uniform vec4 uLt[6];\n';

const VS_FULL = `${HEAD}
out vec2 vUv;
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

// Space, baked once for a view: two cloud layers, stars and dust.
const FS_BAKE = `${HEAD}${NOISE}
in vec2 vUv; out vec4 o; uniform vec4 uView; uniform float uPpu;
float stars(vec2 w, float cell, float rm, float seed){
  vec2 g=w/cell; vec2 i=floor(g); float h=h2(i+seed);
  if(h<.68) return 0.;
  vec2 c=(i+.2+.6*vec2(h2(i+seed+7.1),h2(i+seed+3.7)))*cell;
  float b=pow((h-.68)/.32,3.);
  float rad=rm*(.5+b)*(.3+1.15*sqrt(uPpu)); float r=max(rad,.75); float e=(rad/r); e*=e;
  float d=length(w-c)*uPpu;
  return b*e*exp(-d*d/(r*r))*1.4 + b*e*.25*exp(-d/(r*2.5));
}
void main(){
  vec2 w=uView.xy+vec2(vUv.x,1.-vUv.y)*uView.zw;
  vec2 p=w/300.;
  vec2 wp=vec2(fbm2(p+1.3),fbm2(p+7.1));
  float a=fbm2(p*.9+wp*1.9); a=a*.8+.2*fbm2(p*7.+wp*3.); a=pow(smoothstep(.34,.82,a),1.9);
  float b=fbm2(p*2.3-wp*1.4+20.)*.82+.18*fbm2(p*11.+wp*4.+9.); b=pow(1.-abs(2.*b-1.),5.)*smoothstep(.2,.7,fbm2(p*.6+50.));
  float dust=smoothstep(.48,.72,fbm2(p*1.5+wp*1.2+40.));
  float s=stars(w,7.,.22,0.)+stars(w,19.,.36,11.)+stars(w,53.,.6,23.);
  o=vec4(a,b,clamp(s,0.,1.),dust);
}`;

// Space each frame: the baked clouds, lit by whoever holds the planets near.
const FS_SPACE = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec4 uView; uniform vec3 uPl[9]; uniform vec3 uPc[9];
void main(){
  vec4 b=texture(uT,vUv); vec2 w=uView.xy+vec2(vUv.x,1.-vUv.y)*uView.zw;
  vec3 tint=vec3(0.);
  float shade=0.; vec2 sdir=normalize(vec2(.64,.77));
  for(int i=0;i<9;i++){ vec2 d=w-uPl[i].xy; tint+=uPc[i]*exp(-dot(d,d)/(2.*170.*170.));
    float al=dot(d,sdir); float pe=abs(d.x*sdir.y-d.y*sdir.x); float R=uPl[i].z;
    shade=max(shade,smoothstep(R*(1.+al/(R*14.)),R*.35,pe)*step(0.,al)*exp(-al/(R*6.))); }
  vec3 col=vec3(.007,.010,.024);
  col+=b.r*(vec3(.06,.045,.15)+tint*.25)+b.g*(vec3(.05,.14,.2)+tint*.5);
  col+=tint*.016;
  col*=1.-b.a*.72;
  vec2 sd=(w-vec2(-160.,-190.))/900.; col+=vec3(1.,.8,.58)*.26*exp(-dot(sd,sd)*5.);
  col*=.92*(1.-shade*.8);
  col+=vec3(.86,.9,1.)*b.b*1.6;
  o=vec4(col,1.);
}`;

// A planet: a lit, turning globe with air, its owner's lights on the night
// side, and the owner's mark around it.
const FS_PLANET = `${HEAD}${NOISE}${LIGHT}${QIN}
uniform vec3 uA,uB,uCc,uAtm; uniform float uR,uRing;
float line(float d,float c,float w,float px){ return 1.-smoothstep(w-px*.6,w+px*.6,abs(d-c)); }
void main(){
  float R=vB.z; vec2 u=vUv/R; float r=length(u); float style=vB.y; float seed=vB.w;
  vec3 own=vC.rgb; float shape=vC.a; float ownK=vD.w;
  vec3 L=normalize(SUN);
  float aa=fwidth(r); float px=aa*uR;
  vec3 col=vec3(0.); float al=0.;
  if(r<1.+aa){
    float z=sqrt(max(1.-r*r,0.)); vec3 N=vec3(u,z);
    vec3 P=N; float tl=.35+seed; P.xy=mat2(cos(tl),-sin(tl),sin(tl),cos(tl))*P.xy;
    float sp=vD.z; P.xz=mat2(cos(sp),-sin(sp),sin(sp),cos(sp))*P.xz;
    vec3 q=P*2.1+seed*11.; float n=fbm3(q);
    vec3 base; float spec=0.; float land=1.;
    if(style<.5){
      float c=fbm3(q*2.6+3.); base=mix(uA,uB,smoothstep(.32,.66,n)); base=mix(base,uCc,smoothstep(.52,.74,c));
      base*=.75+.5*n3(q*9.);
    } else if(style<1.5){
      float wv=fbm3(vec3(P.x*1.4,P.y*5.,P.z*1.4)+seed*5.);
      float b=sin(P.y*10.+wv*5.5+seed*3.); base=mix(uA,uB,b*.5+.5);
      base=mix(base,uCc,smoothstep(.55,.85,fbm3(vec3(P.x*2.,P.y*9.,P.z*2.)+seed*9.))*.8); land=0.;
    } else {
      float lm=smoothstep(.5,.55,n); base=mix(uA,mix(uB,uCc,smoothstep(.56,.76,n)),lm); spec=1.-lm; land=lm;
      float cl=smoothstep(.48,.7,fbm3(q*1.7+vec3(sp*.6,5.,0.))); base=mix(base,vec3(.93),cl*.9); spec*=1.-cl; land*=1.-cl*.5;
    }
    float nd=dot(N,L); float dif=smoothstep(-.18,.8,nd);
    vec3 lit=base*(dif*1.25+.03);
    vec3 Hv=normalize(L+vec3(0.,0.,1.)); lit+=spec*pow(max(dot(N,Hv),0.),50.)*.9*dif;
    float night=1.-smoothstep(-.15,.3,nd);
    float city=smoothstep(.62,.8,n3(P*30.+seed))*smoothstep(.4,.62,n3(P*6.+seed*2.));
    lit+=mix(own,vec3(1.),.25)*ownK*night*(land*.8+.2)*city*3.4;
    float fr=pow(1.-z,2.6); vec3 atm=mix(uAtm,own,ownK*.7);
    lit+=atm*fr*(.22+dif*1.0);
    for(int i=0;i<6;i++){ vec3 dl=vec3(uLt[i].xy-vW,6.); float att=uLt[i].z/(1.+dot(dl.xy,dl.xy)/uLt[i].w); lit+=(base+.05)*vec3(1.,.6,.28)*att*max(dot(N,normalize(dl)),0.)*.9; }
    lit=mix(lit,lit*2.+vec3(.4,.38,.34),vD.y*.7);
    float m=1.-smoothstep(1.-aa,1.+aa,r); col=lit*m; al=m;
  }
  if(uRing>.5){
    float ca=cos(-.42), sa=sin(-.42); vec2 q=vec2(ca*u.x-sa*u.y,sa*u.x+ca*u.y);
    float rr=length(vec2(q.x,q.y/.28)); float fw=fwidth(rr)*1.5;
    float band=smoothstep(1.34-fw,1.34+fw,rr)*(1.-smoothstep(1.98-fw,1.98+fw,rr));
    float gaps=.5+.5*sin(rr*41.)*sin(rr*17.+1.); gaps*=1.-.9*(1.-smoothstep(.0,.035,abs(rr-1.66)));
    float vis=band*(q.y>0.?1.:(1.-al));
    float sh=1.-.85*smoothstep(.95,.7,abs(dot(u,vec2(.77,-.64))))*step(0.,dot(u,vec2(.64,.77)));
    vec3 rc=mix(uB,uCc,gaps)*(.75+.6*gaps)*sh*1.5;
    float ra=vis*(.42+.5*gaps);
    col=col*(1.-ra)+rc*ra; al=1.-(1.-al)*(1.-ra*.85);
  }
  float e=max(r-1.,0.);
  vec2 ld=u/max(r,1e-4); float sidef=smoothstep(-.9,.7,dot(ld,L.xy))*.8+.2;
  vec3 atm=mix(uAtm*.55,own,ownK*.85);
  vec3 glow=atm*(exp(-e*10.)*.7*sidef+exp(-e*2.4)*(.05+.2*ownK));
  glow+=mix(vec3(1.),own,.5)*.8*vD.y*exp(-e*3.5);
  col+=glow*(1.-al)*smoothstep(1.,.75,length(vUv));
  float d=r*uR; float w=max(.6,px*.8); float ring=0.;
  if(shape>1.5){
    float ang=atan(u.y,u.x); float s=abs(fract(ang/6.2831853*6.+.25)-.5)*2.;
    float top=uR+5.+6.5*max(0.,1.-s*4.5);
    ring=line(d,uR+5.,w,px)+smoothstep(top+px,top-px,d)*step(uR+5.,d);
  } else if(shape>.5){
    ring=line(d,uR+4.,w,px)+line(d,uR+7.5,w*.7,px)*.8;
  } else ring=line(d,uR+4.,w*.6,px)*.4;
  col+=mix(vec3(.5,.53,.6),own,ownK)*min(ring,1.)*1.35*(1.-al);
  if(vD.x<.999){
    float t=fract(atan(u.x,-u.y)/6.2831853);
    col+=vec3(1.5)*line(d,uR+1.9,w,px)*step(t,vD.x)*(1.-al);
  }
  o=vec4(col,al);
}`;

// A hull: its colour and normal sheets, the sun across it, its side's paint
// and lights.
const FS_SHIP = `${HEAD}${LIGHT}${QIN}
uniform sampler2D uAlb,uDat;
void main(){
  vec2 uv=vec2(vUv.x*.5+.5,(vUv.y*.5+.5+vB.y)*.5);
  vec4 a=texture(uAlb,uv); if(a.a<.02) discard; vec4 d=texture(uDat,uv);
  vec2 nxy=d.rg*2.-1.; float nz=sqrt(max(1.-dot(nxy,nxy),.03));
  vec3 N=normalize(vec3(nxy.x*vAx+nxy.y*vec2(-vAx.y,vAx.x),nz));
  vec3 L=normalize(SUN);
  vec3 side=vC.rgb; float grey=vC.a;
  vec3 base=a.rgb/a.a;
  base=mix(base,side*.92,d.b*(1.-grey*.6));
  base=mix(base,vec3(dot(base,vec3(.33)))*.85,grey);
  base*=1.-vB.w*.45;
  float dif=max(dot(N,L),0.);
  vec3 Hv=normalize(L+vec3(0.,0.,1.)); float sp=pow(max(dot(N,Hv),0.),28.);
  vec3 c=base*(vec3(.15,.17,.23)+dif*1.22)+sp*.5*vec3(1.,.96,.9);
  c+=side*(1.-grey)*pow(1.-nz,1.5)*.4;
  c+=mix(side,vec3(1.),.2)*d.a*2.6*(1.-grey*.75);
  for(int i=0;i<6;i++){ vec3 dl=vec3(uLt[i].xy-vW,9.); float att=uLt[i].z/(1.+dot(dl.xy,dl.xy)/uLt[i].w); c+=(base+.06)*vec3(1.,.6,.28)*att*max(dot(N,normalize(dl)),0.)*2.2; }
  c+=vB.z*vec3(1.,.9,.75)*(.12+.7*(1.-nz));
  o=vec4(c*a.a,a.a);
}`;

// Light and fire. k: 0 glow, 1 ring, 2 streak, 3 fireball, 4 wreck, 5 shield,
// 6 trail. Colour is added; only smoke and wrecks cover what is under them.
const FS_FX = `${HEAD}${NOISE}${QIN}
void main(){
  int k=int(vB.y+.5); vec2 u=vUv; float r=length(u); vec3 c=vC.rgb; float a=0.; float I=0.;
  if(k==0){ I=max(exp(-r*r*4.6)-.01,0.); I+=.35*max(exp(-r*r*40.)-.0,0.)*step(r,1.); c*=I; }
  else if(k==1){ float d=(r-vB.z)/vB.w; I=(exp(-d*d)+.13*exp(d*.22)*step(d,0.)*smoothstep(0.,.5,r))*step(r,1.); c*=I; }
  else if(k==2){ float t=clamp(1.-u.x*u.x,0.,1.); float w=exp(-u.y*u.y*6.)-.0025; I=max(w,0.)*t*t*(.6+.4*smoothstep(-1.,1.,u.x)); c=mix(c,vec3(1.),exp(-u.y*u.y*40.)*.6)*I; }
  else if(k==3){
    float age=vB.z; float sd=vB.w;
    vec2 q=u*2.4+sd*17.; float n=fbm2(q*1.3+vec2(sd,-age*1.2)); float n1=fbm2(q*3.1-age);
    float d=r*(1.05+age*.25)+(n-.5)*(.55+.5*age)+(n1-.5)*.25;
    float body=clamp((1.-d)*2.2,0.,1.);
    float heat=body*pow(1.-age,2.2);
    c=vec3(1.,.26,.04)*heat*1.5+vec3(1.,.7,.25)*pow(heat,2.5)*2.2+vec3(1.)*pow(heat,6.)*1.2;
    c=mix(c,c*vC.rgb*1.6,.25);
    a=body*smoothstep(.1,.45,age)*pow(1.-age,.8)*.7*(1.-heat);
    c+=vec3(.05,.035,.03)*a;
  }
  else if(k==4){
    float ca=cos(vB.w), sa=sin(vB.w); vec2 v=mat2(ca,-sa,sa,ca)*u;
    float d=max(abs(v.x)*1.05+v.y*.35,abs(v.y)*1.7-v.x*.2); float m=1.-smoothstep(.72,.9,d);
    float edge=smoothstep(.35,.85,d)*m;
    c=vC.rgb*.16*m*(.6+.8*smoothstep(-.6,.6,dot(v,vec2(-.6,-.7))))+vec3(1.,.4,.08)*edge*vB.z*2.2; a=m*vD.x; c*=vD.x;
  }
  else if(k==5){
    float rim=exp(-pow((r-.94)/.035,2.)); float fres=pow(r,5.)*step(r,.95);
    vec2 hx=u*7.; vec2 g=vec2(hx.x+hx.y*.57735,hx.y*1.1547); vec2 f=abs(fract(g)-.5); float cell=smoothstep(.38,.5,max(f.x,f.y));
    float sweep=.6+.4*sin(vB.z+atan(u.y,u.x)*3.);
    I=rim*1.3+fres*(.25+cell*.7)*sweep; c*=I;
  }
  else if(k==7){ a=exp(-r*r*3.2)*vC.a*step(r,1.); c=vec3(0.); }
  else { float al=mix(vB.z,vB.w,u.x*.5+.5); float w=max(exp(-u.y*u.y*5.)-.0067,0.); c=mix(c,vec3(1.),exp(-u.y*u.y*30.)*.3*al)*w*al; }
  o=vec4(c*(k==3||k==4||k==7?1.:vC.a),a);
}`;

const FS_DOWN = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uCut;
void main(){
  vec3 c=texture(uT,vUv+uPx*vec2(-1.,-1.)).rgb+texture(uT,vUv+uPx*vec2(1.,-1.)).rgb+texture(uT,vUv+uPx*vec2(-1.,1.)).rgb+texture(uT,vUv+uPx*vec2(1.,1.)).rgb;
  c*=.25;
  if(uCut>0.){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(uCut*.55,uCut*1.6,m); c=min(c,vec3(12.)); }
  o=vec4(c,1.);
}`;
const FS_UP = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
void main(){
  vec3 c=texture(uT,vUv+uPx*vec2(-1.,-1.)).rgb+texture(uT,vUv+uPx*vec2(1.,-1.)).rgb+texture(uT,vUv+uPx*vec2(-1.,1.)).rgb+texture(uT,vUv+uPx*vec2(1.,1.)).rgb;
  o=vec4(c*.25,1.);
}`;
const FS_SHOW = `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uT,uBloom; uniform float uGain,uFade;
void main(){
  vec3 c=texture(uT,vUv).rgb+texture(uBloom,vUv).rgb*uGain;
  vec2 v=vUv-.5; c*=1.-dot(v,v)*.55;
  c=1.-exp(-c*1.35);
  c=pow(c,vec3(.94));
  o=vec4(c*uFade,1.);
}`;
// Numbers and the bar at the top: sharp, after everything else.
const FS_TEXT = `${HEAD}${QIN}
uniform sampler2D uT;
void main(){
  if(vD.z>1.5){ float a=vC.a*max(exp(-dot(vUv,vUv)*3.)-.05,0.); o=vec4(vC.rgb*a,a); return; }
  if(vD.z>.5){ o=vec4(vC.rgb*vC.a,vC.a); return; }
  vec2 uv=vec2(mix(vB.z,vB.w,vUv.x*.5+.5),mix(vD.x,vD.y,vUv.y*.5+.5));
  vec4 t=texture(uT,uv); float a=max(t.r,t.g)*vC.a;
  o=vec4(mix(vec3(.015,.02,.04),vC.rgb,t.r)*a,a);
}`;

function program(vs, fs, name) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const nm = info.name.replace('[0]', '');
    u[nm] = gl.getUniformLocation(p, nm);
  }
  return { p, u };
}

const P = {
  bake: program(VS_FULL, FS_BAKE, 'bake'),
  space: program(VS_FULL, FS_SPACE, 'space'),
  planet: program(VS_QUAD, FS_PLANET, 'planet'),
  ship: program(VS_QUAD, FS_SHIP, 'ship'),
  fx: program(VS_QUAD, FS_FX, 'fx'),
  down: program(VS_FULL, FS_DOWN, 'down'),
  up: program(VS_FULL, FS_UP, 'up'),
  show: program(VS_FULL, FS_SHOW, 'show'),
  text: program(VS_QUAD, FS_TEXT, 'text'),
};

// ---------------------------------------------------------------- batches

const corners = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, corners);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const emptyVao = gl.createVertexArray();

class Batch {
  constructor(cap = 256) {
    this.data = new Float32Array(cap * 16);
    this.n = 0;
    this.vao = gl.createVertexArray();
    this.buf = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
  }
  // centre, axis, half-width, kind, p0, p1, colour r g b a, q0..q3
  push(x, y, ax, ay, hy, k, p0, p1, r, g, b, a, q0 = 0, q1 = 0, q2 = 0, q3 = 0) {
    if ((this.n + 1) * 16 > this.data.length) {
      const d = new Float32Array(this.data.length * 2);
      d.set(this.data);
      this.data = d;
    }
    const d = this.data;
    let o = this.n++ * 16;
    d[o++] = x; d[o++] = y; d[o++] = ax; d[o++] = ay;
    d[o++] = hy; d[o++] = k; d[o++] = p0; d[o++] = p1;
    d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = a;
    d[o++] = q0; d[o++] = q1; d[o++] = q2; d[o] = q3;
  }
  draw() {
    if (!this.n) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.n * 16), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
  }
}
const B = { planet: new Batch(1), shade: new Batch(256), under: new Batch(4096), ships: new Batch(256), over: new Batch(2048), text: new Batch(64) };

const glow = (b, x, y, r, c, I) => b.push(x, y, r, 0, r, 0, 0, 0, c[0], c[1], c[2], I);
const ring = (b, x, y, r, thick, c, I) => b.push(x, y, r * 1.25, 0, r * 1.25, 1, 0.8, thick / (r * 1.25), c[0], c[1], c[2], I);
const streak = (b, x, y, dx, dy, half, w, c, I) => b.push(x, y, dx * half, dy * half, w, 2, 0, 0, c[0], c[1], c[2], I);

// ---------------------------------------------------------------- textures

function texture(w, h, internal, format, type, data, filter = gl.LINEAR, mip = false) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
function target(w, h, hdr) {
  const tex = hdr
    ? texture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null)
    : texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  return { tex, fb, w, h, ok };
}
function drop(t) {
  if (!t) return;
  gl.deleteTexture(t.tex);
  gl.deleteFramebuffer(t.fb);
}

gl.getExtension('EXT_color_buffer_float');
gl.getExtension('EXT_color_buffer_half_float');
let HDR = target(4, 4, true).ok;

const hulls = makeHulls();
const texAlb = texture(hulls.width, hulls.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, hulls.alb, gl.LINEAR, true);
const texDat = texture(hulls.width, hulls.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, hulls.dat, gl.LINEAR, true);

// The digits, drawn once: fill in red, outline in green.
const GLYPH = { w: 60, h: 96, px: 70 };
const glyphs = {};
const texGlyph = (() => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.font = `800 ${GLYPH.px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  // Our own numerals, as strokes on a 4x7 grid: no font is needed.
  const U = 9, arc = (cx, cy, r, a0, a1, ccw = false) => ['a', cx, cy, r, (a0 * Math.PI) / 180, (a1 * Math.PI) / 180, ccw];
  const DIGITS = [
    [['m', 2, 0], ['c', 4.3, 0, 4.3, 7, 2, 7], ['c', -0.3, 7, -0.3, 0, 2, 0]],
    [['m', 0.9, 1.5], ['l', 2.4, 0], ['l', 2.4, 7]],
    [['m', 0.4, 1.9], arc(2, 1.8, 1.65, 180, 35), ['l', 0.4, 7], ['l', 3.7, 7]],
    [['m', 0.5, 0.7], arc(1.9, 1.75, 1.7, -140, 90), ['m', 1.9, 3.45], arc(1.9, 5.2, 1.8, -90, 145)],
    [['m', 3.0, 7], ['l', 3.0, 0], ['l', 0.3, 4.9], ['l', 3.9, 4.9]],
    [['m', 3.5, 0], ['l', 0.9, 0], ['l', 0.6, 3.2], arc(1.75, 4.9, 2.05, -125, 150)],
    [['m', 3.1, 0.1], ['q', 0.6, 1.2, 0.3, 4.9], arc(2.05, 5.1, 1.8, 180, 540)],
    [['m', 0.3, 0], ['l', 3.7, 0], ['l', 1.5, 7]],
    [['m', 3.5, 1.7], arc(2, 1.7, 1.55, 0, 360), ['m', 3.85, 5.15], arc(2, 5.15, 1.85, 0, 360)],
    [['m', 3.75, 2.0], arc(2, 1.9, 1.8, 0, 360), ['q', 3.5, 5.8, 0.9, 6.9]],
  ];
  const trace = (d, ox, oy) => {
    g.beginPath();
    for (const s of d) {
      if (s[0] === 'm') g.moveTo(ox + s[1] * U, oy + s[2] * U);
      else if (s[0] === 'l') g.lineTo(ox + s[1] * U, oy + s[2] * U);
      else if (s[0] === 'q') g.quadraticCurveTo(ox + s[1] * U, oy + s[2] * U, ox + s[3] * U, oy + s[4] * U);
      else if (s[0] === 'c') g.bezierCurveTo(ox + s[1] * U, oy + s[2] * U, ox + s[3] * U, oy + s[4] * U, ox + s[5] * U, oy + s[6] * U);
      else g.arc(ox + s[1] * U, oy + s[2] * U, s[3] * U, s[4], s[5], s[6]);
    }
  };
  g.lineCap = 'round';
  DIGITS.forEach((d, i) => {
    const ch = String(i);
    const x = 8 + i * (GLYPH.w + 16) + GLYPH.w / 2, y = 64;
    const ox = x - 2 * U, oy = y - 3.5 * U;
    trace(d, ox, oy);
    g.lineWidth = 17;
    g.strokeStyle = '#0f0';
    g.stroke();
    trace(d, ox, oy);
    g.lineWidth = 10.5;
    g.strokeStyle = '#ff0';
    g.stroke();
    glyphs[ch] = { u0: (x - GLYPH.w / 2 - 7) / c.width, u1: (x + GLYPH.w / 2 + 7) / c.width, adv: i === 1 ? 40 : 52 };
  });
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
})();

// A number centred on (x, y), `size` map pixels tall, or from its left
// (align -1) or right (align 1) end.
function number(n, x, y, size, c, align = 0, alpha = 1) {
  const s = String(n), k = size / GLYPH.px;
  let w = 0;
  for (const ch of s) w += glyphs[ch].adv * k;
  let at = align === 0 ? x - w / 2 : align < 0 ? x : x - w;
  for (const ch of s) {
    const gph = glyphs[ch], adv = gph.adv * k;
    B.text.push(at + adv / 2, y, (GLYPH.w / 2 + 7) * k, 0, 64 * k, 0, gph.u0, gph.u1, c[0], c[1], c[2], alpha, 0, 1, 0, 0);
    at += adv;
  }
}
const rect = (x, y, w, h, c, a) => B.text.push(x + w / 2, y + h / 2, w / 2, 0, h / 2, 0, 0, 0, c[0], c[1], c[2], a, 0, 0, 1, 0);

// ---------------------------------------------------------------- the match

// Each planet's ground: style 0 rock, 1 gas, 2 sea; three colours and its air.
const WORLDS = [
  [2, [0.03, 0.11, 0.2], [0.17, 0.25, 0.12], [0.42, 0.37, 0.27], [0.45, 0.7, 1.0]],
  [0, [0.5, 0.58, 0.66], [0.82, 0.87, 0.92], [0.34, 0.42, 0.52], [0.7, 0.85, 1.0]],
  [1, [0.3, 0.2, 0.42], [0.5, 0.38, 0.6], [0.78, 0.68, 0.82], [0.72, 0.58, 1.0]],
  [0, [0.2, 0.17, 0.16], [0.4, 0.33, 0.28], [0.12, 0.1, 0.1], [0.75, 0.65, 0.55]],
  [0, [0.4, 0.22, 0.13], [0.62, 0.42, 0.24], [0.26, 0.14, 0.1], [1.0, 0.7, 0.5]],
  [0, [0.3, 0.3, 0.33], [0.5, 0.48, 0.46], [0.18, 0.18, 0.21], [0.65, 0.65, 0.72]],
  [1, [0.13, 0.3, 0.27], [0.3, 0.5, 0.4], [0.7, 0.8, 0.62], [0.5, 0.9, 0.72]],
  [2, [0.04, 0.15, 0.18], [0.32, 0.29, 0.18], [0.52, 0.46, 0.36], [0.5, 0.78, 0.9]],
  [1, [0.5, 0.36, 0.25], [0.78, 0.66, 0.5], [0.92, 0.86, 0.74], [0.95, 0.82, 0.62]],
];

let state;
let fx = [];
const tracks = new Map(); // ship id -> its last places, for the trail
let holders = []; // per planet: owner, when it changed, colour before
const TRAIL = 13, EVERY = 3;

function reset(s) {
  state = s;
  fx = [];
  tracks.clear();
  holders = state.planets.map((p) => ({ owner: p.owner, since: -1000, from: SIDE[p.owner], flash: -1000 }));
}

function tick() {
  if (state.over) {
    state.tick++; // the fires still burn down after the last shot
    return;
  }
  const events = step(state, SCENES[sceneName].orders(state));
  const t = state.tick;
  for (const e of events) {
    if (e.type === 'shot') {
      fx.push({ type: 'shot', born: t, x: e.x, y: e.y, tx: e.tx, ty: e.ty, side: e.side, seed: e.ship });
      const tr = tracks.get(e.target);
      if (tr) tr.hit = t + 6;
    } else if (e.type === 'died') {
      const tr = tracks.get(e.ship);
      fx.push({ type: 'died', born: t, x: e.x, y: e.y, vx: tr ? tr.vx : 0, vy: tr ? tr.vy : 0, side: e.side, seed: e.ship });
      tracks.delete(e.ship);
    } else if (e.type === 'captured') {
      const p = state.planets[e.planet], h = holders[e.planet];
      h.from = planetColour(e.planet, t).slice(0, 3);
      h.owner = e.to;
      h.since = t;
      fx.push({ type: 'captured', born: t, x: p.x, y: p.y, r: p.radius, side: e.to, seed: e.planet });
    } else if (e.type === 'launch') {
      const p = state.planets[e.from];
      fx.push({ type: 'launch', born: t, x: p.x, y: p.y, r: p.radius, side: e.side, seed: e.from });
    }
  }
  const sample = t % EVERY === 0;
  for (const s of state.ships) {
    let tr = tracks.get(s.id);
    if (!tr) {
      tr = { x: s.x, y: s.y, vx: 0, vy: 0, hit: -100, max: s.hp, n: 0, h: new Float32Array(TRAIL * 3) };
      tracks.set(s.id, tr);
    }
    tr.vx = s.x - tr.x;
    tr.vy = s.y - tr.y;
    tr.x = s.x;
    tr.y = s.y;
    if (sample) {
      tr.h.copyWithin(3, 0, (TRAIL - 1) * 3);
      tr.h[0] = s.x;
      tr.h[1] = s.y;
      tr.h[2] = s.heading;
      if (tr.n < TRAIL) tr.n++;
    }
  }
  if (fx.length && t - fx[0].born > 200) fx = fx.filter((e) => t - e.born < 150);
}

// A planet's owner colour now, eased over from the last one: [r, g, b, k]
// where k is how much it is anyone's (0 for neutral).
function planetColour(id, t) {
  const h = holders[id], to = SIDE[h.owner];
  const f = clamp01((t - h.since) / 50), e = f * f * (3 - 2 * f);
  return [h.from[0] + (to[0] - h.from[0]) * e, h.from[1] + (to[1] - h.from[1]) * e, h.from[2] + (to[2] - h.from[2]) * e, h.owner === 'neutral' ? 1 - e : 1];
}

// ---------------------------------------------------------------- a frame

const view = { x: 0, y: 0, w: WIDTH, h: HEIGHT };
const lights = new Float32Array(24);
let scene = null, bloom = [], bake = null, bakedFor = '';
let fade = 1;

function resize() {
  const box = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(box.width * dpr)), h = Math.max(1, Math.round(box.height * dpr));
  if (canvas.width !== w || canvas.height !== h || !scene) {
    canvas.width = w;
    canvas.height = h;
    drop(scene);
    bloom.forEach(drop);
    drop(bake);
    scene = target(w, h, HDR);
    bake = target(w, h, false);
    bloom = [];
    let bw = w, bh = h;
    for (let i = 0; i < 7; i++) {
      bw = Math.max(1, bw >> 1);
      bh = Math.max(1, bh >> 1);
      bloom.push(target(bw, bh, HDR));
      if (bw < 6 || bh < 6) break;
    }
    bakedFor = '';
  }
}

function full(prog, t, w, h) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t);
  gl.viewport(0, 0, w, h);
  gl.useProgram(prog.p);
  gl.bindVertexArray(emptyVao);
}
const bind = (unit, tex) => {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
};

function build() {
  const t = state.tick;
  for (const b of Object.values(B)) b.n = 0;
  const whole = view.w === WIDTH;

  // Ships, their engines and their trails.
  for (const s of state.ships) {
    if (s.hidden) continue;
    const tr = tracks.get(s.id);
    const c = Math.cos(s.heading), sn = Math.sin(s.heading);
    const neutral = s.side === 'neutral';
    const hull = neutral ? s.id & 1 : s.side === 'red' ? 1 : 0;
    const col = SIDE[s.side], hot = HOT[s.side];
    const hit = tr ? clamp01(1 - (t - tr.hit) / 9) * (t >= tr.hit ? 1 : 0) : 0;
    if (tr && s.hp > tr.max) tr.max = s.hp;
    const dmg = tr ? clamp01(1 - s.hp / tr.max) : 0;
    B.ships.push(s.x, s.y, c * 16, sn * 16, 8, hull, hit, dmg, col[0], col[1], col[2], neutral ? 1 : 0);
    if (dmg > 0.3) {
      // A hurt ship burns where it was holed.
      const ox = (rnd(s.id, 1.3) - 0.5) * 12, oy = (rnd(s.id, 2.9) - 0.5) * 5, fl = 0.5 + rnd(s.id, t >> 1);
      const bx = s.x + c * ox - sn * oy, by = s.y + sn * ox + c * oy;
      glow(B.over, bx, by, 3 + 4 * dmg, [1, 0.42, 0.1], 1.7 * dmg * fl);
      glow(B.over, bx - c * 4, by - sn * 4, 6 + 3 * dmg, [1, 0.3, 0.06], 0.5 * dmg * fl);
    }
    B.shade.push(s.x, s.y, c * 17, sn * 17, 11, 7, 0, 0, 0, 0, 0, 0.6);
    if (!neutral) glow(B.under, s.x, s.y, 17, col, 0.2);
    const speed = tr ? Math.min(1.3, Math.hypot(tr.vx, tr.vy) / 0.83) : 0;
    const burn = neutral ? 0.25 : 0.55 + 0.6 * speed;
    const flick = 0.85 + 0.3 * rnd(s.id, t);
    for (const [ex, ey, size] of ENGINES[hull]) {
      const x = s.x + c * ex - sn * ey, y = s.y + sn * ex + c * ey;
      glow(B.under, x - c * 1.2 * size, y - sn * 1.2 * size, 4.5 * size, col, 0.7 * burn * flick);
      streak(B.under, x - c * 3.4 * size * burn, y - sn * 3.4 * size * burn, c, sn, 4.2 * size * burn, 1.3 * size, hot, 1.15 * burn * flick);
      if (neutral || !tr || tr.n < 1) continue;
      // The trail: from the engine back through where the ship has been.
      let px = x, py = y, pa = 1;
      const sub = t % EVERY;
      for (let j = 0; j < tr.n; j++) {
        const hx = tr.h[j * 3], hy = tr.h[j * 3 + 1], hh = tr.h[j * 3 + 2];
        const hc = Math.cos(hh), hs = Math.sin(hh);
        const qx = hx + hc * ex - hs * ey, qy = hy + hs * ex + hc * ey;
        const age = (sub + j * EVERY) / (TRAIL * EVERY - 2);
        const qa = Math.max(0, 1 - age);
        const dx = qx - px, dy = qy - py;
        if (dx * dx + dy * dy > 0.01) {
          const wd = size * (1.1 + 1.0 * (pa + qa) * 0.5);
          B.under.push((px + qx) / 2, (py + qy) / 2, dx / 2, dy / 2, wd, 6, pa * pa, qa * qa, col[0], col[1], col[2], 0.85 * burn * size);
        }
        px = qx; py = qy; pa = qa;
        if (qa <= 0) break;
      }
    }
  }

  // What just happened.
  for (const e of fx) {
    const a = t - e.born;
    if (a < 0) continue;
    const col = SIDE[e.side], hot = HOT[e.side];
    if (e.type === 'shot') {
      if (a > 14) continue;
      streak(B.over, (e.x + e.tx) / 2, (e.y + e.ty) / 2, (e.tx - e.x) / 2, (e.ty - e.y) / 2, 1, 1.1, col, 1.5 * (1 - a / 15) ** 2);
      const dx = e.tx - e.x, dy = e.ty - e.y, len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const fly = 6;
      if (a <= fly) {
        const f = (a + 0.5) / (fly + 0.5);
        const hx = e.x + dx * f, hy = e.y + dy * f;
        const half = Math.min(10, len * 0.4);
        streak(B.over, hx - ux * half * 0.8, hy - uy * half * 0.8, ux, uy, half, 1.9, hot, 7);
        glow(B.over, hx, hy, 5, hot, 2.2);
        if (a < 3) glow(B.over, e.x + ux * 10, e.y + uy * 10, 3.6 - a * 0.6, hot, 1.5 * (1 - a / 3));
      } else {
        const f = (a - fly) / 7;
        glow(B.over, e.tx, e.ty, 5 + 8 * f, hot, 3.6 * (1 - f) * (1 - f));
        for (let i = 0; i < 3; i++) {
          const an = rnd(e.seed + i * 7, e.born) * TAU, sp = 3 + 7 * rnd(e.seed + i, e.born + 3);
          const cx = Math.cos(an), cy = Math.sin(an);
          streak(B.over, e.tx + cx * sp * f, e.ty + cy * sp * f, cx, cy, 2.2 * (1 - f) + 0.3, 0.6, [1, 0.85, 0.6], 2.5 * (1 - f));
        }
      }
    } else if (e.type === 'died') {
      if (a > 140) continue;
      const drift = (1 - Math.exp(-a / 50)) * 50;
      const x = e.x + e.vx * drift, y = e.y + e.vy * drift;
      const sd = rnd(e.seed, 1.7);
      if (a < 90) glow(B.under, x, y, 20 + a * 0.2, [1, 0.3, 0.07], 0.2 * (1 - a / 90) * (1 - a / 90));
      if (a < 58) {
        const f = a / 58;
        const rad = 7 + 21 * (1 - (1 - f) ** 3);
        B.over.push(x, y, rad, 0, rad, 3, f, sd * 10, col[0], col[1], col[2], 1);
      }
      if (a < 9) {
        const f = 1 - a / 9;
        glow(B.over, x, y, 7 + a * 2, [1, 0.82, 0.55], 1.5 * f * f);
        streak(B.over, x, y, 1, 0, 70 * f + 10, 1.2 + 1.6 * f, [1, 0.75, 0.5], 1.5 * f * f);
        streak(B.over, x, y, 0, 1, 18 * f + 4, 1.2, [1, 0.8, 0.55], 1.3 * f * f);
      }
      if (a < 26) {
        const f = a / 26;
        ring(B.over, x, y, 5 + 40 * Math.sqrt(f), 1.4 + 2 * (1 - f), [hot[0] * 0.75 + 0.25, hot[1] * 0.75 + 0.25, hot[2] * 0.75 + 0.25], 1.0 * (1 - f) * (1 - f));
      }
      // sparks: thrown out, slowing, cooling
      for (let i = 0; i < 16; i++) {
        const life = 22 + 50 * rnd(e.seed + i, 4.1);
        if (a >= life) continue;
        const an = rnd(e.seed, i * 3.3 + 0.7) * TAU, v0 = 0.8 + 3.2 * rnd(e.seed + i * 13, 9.2);
        const tau = 16;
        const dist = v0 * tau * (1 - Math.exp(-a / tau)), v = v0 * Math.exp(-a / tau);
        const cx = Math.cos(an), cy = Math.sin(an), f = a / life;
        const cc = f < 0.3 ? [1, 0.9, 0.7] : i % 3 === 0 ? hot : [1, 0.5, 0.15];
        streak(B.over, x + cx * dist, y + cy * dist, cx, cy, 0.9 + v * 3.2, 0.75, cc, 3.4 * (1 - f) * (1 - f * f));
      }
      // wreckage: pieces of hull that keep the ship's way, turning, cooling
      for (let i = 0; i < 6; i++) {
        const life = 80 + 60 * rnd(e.seed + i, 5.5);
        if (a >= life) continue;
        const an = rnd(e.seed + 31, i * 2.1) * TAU, v0 = 0.15 + 0.5 * rnd(e.seed + i * 5, 2.2);
        const dist = v0 * 40 * (1 - Math.exp(-a / 40));
        const sz = 1.6 + 2.0 * rnd(e.seed + i, 8.8), spin = (rnd(e.seed + i, 3.3) - 0.5) * 0.24 * a + an;
        const f = a / life;
        const hullc = e.side === 'blue' ? [0.75, 0.8, 0.88] : [0.45, 0.38, 0.38];
        B.over.push(x + Math.cos(an) * dist + e.vx * a * 0.35, y + Math.sin(an) * dist + e.vy * a * 0.35, sz, 0, sz, 4, Math.max(0, 1 - f * 1.6), spin, hullc[0], hullc[1], hullc[2], 1, Math.min(1, (1 - f) * 4));
      }
    } else if (e.type === 'captured') {
      if (a > 100) continue;
      const f = a / 100;
      if (a < 30) glow(B.over, e.x, e.y, e.r * (1.7 + a * 0.1), hot, 0.9 * (1 - a / 30) * (1 - a / 30));
      for (let k = 0; k < 2; k++) {
        const g = clamp01((a - k * 16) / 70);
        if (g <= 0 || g >= 1) continue;
        ring(B.over, e.x, e.y, e.r + 6 + (130 - k * 50) * (1 - (1 - g) * (1 - g)), 1.5 + 4 * (1 - g) * (1 - g), hot, (1.7 - k * 0.7) * (1 - g) * (1 - g));
      }
      for (let i = 0; i < 26; i++) {
        const life = 40 + 50 * rnd(e.seed + i, 1.1);
        if (a >= life) continue;
        const an = (i / 26) * TAU + rnd(e.seed, i) * 0.3, v0 = 1.6 + 2.2 * rnd(e.seed + i, 7.7);
        const dist = e.r + v0 * 22 * (1 - Math.exp(-a / 22)), v = v0 * Math.exp(-a / 22);
        const cx = Math.cos(an), cy = Math.sin(an), g = a / life;
        streak(B.over, e.x + cx * dist, e.y + cy * dist, cx, cy, 1 + v * 3.5, 0.8, hot, 3 * (1 - g) * (1 - g));
      }
      void f;
    } else if (e.type === 'launch') {
      if (a > 26) continue;
      const f = a / 26;
      ring(B.under, e.x, e.y, e.r + 6 + 22 * Math.sqrt(f), 1.6, col, 0.9 * (1 - f) * (1 - f));
    }
  }

  // The brightest fires light the hulls and planets near them.
  lights.fill(0);
  let nl = 0;
  const cand = [];
  for (const e of fx) {
    const a = t - e.born;
    if (a < 0) continue;
    if (e.type === 'died' && a < 34) cand.push([e.x + e.vx * a, e.y + e.vy * a, 1.5 * (1 - a / 34) ** 2, 500]);
    else if (e.type === 'captured' && a < 40) cand.push([e.x, e.y, 2.5 * (1 - a / 40) ** 2, 6000]);
  }
  cand.sort((p, q) => q[2] - p[2]);
  for (const c of cand.slice(0, 6)) lights.set(c, nl++ * 4);

  // Shields, and the counts over everything.
  const counts = { blue: [], red: [], neutral: [] };
  for (const side of ['blue', 'red', 'neutral']) for (let i = 0; i < state.planets.length; i++) counts[side][i] = 0;
  const total = { blue: 0, red: 0, neutral: 0 };
  for (const s of state.ships) {
    total[s.side]++;
    if (s.planet !== null) counts[s.side][s.planet]++;
  }
  for (const p of state.planets) {
    if (p.shield) {
      const r = p.radius + 24;
      B.over.push(p.x, p.y, r, 0, r, 5, t * 0.05, 0, SIDE[p.shield.side][0], SIDE[p.shield.side][1], SIDE[p.shield.side][2], 1.5);
    }
    const own = counts[p.owner][p.id];
    let other = null, n = 0;
    for (const side of ['blue', 'red', 'neutral']) if (side !== p.owner && counts[side][p.id] > n) [other, n] = [side, counts[side][p.id]];
    const pc = planetColour(p.id, t);
    const ink = [0.94 + 0.06 * pc[0], 0.95 + 0.05 * pc[1], 0.96 + 0.04 * pc[2]];
    const cs = Math.max(0.62, Math.sqrt(view.w / WIDTH));
    B.text.push(p.x, p.y, 30 * cs, 0, (other ? 34 : 24) * cs, 0, 0, 0, 0.01, 0.015, 0.03, 0.6, 0, 0, 2, 0);
    number(own, p.x, other ? p.y - 12.5 * cs : p.y, 26 * cs, ink);
    if (other) number(n, p.x, p.y + 12.5 * cs, 24 * cs, [SIDE[other][0] * 0.75 + 0.25, SIDE[other][1] * 0.75 + 0.25, SIDE[other][2] * 0.75 + 0.25]);
  }
  if (whole) {
    // Who is winning: one bar, each side's ships at its end.
    const bw = 360, bx = WIDTH / 2 - bw / 2, by = 22, all = Math.max(1, total.blue + total.red);
    const split = bw * (total.blue / all);
    rect(bx - 2, by - 2, bw + 4, 9, [0.01, 0.015, 0.03], 0.7);
    rect(bx, by, Math.max(0, split - 1), 5, [0.36, 0.72, 1], 1);
    rect(bx + split + 1, by, Math.max(0, bw - split - 1), 5, [1, 0.5, 0.2], 1);
    number(total.blue, bx - 12, by + 3, 23, [0.5, 0.8, 1], 1);
    number(total.red, bx + bw + 12, by + 3, 23, [1, 0.62, 0.32], -1);
  }
}

function draw() {
  resize();
  const W = canvas.width, H = canvas.height, t = state.tick;
  const ppu = W / view.w;
  const key = `${W},${H},${view.x},${view.y},${view.w}`;
  gl.disable(gl.BLEND);
  if (key !== bakedFor) {
    full(P.bake, bake.fb, W, H);
    gl.uniform4f(P.bake.u.uView, view.x, view.y, view.w, view.h);
    gl.uniform1f(P.bake.u.uPpu, ppu);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    bakedFor = key;
  }
  build();

  // Space.
  full(P.space, scene.fb, W, H);
  bind(0, bake.tex);
  gl.uniform1i(P.space.u.uT, 0);
  gl.uniform4f(P.space.u.uView, view.x, view.y, view.w, view.h);
  const pl = new Float32Array(27), pc = new Float32Array(27);
  state.planets.slice(0, 9).forEach((p, i) => {
    const c = planetColour(i, t);
    pl.set([p.x, p.y, p.radius], i * 3);
    const k = c[3] * (0.6 + 0.2 * p.size);
    pc.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
  });
  gl.uniform3fv(P.space.u.uPl, pl);
  gl.uniform3fv(P.space.u.uPc, pc);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // Planets, one draw each: each has its own ground.
  gl.useProgram(P.planet.p);
  gl.uniform4f(P.planet.u.uView, view.x, view.y, view.w, view.h);
  gl.uniform4fv(P.planet.u.uLt, lights);
  for (const p of state.planets) {
    const wd = WORLDS[p.id % WORLDS.length], c = planetColour(p.id, t), h = holders[p.id];
    const ext = p.radius + 46;
    const flash = clamp01(1 - (t - h.since) / 22);
    const shape = h.owner === 'blue' ? 1 : h.owner === 'red' ? 2 : 0;
    B.planet.n = 0;
    B.planet.push(p.x, p.y, ext, 0, ext, wd[0], p.radius / ext, 1 + p.id * 0.37, c[0], c[1], c[2], shape,
      p.maxStrength ? p.strength / p.maxStrength : 1, flash * flash, t * 0.0016 * (1 + (p.id % 3) * 0.3), c[3]);
    gl.uniform3fv(P.planet.u.uA, wd[1]);
    gl.uniform3fv(P.planet.u.uB, wd[2]);
    gl.uniform3fv(P.planet.u.uCc, wd[3]);
    gl.uniform3fv(P.planet.u.uAtm, wd[4]);
    gl.uniform1f(P.planet.u.uR, p.radius);
    gl.uniform1f(P.planet.u.uRing, p.id === 8 ? 1 : 0);
    B.planet.draw();
  }

  gl.useProgram(P.fx.p);
  gl.uniform4f(P.fx.u.uView, view.x, view.y, view.w, view.h);
  B.shade.draw();
  B.under.draw();

  gl.useProgram(P.ship.p);
  gl.uniform4f(P.ship.u.uView, view.x, view.y, view.w, view.h);
  gl.uniform4fv(P.ship.u.uLt, lights);
  bind(0, texAlb);
  bind(1, texDat);
  gl.uniform1i(P.ship.u.uAlb, 0);
  gl.uniform1i(P.ship.u.uDat, 1);
  B.ships.draw();

  gl.useProgram(P.fx.p);
  B.over.draw();

  // Bloom: down a chain of halves, then back up, each level weighed by how
  // wide it is on the map, so a close-up glows as the whole map does.
  gl.disable(gl.BLEND);
  let src = scene;
  for (let i = 0; i < bloom.length; i++) {
    const d = bloom[i];
    full(P.down, d.fb, d.w, d.h);
    bind(0, src.tex);
    gl.uniform1i(P.down.u.uT, 0);
    gl.uniform2f(P.down.u.uPx, 0.5 / src.w, 0.5 / src.h);
    gl.uniform1f(P.down.u.uCut, i === 0 ? (HDR ? 1.0 : 0.6) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    src = d;
  }
  gl.enable(gl.BLEND);
  const weight = (i) => {
    const reach = Math.pow(2, i + 1) / ppu; // map pixels a dot of this level covers
    const l = Math.log2(reach / 5);
    return Math.exp(-(l * l) / 5);
  };
  for (let i = bloom.length - 2; i >= 0; i--) {
    const d = bloom[i], s = bloom[i + 1];
    full(P.up, d.fb, d.w, d.h);
    gl.blendColor(0, 0, 0, i === bloom.length - 2 ? 1 : 1);
    gl.blendFunc(gl.ONE, gl.CONSTANT_COLOR);
    const wi = weight(i), ws = i === bloom.length - 2 ? weight(i + 1) : 1;
    gl.blendColor(wi, wi, wi, wi);
    bind(0, s.tex);
    gl.uniform1i(P.up.u.uT, 0);
    gl.uniform2f(P.up.u.uPx, (0.5 * ws) / s.w, (0.5 * ws) / s.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.disable(gl.BLEND);

  full(P.show, null, W, H);
  bind(0, scene.tex);
  bind(1, bloom[0].tex);
  gl.uniform1i(P.show.u.uT, 0);
  gl.uniform1i(P.show.u.uBloom, 1);
  gl.uniform1f(P.show.u.uGain, HDR ? 0.3 : 0.7);
  gl.uniform1f(P.show.u.uFade, fade);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(P.text.p);
  gl.uniform4f(P.text.u.uView, view.x, view.y, view.w, view.h);
  bind(0, texGlyph);
  gl.uniform1i(P.text.u.uT, 0);
  B.text.draw();
  gl.bindVertexArray(null);
}

// ---------------------------------------------------------------- start

// Every shader is made above; use each once, with one of everything on
// screen, so that no later frame waits for one.
function warm() {
  const keep = fx;
  const t = state.tick;
  fx = [
    { type: 'shot', born: t - 2, x: 300, y: 300, tx: 340, ty: 320, side: 'blue', seed: 1 },
    { type: 'shot', born: t - 8, x: 300, y: 300, tx: 340, ty: 320, side: 'red', seed: 2 },
    { type: 'died', born: t - 6, x: 600, y: 300, vx: 0.5, vy: 0, side: 'red', seed: 3 },
    { type: 'captured', born: t - 10, x: 640, y: 250, r: 38, side: 'blue', seed: 4 },
    { type: 'launch', born: t - 5, x: 140, y: 360, r: 38, side: 'blue', seed: 5 },
  ];
  const sh = state.planets[0].shield;
  state.planets[0].shield = { side: 'blue', until: t + 10 };
  draw();
  state.planets[0].shield = sh;
  fx = keep;
  gl.finish();
}

reset(startScene(sceneName, seed));

if (stepMode) {
  warm();
  draw();
  window.fleets = {
    ready: true,
    tick: state.tick,
    advance(n) {
      for (let i = 0; i < n; i++) tick();
      this.tick = state.tick;
      draw();
      return state.tick;
    },
    look(x, y, width) {
      view.x = x;
      view.y = y;
      view.w = width;
      view.h = (width * HEIGHT) / WIDTH;
    },
  };
} else {
  // Watch the scene's moment: from two seconds before it, over and over.
  const at = MOMENTS[sceneName]?.[1] ?? 0;
  const from = Math.max(0, at - 120), lead = Math.max(0, from - 200), until = at + 420;
  warm();
  while (state.tick < lead) tick();
  const saved = JSON.stringify(state);
  const LOOKS = { 'planet-close': [10, 288, 260], 'planet-taken': [800, 225, 480], chain: [400, 115, 480], ships: [600, 270, 160] };
  if (LOOKS[sceneName] && params.get('look') !== 'whole') {
    [view.x, view.y, view.w] = LOOKS[sceneName];
    view.h = (view.w * HEIGHT) / WIDTH;
  }
  const again = () => {
    reset(JSON.parse(saved));
    while (state.tick < from) tick();
  };
  again();
  window.fleets = {
    ready: true,
    get tick() { return state.tick; },
    advance(n) {
      for (let i = 0; i < n; i++) tick();
      draw();
      return state.tick;
    },
    look(x, y, width) {
      view.x = x;
      view.y = y;
      view.w = width;
      view.h = (width * HEIGHT) / WIDTH;
    },
  };
  let last = null, acc = 0;
  const frame = (now) => {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= TICK) {
      tick();
      acc -= TICK;
      if (state.tick >= until) again();
    }
    fade = Math.min(1, (state.tick - from + 4) / 24, (until - state.tick) / 30);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
