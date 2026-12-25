import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const NODES = ['hips', 'torso', 'head', 'pack', 'armL', 'foreL', 'fistL', 'armR', 'foreR', 'fistR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'scarfAnchor', 'nozzleL', 'nozzleR'] as const;
type N = (typeof NODES)[number];
type Pose = Partial<Record<N, [number, number, number]>>;

/** Procedural animation: poses are blended by weights that chase the simulation state. */
export class Hero {
  root = new THREE.Group(); private body = new THREE.Group(); private n = {} as Record<N, THREE.Object3D>;
  private w = { air: 0, slide: 0, strike: 0, shield: 0, hurt: 0, ultra: 0 }; private flip = 0; private squash = 0; private squashV = 0; private yaw = 0; private roll = 0; private restHips = 0;
  private bubble: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private flames: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private scarf: THREE.Mesh; private pts: THREE.Vector3[] = []; private old: THREE.Vector3[] = []; private readonly SEG = 11;
  private arc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private tmp = new THREE.Vector3();
  constructor(scene: THREE.Scene, model: THREE.Object3D) {
    scene.add(this.root); this.root.add(this.body); this.body.add(model);
    for (const k of NODES) this.n[k] = model.getObjectByName(k) ?? new THREE.Object3D();
    this.restHips = this.n.hips.position.y;
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.45, 40, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { a: { value: 0 }, t: { value: 0 }, hit: { value: 0 } },
      vertexShader: `varying vec3 vN,vV,vP; void main(){ vP=position; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec3 vN,vV,vP; uniform float a,t,hit;
        float hex(vec2 p){ p=abs(p); return max(dot(p,normalize(vec2(1.,1.73))),p.x); }
        void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
          vec2 q=vec2(atan(vP.x,-vP.z)*4.6,vP.y*3.4); vec2 r=vec2(1.,1.73),h=r*.5; vec2 A=mod(q,r)-h,B=mod(q-h,r)-h; vec2 g=dot(A,A)<dot(B,B)?A:B; float e=smoothstep(.4,.5,hex(g));
          float front=smoothstep(.2,-1.1,vP.z); vec3 c=mix(vec3(.18,.9,.85),vec3(.75,1.,1.),e+hit);
          float al=(f*.8+e*.5*front+.05+hit*.22)*a; gl_FragColor=vec4(c*al*1.1,al); }` }));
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
    const g = new THREE.BufferGeometry(); const S = this.SEG; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * 2 * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(S * 2 * 3), 3));
    const idx: number[] = []; for (let i = 0; i < S - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.scarf = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ff4b3e', roughness: 0.7, side: THREE.DoubleSide })); this.scarf.frustumCulled = false; this.scarf.castShadow = true; scene.add(this.scarf);
    for (let i = 0; i < S; i++) { this.pts.push(new THREE.Vector3(0, 1.2, i * 0.16)); this.old.push(this.pts[i].clone()); }
  }
  land() { this.squashV = -5.5; } jump() { this.squashV = 6; } bounce() { this.flip = 1; this.squashV = 7; } shieldHit() { this.bubble.material.uniforms.hit.value = 1; }
  bark() { this.squashV = 3; }

  update(dt: number, sim: Sim, time: number, speed: number, menu: boolean) {
    const w = this.w, dead = sim.phase === 'dead', won = sim.phase === 'won';
    const st = !menu && sim.strikeT < 0.3 ? 1 : 0, sh = !menu && sim.shielding ? 1 : 0;
    w.air = damp(w.air, sim.airborne ? 1 : 0, sim.airborne ? 26 : 34, dt); w.slide = damp(w.slide, sim.sliding ? 1 : 0, 24, dt);
    w.strike = damp(w.strike, st, st ? 60 : 15, dt); w.shield = damp(w.shield, sh, sh ? 45 : 16, dt);
    w.hurt = damp(w.hurt, dead || sim.hurtT < 0.35 ? 1 : 0, 16, dt); w.ultra = damp(w.ultra, !menu && sim.ultraOn ? 1 : 0, sim.ultraOn ? 38 : 14, dt);
    this.squashV += (-this.squash * 420 - this.squashV * 20) * dt; this.squash += this.squashV * dt;
    this.root.position.set(sim.x, sim.y, -w.strike * 0.85 + w.ultra * 0.35);
    const vx = sim.lane * 2.4 - sim.x; this.yaw = damp(this.yaw, -vx * 0.26, 22, dt); this.roll = damp(this.roll, -vx * 0.2, 18, dt);
    this.body.rotation.set(0, this.yaw, this.roll); const q = THREE.MathUtils.clamp(this.squash, -0.35, 0.35); this.body.scale.set(1 - q * 0.6, 1 + q, 1 - q * 0.6);
    if (this.flip > 0) this.flip = Math.max(0, this.flip - dt / 0.48);
    this.body.position.y = 0; const fl = this.flip > 0 ? (1 - this.flip) * Math.PI * 2 : 0;
    this.body.rotation.x = -fl; if (fl) { this.body.position.set(0, 0.95 - Math.cos(fl) * 0.95, -Math.sin(-fl) * -0.95 * 0); }

    const p = sim.world * Math.PI * 2, s = Math.sin(p), c = Math.cos(p), run = menu ? 0.85 : 1;
    const R: Pose = {
      hips: [-0.16, s * 0.12, 0], torso: [-0.14 , -s * 0.26, Math.cos(p) * 0.04], head: [0.22, s * 0.14, 0],
      legL: [s * 1.0 * run + 0.15, 0, 0], shinL: [-0.35 - Math.max(0, -c) * 1.25 * run, 0, 0], footL: [0.1 + c * 0.25, 0, 0],
      legR: [-s * 1.0 * run + 0.15, 0, 0], shinR: [-0.35 - Math.max(0, c) * 1.25 * run, 0, 0], footR: [0.1 - c * 0.25, 0, 0],
      armL: [-s * 0.85, 0, -0.2], foreL: [1.15 + Math.max(0, -s) * 0.4, 0, 0], armR: [s * 0.85, 0, 0.2], foreR: [1.15 + Math.max(0, s) * 0.4, 0, 0],
    };
    const up = sim.vy > 0 ? 1 : 0;
    const AIR: Pose = { hips: [-0.1, 0, 0], torso: [-0.1 + up * 0.15, 0, 0], head: [0.1, 0, 0], legL: [1.15, 0, 0], shinL: [-1.5, 0, 0], footL: [-0.3, 0, 0], legR: [-0.35 + up * 0.3, 0, 0], shinR: [-0.95, 0, 0], footR: [-0.4, 0, 0], armL: [0.5 + up, 0, -0.9], foreL: [0.7, 0, 0], armR: [0.5 + up, 0, 0.9], foreR: [0.7, 0, 0] };
    if (sim.slamming) { AIR.legL = [0.2, 0, 0]; AIR.legR = [0.2, 0, 0]; AIR.shinL = AIR.shinR = [-0.1, 0, 0]; AIR.armL = [2.6, 0, -0.3]; AIR.armR = [2.6, 0, 0.3]; }
    const SL: Pose = { hips: [0.75, 0.35, 0], torso: [-0.05, 0, 0.1], head: [-0.55, -0.3, 0], legL: [0.85, 0, 0], shinL: [-0.1, 0, 0], footL: [0.2, 0, 0], legR: [1.3, 0, 0], shinR: [-1.7, 0, 0], footR: [0, 0, 0], armL: [-0.9, 0, -0.7], foreL: [0.4, 0, 0], armR: [1.2, 0, 0.8], foreR: [0.6, 0, 0] };
    const L = sim.strikeHand > 0, k = Math.min(1, sim.strikeT / 0.07);
    const STK: Pose = { torso: [-0.3, (L ? -1 : 1) * 0.75 * k, 0], head: [0.25, (L ? 1 : -1) * 0.65 * k, 0], [L ? 'armL' : 'armR']: [1.85, (L ? 0.12 : -0.12), 0], [L ? 'foreL' : 'foreR']: [0.0, 0, 0], [L ? 'armR' : 'armL']: [-0.9, 0, L ? 0.35 : -0.35], [L ? 'foreR' : 'foreL']: [1.7, 0, 0] } as Pose;
    const SH: Pose = { torso: [-0.02, 0, 0], head: [0.1, 0, 0], armL: [1.35, -0.55, 0.1], foreL: [0.9, -0.5, 0], armR: [1.35, 0.55, -0.1], foreR: [0.9, 0.5, 0] };
    // both palms forward, body braced behind them
    const jit = Math.sin(time * 80) * 0.03, UL: Pose = { hips: [-0.12, 0, 0], torso: [-0.2 + jit, 0, 0], head: [0.24, 0, 0], armL: [1.72, -0.42, 0], foreL: [0.05 + jit, -0.1, 0], armR: [1.72, 0.42, 0], foreR: [0.05 - jit, 0.1, 0] };
    const HU: Pose = { hips: [0.35, 0, 0], torso: [0.35, Math.sin(time * 30) * 0.2, 0], head: [-0.4, 0, Math.sin(time * 26) * 0.3], armL: [1.8, 0, -1.2], armR: [1.8, 0, 1.2], foreL: [0.3, 0, 0], foreR: [0.3, 0, 0] };
    const WN: Pose = { armL: [2.7, 0, -0.35], armR: [2.7, 0, 0.35], foreL: [0.2, 0, 0], foreR: [0.2, 0, 0], head: [-0.2, 0, 0] };
    for (const key of NODES) {
      const r = R[key]; if (!r) continue; const v: [number, number, number] = [...r];
      for (const [pose, a] of [[AIR, w.air], [SL, w.slide], [SH, w.shield], [STK, w.strike], [UL, w.ultra], [HU, w.hurt], [WN, won ? 1 : 0]] as [Pose, number][]) { const o = pose[key]; if (o && a > 0.001) for (let i = 0; i < 3; i++) v[i] += (o[i] - v[i]) * a; }
      this.n[key].rotation.set(v[0], v[1], v[2]);
    }
    this.n.hips.position.y = this.restHips + (Math.abs(c) * 0.09 - 0.03) * (1 - w.air) * (1 - w.slide) - w.slide * this.restHips * 0.62;
    const fist = (a: THREE.Object3D, on: boolean) => { const g = 1 + (on ? w.strike * 1.25 : 0) + w.ultra * 0.7; a.scale.setScalar(g); };
    fist(this.n.fistL, L); fist(this.n.fistR, !L);
    // punch swoosh
    const sa = sim.strikeT / 0.2; this.arc.visible = !menu && sa < 1; if (this.arc.visible) { this.arc.position.set(0, 0.95, -0.35); this.arc.rotation.z = (L ? 1 : -1) * (0.9 - sa * 1.6) + 0.2; this.arc.scale.setScalar(0.9 + sa * 0.45); this.arc.material.opacity = (1 - sa) ** 2 * 0.8; }
    // shield bubble
    const bu = this.bubble.material.uniforms; bu.a.value = w.shield; bu.t.value = time; bu.hit.value = damp(bu.hit.value, 0, 9, dt); this.bubble.visible = w.shield > 0.02; this.bubble.scale.setScalar(0.75 + w.shield * 0.25 + bu.hit.value * 0.12);
    for (const f of this.flames) { f.material.uniforms.t.value = time; f.material.uniforms.p.value = w.ultra; const l = 0.3 + (sim.airborne ? 0.4 : 0) + w.ultra * 1.1 + Math.sin(time * 61) * 0.06; f.scale.set(1 + w.ultra * 0.5, 1 + w.ultra * 0.5, l); }
    const blink = !menu && sim.phase === 'run' && sim.invulnT > 0 && sim.hurtT < T.invuln + 0.3 && !sim.ultraOn; this.root.visible = !blink || Math.floor(time * 14) % 2 === 0;
    this.updateScarf(Math.min(dt, 1 / 30), time, speed);
  }
  private updateScarf(dt: number, time: number, speed: number) {
    const a = this.n.scarfAnchor.getWorldPosition(this.tmp), P = this.pts, O = this.old, seg = 0.15;
    if (P[0].distanceToSquared(a) > 9) P.forEach((p, i) => { p.copy(a); p.z += i * seg; O[i].copy(p); });
    P[0].copy(a); O[0].copy(a); const wind = 14 + speed * 1.6;
    for (let i = 1; i < P.length; i++) { const p = P[i], o = O[i]; const vx = (p.x - o.x) * 0.93, vy = (p.y - o.y) * 0.93, vz = (p.z - o.z) * 0.93; o.copy(p); p.x += vx + Math.sin(time * 9 - i * 0.75) * 9 * dt * dt; p.y += vy + (-7 + Math.sin(time * 12 - i * 0.9) * 17 + 5) * dt * dt; p.z += vz + wind * dt * dt; }
    for (let k = 0; k < 3; k++) for (let i = 1; i < P.length; i++) { const d = this.tmp.subVectors(P[i], P[i - 1]), l = d.length() || 1e-4; d.multiplyScalar((l - seg) / l); if (i === 1) P[i].sub(d); else { P[i].addScaledVector(d, -0.5); P[i - 1].addScaledVector(d, 0.5); } if (P[i].y < 0.08) P[i].y = 0.08; }
    const g = this.scarf.geometry, pos = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < P.length; i++) { const wd = 0.11 + (i / P.length) * 0.1, tw = Math.sin(time * 6 - i * 0.6) * 0.35; pos.setXYZ(i * 2, P[i].x - Math.cos(tw) * wd, P[i].y - Math.sin(tw) * wd, P[i].z); pos.setXYZ(i * 2 + 1, P[i].x + Math.cos(tw) * wd, P[i].y + Math.sin(tw) * wd, P[i].z); }
    pos.needsUpdate = true; g.computeVertexNormals(); this.scarf.visible = this.root.visible;
  }
}
