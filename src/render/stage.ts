import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { bend } from './bend.ts';

export interface Mood { zenith: string; mid: string; horizon: string; cloud: string; shade: string; sun: string; sunI: number; hemi: number }
export const MOODS: Record<string, Mood> = {
  day:   { zenith: '#3f7fd0', mid: '#f0a884', horizon: '#ffd79a', cloud: '#fff0dc', shade: '#d59bb0', sun: '#ffe2b0', sunI: 2.34, hemi: 0.62 },
  gold:  { zenith: '#3e6fb8', mid: '#f7a072', horizon: '#ffd890', cloud: '#ffdcc0', shade: '#b983b4', sun: '#ffd198', sunI: 2.34, hemi: 0.57 },
  dusk:  { zenith: '#34509e', mid: '#e9798a', horizon: '#ffb980', cloud: '#ffc3b4', shade: '#8a64ac', sun: '#ffbd8a', sunI: 2.18, hemi: 0.57 },
  storm: { zenith: '#2b2a68', mid: '#a4518f', horizon: '#ff9a72', cloud: '#e79bb0', shade: '#573f8f', sun: '#ffb49a', sunI: 2.11, hemi: 0.60 },
};
const NOISE = /* glsl */`
  float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }`;

export class Stage {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
  sun = new THREE.DirectionalLight('#ffffff', 3); rim = new THREE.DirectionalLight('#ffb27a', 1.1);
  hemi = new THREE.HemisphereLight('#bcd8ff', '#f0b890', 1.2);
  private u = {
    zenith: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    cloud: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, sunC: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0.32, 0.17, -1).normalize() }, time: { value: 0 }, scroll: { value: 0 },
    uBend: bend, far: { value: 520 },
  };
  private composer: EffectComposer; private bloom: UnrealBloomPass; private fin: ShaderPass;
  private from: Mood = MOODS.day; private to: Mood = MOODS.day; private k = 1;
  private avg = 1 / 60; private cool = 3; private maxDpr = Math.min(devicePixelRatio, 2); dpr = this.maxDpr;
  /** 0..1 rush look, 0..1 hurt look */
  rush = 0; hurt = 0; autoQuality = true;

  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const s = this.scene; s.fog = new THREE.Fog('#ffffff', 85, 250);
    this.sun.position.set(-9, 17, 11); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    const c = this.sun.shadow.camera; c.left = -13; c.right = 13; c.top = 34; c.bottom = -16; c.near = 1; c.far = 90;
    this.sun.target.position.set(0, 0, -12); this.rim.position.set(6, 5, -14);
    s.add(this.sun, this.sun.target, this.rim, this.hemi);

    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `${NOISE} varying vec3 vD; uniform vec3 zenith,mid,horizon,cloud,shade,sunC,sunDir; uniform float time;
        void main(){ vec3 d=normalize(vD); float h=max(d.y,0.);
          vec3 c=mix(horizon,mid,smoothstep(0.,.16,h)); c=mix(c,zenith,smoothstep(.06,.42,h));
          float s=max(dot(d,sunDir),0.); c+=sunC*(pow(s,1400.)*3.+pow(s,60.)*.22+pow(s,7.)*.12);
          vec2 q=d.xz/(d.y+.16); float n=fbm(q*vec2(1.1,2.6)+time*.006); float m=fbm(q*vec2(2.,4.6)+9.-time*.004);
          float w=smoothstep(.5,.78,n*.7+m*.38)*smoothstep(.03,.2,d.y);
          c=mix(c,mix(shade,cloud,smoothstep(.35,.75,m+s*.35)),w*.7);
          gl_FragColor=vec4(c,1.); }`,
    }));
    sky.renderOrder = -10; sky.frustumCulled = false; sky.onBeforeRender = (_r, _s, cam) => { sky.position.copy(cam.position); }; s.add(sky);

    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.u, fog: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${NOISE} varying vec3 vW; uniform vec3 cloud,shade,horizon,sunC; uniform float time,scroll;
        void main(){ vec2 p=vec2(vW.x,vW.z-scroll)*.021; float t=time*.03;
          float n=fbm(p+t), e=fbm(p+t+vec2(.22,-.34)); float big=fbm(p*.35-t*.4);
          float lit=clamp(.5+(n-e)*2.6+(big-.5)*.9,0.,1.); vec3 c=mix(shade,cloud,smoothstep(.12,.85,lit)); c+=sunC*pow(lit,5.)*.16;
          float d=length(vW.xz-cameraPosition.xz); c=mix(c,horizon,smoothstep(70.,430.,d)); gl_FragColor=vec4(c,1.); }`,
    }));
    sea.position.y = -17; sea.renderOrder = -9; s.add(sea);

    // soft environment light from a tiny gradient room
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
      vertexShader: `varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 v; void main(){ float h=v.y; vec3 c=mix(vec3(1.,.72,.48),vec3(.42,.62,.98),smoothstep(-.05,.7,h)); c=mix(vec3(.72,.42,.4),c,smoothstep(-.3,.05,h));
        c+=vec3(1.,.9,.7)*6.*smoothstep(.93,.99,dot(v,normalize(vec3(-.45,.7,.6)))); c+=vec3(1.,.6,.35)*3.*smoothstep(.9,.99,dot(v,normalize(vec3(.4,.25,-1.)))); gl_FragColor=vec4(c,1.); }` })));
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(env, 0.03).texture; s.environmentIntensity = 0.42; pm.dispose();

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt); this.composer.addPass(new RenderPass(s, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 1.12); this.composer.addPass(this.bloom);
    this.fin = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, rush: { value: 0 }, hurt: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float rush,hurt;
        void main(){ vec2 d=vUv-vec2(.5,.55); float r=dot(d,d); vec3 c;
          if(rush>.01||hurt>.01){ c=vec3(0.); float a=(rush*.055+hurt*.02)*smoothstep(.02,.4,r); for(int i=0;i<8;i++) c+=texture2D(tDiffuse,vUv-d*a*float(i)/2.).rgb; c/=8.;
            vec2 o=d*(rush*.006+hurt*.014)*r*4.; c.r=mix(c.r,texture2D(tDiffuse,vUv+o).r,.6); c.b=mix(c.b,texture2D(tDiffuse,vUv-o).b,.6); }
          else c=texture2D(tDiffuse,vUv).rgb;
          c*=1.-smoothstep(.18,.75,r)*.32; float g=dot(c,vec3(.3,.6,.1)); c=max(vec3(0.),mix(vec3(g),c,1.14)); c=c*(.86+.2*smoothstep(0.,.9,g)); float l=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(l)*vec3(1.15,.8,.8),hurt*.5);
          gl_FragColor=vec4(c,1.); }`,
    });
    this.composer.addPass(this.fin); this.composer.addPass(new OutputPass());
    this.applyMood(MOODS.day, MOODS.day, 1);
    addEventListener('resize', () => this.resize()); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  setMood(name: string, instant = false) { if (this.to === MOODS[name]) return; this.from = this.to; this.to = MOODS[name]; this.k = instant ? 1 : 0; this.applyMood(this.from, this.to, this.k); }
  private applyMood(a: Mood, b: Mood, k: number) {
    const mix = (o: THREE.Color, x: string, y: string) => o.set(x).lerp(new THREE.Color(y), k);
    const u = this.u; mix(u.zenith.value, a.zenith, b.zenith); mix(u.mid.value, a.mid, b.mid); mix(u.horizon.value, a.horizon, b.horizon);
    mix(u.cloud.value, a.cloud, b.cloud); mix(u.shade.value, a.shade, b.shade); mix(u.sunC.value, a.sun, b.sun);
    (this.scene.fog as THREE.Fog).color.copy(u.horizon.value).lerp(u.mid.value, 0.18);
    this.sun.color.copy(u.sunC.value).lerp(new THREE.Color('#fff'), 0.35); this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k;
    this.hemi.intensity = a.hemi + (b.hemi - a.hemi) * k; this.rim.color.copy(u.mid.value); this.hemi.groundColor.copy(u.shade.value); this.hemi.color.copy(u.zenith.value).lerp(new THREE.Color('#fff'), 0.55);
  }
  render(dt: number, time: number, scroll: number) {
    if (this.k < 1) { this.k = Math.min(1, this.k + dt / 4); this.applyMood(this.from, this.to, this.k); }
    this.u.time.value = time; this.u.scroll.value = scroll;
    this.fin.uniforms.rush.value = this.rush; this.fin.uniforms.hurt.value = this.hurt;
    if (this.autoQuality) {
      this.avg += (dt - this.avg) * 0.04; this.cool -= dt;
      if (this.cool < 0) {
        if (this.avg > 0.0195 && this.dpr > 0.75) { this.dpr = Math.max(0.75, this.dpr - 0.25); this.cool = 2; this.resize(); }
        else if (this.avg < 0.0125 && this.dpr < this.maxDpr) { this.dpr = Math.min(this.maxDpr, this.dpr + 0.25); this.cool = 5; this.resize(); }
      }
    }
    this.composer.render(dt);
  }
}
