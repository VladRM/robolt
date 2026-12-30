import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import './bend.ts';
import { Post, POST_VERT } from './post.ts';
import { MOODS, Sky, mixMood, moodState, type Mood, type MoodState } from './sky.ts';
export { MOODS, type Mood } from './sky.ts';

export type Quality = 'high' | 'medium' | 'low';
const TIERS: Record<Quality, { dpr: number; mp: number; shadow: number }> = { high: { dpr: 2, mp: 4.2, shadow: 2048 }, medium: { dpr: 1.5, mp: 2.3, shadow: 1024 }, low: { dpr: 1, mp: 1.3, shadow: 1024 } }; // mp: most megapixels drawn, whatever the window size
const MIN_DPR = 0.75;
/** Old names, until every caller uses the new ones. */
const ALIAS: Record<string, keyof typeof MOODS> = { day: 'city', gold: 'city', dusk: 'siege' };
/** Turns of the last fight: the sky answers her at once. */
const SWIFT = new Set<string>(['eye>wrath', 'wrath>eye', 'eye>clear', 'wrath>clear']);
const STATES = Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k, moodState(m)])) as Record<keyof typeof MOODS, MoodState>;

export class Stage {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
  /** Low warm sun ahead-right, the only shadow caster. `fill` is the cool light from behind the camera. */
  sun = new THREE.DirectionalLight('#ffffff', 3); fill = new THREE.DirectionalLight('#a9c6ea', 1);
  hemi = new THREE.HemisphereLight('#bcd8ff', '#f0b890', 1);
  sky: Sky; /** Resolves when the painted sky textures are on the GPU. */ ready: Promise<void>;
  private post: Post; private fin: THREE.ShaderMaterial; private envs: EnvBlend;
  private from = moodState(MOODS.city); private to: keyof typeof MOODS = 'city'; private now = moodState(MOODS.city); private k = 1; /** Seconds: slow inside a level, quick when the level itself changes. */ private fade = 4;
  private avg = 1 / 60; private cool = 3; private top = 0; private step = 0; private raisedAt = -99; private raises = 0; private clock = 0; private tier: Quality = 'high';
  private maxDpr = Math.min(devicePixelRatio, 2);
  dpr = this.maxDpr;
  /** 0..1 rush look, 0..1 hurt look */
  rush = 0; hurt = 0; autoQuality = true;
  /** Overrides the mood's threat (size of the queen or the Weaver on the horizon) when set, 0..1. */
  threat: number | null = null; private shownThreat = -1;

  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const s = this.scene; s.fog = new THREE.Fog('#ffffff', 40, 230);
    // Higher than the sun in the sky, or shadows would be endless; same compass direction.
    this.sun.position.set(12, 28, -47); this.sun.target.position.set(0, 0, -17); this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(TIERS.high.shadow); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 1.6;
    // "Up" along the road lines the map up with it: narrow across the lanes, long down the road.
    const c = this.sun.shadow.camera; c.up.set(0, 0, -1); c.left = -9.5; c.right = 9.5; c.top = 24; c.bottom = -19; c.near = 1; c.far = 95;
    this.fill.position.set(-4, 7, 12);
    s.add(this.sun, this.sun.target, this.fill, this.hemi);

    this.sky = new Sky(r); this.ready = this.sky.ready; s.add(this.sky.group);
    this.envs = new EnvBlend(r, Object.values(MOODS)); s.environment = this.envs.texture;

    // Tone mapping, grade and output in one pass.
    this.fin = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, rush: { value: 0 }, hurt: { value: 0 }, lo: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() }, contrast: { value: 0.3 }, time: { value: 0 } },
      vertexShader: POST_VERT,
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D tDiffuse,tGlow; uniform float rush,hurt,contrast,time,glow; uniform vec3 lo,hi;
        void main(){ vec2 d=vUv-vec2(.5,.55); float r=dot(d,d); vec3 c;
          if(rush>.01||hurt>.01){ c=vec3(0.); float a=(rush*.055+hurt*.02)*smoothstep(.02,.4,r); for(int i=0;i<8;i++) c+=texture2D(tDiffuse,vUv-d*a*float(i)/2.).rgb; c/=8.;
            vec2 o=d*(rush*.006+hurt*.014)*r*4.; c.r=mix(c.r,texture2D(tDiffuse,vUv+o).r,.6); c.b=mix(c.b,texture2D(tDiffuse,vUv-o).b,.6); }
          else c=texture2D(tDiffuse,vUv).rgb;
          c+=texture2D(tGlow,vUv).rgb*glow; c*=1.-smoothstep(.16,.8,r)*.42;
          gl_FragColor=vec4(max(c,0.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          c=clamp(gl_FragColor.rgb,0.,1.); float g=dot(c,vec3(.3,.59,.11));
          c*=mix(lo,hi,smoothstep(.12,.78,g)); c=mix(c,c*c*(3.-2.*c),contrast); g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,.93);
          c=mix(c,g*vec3(1.15,.8,.8),hurt*.5);
          c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+mod(time*60.,8.)*5.588,vec2(.06711056,.00583715))))-.5)/255.;
          gl_FragColor=vec4(c,1.); }`,
    });
    this.post = new Post(r, this.fin);
    this.applyMood(); addEventListener('resize', () => this.resize()); this.resize();
  }
  resize() {
    if (this.autoQuality) this.dpr = this.ladder()[this.step].dpr;
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h);
    this.post.setSize(Math.floor(w * this.dpr), Math.floor(h * this.dpr));
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.sky.resize(w / h, h * this.dpr);
  }
  /** Compile what is visible or hidden for the buffer it is really drawn into. compileAsync alone builds screen variants nobody uses. */
  async warm() {
    const hidden: THREE.Object3D[] = []; this.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const old = this.renderer.getRenderTarget(); this.renderer.setRenderTarget(this.post.scene); const p = this.renderer.compileAsync(this.scene, this.camera); this.renderer.setRenderTarget(old);
    for (const o of hidden) o.visible = false; await Promise.all([p, this.ready]);
  }

  // ---- mood
  setMood(name: string, instant = false) {
    let n = (name in MOODS ? name : ALIAS[name] ?? 'city') as keyof typeof MOODS; if (n === 'victory') n = MOODS[this.to].night ? 'dawn' : MOODS[this.to].port ? 'clear' : MOODS[this.to].lava ? 'afterglow' : MOODS[this.to].nest ? 'sunrise' : n; // the night is won when day breaks, the harbour when the storm clears, the Foundry when its fires burn calm, the Hive when the light goes home
    if (n === this.to && (!instant || this.k >= 1)) return;
    mixMood(this.from, this.now, this.now, 0); this.fade = SWIFT.has(`${this.to}>${n}`) ? 2 : MOODS[n].night === MOODS[this.to].night && MOODS[n].port === MOODS[this.to].port && MOODS[n].lava === MOODS[this.to].lava && MOODS[n].nest === MOODS[this.to].nest ? 4 : 1.2; this.to = n; this.k = instant ? 1 : 0; if (n === 'sunrise') { this.fade = 2.8; if (!instant) this.k = -1.7 / this.fade; } /* the morning waits for the Queen to burst */ this.envs.start(Object.keys(MOODS).indexOf(n)); this.applyMood();
  }
  private applyMood() {
    const t = Math.max(0, this.k), e = t * t * (3 - 2 * t), m = this.now; mixMood(m, this.from, STATES[this.to], e); this.envs.blend(e);
    const th = this.shownThreat = this.threat ?? m.n.threat; this.sky.apply(m, th);
    const f = this.scene.fog as THREE.Fog; f.color.copy(m.c.haze); f.near = m.n.fogNear; f.far = m.n.fogFar;
    this.sun.color.copy(m.c.sun); this.sun.intensity = m.n.sunI; this.fill.color.copy(m.c.fill); this.fill.intensity = m.n.fillI;
    this.hemi.intensity = m.n.hemi; this.hemi.color.copy(m.c.mid).lerp(WHITE, 0.5); this.hemi.groundColor.copy(m.c.mistLit).lerp(m.c.haze, 0.5); this.scene.environmentIntensity = m.n.env;
    const u = this.fin.uniforms, tint = (o: THREE.Vector3, c: THREE.Color) => { const x = c.clone().convertLinearToSRGB(); o.set(x.r * 2, x.g * 2, x.b * 2); }; tint(u.lo.value, m.c.shadows); tint(u.hi.value, m.c.lights); u.contrast.value = m.n.contrast;
  }

  // ---- quality
  get quality(): Quality { return this.tier; }
  /** Choosing a tier by hand also makes it the best one autoQuality may return to. */
  set quality(q: Quality) { const l = this.ladder(), i = l.findIndex(x => x.q === q); this.top = this.step = Math.max(0, i); this.setStep(this.step); }
  private ladder() {
    const l: { q: Quality; dpr: number }[] = (['high', 'medium', 'low'] as const).map(q => ({ q, dpr: Math.min(this.maxDpr, TIERS[q].dpr, Math.sqrt(TIERS[q].mp * 1e6 / (innerWidth * innerHeight))) }));
    if (l[2].dpr > MIN_DPR) l.push({ q: 'low', dpr: MIN_DPR }); return l;
  }
  private setStep(i: number) {
    const s = this.ladder()[i]; this.step = i; this.tier = s.q; const t = TIERS[s.q];
    this.sun.shadow.mapSize.setScalar(t.shadow); this.post.bloom = s.q !== 'low'; this.post.samples = s.q === 'high' ? 4 : 2; this.sky.setSimple(s.q === 'low');
    if (this.dpr !== s.dpr) { this.dpr = s.dpr; this.resize(); }
    this.avg = 1 / 60; this.cool = 2; // judge the new step on fresh frames, not on the hitch of switching
  }
  private judge(dt: number) {
    this.clock += dt; this.cool -= dt; if (this.cool > 1.2) return; this.avg += (dt - this.avg) * 0.04; if (this.cool > 0) return;
    if (this.avg > 0.0195 && this.step < this.ladder().length - 1) {
      if (this.clock - this.raisedAt < 20 || this.raises > 4) { this.top = this.step + 1; this.raisedAt = -99; } // it could not hold the better step: never try it again
      this.setStep(this.step + 1);
    } else if (this.avg < 0.0125 && this.step > this.top) { this.raisedAt = this.clock; this.raises++; this.setStep(this.step - 1); this.cool = 5; }
  }

  render(dt: number, time: number, scroll: number) {
    if (this.k < 1) { this.k = Math.min(1, this.k + dt / this.fade); this.applyMood(); } else if ((this.threat ?? this.now.n.threat) !== this.shownThreat) this.applyMood();
    this.envs.update(this.renderer);
    this.sky.update(time, scroll); const u = this.fin.uniforms; u.rush.value = this.rush; u.hurt.value = this.hurt; u.time.value = time;
    if (this.autoQuality) this.judge(dt);
    this.post.render(this.scene, this.camera);
  }
}
const WHITE = new THREE.Color('#fff');

/** One reflection map per mood, built at start, and a live one that fades between them without recompiling anything. */
class EnvBlend {
  private maps: THREE.WebGLRenderTarget[] = []; private live: THREE.WebGLRenderTarget; private prev: THREE.WebGLRenderTarget; private lods: number; private lod = 0; private left = 0;
  private quad: FullScreenQuad; private mat: THREE.ShaderMaterial; private pendingCopy = 0;
  get texture() { return this.live.texture; }
  constructor(r: THREE.WebGLRenderer, moods: Mood[]) {
    const room = new THREE.Scene(), u: Record<string, { value: THREE.Color }> = {}; for (const k of ['zenith', 'mid', 'low', 'horizon', 'mistDark', 'fill', 'sun']) u[k] = { value: new THREE.Color() };
    room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u,
      vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`varying vec3 v; uniform vec3 zenith,mid,low,horizon,mistDark,fill,sun; void main(){ vec3 d=normalize(v); float h=d.y, a=.5+.5*dot(normalize(d.xz+1e-4),vec2(.1676,-.9859));
        float ah=a*a*a; vec3 up=mix(mid,zenith,smoothstep(.2,.9,h))*1.5+fill*.12;
        vec3 band=mix(mix(mid,fill,.4)*.75,mix(low,horizon,.75)*1.5,ah); vec3 c=mix(band,up,smoothstep(.02,.42,h)); c=mix(mix(mistDark*.55,low*.35,ah),c,smoothstep(-.12,.03,h));
        c+=sun*4.5*ah*exp(-pow((h-.13)/.09,2.))*smoothstep(.86,1.,a); // the bright spot at the end of the road
        c+=fill*1.0*smoothstep(.72,.97,dot(d,normalize(vec3(-.5,.75,.75)))); // big soft window behind the camera, for readable fronts
        gl_FragColor=vec4(c,1.); }` })));
    const pm = new THREE.PMREMGenerator(r), make = (m: Mood) => { for (const k in u) u[k].value.set((m as unknown as Record<string, string>)[k]); return pm.fromScene(room, 0.02) as unknown as THREE.WebGLRenderTarget; };
    for (const m of moods) this.maps.push(make(m)); this.live = make(moods[0]); this.prev = make(moods[0]); pm.dispose();
    this.lods = this.live.texture.mipmaps!.length;
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { a: { value: this.prev.texture }, b: { value: this.maps[0].texture }, k: { value: 1 }, face: { value: 0 }, lod: { value: 0 } },
      vertexShader: `varying vec2 p; void main(){ p=position.xy; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 p; uniform samplerCube a,b; uniform float k,lod; uniform int face; void main(){ float s=p.x,t=p.y;
        vec3 d=face==0?vec3(1.,-t,-s):face==1?vec3(-1.,-t,s):face==2?vec3(s,1.,t):face==3?vec3(s,-1.,-t):face==4?vec3(s,-t,1.):vec3(-s,-t,-1.); gl_FragColor=vec4(mix(textureLod(a,d,lod).rgb,textureLod(b,d,lod).rgb,k),1.); }` });
    this.quad = new FullScreenQuad(this.mat);
  }
  start(i: number) { this.mat.uniforms.b.value = this.maps[i].texture; this.pendingCopy = 1; this.left = this.lods; }
  blend(k: number) { if (!this.mat) return; this.mat.uniforms.k.value = k; this.left = this.lods; }
  private draw(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, lod: number) { this.mat.uniforms.lod.value = lod; for (let f = 0; f < 6; f++) { this.mat.uniforms.face.value = f; r.setRenderTarget(target, f, lod); this.quad.render(r); } }
  /** One mip level per frame while a fade runs. */
  update(r: THREE.WebGLRenderer) {
    if (!this.left) return; const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; const u = this.mat.uniforms;
    if (this.pendingCopy) { // the fade starts from whatever is on screen now
      const b = u.b.value, k = u.k.value; u.a.value = u.b.value = this.live.texture; u.k.value = 0; for (let l = 0; l < this.lods; l++) this.draw(r, this.prev, l); u.a.value = this.prev.texture; u.b.value = b; u.k.value = k; this.pendingCopy = 0;
    }
    if (u.k.value >= 1) { for (let l = 0; l < this.lods; l++) this.draw(r, this.live, l); this.left = 0; } else { this.draw(r, this.live, this.lod); this.lod = (this.lod + 1) % this.lods; }
    r.setRenderTarget(old); r.autoClear = auto;
  }
}
