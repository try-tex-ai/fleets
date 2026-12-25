// The worlds: planets and how one changes hands, the sky, the sun and the
// huge planet below, the camera, and the map behind the start and the end.
// Everything about them is in this file: see index.js for what it is given
// and when it draws.
//
// The match hangs above the night side of a vast planet, and its sun is
// rising over the horizon, straight under the prize in the middle.
// Everything is lit from there, and by the battle's own fire. Colours are
// light, not paint: they add up, and only the last pass (finish.js) turns
// them into what a screen can show.
//
// Whose a planet is and how many ships it has is said by marks.js, on top.
//
// Two things are drawn once, before the first tap, and only looked up after:
// the sky, larger than the screen (SKY_FS), so that a camera that moves costs
// what one that stands still does; and the ground of each kind of world, as a
// map of it laid flat (GROUND_FS), so that a planet can have more relief,
// weather and lights than a phone could work out for every frame.

import { TAU, WHO, FIRE, hash, clamp, ease, NOISE, SUNP, FULL_VS, PLACE } from './shared.js';

// What each planet of the map is made of: 0 seas, 1 black crust over fire,
// 2 a banded storm world, 3 ice, 4 dunes, 5 cratered rock.
const KIND = [0, 3, 4, 5, 1, 3, 4, 5, 2];

// --- the sky ---

// The space behind it all, the whole map of it. Alpha is how much dust there
// is for the battle to light up. It is kept in bytes: PACK makes room for the
// sun and for the dark in them, and a grain hides the steps.
const PACK = `vec3 pack(vec3 c){ c=max(c,0.); return pow(c/(1.+c),vec3(.4)); }
vec3 unpack(vec3 e){ e=min(e*e*sqrt(e),vec3(.985)); return e/(1.-e); }\n`;
const SKY_FS = `in vec2 uv; out vec4 o; uniform vec4 view; uniform float dot1; ${NOISE}${SUNP}${PACK}
const vec2 C=vec2(640.,2130.); const float R=1640.;
vec3 stars(vec2 p,float cell,float rare,float big){
  vec2 g=p/cell,i=floor(g); vec3 s=vec3(0.);
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 c=i+vec2(x,y); float h=h21(c+cell); if(h>rare)continue;
    vec2 q=(c+vec2(h21(c+3.7),h21(c+9.1)))*cell-p; float m=pow(h21(c+5.5),5.);
    float w=max(big*(.35+m*.7),dot1*.62); float d=dot(q,q)/(w*w);
    vec3 t=mix(vec3(1.,.66,.42),vec3(.55,.75,1.),h21(c+1.3));
    s+=t*(exp(-d)*(.15+2.6*m)+m*m*.05/(1.+d*.25))*min(1.,big*big*.6/(w*w)+.25); }
  return s; }
void main(){
  vec2 p=view.xy+vec2(uv.x,1.-uv.y)*vec2(view.z,view.w);
  vec2 q=p/360.; vec2 fs=p-SUN; float ds=length(fs); float sunward=exp(-ds/260.);
  // Clouds of dust: cold on the blue side, ember on the red one.
  vec2 w=vec2(fbm(q*1.1+3.),fbm(q*1.1+11.));
  float a=fbm(q*1.5+w*2.2), b=fbm(q*2.6-w*2.8+5.);
  float veil=smoothstep(.36,.86,a), lane=smoothstep(.42,.74,b);
  float fine=fbm(q*7.+w*5.);
  float dust=veil*(.45+.9*fine)*(1.-.65*lane);
  float side=smoothstep(-.75,.75,(p.x-640.)/640.+(w.x-.5)*1.3);
  vec3 cold=mix(vec3(.010,.050,.105),vec3(.030,.155,.225),fine), warm=mix(vec3(.085,.016,.032),vec3(.26,.060,.045),fine);
  vec3 tint=mix(cold,warm,side)+vec3(.026,.018,.085)*(1.-abs(side*2.-1.));
  vec3 col=vec3(.0022,.0034,.0075)+tint*dust*dust*.95;
  // Edges of the clouds that face the sun.
  float toward=fbm((p-normalize(fs)*26.)/360.*1.5+w*2.2);
  col+=vec3(1.,.55,.26)*clamp((a-toward)*2.4,0.,1.)*veil*(.012+.26*exp(-ds/170.));
  float clear=1.-dust*.75;
  col+=(stars(p,17.,.22,.42)+stars(p+400.,46.,.35,.72)+stars(p+90.,170.,.3,1.15))*clear;
  // The great ring, edge on to the light: fine arcs that cross the sky.
  vec2 rq=(p-vec2(640.,2130.))*mat2(.9925,.1219,-.1219,.9925); float rr=length(rq*vec2(.62,1.));
  float band=smoothstep(1770.,1800.,rr)*smoothstep(2010.,1960.,rr)*(1.-.92*smoothstep(8.,0.,abs(rr-1886.)-3.));
  float groove=.35+.65*vn(vec2(rr*.32,1.))*vn(vec2(rr*.09,4.))*2.2+.22*vn(vec2(rr*1.7,9.));
  float grit=.8+.4*vn(p*1.3);
  vec3 ringc=mix(mix(vec3(.08,.20,.30),vec3(.29,.09,.09),side),vec3(.10,.13,.24),1.-abs(side*2.-1.))+vec3(.36,.22,.12)*exp(-ds/110.)*.6;
  float ring=band*groove*grit;
  col=mix(col,col*.35,band*.45)+ringc*ring*.085;
  dust=max(dust*.8,ring*.55);
  // Rocks and ice that tumble in it, each with a side to the sun.
  if(band>.02) for(int k=0;k<2;k++){ float cs=k==0?11.:31.; vec2 gi=floor(p/cs); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 c=gi+vec2(x,y); float e=h21(c+float(k)*50.);
    if(e>band*(k==0?.34:.30)*(.35+groove*.6)) continue; vec2 o1=(c+.2+.6*vec2(h21(c+2.7),h21(c+8.1)))*cs; float s=(k==0?.45:1.)+(k==0?.8:2.3)*pow(h21(c+6.6),3.);
    vec2 v=(p-o1)*mat2(1.,.3,-.2,1.25); float an=atan(v.y,v.x); float rr2=length(v)/(s*(.8+.35*vn(vec2(an*1.6+e*90.,e*40.)))); float a1=smoothstep(1.,1.-min(.9,dot1*1.6/s),rr2);
    if(a1<=0.) continue; vec3 n=normalize(vec3(v/s,.75)); n+=(vec3(vn(p*1.7+3.),vn(p*1.7+9.),.5)-.5)*.9; float l1=clamp(dot(normalize(n),normalize(vec3(-normalize(fs),.25))),0.,1.);
    col=mix(col,vec3(.010,.011,.015)+(ringc*1.1+.05)*l1*(.5+1.1*exp(-ds/330.)),a1*.92); dust=mix(dust,.9,a1); } }
  // The giant below: night, storms, and a burning edge of air.
  vec2 g=p-C; float r=length(g); float up=r-R;
  float near=exp(-abs(fs.x)/360.), nearer=exp(-abs(fs.x)/110.);
  if(up<0.){
    vec3 n=vec3(g/R,sqrt(max(0.,1.-r*r/(R*R))));
    vec2 m=vec2(atan(n.x,n.z)*9.,n.y*9.+n.z*5.5);
    float curl=fbm(m*vec2(1.3,3.)+w*1.4), storm=fbm(vec2(m.x*1.1+curl*1.6,m.y*8.+curl*2.6));
    float wisps=fbm(vec2(m.x*5.+storm*3.,m.y*22.+curl*6.));
    float depth=-up;
    float lit=exp(-depth/mix(20.,64.,near))*(.10+1.05*near)+exp(-depth/200.)*.045*(.4+near);
    vec3 land=mix(vec3(.13,.17,.25),vec3(.95,.62,.38),smoothstep(.3,.7,storm))*(.35+1.1*wisps);
    col=vec3(.0035,.005,.010)+land*(lit*.8+.012);
    col+=mix(vec3(.02,.12,.24),vec3(.24,.05,.05),smoothstep(300.,980.,p.x))*(.05*exp(-depth/90.)+.018)*(storm+wisps*.7);
    dust=.10+.25*storm*wisps;
  }
  vec3 air=mix(mix(vec3(.10,.42,.95),vec3(.95,.24,.16),smoothstep(260.,1020.,p.x)),vec3(1.,.66,.34),near);
  col+=air*(exp(-max(up,0.)/5.)*step(0.,up)+exp(min(up,0.)/3.5)*step(up,0.))*(.16+1.5*near);
  col+=air*exp(-max(up,0.)/34.)*step(0.,up)*(.05+.30*near);
  // The sun, half risen. Rays go up through the dust.
  float ang=atan(fs.x,-fs.y); float above=smoothstep(-3.,2.,up);
  float rays=pow(vn(vec2(ang*9.,2.)),2.)*.8+pow(vn(vec2(ang*31.,7.)),3.)*.7;
  float disc=smoothstep(12.,10.5,length(p-vec2(640.,492.)));
  vec3 dusk=mix(vec3(1.,.60,.27),vec3(.42,.26,.72),smoothstep(50.,210.,ds));
  col+=above*(dusk*rays*exp(-ds/85.)*.17+vec3(1.,.60,.27)*.30*exp(-ds/34.)+dusk*.026*exp(-ds/150.));
  col+=above*disc*vec3(16.,11.5,7.);
  col+=vec3(1.,.68,.38)*nearer*exp(-abs(up)/2.2)*2.2;
  o=vec4(pack(col)+(h21(gl_FragCoord.xy)-.5)/255.,clamp(dust,0.,1.)); }`;

// The sky each frame: what was drawn once, a slow haze, and the battle's light
// in it. far: the part of the map it shows, from: the part the picture holds.
// veil: x, y, radius (0: the whole screen) and strength of a place to cover.
const BACK_FS = `in vec2 uv; out vec4 o; uniform sampler2D sky,light,tile; uniform vec4 far,from,veil; uniform float t,bolts; ${NOISE}${PACK}
void main(){ float cover=1.; if(veil.z>0.){ cover=veil.w*smoothstep(1.,.76,length((uv-veil.xy)*vec2(1.7778,1.))/veil.z); if(cover<=0.) discard; }
  vec2 p=far.xy+vec2(uv.x,1.-uv.y)*far.zw, at0=(p-from.xy)/from.zw;
  vec4 s=texture(sky,vec2(at0.x,1.-at0.y)); s.rgb=unpack(s.rgb); vec3 l=texture(light,uv).rgb;
  float a=texture(tile,p/430.+vec2(t*.00006,-t*.00003)).b, b=texture(tile,p/170.+vec2(-t*.00011,t*.00005)).r;
  float haze=smoothstep(.35,.8,a)*(.4+b);
  l=l/(1.+l*.22);
  vec3 bolt=vec3(0.); if(p.y>500.) for(int i=0;i<3;i++){ float u=t/97.+float(i)*.37+9., n=floor(u), f=fract(u); vec2 at=vec2(h21(vec2(n,float(i)))*1280.,585.+130.*h21(vec2(n,float(i)+4.)));
    vec2 d=(p-at)/vec2(95.,34.); bolt+=vec3(.40,.60,1.)*exp(-dot(d,d))*exp(-f*9.)*(.5+.5*sin(f*95.))*step(.35,h21(vec2(n,float(i)+8.))); }
  l+=bolt*22.*bolts*s.a*smoothstep(520.,600.,p.y);
  o=vec4(s.rgb*(.82+.36*haze)+l*(.010+s.a*.20+haze*.10),1.)*cover; }`;

// --- the planets ---

// The ground of the six kinds of world, laid flat, one above the other: across
// is once round, up is pole to pole. It is drawn once.
// It takes two passes, so that a slope is read and not worked out again:
// first the height and what shaped it (HEIGHT_FS), then
// o: what it is made of (its root), and how its own lights shine
// (No integer %: it stops the software renderer that the checks use.)
// o2: how it slopes to the east and to the pole, its clouds, how smooth it is
const WIDE = 640, KINDS = 6;
const SHAPE = `in vec2 uv;
const mat3 M=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float gn(vec3 p){ vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); vec2 e=vec2(0.,1.);
  #define G(c) dot(h33(i+c)*2.-1.,f-c)
  return 1.5*mix(mix(mix(G(e.xxx),G(e.yxx),u.x),mix(G(e.xyx),G(e.yyx),u.x),u.y),mix(mix(G(e.xxy),G(e.yxy),u.x),mix(G(e.xyy),G(e.yyy),u.x),u.y),u.z); }
float fb(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*gn(p); p=M*p*2.03+1.7; a*=.5; } return s; }
float ridge(vec3 p,int n){ float a=.5,s=0.,w=1.; for(int i=0;i<n;i++){ float v=1.-min(1.,abs(gn(p))*1.9); v*=v; s+=a*v*w; w=min(1.,v*1.7); p=M*p*2.07+4.1; a*=.5; } return s; }
// Craters of one size: a bowl, a rim, and what was thrown out.
float craters(vec3 m,float s,float many){ vec3 p=m*s,i=floor(p); float h=0.;
  for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec3 c=i+vec3(x,y,z),r=h33(c+s*3.1),k=c+.2+.6*r; if(fract(r.x*31.+r.y*17.)>many||abs(length(k)-s)>.45) continue;
    float R=(.12+.26*r.z)/s, d=length(m-normalize(k))/R; if(d<1.5) h+=R*(d<1.?mix(-.55,.42,d*d*d):.42*smoothstep(1.5,1.,d)); }
  return h; }
int kind; float A1,A2,A3; vec3 W;
float height(vec3 m){
  if(kind==0){ A1=fb(m*1.25+W*.55+2.3,6)+.03; A2=ridge(m*2.6+W*.6,5)*smoothstep(-.02,.16,A1); return max(A1,0.)*.30+A2*.13; }
  if(kind==1){ A1=ridge(m*1.9+W*.5,5); A2=fb(m*5.,5); return -smoothstep(.35,.8,A1)*.12+A2*.07+craters(m,4.,.4)*.8; }
  if(kind==2){ A1=m.y+W.x*.075+fb(vec3(m.x,m.y*5.,m.z)*2.2+W,5)*.055; A2=fb(vec3(A1*9.,m.x*.6,m.z*.6),4); return A2*.03; }
  if(kind==3){ A1=ridge(m*1.7+W*.35,4); A2=fb(m*3.+W,6); A3=smoothstep(.62,.80,A1); return A2*.11+smoothstep(.40,.62,A1)*.030-A3*.05; }
  if(kind==4){ A1=fb(m*1.5+W*.5,5); A2=ridge(m*2.2+W*.5+8.,5); float dune=sin((m.y*1.2+m.x*.5+fb(m*3.,3)*.35)*62.); A3=smoothstep(.02,-.10,A1); return smoothstep(-.05,.12,A1)*.075+smoothstep(.12,.17,A1)*.05-smoothstep(.42,.8,A2)*.085+dune*.0034*A3; }
  A1=fb(m*1.6+W*.4,5); A2=craters(m,2.1,.75)+craters(m,4.7,.7)+craters(m,10.,.6)*.9+craters(m,21.,.5)*.8; return A1*.10+A2*.95+fb(m*11.,3)*.012;
}
void place(out vec3 m,out float lon,out float cl){ float row=uv.y*float(${KINDS}); kind=int(row); lon=(uv.x-.5)*6.2831853; float lat=(fract(row)-.5)*3.1415927; cl=cos(lat);
  m=vec3(cl*sin(lon),sin(lat),cl*cos(lon)); W=vec3(fb(m*1.4+5.,4),fb(m*1.4+17.,4),fb(m*1.4+31.,4))*1.6; }
`;
const HEIGHT_FS = `${SHAPE} out vec4 o;
void main(){ vec3 m; float lon,cl; place(m,lon,cl); float h=height(m); o=vec4(h*2.+.5,vec3(A1,A2,A3)*.4+.5); }`;
const GROUND_FS = `${SHAPE} layout(location=0) out vec4 o; layout(location=1) out vec4 o2; uniform sampler2D heights;
// Towns: points of light that crowd together where people would live.
float towns(vec3 m,float pop){ float s=0.; for(int k=0;k<2;k++){ float z=k==0?30.:52.; vec3 p=m*z,i=floor(p); for(int c=0;c<8;c++){ vec3 g=i+vec3(c&1,(c>>1)&1,c>>2)+step(.5,fract(p))-1.; vec3 r=h33(g+float(k)*9.); if(r.x>pop*1.1) continue; vec3 d=p-(g+.25+.5*r); s+=exp(-dot(d,d)*9.)*(.3+r.y*r.y*1.3); } } return s; }
void main(){
  vec3 m; float lon,cl; place(m,lon,cl);
  ivec2 px=ivec2(gl_FragCoord.xy), size=textureSize(heights,0); int low=kind*size.y/${KINDS}, high=low+size.y/${KINDS}-1;
  #define UP(ex,ey) (texelFetch(heights,ivec2(px.x+(ex)<0?size.x-1:px.x+(ex)<size.x?px.x+(ex):0,clamp(px.y+(ey),low,high)),0).x*.5)
  vec4 was=texelFetch(heights,px,0); float h=was.x*.5-.25; A1=(was.y-.5)*2.5; A2=(was.z-.5)*2.5; A3=(was.w-.5)*2.5;
  vec2 slope=vec2((UP(1,0)-UP(-1,0))/max(cl,.06),UP(0,1)-UP(0,-1))*float(size.x)/12.566371;
  float n1=fb(m*7.+W,5), pole=smoothstep(.80,.90,abs(m.y)+n1*.16), glow=0., cloud=0., smooth_=0.; vec3 a;
  if(kind==0){
    float land=smoothstep(-.004,.006,A1), wet=smoothstep(-.18,.20,fb(m*2.1+40.,4)+.10-abs(m.y)*.12);
    vec3 sea=mix(vec3(.006,.030,.085),vec3(.016,.12,.21),smoothstep(-.16,0.,A1)); sea=mix(sea,vec3(.07,.30,.32),smoothstep(-.02,0.,A1));
    vec3 g=mix(vec3(.52,.36,.17),vec3(.055,.17,.045),wet); g=mix(g,vec3(.22,.17,.12),smoothstep(.14,.36,A2)); g*=.75+.9*n1+.25; g=mix(g,vec3(.92),smoothstep(.40,.52,A2+h*.4));
    a=mix(sea,g,land); a=mix(a,vec3(.86,.92,.96),pole); slope*=land; smooth_=(1.-land)*(1.-pole);
    glow=towns(m,land*(1.-pole)*smoothstep(-.05,.28,fb(m*3.3+9.,3)+.12-A1*.7-A2*.4));
    vec3 v=m; float turn=2.2*(fb(m*1.7+60.,3)); v.xz=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*v.xz; cloud=smoothstep(.02,.36,fb(v*vec3(2.1,3.6,2.1)+W*.9+70.,7)+.06*sin(m.y*13.));
  } else if(kind==1){
    float vein=smoothstep(.56,.80,A1), pool=smoothstep(.10,.30,fb(m*1.8+80.,4)); a=mix(vec3(.040,.034,.036),vec3(.20,.135,.11),smoothstep(-.25,.3,A2)); a=mix(a,vec3(.34,.20,.13),smoothstep(.1,.35,n1)*.5);
    glow=min(1.,vein*(.45+pool*.9)+smoothstep(.70,.95,ridge(m*5.5+W,3))*.45*pool); cloud=smoothstep(.14,.42,fb(m*vec3(2.,4.,2.)+W*1.2+22.,6))*.55;
  } else if(kind==2){
    float s=A1*7.5, b=.5+.5*sin(s*2.1+A2*3.5), b2=.5+.5*sin(s*5.3+A2*5.); a=mix(vec3(.46,.23,.10),vec3(.96,.80,.55),b); a=mix(a,vec3(.72,.35,.17),b2*.42*(1.-b*.4)); a=mix(a,vec3(.34,.30,.34),smoothstep(.55,.95,abs(m.y))*.8);
    // The great storm, and small ones in a row behind it.
    for(int i=0;i<7;i++){ float f=float(i), lo=i==0?.25:-1.2+f*.71, la=i==0?.36:-.42+.05*sin(f*4.), R=i==0?.30:.055+.03*fract(f*.37); vec3 c=vec3(cos(la)*sin(lo),sin(la),cos(la)*cos(lo)); vec3 d=m-c; vec2 g=vec2(dot(d,vec3(cos(lo),0.,-sin(lo))),d.y*1.75)/R; float r=length(g); if(r>1.5||dot(m,c)<0.) continue;
      float sp=sin(atan(g.y,g.x)*2.+r*9.+A2*5.), in1=smoothstep(1.1,.8,r); a=mix(a,mix(i==0?vec3(.80,.24,.10):vec3(.95,.86,.70),vec3(.98,.72,.48),smoothstep(-.4,1.,sp)*.6)*(.75+.4*r),in1); a=mix(a,vec3(1.,.90,.74),smoothstep(.25,0.,abs(r-1.12))*.6); }
    a*=.85+.5*n1+.12; glow=0.; cloud=smoothstep(.12,.40,fb(vec3(m.x*1.5,m.y*11.,m.z*1.5)+W*.6+50.,5))*.35;
  } else if(kind==3){
    a=mix(vec3(.36,.50,.62),vec3(.70,.78,.84),smoothstep(-.22,.24,A2)); a=mix(a,vec3(.09,.24,.38),smoothstep(.02,.22,fb(m*1.3+W*.6+15.,4))*.62); a=mix(a,vec3(.05,.20,.34),A3*.85); a=mix(a,vec3(.94),pole*.8);
    glow=towns(m,.8*smoothstep(.02,.22,fb(m*3.+19.,3)))*.8+A3*.16; smooth_=.35+.4*A3; cloud=smoothstep(.16,.44,fb(m*vec3(2.,5.,2.)+W+90.,6))*.45;
  } else if(kind==4){
    a=mix(vec3(.80,.50,.25),vec3(.42,.165,.075),smoothstep(-.06,.10,A1)); a=mix(a,vec3(.66,.36,.20),smoothstep(.11,.17,A1)); a*=.86+.28*sin((h*150.)+n1*4.)*smoothstep(-.02,.06,A1)+.4*n1+.1; a=mix(a,vec3(.17,.06,.035),smoothstep(.50,.80,A2)*.8);
    float oasis=smoothstep(.10,.19,fb(m*2.4+W*.4+33.,4)); a=mix(a,vec3(.045,.17,.12),oasis*.85); a=mix(a,vec3(.90,.86,.82),pole);
    glow=towns(m,oasis+.55*smoothstep(.40,.62,A2)); cloud=smoothstep(.12,.46,fb(m*vec3(1.6,3.6,1.6)+W*1.3+44.,6))*.75;
  } else {
    a=mix(vec3(.17,.155,.15),vec3(.52,.48,.44),smoothstep(-.25,.22,A1+n1*.4)); a*=1.+clamp(A2*9.,-.4,.7); a=mix(a,vec3(.42,.25,.17),smoothstep(.05,.3,fb(m*2.+77.,3))*.4);
    glow=towns(m,smoothstep(.02,.20,fb(m*3.5+3.,3)));
  }
  o=vec4(sqrt(clamp(a,0.,1.)),clamp(glow,0.,1.)); o2=vec4(clamp(slope*.32+.5,0.,1.),clamp(cloud,0.,1.),clamp(smooth_,0.,1.)); }`;

// Planets. a: x y radius kind, b: whose, whose before, ticks since taken, a
// moon or none. c: heat of the siege, shield, seed, how near it is to falling
const PLANET_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
out vec2 q; flat out vec4 A,B,D; ${PLACE}
void main(){ q=corner()*2.6; A=a;B=b;D=c; gl_Position=place(a.xy+q*a.z); }`;
const PLANET_FS = `in vec2 q; flat in vec4 A,B,D; out vec4 o; uniform sampler2D light,tile,ground,slopes; uniform vec4 view; uniform float t,dot1,calm; ${SUNP}
vec3 own(float s){ return s<.5?vec3(.055,.42,1.):s<1.5?vec3(1.,.060,.018):vec3(.40,.44,.50); }
mat2 rot(float a){ float s=sin(a),c=cos(a); return mat2(c,-s,s,c); }
void main(){
  float r=length(q), px=dot1/A.z, R=A.z, kind=A.w, seed=D.z, a=B.z; vec2 P=A.xy+q*R, dir=q/max(r,1e-4), sun2=normalize(SUN-A.xy);
  vec3 ls=normalize(vec3(sun2,.42));
  // The new owner's colour runs over it from where it was first hit, and is
  // all round before the flash is gone. For a while then it burns brighter.
  float sweep=clamp((a-6.)/26.,0.,1.), front=length(q-vec2(.6,.7))-sweep*3.4;
  vec3 mine=own(B.x), was=own(B.y), side=mix(was,mine,smoothstep(.12,-.12,front));
  float held=B.x<1.5?1.:0., fresh=a<900.?smoothstep(4.,30.,a)*exp(-max(a-30.,0.)/150.)*held:0.;
  float pulse=a<200.?smoothstep(0.,10.,a)*exp(-max(a-10.,0.)/17.)*(1.-calm):0., wave=sweep<1.&&a<900.?exp(-abs(front)*7.)*(1.-sweep*sweep)*smoothstep(0.,8.,a):0.;
  float tilt=.35+seed, pitch=kind>1.5&&kind<2.5?.34:.22*sin(seed*5.), spin=t*.0011+seed*3.;
  float siege=D.x*(a<900.?exp(-a/14.):1.);
  mat2 T=rot(tilt), U=rot(pitch), S=rot(spin);
  vec3 col=vec3(0.); float al=0.;
  if(r<1.+px*2.){
    float in1=min(r,.9995); vec2 qq=q*min(1.,in1/max(r,1e-4));
    vec3 n=vec3(qq,sqrt(1.-in1*in1)), m=n, l=ls;
    m.xy=T*m.xy; m.yz=U*m.yz; m.xz=S*m.xz; l.xy=T*l.xy; l.yz=U*l.yz; l.xz=S*l.xz;
    float lon=atan(m.x,m.z), lat=asin(clamp(m.y,-1.,1.)), cl=max(.02,cos(lat));
    vec3 east=vec3(cos(lon),0.,-sin(lon)), north=vec3(-sin(lat)*sin(lon),cl,-sin(lat)*cos(lon));
    float lod=log2(${(WIDE / TAU).toFixed(1)}*px/sqrt(max(n.z,.12)))-.35, edge=.5/${WIDE / 2}.*exp2(max(lod+1.,0.));
    vec2 g=vec2(lon*.1591549+.5,0.); float v=clamp(lat*.3183099+.5,edge,1.-edge);
    #define AT(x) vec2(x,(kind+v)/${KINDS}.)
    vec4 G=textureLod(ground,AT(g.x),lod), H=textureLod(slopes,AT(g.x),lod);
    vec3 alb=G.rgb*G.rgb; float glow=G.a; vec2 sl=(H.rg-.5)/.32;
    vec4 fine=texture(tile,vec2(g.x*7.,v*3.5)); alb*=1.+(fine.r-.5)*.5*clamp(1.-lod,0.,1.);
    // Weather drifts over the ground, and its shadow falls beside it.
    vec2 to=vec2(dot(l,east)/cl*.1591549,dot(l,north)*.3183099); float drift=t*.000045;
    float cloud=textureLod(slopes,AT(g.x+drift),lod).b, shade=textureLod(slopes,vec2(g.x+drift+to.x*.055,(kind+clamp(v+to.y*.055,edge,1.-edge))/${KINDS}.),lod+.6).b;
    float nl=dot(n,ls), rough=dot(normalize(m-(sl.x*east+sl.y*north)*1.15),l), cln=nl+(cloud-shade)*.55;
    float day=smoothstep(-.10,.95,rough+.06)*smoothstep(-.22,.10,nl)*1.25, night=smoothstep(.24,-.20,nl);
    vec3 sunc=vec3(1.62,1.24,.90)*mix(vec3(.95,.52,.30),vec3(1.),smoothstep(-.05,.40,nl)); // the light is red where the sun is low
    alb=mix(alb,dot(alb,vec3(.35,.5,.15))*side*2.1,(kind>.5&&kind<1.5?.34:kind>1.5&&kind<2.5?.55:.20)*held);
    col=alb*(sunc*day*(1.-shade*.62)+vec3(.022,.030,.048)+side*(.055+.16*fresh));
    vec3 hv=normalize(ls+vec3(0.,0.,1.)); col+=sunc*H.a*(pow(max(0.,dot(n,hv)),60.)*1.5+pow(max(0.,dot(n,hv)),9.)*.10)*step(0.,nl)*(1.-cloud);
    // Its own lights: towns in the dark, or the fire under the crust.
    bool lava=kind>.5&&kind<1.5; vec3 glowc=lava?mix(side*1.5,vec3(1.,.30,.04),B.x>.5?.40:.03):mix(side*1.25,vec3(1.,.74,.42),held>.5?.16:.45);
    if(lava) glow*=.75+.5*texture(tile,vec2(g.x*3.+t*.0002,v*2.-t*.0003)).b;
    col+=glowc*glow*(lava?(B.x>.5?.62:.75)+night*.9:.02+night*2.3)*(1.-cloud*.75)*(held>.5?1.+fresh:.6);
    col=mix(col,vec3(.93,.92,.90)*(sunc*(.72+.28*held)*smoothstep(-.02,.9,cln)*(.92+.25*(cloud-shade))+vec3(.018,.024,.04)+side*.05),cloud*(lava?.35:.88)*smoothstep(0.,.25,cloud));
    vec2 lp=(P+n.xy*R*.35-view.xy)/view.zw; vec3 ll=texture(light,vec2(lp.x,1.-lp.y)).rgb;
    ll/=1.+ll*.45; col+=alb*ll*(.08+.92*r*r*r)*.55;
    // Siege: the ground burns where shots land, and near the end it cracks.
    float hot=texture(tile,vec2(g.x*4.+t*.0004,v*2.)).r*.6+texture(tile,vec2(g.x*9.,v*4.+t*.0007)).b*.5, vein=smoothstep(.50,.92,texture(tile,vec2(g.x*3.,v*1.5)+fine.rg*.05).a);
    col+=vec3(1.8,.36,.05)*smoothstep(.72-.16*siege,.90,hot)*siege*.8;
    col+=vec3(1.4,.36,.07)*vein*D.w*D.w*(a<900.?exp(-a/14.):1.)*(.8+.2*calm+.2*(1.-calm)*sin(t*.55))*1.3;
    // The fall: light of the new owner breaks out of the cracks.
    col+=mix(mine,vec3(1.),.22)*(vein*2.6+.10)*pulse+mine*wave*(calm>.5?.8:1.5);
    // Ring's shadow on a world that has one.
    if(kind>1.5&&kind<2.5){ float k=-m.y/(abs(l.y)>.04?l.y:.04); vec3 h1=m+l*k; float rr=length(h1.xz); if(k>0.) col*=1.-.55*smoothstep(1.34,1.45,rr)*smoothstep(2.2,2.05,rr); }
    // Air, in the owner's colour, thick at the rim and lit from the sun.
    float fr=pow(1.-n.z,2.4), rim=pow(1.-n.z,5.); col+=side*fr*(.46+1.05*smoothstep(-.35,.8,nl))*(.5+.5*held)*(1.+.8*fresh)+mix(side,vec3(1.,.86,.7),.45)*rim*smoothstep(.0,.9,nl)*.8*(.4+.6*held);
    col+=side*night*(.018+.10*fr)*held*(1.+fresh);
    al=smoothstep(1.+px*.8,1.-px*.8,r); col*=al;
  }
  float out1=max(r-1.,0.), facing=.45+.55*dot(dir,sun2);
  vec3 halo=side*(exp(-out1*9.)*(.26+.46*facing)*(.5+.5*held)*(B.x>.5&&B.x<1.5?.75:1.)*(1.+1.3*fresh+1.5*pulse)*(1.-.75*siege)+exp(-out1*2.4)*(.07+.10*fresh)*smoothstep(2.6,1.5,r));
  // Rings of ice and dust round the prize; the half behind it is hidden.
  if(kind>1.5&&kind<2.5){
    vec2 k=T*q; float sp=sin(pitch), y=k.y/sp, rr=length(vec2(k.x,y)), w=px/sp*.5;
    if(rr>1.3&&rr<2.25){ float band=smoothstep(1.36-w,1.40+w,rr)*smoothstep(2.14+w,2.08-w,rr)*(1.-.88*smoothstep(.05+w,.02,abs(rr-1.86)));
      float grain=texture(tile,vec2(rr*1.9,.31)).r*.9+texture(tile,vec2(rr*6.3,.77)).b*.5; band*=smoothstep(.25,.95,grain+.12);
      vec3 at=vec3(k.x,0.,0.); at.yz=vec2(k.y,k.y/tan(pitch)); vec3 l=ls; l.xy=T*l.xy; float back=dot(at,l), away=length(at-l*back); float lit=1.-smoothstep(1.06,.94,away)*step(back,0.);
      bool behind=at.z<0.; float cover=band*.72*(behind?1.-al:1.);
      vec3 c=mix(vec3(.80,.60,.40),side*1.1,.34*held)*(.04+.38*lit*(.5+.7*grain)); col=col*(1.-cover)+c*cover; al=max(al,cover); halo*=1.-cover*.5; } }
  // A moon, on its way round.
  if(B.w>0.){ float w=t*.0016+seed*4., z=sin(w); vec2 c=vec2(cos(w)*2.22,z*.42)*T, d=(q-c)/B.w; float dd=length(d), pm=px/B.w; if(dd<1.+pm&&(z>0.||r>1.)){
    vec3 n=vec3(d,sqrt(max(0.,1.-dd*dd))); float k=texture(tile,d*.17+seed).r*.7+texture(tile,d*.4).a*.4; float cover=smoothstep(1.+pm*.8,1.-pm*.8,dd);
    vec3 c2=vec3(.50,.46,.42)*(.4+k)*(vec3(1.5,1.15,.82)*smoothstep(-.05,.8,dot(n,ls)+(k-.5)*.35)+.03+side*.10); col=mix(col,c2,cover); al=max(al,cover); halo*=1.-cover; } }
  col+=halo*(1.-al);
  // A raised shield: a shell of plates. Its mark and its time are in marks.js.
  if(D.y>.01){ float d=r*R-R, an=atan(q.x,-q.y)/6.28318+.5, s=d-20., in2=step(s,0.); vec2 hx=vec2(an*24.,(d+3.)/7.); hx.x+=.5*step(.5,fract(hx.y*.5)); vec2 e=abs(fract(hx)-.5); float seams=smoothstep(.40,.48,max(e.x,e.y));
    float sheen=.55+.45*sin(an*12.57+t*.03); col+=side*D.y*(exp(-abs(s)*1.1)*(1.4+sheen)+in2*exp(s*.13)*(.16+.55*seams*sheen)*smoothstep(4.,9.,d)); }
  o=vec4(col,al); }`;

// A planet's fall: glare, sparks, fire and rings. These began as battle.js's
// own, and are apart so that either can change alone.
// a: x y half sizes, b: turn, kind, age, seed, c: colour, strength
const FALL_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 q; flat out vec4 B,K; flat out vec2 at,sz; ${PLACE}
void main(){ q=corner(); float s=sin(b.x),co=cos(b.x); vec2 g=q*a.zw; at=a.xy; sz=a.zw; B=b;K=c; gl_Position=place(a.xy+vec2(co*g.x-s*g.y,s*g.x+co*g.y)); }`;
// Three shaders, so that none pays for what another does.
const FALL_IN = `in vec2 q; flat in vec4 B,K; flat in vec2 at,sz; out vec4 o; uniform sampler2D tile;\n`;
const SPARK_FS = `${FALL_IN}void main(){ float k=B.y, r=length(q);
  if(k<.5){ // a glare: a hard core with long thin arms
    float f=max(0.,1.-r); vec2 g=abs(q); float arms=exp(-g.y*46.)*pow(max(0.,1.-g.x),2.5)+exp(-g.x*60.)*pow(max(0.,1.-g.y*1.9),3.)*.6;
    o=vec4(K.rgb*K.a*(pow(f,5.)*.9+arms*1.5)+vec3(1.)*K.a*pow(f,22.)*3.,0.); }
  else { float x=q.x*.5+.5; float f=max(0.,1.-q.y*q.y); o=vec4(K.rgb*K.a*f*f*x*x*(1.-smoothstep(.85,1.,x)),0.); } } // a spark, head first
`;
// Fire: a ball that boils, tears open and goes out.
const BALL_FS = `${FALL_IN}vec3 burn(float h){ return vec3(1.,.36,.07)*smoothstep(.1,.5,h)*h*1.9+vec3(1.,.13,.02)*smoothstep(0.,.18,h)*(1.-h)*.75+vec3(1.,.72,.38)*pow(max(h,0.),4.)*2.2; }
void main(){ float r=length(q), a=B.z;
    if(r>1.) discard; vec2 s=vec2(fract(B.w*7.13),fract(B.w*3.71));
    vec2 w=texture(tile,q*.16+s+a*.03).rg-.5; vec3 n=texture(tile,q*(.24-.07*a)+s+w*.32-q*a*.05).rgb; float n2=texture(tile,q*.55+s.yx+w*.5).a;
    float body=1.-smoothstep(.25,1.,r+(n.b-.5)*.85+(n2-.4)*.22);
    float hole=smoothstep(a*1.25-.38,a*1.25+.1,n.r*.75+n2*.3+(1.-r)*.10); 
    float heat=body*hole*(1.-a*.70)*clamp(.06+1.4*n.b*(.45+n2*1.2),0.,1.); float cov=smoothstep(.02,.30,body*hole);
    vec3 c=burn(heat); c=mix(c,K.rgb*(heat*heat*2.),.22*smoothstep(.3,0.,a)*step(.5,K.r));
    vec3 soot=vec3(.040,.030,.028)*2.;
    o=vec4((c*K.a+soot*(1.-heat))*cov,cov*(.35+.5*a)); }`;
const RING_FS = `${FALL_IN}void main(){ float r=length(q), a=B.z;
  if(B.y>3.5){ // what the rings leave behind: dust that goes round, lit from inside
    if(r>1.||r<.12) discard; float an=atan(q.y,q.x); vec2 p=vec2(an*.31831+B.w,r*.9-a*.45);
    vec4 n4=texture(tile,p*vec2(2.,4.5)); float n=texture(tile,p+r*.35).a*.8+n4.b*.8, thin=n4.r;
    float f=smoothstep(.45,1.15,n)*(.35+thin)*smoothstep(.12,.45,r)*smoothstep(1.,.72,r);
    o=vec4(K.rgb*K.a*f,0.);
  } else { // a ring of pressure, thin and broken
    if(r>1.||r<.72) discard;
    float w=K.a, an=atan(q.y,q.x); float tear=smoothstep(.30,.68,texture(tile,vec2(an*.318+B.w,B.w)).r)*1.5; float e=(r-.93)*sz.x; float g=exp(-abs(e)/clamp(sz.x*.022*(1.+a),.7,1.9))+.10*1.25*(pow(min(r/.93,1.),5.)-.27)*step(r,.93)*(1.-a);
    vec2 wp=at+q*sz; float web=texture(tile,wp/150.).b*texture(tile,wp/47.+.3).r*3.2; tear*=mix(1.,web*web,min(1.,sz.x/110.));
    o=vec4(K.rgb*w*g*tear*step(r,1.),0.);
  } }`;

// --- what is remembered from tick to tick: plain data, no screen ---

const SWEEP = 260; // ticks the fall of a planet goes on for

// taken[planet]: {t, from}. siege[planet]: 0 to 1, how it burns. falls: the
// planets that fell lately. born: the tick the match began. from: where the
// camera was then. ended: the last blow, or null: {blow, t, x, y, planet}. blow is
// its tick, t when the camera set out: later, if a finger was down. x and y are
// where it fell, planet its number, or null if none fell. touches: how often
// the screen had been touched by then. told: whether that is settled.
export const remember = (state, t = 0) => ({
  taken: {}, siege: {}, falls: [], born: t, from: t > 0 && shown && t - shown.t < 15 ? shown : null, ended: null, touches: 0, told: false,
});

export function follow(memory, state, events, t) {
  for (const e of events) {
    if (e.type !== 'captured') continue;
    const p = state.planets[e.planet];
    memory.taken[e.planet] = { t, from: WHO[e.from] };
    memory.falls.push({ t, x: p.x, y: p.y, r: p.radius, side: WHO[e.to], n: e.planet * 7 + t, planet: e.planet });
  }
  memory.falls = memory.falls.filter((f) => t - f.t < SWEEP);
  if (state.over && !memory.ended) {
    const f = memory.falls.filter((f) => t - f.t < 60).at(-1);
    memory.ended = f ? { t, blow: t, x: f.x, y: f.y, planet: f.planet } : { t, blow: t, x: 640, y: 330, planet: null };
  }
  // Sieges: a planet wears down under ships that have it to themselves.
  const here = state.planets.map(() => 0), foes = state.planets.map(() => 0);
  for (const s of state.ships) {
    if (s.planet === null) continue;
    here[s.planet]++;
    if (s.side !== state.planets[s.planet].owner) foes[s.planet]++;
  }
  for (const p of state.planets) {
    const alone = foes[p.id] > 0 && foes[p.id] === here[p.id];
    memory.siege[p.id] = clamp((memory.siege[p.id] ?? 0) + (alone ? 0.012 : -0.006));
  }
}

// --- the camera ---
//
// While a match is on it shows the whole map: a player needs all of it.
// At the start it goes in a little, as far as both homes stay in view, for the
// words speak of them; the sky behind goes in much further, to the sunrise.
// When the match is over it goes to the planet that fell, and then draws back
// until that planet stands clear of the words and buttons. A match begun with
// a key glides out to the map.
//
// Where it is depends on the tick alone, so a film of it is always the same,
// except that a touch ends it, for good: it is over once frame.touches is not
// what it was when the zoom began. A finger that was down before the last blow
// ends nothing: the camera sets out when it lifts.

const WHOLE = [0, 0, 1280, 720];
const IN = 720, OUT = 80, NEAR = 70, STAY = 105, BACK = 240; // ticks each move takes, and how long it stays close
// What is shown: view, a part of the map; far, the part of the sky behind it;
// veil, 0 to 1, how far the prize is lost in the dark. At the start it could
// only stand behind the words.
const PLAIN = { view: WHOLE, far: WHOLE, veil: 0 };
const PRIZE = { x: 640, y: 250 }, VEIL = 135; // where it is, and how far its ships go round it
let shown = null; // what the camera last said, with {t, touches}: for the drawing, and the next match

const soft = (x) => { const k = clamp(x); return k * k * k * (k * (k * 6 - 15) + 10); };

// A part of the map `width` wide, with (x, y) at its middle as far as the map goes.
const part = (x, y, width) => {
  const height = width * 0.5625;
  return [clamp(x - width / 2, 0, 1280 - width), clamp(y - height / 2, 0, 720 - height), width, height];
};

// From one view to another, k from 0 to 1. It closes in at an even pace, and
// is never outside both.
function between(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const near = Math.abs(b[2] - a[2]) < 1 ? k : (a[2] * (b[2] / a[2]) ** k - a[2]) / (b[2] - a[2]);
  return a.map((v, i) => v + (b[i] - v) * near);
}
const blendTo = (a, b, k) => ({ view: between(a.view, b.view, k), far: between(a.far, b.far, k), veil: a.veil + (b.veil - a.veil) * clamp(k) });

// Behind the start: never quite still.
const start = (t) => ({
  view: part(640 + 8 * Math.sin(t / 640), 336 + 4 * Math.cos(t / 830), 1156 + 8 * Math.cos(t / 910)),
  far: part(640 + 17 * Math.sin(t / 640), 334 + 4 * Math.cos(t / 830), 800 + 15 * Math.cos(t / 910)), veil: 1,
});

// Behind the end: the planet at (x, y) stands beside "Play again", on its own
// side of the map; one from the top above that, one from low down under the
// buttons, as the map's edge has it. The sun comes up between.
function rest({ x, y }, t) {
  const width = 600 + 10 * Math.cos(t / 910), z = 1280 / width, side = x < 640 ? -1 : 1, low = y > 450;
  const sx = 640 + side * (low ? 320 : 400), sy = low ? 652 : 352;
  return {
    view: part(x + (640 - sx) / z + 6 * Math.sin(t / 640), y + (360 - sy) / z + 3 * Math.cos(t / 830), width),
    far: part(640 - side * 140 + 9 * Math.sin(t / 640), 290 + 3 * Math.cos(t / 830), 902 + 12 * Math.cos(t / 910)), veil: 0,
  };
}

function where({ screen, t, touches = 0 }, memory) {
  const { born, from, ended } = memory;
  if (screen === 'title') return touches ? null : blendTo(PLAIN, start(t - born), soft((t - born) / IN));
  if (!ended) return from && from.touches === touches && t - born < OUT ? blendTo(from, PLAIN, soft((t - born) / OUT)) : null;
  if (touches !== memory.touches) return null;
  const a = t - ended.t, last = rest(ended.planet === null ? PRIZE : ended, a);
  if (ended.t - ended.blow > NEAR) return blendTo(PLAIN, last, soft(a / BACK)); // set out late: the words are there, or nearly
  const view = between(WHOLE, part(ended.x, ended.y, 540 + a * 0.15), soft(a / NEAR));
  return blendTo({ view, far: view.map((v, i) => v + (WHOLE[i] - v) * 0.3), veil: 0 }, last, soft((a - STAY) / BACK));
}

// Asked before every frame, also while a finger is down. What it sees at the
// first frame after the last blow was touched before the blow.
export function heed({ t, finger, touches = 0 }, memory) {
  const { ended } = memory;
  if (!memory.told) memory.touches = touches;
  memory.told = ended !== null;
  if (ended && finger && touches === memory.touches) ended.t = t; // still held: wait for it
}

// The part of the map to show, [x, y, width, height], or null for all of it.
// Asked before every frame when no finger is down and motion is welcome.
export function camera(frame, memory) {
  heed(frame, memory);
  const now = where(frame, memory);
  shown = now && { ...now, t: frame.t, touches: frame.touches ?? 0 };
  return now && now.view;
}

// --- drawing ---

const GLARE = 0, SPARK = 1, BALL = 2, RING = 3, DUST = 4;
const PEAK = 10; // ticks from the last blow to the burst

export function create(kit) {
  const { gl, program, target, into, full, quads, blend } = kit;
  const P = {
    sky: program(FULL_VS, SKY_FS), back: program(FULL_VS, BACK_FS), height: program(FULL_VS, HEIGHT_FS), ground: program(FULL_VS, GROUND_FS),
    planet: program(PLANET_VS, PLANET_FS), spark: program(FALL_VS, SPARK_FS), ball: program(FALL_VS, BALL_FS), ring: program(FALL_VS, RING_FS),
  };
  const planets = quads(3, 32), fire = quads(3, 80), sparks = quads(3, 900), rings = quads(3, 60);
  let sky = null, skyDot = 1, drawn = false; // the whole map's, larger than the screen
  let near = null, nearFor = ''; // a part of it as fine as the screen, only for fleets.look
  let ground = null, sight = PLAIN, veiled = false; // veiled: the veil was drawn once

  const paint = (to, view, dot1) => { into(to); blend('off'); P.sky.use({ view, dot1 }); full(); };

  // A planet changes hands. Light is drawn in; it bursts; rings tear through
  // the dust, and what they threw up glows on long after.
  function falls(f, a, frame) {
    const { x, y, r } = f, { lights } = frame, c = FIRE[f.side], w = c.map((v) => v * 0.8 + 0.2), pure = c.map((v) => v * 0.94 + 0.06);
    if (frame.reduced) { // no flash: one slow ring, and its light comes and goes
      const k = clamp(a / 40) * (1 - a / SWEEP) ** 2, s = r * (1.2 + 5 * ease(a / SWEEP));
      lights.add(x, y, r * 6, 0, c[0] * k, c[1] * k, c[2] * k, 0);
      rings.add(x, y, s, s * 0.34, 0.12, RING, a / SWEEP, f.n % 7 / 7, ...pure, 1.5 * k);
      return;
    }
    const b = a - PEAK, up = clamp(a / PEAK);
    const k = b < 0 ? 0.35 * up * up : Math.exp(-b / 24) + 0.22 * Math.exp(-b / 90) * clamp(1.4 - a / 200);
    lights.add(x, y, r * 9, 0, pure[0] * 3.4 * k, pure[1] * 3.4 * k, pure[2] * 3.4 * k, 0);
    if (b < 0) {
      const s = r * (3.1 - 1.9 * up * up);
      rings.add(x, y, s, s * (0.34 + 0.6 * up), 0.12, RING, 0.6, f.n % 5 / 5, ...pure, 2.2 * up);
    } else {
      if (b < 26) sparks.add(x, y, r * 4.6, r * 2.4, 0.12, GLARE, 0, 0, ...pure, 0.75 * (1 - b / 26) ** 2);
      for (const [lag, size, power, life, flat] of [[0, 8.5, 2.5, 135, 0.34], [8, 5.6, 1.2, 95, 0.34], [0, 3.0, 0.32, 24, 1]]) {
        const e = b - lag;
        if (e < 0 || e >= life) continue;
        const s = r * (1 + size * ease(e / life)), hot = 0.45 * Math.exp(-e / 7);
        rings.add(x, y, s, s * flat, 0.12, RING, e / life, f.n % 7 / 7 + lag, ...pure.map((v) => v + hot), power * clamp((e + 2) / 9) * (1 - e / life) ** 1.4);
      }
      const last = SWEEP - PEAK, s = r * (1.2 + 7.2 * ease(b / 150));
      rings.add(x, y, s, s * 0.34, 0.12, DUST, b / last, f.n % 11 / 11, ...pure, 0.24 * clamp(b / 45) * (1 - b / last) ** 1.6);
    }
    for (let i = 0; i < 26 && b < 0; i++) { // drawn in
      const g = hash(f.n, 400 + i) * TAU, m = r * (1.1 + (1.2 + 2.6 * hash(f.n, 430 + i)) * (1 - up * up));
      sparks.add(x + Math.cos(g) * m, y + Math.sin(g) * m, 3 + 9 * up, 0.7, g + Math.PI, SPARK, 0, 0, ...w, 2.2 * up);
    }
    for (let i = 0; i < 64 && b >= 0; i++) { // thrown out
      const life = 45 + 100 * hash(f.n, i), g = hash(f.n, 100 + i) * TAU, m = r + r * (0.6 + 4 * hash(f.n, 200 + i) ** 2) * ease(b / life), q = 1 - b / life;
      if (q > 0) sparks.add(x + Math.cos(g) * m, y + Math.sin(g) * m, 2 + 8 * q * q, 0.8, g, SPARK, 0, 0, ...w, 3.6 * q * clamp(b / 5));
    }
    for (let i = 0; i < 34 && b >= 0; i++) { // embers that go round in the dust
      const life = 130 + 120 * hash(f.n, 500 + i), q = 1 - b / life, far = r * (1.7 + 5 * hash(f.n, 540 + i)) * ease((b + 10) / 80), g = hash(f.n, 580 + i) * TAU + b * 0.0022;
      const u = Math.cos(g) * far, v = Math.sin(g) * far * 0.34, warm = i % 3 ? pure : [1, 0.42, 0.12];
      if (q > 0) sparks.add(x + u * 0.993 - v * 0.12, y + u * 0.12 + v * 0.993, 2.2, 1.1, g, SPARK, 0, 0, ...warm, 2.6 * q * clamp(b / 20) * (0.6 + 0.4 * Math.sin(b * 0.21 + i)));
    }
    for (let i = 0; i < 7 && b >= 0; i++) { // fires where it was hit
      const e = b - i * 4, g = hash(f.n, 300 + i) * TAU, m = r * (0.75 + 0.3 * hash(f.n, 310 + i));
      if (e >= 0 && e < 52) { const s = r * 0.27 * (0.4 + 0.6 * ease(e / 30)); fire.add(x + Math.cos(g) * m, y + Math.sin(g) * m, s, s, g, BALL, e / 52, hash(f.n, 320 + i), ...c, 0.7); }
    }
    if (b >= 0 && b < 75) frame.waves.push([x, y, r + r * 5.6 * ease(b / 90), r * 0.24 * clamp(b / 16) * (1 - b / 75)]);
    if (b >= 0 && b < 24) { const s = r * 0.09 * (1 - b / 24); frame.shake[0] += s * Math.sin(b * 2.3); frame.shake[1] += s * Math.cos(b * 2.9); }
  }

  return {
    // The canvas has another size. The sky is a little finer than the canvas,
    // so that it stands a closer look, and no larger than a phone can spare.
    resize(w, h) {
      const k = Math.min(1.6, 2560 / w);
      sky?.drop();
      sky = target(Math.round(w * k), Math.round(h * k), { hdr: false });
      skyDot = 1280 / w;
      drawn = false;
      near?.drop();
      near = null;
      nearFor = '';
    },

    // Fills this file's lists and adds its light. Its own targets may be
    // drawn here too.
    stage(frame, memory) {
      const { state, t, view, lights } = frame;
      heed(frame, memory);
      sight = shown?.view === view ? shown : PLAIN;
      planets.clear(); fire.clear(); sparks.clear(); rings.clear();
      for (const p of state.planets) {
        if (sight.veil === 1 && p.x === PRIZE.x && p.y === PRIZE.y) continue; // lost in the dark
        const who = WHO[p.owner], took = memory.taken[p.id], burns = memory.siege[p.id] ?? 0, since = took ? t - took.t : 999;
        const dread = burns * clamp(1 - p.strength / (p.maxStrength * 0.45));
        planets.add(p.x, p.y, p.radius, KIND[p.id] ?? 5, who, took ? took.from : who, since, KIND[p.id] < 2 ? 0.13 : 0, burns, p.shield ? 1 : 0, p.id * 0.77 + 0.3, dread);
        const c = FIRE[who], k = p.owner === 'neutral' ? 0.03 : 0.3 + 0.7 * clamp((since - 6) / 26) * Math.exp(-since / 130);
        lights.add(p.x, p.y, p.radius * 4.6, 0, c[0] * k, c[1] * k, c[2] * k, 0);
        if (burns > 0) lights.add(p.x, p.y, p.radius * 3, 0, 1.6 * burns, 0.6 * burns, 0.15 * burns, 0);
      }
      for (const f of memory.falls) falls(f, t - f.t, frame);
      planets.send(); fire.send(); sparks.send(); rings.send();
      if (!ground) {
        ground = target(WIDE, WIDE / 2 * KINDS, { hdr: false, count: 2, mips: true, repeat: true });
        const heights = target(ground.w, ground.h);
        blend('off');
        into(heights); P.height.use({}); full();
        into(ground); P.ground.use({ heights: heights.tex }); full();
        ground.mip();
        heights.drop();
      }
      if (!drawn) { paint(sky, WHOLE, skyDot); drawn = true; }
      if (frame.close && nearFor !== view.join()) {
        near ??= target(frame.w, frame.h, { hdr: false });
        nearFor = view.join();
        paint(near, view, view[2] / near.w);
      }
    },

    // First of all: the sky, then the planets. The sky moves less than they do
    // as the camera goes in, for it is far away; how much, the camera says.
    under({ view, light, tile, t, dot1, reduced, close }) {
      blend('off');
      P.back.use({ sky: (close ? near : sky).tex, light, tile, far: close ? view : sight.far, from: close ? view : WHOLE, t, bolts: reduced ? 0 : 1, veil: [0, 0, 0, 0] });
      full();
      blend('over');
      P.planet.use({ view, light, tile, t, dot1, ground: ground.all[0], slopes: ground.all[1], calm: reduced ? 1 : 0 });
      planets.draw();
    },

    // Last of all, over the ships: a planet's fall.
    over({ view, tile, light, t, w, h, reduced }) {
      blend('over');
      if (sight.veil > 0 || !veiled) { // the same sky again, over the prize and its ships
        const x = (PRIZE.x - view[0]) / view[2], y = 1 - (PRIZE.y - view[1]) / view[3], r = VEIL / view[3];
        veiled = true;
        gl.enable(gl.SCISSOR_TEST); // only where it is: the whole screen would cost as much as the sky
        gl.scissor(Math.floor(x * w - r * h), Math.floor((y - r) * h), Math.ceil(2 * r * h) + 1, Math.ceil(2 * r * h) + 1);
        P.back.use({ sky: sky.tex, light, tile, far: sight.far, from: WHOLE, t, bolts: reduced ? 0 : 1, veil: [x, y, r, sight.veil] });
        full();
        gl.disable(gl.SCISSOR_TEST);
      }
      for (const [how, list] of [[P.ball, fire], [P.ring, rings], [P.spark, sparks]]) { how.use({ view, tile }); list.draw(); }
    },
  };
}
