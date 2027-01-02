// 1:1 GLSL shaders for Aphrodite's Flower Meadow Text scene (ported from 2027 in Flowers).
// Shared directional sunlight with IGN-dithered PCF soft shadows, drifting cloud shadows,
// translucent thin petals/blades, interactive spring-wind grass, depth AO, bloom, and botanical tone curve.

const NOISE = /* glsl */ `
uniform sampler2D uNoise; uniform float uTime, uWind; uniform vec2 uWindDir;
vec2 windAt(vec2 p){
  float gust = textureLod(uNoise, p*.021 - uWindDir*uTime*.030, 0.).r;
  float fine = textureLod(uNoise, p*.083 - uWindDir*uTime*.085, 0.).g;
  float s = smoothstep(.36,.78,gust);
  return uWind*(uWindDir*(.05+.42*s)*(.55+.9*fine) + vec2(-uWindDir.y,uWindDir.x)*(fine-.5)*.22);
}`;

const FIELD = /* glsl */ `
uniform sampler2D uField; uniform vec4 uFieldBox; // x0, z0, 1/w, 1/d
vec3 fieldAt(vec2 p){ return textureLod(uField, (p-uFieldBox.xy)*uFieldBox.zw, 0.).xyz; }`;

const LIGHT = /* glsl */ `
uniform sampler2D uNoise; uniform float uTime; uniform vec2 uWindDir;
uniform vec3 uSun, uSunCol, uSky, uBounce, uFog; uniform vec2 uFogR;
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowMat; uniform vec3 uShadowR;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float sunShadow(vec3 wp, vec3 n){
  vec3 c = (uShadowMat*vec4(wp + n*.02,1.)).xyz;
  if(c.x<.002||c.x>.998||c.y<.002||c.y>.998) return 1.;
  float a = ign(gl_FragCoord.xy)*6.2832, s = 0.;
  for(int i=0;i<10;i++){ float r = sqrt((float(i)+.5)/10.), t = a + float(i)*2.39996; s += texture(uShadow, vec3(c.xy + vec2(cos(t),sin(t))*r*uShadowR.xy, c.z - uShadowR.z)); }
  return s/10.;
}
float clouds(vec2 p){ return mix(.62,1.12, smoothstep(.3,.72, texture2D(uNoise, p*.017 - uWindDir*uTime*.006).r)); }
vec3 lit(vec3 alb, vec3 n, vec3 wp, float ao, float thin, float gloss){
  vec3 v = normalize(cameraPosition - wp);
  if(dot(n,v)<0.) n = -n;
  float nl = dot(n,uSun), sh = sunShadow(wp,n)*clouds(wp.xz);
  float front = max(nl,0.)*.8 + max((nl+.35)/1.35,0.)*.2, back = max(-nl,0.)*.75 + .1;
  vec3 through = alb*mix(vec3(1.), alb/(max(max(alb.r,alb.g),alb.b)+1e-3), .5);
  vec3 sun = uSunCol*sh*(alb*front + through*back*thin);
  vec3 sky = alb*mix(uBounce, uSky, n.y*.5+.5)*ao;
  vec3 h = normalize(v+uSun); float nh = max(dot(n,h),0.), f = .04 + .96*pow(1.-max(dot(v,h),0.),5.);
  float e = mix(8.,90.,gloss); vec3 spec = (uSunCol*sh*pow(nh,e)*(e+8.)*.0398*max(nl,0.) + uSky*ao*.35*pow(1.-max(dot(n,v),0.),4.))*f*(.4+gloss);
  return sun + sky + spec;
}
vec3 haze(vec3 c, vec3 wp){ float r = smoothstep(uFogR.x,uFogR.y,length(wp.xz*vec2(.8,1.15))); return mix(c, uFog, r); }`;

// ---------------------------------------------------------------- flowers
const HEAD = /* glsl */ `
attribute vec4 aHinge, iPos, iDir, iMis; attribute vec2 aPart;
uniform float uTime;
void head(out vec3 wp, out vec3 wn, out vec3 wt){
  float open = iMis.x; vec3 p = position, n = normal, t = vec3(0.,0.,1.);
  float petal = step(.0001, aHinge.w);
  p *= mix(mix(.35,1.,clamp(open,0.,1.)), 1., petal);
  float a = aHinge.w*(1.-open)*(.62+.62*uv.x) + petal*sin(uTime*(1.6+aPart.y*1.7)+aPart.y*40.+iMis.y*20.)*.022*uv.x;
  float c = cos(a), s = sin(a);
  p.xy = mat2(c,s,-s,c)*p.xy; n.xy = mat2(c,s,-s,c)*n.xy;
  p.x += aHinge.y*mix(.5,1.,clamp(open,0.,1.)); p.y += aHinge.z;
  float ph = aHinge.x + petal*(1.-open)*1.1 + iDir.w; c = cos(ph); s = sin(ph);
  mat2 m = mat2(c,-s,s,c);
  p.xz = m*p.xz; n.xz = m*n.xz; t.xz = m*t.xz;
  vec3 N = normalize(iDir.xyz), T = normalize(cross(N, vec3(0.,.02,1.))), B = cross(T,N);
  mat3 M = mat3(T,N,B);
  wp = iPos.xyz + M*p*iPos.w; wn = M*n; wt = M*t;
}`;

export const flowerVert = `${HEAD}
varying vec3 vP, vN, vT; varying vec2 vUv; varying vec4 vM; varying vec2 vQ;
void main(){
  head(vP,vN,vT); vUv = uv; vM = iMis; vQ = aPart;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.);
}`;

export const flowerFrag = `${LIGHT}
uniform vec3 uC0,uC1,uC2,uA0,uA1,uA2,uBlC,uCe,uCr,uSt,uSf,uPetalEmit; uniform vec4 uK,uBl;
uniform sampler2D uPetalTex; uniform float uUseFinish, uAlphaCut;
varying vec3 vP, vN, vT; varying vec2 vUv; varying vec4 vM; varying vec2 vQ;
void main(){
  float part = floor(vQ.x+.5), u = vUv.x, v = vUv.y, rnd = vQ.y; vec3 n = normalize(vN), c; float ao = 1., thin = .0, gloss = .2; vec3 emit = vec3(0.);
  if(part<.5 || (part>3.5&&part<4.5)){
    bool alt = part>3.5; vec3 a = alt?uA0:uC0, b = alt?uA1:uC1, d = alt?uA2:uC2;
    float grain = texture2D(uNoise, vec2(u*.55+rnd*3.1, v*.18+rnd*7.)).b;
    c = mix(a,b, smoothstep(uK.x*.35, uK.x*1.25, u + (grain-.5)*.14 - abs(v)*.05));
    c = mix(c,d, smoothstep(uK.y,1.05, u + abs(v)*.12)*.85);
    float w = v*(1.-.35*u)*uK.z + sin(u*7.+rnd*9.)*.12, px = fwidth(w);
    float vein = (1.-smoothstep(.0,.34, abs(fract(w*.5+.25)-.5)*2.))*(1.-smoothstep(.35,.8,px))*smoothstep(1.02,.4,u);
    c *= 1. - vein*uK.w;
    n = normalize(n + normalize(vT)*(cos(w*3.1416)*uK.w*.9*(1.-smoothstep(.35,.8,px))) + (grain-.5)*.12);
    c *= .9 + .2*grain;
    float jag = uBl.x + (texture2D(uNoise, vec2(v*.35+rnd*5., .3)).b-.5)*.16 - v*v*.10;
    float bl = uBl.x>0. ? 1.-smoothstep(jag-uBl.y, jag+uBl.y, u) : 0.;
    if(uBl.z>.5){ float wh = smoothstep(.25,.75, cos(v*13.)*.5+.5)*smoothstep(.1,.22,u); bl *= alt||uBl.z<.9 ? wh : .55*wh; if(uBl.z<.9) bl = smoothstep(.36,.2,u+.1*abs(v)); }
    c = mix(c, uBlC, bl);
    if(uUseFinish > .01){
      vec4 ptx = texture2D(uPetalTex, clamp(vec2(v * .5 + .5, u), 0.004, 0.996));
      if(uAlphaCut > .5 && ptx.a < .42) discard;
      vec3 linTex = pow(max(ptx.rgb, 0.), vec3(2.2));
      c = mix(c, linTex, clamp(uUseFinish, 0., 1.));
      emit = uPetalEmit * (.35 + .65 * u);
    }
    c = mix(c, c*c*1.15, .35*(1.-clamp(vM.x,0.,1.)));
    c *= 1. + vM.w*.16; c *= .93+.14*rnd;
    ao = mix(.42, 1., smoothstep(0.,.55,u))*mix(.7,1.,clamp(vM.x,0.,1.));
    thin = .55*(1.-bl*.7); gloss = uBl.w;
  } else if(part<1.5){
    c = mix(uCe,uCr, smoothstep(.15,.95,u + (rnd-.5)*.22))*(.82+.36*rnd); ao = .55+.45*u; gloss = .12; thin = .1;
  } else if(part<2.5){ c = mix(uSf,uSt, smoothstep(.86,.95,u))*(.8+.4*rnd); ao = .5+.5*u; }
  else if(part<3.5){ c = mix(vec3(.065,.13,.04), vec3(.17,.26,.08), rnd*.6+.4*u); ao = .8; thin = .2; }
  else { c = vec3(.9,.86,.8); }
  c = lit(c,n,vP,ao,thin,gloss) + emit;
  c *= 1. + vM.z*.3;
  gl_FragColor = vec4(haze(c,vP),1.);
}`;

export const flowerDepthVert = `${HEAD}
void main(){ vec3 p,n,t; head(p,n,t); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const depthFrag = `void main(){ gl_FragColor = vec4(1.); }`;

export const stemVert = () => /* glsl */ `
attribute vec4 iPos, iDir, iMis, iBase; uniform float uPix;
varying vec3 vP,vN; varying float vT;
void main(){
  float t = position.y; vec3 N = normalize(iDir.xyz), a = vec3(iBase.x,0.,iBase.y), d = iPos.xyz - N*iPos.w*.04, b = mix(a,d,.5); b.y = d.y*.8; b -= N*.12*iPos.w*vec3(1.,0.,1.);
  vec3 p = mix(mix(a,b,t),mix(b,d,t),t), T = normalize(mix(b-a,d-b,t)+vec3(0.,1e-4,0.)), V = normalize(cameraPosition-p), S = normalize(cross(T,V)+vec3(1e-4,0.,0.));
  float w = max(.014, uPix*distance(cameraPosition,p)*.6)*step(.02,iPos.w);
  vP = p + S*position.x*w; vN = normalize(cross(S,T) + S*position.x*.8); vT = t;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const stemFrag = `${LIGHT}
varying vec3 vP,vN; varying float vT;
void main(){ vec3 c = lit(mix(vec3(.04,.08,.03),vec3(.14,.22,.08),vT), normalize(vN), vP, mix(.1,.8,vT), .1, .3); gl_FragColor = vec4(haze(c,vP),1.); }`;

// ---------------------------------------------------------------- grass blades
const BLADE = `${NOISE}${FIELD}
attribute vec4 iA,iB,iC; uniform float uDensity,uPix;
float vBend;
void blade(out vec3 P, out vec3 N, out vec3 S, out float h){
  float g = smoothstep(iB.w-.02, iB.w+.10, uDensity*1.12); h = iA.w*g;
  float t = position.y; vec2 d = vec2(cos(iA.z),sin(iA.z)), l = vec2(-d.y,d.x);
  vec3 f = fieldAt(iA.xy); vec2 w = windAt(iA.xy); vBend = clamp(length(f.xy)*.75 + .55*smoothstep(.1,.42,length(w)),0.,1.3);
  float fl = sin(uTime*(1.7+iC.w*2.4) + iC.y*50. + dot(iA.xy,vec2(1.3,.9)))*.05*(.4+3.*length(w));
  vec2 tip = (d*iB.y + w + f.xy*(.8+.4*iC.w) + l*fl)*h; float m = length(tip), lim = h*.985; if(m>lim) tip *= lim/m;
  float ty = sqrt(max(h*h-dot(tip,tip), h*h*.02));
  vec3 a = vec3(iA.x,0.,iA.y), b = a + vec3(tip.x*.3, max(ty,h*.55), tip.y*.3), c = a + vec3(tip.x, ty*(1.-iB.z)+h*.12, tip.y);
  P = mix(mix(a,b,t),mix(b,c,t),t); vec3 T = normalize(mix(b-a,c-b,t)+vec3(0.,1e-5,0.));
  S = vec3(l.x,0.,l.y); N = normalize(cross(S,T)); if(N.y<0.) N = -N;
  float taper = pow(max(1.-t,0.),.62)*(.72+.28*smoothstep(0.,.25,t));
  float wd = max(iB.x, uPix*distance(cameraPosition,P)*.85)*taper*step(.02,g);
  P += S*position.x*wd*.5;
}`;
export const bladeVert = `${BLADE}
varying vec3 vP,vN,vS; varying vec4 vC; varying vec3 vU;
void main(){ float h; blade(vP,vN,vS,h); vU = vec3(position.x,position.y,vBend); vC = iC; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const bladeDepthVert = `${BLADE}
void main(){ vec3 P,N,S; float h; blade(P,N,S,h); gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }`;
export const bladeFrag = `${LIGHT}
uniform vec3 uRoot,uTip,uCast; uniform float uGloss;
varying vec3 vP,vN,vS; varying vec4 vC; varying vec3 vU;
void main(){
  float s = vU.x, t = vU.y; vec3 n = normalize(vN + vS*s*.55);
  vec3 c = mix(uRoot,uTip, smoothstep(.0,.85,t))*vC.x;
  c = mix(c, c*vec3(1.28,1.05,.6), smoothstep(.55,1.,vC.y)*.55);
  c = mix(c, vec3(.30,.24,.11)*vC.x, smoothstep(.93,.97,vC.y)*.8 + smoothstep(.8,1.,t)*smoothstep(.55,1.,vC.w)*.35);
  c *= mix(.72,1., smoothstep(.0,.22,abs(s))); c *= 1. + .1*sin(s*9.); c *= 1. + vU.z*.95*smoothstep(.1,.8,t);
  float ao = smoothstep(-.02,.62,vP.y); ao = mix(.05,1.,ao*ao)*vC.z;
  c = lit(c*uCast, n, vP, ao, .5*ao, uGloss)*mix(.35,1.,ao);
  gl_FragColor = vec4(haze(c,vP),1.);
}`;

// ---------------------------------------------------------------- small plants
const PLANT = `${NOISE}${FIELD}
attribute vec4 iA,iB,iC; attribute vec2 aPart; uniform float uDensity;
float vBend;
void plant(out vec3 P, out vec3 N, out vec3 T){
  float g = smoothstep(iB.x-.02, iB.x+.12, uDensity*1.14), sc = iA.w*g; vec3 p = position*sc;
  float c = cos(iA.z), s = sin(iA.z); mat2 m = mat2(c,-s,s,c); p.xz = m*p.xz; N = normal; N.xz = m*N.xz; T = vec3(m*vec2(0.,1.),0.).xzy;
  float k = clamp(position.y*1.6 + .25*length(position.xz),0.,1.);
  vec2 fo = fieldAt(iA.xy+p.xz*.7).xy, wo = windAt(iA.xy+p.xz); vBend = clamp(length(fo)*.6 + .35*smoothstep(.1,.42,length(wo)),0.,1.2);
  vec2 o = (wo*.45 + fo*.72 + sin(uTime*(1.5+iB.w*2.)+iB.w*40.+position.x*5.)*.012)*k*min(iA.w,1.1);
  p.xz += o; p.y -= dot(o,o)*.6; p.y = max(p.y,.0);
  P = vec3(iA.x,0.,iA.y) + p; N = normalize(N + vec3(o.x,0.,o.y)*.8);
}`;
export const plantVert = `${PLANT}
varying vec3 vP,vN,vT; varying vec2 vUv,vQ; varying vec4 vI;
void main(){ plant(vP,vN,vT); vUv = uv; vQ = aPart; vI = vec4(iB.y*(1.+vBend*.55),iB.z,iB.w,iC.x); gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const plantDepthVert = `${PLANT}
void main(){ vec3 P,N,T; plant(P,N,T); gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }`;
export const plantFrag = `${LIGHT}
uniform vec3 uCast; varying vec3 vP,vN,vT; varying vec2 vUv,vQ; varying vec4 vI;
void main(){
  float q = floor(vQ.x+.5), u = vUv.x, v = vUv.y, a = abs(v); vec3 n = normalize(vN), c; float thin = .45, gloss = .35;
  if(q<.5){
    c = mix(vec3(.088,.165,.066), vec3(.18,.26,.098), vI.y*.7+.3*vQ.y);
    float w = u*9. - a*2.6, px = fwidth(w), vein = (1.-smoothstep(0.,.3,abs(fract(w)-.5)*2.))*(1.-smoothstep(.3,.7,px)), mid = 1.-smoothstep(.02,.16,a);
    c *= 1.-.2*vein; c = mix(c, vec3(.27,.36,.18), mid*.6*(1.-u*.6));
    c *= .9+.25*texture2D(uNoise, vec2(u,v)*.3+vQ.y*4.).b; c = mix(c, vec3(.2,.15,.06), smoothstep(.9,1.05,u+a*.2)*smoothstep(.7,.9,vQ.y)*.8);
    n = normalize(n + normalize(vT)*sign(v)*.12);
  } else if(q<1.5){
    c = mix(vec3(.075,.19,.055), vec3(.13,.27,.075), vI.y);
    float ch = smoothstep(.085,.0,abs(u-.5-.20*(1.-a)+.1)-.03); c = mix(c, vec3(.34,.45,.28), ch*.6*step(.25,vI.z));
    c *= 1.-.16*(1.-smoothstep(.0,.3,abs(fract(u*8.-a*4.)-.5)*2.))*(1.-smoothstep(.3,.7,fwidth(u*8.))); c *= mix(.8,1.,smoothstep(0.,.1,a));
  } else if(q<2.5){ c = mix(vec3(.10,.17,.06), vec3(.36,.37,.20), vQ.y*vQ.y); thin = .1; }
  else if(q<3.5){ c = mix(vec3(.46,.50,.33), vec3(.62,.58,.44), vQ.y)*(.72+.4*abs(sin(v*6.))); thin = .3; gloss = .5; }
  else if(q<4.5){ c = mix(vec3(.34,.31,.17), vec3(.80,.72,.50), u); thin = .8; gloss = .2; }
  else { c = mix(vec3(.13,.21,.085), vec3(.22,.31,.14), vI.y); c *= mix(.75,1.,smoothstep(.0,.2,a)); }
  c *= vI.x;
  float ao = smoothstep(-.04,.56,vP.y); ao = mix(.07,1.,ao*ao*(3.-2.*ao))*vI.w;
  c = lit(c*uCast, n, vP, ao, thin*ao, gloss)*mix(.4,1.,ao);
  gl_FragColor = vec4(haze(c,vP),1.);
}`;

export const soilVert = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const soilFrag = `${LIGHT}
varying vec3 vP; void main(){ float a = texture2D(uNoise,vP.xz*.35).b, b = texture2D(uNoise,vP.xz*.09).g;
  vec3 c = mix(vec3(.012,.017,.008), vec3(.03,.045,.018), a*b*1.6); c *= uSky*.6 + uSunCol*.2*sunShadow(vP,vec3(0.,1.,0.)); gl_FragColor = vec4(haze(c,vP),1.); }`;

// Scattered Polaroid photo prints nestled organically on the meadow grass beside the flower text.
export const photoVert = /* glsl */ `
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  vP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
export const photoFrag = `${LIGHT}
uniform sampler2D uPhoto; uniform float uHasPhoto, uImgAspect, uFrameAspect;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  // Classic matte archival Polaroid frame with crisp inset photo window & exact object-fit: cover ratio
  float inX = step(.068, vUv.x) * step(vUv.x, .932);
  float inY = step(.185, vUv.y) * step(vUv.y, .938);
  float inside = inX * inY;
  // Subtle archival cotton paper grain
  float grain = (texture2D(uNoise, vUv * 2.4).g - .5) * .03;
  vec3 paper = vec3(.86, .84, .80) + grain;
  vec2 pUv = vec2((vUv.x - .068) / .864, (vUv.y - .185) / .753);
  // True object-fit: cover center-crop so landscape, square & portrait photos NEVER stretch or distort!
  float ratioDiff = max(uImgAspect, .1) / max(uFrameAspect, .1);
  vec2 cUv = pUv;
  if (ratioDiff > 1.0) {
    cUv.x = (pUv.x - .5) / ratioDiff + .5;
  } else {
    cUv.y = (pUv.y - .5) * ratioDiff + .5;
  }
  vec3 texCol = uHasPhoto > .5 ? pow(max(texture2D(uPhoto, clamp(cUv, 0.002, 0.998)).rgb, 0.), vec3(2.2)) : vec3(.14, .18, .15);
  // Subtle crisp inner bezel shadow around the print window
  float edge = smoothstep(0., .016, pUv.x) * smoothstep(0., .016, 1. - pUv.x) * smoothstep(0., .016, pUv.y) * smoothstep(0., .016, 1. - pUv.y);
  // Soft outer paper border definition so white Polaroid stands out crisply against grass
  float outerEdge = smoothstep(0., .014, vUv.x) * smoothstep(0., .014, 1. - vUv.x) * smoothstep(0., .014, vUv.y) * smoothstep(0., .014, 1. - vUv.y);
  vec3 alb = mix(paper * mix(.88, 1., outerEdge), texCol * mix(.86, 1., edge), inside);
  vec3 c = lit(alb, normalize(vN), vP, .96, .04, mix(.12, .32, inside));
  gl_FragColor = vec4(haze(c, vP), 1.);
}`;
export const photoDepthVert = /* glsl */ `
void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`;

export const looseVert = /* glsl */ `
attribute vec4 iP, iQ; attribute vec3 iCol; varying vec3 vP,vN,vC; varying vec2 vUv;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz,v)+q.w*v); }
void main(){ vP = iP.xyz + rot(iQ, position*iP.w); vN = rot(iQ,normal); vC = iCol; vUv = uv; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const looseFrag = `${LIGHT}
varying vec3 vP,vN,vC; varying vec2 vUv;
void main(){ vec3 c = vC*(.82+.25*vUv.x); gl_FragColor = vec4(haze(lit(c,normalize(vN),vP,1.,.5,.2),vP),1.); }`;

export const moteVert = /* glsl */ `
attribute vec4 aSeed; uniform float uTime,uPx; uniform vec3 uBox; uniform vec2 uWindDir; uniform vec4 uPtr; varying float vA;
void main(){
  vec3 p = aSeed.xyz*uBox; p.xz += uWindDir*uTime*(.1+aSeed.w*.16) + vec2(sin(uTime*.3+aSeed.w*30.),cos(uTime*.26+aSeed.w*50.))*.35;
  p.xz = mod(p.xz+uBox.xz*.5,uBox.xz)-uBox.xz*.5; p.y = 1.+mod(aSeed.y*uBox.y+uTime*.05*(.4+aSeed.w),uBox.y);
  float d = length(p.xz-uPtr.xy); p.xz += (p.xz-uPtr.xy)/(d+.2)*exp(-d*d*.7)*uPtr.z*.7; p.y += exp(-d*d*.7)*uPtr.z*.5;
  vec4 m = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = clamp((.018+.028*aSeed.w)*uPx/-m.z,1.2,16.);
  vA = (.35+.65*sin(uTime*(.6+aSeed.w)+aSeed.w*80.)*.5+.3)*(.35+uPtr.z*exp(-d*d*.35)*1.3)*smoothstep(0.,.5,p.y-1.)*smoothstep(uBox.y+1.,uBox.y,p.y);
}`;
export const moteFrag = `varying float vA; void main(){ float r = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.,.93,.7)*vA*pow(max(1.-r,0.),1.6)*.9,1.); }`;

// ---------------------------------------------------------------- image post-process
export const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`;

export const aoFrag = /* glsl */ `
uniform sampler2D tDepth; uniform vec2 uNF,uTan; uniform vec3 uUp; uniform float uFocal; varying vec2 vUv;
float lin(float z){ return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x)); }
vec3 dir(vec2 uv){ return vec3((uv*2.-1.)*uTan,-1.); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  float d = lin(texture2D(tDepth,vUv).r), o = 0., w = 0., a = ign(gl_FragCoord.xy)*6.2832; float k = dot(uUp,dir(vUv))*d; vec2 asp = vec2(uTan.y/uTan.x,1.);
  for(int i=0;i<14;i++){
    float r = (float(i)+.5)/14., q = a+float(i)*2.39996; float R = mix(.06,.95,r*r);
    vec2 s = vUv + vec2(cos(q),sin(q))*asp*R*uFocal/d*.5; float e = lin(texture2D(tDepth,s).r), plane = k/dot(uUp,dir(s)), up = plane-e;
    float g = 1.-.55*r; o += smoothstep(.02,.1+R*.75,up)*(1.-smoothstep(1.1,2.6,up)*.7)*g; w += g;
  }
  gl_FragColor = vec4(1.-o/w, d, 0., 1.);
}`;
export const aoBlurFrag = /* glsl */ `
uniform sampler2D tAO; uniform vec2 uStep; varying vec2 vUv;
void main(){ vec2 c = texture2D(tAO,vUv).rg; float s = c.r, w = 1.;
  for(int y=-2;y<=1;y++) for(int x=-2;x<=1;x++){ vec2 q = texture2D(tAO,vUv+(vec2(x,y)+.5)*uStep).rg; float k = exp(-abs(q.g-c.g)*7.); s += q.r*k; w += k; }
  gl_FragColor = vec4(s/w,c.g,0.,1.); }`;
export const brightFrag = /* glsl */ `
uniform sampler2D tCol; uniform vec2 uStep; varying vec2 vUv;
void main(){ vec3 s = vec3(0.); for(int y=0;y<2;y++) for(int x=0;x<2;x++) s += min(texture2D(tCol,vUv+(vec2(x,y)*2.-1.)*uStep).rgb,vec3(4.)); s*=.25; float l = max(max(s.r,s.g),s.b); gl_FragColor = vec4(s*smoothstep(.5,1.3,l),1.); }`;
export const blurFrag = /* glsl */ `
uniform sampler2D tCol; uniform vec2 uStep; varying vec2 vUv;
void main(){ vec3 s = texture2D(tCol,vUv).rgb*.1964; vec2 a = uStep*1.4118, b = uStep*3.2941, c = uStep*5.1765;
  s += (texture2D(tCol,vUv+a).rgb+texture2D(tCol,vUv-a).rgb)*.2969; s += (texture2D(tCol,vUv+b).rgb+texture2D(tCol,vUv-b).rgb)*.0945; s += (texture2D(tCol,vUv+c).rgb+texture2D(tCol,vUv-c).rgb)*.0104; gl_FragColor = vec4(s,1.); }`;

export const finalFrag = /* glsl */ `
uniform sampler2D tCol,tAO,tBloom,tDepth; uniform vec2 uNF,uPx; uniform vec3 uFocus;
uniform float uTime,uAspect,uExpo,uAoOn; varying vec2 vUv;
float lin(float z){ return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float coc(float d){ return clamp((abs(d-uFocus.x)-.9)/uFocus.x*uFocus.y,0.,1.)*uFocus.z; }
vec3 shade(vec2 uv){ float a = uAoOn > .5 ? texture2D(tAO,uv).r : 1.; a = clamp(mix(1.,a,.95),0.,1.); vec3 c = texture2D(tCol,uv).rgb; vec3 k = mix(vec3(.10,.15,.11),vec3(1.),a); return c*mix(k, vec3(1.), .25*smoothstep(.3,1.2,max(c.r,c.b))); }
vec3 tone(vec3 c){
  const float S=.7, D=.18; float p=max(c.r,max(c.g,c.b)); if(p<S) return c;
  float d=1.-S, q=1.-d*d/(p+d-S); c*=q/p; return mix(c,vec3(q),1.-1./(D*(p-q)+1.)); }
void main(){
  vec3 c; float r0 = uFocus.y>0. ? coc(lin(texture2D(tDepth,vUv).r)) : 0.;
  if(uFocus.y>0.){
    float a = ign(gl_FragCoord.xy)*6.2832, w = 1.; c = shade(vUv);
    float R = max(r0, .0);
    if(uFocus.z*uFocus.y>.1) for(int i=0;i<18;i++){ float r = sqrt((float(i)+.5)/18.), t = a+float(i)*2.39996; vec2 s = vUv+vec2(cos(t),sin(t))*r*uFocus.z*uPx; float q = coc(lin(texture2D(tDepth,s).r)); float k = smoothstep(r*uFocus.z-1.,r*uFocus.z+1.,max(min(q,R+2.),0.)); if(R>.6||q>.6){ c += shade(s)*k; w += k; } }
    c /= w;
  } else c = shade(vUv);
  c += texture2D(tBloom,vUv).rgb*.03;
  c *= uExpo; c = tone(c);
  c = pow(max(c,0.),vec3(1./2.2));
  float l = dot(c,vec3(.25,.65,.1));
  c = mix(vec3(l),c,1.07); c = mix(c, c*vec3(.94,1.02,1.0)+vec3(.012,.020,.016), 1.-smoothstep(.05,.5,l));
  vec2 q = (vUv-.5)*vec2(min(uAspect,1.5)/1.5,1.); c *= 1.-.52*smoothstep(.28,.86,length(q));
  c += (ign(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.022;
  gl_FragColor = vec4(c,1.);
}`;
