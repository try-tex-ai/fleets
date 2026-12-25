// What every pixel does. Colours are light, not paint: they add up, and only
// the last pass turns them into what a screen can show.
//
// The world: the match hangs above the night side of a vast planet, and its
// sun is rising over the horizon, straight under the prize in the middle.
// Everything is lit from there, and by the battle's own fire.

import { ROLLS, HULL_BOX } from './hulls.js';

export const SUN = [640, 500];

const NOISE = `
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
const SUNP = `const vec2 SUN=vec2(${SUN[0]}.,${SUN[1]}.);\n`;

export const FULL_VS = `out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0.,1.); }`;

// A tile of noise that repeats, for smoke and dust.
export const TILE_FS = `in vec2 uv; out vec4 o; ${NOISE}
float tn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+vec2(1,1),n)),f.x),f.y); }
float tf(vec2 p,float n){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*tn(p*n+float(i)*17.,n); n*=2.; a*=.5; } return s/.97; }
void main(){ float a=tf(uv,4.), b=tf(uv+.37,4.); 
  float w=tf(uv+vec2(a,b)*.35,4.); float r=1.-abs(2.*tf(uv+.71,5.)-1.);
  o=vec4(a,b,w,r*r); }`;

// The space behind it all, drawn once for each view. Alpha is how much dust
// there is for the battle to light up.
export const SKY_FS = `in vec2 uv; out vec4 o; uniform vec4 view; uniform float dot1; ${NOISE}${SUNP}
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
  o=vec4(col,clamp(dust,0.,1.)); }`;

// The sky each frame: what was drawn once, a slow haze, and the battle's light in it.
export const BACK_FS = `in vec2 uv; out vec4 o; uniform sampler2D sky,light,tile; uniform vec4 view; uniform float t; ${NOISE}
void main(){ vec4 s=texture(sky,uv); vec3 l=texture(light,uv).rgb;
  vec2 p=view.xy+vec2(uv.x,1.-uv.y)*view.zw;
  float a=texture(tile,p/430.+vec2(t*.00006,-t*.00003)).b, b=texture(tile,p/170.+vec2(-t*.00011,t*.00005)).r;
  float haze=smoothstep(.35,.8,a)*(.4+b);
  l=l/(1.+l*.22);
  vec3 bolt=vec3(0.); for(int i=0;i<3;i++){ float u=t/97.+float(i)*.37+9., n=floor(u), f=fract(u); vec2 at=vec2(h21(vec2(n,float(i)))*1280.,585.+130.*h21(vec2(n,float(i)+4.)));
    vec2 d=(p-at)/vec2(95.,34.); bolt+=vec3(.40,.60,1.)*exp(-dot(d,d))*exp(-f*9.)*(.5+.5*sin(f*95.))*step(.35,h21(vec2(n,float(i)+8.))); }
  l+=bolt*22.*s.a*smoothstep(520.,600.,p.y);
  o=vec4(s.rgb*(.82+.36*haze)+l*(.010+s.a*.20+haze*.10),1.); }`;

const PLACE = `uniform vec4 view; vec4 place(vec2 p){ vec2 q=(p-view.xy)/view.zw; return vec4(q.x*2.-1.,1.-q.y*2.,0.,1.); }
vec2 corner(){ return vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; }`;

// Pools of light, drawn small and soft, that everything else is lit by.
export const LIGHT_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 c; out vec2 q; out vec3 col; ${PLACE}
void main(){ q=corner(); col=c.rgb; gl_Position=place(a.xy+q*a.z); }`;
export const LIGHT_FS = `in vec2 q; in vec3 col; out vec4 o; void main(){ float d=dot(q,q); float f=max(0.,1.-d); o=vec4(col*f*f/(1.+d*14.),0.); }`;

// Planets. a: x y radius kind, b: whose, whose before, ticks since taken, strength
// c: heat of the siege, shield, seed, ships of an enemy here
export const PLANET_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
out vec2 q; flat out vec4 A,B,D; ${PLACE}
void main(){ q=corner()*2.6; A=a;B=b;D=c; gl_Position=place(a.xy+q*a.z); }`;
export const PLANET_FS = `in vec2 q; flat in vec4 A,B,D; out vec4 o; uniform sampler2D light,tile; uniform vec4 view; uniform float t,dot1; ${NOISE}${SUNP}
vec3 own(float s){ return s<.5?vec3(.10,.50,1.):s<1.5?vec3(1.,.035,.022):vec3(.42,.46,.52); }
mat2 rot(float a){ float s=sin(a),c=cos(a); return mat2(c,-s,s,c); }
void main(){
  float r=length(q), px=dot1/A.z, R=A.z; vec2 P=A.xy+q*A.z;
  vec3 ls=normalize(vec3(normalize(SUN-A.xy),.42));
  float seed=D.z, kind=A.w;
  // The planet's colour sweeps round from where it was first hit.
  float sweep=clamp(B.z/70.,0.,1.), front=length(q-vec2(.6,.7))-sweep*2.3;
  vec3 mine=own(B.x), was=own(B.y), side=mix(was,mine,smoothstep(.06,-.06,front));
  float wave=B.z<72.?exp(-abs(front)*16.)*(1.-sweep):0.;
  vec3 col=vec3(0.); float al=0.;
  if(r<1.+px*2.){
    float in1=min(r,.9995); vec2 qq=q*min(1.,in1/max(r,1e-4));
    vec3 n=vec3(qq,sqrt(1.-in1*in1));
    vec3 m=n; m.xy=rot(.35+seed)*m.xy; m.xz=rot(t*.0011+seed*3.)*m.xz;
    vec3 l2=ls; l2.xy=rot(.35+seed)*l2.xy; l2.xz=rot(t*.0011+seed*3.)*l2.xz;
    vec3 alb; float glow=0., gloss=0., bump=0.; vec3 glowc=side;
    float k=2.1; vec3 w=m*k+seed*9.;
    float h=fbm3(w), h2=fbm3(w*3.1+h*1.5);
    bump=(fbm3((m+l2*.045)*k*2.6+seed*9.)-fbm3(m*k*2.6+seed*9.));
    if(kind<.5){ // seas and islands
      float land=smoothstep(.52,.56,h+h2*.16-.07);
      alb=mix(mix(vec3(.012,.07,.15),vec3(.03,.22,.30),smoothstep(.36,.54,h)),mix(vec3(.20,.24,.12),vec3(.45,.38,.25),h2),land);
      bump*=land; gloss=1.-land; glow=land*smoothstep(.56,.68,fbm3(m*17.));
    } else if(kind<1.5){ // black crust over fire
      float crack=1.-abs(2.*fbm3(w*1.7)-1.); crack=smoothstep(.88,.985,crack);
      alb=mix(vec3(.10,.065,.06),vec3(.30,.17,.12),h2); glow=crack*1.6+.12*smoothstep(.55,.8,h); glowc=mix(side,vec3(1.,.36,.06),.45);
    } else if(kind<2.5){ // the prize: a banded storm world
      float s=m.y*5.2+(h-.5)*1.7; float ba=fbm3(vec3(s*1.5,h2*.9,seed));
      alb=mix(vec3(.50,.27,.12),vec3(.98,.80,.52),smoothstep(.28,.72,ba)); alb=mix(alb,vec3(.40,.13,.09),smoothstep(.6,.7,vn(vec2(s*2.3,3.)))*.6);
      vec2 e=vec2(m.x*1.0-.25,(m.y-.28)*1.9); float eye=smoothstep(.34,.26,length(e))*step(0.,m.z);
      alb=mix(alb,vec3(.85,.24,.10)*(.7+.5*sin(length(e)*70.)),eye*.8); bump*=.25; glow=.10*smoothstep(.6,.8,h2);
    } else if(kind<3.5){ // ice
      float crack=smoothstep(.93,.99,1.-abs(2.*fbm3(w*1.4)-1.));
      alb=mix(vec3(.42,.58,.68),vec3(.86,.92,.95),h2); alb=mix(alb,vec3(.10,.24,.36),crack*.8); gloss=.4; glow=crack*.35; bump*=.6;
    } else if(kind<4.5){ // dunes and canyons
      alb=mix(vec3(.30,.13,.07),vec3(.78,.50,.27),smoothstep(.3,.7,h2)); alb*=.6+.6*smoothstep(.35,.6,h); glow=smoothstep(.62,.72,fbm3(m*14.));
      alb=mix(alb,vec3(.13,.30,.24),smoothstep(.58,.66,h));
    } else { // a cratered rock
      alb=vec3(.40,.37,.35)*(.5+.8*h2); float cr=0.;
      for(int i=0;i<7;i++){ vec3 c=normalize(vec3(h21(vec2(i,seed))-.5,h21(vec2(i,seed+3.))-.5,h21(vec2(i,seed+7.))-.5)); float s=.16+.26*h21(vec2(i,seed+1.));
        float d=length(m-c)/s; if(d<1.3){ bump+=dot(normalize(m-c+1e-3),l2)*.12*smoothstep(1.3,.95,d)*smoothstep(.45,.95,d); alb*=mix(.62,1.,smoothstep(.75,1.,d)); } }
      glow=smoothstep(.66,.75,fbm3(m*15.))*.8;
    }
    float nl=dot(n,ls); float day=smoothstep(-.12,.75,nl+bump*2.6), night=smoothstep(.22,-.22,nl);
    float cl=0.; if(kind<.5||(kind>3.5&&kind<4.5)){ vec3 cm=m; cm.xz=rot(t*.0007)*cm.xz; cl=smoothstep(.50,.72,fbm3(cm*vec3(3.,5.,3.)+h2*.8+seed)); alb=mix(alb,vec3(.92),cl*.85); }
    vec3 sunc=vec3(1.45,1.12,.80); alb*=alb*.35+.62;
    col=alb*(sunc*day+vec3(.030,.042,.066)+side*.05);
    col+=sunc*gloss*pow(max(0.,dot(reflect(-ls,n),vec3(0,0,1))),26.)*.7*(1.-cl);
    col+=glowc*glow*(.16+night*1.5)*(1.-cl*.7);
    vec2 lp=(P+n.xy*R*.35-view.xy)/view.zw; vec3 ll=texture(light,vec2(lp.x,1.-lp.y)).rgb;
    ll/=1.+ll*.45; col+=alb*ll*(.08+.92*r*r*r)*.55;
    // Siege: the ground burns where shots land.
    float burn=smoothstep(.62-.22*D.x,.80,fbm3(m*5.+vec3(0.,t*.006,0.))); col+=vec3(2.6,.75,.14)*burn*D.x;
    // Air, in the owner's colour.
    float fr=pow(1.-n.z,2.6); col+=side*fr*(.35+.95*smoothstep(-.35,.8,nl)); col+=mix(mine,vec3(1.),.5)*wave*3.5;
    al=smoothstep(1.+px*.8,1.-px*.8,r); col*=al;
  }
  float out1=max(r-1.,0.); vec2 dir=q/max(r,1e-4); float facing=.45+.55*dot(dir,normalize(SUN-A.xy));
  col+=side*exp(-out1*9.)*(1.-al)*(.22+.42*facing)*(B.x>.5&&B.x<1.5?.55:1.);
  col+=side*exp(-out1*2.4)*.07*(1.-al)*smoothstep(2.6,1.5,r);
  // Whose it is, by shape too: blue two smooth rings, red one heavy ring of
  // teeth, neutral a few dim dots. As much of it stands as the planet has strength.
  float d=r*R-R, an=atan(q.x,-q.y)/6.28318+.5, aa=dot1*.8+.12; float hold=smoothstep(.004,-.004,abs(an-.5)*2.-B.w)*step(.02,B.w);
  float done=B.z<72.?smoothstep(.5,-.1,front):1., mark=0., dim=0.;
  if(B.x<.5){ mark=smoothstep(aa,-aa,abs(d-3.2)-.85)+.75*smoothstep(aa,-aa,abs(d-6.)-.38); dim=mark; }
  else if(B.x<1.5){ float nT=floor(R*.42); float tooth=abs(fract(an*nT)-.5)*2.; float hgt=mix(-2.,5.4,1.-tooth*1.1);
    mark=smoothstep(aa,-aa,abs(d-2.9)-.8)+smoothstep(aa,-aa,d-3.-hgt)*smoothstep(-aa,aa,d-3.); mark=min(mark,1.); dim=mark; }
  mark*=1.; if(B.x>1.5){ float nT=floor(R*.55); mark=smoothstep(aa,-aa,length(vec2((fract(an*nT)-.5)*6.28*(R+3.4)/nT,d-3.4))-.8)*.7; dim=mark; hold=1.; }
  vec3 mc=B.x>1.5?vec3(.40,.44,.50):mine*(B.x<.5?1.15:.62+.5*exp(-abs(d-2.9)*1.1));
  float m1=mark*done*hold, m2=dim*done*(1.-hold)*.16; col=col*(1.-m1*.8)+mc*(m1*1.25+m2); al=max(al,m1*.9);
  // A raised shield: a shell of plates.
  if(D.y>.01){ float s=d-20., in2=step(s,0.); vec2 hx=vec2(an*24.,(d+3.)/7.); hx.x+=.5*step(.5,fract(hx.y*.5)); vec2 e=abs(fract(hx)-.5); float seams=smoothstep(.40,.48,max(e.x,e.y));
    float sheen=.55+.45*sin(an*12.57+t*.03); col+=side*D.y*(exp(-abs(s)*1.1)*(1.4+sheen)+in2*exp(s*.13)*(.16+.55*seams*sheen)*smoothstep(4.,9.,d)); }
  o=vec4(col,al); }`;

// Trails. a: from to, b: half widths, brightness at each end, c: colour, softness
export const TRAIL_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out float s; out vec4 col; ${PLACE}
void main(){ vec2 k=corner(); float e=k.x*.5+.5; vec2 d=normalize(a.zw-a.xy+1e-5); vec2 p=mix(a.xy,a.zw,e)+vec2(-d.y,d.x)*k.y*mix(b.x,b.y,e); s=k.y; col=vec4(c.rgb*mix(b.z,b.w,e),0.); gl_Position=place(p); }`;
export const TRAIL_FS = `in float s; in vec4 col; out vec4 o; void main(){ float f=1.-s*s; o=vec4(col.rgb*(f*f*.8+pow(f,9.)*.5),0.); }`;

// Ships, and the pieces of them. a: x y heading roll, b: side, whose, hurt, piece
// c: pivot, heat, fade
export const SHIP_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
out vec2 h; flat out vec4 B,D; flat out vec3 lit; flat out vec2 ld; flat out vec2 sn; flat out vec4 rolls; flat out vec2 at; uniform sampler2D light; ${PLACE}
vec3 L(vec2 p){ vec2 q=(p-view.xy)/view.zw; vec3 l=textureLod(light,vec2(q.x,1.-q.y),0.).rgb; return l/(1.+l*.3); }
void main(){ vec2 k=corner(); h=k*vec2(${HULL_BOX[0]}.,${HULL_BOX[1]}); if(b.w>-.5) h=c.xy+k*9.;
  float s=sin(a.z),co=cos(a.z); vec2 g=h-c.xy; vec2 p=a.xy+vec2(co*g.x-s*g.y,s*g.x+co*g.y); sn=vec2(s,co); B=b;D=c; at=a.xy;
  vec3 up=L(a.xy-vec2(0,11)),dn=L(a.xy+vec2(0,11)),le=L(a.xy-vec2(11,0)),ri=L(a.xy+vec2(11,0)); lit=(up+dn+le+ri)*.25;
  vec3 w=vec3(.4,.4,.2); ld=vec2(dot(ri-le,w),dot(dn-up,w))/(dot(lit,w)+.05);
  float f=clamp(a.w/.22+${(ROLLS - 1) / 2}.,0.,${ROLLS - 1}.); float f0=min(floor(f),${ROLLS - 2}.); rolls=vec4(f0,f0+1.,f-f0,0.);
  gl_Position=place(p); }`;
export const SHIP_FS = `in vec2 h; flat in vec4 B,D; flat in vec3 lit; flat in vec2 ld,sn,at; flat in vec4 rolls; out vec4 o; uniform sampler2D face,made,tile; uniform float t; ${SUNP}
vec2 cell(float roll){ vec2 f=clamp(h/vec2(${HULL_BOX[0]}.,${HULL_BOX[1]})*.5+.5,.004,.996); return vec2((B.x+f.x)*.5,(roll+f.y)/${ROLLS}.); }
void main(){
  if(abs(h.x)>${HULL_BOX[0]}.||abs(h.y)>${HULL_BOX[1]}) discard;
  vec2 u0=cell(rolls.x),u1=cell(rolls.y);
  vec4 f=mix(texture(face,u0,-.6),texture(face,u1,-.6),rolls.z), m=mix(texture(made,u0,-.6),texture(made,u1,-.6),rolls.z);
  float cov=f.a, halo=m.a; float edge=0.;
  if(B.w>-.5){ // one piece of a broken hull
    float jag=(texture(tile,h*.11+B.w*.21).a-.4)*3.2; float cut=B.w<.5?h.x-4.+jag:B.w<1.5?max(abs(h.x)-4.5+jag,-h.y+jag*.3):B.w<2.5?max(abs(h.x)-4.5+jag,h.y+jag*.3):h.x*-1.-4.+jag;
    if(B.w<.5) cut=-cut; if(B.w>2.5) cut=-(-h.x-4.+jag);
    cov*=smoothstep(.25,-.05,cut); edge=smoothstep(-1.8,0.,cut); halo=0.; }
  if(cov+halo<.02) discard;
  vec2 n2=f.xy/max(f.a,.01)*2.-1.; vec3 n=vec3(sn.y*n2.x-sn.x*n2.y,sn.x*n2.x+sn.y*n2.y,sqrt(max(0.,1.-dot(n2,n2))));
  float ao=f.z/max(f.a,.01), shade=m.x/max(f.a,.01), paint=m.y/max(f.a,.01), glow=m.z/max(f.a,.01);
  vec3 plate,trim,fire;
  if(B.y<.5){ plate=vec3(.50,.62,.74); trim=vec3(.01,.17,.72); fire=vec3(.25,.75,1.); }
  else if(B.y<1.5){ plate=vec3(.44,.060,.045); trim=vec3(.095,.080,.10); fire=vec3(1.,.22,.05); }
  else { plate=vec3(.30,.32,.35); trim=vec3(.17,.18,.20); fire=vec3(.05,.055,.06); }
  vec3 alb=mix(plate,trim,paint)*shade; float metal=paint*.5+.3;
  vec3 ls=normalize(vec3(normalize(SUN-at),.40)); float nl=max(dot(n,ls)*1.08-.08,0.); ao*=ao;
  vec3 sunc=vec3(3.5,2.55,1.65), sky=B.y<.5?vec3(.10,.17,.29):vec3(.17,.13,.20);
  vec3 half1=normalize(ls+vec3(0,0,1)); float sp=pow(max(dot(n,half1),0.),30.);
  vec3 ll=normalize(vec3(clamp(ld,-2.,2.),.55)); float bl=max(dot(n,ll),0.);
  vec3 col=alb*(sunc*nl+sky*(.35+.65*n.z)*1.25+lit*(bl*1.05+.06))*mix(.2,1.,ao)*(B.w>-.5?.38:1.)+(sunc*sp*.30+lit*pow(bl,12.)*.15)*metal*ao;
  float rim=pow(1.-n.z,3.); col+=(B.y<.5?vec3(.05,.22,.5):B.y<1.5?vec3(.42,.10,.06):vec3(.05))*rim*.5;
  col+=(fire*(.35+1.5*pow(n.z,3.))+vec3(1.,.8,.5)*pow(n.z,14.)*.5)*glow*glow*(B.w>-.5?D.z*.5:1.)*(B.y>1.5?.3:1.);
  if(B.z>0.) { float sc=smoothstep(.70-.20*B.z,.78,texture(tile,h*.045+at.x*0.+B.w*.1).g); col*=1.-.8*sc*B.z; col+=vec3(1.9,.42,.05)*sc*smoothstep(.55,.75,texture(tile,h*.09+vec2(t*.004,0.)).r)*B.z; }
  col+=vec3(5.,1.5,.25)*(edge*edge*D.z*1.4+D.z*D.z*.08)*step(-.5,B.w);
  float k=1.; if(B.w>-.5) k=D.w;
  float shadow=halo*.62*(1.-cov);
  o=vec4(col*cov*k,max(cov,shadow)*k); }`;

// Fire, smoke, sparks, rings and beams.  a: x y half sizes, b: turn, kind, age, seed, c: colour, strength
export const FX_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 q; flat out vec4 B,K; flat out vec2 at,sz; ${PLACE}
void main(){ q=corner(); float s=sin(b.x),co=cos(b.x); vec2 g=q*a.zw; at=a.xy; sz=a.zw; B=b;K=c; gl_Position=place(a.xy+vec2(co*g.x-s*g.y,s*g.x+co*g.y)); }`;
export const FX_FS = `in vec2 q; flat in vec4 B,K; flat in vec2 at,sz; out vec4 o; uniform sampler2D tile,light; uniform vec4 view; uniform float dot1; ${SUNP}
vec3 burn(float h){ return vec3(1.,.36,.07)*smoothstep(.1,.5,h)*h*1.9+vec3(1.,.13,.02)*smoothstep(0.,.18,h)*(1.-h)*.75+vec3(1.,.72,.38)*pow(max(h,0.),4.)*2.2; }
void main(){ float k=B.y, r=length(q), a=B.z;
  if(k<.5){ float f=max(0.,1.-r); o=vec4(K.rgb*K.a*(f*f*f*.8+pow(f,12.)*2.5),0.); }                       // a glow
  else if(k<1.5){ float x=q.x*.5+.5; float f=max(0.,1.-q.y*q.y); o=vec4(K.rgb*K.a*f*f*x*x*(1.-smoothstep(.85,1.,x)),0.); }  // a spark, head first
  else if(k<2.5){ // fire: a ball that boils, tears open and goes out
    if(r>1.) discard; vec2 s=vec2(fract(B.w*7.13),fract(B.w*3.71));
    vec2 w=texture(tile,q*.16+s+a*.03).rg-.5; vec3 n=texture(tile,q*(.24-.07*a)+s+w*.32-q*a*.05).rgb; float n2=texture(tile,q*.55+s.yx+w*.5).a;
    float body=1.-smoothstep(.25,1.,r+(n.b-.5)*.85+(n2-.4)*.22);
    float hole=smoothstep(a*1.25-.38,a*1.25+.1,n.r*.75+n2*.3+(1.-r)*.10); 
    float heat=body*hole*(1.-a*.70)*clamp(.06+1.4*n.b*(.45+n2*1.2),0.,1.); float cov=smoothstep(.02,.30,body*hole);
    vec3 c=burn(heat); c=mix(c,K.rgb*(heat*heat*2.),.22*smoothstep(.3,0.,a)*step(.5,K.r));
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
  else { // a glare: a hard core with long thin arms
    float f=max(0.,1.-r); vec2 g=abs(q); float arms=exp(-g.y*46.)*pow(max(0.,1.-g.x),2.5)+exp(-g.x*60.)*pow(max(0.,1.-g.y*1.9),3.)*.6;
    o=vec4(K.rgb*K.a*(pow(f,5.)*.9+arms*1.5)+vec3(1.)*K.a*pow(f,22.)*3.,0.); }
}`;

// Bloom: halve and blur, then add back up.
export const DOWN_FS = `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float first;
void main(){ vec3 c=texture(src,uv+px*vec2(-1,-1)).rgb+texture(src,uv+px*vec2(1,-1)).rgb+texture(src,uv+px*vec2(-1,1)).rgb+texture(src,uv+px*vec2(1,1)).rgb; c*=.25;
  if(first>.5){ float b=max(c.r,max(c.g,c.b)); c*=smoothstep(.6,2.4,b); c=min(c,vec3(5.)); } o=vec4(c,1.); }`;
export const UP_FS = `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float gain;
void main(){ vec3 c=vec3(0.); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ float w=(2.-abs(float(x)))*(2.-abs(float(y))); c+=texture(src,uv+px*vec2(x,y)).rgb*w; } o=vec4(c/16.*gain,1.); }`;

// The last pass: shock waves bend it, then film. waves: x y radius strength
export const FILM_FS = `in vec2 uv; out vec4 o; uniform sampler2D scene,bloom; uniform vec4 view,w0,w1,w2; uniform float t; 
vec2 bend(vec2 p,vec4 w){ if(w.w<=0.) return vec2(0.); vec2 d=p-w.xy; float r=length(d)+1e-3; float k=(r-w.z)/(w.z*.10+5.); return d/r*exp(-k*k)*w.w; }
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 p=view.xy+vec2(uv.x,1.-uv.y)*view.zw; vec2 b=bend(p,w0)+bend(p,w1)+bend(p,w2); vec2 u=uv-vec2(b.x,-b.y)/view.zw;
  vec3 c=texture(scene,u).rgb+texture(bloom,u).rgb*.24;
  float v=length((uv-.5)*vec2(1.,.8)); c*=1.-.55*smoothstep(.35,.85,v);
  c=max(c*1.16-vec3(.0042,.0040,.0032),0.); float top=max(c.r,max(c.g,c.b)); c=mix(c,vec3(top),smoothstep(2.5,14.,top)*.45); // the hottest light goes white
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=clamp(mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.16),0.,1.); c=pow(c,vec3(1./2.05));
  c+=(h(gl_FragCoord.xy+fract(t*.618)*91.)-.5)*.018; o=vec4(c,1.); }`;

// Numbers and bars, over everything. a: x y half sizes, b: digit (-1 a bar), c: colour
export const TEXT_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 q; flat out vec4 B,K; flat out vec2 sz; ${PLACE}
void main(){ q=corner(); B=b;K=c; sz=a.zw; gl_Position=place(a.xy+q*a.zw); }`;
export const TEXT_FS = `in vec2 q; flat in vec4 B,K; flat in vec2 sz; out vec4 o; uniform sampler2D glyphs; uniform float dot1;
void main(){ if(B.x<-.5){ vec2 d=abs(q)*sz-sz+sz.y; float r=length(max(d,0.))-sz.y; float a=smoothstep(dot1*.7,-dot1*.7,r)*K.a; o=vec4(K.rgb*a,a); return; }
  vec2 g=texture(glyphs,vec2((B.x+q.x*.5+.5)/10.,q.y*.5+.5),-.5).rg; float in1=smoothstep(.3,.7,g.r), ed=smoothstep(.05,.8,g.g)*.82; float a=max(in1,ed); o=vec4(K.rgb*in1,a)*K.a; }`;
