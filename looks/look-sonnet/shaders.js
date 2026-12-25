// Every shader of this look.

const NOISE = `
float h13(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`;

const LIGHTS = `
uniform vec4 uLightPos[12]; uniform vec3 uLightCol[12];
vec3 lightsAt(vec3 p, vec3 n){
 vec3 s=vec3(0);
 for(int i=0;i<12;i++){
  vec4 L=uLightPos[i]; if(L.w<=0.) continue;
  vec3 d=vec3(L.xy,L.z)-p; float l=length(d); float k=max(0.,1.-l/L.w);
  s+=uLightCol[i]*k*k*max(0.,dot(n,d/max(l,.001))*.8+.2);
 }
 return s;
}
const vec3 SUN=normalize(vec3(-.62,-.55,.56));
`;

const HEAD = '#version 300 es\nprecision highp float;\n';

const FULL_VS = HEAD + `
out vec2 vUv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

// The sky: painted once for each view into a texture.
const SKY_FS = HEAD + NOISE + `
in vec2 vUv; out vec4 o; uniform vec4 uView;
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
 vec2 p=uView.xy+vec2(vUv.x,1.-vUv.y)*uView.zw;
 // the sky lies far behind, so it grows less than the map under a close look
 vec2 c=vec2(640,360); vec2 mid=uView.xy+uView.zw*.5;
 float z=pow(uView.z/1280.,.55);
 p=mix(mid,c,.35)+(p-mid)/(uView.z/1280.)*z;
 vec2 q=p/420.;
 vec2 w=vec2(fbm(vec3(q*1.3,1.)),fbm(vec3(q*1.3,7.)));
 float n=fbm(vec3(q+w*1.9,2.));
 float n2=fbm(vec3(q*1.7+w.yx*2.6,11.));
 float band=exp(-pow(((p.y-360.)+(p.x-640.)*.38)/250.,2.));
 vec3 col=vec3(.006,.008,.022);
 col+=vec3(.018,.12,.20)*smoothstep(.38,.85,n)*(.45+band);
 col+=vec3(.19,.035,.21)*smoothstep(.45,.82,n2)*(.35+band*.9);
 col+=vec3(.34,.14,.05)*pow(smoothstep(.5,.9,fbm(vec3(q*3.1+w*2.,5.))),2.)*band*1.3;
 float wisp=fbm(vec3(q*6.+w*5.,41.));
 col+=vec3(.02,.05,.085)*smoothstep(.5,.8,wisp)*smoothstep(.3,.7,n+n2*.5)*1.4+vec3(.07,.025,.06)*smoothstep(.55,.85,fbm(vec3(q*9.+w*6.,3.)))*n2;
 float dust=smoothstep(.45,.7,fbm(vec3(q*2.6+w*3.,23.)));
 col*=1.-dust*.72*band;
 col+=vec3(.05,.09,.14)*pow(max(0.,1.-abs(fbm(vec3(q*4.+w*3.,31.))-.5)*5.),3.)*band*.5*(1.-dust);
 // a far sun beyond the upper left corner
 float sd=length(p-vec2(-60,-80));
 col+=vec3(1.,.72,.42)*(.55*exp(-sd/150.)+.10*exp(-sd/520.));
 // stars in three depths
 for(int k=0;k<3;k++){
  float s=k==0?7.:k==1?19.:53.;
  vec2 g=floor(p/s), f=fract(p/s)-.5;
  float r=h12(g+float(k)*37.);
  if(r>(k==2?.82:.9-band*.12)){
   vec2 off=vec2(h12(g+3.1),h12(g+8.7))-.5;
   float d=length(f-off*.7)*s;
   float m=h12(g+5.5);
   vec3 tint=mix(vec3(.65,.8,1.),vec3(1.,.82,.62),h12(g+1.9));
   float size=(k==0?.55:k==1?.8:1.15)*(.6+m*.6);
   col+=tint*exp(-d*d/(size*size))*(k==0?.35:k==1?.7:1.6)*(.3+m*m);
   if(k==2&&m>.6){vec2 a=abs(f-off*.7)*s;col+=tint*(exp(-a.y*2.2-a.x/5.)+exp(-a.x*2.2-a.y/5.))*.3;}
  }
 }
 o=vec4(col,1);
}`;

const COPY_FS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uT; void main(){o=texture(uT,vUv);}`;

const QUAD_VS = HEAD + `
uniform vec4 uView; uniform vec4 uQuad; out vec2 vP;
void main(){vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
 vP=c*uQuad.z; vec2 m=uQuad.xy+vP; vec2 u=(m-uView.xy)/uView.zw;
 gl_Position=vec4(u.x*2.-1.,1.-u.y*2.,0,1);}`;

const BAKE_FS = HEAD + NOISE + `
in vec2 vUv; uniform float uKind, uSeed;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
// kind: 0 living world, 1 fire world, 2 banded giant, 3 ice, 4 cratered rock, 5 jungle moon
void surface(vec3 q, out vec3 alb, out float spec, out float height, out float glow){
 spec=0.; glow=0.; vec3 s=q+uSeed*7.;
 if(uKind<.5){
  float h=fbm(s*2.2+fbm(s*3.)*1.2); height=max(h,.5);
  float land=smoothstep(.5,.52,h);
  vec3 sea=mix(vec3(.008,.04,.13),vec3(.02,.17,.25),smoothstep(.38,.5,h));
  vec3 gr=mix(vec3(.05,.16,.06),vec3(.36,.27,.14),smoothstep(.54,.68,h));
  gr=mix(gr,vec3(.55,.55,.58),smoothstep(.7,.76,h));
  alb=mix(sea,gr,land); spec=(1.-land)*.9;
  alb=mix(alb,vec3(.8,.86,.92),smoothstep(.74,.86,abs(q.y)+h*.15));
 }else if(uKind<1.5){
  float h=fbm(s*2.6+fbm(s*2.)*1.5); height=h;
  alb=mix(vec3(.09,.035,.03),vec3(.45,.17,.07),smoothstep(.35,.7,h));
  alb=mix(alb,vec3(.6,.38,.2),smoothstep(.6,.75,h));
  float crack=1.-smoothstep(0.,.035,abs(fbm(s*3.4+3.)-.5));
  glow=crack*smoothstep(.55,.4,h);
 }else if(uKind<2.5){
  float w=fbm(vec3(s.x*2.,s.y*5.,s.z*2.));
  float b=q.y*9.+w*2.6;
  float t=sin(b)*.5+.5, t2=sin(b*2.3+1.)*.5+.5;
  alb=mix(vec3(.50,.27,.16),vec3(.82,.66,.45),t);
  alb=mix(alb,vec3(.30,.20,.27),t2*.55);
  alb=mix(alb,vec3(.93,.86,.72),smoothstep(.62,.8,fbm(vec3(s.x*4.,s.y*14.,s.z*4.))));
  vec3 sp=normalize(vec3(.6,-.35,.72)); float sd=length((q-sp)*vec3(1.,1.9,1.));
  float sw=noise(vec3(atan(q.y-sp.y,q.x-sp.x)*3.+sd*18.,sd*9.,1.));
  alb=mix(alb,vec3(.66,.2,.1)+sw*.25,smoothstep(.42,.25,sd));
  alb*=.66;
  height=.5;
 }else if(uKind<3.5){
  float h=fbm(s*3.); height=h;
  alb=mix(vec3(.20,.36,.55),vec3(.80,.90,.98),smoothstep(.34,.66,h));
  float crack=1.-smoothstep(0.,.02,abs(fbm(s*4.+9.)-.5));
  alb=mix(alb,vec3(.05,.3,.5),crack*.8); spec=.5;
 }else if(uKind<4.5){
  float h=fbm(s*3.2); 
  vec3 c=s*4.; vec3 i=floor(c); float cr=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
   vec3 g=i+vec3(x,y,z); vec3 pt=g+vec3(h13(g),h13(g+4.),h13(g+9.));
   float r=.2+.45*h13(g+2.); float d=length(c-pt)/r;
   if(d<1.3) cr+=(smoothstep(.55,1.,d)*smoothstep(1.3,1.,d)*1.2-smoothstep(1.,.4,d)*.55);
  }
  height=h+cr*.1;
  alb=mix(vec3(.16,.13,.14),vec3(.46,.40,.36),smoothstep(.3,.7,h))*(1.+cr*.35);
 }else{
  float h=fbm(s*2.4+fbm(s*4.)); height=h;
  alb=mix(vec3(.02,.12,.11),vec3(.12,.34,.18),smoothstep(.4,.55,h));
  alb=mix(alb,vec3(.55,.45,.24),smoothstep(.58,.7,h));
  alb=mix(alb,vec3(.26,.10,.34),smoothstep(.5,.35,h));
 }
}

void main(){
 float lon=(vUv.x-.5)*6.2831853, lat=(vUv.y-.5)*3.14159265;
 vec3 q=vec3(cos(lat)*cos(lon), sin(lat), cos(lat)*sin(lon));
 vec3 alb; float spec,h,glow; surface(q,alb,spec,h,glow);
 float cloud=0.;
 if(uKind<.5||uKind>4.5){vec3 cq=q*3.+uSeed; cloud=smoothstep(.52,.75,fbm(cq+fbm(cq*1.7)*1.4));}
 float town=smoothstep(.48,.7,noise(q*6.+uSeed))*smoothstep(.4,.6,noise(q*2.7));
 float lamp=smoothstep(.62,.8,noise(q*46.))+smoothstep(.7,.85,noise(q*23.+5.))*.6;
 o0=vec4(sqrt(clamp(alb,0.,1.)),clamp(h,0.,1.));
 o1=vec4(cloud,glow,fbm(q*4.5+19.),town*(lamp*.6+.02));
}`;

const PLANET_FS = HEAD + NOISE + LIGHTS + `
in vec2 vP; out vec4 o;
uniform vec4 uQuad;          // x, y, half size, radius
uniform sampler2D uMap0, uMap1; uniform vec3 uFire;
uniform float uTick, uKind, uSeed, uDamage, uStrength, uPx, uWipe;
uniform vec3 uOwner, uOld; uniform float uSide, uOldSide; uniform vec2 uFrom; uniform vec3 uScars[6];

vec3 spin(vec3 n){
 float tl=.42; n.xy=mat2(cos(tl),-sin(tl),sin(tl),cos(tl))*n.xy;
 n.yz=mat2(cos(.35),-sin(.35),sin(.35),cos(.35))*n.yz;
 float a=uTick*.0022+uSeed; n.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*n.xz;
 return n;
}
vec2 mapUv(vec3 q){return vec2(atan(q.z,q.x)/6.2831853+.5, asin(clamp(q.y,-1.,1.))/3.14159265+.5);}

vec4 rings(vec2 p, float R){
 // the giant's rings, a flat disc seen at a slant
 float a=-.32; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p; q.y/=.27;
 float d=length(q)/R;
 if(d<1.28||d>1.95) return vec4(0);
 float n=noise(vec3(d*38.,1.,1.))*.6+noise(vec3(d*11.,3.,1.))*.6;
 float al=smoothstep(1.28,1.36,d)*smoothstep(1.95,1.83,d)*(.12+.6*n*n)*(1.-.8*smoothstep(.02,0.,abs(d-1.62)-.02));
 vec3 c=mix(vec3(.75,.55,.38),vec3(.9,.82,.7),n)*.7;
 // shadow of the planet on the ring
 vec3 wp=vec3(p,q.y*R*0.0);
 float b=dot(p,SUN.xy); float off=length(p-SUN.xy*b/dot(SUN.xy,SUN.xy));
 if(b<0.&&off<R) c*=.25;
 return vec4(c*al,al*.85);
}

void main(){
 float R=uQuad.w; vec2 p=vP; float r=length(p)/R; float d=(r-1.)*R;
 vec3 col=vec3(0); float al=0.;
 vec3 wp0=vec3(uQuad.xy+p,0.);
 // wipe of the new owner across the world
 vec2 nq=p/R;
 float front=uWipe*2.6-length(nq-uFrom)+ (noise(vec3(nq*5.,uSeed))-.5)*.35;
 vec3 own=front>0.?uOwner:uOld; float side=front>0.?uSide:uOldSide;
 if(r<1.+uPx/R){
  vec3 n=vec3(p/R,sqrt(max(0.,1.-r*r)));
  vec3 q=spin(n); vec2 uv=mapUv(q);
  float lod=max(0.,log2(163.*uPx/R));
  vec4 m0=textureLod(uMap0,uv,lod), m1=textureLod(uMap1,uv,lod);
  vec3 alb=m0.rgb*m0.rgb; float h=m0.a;
  float spec=uKind<.5?(1.-smoothstep(.5,.52,h))*.9:uKind>2.5&&uKind<3.5?.5:0.;
  vec3 glow=uFire*m1.g*(.75+.25*sin(uTick*.05+h*30.));
  vec3 nn=n;
  if(uKind!=2.&&uDamage>-1.){
   vec3 e=vec3(.03,0,0);
   float hx=textureLod(uMap0,mapUv(spin(normalize(n+e.xyy))),lod).a, hy=textureLod(uMap0,mapUv(spin(normalize(n+e.yxy))),lod).a;
   nn=normalize(n-vec3(hx-h,hy-h,0.)*3.2);
  }
  float sun=dot(nn,SUN);
  float day=smoothstep(-.12,.35,dot(n,SUN));
  col=alb*(max(0.,sun)*vec3(2.45,2.15,1.85)*day+vec3(.07,.09,.15));
  col+=vec3(1.,.85,.6)*spec*pow(max(0.,dot(reflect(-SUN,nn),vec3(0,0,1))),24.)*day;
  // clouds
  if(uKind<.5||uKind>4.5){
   float cl=textureLod(uMap1,uv+vec2(uTick*.00006,0),lod).r;
   col=mix(col,vec3(.9,.93,1.)*(max(0.,dot(n,SUN))*1.3+.04),cl*.75);
  }
  col+=glow;
  if(side>.5&&side<1.5) col=mix(col,vec3(dot(col,vec3(.3,.55,.15)))*vec3(.55,.85,1.45),.45);
  // the owner's cities on the night side
  if(side>.5){
   col+=mix(own,vec3(1.),.3)*m1.a*5.*(1.-day)*smoothstep(.15,.5,n.z);
  }
  // bombardment scars and burning
  float burn=0.;
  if(uDamage>0.){
   float b=m1.b;
   float hot=smoothstep(.72-uDamage*.28,.80-uDamage*.28,b);
   col=mix(col,vec3(.015,.008,.006),smoothstep(.66-uDamage*.3,.76-uDamage*.3,b)*.85);
   col+=mix(vec3(3.2,.8,.12),uFire*1.2,.8)*hot*(.6+.4*noise(q*20.+uTick*.08));
   // about to fall: the crust splits with light
   float near=smoothstep(.6,1.,uDamage);
   float split=1.-smoothstep(0.,.02+.04*near,abs(fbm(q*2.6+7.)-.5));
   col+=vec3(4.,2.2,.9)*split*near*(.7+.3*sin(uTick*.3+q.x*9.));
  }
  for(int i=0;i<6;i++){ vec3 s=uScars[i]; if(s.z<=0.) continue;
   float dd=length(p/R-s.xy)*R; col+=vec3(2.6,.9,.2)*s.z*exp(-dd*dd/14.);
  }
  // atmosphere over the disc
  vec3 air=uKind<.5?vec3(.25,.55,1.):uKind<1.5?vec3(1.,.35,.12):uKind<2.5?vec3(.95,.7,.45):uKind<3.5?vec3(.5,.8,1.):uKind<4.5?vec3(.5,.45,.5):vec3(.3,.9,.7);
  float fres=pow(1.-n.z,2.6);
  col=mix(col,air*(.15+day*1.1),fres*.75);
  col+=own*pow(1.-n.z,3.)*(side>.5?.75:.15);
  col+=mix(air,vec3(1),.5)*pow(1.-n.z,3.)*max(0.,dot(n,SUN)+.25)*1.3;
  col+=alb*lightsAt(wp0+vec3(0,0,n.z*R),n)*.7;
  // the taking: a burning front
  if(uWipe<1.) col+=mix(uOwner,vec3(1),.5)*exp(-abs(front)*9.)*3.5*(1.-uWipe*.6);
  al=clamp((R-length(p))/uPx+.5,0.,1.); col*=al;
 }
 if(r>.97){
  // halo of air
  float sunside=clamp(dot(normalize(p),normalize(SUN.xy))*.6+.55,0.,1.);
  vec3 air=uKind<.5?vec3(.25,.55,1.):uKind<1.5?vec3(1.,.35,.12):uKind<2.5?vec3(.95,.7,.45):uKind<3.5?vec3(.5,.8,1.):uKind<4.5?vec3(.45,.4,.5):vec3(.3,.9,.7);
  vec3 c=mix(air,own,side>.5?.55:0.);
  col+=c*(exp(-max(d,0.)/(R*.09))*(.12+sunside*sunside*1.15)+exp(-max(d,0.)/(R*.3))*.12)*(1.-al);
  col+=own*exp(-max(d,0.)/(R*.3))*(side>.5?.1:0.)*(1.-al);
 }
 if(uKind>1.5&&uKind<2.5){
  vec4 rg=rings(p,R);
  float a=-.32; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  if(q.y>0.||r>1.){ col=col*(1.-rg.a)+rg.rgb; al=al+rg.a*(1.-al); }
  // shadow of the rings on the world
 }
 // the owner's mark around it: blue a smooth double line, red a toothed one
 {
  float thin=clamp(uPx*1.7,.45,1.);
  float rr=(length(p)-(R+6.))/thin;
  float ang=atan(p.y,p.x);
  float turn=fract(ang/6.28318+.25);
  float filled=turn<=uStrength+.001?1.:.22;
  float m=0.;
  if(side>.5&&side<1.5){
   m=smoothstep(uPx,-uPx*.2,abs(rr)-1.1)+.55*smoothstep(uPx,-uPx*.2,abs(rr-3.8)-.45)+.2*exp(-abs(rr)/2.2);
  }else if(side>1.5){
   float n=floor(R*.42);
   float t=abs(fract(turn*n)-.5)*2.; 
   float edge=rr-(1.-t)*4./thin;
   m=smoothstep(uPx,-uPx*.2,abs(edge)-.8)*.9+.22*exp(-abs(edge)/2.2);
  }else{
   float dash=smoothstep(.35,.45,abs(fract(turn*R*.5)-.5));
   m=smoothstep(uPx,-uPx*.2,abs(rr)-.8)*dash*.8;
  }
  vec3 mc=own*(side>.5?1.35:.7);
  float ma=clamp(m,0.,1.)*filled;
  col=col*(1.-ma*.85)+mc*ma; al=al+ma*(1.-al)*.85;
 }
 o=vec4(col,al);
}`;

const SHIP_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in float aMat; layout(location=3) in vec2 aOut;
layout(location=4) in vec4 iA; // x, y, heading, bank
layout(location=5) in vec4 iB; // side, depth, hit flash, scale
uniform vec4 uView; uniform float uEdge, uPx;
out vec3 vN, vW, vL; flat out float vMat, vSide, vCut; out float vHit;
void main(){
 float cb=cos(iA.w), sb=sin(iA.w), c=cos(iA.z), s=sin(iA.z);
 float cut=floor(iB.x/4.); vec3 p=aPos*iB.w, n=aNor;
 if(cut>.5) p.x-=(cut<1.5?5.:-6.)*iB.w; // a broken half turns about its own middle
 p.yz=vec2(p.y*cb-p.z*sb, p.y*sb+p.z*cb); n.yz=vec2(n.y*cb-n.z*sb, n.y*sb+n.z*cb);
 vec2 out2=aOut*uEdge*clamp(uPx*1.15,.3,.95);
 p.xy+=out2;
 vec3 w=vec3(c*p.x-s*p.y, s*p.x+c*p.y, p.z);
 vN=vec3(c*n.x-s*n.y, s*n.x+c*n.y, n.z);
 w.xy+=iA.xy; vW=w; vL=aPos; vMat=aMat; vSide=mod(iB.x,4.); vCut=cut; vHit=iB.z;
 vec2 u=(w.xy-uView.xy)/uView.zw;
 float depth=iB.y + (uEdge>0.?-7.:p.z);
 gl_Position=vec4(u.x*2.-1.,1.-u.y*2.,-depth/2000.,1);
}`;

const SHIP_FS = HEAD + LIGHTS + `
in vec3 vN, vW, vL; flat in float vMat, vSide, vCut; in float vHit; out vec4 o;
uniform float uEdge, uTick;
float line(float x, float w){float f=fwidth(x);return 1.-smoothstep(w,w+f*1.2,abs(x));}
void main(){
 int side=int(vSide+.5), m=int(vMat+.5);
 vec3 teamA=side==0?vec3(.02,.36,1.0):side==1?vec3(1.,.20,.01):vec3(.30,.33,.40);
 vec3 glowC=side==0?vec3(.25,.85,1.):side==1?vec3(1.,.50,.08):vec3(.7,.75,.85);
 float torn=0.;
 if(vCut>.5){
  float x=vL.x+sin(vL.y*2.3)*.9+sin(vL.y*5.1+1.)*.45-.5;
  if(vCut<1.5? x<0. : x>0.) discard;
  torn=1.-smoothstep(0.,2.6,abs(x));
 }
 if(uEdge>0.){o=vec4(.003,.005,.012,1);return;}
 vec3 n=normalize(vN);
 vec3 base; float spec=.5, gloss=28.; vec3 emit=vec3(0);
 if(m==0){base=side==0?vec3(.92,.90,.86):side==1?vec3(.62,.035,.03):vec3(.45,.47,.52);}
 else if(m==1){base=teamA;}
 else if(m==2){base=side==0?vec3(.09,.13,.24):side==1?vec3(.075,.045,.06):vec3(.12,.13,.16);spec=.35;}
 else if(m==3){base=vec3(.02);emit=glowC*(1.1+.5*n.z);spec=1.2;gloss=60.;}
 else if(m==4){base=vec3(.05);emit=glowC*(1.9+.35*sin(uTick*.15+vW.x));}
 else if(m==5){base=vec3(.05);emit=glowC*3.2;}
 else {base=side==0?vec3(.80,.90,1.):side==1?vec3(1.,.68,.22):vec3(.6,.62,.68);spec=1.;gloss=40.;}
 if(m<3){
  // plating seams and small ports
  float seam=max(line(fract(vL.x/3.7+.18)-.5,.035),line(abs(vL.y)-2.75,.07)*step(vL.x,3.));
  base*=1.-.38*seam;
  float cell=fract(sin(dot(floor(vec2(vL.x*1.3,vL.y*1.6)),vec2(12.9,78.2)))*43758.5);
  base*=.86+.28*cell;
  if(m==0&&cell>.93) emit+=vec3(1.,.82,.5)*.7;
 }
 float dif=max(0.,dot(n,SUN));
 vec3 h=normalize(SUN+vec3(0,0,1));
 vec3 amb=mix(vec3(.10,.07,.16),vec3(.16,.26,.42),n.z*.5+.5);
 float low=clamp(.55+vL.z*.18,0.,1.);
 vec3 col=base*(dif*vec3(1.85,1.66,1.42)+amb*1.6)*low;
 col+=vec3(1.,.9,.75)*spec*pow(max(0.,dot(n,h)),gloss)*.8;
 float rim=pow(1.-clamp(n.z,0.,1.),2.);
 col+=teamA*rim*.35+vec3(.15,.3,.6)*rim*max(0.,dot(n.xy,vec2(.6,.7)))*.8;
 col+=base*lightsAt(vW,n)*1.3;
 if(vCut>.5){ // wreck: charring, with the break still burning
  col=col*(.35+.45*vHit)+(m>=3&&m<=5?vec3(0):emit*.3);
  vec3 hot=side==0?vec3(.4,1.3,3.):vec3(3.,1.,.15);
  col+=hot*torn*(.25+1.4*vHit);
 }else col+=emit+vec3(2.5,2.2,1.8)*vHit*.6;
 o=vec4(col,1);
}`;

const TRAIL_VS = HEAD + `
layout(location=0) in vec2 aPos; layout(location=1) in vec4 aCol; layout(location=2) in float aV;
uniform vec4 uView; out vec4 vC; out float vV;
void main(){vec2 u=(aPos-uView.xy)/uView.zw;vC=aCol;vV=aV;gl_Position=vec4(u.x*2.-1.,1.-u.y*2.,0,1);}`;
const TRAIL_FS = HEAD + `
in vec4 vC; in float vV; out vec4 o;
void main(){float k=max(0.,1.-vV*vV);float core=pow(k,4.);o=vec4((vC.rgb*k+vec3(core*.5))*vC.a,0.);}`;

const FX_VS = HEAD + `
layout(location=0) in vec4 iA; // x, y, half length, half width
layout(location=1) in vec4 iB; // angle, type, age 0..1, seed
layout(location=2) in vec4 iC; // colour, strength
uniform vec4 uView; out vec2 vP; flat out vec4 vB, vC; flat out vec2 vH;
void main(){
 vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
 vP=c; vB=iB; vC=iC; vH=iA.zw;
 float cs=cos(iB.x), sn=sin(iB.x); vec2 q=c*iA.zw;
 vec2 w=iA.xy+vec2(cs*q.x-sn*q.y, sn*q.x+cs*q.y);
 vec2 u=(w-uView.xy)/uView.zw;
 gl_Position=vec4(u.x*2.-1.,1.-u.y*2.,0,1);
}`;

const FX_FS = HEAD + NOISE + `
in vec2 vP; flat in vec4 vB, vC; flat in vec2 vH; out vec4 o;
uniform float uPx;
void main(){
 int type=int(vB.y+.5); float t=vB.z, seed=vB.w; vec2 p=vP; float r=length(p);
 vec3 C=vC.rgb; float S=vC.a; vec4 res=vec4(0);
 if(type==0){ // glow
  float k=max(0.,1.-r); res=vec4(C*(k*k*k*1.3+exp(-r*r*22.))*S,0);
 }else if(type==1){ // fireball
  float n=fbm(vec3(p*3.+seed*17.,t*2.2+seed));
  float n2=noise(vec3(p*7.+seed,t*5.));
  float body=smoothstep(.95,.35,r+(.55-n)*1.25);
  float heat=clamp((1.-t*1.35)+(n-.5)*1.3-r*.45+(n2-.5)*.4,0.,1.);
  vec3 c=mix(vec3(.075,.035,.035),vec3(.8,.19,.025),smoothstep(.02,.34,heat));
  float vein=abs(noise(vec3(p*5.5+seed*3.,t*4.))-.5);
  heat=clamp(heat+(.12-vein)*1.1*heat,0.,1.);
  c=mix(c,vec3(2.1,.75,.08),smoothstep(.3,.66,heat));
  c=mix(c,vec3(3.2,2.5,1.5),smoothstep(.72,1.,heat));
  if(C.b>C.r){ // blue drives burn cold
    c=mix(vec3(.03,.035,.09),vec3(.03,.22,.95),smoothstep(.02,.34,heat));
    c=mix(c,vec3(.2,1.1,2.2),smoothstep(.3,.66,heat));
    c=mix(c,vec3(2.2,2.8,3.3),smoothstep(.72,1.,heat));
  }
  float a=body*(1.-smoothstep(.55,1.,t));
  res=vec4(c*a,a*(1.-heat*.75));
 }else if(type==2){ // smoke
  float n=fbm(vec3(p*2.6+seed*31.,t*1.3));
  float a=smoothstep(.95,.2,r+(.55-n)*1.5)*S*(1.-t)*smoothstep(0.,.15,t);
  vec3 c=mix(vec3(.02,.018,.028),C*.22,smoothstep(.45,.75,n+(-p.x-p.y)*.15));
  res=vec4(c*a,a*.85);
 }else if(type==3){ // spark
  float x=p.x*.5+.5;
  float k=max(0.,1.-abs(p.y))*smoothstep(0.,.9,x)*smoothstep(1.,.85,x);
  res=vec4((C*k+vec3(1)*pow(k,4.))*S,0);
 }else if(type==4){ // shock ring
  float w=max(uPx*1.1/vH.x, .06*(1.-t)+.01);
  float n=noise(vec3(atan(p.y,p.x)*4.+seed*9.,seed,t*3.));
  float k=exp(-pow((r-.9)/w,2.))+.07*smoothstep(.55,.9,r)*step(r,.9);
  res=vec4(C*k*S*(.65+.7*n)*(1.-t)*(1.-t),0);
 }else if(type==5){ // hull fragment
  float j=noise(vec3(p*2.4+seed*50.,1.));
  float e=max(max(p.x*.9+p.y*.5+j*.5-.2, -p.x*.7+p.y*1.3), -p.y*1.1-p.x*.1+j*.6-.3);
  float a=smoothstep(.62,.62-2.*uPx/vH.x,e);
  float lit=.12+.5*max(0.,sin(vB.x*1.0+seed*6.+t*14.));
  vec3 c=C*lit*(.6+.8*j)+vec3(2.6,.8,.12)*(1.-smoothstep(0.,.45,t))*smoothstep(.3,.62,e);
  float f=a*(1.-smoothstep(.7,1.,t));
  res=vec4(c*f,f);
 }else if(type==6){ // drive flame, x from tail (-1) to nozzle (1)
  float x=p.x*.5+.5;
  float w=x*.75+.25;
  float k=max(0.,1.-abs(p.y)/w)*pow(x,1.6)*smoothstep(1.,.9,x);
  float fl=.75+.45*noise(vec3(p.x*7.+seed*40.,p.y*2.,seed*9.));
  res=vec4((C*k*1.7+vec3(1)*pow(k,3.)*1.6)*S*fl,0);
 }else if(type==7){ // beam
  float x=p.x*.5+.5;
  float n=noise(vec3(p.x*vH.x*.35-t*40.,seed*13.,1.));
  float k=exp(-p.y*p.y*9.)*.7+exp(-p.y*p.y*70.);
  float ends=smoothstep(0.,.12,x)*smoothstep(1.,.92,x);
  res=vec4((C*k*(.6+.8*n)+vec3(1)*exp(-p.y*p.y*80.))*ends*S,0);
 }else if(type==9){ // a world's shock: a torn front of plasma with a trail behind
  float a=atan(p.y,p.x); vec2 d=vec2(cos(a),sin(a));
  float n=fbm(vec3(d*5.+seed*9.,t*3.)), s=noise(vec3(d*26.+seed*3.,r*5.-t*6.));
  float front=.9+(n-.5)*.09;
  float x=r-front;
  float edge=exp(-pow(x/max(.012,uPx/vH.x),2.))*.8;
  float tail=x<0.?exp(x*(11.+10.*t))*pow(s,2.)*2.6*smoothstep(.45,.75,n+.1):exp(-x*70.)*.35;
  float fade=(1.-t)*(1.-t);
  res=vec4((C*(edge*(.4+1.2*n)+tail)+vec3(1.,.8,.6)*edge*edge*(1.-t))*S*fade,0);
 }else{ // shield dome, hex cells
  vec2 h=p*vH.x/7.; h.x*=1.1547; h.y+=mod(floor(h.x),2.)*.5; h=abs(fract(h)-.5);
  float hex=smoothstep(.43,.5,max(h.x*.866+h.y*.5,h.y));
  float rim=exp(-pow((r-.95)/.035,2.));
  float in_=step(r,.96);
  float sweep=.5+.5*sin(r*7.-t*60.);
  res=vec4(C*(rim*1.6+in_*(hex*.55*r*r*r*(.5+sweep)+.12*r*r*r*r))*S,0);
 }
 o=res;
}`;

const DOWN_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uTexel; uniform float uCut;
void main(){
 vec3 c=texture(uT,vUv+uTexel*vec2(-1,-1)).rgb+texture(uT,vUv+uTexel*vec2(1,-1)).rgb
  +texture(uT,vUv+uTexel*vec2(-1,1)).rgb+texture(uT,vUv+uTexel*vec2(1,1)).rgb; c*=.25;
 if(uCut>0.){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-uCut)/max(l,.001);c=min(c,vec3(6));}
 o=vec4(c,1);
}`;
const UP_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uTexel; uniform float uK;
void main(){
 vec3 c=texture(uT,vUv).rgb*4.;
 c+=(texture(uT,vUv+vec2(uTexel.x,0)).rgb+texture(uT,vUv-vec2(uTexel.x,0)).rgb+texture(uT,vUv+vec2(0,uTexel.y)).rgb+texture(uT,vUv-vec2(0,uTexel.y)).rgb)*2.;
 c+=texture(uT,vUv+uTexel).rgb+texture(uT,vUv-uTexel).rgb+texture(uT,vUv+vec2(uTexel.x,-uTexel.y)).rgb+texture(uT,vUv+vec2(-uTexel.x,uTexel.y)).rgb;
 o=vec4(c/16.*uK,1);
}`;

const FINAL_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uT, uB; uniform vec4 uView; uniform vec4 uWave[8]; uniform float uFlash;
void main(){
 vec2 m=uView.xy+vec2(vUv.x,1.-vUv.y)*uView.zw;
 vec2 off=vec2(0);
 for(int i=0;i<8;i++){
  vec4 w=uWave[i]; if(w.w<=0.) continue;
  vec2 d=m-w.xy; float l=length(d); float k=exp(-pow((l-w.z)/(8.+w.z*.08),2.));
  off+=d/max(l,.01)*k*w.w;
 }
 vec2 uv=vUv-off*vec2(1,-1)/uView.zw;
 vec2 ca=(uv-.5)*dot(uv-.5,uv-.5)*.0015+off*vec2(1,-1)/uView.zw*.1;
 vec3 c=vec3(texture(uT,uv+ca).r,texture(uT,uv).g,texture(uT,uv-ca).b);
 c+=texture(uB,uv).rgb*.5;
 c+=uFlash*vec3(.5,.42,.35);
 // filmic curve that keeps colour
 float l=max(c.r,max(c.g,c.b));
 float nl=l<.7?l:.7+.3*(1.-exp(-(l-.7)/.3*.8));
 vec3 hue=c*(nl/max(l,.0001));
 c=mix(hue,vec3(nl),smoothstep(1.6,6.,l));
 vec2 v=vUv-.5; c*=1.-dot(v,v)*.42;
 c=pow(max(c,0.),vec3(.92));
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
 o=vec4(c,1);
}`;

const UI_VS = HEAD + `
layout(location=0) in vec4 iA; // centre x, y, half width, half height (map pixels)
layout(location=1) in vec4 iB; // shape, value, -, -
layout(location=2) in vec4 iC;
uniform vec4 uView; out vec2 vP; flat out vec4 vB, vC; flat out vec2 vH;
void main(){
 vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
 vB=iB; vC=iC; vH=iA.zw; vP=c*(iA.zw+(int(iB.x+.5)<3?vec2(6):vec2(0)));
 vec2 u=(iA.xy+vP-uView.xy)/uView.zw;
 gl_Position=vec4(u.x*2.-1.,1.-u.y*2.,0,1);
}`;
const UI_FS = HEAD + `
in vec2 vP; flat in vec4 vB, vC; flat in vec2 vH; out vec4 o; uniform float uPx; uniform sampler2D uT;
void main(){
 int k=int(vB.x+.5); vec2 p=vP;
 if(k==3){ // a digit
  vec2 uv=p/vH*.5+.5; uv.x=(uv.x+vB.y)/10.;
  vec4 s=texture(uT,uv);
  o=vec4(vC.rgb*s.g*s.a, s.a)*vC.a; return;
 }
 float s=vH.y/22.; vec2 h=vH-2.*s; float d;
 if(k==0){ vec2 q=abs(p)-h+h.y; d=length(max(q,0.))+min(max(q.x,q.y),0.)-h.y; }          // blue: round ends
 else if(k==1){ vec2 q=abs(p); d=max(q.y-h.y, (q.x-h.x)*.83+q.y*.56); }                   // red: pointed ends
 else if(k==2){ vec2 q=abs(p)-h+3.; d=length(max(q,0.))+min(max(q.x,q.y),0.)-3.; }        // no one: square
 else { // plain filled bar
  vec2 q=abs(p)-vH; float a=clamp(.5-max(q.x,q.y)/uPx,0.,1.); o=vec4(vC.rgb,1)*a*vC.a; return; }
 float body=clamp(.5-d/uPx,0.,1.);
 float edge=clamp(.5-(abs(d+.2*s)-1.7*s)/uPx,0.,1.);
 float halo=exp(-max(d,0.)/2.5)*.55*smoothstep(8.*s,3.*s,d)*(1.-body);
 vec3 fill=vC.rgb*.14+vec3(.004,.006,.015);
 vec3 col=fill*body*.8; float a=body*.8+halo;
 col=col*(1.-edge)+vC.rgb*edge; a=a*(1.-edge)+edge;
 o=vec4(col,a)*vC.a;
}`;

export const SOURCES = {
  sky: [FULL_VS, SKY_FS], copy: [FULL_VS, COPY_FS], planet: [QUAD_VS, PLANET_FS], ship: [SHIP_VS, SHIP_FS],
  trail: [TRAIL_VS, TRAIL_FS], fx: [FX_VS, FX_FS], down: [FULL_VS, DOWN_FS], up: [FULL_VS, UP_FS],
  final: [FULL_VS, FINAL_FS], bake: [FULL_VS, BAKE_FS], ui: [UI_VS, UI_FS],
};
