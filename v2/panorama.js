/* MeteoAle 2 · Panorama
   Colora con la scheda grafica (WebGL2) i monti calcolati da orizzonte.js: sole e ombre veri, neve dalla quota giusta,
   foschia, nuvole, pioggia e neve che cadono, luna e stelle dove sono davvero. */
import { luce, clamp, liscio } from "./luce.js";
import { tavola } from "./rumore.js";

const VS_PIENO = `#version 300 es
const vec2 P[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
void main(){ gl_Position=vec4(P[gl_VertexID],0.,1.); }`;

/* rumore: una tavola di numeri a caso letta con interpolazione morbida */
const RUMORE = `
uniform sampler2D uN;
float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return textureLod(uN,(i+f+.5)/256.,0.).r; }
vec2 n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return textureLod(uN,(i+f+.5)/256.,0.).rg; }
float fbm(vec2 p,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*n1(p); p=mat2(1.6,1.2,-1.2,1.6)*p+17.3; a*=.5; } return s; }
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
`;

/* ombra portata: si cammina dal punto verso il sole e si guarda se un monte lo copre */
const OMBRA = `float ter(vec2 p){ return textureLod(uG,p/(2.*uGr.x)+.5,0.).r; }
float ombra(vec3 p){
  if(uL.z<-.045) return 0.;
  float el=uL.z/max(length(uL.xy),1e-3); vec2 dir=normalize(uL.xy);
  float s=90.,k=1.;
  for(int i=0;i<44;i++){
    vec2 q=p.xy+dir*s; if(abs(q.x)>uGr.x||abs(q.y)>uGr.x) break;
    float h=p.z+s*el+s*s*6.83e-8; if(h>uQV) break;
    k=min(k,(h-ter(q)+12.)/(14.+s*.010)); if(k<=0.) return 0.;
    s*=1.155; }
  return smoothstep(0.,1.,k);
}`;

/* ---------- 1. i monti: un punto del foglio = un punto di terreno vero ---------- */
const FS_MONTI = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
uniform usampler2D uF; uniform sampler2D uG;
uniform int uC0, uC, uR; uniform vec4 uGr;             /* griglia: mezzo lato, passo, -, - */
uniform float uE0, uE1, uOcc, uQV;
uniform vec3 uL, uLc, uAmb, uNeb; uniform vec3 uAnti, uVerso; uniform float uSolAz, uFosc, uFoscB;
uniform float uNeve, uNeveQ, uNeveV, uNeveK, uBosco, uStag, uCarico, uNotte, uGrig, uChiazze, uT; uniform int uNP; uniform vec4 uPa[24];
${RUMORE}
layout(location=0) out vec4 oC; layout(location=1) out vec4 oQ;
const float RAD=.017453292;
vec3 toni(vec3 c){ return 1.-exp(-c*1.18); }
${OMBRA}
void main(){
  ivec2 g=ivec2(gl_FragCoord.xy); int c=((uC0+g.x)%uC+uC)%uC;
  uvec4 t=texelFetch(uF,ivec2(c,g.y),0);
  if(t.r==0u){ /* cielo: porto comunque il colore del monte sotto, così il bordo sfuma pulito */
    oC=vec4(0.); oQ=vec4(0.); return; }
  float az=(float(c)+.5)/float(uC)*360.*RAD, d=exp(4.6051702+float(t.r)/65535.*7.6009025), q=float(t.g)*.1-100.;
  vec3 n; n.xy=(vec2(t.ba)-32768.)/32767.; n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
  vec2 w=vec2(sin(az),cos(az))*d; float giu=d*d*6.83e-8;
  float px=d*360.*RAD/float(uC);                                             /* quanto terreno sta in un punto (m) */
  /* grana della roccia e dei boschi: solo quella che si può vedere a questa distanza */
  float ripido=1.-n.z, mu=smoothstep(.20,.42,ripido); vec2 wp=w+vec2(q*.83,-q*.61);   /* sulle pareti la grana segue anche la quota */
  float g1=n1(w/900.)-.5, g2=n1(w/310.+9.)-.5, g3=mix(n1(w/105.+31.),n1(wp/105.+31.),mu)-.5, g4=mix(n1(w/36.+57.),n1(wp/36.+57.),mu)-.5, g5=mix(n1(w/13.+71.),n1(wp/13.+71.),mu)-.5;
  float v3=smoothstep(105.,26.,px), v4=smoothstep(36.,9.,px), v5=smoothstep(13.,3.2,px);
  float fine=g3*.5*v3+g4*.35*v4+g5*.3*v5;
  /* roccia: strati quasi orizzontali come nella dolomia, visti sulle pareti */
  float muro=smoothstep(.16,.45,ripido);
  float str=((n1(vec2(q/38.+g1*2.6,g2*4.+w.x/900.))-.5)*.55*smoothstep(60.,16.,px)+(n1(w/27.+vec2(q,-q)/420.)-.5)*.75*smoothstep(34.,9.,px)+(n1(w/70.+vec2(q,-q)/300.+4.)-.5)*.65*smoothstep(80.,24.,px))*muro;
  vec3 N=normalize(n+vec3(g2*.30+g3*.42*v3+g4*.34*v4, g1*.30-g3*.36*v3+g5*.22*v5, 0.)*(.25+ripido*1.25));
  /* ---- che cosa c'è su quel punto ---- */
  float lim=uBosco+g1*240.+g2*170.-n.y*120.;                                    /* limite del bosco, più alto a sud */
  float quotaR=smoothstep(lim+60.,lim+420.,q+fine*160.);
  float roccia=clamp(smoothstep(.30,.46,ripido+fine*.18)*smoothstep(uBosco-1050.,uBosco-350.,q+g2*300.)+quotaR*smoothstep(.10,.26,ripido+g2*.2)+smoothstep(lim+420.,lim+760.,q),0.,1.);
  float fondo=smoothstep(uOcc+470.,uOcc+130.,q+g1*220.);                       /* fondovalle: lì comandano prati e campi */
  float piano=smoothstep(.055,.012,ripido)*fondo;
  /* bosco: copre i versanti, lascia prati dove è piano e qualche radura; il bordo è frastagliato */
  float vb=g1*.55+g2*.75+(g3*.60*v3+g4*.45*v4+g5*.3*v5)+smoothstep(.010,.10,ripido)*.60-.17-piano*.42+(1.-fondo)*.22;
  float bosco=smoothstep(-.03,.05,vb)*(1.-smoothstep(lim-50.,lim+40.,q+fine*160.))*(1.-smoothstep(.40,.56,ripido+fine*.12));
  /* prati e campi, con la stagione */
  vec2 cam=mat2(.8,.6,-.6,.8)*w/vec2(190.,120.)+vec2(g1,g2)*1.2; float zolla=h1(floor(cam)), zol2=h1(floor(cam)+7.);
  vec3 prato=mix(vec3(.128,.142,.056),vec3(.110,.188,.052),uStag);
  prato=mix(prato,mix(vec3(.190,.150,.082),vec3(.215,.215,.085),uStag),step(.62,zolla)*piano*.85)*(1.+(zol2-.5)*.38*piano+fine*.55);
  prato=mix(prato,mix(vec3(.225,.200,.120),vec3(.165,.200,.085),uStag),smoothstep(lim-250.,lim+250.,q)*.85);
  float latif=smoothstep(uBosco-600.,uBosco-1050.,q+g2*520.+g3*260.*v3);        /* in basso boschi di latifoglie: d'inverno bruni */
  vec3 bo=mix(vec3(.018,.044,.034),mix(vec3(.098,.076,.060),vec3(.042,.102,.026),uStag),latif*.80);
  bo*=1.+(g3*.55*v3+g4*1.25*v4+g5*1.35*v5)+g2*.30; bosco*=mix(1.,smoothstep(700.,2600.,d),.55*(1.-smoothstep(.05,.22,vb)))*smoothstep(650.,1250.,d);   /* vicino a casa il bosco sono alberi veri, non una macchia */
  vec3 ro=mix(vec3(.44,.385,.33),vec3(.60,.55,.49),clamp(.5+g1+str*1.6,0.,1.))*(1.+str*.95+fine*.75);
  vec3 a=mix(prato,bo,bosco); a=mix(a,ro,roccia);
  /* paesi veri: case come puntini chiari di giorno, luci calde di notte */
  float ab=0.,vic=0.; for(int i=0;i<uNP;i++){ vec2 z=w-uPa[i].xy; float r2=dot(z,z)/(uPa[i].z*uPa[i].z); if(r2<6.){ float f=exp(-r2*1.6); ab=max(ab,f*uPa[i].w); vic=max(vic,f); } }
  ab*=smoothstep(900.,2400.,d); float casa=0.;
  if(ab>.02){ vec2 k=floor(w/26.),kf=fract(w/26.); float r1=h1(k),r2=h1(k+3.7),corpo=step(.16,kf.x)*step(kf.x,.86)*step(.22,kf.y)*step(kf.y,.84); casa=step(1.-ab*.55,r1)*(1.-smoothstep(.10,.22,ripido))*mix(1.,corpo,smoothstep(9.,4.,px));
    vec3 tetto=mix(vec3(.62,.57,.50),vec3(.36,.17,.11),step(.52,r2)); a=mix(a,tetto,casa*.9); bosco*=1.-casa; }
  /* ---- neve ---- */
  float qn=q+g1*170.+g2*150.+fine*150.-n.y*110.;
  float ne=smoothstep(uNeveQ-90.,uNeveQ+130.,qn)*uNeve;
  ne=max(ne,uNeveV*(1.-smoothstep(1200.,9000.,d)*.0));
  float tiene=1.-smoothstep(.36,.62,ripido+fine*.42+str*.55+g2*.14);                  /* sulle pareti non si ferma */
  float neB=mix(.34,.80,uCarico)*(.75+fine*1.2);                               /* nel bosco si vede tra gli alberi */
  float nn=clamp(ne*mix(tiene,neB,bosco*(1.-roccia)),0.,1.);
  a=mix(a,vec3(.90,.93,.97)*(1.+fine*.10),nn);
  /* ---- luce ---- */
  float nl=dot(N,uL), nl0=dot(n,uL);
  float om=nl0>-.12&&uLc.r+uLc.b>.004?ombra(vec3(w,q+4.)):0.;
  float chi=uChiazze>.01?mix(1.,smoothstep(.40+.22*(uChiazze-.5),.56+.22*(uChiazze-.5),fbm(w/3600.+uT*.0,4)),smoothstep(.04,.22,uChiazze)):1.;
  float lit=chi*smoothstep(-.02,.20,nl)*(.42+.58*clamp(nl*1.15,0.,1.))*om;          /* stacco netto luce/ombra, da manifesto */
  float vol=.60+.40*n.z+.42*dot(N.xy,normalize(vec2(-.75,.45)));
  vec3 c0=a*(uLc*lit+uAmb*vol*(1.-bosco*.12))*mix(1.,uNeveK,nn);
  c0=toni(c0);
  c0=mix(c0,dot(c0,vec3(.25,.55,.20))*vec3(.66,.86,1.32),uNotte*.72);            /* di notte l'occhio non vede i colori */
  /* ---- aria in mezzo ---- */
  float da=abs(mod(az/RAD-uSolAz+540.,360.)-180.), lato=smoothstep(140.,15.,da);
  vec3 neb=mix(uNeb,mix(uAnti,uVerso,lato*lato),.55);
  float bassa=clamp(1.-(q-uOcc)/900.,0.,1.);
  float T=exp(-d/uFosc-d*bassa*bassa/uFoscB);
  c0=mix(neb,c0,T);
  c0+=vec3(.95,.50,.20)*ab*.060*uNotte*mix(.35,1.,T);
  oC=vec4(pow(c0,vec3(1./2.2)),1.);
  oQ=vec4(clamp((q-uOcc+200.)/3800.,0.,1.),float(t.r)/65535.,nn,1.);
}`;

/* ---------- 2. il cielo, a bassa risoluzione (è tutto morbido) ---------- */
const GEO = `
uniform vec2 uRes; uniform float uAz, uSx, uSy, uHy, uA;
float eDa(float y){ float t=y-uHy; return t>0.?-uA/uSy*log(max(1e-4,1.-t/uA)):t/uSy; }
`;
const FS_CIELO = `#version 300 es
precision highp float;
${GEO}${RUMORE}
uniform vec3 uZen,uMez,uAnti,uVerso,uNuvL,uNuvO,uAlteC,uSoleC,uNeb; uniform float uSolAz,uSolEl,uT,uBasse,uMedie,uAlte,uGrig,uGiorno,uNebbia,uTempo,uCintura,uRosa,uLampo;
uniform vec2 uVento; uniform vec3 uSolPos; uniform vec4 uLibero; uniform float uTesto;
out vec4 o; const float RAD=.017453292;
void main(){
  vec2 f=gl_FragCoord.xy*uSolPos.z; float az=uAz+(f.x-uRes.x*.5)/uSx, e=eDa(f.y), v=clamp((f.y-uHy)/(uRes.y-uHy),0.,1.);
  float da=abs(mod(az-uSolAz+540.,360.)-180.), lato=smoothstep(150.,8.,da); lato*=lato;
  vec3 hor=mix(uAnti,uVerso,lato);
  vec3 c=mix(hor,uMez,smoothstep(0.,.46,v)); c=mix(c,uZen,smoothstep(.22,1.,v));
  /* cintura di Venere: fascia rosa sopra l'ombra della Terra, dalla parte opposta al sole */
  float ci=uCintura*(1.-lato)*(1.-uGrig);
  c=mix(c,vec3(.80,.36,.40),ci*.34*exp(-pow((v-.20)/.11,2.))); c=mix(c,vec3(.13,.17,.32),ci*.30*smoothstep(.12,.0,v));
  /* alone del sole */
  vec2 ds=(f-uSolPos.xy)/uRes.x; float r=length(ds);
  float su=smoothstep(-6.,1.,uSolEl)*(1.-uGrig*.9);
  c+=uSoleC*su*(.32*exp(-r*r*16.)+.55*exp(-r*r*140.));
  /* nuvole: tre strati su un soffitto in prospettiva. La mappa è conforme: vicino all'orizzonte le nuvole sono piccole e fitte,
     in alto grandi, ma mai stirate */
  vec2 az2=vec2(sin(az*RAD),cos(az*RAD)), so=vec2(sin(uSolAz*RAD),cos(uSolAz*RAD)); float yy=max(0.,f.y-uHy)/uSx*RAD;
  float su2=mix(-.6,1.,smoothstep(-1.,14.,uSolEl));                             /* sole alto: chiare sopra; sole radente: chiare sotto */
  float via=max(0.,(f.x-uLibero.x)/(uLibero.y-uLibero.x));                      /* sugli schermi larghi le parole stanno a sinistra: più a destra il cielo resta com'è */
  float alto=smoothstep(.24,.80,v)*(1.-smoothstep(0.,1.,via)), giu=smoothstep(.0,.045,v), rado=giu*mix(1.,.45,alto*(1.-smoothstep(.45,.8,uBasse+uMedie*.5))*(1.-uTesto));   /* dietro al testo le nuvole sparse si diradano; sull'orizzonte e sotto non ce ne sono */
  if(uAlte>.02){ float r=exp(-yy*2.1); vec2 p=az2*r*3.1+uVento*uT*.0010; vec2 wd=normalize(uVento+vec2(.013,.007));
    vec2 q=vec2(dot(p,wd)*.55,dot(p,vec2(-wd.y,wd.x))*2.1); q+=(n2(p*1.7+3.)-.5)*.75;
    float n=fbm(q*2.3+40.,5); float a=smoothstep(mix(.58,.30,uAlte),mix(.84,.66,uAlte),n)*mix(.55,.88,uAlte)*mix(.35,1.,smoothstep(.0,.14,v))*mix(1.,rado,.6);
    c=mix(c,mix(uAlteC,c,.10),a*mix(1.,.42,alto*(1.-uTesto))); }
  if(uMedie>.02){ float r=exp(-yy*1.75); vec2 p=az2*r*7.5+uVento*uT*.0032+21.; vec2 q=p+(n2(p*1.1)-.5)*.55; vec2 qs=q-az2*r*.30*su2+so*.10;
    float n=fbm(q*1.15,5), m=fbm(qs*1.15,4); float t=mix(.61,.27,uMedie);
    float a=smoothstep(t,t+.13,n)*rado; float l=clamp(.52+(n-m)*2.6,0.,1.);
    vec3 cn=mix(uNuvO,uNuvL,.30+.70*l); if(uTesto<.5) cn=mix(cn,mix(uZen*1.6,uNuvO*.52,.32)*(.88+.3*l),alto*.85); c=mix(c,cn,a*.88); }
  if(uBasse>.02){ float r=exp(-yy*1.35); vec2 p=az2*r*5.2+uVento*uT*.0046+63.; vec2 q=p+(n2(p*1.3+7.)-.5)*.42; vec2 qs=q-az2*r*.26*su2+so*.09;
    float n=fbm(q,6)*.86+.14*n1(q*7.), m=fbm(qs,5)*.86+.07; float t=mix(.60,.14,pow(uBasse,.8));
    float a=smoothstep(t,t+mix(.07,.20,uBasse),n)*rado; float l=clamp(.50+(n-m)*3.0,0.,1.);
    float sp=smoothstep(t+.02,t+.40,n);                                          /* dove è spessa è più scura */
    vec3 cn=mix(mix(uNuvO,uNuvL,.30),uNuvL,l); cn=mix(cn,uNuvO*mix(1.04,.88,sp),mix(.18,.62,uGrig)*(1.-l*.6)*sp+uGrig*.18);
    if(uTesto<.5) cn=mix(cn,mix(uZen*1.6,uNuvO*.50,.34)*(.86+.34*l),alto*.88);
    c=mix(c,cn,a*mix(.97,1.,uBasse)*mix(1.,.80,alto*(1.-uTesto))); }
  if(uTempo>.01){ float r=exp(-yy*1.3); float n=fbm(az2*r*3.4+uVento*uT*.006+5.,5); c*=1.-uTempo*.46*smoothstep(.34,.66,n)*smoothstep(0.,.3,v); c+=vec3(.60,.66,.90)*uLampo*smoothstep(.32,.72,n)*.8; }
  c=mix(c,uNeb*mix(.97,1.03,v),uNebbia*.97);
  /* testo sempre leggibile: dove c'è il testo il cielo resta sotto (testo bianco) o sopra (testo scuro) una certa chiarezza */
  float lu=dot(c,vec3(.2126,.7152,.0722)), zona=1.-smoothstep(0.,1.,length(vec2(via,max(0.,(.58-v)/.42))));
  zona=max(zona,.8*(1.-smoothstep(0.,.45,length(f-uLibero.zw)/uRes.y)));                    /* e intorno al pulsante delle impostazioni */
  if(uTesto<.5){ float mx=.95*pow(.179,zona), x4=lu/mx; x4*=x4; x4*=x4; float k=pow(1.+x4,-.25); vec3 z=uZen*lu/max(1e-4,dot(uZen,vec3(.2126,.7152,.0722))); c=mix(c,z,(1.-k)*.8)*k; }   /* scurendosi prendono la tinta del cielo: grigie sembrerebbero fumo */
  else { float mn=.37*zona; c+=(vec3(.93,.98,1.05)*max(0.,mn-lu))*.9; }
  o=vec4(pow(max(c,0.),vec3(1./2.2)),1.);
}`;

/* ---------- 3. sullo schermo ---------- */
const FS_FONDO = `#version 300 es
precision highp float; uniform sampler2D uS; uniform vec2 uRes; uniform float uT; out vec4 o;
float h1(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec3 c=texture(uS,gl_FragCoord.xy/uRes).rgb; c+=(h1(gl_FragCoord.xy)-.5)/170.; o=vec4(c,1.); }`;
const FS_SCHERMO = `#version 300 es
precision highp float;
${GEO}${RUMORE}
uniform sampler2D uM,uQ; uniform float uCgr,uC0f,uLarg,uAlt,uE0,uE1;           /* colonne per grado, prima colonna, misure del foglio */
uniform float uBasse,uBaseN,uOcc,uT,uNebbia,uFoscV,uUmido; uniform vec2 uVento; uniform vec3 uNuvL,uNuvO,uNeb;
out vec4 o;
void main(){
  vec2 f=gl_FragCoord.xy; float gz=uAz+(f.x-uRes.x*.5)/uSx, e=eDa(f.y);
  vec2 uv=vec2((gz*uCgr-uC0f)/uLarg,(max(e,uE0+.02)-uE0)/(uE1-uE0)); if(uv.y>1.){ discard; }
  vec4 m=texture(uM,uv), q=texture(uQ,uv); if(m.a<.02) discard;
  float a=smoothstep(.22,.78,m.a); vec3 c=pow(m.rgb/m.a,vec3(2.2)); q/=m.a;
  float alt=q.r*3800.-200.+uOcc, d=exp(4.6051702+q.g*7.6009025);
  /* il prato sotto i piedi: il calcolo dei monti parte da 180 m, più vicino si stende un prato in prospettiva invece di stirare l'ultimo punto */
  float qua=e<-1.5?max(smoothstep(235.,186.,d),smoothstep(uE0+.8,uE0-.4,e)):0.;
  if(qua>.001){ float r=gz*.017453292, dp=35./tan(-e*.017453292); vec2 w=vec2(sin(r),cos(r))*dp; vec3 p=vec3(0.); for(int i=-3;i<=3;i++){ vec4 z=texture(uM,uv+vec2(float(i)*14./uLarg,.004)); p+=pow(z.rgb/max(z.a,.02),vec3(2.2)); }
    c=mix(c,p/7.*(1.+(n1(w/26.)-.5)*.16+(n1(w/7.+9.)-.5)*.13+(n1(w/2.2+31.)-.5)*.10*smoothstep(150.,60.,dp)),qua); }
  /* nuvole basse che avvolgono le cime: di quello che sta dentro resta un'ombra leggera, così d'inverno si capisce che i monti ci sono */
  float k=0.; if(uBasse>.03){ vec2 p=vec2(gz*.42,alt/420.)+vec2(uVento.x*uT*.010,-uT*.004); float n=fbm(p*vec2(.55,1.),5), n3=n1(vec2(gz*.13+uT*.004,3.));
    float dentro=smoothstep(uBaseN-230.+n*420.,uBaseN+120.+n*420.,alt+n3*160.);
    k=dentro*smoothstep(.02,.42,uBasse-.30+n*.55); }
  /* stracci di umidità sui versanti quando ha appena piovuto o l'aria è satura */
  if(uUmido>.03){ vec2 p=vec2(gz*.30+uT*.006*(uVento.x+.3),alt/170.); float n=fbm(p,5), fa=smoothstep(uOcc+60.,uOcc+300.,alt)*smoothstep(uOcc+1250.,uOcc+520.,alt)*smoothstep(1500.,4500.,d);
    c=mix(c,mix(uNeb,uNuvL,.35),smoothstep(.46,.82,n)*fa*uUmido*.80); }
  float neb=(1.-exp(-max(0.,d-90.)/uFoscV))*uNebbia; c=mix(c,uNeb,min(neb,.965));
  o=(vec4(pow(c,vec3(1./2.2)),1.)*(1.-k)+vec4(pow(uNuvO*.16,vec3(1./2.2)),1.)*k*.125)*a;
}`;

/* sole, luna, stelle, luci dei paesi */
const VS_STELLE = `#version 300 es
layout(location=0) in vec4 aP; uniform vec2 uRes; uniform float uT,uDpr,uK; out float vA; out float vC;
void main(){ gl_Position=vec4(aP.xy/uRes*2.-1.,0.,1.); float m=aP.z; float g=clamp(2.5-m*.38,.9,3.6);
  gl_PointSize=(g+1.2)*uDpr; vA=uK*clamp(1.45-m*.20,.34,1.)*(.86+.14*sin(uT*(1.3+aP.w*2.)+aP.w*40.)); vC=aP.w; }`;
const FS_STELLE = `#version 300 es
precision mediump float; in float vA; in float vC; out vec4 o;
void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,r); a*=a; vec3 c=mix(vec3(.78,.86,1.),vec3(1.,.93,.82),step(.7,vC)); o=vec4(c*a*vA,0.); }`;
const VS_QUAD = `#version 300 es
uniform vec2 uRes,uPos; uniform float uRag; out vec2 vP;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vP=q; gl_Position=vec4((uPos+q*uRag)/uRes*2.-1.,0.,1.); }`;
const FS_LUNA = `#version 300 es
precision highp float; in vec2 vP; uniform float uLuce,uAng,uK,uBassa,uFase; ${RUMORE} out vec4 o;
void main(){ vec2 p=vP*2.6; float r=length(p); float al=exp(-(r-1.)*1.5)*.20*uK*uLuce*step(1.,r)+0.;
  vec3 tinta=mix(vec3(1.,.985,.94),vec3(1.,.80,.55),uBassa);
  if(r<1.04){ float s=sin(uAng),c=cos(uAng); vec2 q=vec2(c*p.x-s*p.y,s*p.x+c*p.y);          /* q.y verso il sole */
    float z=sqrt(max(0.,1.-r*r)); float k=uLuce*2.-1.; float lun=q.y+k*sqrt(max(0.,1.-q.x*q.x)); 
    float il=smoothstep(-.05,.06,lun); vec2 mp=p*1.35+5.; float mare=smoothstep(.46,.66,fbm(mp,4));
    float bri=(.93-.26*mare)*(.80+.20*z); float ed=smoothstep(1.02,.97,r);
    vec3 c2=tinta*bri*il+vec3(.10,.13,.20)*(1.-il)*.55; float a=ed*uK*mix(.30,1.,il); o=vec4(c2*a,a*.92); return; }
  o=vec4(tinta*al*smoothstep(2.6,1.8,r),0.); }`;
const FS_SOLE = `#version 300 es
precision highp float; in vec2 vP; uniform vec3 uCol; uniform float uK; out vec4 o;
void main(){ float r=length(vP)*2.4; float d=smoothstep(1.03,.96,r); vec3 c=mix(uCol,vec3(1.),.55); float a=d*uK+exp(-max(r-1.,0.)*2.2)*.34*uK*(1.-d)*smoothstep(2.4,1.6,r); o=vec4(c*a,d*uK*.9); }`;
const FS_TELA = `#version 300 es
precision highp float; uniform sampler2D uS; uniform vec4 uRet; uniform vec3 uNeb; uniform float uVelo,uT,uV; uniform vec4 uPanni; out vec4 o;
void main(){ vec2 f=gl_FragCoord.xy; if(uPanni.z>0.&&f.x>uPanni.x&&f.x<uPanni.z&&f.y>uPanni.y&&f.y<uPanni.w){ float g=(uPanni.w-f.y)/(uPanni.w-uPanni.y); f.x-=g*g*(uV*.30+sin(uT*3.1+f.x*.045)*.07*(.4+abs(uV)))*(uPanni.w-uPanni.y); }
  vec2 uv=(f-uRet.xy)/uRet.zw; if(uv.y>1.||uv.y<0.) discard; vec4 c=texture(uS,vec2(uv.x,uv.y)); c.rgb=mix(c.rgb,uNeb*c.a,uVelo*smoothstep(-.2,1.,uv.y)); o=c; }`;

/* alberi a mezza distanza, uno per uno: luce e ombra come il terreno su cui stanno */
const VS_ALBERI = `#version 300 es
precision highp float;
layout(location=0) in vec4 aP; layout(location=1) in vec4 aW;                     /* direzione, altezza, grandezza (gradi), specie | est, nord, quota, distanza */
uniform vec2 uRes; uniform float uAz,uSx,uSy,uHy,uA; uniform sampler2D uG; uniform vec4 uGr; uniform float uQV; uniform vec3 uL,uLc,uAmb,uNebC; uniform float uStag,uAut,uNeveQ,uNeve,uCarico,uFosc,uNotte,uNebbia,uFoscV,uBasse,uBaseN;
out float vK; out vec3 vC; out vec3 vO; out float vT; out float vN;
${OMBRA}
vec3 toni(vec3 c){ return 1.-exp(-c*1.18); }
void main(){ float da=mod(aP.x-uAz+540.,360.)-180.; float y=uHy+(aP.y>0.?uA*(1.-exp(-aP.y*uSy/uA)):aP.y*uSy); float g=aP.z*uSy*1.40;
  float x=uRes.x*.5+da*uSx; gl_PointSize=clamp(g,2.2,60.); gl_Position=vec4((vec2(x,y+gl_PointSize*.44))/uRes*2.-1.,0.,1.); if(abs(da)*uSx>uRes.x*.5+40.){ gl_Position=vec4(2.,2.,0.,1.); }
  float sp=floor(aP.w), to=fract(aP.w); vT=sp;
  vec3 a=sp<.5?mix(vec3(.018,.044,.034),vec3(.030,.066,.046),to):mix(mix(vec3(.105,.080,.060),vec3(.046,.112,.028),uStag),mix(vec3(.36,.20,.05),vec3(.30,.10,.04),to),uAut)*(.75+.5*to);
  vN=uNeve*smoothstep(uNeveQ-60.,uNeveQ+120.,aW.z)*mix(.35,.95,uCarico);
  float om=ombra(vec3(aW.xy,aW.z+9.)); vec3 lu=uLc*om; float el=max(uL.z,0.);
  vC=toni(mix(a,vec3(.88,.91,.95),vN*.62)*(lu*(.55+.45*el)+uAmb)); vO=toni(a*(lu*.16+uAmb*.78));
  vK=1.-smoothstep(uBaseN-60.,uBaseN+140.,aW.z)*smoothstep(.30,.72,uBasse);
  float T=exp(-aW.w/uFosc)*exp(-max(0.,aW.w-90.)/uFoscV*uNebbia); vC=mix(uNebC,vC,T); vO=mix(uNebC,vO,T);
  vec3 q=vec3(.66,.86,1.32); vC=mix(vC,dot(vC,vec3(.25,.55,.20))*q,uNotte*.72); vO=mix(vO,dot(vO,vec3(.25,.55,.20))*q,uNotte*.72); }`;
const FS_ALBERI = `#version 300 es
precision highp float; in float vK; in vec3 vC; in vec3 vO; in float vT; in float vN; uniform float uDest,uFoglie; out vec4 o;
void main(){ vec2 p=vec2(gl_PointCoord.x*2.-1.,1.-gl_PointCoord.y); float a,l=smoothstep(-.28,.28,p.x*uDest*1.6+(p.y-.5)*.35);
  if(vT<.5){ float w=.34*(1.-p.y)*(.80+.20*step(.5,fract(p.y*4.5))); a=smoothstep(.07,-.05,abs(p.x)-w)*step(.03,p.y); }
  else {                                                                         /* latifoglia: chioma tonda d'estate, rami nudi d'inverno */
    vec2 c=(p-vec2(0.,.30))/vec2(.44,.70); float r=length(c), an=atan(c.x,c.y); float tr=smoothstep(.055,.015,abs(p.x))*step(p.y,.42);
    float bo=.90+.10*sin(an*5.+vC.g*90.)+.06*sin(an*11.); vec2 c2=(p-vec2(0.,.58))/vec2(.46,.42); float fo=smoothstep(bo,bo-.16,length(c2));
    float ra=(1.-smoothstep(.10+.25*r,.34+.55*r,abs(sin(an*4.5+sin(r*7.+vO.r*200.)*.5))))*smoothstep(1.,.62,r)*step(-.05,c.y); 
    a=max(tr,mix(ra*.80,fo,uFoglie)); l=mix(.45,smoothstep(-.5,.6,p.x*uDest*1.4+(p.y-.55)*1.1),uFoglie); }
  a*=vK; if(a<.02) discard; o=vec4(pow(mix(vO,vC,l),vec3(1./2.2))*a,a); }`;

/* luci dei paesi: ogni punto è una finestra o un lampione sparso dove il paese c'è davvero */
const VS_LUCI = `#version 300 es
layout(location=0) in vec4 aP; uniform vec2 uRes; uniform float uAz,uSx,uSy,uHy,uA,uDpr,uT,uK,uNebbia,uFoscV,uFosc,uBasse,uBaseN,uOcc; out float vA; out float vC; out float vN;
void main(){ float da=mod(aP.x-uAz+540.,360.)-180., y=uHy+(aP.y>0.?uA*(1.-exp(-aP.y*uSy/uA)):aP.y*uSy), d=aP.z, z=uOcc+tan(radians(aP.y))*d+d*d*6.83e-8, g=fract(aP.w), posto=floor(aP.w)/64.;
  float t=max(0.,d-90.)/uFoscV*uNebbia; vN=1.-exp(-t*.55);                    /* nella nebbia il punto si perde e resta l'alone, sempre più fioco */
  gl_Position=vec4(vec2(uRes.x*.5+da*uSx,y+.7*uDpr)/uRes*2.-1.,0.,1.);
  gl_PointSize=mix(5.2,2.3,smoothstep(700.,9000.,d))*(.72+.6*fract(g*7.3))*2.1*uDpr*(1.+vN*1.9);
  vA=uK*posto*(.30+.70*pow(fract(g*13.7),1.7))*(.92+.08*sin(uT*(1.+g*2.2)+g*50.))*exp(-d/uFosc*.8)*exp(-t*.72)*(1.-smoothstep(uBaseN-60.,uBaseN+140.,z)*smoothstep(.3,.72,uBasse)); vC=g; }`;
const FS_LUCI = `#version 300 es
precision mediump float; in float vA; in float vC; in float vN; out vec4 o;
void main(){ float r=length(gl_PointCoord-.5)*2.; float n=smoothstep(.40,.14,r)*(1.-.9*vN), h=exp(-r*r*mix(4.6,3.2,vN))*smoothstep(1.,.65,r)*mix(.40,.62,vN); vec3 c=mix(vec3(1.,.68,.32),vec3(1.,.86,.62),step(.60,vC)); c=mix(c,vec3(.80,.90,1.),step(.94,vC)); o=vec4(c*(n+h)*vA,0.); }`;

/* fumo del camino */
const FS_FUMO = `#version 300 es
precision highp float; uniform vec4 uRet; uniform float uT,uV,uK; uniform vec3 uCol; ${RUMORE} out vec4 o;
void main(){ vec2 p=(gl_FragCoord.xy-uRet.xy)/uRet.z; if(p.y<0.||p.y>1.||abs(p.x)>1.6) discard; float pie=uV*(p.y*.35+p.y*p.y*1.1); float x=p.x-pie+(n1(vec2(p.y*3.-uT*.32,1.))-.5)*.22*p.y; float l=.022+.13*p.y;
  float a=smoothstep(l,l*.15,abs(x))*smoothstep(1.,.25,p.y)*smoothstep(0.,.03,p.y); a*=.35+.75*fbm(vec2(p.x*7.-uV*uT*.4,p.y*6.-uT*.55),4); a*=uK; o=vec4(uCol*a,a); }`;

/* pioggia e neve che cadono */
const VS_PIOVE = `#version 300 es
layout(location=0) in vec4 aR; uniform vec2 uRes; uniform float uT,uDpr,uV; out float vS; out float vA;
void main(){ int k=gl_VertexID; vec2 q=vec2(k&1,k>>1); float dep=aR.z; float vel=mix(1.25,2.3,dep); float len=mix(.035,.085,dep)*uRes.y;
  float y=1.15-fract(aR.y+uT*vel*.62)*1.3; float x=fract(aR.x+uV*(1.-y)*.20)*1.3-.15; vec2 dir=normalize(vec2(-uV*.24,1.));
  vec2 p=vec2(x,y)*uRes+dir*len*(q.y)+vec2(dir.y,-dir.x)*(q.x-.5)*mix(.7,1.35,dep)*uDpr; gl_Position=vec4(p/uRes*2.-1.,0.,1.); vS=q.y; vA=mix(.16,.50,dep)*aR.w; }`;
const FS_PIOVE = `#version 300 es
precision mediump float; in float vS; in float vA; uniform vec3 uCol; out vec4 o; void main(){ float a=vA*sin(vS*3.14159); o=vec4(uCol*a,a*.55); }`;
const VS_NEVICA = `#version 300 es
layout(location=0) in vec4 aR; uniform vec2 uRes; uniform float uT,uDpr,uV; out float vA; out float vD;
void main(){ float dep=aR.z*aR.z; float vel=mix(.045,.125,dep); float y=1.06-fract(aR.y+uT*vel)*1.12;
  float x=aR.x+sin(uT*mix(.5,1.1,aR.w)+aR.w*31.)*.018*(1.+dep)+uV*(1.-y)*mix(.12,.34,dep)+uV*uT*.004; x=fract(x)*1.1-.05;
  gl_Position=vec4(vec2(x,y)*2.-1.,0.,1.); gl_PointSize=mix(1.7,7.2,dep)*uDpr; vA=mix(.62,.92,aR.w)*smoothstep(1.06,.96,y); vD=dep; }`;
const FS_NEVICA = `#version 300 es
precision mediump float; in float vA; in float vD; uniform vec3 uCol; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,mix(.35,.05,vD),r)*vA; o=vec4(uCol*a,a); }`;

function programma(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("shader: " + gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("programma: " + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), nome = a.name.replace("[0]", ""); u[nome] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
  return { p, u };
}

export class Panorama {
  constructor(tela) {
    this.tela = tela;
    const gl = this.gl = tela.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "default", preserveDrawingBuffer: false });
    if (!gl) throw new Error("WebGL2 non disponibile");
    this.P = null; this.stato = null; this.az = 0; this.sporchi = true; this.nascita = 0; this.paesi = []; this.paesiV = new Float32Array(96);
    this.prepara();
    tela.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.perso = true; });
    tela.addEventListener("webglcontextrestored", () => { this.perso = false; this.prepara(); if (this.P) this.dati(this.P, true); if (this.tela2) this.primoPiano(this.tela2, this.alto2); this.misura(this.W, this.H, this.dpr); });
  }
  prepara() {
    const gl = this.gl;
    const c = (v, f) => programma(gl, v, f);
    this.pg = { monti: c(VS_PIENO, FS_MONTI), cielo: c(VS_PIENO, FS_CIELO), fondo: c(VS_PIENO, FS_FONDO), schermo: c(VS_PIENO, FS_SCHERMO), stelle: c(VS_STELLE, FS_STELLE), luna: c(VS_QUAD, FS_LUNA), sole: c(VS_QUAD, FS_SOLE), tela: c(VS_PIENO, FS_TELA), alberi: c(VS_ALBERI, FS_ALBERI), fumo: c(VS_PIENO, FS_FUMO), luci: c(VS_LUCI, FS_LUCI), piove: c(VS_PIOVE, FS_PIOVE), nevica: c(VS_NEVICA, FS_NEVICA) };
    const n = tavola(); let s = 987654;
    this.tN = this.trama(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, n, gl.LINEAR, gl.REPEAT);
    this.vuoto = gl.createVertexArray();
    this.bS = gl.createBuffer(); this.vS = this.vao(this.bS, 0);
    const r = new Float32Array(900 * 4); for (let i = 0; i < r.length; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; r[i] = (s >> 8) / 0x7fffff; }
    this.bR = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bR); gl.bufferData(gl.ARRAY_BUFFER, r, gl.STATIC_DRAW);
    this.vPio = this.vao(this.bR, 1); this.vNev = this.vao(this.bR, 0);
    this.bL = gl.createBuffer(); this.vL = this.vao(this.bL, 0); this.nLuci = 0;
    this.bA = gl.createBuffer(); this.vA = gl.createVertexArray(); gl.bindVertexArray(this.vA); gl.bindBuffer(gl.ARRAY_BUFFER, this.bA);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null);
    this.fb = { monti: gl.createFramebuffer(), cielo: gl.createFramebuffer() }; this.tM = this.tQ = this.tC = null;
  }
  vao(b, div) { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, div); gl.bindVertexArray(null); return v; }
  trama(w, h, int, fmt, tipo, dati, filtro, bordo) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, tipo, dati);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, bordo || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, bordo || gl.CLAMP_TO_EDGE);
    return t;
  }
  /* P = risultato di orizzonte.calcola() */
  dati(P, subito) {
    const gl = this.gl; this.P = P;
    if (this.tF) gl.deleteTexture(this.tF); if (this.tG) gl.deleteTexture(this.tG);
    this.tF = this.trama(P.colonne, P.righe, gl.RGBA16UI, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, P.foglio, gl.NEAREST);
    const g = new Float32Array(P.griglia.length); let alto = 0; for (let i = 0; i < g.length; i++) { g[i] = P.griglia[i] / 10 - 100; if (g[i] > alto) alto = g[i]; }
    this.quotaMax = alto + 30;
    this.tG = this.trama(P.latoGriglia, P.latoGriglia, gl.R16F, gl.RED, gl.FLOAT, g, gl.LINEAR);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bA); gl.bufferData(gl.ARRAY_BUFFER, P.alberi, gl.STATIC_DRAW); this.nAlberi = P.alberi.length / 8;
    if (!subito) this.nascita = performance.now();
    this.geometria(); this.sporchi = true; if (this.paesi.length) this.accendi();
  }
  toglieDati() { this.P = null; this.sporchi = true; }
  misura(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (this.tela.width !== w || this.tela.height !== h) { this.tela.width = w; this.tela.height = h; }
    this.geometria(); if (this.P && this.paesi.length && Math.abs(this.sx / this.sxL - 1) + Math.abs(this.sy / this.syL - 1) > 0.04) this.accendi();
  }
  /* corrispondenza gradi ↔ pixel. I monti sono un po' più alti del vero, quel che basta perché si leggano su uno schermo piccolo:
     in pianura di più, sotto le Dolomiti quasi niente. Lo stesso allungamento vale per sole e luna, così tramontano nel punto giusto. */
  geometria() {
    if (!this.W) return;
    const { W, H, dpr, gl } = this;
    this.campo = clamp(60 * Math.pow(W / 390, 0.62), 56, 170);
    const base = this.baseCss ?? H * 0.27, A = (H - base) * 1.16, alto = this.P ? Math.max(0.9, this.P.alto) : 12; let monte = this.monteCss ?? H * 0.31;
    /* telefono coricato: lo schermo è largo e basso. Qui monteCss è l'altezza a cui la cima più alta deve arrivare davvero, e lo sguardo si allarga
       finché i pendii restano ripidi come in verticale: più monti, non monti schiacciati */
    if (this.steso) { monte = -A * Math.log(1 - Math.min(0.85, monte / A)); this.campo = clamp(W * 2.5 * alto / monte, this.campo, 150); }
    const sx = W / this.campo; this.sx = sx; this.sy = clamp(monte / alto, sx, sx * 5.2); this.hy = base; this.A = A;
    const P = this.P; if (!P) return;
    this.cgr = P.colonne / 360;
    const lar = Math.min(P.colonne, Math.ceil(this.campo * this.cgr) + 6);
    if (lar !== this.lar || !this.tM || this.rig !== P.righe) {
      this.lar = lar; this.rig = P.righe;
      for (const t of [this.tM, this.tQ]) if (t) gl.deleteTexture(t);
      this.tM = this.trama(lar, P.righe, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
      this.tQ = this.trama(lar, P.righe, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.monti);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tM, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.tQ, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    this.sporchi = true;
  }
  y(e) { return this.hy + (e > 0 ? this.A * (1 - Math.exp(-e * this.sy / this.A)) : e * this.sy); }     // css px dal basso
  x(az) { let d = ((az - this.az + 540) % 360 + 360) % 360 - 180; return this.W / 2 + d * this.sx; }
  guarda(az) { this.az = ((az % 360) + 360) % 360; this.sporchi = true; }
  /* sole e luna, quando passano dietro alle parole, si attenuano: le parole si devono leggere. testo = riquadro in css px, dal basso */
  dietro(x, y) { const b = this.testo; return b ? 0.34 + 0.66 * liscio(4, 26, Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1))) : 1; }
  imposta(s) { this.stato = s; this.L = luce(s); this.sporchi = true; }
  /* tela 2D con casa, auto, prato: "alto" = altezza in css px */
  primoPiano(tela, alto, pezzi) {
    const gl = this.gl; this.tela2 = tela; this.alto2 = alto; if (pezzi) this.pezzi = pezzi;
    if (!this.tP) { this.tP = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tP); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
    gl.bindTexture(gl.TEXTURE_2D, this.tP); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, tela);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }
  usa(pg, val, trame) {
    const gl = this.gl; gl.useProgram(pg.p); let k = 0;
    for (const n in trame) { if (!pg.u[n]) continue; gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, trame[n]); gl.uniform1i(pg.u[n].l, k++); }
    for (const n in val) {
      const u = pg.u[n]; if (!u) continue; const v = val[n];
      if (u.t === gl.INT) gl.uniform1i(u.l, v);
      else if (typeof v === "number") gl.uniform1f(u.l, v);
      else if (v instanceof Float32Array) gl.uniform4fv(u.l, v);
      else if (v.length === 2) gl.uniform2f(u.l, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(u.l, v[0], v[1], v[2]);
      else gl.uniform4f(u.l, v[0], v[1], v[2], v[3]);
    }
  }
  disegna(ms) {
    const gl = this.gl, s = this.stato, L = this.L, P = this.P;
    if (!s || !this.W || this.perso) return;
    const D = this.dpr, w = this.tela.width, h = this.tela.height, t = ms / 1000;
    const geo = { uRes: [w, h], uAz: this.az, uSx: this.sx * D, uSy: this.sy * D, uHy: this.hy * D, uA: this.A * D };
    const vA = (s.ventoDir + 180) * Math.PI / 180, vF = clamp(s.vento / 25, 0.12, 2.2);
    const vento = [Math.sin(vA) * vF, Math.cos(vA) * vF], traverso = Math.sin((s.ventoDir + 180 - this.az) * Math.PI / 180) * clamp(s.vento / 32, 0, 1.6);
    gl.disable(gl.BLEND); gl.bindVertexArray(this.vuoto);

    /* monti: si ricolorano solo quando cambia qualcosa */
    if (P && this.sporchi) {
      this.c0 = Math.floor((this.az - this.campo / 2) * this.cgr) - 2;
      const a = L.luceAz * Math.PI / 180, e = L.luceEl * Math.PI / 180, foschia = clamp(s.foschia ?? 95000, 6000, 160000);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.monti); gl.viewport(0, 0, this.lar, P.righe);
      this.usa(this.pg.monti, { uC0: this.c0, uC: P.colonne, uR: P.righe, uGr: [P.mezzoGriglia, 0, 0, 0], uE0: P.eMin, uE1: P.eMax, uOcc: P.occhio, uQV: this.quotaMax,
        uL: [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)], uLc: L.luce, uAmb: L.amb, uNeb: L.neb, uAnti: L.anti, uVerso: L.verso, uSolAz: s.solAz,
        uFosc: foschia, uFoscB: foschia * 0.32, uNeve: s.neveQuota == null ? 0 : 1, uNeveQ: s.neveQuota ?? 9999, uNeveV: 0, uNeveK: L.neveK, uBosco: s.bosco ?? 1850, uStag: s.estate ?? 0, uCarico: s.neveFresca ?? 0, uNotte: L.notte, uGrig: L.grigio, uChiazze: L.chiazze, uT: 0, uNP: Math.min(24, this.paesi.length), uPa: this.paesiV },
        { uF: this.tF, uG: this.tG, uN: this.tN });
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.sporchi = false;
    }
    /* cielo a bassa risoluzione */
    const cw = Math.max(64, Math.round(this.W * 0.8)), ch = Math.max(64, Math.round(this.H * 0.8)), k = w / cw;
    if (!this.tC || this.cw !== cw || this.ch !== ch) { if (this.tC) gl.deleteTexture(this.tC); this.cw = cw; this.ch = ch; this.tC = this.trama(cw, ch, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.cielo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tC, 0); }
    const sp = [this.x(s.solAz) * D, this.y(s.solEl) * D], lampo = s.temporale ? this.lampo(t) : 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.cielo); gl.viewport(0, 0, cw, ch);
    this.usa(this.pg.cielo, { ...geo, uZen: L.zen, uMez: L.mez, uAnti: L.anti, uVerso: L.verso, uNuvL: L.nuvL, uNuvO: L.nuvO, uAlteC: L.nuvAlte, uSoleC: L.sole, uNeb: L.neb, uSolAz: s.solAz, uSolEl: s.solEl, uT: t + 400,
      uBasse: s.basse, uMedie: s.medie, uAlte: s.alte, uGrig: L.grigio, uGiorno: L.giorno, uNebbia: s.nebbia, uTempo: s.temporale ? 1 : clamp(s.pioggia / 6) * 0.5, uCintura: liscio(-5.5, -2, s.solEl) * liscio(3, 0, s.solEl), uRosa: L.rosa, uLampo: lampo, uVento: vento, uLibero: this.libero ? this.libero.map((x) => x * D) : [1e6, 2e6, -1e6, 0], uSolPos: [sp[0], sp[1], k], uTesto: L.testoScuro ? 1 : 0 }, { uN: this.tN });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    this.usa(this.pg.fondo, { uRes: [w, h], uT: t }, { uS: this.tC }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    /* stelle e pianeti veri */
    const limpido = clamp(1 - s.basse) * clamp(1 - s.medie * 0.9) * clamp(1 - s.alte * 0.6) * (1 - s.nebbia), kS = L.notte * limpido * (1 - 0.35 * s.lunLuce * liscio(0, 20, s.lunEl));
    if (kS > 0.02 && s.stelle) {
      const v = [], q = s.stelle, m = 40;
      for (let i = 0; i < q.length; i += 3) { const x = this.x(q[i]), y = this.y(q[i + 1]); if (x > -m && x < this.W + m && q[i + 1] > -0.5) v.push(x * D, y * D, q[i + 2], (i * 0.618) % 1); }
      /* le stelle piccole, sotto quelle del catalogo, fanno solo da sfondo: seguono la vista ma non sono vere una per una */
      const caso = (n) => { const q = Math.sin(n) * 43758.5453; return q - Math.floor(q); };
      for (let i = 0; i < 420; i++) { const x = this.x(caso(i * 12.9898 + 1) * 360), y = this.y(Math.asin(caso(i * 78.233 + 2)) * 55 + 2); if (x > -m && x < this.W + m) v.push(x * D, y * D, 4.6 + (i % 7) * 0.22, (i * 0.377) % 1); }
      gl.bindVertexArray(this.vS); gl.bindBuffer(gl.ARRAY_BUFFER, this.bS); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
      this.usa(this.pg.stelle, { uRes: [w, h], uT: t, uDpr: D, uK: kS }, {}); gl.drawArrays(gl.POINTS, 0, v.length / 4); gl.bindVertexArray(this.vuoto);
    }
    const velo = clamp(1 - s.basse * 1.05) * clamp(1 - s.medie * 0.8) * clamp(1 - s.alte * 0.35) * (1 - s.nebbia);
    if (s.lunEl > -2 && velo > 0.02) {
      const giorno = L.giorno, kL = velo * (1 - giorno * 0.62) * liscio(-1.5, 0.5, s.lunEl) * this.dietro(this.x(s.lunAz), this.y(s.lunEl));
      this.usa(this.pg.luna, { uRes: [w, h], uPos: [this.x(s.lunAz) * D, this.y(s.lunEl) * D], uRag: 15 * 2.6 * D, uLuce: s.lunLuce, uAng: s.lunAng * Math.PI / 180, uK: kL, uBassa: liscio(14, 1, s.lunEl) * (1 - giorno) }, { uN: this.tN });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (s.solEl > -3 && velo > 0.02) {
      const c = L.sole.map((x) => clamp(x / Math.max(...L.sole, 0.001)));
      this.usa(this.pg.sole, { uRes: [w, h], uPos: sp, uRag: 15 * 2.4 * D, uCol: c, uK: velo * this.dietro(this.x(s.solAz), this.y(s.solEl)) }, {}); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    /* monti */
    if (P) {
      this.usa(this.pg.schermo, { ...geo, uCgr: this.cgr, uC0f: this.c0, uLarg: this.lar, uAlt: P.righe, uE0: P.eMin, uE1: P.eMax, uBasse: s.basse, uBaseN: s.baseNuvole ?? 2500, uOcc: P.occhio, uT: t,
        uNebbia: s.nebbia, uFoscV: s.nebbiaVis ?? 500, uUmido: s.umido ?? 0, uVento: vento, uNuvL: L.nuvL, uNuvO: L.nuvO, uNeb: L.neb }, { uM: this.tM, uQ: this.tQ, uN: this.tN });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (P && this.nAlberi) {
      const a = L.luceAz * Math.PI / 180, e = L.luceEl * Math.PI / 180;
      this.usa(this.pg.alberi, { ...geo, uGr: [P.mezzoGriglia, 0, 0, 0], uQV: this.quotaMax, uL: [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)], uLc: L.luce, uAmb: L.amb, uNebC: L.neb, uStag: s.estate ?? 0, uAut: s.autunno ?? 0,
        uNeveQ: s.neveQuota ?? 9999, uNeve: s.neveQuota == null ? 0 : 1, uCarico: s.neveFresca ?? 0, uFosc: clamp(s.foschia ?? 95000, 6000, 160000), uNotte: L.notte, uNebbia: s.nebbia, uFoscV: s.nebbiaVis ?? 500, uBasse: s.basse, uBaseN: s.baseNuvole ?? 2500, uFoglie: clamp((s.estate ?? 0) * 1.6 + (s.autunno ?? 0)), uDest: Math.sin((L.luceAz - this.az) * Math.PI / 180) }, { uG: this.tG });
      gl.bindVertexArray(this.vA); gl.drawArrays(gl.POINTS, 0, this.nAlberi); gl.bindVertexArray(this.vuoto);
    }
    const sera = liscio(0.62, 0.14, L.giorno);
    if (P && this.nLuci && sera > 0.02) {
      this.usa(this.pg.luci, { ...geo, uDpr: D, uT: t, uK: sera, uNebbia: s.nebbia, uFoscV: s.nebbiaVis ?? 500, uFosc: clamp(s.foschia ?? 95000, 6000, 160000), uBasse: s.basse, uBaseN: s.baseNuvole ?? 2500, uOcc: P.occhio }, {});
      gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE); gl.bindVertexArray(this.vL); gl.drawArrays(gl.POINTS, 0, this.nLuci); gl.bindVertexArray(this.vuoto); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    if (this.tP && this.tela2) { this.usa(this.pg.tela, { uRet: [0, 0, w, this.alto2 * D], uNeb: L.neb.map((x) => Math.pow(x, 1 / 2.2)), uVelo: s.nebbia * 0.62, uT: t, uV: traverso, uPanni: this.pezzi?.panni ? this.pezzi.panni.map((x) => x * D) : [0, 0, 0, 0] }, { uS: this.tP }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (this.pezzi && this.pezzi.camino && s.fumo > 0.02) { const f = this.pezzi.camino, g = 0.16 + 0.62 * L.giorno;
      this.usa(this.pg.fumo, { uRet: [f.x * D, f.y * D, 92 * D, 0], uT: t, uV: traverso * 1.5, uK: 0.62 * s.fumo * (1 - s.nebbia * 0.5), uCol: L.testoScuro ? [0.93, 0.94, 0.96] : [g, g * 1.02, g * 1.06] }, { uN: this.tN }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    /* quello che cade */
    const lucec = 0.30 + 0.70 * L.giorno;
    if (s.pioggia > 0.03) { const n = Math.round(clamp(40 + s.pioggia * 90, 40, 560)); this.usa(this.pg.piove, { uRes: [w, h], uT: t, uDpr: D, uV: traverso, uCol: [0.80 * lucec, 0.88 * lucec, 0.98 * lucec] }, {}); gl.bindVertexArray(this.vPio); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(this.vuoto); }
    if (s.neve > 0.02) { const n = Math.round(clamp(130 + s.neve * 420, 130, 900)); this.usa(this.pg.nevica, { uRes: [w, h], uT: t, uDpr: D, uV: traverso, uCol: [0.55 + 0.45 * lucec, 0.60 + 0.40 * lucec, 0.68 + 0.32 * lucec] }, {}); gl.bindVertexArray(this.vNev); gl.drawArrays(gl.POINTS, 0, n); gl.bindVertexArray(this.vuoto); }
    gl.bindVertexArray(null);
  }
  lampo(t) { const c = Math.floor(t / 5.3), r = Math.abs(Math.sin(c * 91.7)) , f = t - c * 5.3 - r * 3; return f > 0 && f < 0.32 ? Math.exp(-f * 9) * (0.6 + 0.4 * Math.sin(f * 90)) : 0; }
  /* paesi: [{ x, y (metri a est e a nord), raggio (m), densita (0-1) }] */
  mettiPaesi(v) { this.paesi = v.slice(0, 24); this.paesiV.fill(0); this.paesi.forEach((p, i) => this.paesiV.set([p.x, p.y, p.raggio, p.densita], i * 4)); this.accendi(); this.sporchi = true; }
  /* sparge le luci intorno al centro di ogni paese e tiene solo quelle che da qui si vedono: il foglio dice quanto è lontano il terreno in ogni direzione.
     Dove sono fitte ne resta una ogni tre pixel, e ognuna un po' più fioca: un paese visto di taglio è una manciata di punti, non una striscia bianca. */
  accendi() {
    const P = this.P, gl = this.gl, out = [], prese = new Set(), folla = new Map(), posto = (x, y) => Math.floor(x) * 4096 + Math.floor(y); if (!P) { this.nLuci = 0; return; } this.sxL = this.sx; this.syL = this.sy; let s = 4242; const caso = () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    const C = P.colonne, R = P.righe, F = P.foglio, D = (c, r) => { const v = F[(r * C + c) * 4]; return v ? Math.exp(4.6051702 + v / 65535 * 7.6009025) : Infinity; };
    for (const p of this.paesi) for (let i = 0, n = Math.round(clamp(p.raggio / 600, 0.35, 5) * p.densita * 130); i < n; i++) {
      const r = p.raggio * Math.sqrt(-Math.log(1 - caso() * 0.97)) * 0.66, a = caso() * 6.28319, x = p.x + r * Math.cos(a), y = p.y + r * Math.sin(a), g = caso(), d = Math.hypot(x, y); if (d < 650 || d > 60000) continue;
      const az = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360, c = Math.min(C - 1, Math.floor(az / 360 * C)); let lo = 0, hi = R - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (D(c, m) < d) lo = m + 1; else hi = m; }
      const q = D(c, lo); if (!isFinite(q) || Math.abs(q - d) > 60 + d * 0.03) continue;
      const e = P.eMin + (lo + 0.5) / R * (P.eMax - P.eMin), X = az * this.sx, Y = this.y(e), k = posto(X / 3, Y / 3); if (prese.has(k)) continue; prese.add(k);
      const f = posto(X / 9, Y / 9); folla.set(f, (folla.get(f) || 0) + 1); out.push(az, e, d, g);
    }
    for (let i = 0; i < out.length; i += 4) {
      const X = out[i] * this.sx / 9, Y = this.y(out[i + 1]) / 9; let n = -1; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += folla.get(posto(X + a, Y + b)) || 0;
      out[i + 3] = Math.round(64 / (1 + n * 0.075)) + Math.min(out[i + 3], 0.999);
    }
    this.nLuci = out.length / 4; gl.bindBuffer(gl.ARRAY_BUFFER, this.bL); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
  }
}
