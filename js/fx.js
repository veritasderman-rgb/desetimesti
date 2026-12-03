// Grafika navíc: stíny a pohyb slunce, moře a led, post-processing, jiskření a vlečky sněhu, mlha v údolích, slunce a Selûne.
// Modul dostane z index.html objekt CTX (scéna, kamera, světla, stav počasí…) a přidá se do smyčky přes CTX.PRE a CTX.render.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GLSL_NOISE = `
float fxHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float fxNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(fxHash(i),fxHash(i+vec2(1.,0.)),f.x), mix(fxHash(i+vec2(0.,1.)),fxHash(i+vec2(1.,1.)),f.x), f.y); }
`;

export function initFx(C){
  const { scene, camera, renderer, controls, sun, hemi, sky, skyUniforms, cur, state, DM, dmSave, HQ, B, PERF, clamp, smooth, $, el } = C;
  const LEVELS = ['low','medium','high'];
  const FX = { level:'low', auto:true, bad:0 };
  const wanted = () => (DM.gfx && DM.gfx!=='auto') ? DM.gfx : (HQ ? 'high' : 'low');

  // ------------------------------------------------------------------ společné uniformy
  const U = {
    uTime:{value:0}, uCamD:{value:60}, uSky:{value:skyUniforms.horizon.value}, uAur:{value:0}, uWave:{value:0.5},
    uSparkle:{value:0}, uValley:{value:0}, uValleyCol:{value:new THREE.Color(0xc9d4e4)}, uShore:{value:null},
    uB:{value:new THREE.Vector4(B.x0,B.z0,B.x1-B.x0,B.z1-B.z0)}, uFoam:{value:1}, uSunV:{value:new THREE.Vector3(0,0.2,1)},
  };

  // ------------------------------------------------------------------ slunce a měsíc: směr světla podle denní doby a ročního období
  const DAYLEN = {winter:[9.5,15.5], spring:[6.5,18.5], summer:[3.5,21.5], autumn:[7,17.5]};
  const MAXEL = {winter:11, spring:30, summer:46, autumn:24};
  const dayDir = new THREE.Vector3(), sunLight = new THREE.Vector3(), moonDir = new THREE.Vector3(-60,55,-40).normalize(), lightDir = new THREE.Vector3();
  let sunEl = 10;
  function computeSun(){
    const S = DAYLEN[C.SEASON.id] || DAYLEN.winter, h = DM.hour ?? 12, u = clamp((h-S[0])/(S[1]-S[0]), 0, 1);
    sunEl = Math.max(5.5, (MAXEL[C.SEASON.id]||11) * Math.sin(Math.PI*u));
    const a = (u-0.5)*Math.PI*0.86, e = sunEl*Math.PI/180;
    dayDir.set(-Math.sin(a)*Math.cos(e), Math.sin(e), Math.cos(a)*Math.cos(e)).normalize();
    const le = Math.max(sunEl, 18)*Math.PI/180; sunLight.set(-Math.sin(a)*Math.cos(le), Math.sin(le), Math.cos(a)*Math.cos(le)).normalize();
    lightDir.copy(sunLight).lerp(moonDir, smooth(0.25,0.75,cur.night)).normalize();
  }

  // obloha: záře u obzoru se drží slunce (dřív byla napevno na jihu)
  try{
    sky.material.uniforms.uSunDir = { value: dayDir };
    sky.material.fragmentShader = sky.material.fragmentShader
      .replace('uniform float glowAmt;', 'uniform float glowAmt; uniform vec3 uSunDir;')
      .replace('dot(normalize(vec3(0.0,0.05,1.0)), vP)', 'dot(normalize(vec3(uSunDir.x,max(uSunDir.y*0.5,0.03),uSunDir.z)), vP)');
    sky.material.needsUpdate = true;
  }catch(e){}

  // kotouč slunce
  const discTex = (inner, mid) => { const s=256, cv=document.createElement('canvas'); cv.width=cv.height=s; const g=cv.getContext('2d'), gr=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(inner,'rgba(255,250,235,1)'); gr.addColorStop(mid,'rgba(255,214,160,0.22)'); gr.addColorStop(1,'rgba(255,200,140,0)');
    g.fillStyle=gr; g.fillRect(0,0,s,s); const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; return t; };
  const sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({map:discTex(0.07,0.2), blending:THREE.AdditiveBlending, depthWrite:false, fog:false, transparent:true}));
  sunSpr.scale.setScalar(900); sunSpr.renderOrder=-9; sunSpr.frustumCulled=false; scene.add(sunSpr);

  // Selûne a její Slzy
  const moonTex = (()=>{ const s=256, cv=document.createElement('canvas'); cv.width=cv.height=s; const g=cv.getContext('2d');
    const halo=g.createRadialGradient(s/2,s/2,s*0.2,s/2,s/2,s/2); halo.addColorStop(0,'rgba(190,210,255,0.35)'); halo.addColorStop(1,'rgba(190,210,255,0)'); g.fillStyle=halo; g.fillRect(0,0,s,s);
    g.save(); g.beginPath(); g.arc(s/2,s/2,s*0.21,0,7); g.clip();
    const body=g.createRadialGradient(s*0.44,s*0.42,2,s/2,s/2,s*0.23); body.addColorStop(0,'#fbfdff'); body.addColorStop(1,'#c9d6ee'); g.fillStyle=body; g.fillRect(0,0,s,s);
    const r=C.mulberry(31); for(let i=0;i<16;i++){ const x=s*0.3+r()*s*0.4, y=s*0.3+r()*s*0.4, q=3+r()*13; g.fillStyle=`rgba(120,140,180,${0.10+r()*0.16})`; g.beginPath(); g.arc(x,y,q,0,7); g.fill(); }
    g.restore(); const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; return t; })();
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({map:moonTex, depthWrite:false, fog:false, transparent:true, opacity:0}));
  moon.scale.setScalar(520); moon.renderOrder=-9; moon.frustumCulled=false; scene.add(moon);
  const tears = (()=>{ const n=46, p=new Float32Array(n*3), r=C.mulberry(5);
    for(let i=0;i<n;i++){ const k=0.25+i/n*1.25; p.set([-k*330+(r()-0.5)*26, k*46+(r()-0.5)*20-(k*k*14), (r()-0.5)*20], i*3); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p,3));
    const m=new THREE.Points(g, new THREE.PointsMaterial({color:0xdfe9ff, size:2.3, sizeAttenuation:false, fog:false, transparent:true, opacity:0, depthWrite:false})); m.frustumCulled=false; m.renderOrder=-9; return m; })();
  scene.add(tears);

  // ------------------------------------------------------------------ stíny
  sun.shadow.mapSize.set(2048,2048); scene.add(sun.target);
  const NOSHADOW = new Set();
  function markShadows(){
    scene.traverse(o=>{ if(!o.isMesh || o.userData._sh) return; o.userData._sh=1; const m=o.material;
      if(!m || Array.isArray(m) || !(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial)) return;
      if(NOSHADOW.has(o)){ o.receiveShadow = o.userData._rcv!==false; return; }
      if(m.transparent && m.opacity<0.9) return;
      o.castShadow=true; o.receiveShadow=true; });
  }
  if(C.SEAX.mesh){ NOSHADOW.add(C.SEAX.mesh); }
  // Terén stín přijímá. Vrhá ho jen Kelvinova mohyla a krajina na jihu: Páteř světa je hned jižně od údolí a tak vysoká,
  // že by její stín při nízkém slunci zakryl celé Desetiměstí.
  for(const tm of C.TERRAIN.tiles){ const bb=tm.geometry.boundingBox, cx=(bb.min.x+bb.max.x)/2, cz=(bb.min.z+bb.max.z)/2;
    tm.userData._sh=1; tm.receiveShadow=true; tm.castShadow = bb.min.z>45 || Math.hypot(cx-12.35,cz+10.8)<6.5; }
  for(const m of C.SEASON_OBJ.lakes||[]) NOSHADOW.add(m);
  if(C.SEASON_OBJ.floes){ /* kry stín vrhají i přijímají */ }
  scene.traverse(o=>{ if(o.isMesh && o.geometry && o.geometry.type==='BoxGeometry' && o.material && o.material.color && o.material.color.getHex()===0x232c3d){ NOSHADOW.add(o); o.userData._rcv=false; } });   // podstavec mapy
  function setShadows(on){
    renderer.shadowMap.enabled = on; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = on;
    scene.traverse(o=>{ if(o.material){ (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{ m.needsUpdate=true; }); } });
  }
  const tgtV = new THREE.Vector3();
  function stepShadow(){
    const S = clamp(C.camD*0.95, 2.5, 460), D = S*4.5;
    tgtV.copy(controls.target); tgtV.y = 0;
    sun.target.position.copy(tgtV); sun.position.copy(tgtV).addScaledVector(lightDir, D);
    if(!sun.castShadow) return;
    const c = sun.shadow.camera; c.left=-S; c.right=S; c.top=S; c.bottom=-S; c.near=D*0.05; c.far=D+S*5; c.updateProjectionMatrix();
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = S*0.0032; sun.shadow.radius = 2.2;
  }

  // ------------------------------------------------------------------ terén: jiskření sněhu, mlha v údolích
  const patchTerrain = (mat)=>{
    mat.onBeforeCompile = (sh)=>{
      Object.assign(sh.uniforms, {uTime:U.uTime, uCamD:U.uCamD, uSparkle:U.uSparkle, uValley:U.uValley, uValleyCol:U.uValleyCol, uSunV:U.uSunV});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uTime, uCamD, uSparkle, uValley; uniform vec3 uValleyCol, uSunV;
${GLSL_NOISE}
float fxGlint(vec2 p, float cell, vec3 vd){ vec2 g=p/cell, id=floor(g); float h=fxHash(id);
  vec2 f=fract(g)-0.5-(vec2(fxHash(id+7.3),fxHash(id+13.1))-0.5)*0.6;
  float ph=fxHash(id+floor(dot(vd,vec3(23.0,7.0,31.0))*6.0+uTime*0.35+h*4.0));
  return step(0.955,h)*smoothstep(0.55,1.0,ph)*smoothstep(0.2,0.03,length(f)); }`)
        .replace('#include <opaque_fragment>', `
{ float snowA=smoothstep(0.50,0.74,min(vColor.r,vColor.g));
  if(uSparkle>0.001 && snowA>0.01){ vec3 vd=normalize(cameraPosition-vWP); float l=log2(max(uCamD,0.5)), fl=floor(l), fr=l-fl, c0=exp2(fl)*0.0034;
    float g=mix(fxGlint(vWP.xz,c0,vd), fxGlint(vWP.xz,c0*2.0,vd), fr);
    float fac=pow(max(dot(normalize(uSunV+vd), vec3(0.0,1.0,0.0)),0.0), 6.0);
    outgoingLight += vec3(1.0,0.97,0.92)*g*snowA*uSparkle*(0.35+2.6*fac); }
  if(uValley>0.001){ float nz=fxNoise(vWP.xz*0.11+vec2(uTime*0.012,uTime*0.007))*0.6+fxNoise(vWP.xz*0.33-vec2(uTime*0.02,0.0))*0.4;
    float vf=(1.0-smoothstep(0.02,1.25,vWP.y-nz*0.5))*uValley*(0.45+0.75*nz);
    outgoingLight=mix(outgoingLight, uValleyCol, clamp(vf,0.0,0.8)); } }
#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = ()=>'fx-terrain2'; mat.shadowSide = THREE.BackSide; mat.needsUpdate = true;
  };
  if(C.TERRAIN.mat) patchTerrain(C.TERRAIN.mat);

  // ------------------------------------------------------------------ moře a jezera: vlny, odlesk, pěna u břehu, odraz polární záře
  // vzdálenost od pevniny (míle) v mřížce přes celou mapu – z ní pěna a mělčiny
  { const N=640, W=B.x1-B.x0, D=B.z1-B.z0, d=new Float32Array(N*N), INF=1e6, sx=W/N, sz=D/N;
    for(let j=0;j<N;j++) for(let i=0;i<N;i++) d[j*N+i] = C.meshH(B.x0+(i+0.5)*sx, B.z0+(j+0.5)*sz) > 0.0 ? 0 : INF;
    const dg=Math.hypot(sx,sz);
    for(let j=0;j<N;j++) for(let i=0;i<N;i++){ const k=j*N+i; let v=d[k]; if(i>0) v=Math.min(v,d[k-1]+sx); if(j>0){ v=Math.min(v,d[k-N]+sz); if(i>0) v=Math.min(v,d[k-N-1]+dg); if(i<N-1) v=Math.min(v,d[k-N+1]+dg); } d[k]=v; }
    for(let j=N-1;j>=0;j--) for(let i=N-1;i>=0;i--){ const k=j*N+i; let v=d[k]; if(i<N-1) v=Math.min(v,d[k+1]+sx); if(j<N-1){ v=Math.min(v,d[k+N]+sz); if(i<N-1) v=Math.min(v,d[k+N+1]+dg); if(i>0) v=Math.min(v,d[k+N-1]+dg); } d[k]=v; }
    const px=new Uint8Array(N*N); for(let k=0;k<N*N;k++) px[k]=Math.round(255*clamp(1-d[k]/12,0,1));
    const t=new THREE.DataTexture(px,N,N,THREE.RedFormat,THREE.UnsignedByteType); t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true; U.uShore.value=t; }

  const patchWater = (mat, kind)=>{       // kind: 'sea' (led podle textury), 'lake' (volná voda), 'ice' (led na jezeře)
    mat.onBeforeCompile = (sh)=>{
      Object.assign(sh.uniforms, {uTime:U.uTime, uCamD:U.uCamD, uSky:U.uSky, uAur:U.uAur, uWave:U.uWave, uShore:U.uShore, uB:U.uB, uFoam:U.uFoam, uValley:U.uValley, uValleyCol:U.uValleyCol, uSparkle:U.uSparkle});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
      let f = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uTime, uCamD, uAur, uWave, uFoam, uValley, uSparkle; uniform vec3 uSky, uValleyCol; uniform sampler2D uShore; uniform vec4 uB;
float fxWater=0.0, fxFres=0.0;
${GLSL_NOISE}
vec2 fxWaveGrad(vec2 p, float t){ p+=0.6*vec2(sin(p.y*0.71+t*0.31), cos(p.x*0.63-t*0.27)); vec2 g=vec2(0.0);
  g+=vec2(0.80,0.60)*0.50*cos(dot(p,vec2(0.80,0.60))*1.00+t*1.10);
  g+=vec2(-0.45,0.89)*0.34*cos(dot(p,vec2(-0.45,0.89))*1.90+t*1.60);
  g+=vec2(0.96,-0.28)*0.26*cos(dot(p,vec2(0.96,-0.28))*3.10+t*2.10);
  g+=vec2(0.20,0.98)*0.20*cos(dot(p,vec2(0.20,0.98))*5.30+t*2.90); return g; }`);
      if(kind!=='ice'){
        f = f.replace('#include <map_fragment>', `#include <map_fragment>
fxWater = ${kind==='sea' ? '1.0-smoothstep(0.10,0.34,diffuseColor.r)' : '1.0'};
${kind==='sea' ? `{ float dmi=(1.0-texture2D(uShore,(vWP.xz-uB.xy)/uB.zw).r)*12.0, w=clamp(uCamD*0.016,1.5,7.0);
  float nz=fxNoise(vWP.xz*(2.2/w)+vec2(uTime*0.05,0.0));
  float band=0.5+0.5*sin(dmi/w*9.0-uTime*0.9+nz*5.0);
  float foam=(1.0-smoothstep(0.12*w,0.95*w,dmi))*smoothstep(0.35,0.9,band*0.65+nz*0.5)+(1.0-smoothstep(0.0,0.16*w,dmi))*0.8;
  float sh=1.0-smoothstep(0.0,2.6*w,dmi);
  diffuseColor.rgb=mix(diffuseColor.rgb, diffuseColor.rgb*1.5+vec3(0.0,0.035,0.045), sh*0.55*fxWater);
  diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.86,0.92,0.97), clamp(foam,0.0,1.0)*fxWater*uFoam*0.75); }` : ''}`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.16,fxWater);')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float l=log2(max(uCamD,0.5)), fl=floor(l), fr=l-fl, s0=exp2(fl)*0.011;
  vec2 g=mix(fxWaveGrad(vWP.xz/s0,uTime), fxWaveGrad(vWP.xz/(s0*2.0),uTime), fr)*(0.10+0.22*uWave)*fxWater;
  vec3 nw=normalize(vec3(-g.x,1.0,-g.y)); normal=normalize((viewMatrix*vec4(nw,0.0)).xyz); }`);
      }
      f = f.replace('#include <opaque_fragment>', `
{ fxFres=pow(1.0-max(dot(normalize(vViewPosition),normal),0.0),4.0);
  ${kind==='ice' ? `outgoingLight=mix(outgoingLight,uSky,fxFres*0.30);
  { vec3 vd=normalize(cameraPosition-vWP); float l=log2(max(uCamD,0.5)), c0=exp2(floor(l))*0.0028; vec2 id=floor(vWP.xz/c0);
    vec2 ff=fract(vWP.xz/c0)-0.5; float gl=step(0.975,fxHash(id))*smoothstep(0.6,1.0,fxHash(id+floor(dot(vd,vec3(19.0,5.0,27.0))*5.0+uTime*0.3)))*smoothstep(0.3,0.05,length(ff));
    outgoingLight+=vec3(0.9,0.97,1.0)*gl*uSparkle*0.9; }`
  : `outgoingLight=mix(outgoingLight,uSky,fxFres*0.55*fxWater);`}
  if(uAur>0.01){ float b=0.5+0.5*sin(vWP.x*0.55+sin(vWP.z*0.21+uTime*0.3)*2.5+uTime*0.22);
    vec3 ac=mix(vec3(0.10,0.85,0.48),vec3(0.42,0.26,0.86),0.5+0.5*sin(vWP.z*0.09+uTime*0.1));
    outgoingLight+=ac*uAur*(0.05+0.5*fxFres)*(0.35+0.65*b)${kind==='sea'?'*(0.3+0.7*fxWater)':''}; }
  if(uValley>0.001){ float nz=fxNoise(vWP.xz*0.11+vec2(uTime*0.012,uTime*0.007))*0.6+fxNoise(vWP.xz*0.33-vec2(uTime*0.02,0.0))*0.4;
    outgoingLight=mix(outgoingLight,uValleyCol,clamp(uValley*(0.45+0.75*nz)*${kind==='sea'?'0.55':'1.0'},0.0,0.8)); } }
#include <opaque_fragment>`);
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = ()=>'fx-water2-'+kind; mat.needsUpdate = true;
  };
  if(C.SEAX.mesh) patchWater(C.SEAX.mesh.material, 'sea');
  if(C.SEASON_OBJ.waterMat) patchWater(C.SEASON_OBJ.waterMat, 'lake');
  if(C.SEASON_OBJ.iceMat) patchWater(C.SEASON_OBJ.iceMat, 'ice');

  // ------------------------------------------------------------------ vlečky sněhu z hřebenů (při větru)
  const drift = (()=>{ const T=C.TERRAIN, ridge=[], r=C.mulberry(404);
    for(let j=2;j<T.NZ-2;j+=2) for(let i=3;i<T.NX-3;i+=2){ const h=T.HH[j*T.NX+i]; if(h<2.4) continue;
      if(h>T.HH[j*T.NX+i-3]+0.05 && h>T.HH[j*T.NX+i+3]+0.25 && r()<0.5) ridge.push([T.XS[i],h,T.ZS[j]]); }
    if(!ridge.length) return null;
    const near=ridge.filter(q=>q[2]<45), N=HQ?12000:3200, o=new Float32Array(N*3), s=new Float32Array(N);
    for(let k=0;k<N;k++){ const R=(near.length&&r()<0.6)?near:ridge, q=R[Math.floor(r()*R.length)]; o[k*3]=q[0]+(r()-0.5)*0.5; o[k*3+1]=q[1]; o[k*3+2]=q[2]+(r()-0.5)*0.9; s[k]=r(); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o,3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s,1));
    const m=new THREE.ShaderMaterial({transparent:true, depthWrite:false, uniforms:{uTime:U.uTime, uAmt:{value:0}, uPx:{value:600}, uLight:{value:new THREE.Color(1,1,1)}, uCamD:U.uCamD},
      vertexShader:`attribute float aSeed; uniform float uTime, uPx, uCamD; varying float vA;
        void main(){ float life=fract(uTime*0.07*(0.6+aSeed)+aSeed*17.0), L=1.6+aSeed*3.4; vec3 p=position;
          p.x+=life*L; p.z+=life*L*0.3+sin(aSeed*91.0+life*6.0)*0.12; p.y+=sin(life*3.14159)*0.22*(0.4+fract(aSeed*7.7))-life*life*0.55;
          vA=sin(life*3.14159)*(0.35+0.65*fract(aSeed*3.3));
          vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(uPx*(0.12+0.4*life)/max(-mv.z,0.001), 1.5, 13.0); }`,
      fragmentShader:`uniform float uAmt; uniform vec3 uLight; varying float vA;
        void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d)*vA*uAmt; if(a<0.004) discard; gl_FragColor=vec4(uLight,a*0.62); }`});
    const p=new THREE.Points(g,m); p.frustumCulled=false; p.renderOrder=3; scene.add(p); return p; })();

  // ------------------------------------------------------------------ post-processing
  let composer=null, bloom=null, finish=null, hold=null, fade=0, fadeT=0; const size=new THREE.Vector2(); let lastPR=0, lastW=0, lastH=0;
  const FinishShader = {
    uniforms:{ tDiffuse:{value:null}, tHold:{value:null}, uFade:{value:0}, uTilt:{value:0}, uVig:{value:0.3}, uSunUV:{value:new THREE.Vector2(0.5,0.5)}, uRays:{value:0}, uAspect:{value:1}, uTime:{value:0}, uGrade:{value:1} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`uniform sampler2D tDiffuse, tHold; uniform float uFade, uTilt, uVig, uRays, uAspect, uTime, uGrade; uniform vec2 uSunUV; varying vec2 vUv;
      float lum(vec3 c){ return dot(c,vec3(0.2126,0.7152,0.0722)); }
      void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb;
        if(uTilt>0.001){ float r=uTilt*pow(clamp(abs(vUv.y-0.56)*2.1,0.0,1.0),1.8)*0.012; if(r>0.0002){ vec3 s=c;
            for(int i=0;i<12;i++){ float a=float(i)*2.39996, q=sqrt((float(i)+0.5)/12.0); s+=texture2D(tDiffuse, vUv+vec2(cos(a)/uAspect,sin(a))*r*q).rgb; } c=s/13.0; } }
        if(uRays>0.001){ vec2 d=(uSunUV-vUv); float dist=length(d*vec2(uAspect,1.0)); d*=1.0/28.0*0.92; vec2 p=vUv; float acc=0.0, w=1.0;
          for(int i=0;i<28;i++){ p+=d; vec3 s=texture2D(tDiffuse,clamp(p,0.0,1.0)).rgb; acc+=max(lum(s)-1.15,0.0)*w; w*=0.955; }
          c+=vec3(1.0,0.86,0.66)*acc*uRays*0.035*smoothstep(1.5,0.0,dist); }
        if(uFade>0.001) c=mix(c, texture2D(tHold,vUv).rgb, uFade);
        float l=lum(c); c=mix(c, c*mix(vec3(0.94,0.98,1.06), vec3(1.05,1.01,0.95), smoothstep(0.05,0.6,l)), 0.55*uGrade);
        vec2 q=vUv-0.5; c*=1.0-uVig*pow(clamp(length(q*vec2(1.05,1.25))*1.25,0.0,1.0),2.6);
        gl_FragColor=vec4(c,1.0); }` };
  function buildPost(){
    if(composer) return;
    renderer.getSize(size); const pr=renderer.getPixelRatio();
    const rt=new THREE.WebGLRenderTarget(Math.max(2,size.x*pr), Math.max(2,size.y*pr), {type:THREE.HalfFloatType, samples:4});
    composer=new EffectComposer(renderer, rt); composer.setPixelRatio(pr); composer.setSize(size.x,size.y);
    composer.addPass(new RenderPass(scene,camera));
    bloom=new UnrealBloomPass(new THREE.Vector2(size.x,size.y), 0.36, 0.6, 0.86); composer.addPass(bloom);
    finish=new ShaderPass(FinishShader); composer.addPass(finish);
    composer.addPass(new OutputPass());
    hold=new THREE.WebGLRenderTarget(Math.max(2,Math.floor(size.x*pr)), Math.max(2,Math.floor(size.y*pr)), {type:THREE.HalfFloatType});
    finish.uniforms.tHold.value=hold.texture; lastPR=pr; lastW=size.x; lastH=size.y;
  }
  const sunP=new THREE.Vector3();
  function renderPost(){
    renderer.getSize(size); const pr=renderer.getPixelRatio();
    if(pr!==lastPR || size.x!==lastW || size.y!==lastH){ composer.setPixelRatio(pr); composer.setSize(size.x,size.y); hold.setSize(Math.max(2,Math.floor(size.x*pr)),Math.max(2,Math.floor(size.y*pr))); lastPR=pr; lastW=size.x; lastH=size.y; }
    const u=finish.uniforms; u.uAspect.value=size.x/Math.max(1,size.y); u.uTime.value=U.uTime.value; u.uFade.value=fade*fade*(3-2*fade);
    u.uTilt.value = C.film ? 0 : smooth(11,2.2,C.camD)*0.7;
    sunP.copy(camera.position).addScaledVector(dayDir,3600).project(camera);
    const on = sunP.z<1 && Math.abs(sunP.x)<1.5 && Math.abs(sunP.y)<1.5, cl=Math.min(1,cur.clouds);
    u.uSunUV.value.set(sunP.x*0.5+0.5, sunP.y*0.5+0.5);
    u.uRays.value = on ? (1-cur.night)*(1-cl*0.92)*(1-smooth(20,44,sunEl))*(1-Math.min(1,cur.snow)*0.6) : 0;
    bloom.strength = 0.30 + cur.night*0.14;
    composer.render();
  }
  const plainRender = C.render;
  function applyLevel(lv){
    FX.level = lv; const post = lv!=='low', sh = lv==='high';
    if(post) buildPost();
    if(renderer.shadowMap.enabled !== sh || sun.castShadow !== sh) setShadows(sh);
    C.render = post ? renderPost : plainRender;
    if(drift) drift.visible = true;
  }

  // prolnutí při změně ročního období: poslední snímek se podrží a plynule přejde do nového stavu
  function dissolve(){ if(FX.level==='low' || !composer || !window.__ready) return;
    try{ const rt=renderer.getRenderTarget(); renderer.setRenderTarget(hold); renderer.clear(); renderer.render(scene,camera); renderer.setRenderTarget(rt); fade=1; fadeT=performance.now(); }catch(e){ fade=0; } }
  { const _as=C.fn.applySeason; C.fn.applySeason=function(id){ dissolve(); return _as(id); }; }
  C.dissolve = dissolve;

  // ------------------------------------------------------------------ krok před každým snímkem
  let scan=0; const winBase=new THREE.Color(0xffb25c), col=new THREE.Color();
  C.PRE.push((t,dt)=>{
    U.uTime.value=t; U.uCamD.value=C.camD;
    computeSun(); stepShadow();
    const n=cur.night, cl=Math.min(1,cur.clouds), far=smooth(260,560,C.camD), snowy=C.SEASON.patch>0.4?1:0;
    U.uSunV.value.copy(lightDir);
    U.uWave.value = 0.35+cur.wind*0.9;
    U.uSparkle.value = snowy*(1-cl*(1-far*0.6))*(1-Math.min(1,cur.snow)*0.8)*(0.22+0.78*(1-n))*(1-smooth(500,1100,C.camD));
    // mlha v údolích: nejsilnější za svítání a soumraku, za bezvětří
    const S=DAYLEN[C.SEASON.id]||DAYLEN.winter, h=DM.hour??12, edge=Math.max(smooth(1.6,0.2,Math.abs(h-S[0])), smooth(1.6,0.2,Math.abs(h-S[1])));
    U.uValley.value = state.night&&!edge ? 0.16*(1-cur.wind)*(1-smooth(60,260,C.camD)) : (0.10+0.42*edge+0.10*n)*(1-cur.wind*0.85)*(1-Math.min(1,cur.snow)*0.5)*(1-smooth(60,260,C.camD));
    U.uValleyCol.value.copy(scene.fog.color).lerp(col.set(0xffffff), 0.25*(1-n));
    U.uAur.value = (C.auMat ? C.auMat.uniforms.uK.value : 0) * (1-smooth(300,520,C.camD));
    U.uFoam.value = smooth(14,45,C.camD);
    // slunce, měsíc
    sunSpr.position.copy(camera.position).addScaledVector(dayDir,3600);
    const sv=(1-n)*(1-cl*0.9); sunSpr.material.opacity=sv; sunSpr.visible=sv>0.01; sunSpr.material.color.setRGB(3.0,2.5,1.9);
    moon.position.copy(camera.position).addScaledVector(moonDir,3700); tears.position.copy(moon.position);
    const mv=smooth(0.35,0.9,n)*(1-cl*0.92); moon.material.opacity=mv; moon.visible=mv>0.01; tears.material.opacity=mv*0.85; tears.visible=moon.visible;
    tears.lookAt(camera.position);
    // okna domů v noci září víc (aby je zachytil bloom)
    C.winMat.color.copy(winBase).multiplyScalar(1+1.9*n);
    if(FX.level!=='low') for(const g of C.glows) g.material.opacity*=0.5;      // záře měst: s bloomem stačí polovina
    if(drift){ const a=smooth(0.3,0.85,cur.wind)*snowy*(1-far); drift.visible=a>0.01; drift.material.uniforms.uAmt.value=a; drift.material.uniforms.uPx.value=renderer.domElement.height*0.7;
      drift.material.uniforms.uLight.value.setRGB(1,1,1).multiplyScalar(0.42+0.58*(1-n)); }
    if(fade>0) fade=Math.max(0,1-(performance.now()-fadeT)/1700);   // podle skutečného času, ať prolnutí neuvízne na pomalém stroji
    if((scan++)%150===0){ if(FX.level==='high') markShadows();
      // když zařízení nestíhá ani při nejnižším rozlišení, uber efekty (jen při volbě „automaticky“)
      if((!DM.gfx||DM.gfx==='auto') && FX.level!=='low' && PERF.fps && PERF.fps<19 && PERF.pr<=PERF.min+0.01){ if(++FX.bad>=3){ FX.bad=0; applyLevel(LEVELS[LEVELS.indexOf(FX.level)-1]); } } else FX.bad=0; }
  });

  // ------------------------------------------------------------------ volba v panelu DM
  { const row=el('div',{class:'row'},'<span>Grafika</span><select class="btn" id="dmGfx" style="max-width:none"><option value="auto">automaticky</option><option value="high">vysoká (stíny, efekty)</option><option value="medium">střední (efekty)</option><option value="low">nízká</option></select>');
    const a=$('dmShot'); if(a&&a.parentNode) a.parentNode.after(row);
    const s=$('dmGfx'); if(s){ s.value=DM.gfx||'auto'; s.onchange=()=>{ DM.gfx=s.value; dmSave(); applyLevel(wanted()); markShadows(); }; } }

  applyLevel(wanted()); if(FX.level==='high') markShadows();
  window.__fx = { FX, U, applyLevel, dayDir, lightDir, get composer(){ return composer; } };
}
