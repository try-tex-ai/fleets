// The battle: ships and their hulls, engines, trails, shots, explosions and
// wreckage. Everything about them is in this file: see index.js for what it
// is given and when it draws.
//
// How a ship leans, where it has been and what is still burning is
// remembered from tick to tick as plain data (remember, follow), so the same
// tick always gives the same picture. Colours are light: they add up, and
// only the last pass (finish.js) turns them into what a screen can show.

import { RULES, TICK } from '../../rules/index.js';
import { TAU, WHO, FIRE, hash, clamp, ease, SUNP, FULL_VS, PLACE } from './shared.js';

// --- the hulls ---

// The two hulls, modelled as solids and photographed once from above, at
// seven angles of bank, into two pictures: how the surface faces, and what it
// is made of. Lengths are the map's pixels: +x is the bow, +y starboard, +z up.
//
//   blue, the lancer:  a slim spindle with a glass bridge and a long gun,
//                      between two engine pods on swept arms. Wide at the stern.
//   red, the breaker:  an armoured block with two heavy jaws around an open
//                      furnace, and one great engine. Wide at the bow.

const ROLLS = 7, ROLL_STEP = 0.22; // radians of bank between pictures
// The pictures measure 23.3 by 13.1 (blue) and 23.6 by 14.3 (red), at the
// bank where each is widest. Drawn, both are made 24 long and 12.9 wide.
const FIT = [[24 / 23.3, 12.9 / 13.13], [24 / 23.63, 12.9 / 14.33]];
const HULL_CELL = [256, 144], HULL_BOX = [14, 7.875];

const HULL_FS = `
in vec2 uv;
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
float cap(vec3 p, vec3 a, vec3 b, float ra, float rb){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(ra,rb,h); }
float box(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float ell(vec3 p, vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float cylx(vec3 p, float r, float h){ vec2 d=vec2(length(p.yz)-r, abs(p.x)-h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
vec2 un(vec2 a, vec2 b){ return a.x<b.x?a:b; }
// Each answers (distance, material).  1 plate, 2 side's paint, 3 dark metal,
// 4 glass, 5 engine fire, 6 lamp
vec2 lancer(vec3 p){
  vec3 q=p; q.y=abs(q.y);
  vec2 d=vec2(cap(q*vec3(1.,1.,1.15),vec3(-6.5,0.,0.),vec3(8.4,0.,-.1),2.35,1.0),1.);
  d=un(d,vec2(cap(q,vec3(7.5,0.,0.),vec3(11.6,0.,0.),.62,.42),3.));             // the long gun
  d=un(d,vec2(box(q-vec3(9.4,0.,0.),vec3(.45,.95,.8),.2),2.));                    // its collar
  d=un(d,vec2(box(q-vec3(-3.4,0.,2.2),vec3(3.2,.55,.55),.2),2.));                 // the spine
  d=un(d,vec2(ell(q-vec3(3.1,0.,1.7),vec3(2.5,1.25,1.15)),4.));                   // the bridge
  vec3 w=q-vec3(-3.2,2.9,.1); w.x+=w.y*.55;
  d=un(d,vec2(box(w,vec3(1.75,2.3,.38),.2),1.));                                  // swept arms
  d=un(d,vec2(box(w-vec3(1.5,0.,.05),vec3(.42,2.2,.5),.15),2.));                  // their leading edge
  d=un(d,vec2(cap(q,vec3(-8.2,4.85,0.),vec3(-.4,4.85,0.),1.5,1.15),1.));           // engine pods
  d=un(d,vec2(cylx(q-vec3(-4.6,4.85,0.),1.68,.85),2.));                           // a painted band
  d=un(d,vec2(cylx(q-vec3(.3,4.85,0.),1.2,.7),3.));                               // the intake
  d=un(d,vec2(cylx(q-vec3(-9.7,4.85,0.),1.38,1.1),3.));                           // the nozzle
  d=un(d,vec2(cylx(q-vec3(-10.9,4.85,0.),1.1,.35),5.));
  d=un(d,vec2(box(q-vec3(-8.2,0.,1.),vec3(1.5,.28,2.1),.15),2.));                 // the tail fin
  d=un(d,vec2(cylx(q-vec3(-8.7,0.,0.),1.2,.9),3.));
  d=un(d,vec2(length(q-vec3(-.2,6.05,.5))-.34,6.));
  return d;
}
vec2 breaker(vec3 p){
  vec3 q=p; q.y=abs(q.y);
  vec3 b=q; float taper=smoothstep(-7.,4.,b.x);
  vec2 d=vec2(box(b-vec3(-1.4,0.,0.),vec3(5.,mix(2.,3.7,taper),2.),.7),1.);      // the armoured block
  vec3 s=q-vec3(2.6,4.5,.2); s.xy=mat2(.96,.28,-.28,.96)*s.xy;
  d=un(d,vec2(box(s,vec3(3.5,1.75,1.75),.55),2.));                                // shoulders
  vec3 j=q-vec3(8.1,4.15,0.); j.xy=mat2(.97,-.24,.24,.97)*j.xy;
  float w=mix(1.55,.55,smoothstep(-1.,3.9,j.x));
  d=un(d,vec2(box(j,vec3(3.8,w,w*.9),.3),1.));                                    // the jaws
  d=un(d,vec2(box(j-vec3(-.6,0.,1.2),vec3(1.7,.5,.5),.15),3.));
  d=un(d,vec2(box(q-vec3(4.3,0.,.2),vec3(1.5,2.,1.2),.3),7.));                    // the furnace, behind bars
  d=un(d,vec2(box(q-vec3(-1.6,0.,2.),vec3(2.5,1.5,.8),.4),2.));                   // the deckhouse
  d=un(d,vec2(box(q-vec3(.6,.55,2.75),vec3(.35,.32,.3),.1),6.));                  // its eyes
  d=un(d,vec2(box(q-vec3(-3.5,2.4,1.5),vec3(1.3,.55,.8),.2),3.));                 // vents
  d=un(d,vec2(cylx(q-vec3(-7.8,0.,0.),2.45,2.),3.));                              // the great engine
  d=un(d,vec2(cylx(q-vec3(-7.,0.,0.),2.75,.45),2.));
  d=un(d,vec2(cylx(q-vec3(-10.4,0.,0.),2.85,.9),1.));
  d=un(d,vec2(cylx(q-vec3(-11.3,0.,0.),2.2,.35),5.));
  vec3 f=q-vec3(-7.6,3.4,0.); f.x+=f.y*.5;
  d=un(d,vec2(box(f,vec3(1.2,1.4,.35),.15),2.));                                  // stub fins
  return d;
}
float side;
vec2 hull(vec3 p){ return side<.5?lancer(p):breaker(p); }
void main(){
  vec2 g=uv*vec2(2.,${ROLLS}.);
  vec2 c=floor(g), f=fract(g);
  side=c.x;
  vec2 h=(f*2.-1.)*vec2(${HULL_BOX[0]}.,${HULL_BOX[1]});
  float a=(c.y-${(ROLLS - 1) / 2}.)*${ROLL_STEP};
  mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));
  vec3 ro=vec3(h,9.); vec2 hit=vec2(0.); float t=0., near=9.; bool on=false;
  for(int i=0;i<44;i++){
    vec3 p=ro-vec3(0.,0.,t); p.yz=r*p.yz;
    hit=hull(p);
    near=min(near,hit.x);
    if(hit.x<.012){ on=true; break; }
    t+=hit.x*.9;
    if(t>15.) break;
  }
  float halo=exp(-max(near,0.)*1.7);
  vec2 e2=smoothstep(vec2(1.),vec2(.86),abs(f*2.-1.));
  halo*=e2.x*e2.y;
  if(!on){ o0=vec4(0.); o1=vec4(0.,0.,0.,halo); return; }
  vec3 p=ro-vec3(0.,0.,t); p.yz=r*p.yz;
  vec2 e=vec2(.05,-.05);
  vec3 n=normalize(e.xyy*hull(p+e.xyy).x+e.yyx*hull(p+e.yyx).x+e.yxy*hull(p+e.yxy).x+e.xxx*hull(p+e.xxx).x);
  float ao=1.;
  for(int i=1;i<5;i++){ float s=float(i)*.45; ao-=max(0.,s-hull(p+n*s).x)*.34/float(i); }
  ao=clamp(ao,0.,1.);
  // Seams between the plates, and a few darker ones.
  float m=hit.y, shade=.78, paint=0., glow=0.;
  float seam=min(abs(fract(p.x*.42+.2)-.5)/.42, abs(abs(p.y)-(side<.5?4.85:2.2))*1.4);
  float cut=smoothstep(.05,.16,seam);
  float plate=fract(sin(dot(floor(vec2(p.x*.42+.7,p.y*.6)),vec2(12.7,78.2)))*437.5);
  if(m<1.5){ shade=mix(.6,.86,plate)*mix(.45,1.,cut); }
  else if(m<2.5){ shade=mix(.7,.9,plate)*mix(.6,1.,cut); paint=1.; }
  else if(m<3.5){ shade=.2+.1*step(.5,fract(p.x*1.6)); }
  else if(m<4.5){ shade=.12; glow=.22; }
  else if(m<5.5){ shade=.3; glow=1.; }
  else if(m<6.5){ shade=.5; glow=.8; }
  else { shade=.16; glow=.8*smoothstep(.12,.3,abs(fract(p.y*.62)-.5))*smoothstep(2.9,4.6,p.x); }
  n.yz=n.yz*r;
  o0=vec4(n.xy*.5+.5,ao,1.);
  o1=vec4(shade,paint,glow,1.);
}`;

// --- trails, ships and fire ---

// Trails. a: from to, b: half widths, brightness at each end, c: colour, softness
const TRAIL_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out float s; out vec4 col; ${PLACE}
void main(){ vec2 k=corner(); float e=k.x*.5+.5; vec2 d=normalize(a.zw-a.xy+1e-5); vec2 p=mix(a.xy,a.zw,e)+vec2(-d.y,d.x)*k.y*mix(b.x,b.y,e); s=k.y; col=vec4(c.rgb*mix(b.z,b.w,e),0.); gl_Position=place(p); }`;
const TRAIL_FS = `in float s; in vec4 col; out vec4 o; void main(){ float f=1.-s*s; o=vec4(col.rgb*(f*f*.8+pow(f,9.)*.5),0.); }`;

// Ships, and the pieces of them. a: x y heading roll, b: side, whose, hurt, piece
// (-1: a whole ship). c, a piece: pivot, heat, fade. c, a whole ship: x y radius
// of the planet it comes out from behind (radius 0: none), 0. d: how high it
// flies over the others, how freshly it was hit, its number, how hard it burns
const SHIP_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; layout(location=3) in vec4 d;
out vec2 h,mp; flat out vec4 B,D,E; flat out vec3 lit; flat out vec2 ld; flat out vec2 sn; flat out vec4 rolls; flat out vec2 at; uniform sampler2D light; ${PLACE}
vec3 L(vec2 p){ vec2 q=(p-view.xy)/view.zw; vec3 l=textureLod(light,vec2(q.x,1.-q.y),0.).rgb; return l/(1.+l*.6); }
void main(){ vec2 k=corner(), piv=b.w>-.5?c.xy:vec2(0.); h=k*vec2(${HULL_BOX[0]}.,${HULL_BOX[1]}); if(b.w>-.5) h=c.xy+k*9.;
  float s=sin(a.z),co=cos(a.z); vec2 g=(h-piv)*(b.x<.5?vec2(${FIT[0].map((n) => n.toFixed(4))}):vec2(${FIT[1].map((n) => n.toFixed(4))})); vec2 p=a.xy+vec2(co*g.x-s*g.y,s*g.x+co*g.y); sn=vec2(s,co); B=b;D=c;E=d; at=a.xy; mp=p;
  vec3 up=L(a.xy-vec2(0,11)),dn=L(a.xy+vec2(0,11)),le=L(a.xy-vec2(11,0)),ri=L(a.xy+vec2(11,0)); lit=(up+dn+le+ri)*.25;
  vec3 w=vec3(.4,.4,.2); ld=vec2(dot(ri-le,w),dot(dn-up,w))/(dot(lit,w)+.05);
  float f=clamp(a.w/.22+${(ROLLS - 1) / 2}.,0.,${ROLLS - 1}.); float f0=min(floor(f),${ROLLS - 2}.); rolls=vec4(f0,f0+1.,f-f0,2.6*sin((f-3.)*.22));
  gl_Position=place(p); }`;
const SHIP_FS = `in vec2 h,mp; flat in vec4 B,D,E; flat in vec3 lit; flat in vec2 ld,sn,at; flat in vec4 rolls; out vec4 o; uniform sampler2D face,made,tile; uniform float t; ${SUNP}
vec2 cell(float roll){ vec2 f=clamp(h/vec2(${HULL_BOX[0]}.,${HULL_BOX[1]})*.5+.5,.004,.996); return vec2((B.x+f.x)*.5,(roll+f.y)/${ROLLS}.); }
void main(){
  if(abs(h.x)>${HULL_BOX[0]}.||abs(h.y)>${HULL_BOX[1]}) discard;
  vec2 u0=cell(rolls.x),u1=cell(rolls.y);
  vec4 f=mix(texture(face,u0,-.6),texture(face,u1,-.6),rolls.z), m=mix(texture(made,u0,-.6),texture(made,u1,-.6),rolls.z);
  float cov=f.a, halo=m.a; float edge=0., seen=1.;
  if(B.w<-.5&&D.z>0.){ seen=smoothstep(D.z-1.5,D.z+2.5,distance(mp,D.xy)); if(seen<=0.) discard; }
  if(B.w>-.5){ // one piece of a broken hull
    float jag=(texture(tile,h*.11+B.w*.21).a-.4)*3.2; float cut=B.w<.5?h.x-4.+jag:B.w<1.5?max(abs(h.x)-4.5+jag,-h.y+jag*.3):B.w<2.5?max(abs(h.x)-4.5+jag,h.y+jag*.3):h.x*-1.-4.+jag;
    if(B.w<.5) cut=-cut; if(B.w>2.5) cut=-(-h.x-4.+jag);
    cov*=smoothstep(.25,-.05,cut); edge=smoothstep(-1.8,0.,cut); halo=0.; }
  if(cov+halo<.02) discard;
  vec2 n2=f.xy/max(f.a,.01)*2.-1.; vec3 n=vec3(sn.y*n2.x-sn.x*n2.y,sn.x*n2.x+sn.y*n2.y,sqrt(max(0.,1.-dot(n2,n2))));
  float ao=f.z/max(f.a,.01), shade=m.x/max(f.a,.01), paint=m.y/max(f.a,.01), glow=m.z/max(f.a,.01);
  vec3 plate,trim,fire;
  if(B.y<.5){ plate=vec3(.40,.60,.84); trim=vec3(.01,.20,.92); fire=vec3(.25,.75,1.); }
  else if(B.y<1.5){ plate=vec3(1.,.105,.055); trim=vec3(.17,.022,.028); fire=vec3(1.,.22,.05); }
  else { plate=vec3(.30,.32,.35); trim=vec3(.17,.18,.20); fire=vec3(.05,.055,.06); }
  // No two are quite alike: worn or new, and some with a broad band of paint.
  float own=fract(E.z*.618), own2=fract(E.z*.367); if(B.w<-.5){ paint=max(paint,step(.55,own2)*step(abs(h.x-mix(-3.,4.,own)),.9)*.85); plate*=B.y>.5&&B.y<1.5?mix(.62,1.15,own):mix(.80,1.12,own); }
  // Each of red's hulls carries one pale deckhouse: in a pile, count those.
  float pale=0.; if(B.x>.5&&B.y<1.5&&B.w<-.5){ vec2 dk=smoothstep(vec2(.3),vec2(-.3),abs(h-vec2(-1.6,-rolls.w))-vec2(2.5,1.4)); pale=dk.x*dk.y; plate=mix(plate,vec3(.92,.62,.40),pale); paint*=1.-pale; }
  vec3 alb=mix(plate,trim,paint)*shade; if(B.w>-.5) alb=mix(vec3(dot(alb,vec3(.3,.5,.2))),vec3(.10,.095,.10)*shade,.75); /* a wreck is burnt: no side's colour is left */ float metal=paint*.5+.3;
  vec3 ls=normalize(vec3(normalize(SUN-at),.40)); float nl=max(dot(n,ls)*1.08-.08,0.); ao*=ao;
  vec3 sunc=vec3(3.5,2.55,1.65), sky=B.y<.5?vec3(.05,.11,.24):vec3(.17,.10,.13); if(B.y>1.5) sunc=vec3(2.3,2.2,2.1);
  vec3 half1=normalize(ls+vec3(0,0,1)); float sp=pow(max(dot(n,half1),0.),30.);
  vec3 ll=normalize(vec3(clamp(ld,-2.,2.),.55)); float bl=max(dot(n,ll),0.);
  vec3 col=alb*(sunc*nl+sky*(.35+.65*n.z)*1.25+lit*(bl*1.05+.06))*mix(.2,1.,ao)*(B.w>-.5?.38:1.)+(sunc*sp*.30+lit*pow(bl,12.)*.15)*metal*ao;
  float rim=pow(1.-n.z,3.); col+=(B.y<.5?vec3(.06,.34,.85):B.y<1.5?vec3(.42,.10,.06):vec3(.05))*rim*.5+sunc*(alb*.9+.06)*pow(1.-n.z,1.5)*max(dot(n.xy,normalize(SUN-at)),0.)*ao; // the edge the sun catches
  col+=(fire*(.35+1.5*pow(n.z,3.))+vec3(1.,.8,.5)*pow(n.z,14.)*.5)*glow*glow*(B.w<-.5?.7+.8*E.w:1.)*(B.w>-.5?D.z*.5:1.)*(B.y>1.5?.3:1.);
  if(B.z>0.) { float sc=smoothstep(.70-.20*B.z,.78,texture(tile,h*.045+at.x*0.+B.w*.1).g); col*=1.-.8*sc*B.z; col+=vec3(1.9,.42,.05)*sc*smoothstep(.55,.75,texture(tile,h*.09+vec2(t*.004,0.)).r)*B.z; }
  col+=vec3(5.,1.5,.25)*(edge*edge*D.z*1.4+D.z*D.z*.08)*step(-.5,B.w);
  float k=seen; if(B.w>-.5) k=D.w;
  else { col*=B.x<.5?mix(.5,1.15,E.x):mix(.55,1.2,E.x);
    // Red's block is broad and its fleets stack nose to tail: the whole hull has a light side and a dark one.
    if(B.x>.5){ vec2 s2=normalize(SUN-at), w2=vec2(sn.y*h.x*.55-sn.x*h.y,sn.x*h.x*.55+sn.y*h.y); col*=mix(.46,1.5,smoothstep(-5.,5.,dot(w2,s2))); col=mix(col,max(col,shade*vec3(.95,.56,.32)),pale); } col+=vec3(1.,.62,.28)*(.3+1.6*alb)*exp(-dot(h,h)*.045)*E.y*1.3; } // a hit glows where it struck
  float shadow=(B.x<.5?min(halo*2.3,1.)*.86:min(halo*8.,1.)*.94)*(1.-cov); // a dark edge, to part it from the next
  o=vec4(col*cov*k,max(cov,shadow)*k); }`;

// Fire, smoke, sparks, rings and beams.  a: x y half sizes, b: turn, kind, age, seed, c: colour, strength
const FX_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 q; flat out vec4 B,K; flat out vec2 at,sz; ${PLACE}
void main(){ q=corner(); float s=sin(b.x),co=cos(b.x); vec2 g=q*a.zw; at=a.xy; sz=a.zw; B=b;K=c; gl_Position=place(a.xy+vec2(co*g.x-s*g.y,s*g.x+co*g.y)); }`;
const FX_FS = `in vec2 q; flat in vec4 B,K; flat in vec2 at,sz; out vec4 o; uniform sampler2D tile,light; uniform vec4 view; uniform float dot1; ${SUNP}
vec3 burn(float h){ return vec3(1.,.36,.07)*smoothstep(.1,.5,h)*h*1.9+vec3(1.,.13,.02)*smoothstep(0.,.18,h)*(1.-h)*.75+vec3(1.,.66,.28)*pow(max(h,0.),4.)*1.4; }
void main(){ float k=B.y, r=length(q), a=B.z;
  if(k<.5){ float f=max(0.,1.-r); o=vec4(K.rgb*K.a*(f*f*f*.8+pow(f,12.)*2.5),0.); }                       // a glow
  else if(k<1.5){ float x=q.x*.5+.5; float f=max(0.,1.-q.y*q.y); o=vec4(K.rgb*K.a*f*f*x*x*(1.-smoothstep(.85,1.,x)),0.); }  // a spark, head first
  else if(k<2.5){ // fire: a ball that boils, tears open and goes out
    if(r>1.) discard; vec2 s=vec2(fract(B.w*7.13),fract(B.w*3.71));
    vec2 w=texture(tile,q*.16+s+a*.03).rg-.5; vec3 n=texture(tile,q*(.24-.07*a)+s+w*.32-q*a*.05).rgb; float n2=texture(tile,q*.55+s.yx+w*.5).a;
    float body=1.-smoothstep(.25,1.,r+(n.b-.5)*.85+(n2-.4)*.22);
    float hole=smoothstep(a*1.25-.38,a*1.25+.1,n.r*.75+n2*.3+(1.-r)*.10); 
    float heat=body*hole*(1.-a*.70)*clamp(.06+1.4*n.b*(.45+n2*1.2),0.,1.); float cov=smoothstep(.02,.30,body*hole);
    vec3 c=burn(heat); c=mix(c,K.rgb*(heat*heat*2.),.22*smoothstep(.3,0.,a)*step(.9,K.r));
    vec2 u=(at-view.xy)/view.zw; vec3 l=texture(light,vec2(u.x,1.-u.y)).rgb; vec3 soot=vec3(.040,.030,.028)*(1.+l*2./(1.+l*.6));
    o=vec4((c*K.a+soot*(1.-heat))*cov,cov*(.35+.5*a)); }
  else if(k<3.5){ // smoke, lit by the sun and by what burns near it
    if(r>1.) discard; vec2 s=vec2(fract(B.w*5.31),fract(B.w*9.17)); vec2 w=texture(tile,q*.14+s-a*.04).rg-.5; vec2 e=normalize(SUN-at)*.10; float c0=cos(B.x),s0=sin(B.x); e=vec2(c0*e.x+s0*e.y,-s0*e.x+c0*e.y);
    float n=texture(tile,q*.2+s+w*.3).b, m=texture(tile,(q+e)*.2+s+w*.3).b;
    float den=smoothstep(.28,.66,n*(1.5-.45*a)-r*.30)*smoothstep(1.,.45,r)*K.a; vec2 u=(at+q*sz*.6-view.xy)/view.zw; vec3 l=texture(light,vec2(u.x,1.-u.y)).rgb; l/=1.+l*.8;
    o=vec4((vec3(.050,.046,.052)+vec3(.85,.56,.34)*clamp((n-m)*2.6+.10,0.,1.)+l*.16)*K.rgb*den,den*.72); }
  else if(k<4.5){ // a ring of pressure, thin and broken
    float w=K.a, an=atan(q.y,q.x); float tear=smoothstep(.30,.68,texture(tile,vec2(an*.318+B.w,B.w)).r)*1.5; float e=(r-.93)*sz.x; float g=exp(-abs(e)/clamp(sz.x*.022*(1.+a),.7,1.9))+.10*pow(min(r/.93,1.),5.)*step(r,.93)*(1.-a);
    vec2 wp=at+q*sz; float web=texture(tile,wp/150.).b*texture(tile,wp/47.+.3).r*3.2; tear*=mix(1.,web*web,min(1.,sz.x/110.));
    o=vec4(K.rgb*w*g*tear*step(r,1.),0.); }
  else if(k<5.5){ float e=max(0.,1.-abs(q.y)); float en=smoothstep(1.,.86,abs(q.x)); o=vec4((K.rgb*pow(e,3.)+vec3(1.)*pow(e,14.)*1.4)*K.a*en,0.); } // a beam
  else if(k>6.5){ // a flame torn back from a hole in the hull: +x is where it streams, a runs from 0 to 1 and round again
    float x=q.x*.5+.5; vec2 s=vec2(fract(B.w*7.13),fract(B.w*3.71)); float n=texture(tile,vec2(x*.30-a,q.y*.13)+s).b, n2=texture(tile,vec2(x*.55-a*2.,q.y*.3)+s.yx).a;
    float y=q.y+(n-.5)*1.9*x, w=mix(.20,.62,smoothstep(0.,.45,x))*(1.-x*x*.75); float body=(1.-smoothstep(w*.25,w,abs(y)))*smoothstep(0.,.07,x);
    float heat=clamp(body*(1.25-x*1.15)*(.45+1.1*n2)-smoothstep(.35,.75,n)*x*.8,0.,1.); o=vec4(burn(heat)*K.a,smoothstep(0.,.4,heat)*.55); }
  else { // a glare: a hard core with long thin arms
    float f=max(0.,1.-r); vec2 g=abs(q); float arms=exp(-g.y*46.)*pow(max(0.,1.-g.x),2.5)+exp(-g.x*60.)*pow(max(0.,1.-g.y*1.9),3.)*.6;
    o=vec4(K.rgb*K.a*(pow(f,5.)*.9+arms*1.5)+vec3(1.)*K.a*pow(f,22.)*3.,0.); }
}`;

// --- what is remembered from tick to tick: plain data, no screen ---

const STERN = 4, MOST = 17; // a trail keeps a place every STERN ticks, MOST of them
const LIFE = { shot: 26, died: 170, built: 40 }; // ticks an effect lasts
const wrap = (a) => a - TAU * Math.round(a / TAU);

// ships[id]: heading h, roll, place and speed, past places, how hard its
// engine burns, and form: which hull it has. fx: what is still burning.
// planet, dest: where it is and where it flies, as drawn. free: 0 circling, 1
// in flight. surge: the push of a launch. from: the planet it left, which hides
// it until it is clear. tile: a red one's place on its turning circle, 0 to 1; lie: how high that puts it. hit: the tick it was last hit; fire: how much is shot at it. fly: how fast it flew.
const fresh = (s) => ({ h: s.heading, roll: 0, x: s.x, y: s.y, vx: 0, vy: 0, past: [], burn: 1, form: s.side === 'neutral' ? (s.x < 640 ? 0 : 1) : WHO[s.side], planet: s.planet, dest: s.dest, free: s.planet === null ? 1 : 0, surge: 0, from: null, hit: -99, fire: 0, fly: 1, tile: null, lie: null });
export const remember = (state) => ({ ships: Object.fromEntries(state.ships.map((s) => [s.id, fresh(s)])), fx: [], tick: state.tick, pace: 1, breaks: {} });

// The rules stand still once a match is over, and behind the start screen. The
// drawn ships do not: they go on as the rules would have moved them, slower
// after a match. Nothing of it is written to the match. Answers the heading.
function coast(o, s, planets, pace) {
  if (o.planet === null) {
    const p = planets[o.dest], dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1, go = o.fly * pace;
    if (d - go > p.radius + s.lane) { o.x += dx / d * go; o.y += dy / d * go; return Math.atan2(dy, dx); }
    o.planet = o.dest;
  }
  const p = planets[o.planet], turn = RULES.orbitSpeed[s.side], r = p.radius + s.lane;
  const a = Math.atan2(o.y - p.y, o.x - p.x) + turn * TICK * pace;
  o.x = p.x + Math.cos(a) * r; o.y = p.y + Math.sin(a) * r;
  return a + Math.sign(turn) * Math.PI / 2;
}

const part = (a) => a - Math.floor(a); // of a turn, 0 to 1

// Tiles that lie round a circle must break somewhere, one ship under both its
// neighbours. The break belongs where the circle is empty. It stays where it
// was while that stretch is at least half as long as the longest, so that ships
// do not change places each time one comes or goes. Places and break in turns.
export function breakAt(tiles, old) {
  const all = [...tiles].sort((a, b) => a - b);
  let most = -1, best = 0, own = 0;
  all.forEach((a, i) => {
    const gap = i + 1 < all.length ? all[i + 1] - a : all[0] + 1 - a;
    if (gap > most) { most = gap; best = part(a + gap / 2); }
    if (old !== undefined && part(old - a) < gap) own = gap;
  });
  return own > 0 && own >= most / 2 ? old : best;
}

export function follow(memory, state, events, t) {
  const { fx, ships } = memory, still = state.tick === memory.tick;
  memory.tick = state.tick;
  memory.pace += ((state.over ? 0.45 : 1) - memory.pace) * 0.012;
  for (const e of events) {
    if (e.type === 'shot') {
      // Many shots at one ship share their light, or a volley is one white spot.
      const to = ships[e.target], calm = 1 / Math.sqrt(1 + (to?.fire ?? 0));
      if (to) { to.hit = t; to.fire++; }
      fx.push({ k: 'shot', t, calm, side: WHO[e.side], ship: e.ship, target: e.target, x: e.x, y: e.y, tx: e.tx, ty: e.ty, n: e.ship * 31 + t });
    } else if (e.type === 'died') {
      // Where many die at once each burns less bright, so that the fight is seen.
      const s = ships[e.ship], near = fx.filter((f) => f.k === 'died' && t - f.t < 40 && Math.hypot(f.x - e.x, f.y - e.y) < 75).length;
      fx.push({ k: 'died', t, x: e.x, y: e.y, side: WHO[e.side], n: e.ship, h: s?.h ?? 0, roll: s?.roll ?? 0, vx: s?.vx ?? 0, vy: s?.vy ?? 0, past: s?.past ?? [], form: s?.form ?? WHO[e.side], from: s?.from ?? null, calm: 1 / Math.sqrt(1 + near * 0.7) });
    } else if (e.type === 'built') fx.push({ k: 'built', t, side: WHO[e.side], ship: e.ship, n: e.ship });
    else if (e.type === 'launch') for (const id of e.ships) if (ships[id]) Object.assign(ships[id], { surge: 1, from: e.from }); // a push to get away
  }

  // Ships turn and lean, though the rules turn them at once.
  const now = {};
  for (const s of state.ships) {
    const o = ships[s.id] ?? fresh(s);
    const { x, y, planet: was } = o;
    let heading = s.heading;
    if (still) heading = coast(o, s, state.planets, memory.pace);
    else { o.x = s.x; o.y = s.y; o.planet = s.planet; o.dest = s.dest; if (s.planet === null) o.fly = Math.hypot(s.x - x, s.y - y); }
    if (o.planet !== null) o.from = null;
    // Red's ships on one circle lie like tiles, each bow over the stern ahead.
    // All go round alike, so its place among them is found once, when it comes.
    if (s.side === 'red' && o.planet !== null && (o.tile === null || o.planet !== was)) {
      const p = state.planets[o.planet], turns = (Math.atan2(o.y - p.y, o.x - p.x) - RULES.orbitSpeed.red * TICK * t) / TAU;
      o.tile = part(turns);
    }
    o.free += ((o.planet === null ? 1 : 0) - o.free) * 0.07;
    o.surge *= 0.96;
    o.fire *= 0.88;
    const d = wrap(heading - o.h) * 0.12;
    o.h = wrap(o.h + d);
    o.burn += (clamp(1.25 - Math.abs(d) * 28) - o.burn) * 0.15; // engines ease off in a hard turn
    const lean = s.side === 'neutral' ? 0 : clamp(d * 30, -0.62, 0.62) + 0.13 * Math.sin(t * 0.021 + s.id * 2.4);
    o.roll += (lean - o.roll) * 0.07;
    o.vx = o.x - x; o.vy = o.y - y;
    if (t % STERN === 0 && s.side !== 'neutral') { o.past.unshift(o.x, o.y, o.h, o.burn * (memory.pace + o.surge * 0.5)); o.past.length = Math.min(o.past.length, MOST * 4); }
    now[s.id] = o;
  }
  memory.ships = now;

  const circles = {};
  for (const s of state.ships) if (s.side === 'red' && now[s.id].planet !== null) (circles[now[s.id].planet] ??= []).push(now[s.id]);
  for (const p in circles) {
    const cut = memory.breaks[p] = breakAt(circles[p].map((o) => o.tile), memory.breaks[p]);
    for (const o of circles[p]) o.lie = part(o.tile - cut);
  }

  // Ships that have a planet to themselves shoot at the ground.
  const here = state.planets.map(() => 0), foes = state.planets.map(() => 0);
  const foe = (s) => s.planet !== null && s.side !== state.planets[s.planet].owner;
  for (const s of state.ships) if (s.planet !== null) { here[s.planet]++; if (foe(s)) foes[s.planet]++; }
  if (!state.over) for (const s of state.ships) {
    if (!foe(s) || foes[s.planet] !== here[s.planet] || (t + Math.floor(hash(s.id) * 38)) % 38) continue;
    const p = state.planets[s.planet], a = hash(s.id, t) * TAU, r = p.radius * 0.75 * Math.sqrt(hash(t, s.id));
    fx.push({ k: 'shot', ground: 1, t, calm: 1, side: WHO[s.side], ship: s.id, target: -1, x: s.x, y: s.y, tx: p.x + Math.cos(a) * r, ty: p.y + Math.sin(a) * r, n: s.id * 17 + t });
  }
  memory.fx = fx.filter((f) => t - f.t < LIFE[f.k]);
}

// --- drawing ---

const GLOW = 0, SPARK = 1, BALL = 2, SMOKE = 3, RING = 4, BEAM = 5, GLARE = 6, FLAME = 7;

// How much of a place is seen past the planet a ship comes out from behind.
const past = (p, x, y) => { if (!p) return 1; const k = clamp((Math.hypot(x - p.x, y - p.y) - p.radius + 1.5) / 4); return k * k * (3 - 2 * k); };
const high = (id) => hash(id, 77); // which of two ships lies on top

// One ship: its hull, its trail, its engines and their light, and the fire
// it leaks when badly hurt. What burns lies under all the hulls, so a ship is
// never washed out by the one ahead.
function ship(s, o, t, planets, { ships, trails, smoke, fire, fx, under, lights, reduced }) {
  const side = WHO[s.side], hurt = clamp(1 - s.hp / 10), p = o.from === null ? null : planets[o.from], { x: sx, y: sy } = o;
  const hit = reduced ? 0 : clamp(1 - (t - o.hit) / 7) ** 2;
  ships.add(sx, sy, o.h, o.roll, o.form, side, hurt > 0.35 ? hurt : 0, -1, p ? p.x : 0, p ? p.y : 0, p ? p.radius : 0, 0, high(s.id), hit, s.id, o.burn);
  if (side === 2) return;
  const c = FIRE[side], co = Math.cos(o.h), si = Math.sin(o.h), fl = 0.8 + 0.4 * hash(s.id, t >> 1);
  const seen = past(p, sx - co * 12, sy - si * 12), push = (0.5 + 0.6 * o.free) * (0.3 + 0.7 * o.burn) + 0.9 * o.surge;
  trail(trails, side, sx, sy, o.h, o.past, 0.17 + 0.38 * o.free + 0.25 * o.surge, 5 + (MOST - 5) * o.free, p);
  if (seen > 0.01) {
    const l = (0.05 + 0.13 * o.free + 0.2 * o.surge) * seen;
    lights.add(sx - co * 13, sy - si * 13, 20, 0, c[0] * l, c[1] * l, c[2] * l, 0);
    for (const off of side === 0 ? [-4.85, 4.85] : [0]) {
      const w = side === 0 ? 1.7 : 3.1, l = (side === 0 ? 5 : 6.5) * fl * push;
      const x = sx - co * (11 + l * 0.8) - si * off, y = sy - si * (11 + l * 0.8) + co * off;
      under.add(x, y, l, w, o.h, SPARK, 0, 0, c[0], c[1] * 0.92 + 0.04, c[2] * 0.96 + 0.02, (side ? 1.3 : 1.6) * seen);
      under.add(sx - co * 11.5 - si * off, sy - si * 11.5 + co * off, w * 2.6, w * 2.6, 0, GLOW, 0, 0, ...c, (0.2 + 0.3 * push) * seen);
    }
  }
  // Lamps at the pods' sides, or over the deckhouse, each ship's in its own time.
  const lamp = reduced ? 0.4 : clamp(1 - ((t + s.id * 37) % 96) / 14) ** 2;
  if (lamp > 0.02) for (const off of side === 0 ? [-6, 6] : [0]) {
    const x = sx + co * (side ? 0.6 : -0.2) - si * off, y = sy + si * (side ? 0.6 : -0.2) + co * off, k = past(p, x, y) * lamp;
    fx.add(x, y, 2.6, 2.6, 0, GLOW, 0, 0, side ? 1 : 0.5, side ? 0.75 : 0.9, side ? 0.4 : 1, 1.3 * k);
  }
  if (hurt > 0.45) for (let i = 0; i < 3; i++) {
    const a = ((t + i * 9 + s.id * 5) % 27) / 27;
    const px = sx - o.vx * a * 27 - co * 3, py = sy - o.vy * a * 27 - si * 3, k = past(p, px, py);
    if (k < 0.01) continue;
    smoke.add(px, py, 3 + a * 6, 3 + a * 6, s.id, SMOKE, a, hash(s.id, i), 1, 1, 1, (1 - a) * hurt * 0.9 * k);
  }
  // Fire streams back from the hole, longer the faster it flies.
  if (hurt > 0.45) {
    const at = 1 - 5 * hash(s.id, 8), off = (hash(s.id, 9) < 0.5 ? -1 : 1) * (1.2 + 1.6 * hash(s.id, 10)), long = 5 + 3.5 * o.free + 1.5 * hurt;
    const x = sx + co * (at - long) - si * off, y = sy + si * (at - long) + co * off;
    if (past(p, x, y) > 0.99) fire.add(x, y, long, 3, o.h + Math.PI, FLAME, (t % 64) / 64, hash(s.id, 7), ...c, 0.7 + 0.5 * hurt);
  }
}

// k: how bright, long: how many places long, p: the planet that hides it.
function trail(trails, side, x, y, h, places, k, long, p) {
  const c = FIRE[side], lines = side === 0 ? [-4.85, 4.85] : [0], n = Math.min(places.length / 4, Math.ceil(long)), wide = side === 0 ? 1.15 : 2.3;
  for (const off of lines) {
    let ax = x - Math.cos(h) * 11 - Math.sin(h) * off, ay = y - Math.sin(h) * 11 + Math.cos(h) * off, ka = k * past(p, ax, ay);
    for (let i = 0; i < n; i++) {
      const ph = places[i * 4 + 2], b = places[i * 4 + 3], bx = places[i * 4] - Math.cos(ph) * 11 - Math.sin(ph) * off, by = places[i * 4 + 1] - Math.sin(ph) * 11 + Math.cos(ph) * off;
      const f0 = 1 - i / long, f1 = Math.max(0, 1 - (i + 1) / long), kb = k * f1 * f1 * b * b * past(p, bx, by);
      if (i === 0) ka *= b * b;
      if (ka + kb > 0.004) trails.add(ax, ay, bx, by, wide * (0.55 + 0.45 * f0), wide * (0.55 + 0.45 * f1), ka, kb, c[0], c[1], c[2], 0);
      ax = bx; ay = by; ka = kb;
    }
  }
}

// How far from (x, y), going (ux, uy), it is to the edge of the planet that
// hides that place: 0 when nothing does.
function limb(p, x, y, ux, uy) {
  if (!p) return 0;
  const dx = x - p.x, dy = y - p.y, inside = p.radius ** 2 - dx * dx - dy * dy;
  if (inside <= 0) return 0;
  const b = dx * ux + dy * uy;
  return Math.sqrt(b * b + inside) - b;
}

function shot(f, a, c, at, planets, { fx, fire, lights, reduced }) {
  const from = at[f.ship], to = at[f.target];
  let x = from?.x ?? f.x, y = from?.y ?? f.y;
  let tx = to?.x ?? f.tx, ty = to?.y ?? f.ty;
  if (!f.ground) { tx += (hash(f.n, 1) - 0.5) * 5; ty += (hash(f.n, 2) - 0.5) * 5; }
  const dx = tx - x, dy = ty - y, h = Math.atan2(dy, dx);
  let d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  // A ship behind its planet shoots, and is hit, from behind it.
  const hid = (o) => (o && o.from !== null ? planets[o.from] : null), o0 = limb(hid(from), x, y, ux, uy), o1 = limb(hid(to), tx, ty, -ux, -uy);
  x += ux * o0; y += uy * o0; tx -= ux * o1; ty -= uy * o1; d -= o0 + o1;
  if (d < 2) return;
  let land;
  if (f.side === 0) { // a lance of light, there at once
    land = 1;
    if (a < 9) {
      const k = (1 - a / 9) ** 1.5 * f.calm, s = Math.min(9, d * 0.3);
      fx.add(x + ux * (s + d) / 2, y + uy * (s + d) / 2, Math.max(1, (d - s) / 2), 0.9 + 1.2 * k, h, BEAM, 0, 0, 0.12, 0.5, 1, 3 * k);
      fx.add(x + ux * s, y + uy * s, 6, 6, 0, GLOW, 0, 0, 0.2, 0.6, 1, 1.1 * k);
      lights.add((x + tx) / 2, (y + ty) / 2, 34, 0, 0.12 * k, 0.45 * k, 0.9 * k, 0);
    }
  } else { // two heavy slugs
    land = 9;
    for (const lag of [0, 3]) {
      const g = (a - lag) / 8;
      if (g < 0 || g > 1) continue;
      const m = 6 + (d - 6) * g;
      fx.add(x + ux * m, y + uy * m, 7.5, 1.7, h, SPARK, 0, 0, 1, 0.34, 0.12, 6 * f.calm);
      fx.add(x + ux * (m + 4), y + uy * (m + 4), 5.5, 5.5, 0, GLOW, 0, 0, 1, 0.2, 0.08, 1.1 * f.calm);
      lights.add(x + ux * m, y + uy * m, 26, 0, 1.2 * f.calm, 0.28 * f.calm, 0.08 * f.calm, 0);
    }
    if (a < 6) fx.add(x + ux * 11, y + uy * 11, 8, 8, 0, GLOW, 0, 0, 1, 0.45, 0.15, 2 * (1 - a / 6));
  }
  const b = a - land;
  if (b < 0 || o1) return;
  if (b < 8) {
    if (!reduced) fx.add(tx, ty, 9, 9, hash(f.n) * 3, GLARE, 0, 0, c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.4, c[2] * 0.5 + 0.2, 0.5 * f.calm * (1 - b / 8));
    const k = f.calm * (1 - b / 8);
    lights.add(tx, ty, 28, 0, 0.7 * k, 0.36 * k, 0.15 * k, 0);
  }
  if (b < 15) for (let i = 0; i < 4; i++) {
    const g = h + Math.PI + (hash(f.n, i + 5) - 0.5) * 2.4, v = 6 + 15 * hash(f.n, i + 9), m = v * ease(b / 15);
    fx.add(tx + Math.cos(g) * m, ty + Math.sin(g) * m, 2.6 * (1 - b / 17), 0.55, g, SPARK, 0, 0, 1, 0.65, 0.3, 4 * f.calm * (1 - b / 15));
  }
  if (f.ground && b < 17) fire.add(tx, ty, 2 + b * 0.35, 2 + b * 0.35, f.n % 6, BALL, b / 17, hash(f.n), ...c, 1.3);
}

// A ship's death: light breaks out of the hull, it bursts, burns, and settles
// into smoke and four cooling pieces.
const BURST = 3; // the tick it bursts at
function died(f, a, c, t, planets, { fx, fire, smoke, ships, trails, lights, waves, reduced }) {
  const z = 0.9 + 0.35 * hash(f.n, 1), { x, y, calm } = f, slow = (n) => 40 * (1 - Math.exp(-n / 40));
  const cx = x + f.vx * slow(a) * 0.6, cy = y + f.vy * slow(a) * 0.6, u = a - BURST;
  if (a < 45) trail(trails, f.side, x, y, f.h, f.past, 0.45 * (1 - a / 45), MOST, f.from === null ? null : planets[f.from]);
  // The flash, and its light on everything near.
  if (u < 9 && !reduced) {
    const k = u < 0 ? 0.35 * (a + 1) / BURST : (1 - u / 9) ** 2, r = (u < 0 ? 22 : 40) * z;
    fx.add(x, y, r, r, 0.12, GLARE, 0, 0, c[0] * 0.6 + 0.4, c[1] * 0.6 + 0.3, c[2] * 0.6 + 0.16, 0.8 * k * calm);
  }
  const l = (reduced ? 0.5 * clamp(a / 12) * Math.exp(-a / 25) : u < 0 ? 0.3 : Math.exp(-u / 13) * (0.85 + 0.3 * hash(f.n, t))) * calm;
  if (a < 75) { lights.add(cx, cy, 78 * z, 0, 2.7 * l, 1.15 * l, 0.38 * l, 0); if (u >= 0 && u < 10 && !reduced) lights.add(cx, cy, 55 * z, 0, c[0] * 1.4 * (1 - u / 10) * calm, c[1] * 1.4 * (1 - u / 10) * calm, c[2] * 1.4 * (1 - u / 10) * calm, 0); }
  // Fire in four bursts, the first the largest.
  for (let i = 0; i < 5; i++) {
    const b = a - [2, 5, 8, 14, 21][i], life = [46, 40, 36, 34, 30][i];
    if (b < 0 || b >= life) continue;
    const g = hash(f.n, 20 + i) * TAU, off = i ? 5 + 6 * hash(f.n, 30 + i) : 0, r = (i ? 6.5 + 5 * hash(f.n, 40 + i) : 15.5) * z * (0.35 + 0.65 * ease(b / life * 1.5));
    fire.add(cx + Math.cos(g) * off * (1 + b / 60), cy + Math.sin(g) * off * (1 + b / 60), r, r, g, BALL, b / life, hash(f.n, 50 + i), ...c, 0.55 + 0.45 * calm);
  }
  for (let i = 0; i < 3; i++) {
    const b = a - 12 - i * 7, life = 135 - i * 15;
    if (b < 0 || b >= life) continue;
    const g = hash(f.n, 60 + i) * TAU, m = 4 + b * 0.09, r = (9 + 12 * ease(b / life)) * z;
    smoke.add(cx + Math.cos(g) * m, cy + Math.sin(g) * m, r, r, g + b * 0.004, SMOKE, b / life, hash(f.n, 70 + i), 1, 1, 1, Math.min(1, b / 10) * (1 - b / life) ** 1.3 * 0.95);
  }
  if (u >= 0 && u < 20) fx.add(x, y, 8 + 34 * z * ease(u / 20), 3 + 13 * z * ease(u / 20), 0.12, RING, u / 20, hash(f.n, 3), c[0] * 0.7 + 0.3, c[1] * 0.7 + 0.25, c[2] * 0.7 + 0.15, 0.8 * calm * (1 - u / 20) ** 1.4);
  for (let i = 0; i < 22; i++) {
    const life = 18 + 44 * hash(f.n, 100 + i);
    if (u < 0 || u >= life) continue;
    const g = hash(f.n, 120 + i) * TAU, v = (16 + 62 * hash(f.n, 140 + i) ** 2) * z, m = v * ease(u / life), k = 1 - u / life;
    fx.add(cx + Math.cos(g) * m, cy + Math.sin(g) * m, 1 + 6 * k * k, 0.7, g, SPARK, 0, 0, 1, 0.3 + 0.35 * k, 0.05 + 0.25 * k * k, 6 * k * clamp((u + 1) / 4) * (0.5 + 0.5 * calm));
  }
  // The hull breaks in four. The pieces drift, turn and cool.
  for (let i = 0; i < 4; i++) {
    const life = 110 + 55 * hash(f.n, 160 + i);
    if (a >= life) continue;
    const px = [7, 0, 0, -7][i], py = [0, 3.4, -3.4, 0][i], co = Math.cos(f.h), si = Math.sin(f.h), v = 7 + 10 * hash(f.n, 170 + i), m = v * (1 - Math.exp(-Math.max(0, u) / 30));
    const g = f.h + Math.atan2(py, px) + (hash(f.n, 180 + i) - 0.5) * 0.9;
    ships.add(cx + co * px - si * py + Math.cos(g) * m, cy + si * px + co * py + Math.sin(g) * m, f.h + (hash(f.n, 190 + i) - 0.5) * 0.085 * slow(a) * 1.5, Math.sin(f.roll + a * (0.03 + 0.09 * hash(f.n, 200 + i))) * 0.66, f.form, f.side, 0, i, px, py, Math.exp(-a / 36) * 1.1, clamp((life - a) / 30), 1, 0, f.n, 0);
  }
  if (u >= 0 && u < 18) waves.push([x, y, 6 + u * 2.4, 2.4 * calm * (1 - u / 18)]);
}

// The most hulls and pieces drawn at once: a match holds a few hundred ships.
// A blue ship's two engines take four places in `under`.
const SHIPS = 1200;

export function create(kit) {
  const { program, target, into, full, quads, blend } = kit;
  const P = { hull: program(FULL_VS, HULL_FS), trail: program(TRAIL_VS, TRAIL_FS), ship: program(SHIP_VS, SHIP_FS), fx: program(FX_VS, FX_FS) };
  const lists = { trails: quads(3, 9000), ships: quads(4, SHIPS), under: quads(3, SHIPS * 4), smoke: quads(3, 700), fire: quads(3, 700), fx: quads(3, 5000) };
  // The hulls' two pictures, made once.
  const hulls = target(HULL_CELL[0] * 2, HULL_CELL[1] * ROLLS, { hdr: false, count: 2, mips: true });
  let photographed = false;

  return {
    // Fills this file's lists, and adds its light and its shock waves.
    stage(frame, memory) {
      const { state, t, lights, waves, reduced } = frame, out = { ...lists, lights, waves, reduced };
      if (!photographed) { blend('off'); into(hulls); P.hull.use({}); full(); hulls.mip(); photographed = true; }
      for (const k in lists) lists[k].clear();
      const at = memory.ships, { planets } = state;
      const lies = (s) => at[s.id].lie ?? high(s.id);
      const order = state.ships.filter((s) => at[s.id]).sort((p, q) => lies(p) - lies(q));
      for (const s of order) ship(s, at[s.id], t, planets, out);
      for (const f of memory.fx) {
        const a = t - f.t, c = FIRE[f.side];
        if (f.k === 'shot') shot(f, a, c, at, planets, out);
        else if (f.k === 'died') died(f, a, c, t, planets, out);
        else if (at[f.ship]) { // built
          const s = at[f.ship];
          lists.fx.add(s.x, s.y, 10 + a * 0.5, 10 + a * 0.5, 0, RING, a / 40, f.n % 9, ...c, 0.7 * (1 - a / 40));
        }
      }
      for (const k in lists) lists[k].send();
    },

    // Over the planets, and under their fall.
    draw({ view, light, tile, t, dot1 }) {
      blend('over');
      P.trail.use({ view }); lists.trails.draw();
      P.fx.use({ view, tile, light, dot1 }); lists.under.draw(); lists.smoke.draw();
      P.ship.use({ view, light, face: hulls.all[0], made: hulls.all[1], tile, t }); lists.ships.draw();
      P.fx.use({ view, tile, light, dot1 }); lists.fire.draw(); lists.fx.draw();
    },
  };
}
