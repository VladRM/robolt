import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { contactShadow, rim } from './materials.ts';

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const NODES = ['hips', 'torso', 'head', 'pack', 'armL', 'foreL', 'fistL', 'palmL', 'armR', 'foreR', 'fistR', 'palmR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'scarfAnchor', 'nozzleL', 'nozzleR'] as const;
type N = (typeof NODES)[number];
type Pose = Partial<Record<N, [number, number, number]>>;
const up = (p: Pose, k: N, x: number, y: number, z: number) => { const a = (p[k] ??= [0, 0, 0]); a[0] = x; a[1] = y; a[2] = z; };
const WARM = '#FFB45A', FOLDS = 5;

/** Procedural animation: poses are blended by weights that chase the simulation state. */
export class Hero {
  root = new THREE.Group(); private body = new THREE.Group(); private n = {} as Record<N, THREE.Object3D>;
  private w = { air: 0, slide: 0, strike: 0, shield: 0, hurt: 0, ultra: 0, fly: 0 }; private flip = 0; private squash = 0; private squashV = 0; private yaw = 0; private roll = 0; private restHips = 0; private lag = 0; private glide = 0; private trail!: Trail; private step = 0;
  /** Poses are written in place every frame; order here is blend order, later wins. */
  private R: Pose = {}; private AIR: Pose = {}; private SL: Pose = {}; private SH: Pose = {}; private STK: [Pose, Pose] = [{}, {}]; private UL: Pose = {}; private HU: Pose = {}; private WN: Pose = {}; private GR: Pose = {}; /** On the wind. */ private FL: Pose = {};
  /** Menu: 0 = running ahead, 1 = turned to us and waving us along. */ greet = 0;
  private poses: Pose[] = []; private weights = [0, 0, 0, 0, 0, 0, 0, 0, 0]; private shadow = contactShadow(1.75, 1.5, 0.62);
  private bubble: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private flames: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private scarf: THREE.Mesh; private pts: THREE.Vector3[] = []; private old: THREE.Vector3[] = []; private readonly SEG = 10;
  private arc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private tmp = new THREE.Vector3();
  constructor(scene: THREE.Scene, model: THREE.Object3D) {
    scene.add(this.root); this.root.add(this.body); this.body.add(model);
    for (const k of NODES) this.n[k] = model.getObjectByName(k) ?? new THREE.Object3D();
    this.restHips = this.n.hips.position.y; this.n.palmL.visible = this.n.palmR.visible = false;
    const mats = new Set<THREE.Material>(); model.traverse((o: any) => { if (o.isMesh) for (const m of [o.material].flat()) mats.add(m); });
    for (const m of mats) if (!/teal|visor/.test(m.name)) rim(m, WARM, m.name === 'ivory' ? 0.95 : 0.6, 2.4); // the hero's GLB owns these materials, nobody else shares them
    scene.add(this.shadow);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.45, 40, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, t: { value: 0 }, hit: { value: 0 } },
      vertexShader: `varying vec3 vN,vV,vP; void main(){ vP=position; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
      // the middle stays glass-clear so the hero never washes out; all the colour lives in a hex-tiled edge
      fragmentShader: `varying vec3 vN,vV,vP; uniform float a,t,hit;
        float hex(vec2 p){ p=abs(p); return max(dot(p,normalize(vec2(1.,1.73))),p.x); }
        void main(){ float e=1.-abs(dot(normalize(vN),normalize(vV))); float edge=smoothstep(.72,1.,e), zone=smoothstep(.34-hit*.3,.8,e);
          vec2 q=vec2(atan(vP.x,-vP.z)*4.6,vP.y*3.4); vec2 r=vec2(1.,1.73),h=r*.5; vec2 A=mod(q,r)-h,B=mod(q-h,r)-h; vec2 g=dot(A,A)<dot(B,B)?A:B; float line=smoothstep(.41,.485,hex(g))*smoothstep(1.36,1.1,abs(vP.y));
          float sweep=.75+.25*sin(vP.y*5.-t*9.);
          vec3 c=mix(vec3(.02,.72,.68),vec3(.22,1.25,1.15),max(line,edge*edge))+vec3(.5,.35,.3)*hit*line;
          gl_FragColor=vec4(c,clamp(edge*.72+line*zone*sweep*.85+zone*.1,0.,.95)*a); }` }));
    this.bubble.position.y = 0.95; this.root.add(this.bubble);
    for (const s of ['nozzleL', 'nozzleR'] as const) {
      const g = new THREE.ConeGeometry(0.15, 1, 16, 6, true).translate(0, -0.5, 0).rotateX(Math.PI / 2).rotateY(Math.PI);
      const f = new THREE.Mesh(g.rotateY(Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, p: { value: 0 } },
        vertexShader: `varying float v; void main(){ v=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying float v; uniform float t,p; void main(){ float a=v*v*(.75+.25*sin(t*70.)); vec3 c=mix(mix(vec3(.1,.75,.7),vec3(1.,.42,.08),p),vec3(1.,.95,.8),v*v*.8); gl_FragColor=vec4(c*a*2.,a); }` }));
      this.n[s].add(f); this.flames.push(f);
    }
    this.arc = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.55, 32, 1, -0.7, 2.1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf6a').multiplyScalar(2), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.arc.rotation.x = -Math.PI / 2 + 0.25; this.root.add(this.arc);
    const g = new THREE.BufferGeometry(); const S = this.SEG; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * FOLDS * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(S * FOLDS * 3), 3));
    const idx: number[] = []; for (let i = 0; i < S - 1; i++) for (let j = 0; j < FOLDS - 1; j++) { const a = i * FOLDS + j, b = a + FOLDS; idx.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(idx);
    this.scarf = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#f02a1c', roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.4 })); rim(this.scarf.material as THREE.Material, '#ff7a3e', 0.18, 3); this.scarf.frustumCulled = false; this.scarf.castShadow = true; scene.add(this.scarf);
    for (let i = 0; i < S; i++) { this.pts.push(new THREE.Vector3(0, 1.2, i * 0.16)); this.old.push(this.pts[i].clone()); }
    this.trail = new Trail(scene);
    // fixed poses, set once
    const { SL, SH, HU, WN } = this;
    up(SL, 'hips', 0.75, 0.35, 0); up(SL, 'torso', -0.05, 0, 0.1); up(SL, 'head', -0.55, -0.3, 0); up(SL, 'legL', 0.85, 0, 0); up(SL, 'shinL', -0.1, 0, 0); up(SL, 'footL', 0.2, 0, 0); up(SL, 'legR', 1.3, 0, 0); up(SL, 'shinR', -1.7, 0, 0); up(SL, 'footR', 0, 0, 0); up(SL, 'armL', -0.9, 0, -0.7); up(SL, 'foreL', 0.4, 0, 0); up(SL, 'armR', 1.2, 0, 0.8); up(SL, 'foreR', 0.6, 0, 0);
    up(SH, 'torso', 0.04, 0, 0); up(SH, 'head', 0.1, 0, 0); up(SH, 'armL', 1.35, 0, -0.42); up(SH, 'foreL', 0.6, 0, 0.45); up(SH, 'armR', 1.35, 0, 0.42); up(SH, 'foreR', 0.6, 0, -0.45); up(SH, 'palmL', -0.2, 0, 0); up(SH, 'palmR', -0.2, 0, 0);
    up(HU, 'hips', 0.35, 0, 0); up(HU, 'armL', 1.8, 0, -1.2); up(HU, 'armR', 1.8, 0, 1.2); up(HU, 'foreL', 0.3, 0, 0); up(HU, 'foreR', 0.3, 0, 0);
    up(WN, 'armL', 2.7, 0, -0.35); up(WN, 'armR', 2.7, 0, 0.35); up(WN, 'foreL', 0.2, 0, 0); up(WN, 'foreR', 0.2, 0, 0); up(WN, 'head', -0.2, 0, 0);
    this.poses = [this.AIR, this.FL, SL, SH, this.STK[0], this.UL, HU, WN, this.GR];
  }
  land() { this.squashV = -8.5; } jump() { this.squashV = 6; } bounce() { this.flip = 1; this.squashV = 7; } shieldHit() { this.bubble.material.uniforms.hit.value = 1; }
  bark() { this.squashV = 3; }

  update(dt: number, sim: Sim, time: number, speed: number, menu: boolean) {
    const w = this.w, dead = sim.phase === 'dead', won = sim.phase === 'won';
    const st = !menu && sim.strikeT < 0.3 ? 1 : 0, sh = !menu && sim.shielding ? 1 : 0;
    w.air = damp(w.air, sim.airborne ? 1 : 0, sim.airborne ? 26 : 34, dt); w.slide = damp(w.slide, sim.sliding ? 1 : 0, 24, dt);
    w.strike = damp(w.strike, st, st ? 60 : 15, dt); w.shield = damp(w.shield, sh, sh ? 45 : 16, dt);
    w.hurt = damp(w.hurt, dead || sim.hurtT < 0.35 ? 1 : 0, 16, dt); w.ultra = damp(w.ultra, !menu && sim.ultraOn ? 1 : 0, sim.ultraOn ? 38 : 14, dt);
    const fu = !menu && sim.flying ? sim.world - sim.flyAt : -1, down = fu > T.flyBeats - T.flyFall ? 1 : 0; w.fly = damp(w.fly, fu >= 0 && !down ? 1 : 0, down ? 9 : fu >= 0 ? 16 : 20, dt); this.glide = damp(this.glide, fu > 0.75 && !down ? 1 : 0, 6, dt);
    // stretch in the last moments of a fall, so the squash on touchdown has something to spend
    if (down && sim.y < 1.2) this.squashV += (1.2 - sim.y) * 40 * dt;
    if (sim.airborne && sim.vy < 0 && sim.y < 0.9 && !this.flip) this.squashV += (0.9 - sim.y) * 62 * dt;
    this.squashV += (-this.squash * 420 - this.squashV * 20) * dt; this.squash += this.squashV * dt;
    this.root.position.set(sim.x, sim.y, -w.strike * 0.85 + w.ultra * 0.35);
    const vx = sim.lane * 2.4 - sim.x; this.yaw = damp(this.yaw, -vx * 0.26, 22, dt); this.roll = damp(this.roll, -vx * 0.2, 18, dt);
    this.body.rotation.set(0, this.yaw, this.roll); const q = THREE.MathUtils.clamp(this.squash, -0.35, 0.35); this.body.scale.set(1 - q * 0.6, 1 + q, 1 - q * 0.6);
    if (this.flip > 0) this.flip = Math.max(0, this.flip - dt / 0.48);
    this.body.position.y = 0; const fl = this.flip > 0 ? (1 - this.flip) * Math.PI * 2 : 0;
    // the fan spins him like a top on the way up; then he lies on the wind and rocks
    const tw = fu >= 0 && fu < 1.15 ? 1 - (1 - fu / 1.15) ** 2.4 : 1, G = this.glide; this.body.rotation.y += tw < 1 ? tw * Math.PI * 2 * (sim.lane > 0 ? 1 : -1) : 0; this.body.rotation.z += G * (Math.sin(time * 2.7) * 0.10 + Math.sin(time * 1.3) * 0.05) - vx * 0.07 * G; this.body.rotation.x = -fl; if (fl) { this.body.position.y = 0.95 - Math.cos(fl) * 0.95; }

    const p = sim.world * Math.PI * 2, s = Math.sin(p), c = Math.cos(p), brace = 1 - w.ultra * 0.45, run = (menu ? 0.85 : 1) * brace;
    // the body rises off each push; the torso rolls into the step and the head cancels most of it, a touch late
    const hop = Math.abs(c), dip = 1 - hop; this.step = damp(this.step, dip, 30, dt); this.lag = damp(this.lag, s, 22, dt);
    const { R, AIR, UL, HU } = this;
    up(R, 'hips', -0.17, s * 0.16, -c * 0.05); up(R, 'torso', -0.12 - dip * 0.1, -s * 0.36, c * 0.1); up(R, 'head', 0.2 + this.step * 0.12, this.lag * 0.22, -c * 0.07); up(R, 'pack', this.step * 0.07, 0, 0);
    up(R, 'legL', s * 1.08 * run + 0.15, 0, -w.ultra * 0.16); up(R, 'shinL', -0.35 - Math.max(0, -c) * 1.35 * run, 0, 0); up(R, 'footL', 0.1 + c * 0.3, 0, 0);
    up(R, 'legR', -s * 1.08 * run + 0.15, 0, w.ultra * 0.16); up(R, 'shinR', -0.35 - Math.max(0, c) * 1.35 * run, 0, 0); up(R, 'footR', 0.1 - c * 0.3, 0, 0);
    up(R, 'armL', -s * 1.0, 0, -0.26 - dip * 0.08); up(R, 'foreL', 1.15 + Math.max(0, -s) * 0.5, 0, 0); up(R, 'armR', s * 1.0, 0, 0.26 + dip * 0.08); up(R, 'foreR', 1.15 + Math.max(0, s) * 0.5, 0, 0);
    up(R, 'palmL', 0, 0, 0); up(R, 'palmR', 0, 0, 0);
    // rising: one knee up, arms thrown high; falling: legs reach for the road, arms spread
    const rise = THREE.MathUtils.clamp(sim.vy / 9, -1, 1), u = Math.max(0, rise), f = Math.max(0, -rise);
    up(AIR, 'hips', -0.1, 0, 0); up(AIR, 'torso', -0.1 + u * 0.15 - f * 0.12, 0, 0); up(AIR, 'head', 0.1 + f * 0.14, 0, 0);
    if (sim.slamming) { up(AIR, 'legL', 0.2, 0, 0); up(AIR, 'legR', 0.2, 0, 0); up(AIR, 'shinL', -0.1, 0, 0); up(AIR, 'shinR', -0.1, 0, 0); up(AIR, 'armL', 2.6, 0, -0.3); up(AIR, 'armR', 2.6, 0, 0.3); }
    else { up(AIR, 'legL', 1.15 - f * 0.55, 0, 0); up(AIR, 'shinL', -1.5 + f * 0.95, 0, 0); up(AIR, 'legR', -0.35 + u * 0.3 + f * 0.55, 0, 0); up(AIR, 'shinR', -0.95 + f * 0.45, 0, 0); up(AIR, 'armL', 0.5 + u, 0, -0.9 - f * 0.3); up(AIR, 'armR', 0.5 + u, 0, 0.9 + f * 0.3); }
    up(AIR, 'footL', -0.3 + f * 0.4, 0, 0); up(AIR, 'footR', -0.4 + f * 0.4, 0, 0); up(AIR, 'foreL', 0.7, 0, 0); up(AIR, 'foreR', 0.7, 0, 0);
    // on the wind: thrown up with both fists high and legs together, then flat out like a glider, arms for wings, knees loose
    const { FL } = this, wob = Math.sin(time * 5.3) * 0.09, wob2 = Math.sin(time * 4.1 + 1) * 0.09, up1 = 1 - G, land = down;
    up(FL, 'hips', -0.05 - G * 0.62, 0, 0); up(FL, 'torso', 0.12 * up1 - G * 0.1, 0, 0); up(FL, 'head', -0.25 * up1 + G * 0.62, G * wob2 * 0.6, 0); up(FL, 'pack', 0, 0, 0);
    up(FL, 'legL', -0.1 * up1 - G * (0.28 + wob), 0, -0.05 - G * 0.1); up(FL, 'legR', -0.1 * up1 - G * (0.28 - wob), 0, 0.05 + G * 0.1); up(FL, 'shinL', -0.25 - G * (0.45 + wob2), 0, 0); up(FL, 'shinR', -0.5 - G * (0.2 - wob2), 0, 0); up(FL, 'footL', -0.5, 0, 0); up(FL, 'footR', -0.5, 0, 0);
    up(FL, 'armL', 2.75 * up1 + G * 0.25, 0, -0.35 * up1 - G * (1.42 + wob)); up(FL, 'armR', 2.75 * up1 + G * 0.25, 0, 0.35 * up1 + G * (1.42 - wob)); up(FL, 'foreL', 0.15, 0, G * wob2); up(FL, 'foreR', 0.15, 0, G * wob2);
    if (land) { up(AIR, 'legL', 0.35, 0, -0.08); up(AIR, 'legR', 0.2, 0, 0.08); up(AIR, 'shinL', -0.3, 0, 0); up(AIR, 'shinR', -0.35, 0, 0); up(AIR, 'armL', 0.7, 0, -1.5); up(AIR, 'armR', 0.7, 0, 1.5); up(AIR, 'head', 0.25, 0, 0); }
    const L = sim.strikeHand > 0, k = Math.min(1, sim.strikeT / 0.07), S = this.STK[L ? 0 : 1], g = L ? 1 : -1;
    up(S, 'torso', -0.3, -g * 0.75 * k, 0); up(S, 'head', 0.25, g * 0.65 * k, 0); up(S, L ? 'armL' : 'armR', 1.85, g * 0.12, 0); up(S, L ? 'foreL' : 'foreR', 0, 0, 0); up(S, L ? 'armR' : 'armL', -0.9, 0, g * 0.35); up(S, L ? 'foreR' : 'foreL', 1.7, 0, 0);
    this.poses[4] = S;
    // Raza: hands wide at head height, elbows soft, palms square to the target, whole body leaning into the recoil
    const jit = Math.sin(time * 80) * 0.03;
    up(UL, 'hips', -0.2, 0, 0); up(UL, 'torso', -0.24 + jit, 0, 0); up(UL, 'head', 0.36 - jit, 0, 0);
    up(UL, 'armL', 1.78, 0, -0.95); up(UL, 'foreL', 0.8 + jit, 0, 0.3); up(UL, 'palmL', -0.55, 0, 0.12); up(UL, 'armR', 1.78, 0, 0.95); up(UL, 'foreR', 0.8 - jit, 0, -0.3); up(UL, 'palmR', -0.55, 0, -0.12);
    up(HU, 'torso', 0.35, Math.sin(time * 30) * 0.2, 0); up(HU, 'head', -0.4, 0, Math.sin(time * 26) * 0.3);
    const W = this.weights; W[0] = w.air; W[1] = w.fly; W[2] = w.slide; W[3] = w.shield; W[4] = w.strike; W[5] = w.ultra; W[6] = w.hurt; W[7] = won ? 1 : 0; W[8] = menu ? this.greet : 0;
    // "come on!": one arm high, the forearm sweeping over and back
    const sw = Math.sin(time * 9); up(this.GR, 'armR', 0.25, 0, 1.75 + sw * 0.1); up(this.GR, 'foreR', 0.1, 0, 0.6 + sw * 0.5); up(this.GR, 'palmR', 0, 0, sw * 0.2); up(this.GR, 'head', 0.08, 0, sw * 0.09); up(this.GR, 'torso', -0.04, 0, -0.06);
    for (const key of NODES) {
      const r = R[key]; if (!r) continue; let x = r[0], y = r[1], z = r[2];
      for (let i = 0; i < 9; i++) { const a = W[i], o = this.poses[i][key]; if (o && a > 0.001) { x += (o[0] - x) * a; y += (o[1] - y) * a; z += (o[2] - z) * a; } }
      this.n[key].rotation.set(x, y, z);
    }
    this.n.hips.position.y = this.restHips + (hop * 0.15 - 0.06) * brace * (1 - w.air) * (1 - w.slide) - w.slide * this.restHips * 0.62 - w.ultra * 0.05;
    // fists become open palms while pushing
    const open = Math.max(w.ultra, w.shield) * (1 - w.strike), palms = open > 0.5;
    const hand = (fist: THREE.Object3D, palm: THREE.Object3D, on: boolean) => { fist.visible = !palms; palm.visible = palms; fist.scale.setScalar(1 + (on ? w.strike * 1.25 : 0) + open * 0.3); palm.scale.setScalar(0.75 + open * 0.55 + w.ultra * 0.4); };
    hand(this.n.fistL, this.n.palmL, L); hand(this.n.fistR, this.n.palmR, !L);
    if (W[8] > 0.5) { this.n.fistR.visible = false; this.n.palmR.visible = true; this.n.palmR.scale.setScalar(1); }
    // grounded: the patch under him tightens and fades with height
    const hgt = Math.min(1, sim.y / 2.2); this.shadow.position.set(sim.x, 0.02, this.root.position.z + 0.05); this.shadow.scale.set((1 + w.slide * 0.25) * (1 - hgt * 0.55), 1, (1 + w.slide * 0.5) * (1 - hgt * 0.55)); this.shadow.material.opacity = 0.62 * (1 - hgt * (0.72 - w.fly * 0.2));
    // punch swoosh
    const sa = sim.strikeT / 0.2; this.arc.visible = !menu && sa < 1; if (this.arc.visible) { this.arc.position.set(0, 0.95, -0.35); this.arc.rotation.z = (L ? 1 : -1) * (0.9 - sa * 1.6) + 0.2; this.arc.scale.setScalar(0.9 + sa * 0.45); this.arc.material.opacity = (1 - sa) ** 2 * (0.8 - w.fly * 0.45); }
    // shield bubble
    const bu = this.bubble.material.uniforms; bu.a.value = w.shield; bu.t.value = time; bu.hit.value = damp(bu.hit.value, 0, 9, dt); this.bubble.visible = w.shield > 0.02; this.bubble.scale.setScalar(0.75 + w.shield * 0.25 + bu.hit.value * 0.12);
    for (const f of this.flames) { f.material.uniforms.t.value = time; f.material.uniforms.p.value = w.ultra; const l = 0.3 + (sim.airborne ? 0.4 : 0) + w.fly * 0.35 + w.ultra * 1.1 + Math.sin(time * 61) * 0.06; f.scale.set(1 + w.ultra * 0.5, 1 + w.ultra * 0.5, l); }
    const blink = !menu && sim.phase === 'run' && sim.invulnT > 0 && sim.hurtT < T.invuln + 0.3 && !sim.ultraOn; this.root.visible = !blink || Math.floor(time * 14) % 2 === 0; this.shadow.visible = !menu || this.root.visible;
    this.trail.update(this.n.fistL, this.n.fistR, G * (this.root.visible ? 1 : 0), speed, time);
    this.updateScarf(Math.min(dt, 1 / 30), time, speed);
  }
  /** Verlet ribbon. Narrow at the neck so both turbines stay visible, widening into soft lengthwise folds. */
  private updateScarf(dt: number, time: number, speed: number) {
    const a = this.n.scarfAnchor.getWorldPosition(this.tmp), P = this.pts, O = this.old, seg = 0.128, blast = this.w.ultra;
    if (P[0].distanceToSquared(a) > 9) P.forEach((p, i) => { p.copy(a); p.z += i * seg; O[i].copy(p); });
    P[0].copy(a); O[0].copy(a); const wind = 13 + speed * 1.5 + blast * 46, d2 = dt * dt;
    for (let i = 1; i < P.length; i++) {
      const p = P[i], o = O[i], vx = (p.x - o.x) * 0.945, vy = (p.y - o.y) * 0.945, vz = (p.z - o.z) * 0.945, u = i / P.length; o.copy(p);
      p.x += vx + (Math.sin(time * 7.5 - i * 0.7) * 11 + Math.sin(time * 3.1) * 3) * u * d2; p.y += vy + (-3.5 + blast * 9 + Math.sin(time * 11 - i * 0.85) * (15 + blast * 16)) * d2; p.z += vz + wind * d2;
    }
    for (let k = 0; k < 3; k++) for (let i = 1; i < P.length; i++) { const d = this.tmp.subVectors(P[i], P[i - 1]), l = d.length() || 1e-4; d.multiplyScalar((l - seg) / l); if (i === 1) P[i].sub(d); else { P[i].addScaledVector(d, -0.5); P[i - 1].addScaledVector(d, 0.5); } if (P[i].y < 0.08) P[i].y = 0.08; }
    const g = this.scarf.geometry, pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.length; i++) {
      const u = i / (P.length - 1), wd = 0.05 + 0.15 * Math.min(1, u * 1.35), tw = Math.sin(time * 5 - i * 0.55) * 0.3 * u, ct = Math.cos(tw), st = Math.sin(tw);
      for (let j = 0; j < FOLDS; j++) { const v = (j / (FOLDS - 1)) * 2 - 1, fold = Math.cos(v * 4.4 + Math.sin(time * 4 - i * 0.5) * 0.7) * 0.036 * (0.35 + u), x = v * wd; pos.setXYZ(i * FOLDS + j, P[i].x + ct * x - st * fold, P[i].y + st * x + ct * fold, P[i].z + (1 - v * v) * 0.06 * u); }
    }
    pos.needsUpdate = true; g.computeVertexNormals(); this.scarf.visible = this.root.visible;
  }
}
/** Two thin threads of air drawn off his fists while he glides. */
class Trail {
  private readonly N = 16; private hist: THREE.Vector3[][] = [[], []]; private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private p = new THREE.Vector3();
  constructor(scene: THREE.Object3D) {
    const N = this.N, g = new THREE.BufferGeometry(), uv = new Float32Array(N * 8), idx: number[] = [];
    for (let h = 0; h < 2; h++) for (let i = 0; i < N; i++) { const k = (h * N + i) * 2; uv.set([0, i / (N - 1), 1, i / (N - 1)], k * 2); if (i) idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    for (const h of this.hist) for (let i = 0; i < N; i++) h.push(new THREE.Vector3());
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { a: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float a,t; void main(){ float x=1.-abs(v.x*2.-1.), k=x*smoothstep(0.,.08,v.y)*pow(clamp(1.-v.y,0.,1.),1.4)*(.75+.25*sin(v.y*22.-t*30.))*a*.5; gl_FragColor=vec4(vec3(.78,1.,.96)*k,k*.6); }' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  update(l: THREE.Object3D, r: THREE.Object3D, a: number, speed: number, t: number) {
    const N = this.N, u = this.mesh.material.uniforms; [l, r].forEach((o, h) => { const H = this.hist[h], q = H.pop()!; o.getWorldPosition(this.p); q.copy(this.p); H.unshift(q); if (!this.mesh.visible) for (const p of H) p.copy(q); });
    u.a.value = a; u.t.value = t; this.mesh.visible = a > 0.02; if (!this.mesh.visible) return; const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let h = 0; h < 2; h++) for (let i = 0; i < N; i++) { const p = this.hist[h][i], w = 0.028 + i * 0.004, k = (h * N + i) * 2, z = p.z + i * Math.min(0.3, speed / 60); pos.setXYZ(k, p.x - w, p.y, z); pos.setXYZ(k + 1, p.x + w, p.y + 0.01, z); }
    pos.needsUpdate = true;
  }
}
