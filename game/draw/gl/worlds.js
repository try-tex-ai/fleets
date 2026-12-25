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

import { TAU, WHO, FIRE, SUN, hash, clamp, ease, NOISE, SUNP, FULL_VS, PLACE } from './shared.js';

// What each planet of the map is made of: 0 seas, 1 black crust over fire,
// 2 a banded storm world, 3 ice, 4 dunes, 5 cratered rock.
const KIND = [0, 3, 4, 5, 1, 3, 4, 5, 2];

// --- the sky ---

// The space behind it all, drawn once for each view. Alpha is how much dust
// there is for the battle to light up.
const SKY_FS = `in vec2 uv; out vec4 o; uniform vec4 view; uniform float dot1; ${NOISE}${SUNP}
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
const BACK_FS = `in vec2 uv; out vec4 o; uniform sampler2D sky,light,tile; uniform vec4 view; uniform float t,bolts; ${NOISE}
void main(){ vec4 s=texture(sky,uv); vec3 l=texture(light,uv).rgb;
  vec2 p=view.xy+vec2(uv.x,1.-uv.y)*view.zw;
  float a=texture(tile,p/430.+vec2(t*.00006,-t*.00003)).b, b=texture(tile,p/170.+vec2(-t*.00011,t*.00005)).r;
  float haze=smoothstep(.35,.8,a)*(.4+b);
  l=l/(1.+l*.22);
  vec3 bolt=vec3(0.); for(int i=0;i<3;i++){ float u=t/97.+float(i)*.37+9., n=floor(u), f=fract(u); vec2 at=vec2(h21(vec2(n,float(i)))*1280.,585.+130.*h21(vec2(n,float(i)+4.)));
    vec2 d=(p-at)/vec2(95.,34.); bolt+=vec3(.40,.60,1.)*exp(-dot(d,d))*exp(-f*9.)*(.5+.5*sin(f*95.))*step(.35,h21(vec2(n,float(i)+8.))); }
  l+=bolt*22.*bolts*s.a*smoothstep(520.,600.,p.y);
  o=vec4(s.rgb*(.82+.36*haze)+l*(.010+s.a*.20+haze*.10),1.); }`;

// --- the planets ---

// Planets. a: x y radius kind, b: whose, whose before, ticks since taken, -
// c: heat of the siege, shield, seed, -
const PLANET_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
out vec2 q; flat out vec4 A,B,D; ${PLACE}
void main(){ q=corner()*2.6; A=a;B=b;D=c; gl_Position=place(a.xy+q*a.z); }`;
const PLANET_FS = `in vec2 q; flat in vec4 A,B,D; out vec4 o; uniform sampler2D light,tile; uniform vec4 view; uniform float t,dot1; ${NOISE}${SUNP}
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
  // A raised shield: a shell of plates. Its mark and its time are in marks.js.
  if(D.y>.01){ float d=r*R-R, an=atan(q.x,-q.y)/6.28318+.5, s=d-20., in2=step(s,0.); vec2 hx=vec2(an*24.,(d+3.)/7.); hx.x+=.5*step(.5,fract(hx.y*.5)); vec2 e=abs(fract(hx)-.5); float seams=smoothstep(.40,.48,max(e.x,e.y));
    float sheen=.55+.45*sin(an*12.57+t*.03); col+=side*D.y*(exp(-abs(s)*1.1)*(1.4+sheen)+in2*exp(s*.13)*(.16+.55*seams*sheen)*smoothstep(4.,9.,d)); }
  o=vec4(col,al); }`;

// A planet's fall: glare, sparks, fire and rings. These began as battle.js's
// own, and are apart so that either can change alone.
// a: x y half sizes, b: turn, kind, age, seed, c: colour, strength
const FALL_VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 q; flat out vec4 B,K; flat out vec2 at,sz; ${PLACE}
void main(){ q=corner(); float s=sin(b.x),co=cos(b.x); vec2 g=q*a.zw; at=a.xy; sz=a.zw; B=b;K=c; gl_Position=place(a.xy+vec2(co*g.x-s*g.y,s*g.x+co*g.y)); }`;
const FALL_FS = `in vec2 q; flat in vec4 B,K; flat in vec2 at,sz; out vec4 o; uniform sampler2D tile;
vec3 burn(float h){ return vec3(1.,.36,.07)*smoothstep(.1,.5,h)*h*1.9+vec3(1.,.13,.02)*smoothstep(0.,.18,h)*(1.-h)*.75+vec3(1.,.72,.38)*pow(max(h,0.),4.)*2.2; }
void main(){ float k=B.y, r=length(q), a=B.z;
  if(k<.5){ // a glare: a hard core with long thin arms
    float f=max(0.,1.-r); vec2 g=abs(q); float arms=exp(-g.y*46.)*pow(max(0.,1.-g.x),2.5)+exp(-g.x*60.)*pow(max(0.,1.-g.y*1.9),3.)*.6;
    o=vec4(K.rgb*K.a*(pow(f,5.)*.9+arms*1.5)+vec3(1.)*K.a*pow(f,22.)*3.,0.); }
  else if(k<1.5){ float x=q.x*.5+.5; float f=max(0.,1.-q.y*q.y); o=vec4(K.rgb*K.a*f*f*x*x*(1.-smoothstep(.85,1.,x)),0.); } // a spark, head first
  else if(k<2.5){ // fire: a ball that boils, tears open and goes out
    if(r>1.) discard; vec2 s=vec2(fract(B.w*7.13),fract(B.w*3.71));
    vec2 w=texture(tile,q*.16+s+a*.03).rg-.5; vec3 n=texture(tile,q*(.24-.07*a)+s+w*.32-q*a*.05).rgb; float n2=texture(tile,q*.55+s.yx+w*.5).a;
    float body=1.-smoothstep(.25,1.,r+(n.b-.5)*.85+(n2-.4)*.22);
    float hole=smoothstep(a*1.25-.38,a*1.25+.1,n.r*.75+n2*.3+(1.-r)*.10); 
    float heat=body*hole*(1.-a*.70)*clamp(.06+1.4*n.b*(.45+n2*1.2),0.,1.); float cov=smoothstep(.02,.30,body*hole);
    vec3 c=burn(heat); c=mix(c,K.rgb*(heat*heat*2.),.22*smoothstep(.3,0.,a)*step(.5,K.r));
    vec3 soot=vec3(.040,.030,.028)*2.;
    o=vec4((c*K.a+soot*(1.-heat))*cov,cov*(.35+.5*a)); }
  else { // a ring of pressure, thin and broken
    float w=K.a, an=atan(q.y,q.x); float tear=smoothstep(.30,.68,texture(tile,vec2(an*.318+B.w,B.w)).r)*1.5; float e=(r-.93)*sz.x; float g=exp(-abs(e)/clamp(sz.x*.022*(1.+a),.7,1.9))+.10*pow(min(r/.93,1.),5.)*step(r,.93)*(1.-a);
    vec2 wp=at+q*sz; float web=texture(tile,wp/150.).b*texture(tile,wp/47.+.3).r*3.2; tear*=mix(1.,web*web,min(1.,sz.x/110.));
    o=vec4(K.rgb*w*g*tear*step(r,1.),0.); }
}`;

// --- what is remembered from tick to tick: plain data, no screen ---

const SWEEP = 260; // ticks the fall of a planet goes on for

// taken[planet]: {t, from}. siege[planet]: 0 to 1, how it burns. falls: the
// planets that fell lately.
export const remember = () => ({ taken: {}, siege: {}, falls: [] });

export function follow(memory, state, events, t) {
  for (const e of events) {
    if (e.type !== 'captured') continue;
    const p = state.planets[e.planet];
    memory.taken[e.planet] = { t, from: WHO[e.from] };
    memory.falls.push({ t, x: p.x, y: p.y, r: p.radius, side: WHO[e.to], n: e.planet * 7 + t });
  }
  memory.falls = memory.falls.filter((f) => t - f.t < SWEEP);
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

// The camera: the part of the map to show, [x, y, width, height], or null for
// all of it. Asked before every frame when no finger is down and motion is
// welcome; a touch ends whatever it says at once. A zoom is for the start
// (screen 'title'), the end ('end', or frame.over: ticks since the last
// blow), and quiet moments. There is none yet.
export function camera(/* frame, memory */) {
  return null;
}

// --- drawing ---

const GLARE = 0, SPARK = 1, BALL = 2, RING = 3;

export function create(kit) {
  const { program, target, into, full, quads, blend } = kit;
  const P = {
    sky: program(FULL_VS, SKY_FS), back: program(FULL_VS, BACK_FS),
    planet: program(PLANET_VS, PLANET_FS), fall: program(FALL_VS, FALL_FS),
  };
  const planets = quads(3, 32), fire = quads(3, 80), sparks = quads(3, 700);
  let sky = null, skyFor = '';

  // A planet changes hands: rings torn through the dust, fire where it was
  // first hit, and light on everything.
  function falls(f, a, frame) {
    const { x, y, r } = f, { lights, reduced } = frame;
    const c = FIRE[f.side], k = Math.exp(-a / 26) * (reduced ? 0.3 * clamp(a / 20) : 1), w = c.map((v) => v * 0.8 + 0.2);
    lights.add(x, y, r * 9, 0, w[0] * 5 * k, w[1] * 5 * k, w[2] * 5 * k, 0);
    if (a < 34 && !reduced) sparks.add(x, y, r * 5.5, r * 3.2, 0, GLARE, 0, 0, ...w, 3.2 * (1 - a / 34) ** 2);
    for (const [lag, size, power, life, flat] of [[0, 8.5, 6, 100, 0.34], [5, 5.6, 2.6, 60, 0.34], [0, 3.4, 1.7, 34, 1]]) {
      const b = a - lag;
      if (b >= 0 && b < life) { const s = r * (1 + size * ease(b / life)); sparks.add(x, y, s, s * flat, 0.12, RING, b / life, f.n % 7 / 7 + lag, ...w, power * (1 - b / life) ** 1.5); }
    }
    for (let i = 0; i < 70; i++) {
      const life = 45 + 100 * hash(f.n, i), g = hash(f.n, 100 + i) * TAU, m = r + r * (1 + 4 * hash(f.n, 200 + i) ** 2) * ease(a / life), q = 1 - a / life;
      if (q > 0) sparks.add(x + Math.cos(g) * m, y + Math.sin(g) * m, 2 + 8 * q * q, 0.8, g, SPARK, 0, 0, ...w, 5 * q);
    }
    for (let i = 0; i < 9; i++) {
      const b = a - i * 3, g = hash(f.n, 300 + i) * TAU, m = r * (0.5 + 0.5 * hash(f.n, 310 + i));
      if (b >= 0 && b < 46) { const s = r * 0.42 * (0.4 + 0.6 * ease(b / 30)); fire.add(x + Math.cos(g) * m, y + Math.sin(g) * m, s, s, g, BALL, b / 46, hash(f.n, 320 + i), ...c, 1.2); }
    }
    if (a < 70) frame.waves.push([x, y, r + r * 5.6 * ease(a / 85), 12 * (1 - a / 70)]);
  }

  return {
    // The canvas has another size: the sky is drawn once, as fine as this.
    resize(w, h) {
      sky?.drop();
      sky = target(w, h);
      skyFor = '';
    },

    // Fills this file's lists and adds its light. Its own targets may be
    // drawn here too.
    stage(frame, memory) {
      const { state, t, view, lights } = frame;
      planets.clear(); fire.clear(); sparks.clear();
      for (const p of state.planets) {
        const who = WHO[p.owner], took = memory.taken[p.id], burns = memory.siege[p.id] ?? 0;
        planets.add(p.x, p.y, p.radius, KIND[p.id] ?? 5, who, took ? took.from : who, took ? t - took.t : 999, 0, burns, p.shield ? 1 : 0, p.id * 0.77 + 0.3, 0);
        const c = FIRE[who], k = p.owner === 'neutral' ? 0.03 : 0.3;
        lights.add(p.x, p.y, p.radius * 4.6, 0, c[0] * k, c[1] * k, c[2] * k, 0);
        if (burns > 0) lights.add(p.x, p.y, p.radius * 3, 0, 1.6 * burns, 0.6 * burns, 0.15 * burns, 0);
      }
      for (const f of memory.falls) falls(f, t - f.t, frame);
      planets.send(); fire.send(); sparks.send();
      if (skyFor !== view.join()) { // costly: a camera that moves draws it for every frame
        skyFor = view.join();
        into(sky); blend('off');
        P.sky.use({ view, dot1: view[2] / sky.w });
        full();
      }
    },

    // First of all: the sky, then the planets.
    under({ view, light, tile, t, dot1, reduced }) {
      blend('off');
      P.back.use({ sky: sky.tex, light, tile, view, t, bolts: reduced ? 0 : 1 });
      full();
      blend('over');
      P.planet.use({ view, light, tile, t, dot1 });
      planets.draw();
    },

    // Last of all, over the ships: a planet's fall.
    over({ view, tile }) {
      blend('over');
      P.fall.use({ view, tile });
      fire.draw(); sparks.draw();
    },
  };
}
