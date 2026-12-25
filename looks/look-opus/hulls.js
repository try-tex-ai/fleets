// The two hulls, modelled as solids and photographed once from above, at
// seven angles of bank, into two pictures: how the surface faces, and what it
// is made of. Lengths are the map's pixels: +x is the bow, +y starboard, +z up.
//
//   blue, the lancer:  a slim spindle with a glass bridge and a long gun,
//                      between two engine pods on swept arms. Wide at the stern.
//   red, the breaker:  an armoured block with two heavy jaws around an open
//                      furnace, and one great engine. Wide at the bow.

export const ROLLS = 7, ROLL_STEP = 0.22; // radians of bank between pictures
export const HULL_CELL = [256, 144], HULL_BOX = [14, 7.875];

export const HULL_FS = `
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
  d=un(d,vec2(length(q-vec3(4.5,0.,.4))-1.95,5.));                                // the furnace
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
  else { shade=.5; glow=.8; }
  n.yz=n.yz*r;
  o0=vec4(n.xy*.5+.5,ao,1.);
  o1=vec4(shade,paint,glow,1.);
}`;
