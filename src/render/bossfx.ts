import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import { BEND, NOISE, PARS } from './vfx/glsl.ts';

/** The light of the Queen's attacks. Every mesh exists from the start and is only shown when needed; nothing here allocates per frame. */
type U = Record<string, THREE.IUniform>;
const t = { value: 0 }, scroll = { value: 0 };
/** Premultiplied: glows a little and covers a little, so it reads on a pale sky and on a dark road alike. */
const soft = (vertexShader: string, fragmentShader: string, uniforms: U, road = false) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: road, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { t, uS: scroll, ...uniforms }, vertexShader: PARS + vertexShader, fragmentShader: NOISE + fragmentShader });
const FLAT = /* glsl */`varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; ${BEND} gl_Position=projectionMatrix*mvPosition; }`;
/** Always faces the camera; uR is its half size in metres. */
const FACE = /* glsl */`uniform float uR; varying vec2 vP; void main(){ vP=position.xy; vec4 mvPosition=modelViewMatrix*vec4(0.,0.,0.,1.); ${BEND} mvPosition.xy+=position.xy*uR; gl_Position=projectionMatrix*mvPosition; }`;
const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const swarm = (n: number) => { const g = new THREE.InstancedBufferGeometry(), q = quad(), h = new Float32Array(n * 4); for (let i = 0; i < h.length; i++) h[i] = Math.random(); g.setAttribute('position', q.attributes.position); g.setIndex(q.index); g.setAttribute('h', new THREE.InstancedBufferAttribute(h, 4)); g.instanceCount = n; return g; };
const road = (w: number, n = 32) => new THREE.PlaneGeometry(w, 1, 1, n).rotateX(-Math.PI / 2).translate(0, 0, -0.5);

class Ray {
  busy = false; private aim: THREE.Mesh; private beam: THREE.Mesh; private hit: THREE.Mesh;
  private u = { uK: { value: 0 }, uA: { value: 0 }, uF: { value: 0 }, uL: { value: 20 }, uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() } };
  constructor(add: (g: THREE.BufferGeometry, m: THREE.Material, order: number) => THREE.Mesh) {
    // on the road: two thin lines on the edges of the lane, and between them a pattern that fills from her end to his; once it burns, a scorched strip
    this.aim = add(road(2.16), soft(FLAT, /* glsl */`varying vec2 vU; varying vec3 vW; uniform float t,uS,uK,uA,uF,uL; void main(){
      float z=vU.y*uL, x=abs(vU.x-.5)*2., far=1.-vU.y, ends=smoothstep(0.,1.5,z)*smoothstep(uL,uL-3.,z);
      float line=smoothstep(.90,.93,x)*smoothstep(1.,.975,x), front=1.-uK*1.12, on=smoothstep(front-.02,front+.03,vU.y), lead=exp(-pow((vU.y-front)*uL*.9,2.));
      float f=fract(z*.55+t*1.6-x*.75), chev=smoothstep(.06,.14,f)*smoothstep(.56,.46,f)*smoothstep(.88,.78,x);
      float a=(line*(.55+.4*uK)+chev*on*(.34+.36*uK)+on*.10+lead*.55*step(x,.93))*ends*uA*(1.-uF)*(.86+.14*sin(t*(14.+uK*22.)));
      vec3 c=mix(vec3(.78,.10,.52),vec3(1.,.42,.80),line*.5+lead*.5)*a;
      float n=vn(vec2(x*5.,(uS-vW.z)*1.3))*.6+vn(vec2(x*13.,(uS-vW.z)*4.))*.4, hot=smoothstep(1.02,.2,x+(n-.5)*.5)*uF*ends; // scorched while it burns
      c+=mix(vec3(.50,.03,.32),vec3(1.05,.46,.78),smoothstep(.55,.0,x+(n-.5)*.35))*hot*.85; a+=hot*.62; gl_FragColor=vec4(c,min(a*.8,1.)); }`, this.u, true), 3);
    const strip: number[] = [], ix: number[] = []; for (let i = 0; i <= 48; i++) { strip.push(-1, i / 48, 0, 1, i / 48, 0); if (i < 48) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3)); g.setIndex(ix);
    this.beam = add(g, soft(/* glsl */`uniform vec3 uFrom,uTo; uniform float uF; varying vec2 vP; varying float vS;
      void main(){ vP=position.xy; vec3 ax=uTo-uFrom; float len=length(ax); ax/=len; vec3 c=cameraPosition-uFrom; vec3 sd=normalize(cross(c-ax*dot(c,ax),ax)); vS=position.y*len;
        float w=mix(.62,1.02,position.y)+.35*exp(-vS*.7); vec4 mvPosition=viewMatrix*vec4(uFrom+ax*vS+sd*position.x*w,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`,
    /* glsl */`uniform float t,uF; varying vec2 vP; varying float vS; void main(){ float x=abs(vP.x), n=vn(vec2(vP.x*3.,vS*.45-t*24.)), n2=vn(vec2(vP.x*8.+7.,vS*1.1-t*40.));
        float w=.34+.05*sin(vS*1.3-t*50.), core=1.-smoothstep(w-.16,w+.02,x+(n-.5)*.16), body=1.-smoothstep(.40,.86,x+(n2-.5)*.18), sheath=1.-smoothstep(.70,1.,x);
        vec3 c=mix(vec3(.30,.02,.26),vec3(1.0,.09,.62),body); c=mix(c,vec3(1.12,.40,.86),smoothstep(.45,.9,n)*body*.8); c=mix(c,vec3(1.22,.74,1.02),core);
        float a=max(sheath*.40,max(body*.86,core*.95))*uF*smoothstep(0.,.03,vP.y); gl_FragColor=vec4(c*a,a); }`, this.u), 7);
    this.hit = add(swarm(42), soft(/* glsl */`attribute vec4 h; uniform vec3 uTo; uniform float t,uF; varying vec2 vP; varying float vK; varying float vG;
      void main(){ vP=position.xy; vec4 mvPosition; vK=uF; if(h.x<.08){ vG=1.; mvPosition=viewMatrix*vec4(uTo+vec3(0.,.12,0.),1.); ${BEND} mvPosition.xy+=position.xy*vec2(1.7,.95)*(.9+.1*sin(t*61.+h.y*9.))*uF; }
        else { vG=0.; float q=t*mix(1.8,3.2,h.w)+h.y*7., f=fract(q), a=6.283*fract(h.z+floor(q)*.618); vec3 d=vec3(cos(a)*1.9,2.2+2.6*h.x,sin(a)*1.5-1.2); vec3 p=uTo+d*f*1.15-vec3(0.,f*f*3.6,0.), v=normalize(d-vec3(0.,f*6.,0.));
          mvPosition=viewMatrix*vec4(p,1.); ${BEND} vec3 e=normalize((viewMatrix*vec4(v,0.)).xyz); mvPosition.xyz+=normalize(cross(e,-mvPosition.xyz)+1e-5)*position.x*.05*(1.-f)*uF+e*position.y*.34*(1.-f*.6); vK*=1.-f; }
        gl_Position=projectionMatrix*mvPosition; }`,
    /* glsl */`varying vec2 vP; varying float vK,vG; void main(){ if(vG>.5){ float r=length(vP), g=max(0.,1.-r); g*=g; gl_FragColor=vec4(mix(vec3(1.,.12,.62),vec3(1.2,.9,1.1),smoothstep(.35,.9,g))*g*vK,g*vK*.5); return; }
        float g=max(0.,1.-abs(vP.x))*(1.-abs(vP.y))*vK; gl_FragColor=vec4(mix(vec3(1.2,.25,.8),vec3(1.4,1.,.8),g)*g*1.6,g*.4); }`, this.u), 13); (this.hit.material as THREE.Material).depthTest = false; // or the road would cut the glow in half
  }
  /** `k` 0..1 while she aims, `f` 0..1 how strongly it burns. */
  set(x: number, rel: number, k: number, f: number, from: THREE.Vector3) {
    this.busy = true; const u = this.u, L = rel + 5; this.aim.visible = true; this.aim.position.set(x, 0.06, 5); this.aim.scale.z = L; u.uL.value = L; u.uK.value = k; u.uA.value = Math.min(1, k * 7); u.uF.value = f;
    this.beam.visible = this.hit.visible = f > 0.01; u.uFrom.value.copy(from); u.uTo.value.set(x, 0.05, 1.7);
  }
  end() { if (!this.busy) this.aim.visible = this.beam.visible = this.hit.visible = false; this.busy = false; }
}

export class BossFx {
  readonly root = new THREE.Group(); private rays: Ray[] = [];
  private crest: THREE.Mesh; private crack: THREE.Mesh; private dust: THREE.Mesh; private w = { uZ: { value: 0 }, uA: { value: 0 }, uL: { value: 1 }, uV: { value: 16 } };
  private maw: THREE.Mesh; private m = { uR: { value: 1 }, uK: { value: 0 }, uC: { value: new THREE.Color() } };
  private heart: THREE.Mesh; private h = { uR: { value: 1 }, uK: { value: 0 }, uB: { value: 0 }, uT: { value: 0 } };
  private rings: { o: THREE.Mesh; u: { uR: THREE.IUniform; uF: THREE.IUniform; uT: THREE.IUniform }; t: number; len: number; size: number }[] = [];
  private bar: THREE.Mesh; private b = { uA: { value: 0 }, uG: { value: 1 } };
  private cloud: THREE.Mesh; private c = { uR: { value: 40 }, uK: { value: 0 }, uF: { value: 0 } };
  private free: THREE.Mesh; private tide: THREE.Mesh; private fr = { uD: { value: 0 }, uAt: { value: new THREE.Vector3() } };
  constructor(scene: THREE.Object3D) {
    scene.add(this.root); this.root.name = 'bossfx';
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; this.root.add(o); return o; };
    for (let i = 0; i < 3; i++) this.rays.push(new Ray(add));
    // ───────── shock wave: a curling crest, the cracked road it leaves behind, and dust
    this.crest = add(new THREE.PlaneGeometry(2, 1, 72, 16), soft(/* glsl */`uniform float t,uZ,uA; varying vec2 vP; varying float vN;
      void main(){ float x=position.x, v=position.y+.5; float n=vnv(vec2(x*7.+t*1.5,t*5.)), n2=vnv(vec2(x*19.-t*2.,t*9.)); vN=n; vP=vec2(x,v);
        float h=(.56+.22*n+.20*n2*n2)*uA*smoothstep(1.,.96,abs(x)); float a=v*3.1416; // up the back, over the lip, down the front
        float y=h*pow(sin(a),.7), z=mix(-1.15,.42,smoothstep(0.,.75,v))+.30*smoothstep(.45,.75,v)*smoothstep(1.,.7,v)+.10*(n-.5);
        vec4 mvPosition=viewMatrix*vec4(x*4.95,y+.03,uZ+z,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`.replace('void main', 'float vhv(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vnv(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(vhv(i),vhv(i+vec2(1,0)),f.x),mix(vhv(i+vec2(0,1)),vhv(i+vec2(1,1)),f.x),f.y); }\nvoid main'),
    /* glsl */`uniform float t,uA; varying vec2 vP; varying float vN; void main(){ float v=vP.y, up=sin(v*3.1416); float vein=vn(vec2(vP.x*22.,v*5.-t*7.)), lip=smoothstep(.62,.98,up+(vein-.5)*.25), front=smoothstep(.5,.62,v);
        vec3 c=mix(vec3(.16,.02,.20),vec3(.62,.05,.44),smoothstep(.1,.75,up)); c=mix(c,vec3(1.05,.16,.68),smoothstep(.55,.85,vein)*.8*up+lip*.7); c=mix(c,vec3(1.3,.82,1.12),lip*smoothstep(.45,.8,vein+lip*.35)*(.55+.45*front));
        float a=smoothstep(0.,.10,v)*smoothstep(1.,.95,v)*min(uA,1.)*smoothstep(1.,.97,abs(vP.x)); gl_FragColor=vec4(c*a,a*.96); }`, this.w), 6);
    this.crack = add(road(9.7, 40), soft(FLAT, /* glsl */`varying vec2 vU; varying vec3 vW; uniform float t,uS,uA,uL,uZ;
      vec2 hh(vec2 p){ return vec2(vh(p),vh(p+17.3)); }
      void main(){ float back=uZ-vW.z; vec2 p=vec2(vW.x*.62,(uS-vW.z)*.55), i=floor(p), f=fract(p); float a1=8.,a2=8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)), o=g+hh(i+g)-f; float d=dot(o,o); if(d<a1){ a2=a1; a1=d; } else if(d<a2) a2=d; }
        float e=sqrt(a2)-sqrt(a1), side=smoothstep(1.,.86,abs(vU.x-.5)*2.); // behind the crest: cracks that glow, then go dark; before it: a wash of light
        float k=step(0.,back)*exp(-back*.17)*smoothstep(uL,uL-3.,back), l=smoothstep(.13,.02,e), soot=smoothstep(.34,.0,e)*.5, ahead=step(back,0.)*exp(back*.75);
        vec3 c=(vec3(1.05,.16,.68)*l+vec3(.34,.02,.22)*smoothstep(.4,.0,e))*k+vec3(.70,.07,.44)*ahead*.7; gl_FragColor=vec4(c*uA*side,(l*.7+soot)*k*uA*side+ahead*.35*uA*side); }`, this.w, true), 2);
    this.dust = add(swarm(64), soft(/* glsl */`attribute vec4 h; uniform float t,uZ,uA; varying vec2 vP; varying vec3 vI;
      void main(){ vP=position.xy; float q=t*mix(1.3,2.1,h.w)+h.y*5., f=fract(q), x=(fract(h.x+floor(q)*.618)*2.-1.)*4.9; vec3 p=vec3(x,.18+f*(.7+1.1*h.z)-f*f*.35,uZ-.5-f*(3.5+4.*h.w)); vI=vec3(f,h.x*31.+floor(q),uA);
        vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} mvPosition.xy+=position.xy*mix(.35,1.15,sqrt(f))*(.7+.6*h.z); gl_Position=projectionMatrix*mvPosition; }`,
    /* glsl */`varying vec2 vP; varying vec3 vI; void main(){ float n=vn(vP*2.1+vI.y)*.65+vn(vP*4.6+vI.y*2.)*.35, d=1.-length(vP)+(n-.5)*.8, a=smoothstep(.2,.65,d)*(1.-vI.x)*min(1.,vI.x*6.)*.55*vI.z; vec3 c=mix(vec3(.24,.13,.28),vec3(.72,.42,.62),smoothstep(-.6,.7,vP.y+(n-.5))); c=mix(vec3(.95,.2,.66),c,smoothstep(0.,.35,vI.x)); gl_FragColor=vec4(c*a,a); }`, this.w), 8);
    // ───────── what gathers in her mouth
    this.maw = add(quad(), soft(FACE, /* glsl */`uniform float t,uK; uniform vec3 uC; varying vec2 vP; void main(){ float r=length(vP), a=atan(vP.y,vP.x), g=exp(-r*r*16.), hot=exp(-r*r*70.), id=floor(a*4.4563), s=vh(vec2(id,3.)), k=abs(fract(a*4.4563)-.5);
        float f=fract(r*1.1+t*(1.4+s)+s*5.), in_=max(0.,1.-k*4.5)*smoothstep(.0,.12,f)*smoothstep(.4,.12,f)*smoothstep(1.,.75,r)*smoothstep(.12,.3,r); // threads of light drawn in
        vec3 c=uC*(g*1.1+in_*.9)+vec3(1.25,1.1,1.25)*hot; gl_FragColor=vec4(c*uK,(g*.55+hot*.4+in_*.5)*uK); }`, this.m), 14);
    // ───────── the heart's own light; `uB` turns it into the shafts that burst out of her when she dies
    this.heart = add(quad(), soft(FACE, /* glsl */`uniform float t,uK,uB,uT; varying vec2 vP; void main(){ float r=length(vP); float g=exp(-r*r*mix(13.,7.,uB))*smoothstep(1.,.7,r);
        vec2 w=vP/max(r,1e-3); float sh=vn(w*3.2+vec2(9.,9.+t*.5))*.6+vn(w*8.+vec2(33.-t*.9,13.))*.4; /* round, so without a seam */ sh=smoothstep(.52,.78,sh)*smoothstep(1.,.15,r)*uB; vec3 c=mix(mix(vec3(1.,.13,.62),vec3(1.1,.62,.45),uB*.6),vec3(.16,1.05,.98),uT); gl_FragColor=vec4((c*(g*mix(.75,.42,uB)+sh*.8)+vec3(1.1,.85,.9)*exp(-r*r*60.)*(.2+uB*.5))*uK,(g*.30+sh*.42)*uK); }`, this.h), 9);
    for (let i = 0; i < 2; i++) { const u = { uR: { value: 1 }, uF: { value: 1 }, uT: { value: 0 } }; this.rings.push({ o: add(quad(), soft(FACE, /* glsl */`uniform float uF,uT; varying vec2 vP; void main(){ float r=length(vP), w=mix(.16,.05,uF), g=smoothstep(w,0.,abs(r-.82)), i=smoothstep(.3,.82,r)*step(r,.82)*.25, a=(g+i)*pow(1.-uF,1.3); gl_FragColor=vec4(mix(mix(vec3(.95,.14,.62),vec3(1.1,.7,.95),g*.6),mix(vec3(.10,.85,.82),vec3(.8,1.25,1.15),g*.6),uT)*a,a*.5); }`, u), 10), u, t: 9, len: 0.8, size: 14 }); }
    // ───────── sweep: a band of light at head height comes down the road on the beat, with clear air under it
    const bar = new THREE.PlaneGeometry(9.7, 1.5, 24, 1).translate(0, 2.05, 0);
    this.bar = add(bar, soft(FLAT, /* glsl */`varying vec2 vU; varying vec3 vW; uniform float t,uA,uG; void main(){ float y=vU.y, low=smoothstep(.13,.02,y)+smoothstep(.0,.06,y)*.0, f=fract(vU.x*7.*uG+y*.5*uG-t*3.2), c=smoothstep(.08,.2,f)*smoothstep(.62,.5,f); float e=smoothstep(0.,.04,vU.x)*smoothstep(1.,.96,vU.x), a=(low*.95+c*.38*(1.-y*.7)+.16*(1.-y))*e*uA; gl_FragColor=vec4(mix(vec3(.80,.10,.52),vec3(1.1,.55,.9),low*.7)*a,a*.62); }`, this.b), 5);
    // ───────── the last flash, deep in the clouds
    this.cloud = add(quad(), soft(FACE, /* glsl */`uniform float t,uK,uF; varying vec2 vP; void main(){ vec2 q=vP*vec2(1.,1.7); float n=vn(q*3.+4.)*.6+vn(q*7.-t*.2)*.4, r=length(q)+(n-.5)*.55, g=smoothstep(1.,.05,r)*min(uK,1.); vec3 c=mix(mix(vec3(.62,.05,.40),vec3(1.2,.62,.58),smoothstep(.35,1.,g)),mix(vec3(.05,.55,.56),vec3(.75,1.25,1.1),smoothstep(.35,1.,g)),uF); gl_FragColor=vec4(c*g,g*mix(.86,.6,uF)); }`, this.c), 9);
    // ───────── the light she had stolen, set free: ribbons and sparks that burst out of her heart, hang, and climb away over his head; under them a tide of it runs down the road
    this.free = add(swarm(420), soft(/* glsl */`attribute vec4 h; uniform vec3 uAt; uniform float uD; varying vec2 vP; varying vec3 vI;
      vec3 way(float q, vec3 d, float s){ float e=1.-exp(-q*2.1); return uAt+d*e*mix(9.,30.,s)+vec3(sin(q*1.7+s*40.)*1.6*e,q*q*(1.1+2.2*s)-e*1.5,cos(q*1.3+s*23.)*1.6*e); }
      void main(){ vP=position.xy; float q=max(0.,uD-h.w*h.w*.9), a=6.2832*h.x, y=h.y*1.7-.55; vec3 d=normalize(vec3(cos(a),y,sin(a)*.8+.15)); vec3 p=way(q,d,h.z), v=way(q+.05,d,h.z)-p; float sp=length(v)*20.;
        vec4 mvPosition=viewMatrix*vec4(p,1.); float near=smoothstep(2.5,7.,-mvPosition.z); vI=vec3(smoothstep(0.,.06,q)*(1.-smoothstep(2.3,3.6,q))*near,h.x*17.,step(.86,fract(h.w*13.7))); ${BEND}
        vec3 e=normalize((viewMatrix*vec4(v+1e-5,0.)).xyz); float w=mix(.07,.24,h.y*h.z)*(1.+.8*vI.z); mvPosition.xyz+=normalize(cross(e,-mvPosition.xyz)+1e-5)*position.x*w+e*position.y*(w+min(sp*.075,2.6)); gl_Position=projectionMatrix*mvPosition; }`,
    /* glsl */`varying vec2 vP; varying vec3 vI; uniform float t; void main(){ float g=max(0.,1.-abs(vP.x))*(1.-vP.y*vP.y), c=g*g; g*=vI.x*(.8+.2*sin(t*17.+vI.y)); vec3 k=mix(vec3(.10,.95,.90),vec3(1.25,.92,.40),vI.z); gl_FragColor=vec4((k*1.2+vec3(.9)*c)*g,g*.35); }`, this.fr), 15);
    this.tide = add(road(9.7, 40), soft(FLAT, /* glsl */`varying vec2 vU; varying vec3 vW; uniform float t,uS,uD; void main(){ float z=vW.z, f=-26.+uD*34., b=f-z, n=vn(vec2(vW.x*1.4,(uS-z)*.5+t))*.6+vn(vec2(vW.x*4.,(uS-z)*1.7-t*2.))*.4, x=abs(vU.x-.5)*2.;
        float a=smoothstep(-.4,.6,b)*exp(-max(b,0.)*.085)*smoothstep(1.,.8,x)*(1.-smoothstep(1.2,2.6,uD)), lip=exp(-b*b*.9), v=smoothstep(.42,.6,n); gl_FragColor=vec4((vec3(.06,.70,.68)*(.25+v*.8)+vec3(.8,1.3,1.2)*lip)*a,a*(.25+.35*lip)); }`, this.fr, true), 3);
  }
  /** `d` = seconds since the light broke out of her at `at`. */
  freed(at: THREE.Vector3, d: number) { const on = d > 0 && d < 4.6; this.free.visible = on; this.tide.visible = on && d < 2.7; this.fr.uD.value = d; this.fr.uAt.value.copy(at); this.tide.position.set(0, 0.07, 8); this.tide.scale.z = 90; }
  begin(time: number, dist: number) { t.value = time % 600; scroll.value = dist % 512; }
  /** `z` of the crest in the world, `from` where the slam landed, `k` 0..1 how much of it there is. */
  wave(z: number, from: number, k: number) {
    const on = k > 0.01; this.crest.visible = this.crack.visible = this.dust.visible = on; if (!on) return;
    const L = Math.max(1, z + 5 - from); this.w.uZ.value = z; this.w.uA.value = k; this.w.uL.value = Math.max(1, z - from); this.crack.position.set(0, 0.05, z + 5); this.crack.scale.z = L;
  }
  ray(i: number, lane: number, rel: number, k: number, f: number, from: THREE.Vector3) { this.rays[i]?.set(lane * LANE_W, rel, k, f, from); }
  mouth(at: THREE.Vector3, k: number, size: number, color: THREE.Color) { this.maw.visible = k > 0.01; this.maw.position.copy(at); this.m.uK.value = k; this.m.uR.value = size; this.m.uC.value.copy(color); }
  core(at: THREE.Vector3, k: number, size: number, burst: number, free = 0) { this.h.uT.value = free; this.heart.visible = k > 0.01; this.heart.position.copy(at); this.h.uK.value = k; this.h.uR.value = size; this.h.uB.value = burst; }
  sweep(z: number, k: number, side: number) { this.bar.visible = k > 0.01; this.bar.position.z = z; this.b.uA.value = k; this.b.uG.value = side; }
  /** `free` = turquoise, and not cut off by the ground. */
  ring(at: THREE.Vector3, size: number, len: number, free = 0) { const r = this.rings[0].t > this.rings[1].t ? this.rings[0] : this.rings[1]; r.t = 0; r.len = len; r.size = size; r.o.position.copy(at); r.u.uT.value = free; (r.o.material as THREE.Material).depthTest = !free; }
  /** `free` 0 = her own glow, 1 = turquoise. */
  clouds(at: THREE.Vector3, k: number, size: number, free = 0) { this.c.uF.value = free; this.cloud.visible = k > 0.01; this.cloud.position.copy(at); this.c.uK.value = k; this.c.uR.value = size; }
  end(dt: number) { for (const r of this.rays) r.end(); for (const r of this.rings) { r.t += dt / r.len; r.o.visible = r.t < 1; const e = 1 - (1 - Math.min(1, r.t)) ** 3; r.u.uF.value = Math.min(1, r.t); r.u.uR.value = r.size * (0.1 + 0.9 * e); } }
  off() { for (const o of this.root.children) o.visible = false; for (const r of this.rings) r.t = 9; for (const r of this.rays) r.busy = false; }
}
