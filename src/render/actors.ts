import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import type { Entity, Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { meshesOf, type Assets } from './assets.ts';

interface View { o: THREE.Object3D; kind: string; parts: Record<string, THREE.Object3D | undefined>; base: Record<string, THREE.Vector3> }
const add = (c: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

/** Draws the simulation's entities. Reads state, never writes it. */
export class Actors {
  private live = new Map<number, View>(); private pool: Record<string, View[]> = {}; private src: Record<string, THREE.Object3D> = {};
  private orbs: THREE.InstancedMesh[] = []; private orbGlow: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private target: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private beams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  queen: THREE.Object3D; private qp: Record<string, THREE.Object3D | undefined> = {}; private qMats: THREE.MeshStandardMaterial[] = []; muzzle = new THREE.Vector3();
  constructor(private scene: THREE.Scene, private track: THREE.Object3D, a: Assets) {
    for (const k of ['hurdle', 'gate', 'pillar']) this.src[k] = a.props.get(k)!;
    this.src.beetle = a.beetle; this.src.spitter = a.spitter; this.src.brute = a.brute; this.src.shot = this.makeShot(); this.src.battery = this.makeBattery();
    const orb = a.props.get('orb'); this.orbs = orb ? meshesOf(orb).map(m => { const i = new THREE.InstancedMesh(m.geometry, m.material, 160); i.frustumCulled = false; i.castShadow = true; track.add(i); return i; }) : [];
    this.orbGlow = new THREE.InstancedMesh(new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2), add('#ffb52e', 0.5), 160); this.orbGlow.frustumCulled = false; track.add(this.orbGlow);
    this.target = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), add('#ffffff')); this.target.renderOrder = 5; this.target.visible = false; scene.add(this.target);
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: '#16b4f0', transparent: true, depthWrite: false })); b.frustumCulled = false; b.visible = false; scene.add(b); this.beams.push(b); }
    this.queen = a.queen; this.queen.visible = false; scene.add(this.queen);
    for (const k of ['body', 'head', 'jaw', 'wingL', 'wingR', 'clawL', 'clawR', 'abdomen', 'muzzle']) this.qp[k] = this.queen.getObjectByName(k);
    this.queen.traverse((o: any) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.emissive && !this.qMats.includes(m)) { m.userData.c = m.emissive.clone(); m.userData.e = m.emissiveIntensity; this.qMats.push(m); } });
  }
  private makeShot() {
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5fe6ff').multiplyScalar(1.5), fog: false })));
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 3), add('#25b8ff', 0.9)));
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 32), add('#7df3ff', 2)); r.name = 'ring'; g.add(r);
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.36, 3.2, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.7), add('#2fb4ff', 0.6)); t.name = 'tail'; g.add(t); return g;
  }
  private makeBattery() {
    const g = new THREE.Group(); const std = (c: string, m = 0, e = 0) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: 0.3, emissive: c, emissiveIntensity: e });
    g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.5, 8, 24), std('#2fe6c8', 0, 1.6))); for (const y of [-0.42, 0.42]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 24).translate(0, y, 0), std('#ffb52e', 0.8)));
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 8, 40), add('#ffd23f', 1.6)); r.name = 'ring'; g.add(r); return g;
  }
  private get(e: Entity): View {
    let v = this.live.get(e.id); if (v) return v;
    v = this.pool[e.kind]?.pop();
    if (!v) {
      const o = this.src[e.kind].clone(true); v = { o, kind: e.kind, parts: {}, base: {} };
      for (const n of ['body', 'head', 'snout', 'wingL', 'wingR', 'ring', 'tail', 'legL1', 'legL2', 'legL3', 'legR1', 'legR2', 'legR3', 'legL', 'legR', 'armL', 'armR']) { const c = o.getObjectByName(n); if (c) { v.parts[n] = c; v.base[n] = c.position.clone(); } }
      this.track.add(o);
    }
    v.o.visible = true; v.o.rotation.set(0, 0, 0); v.o.scale.setScalar(1); this.live.set(e.id, v); return v;
  }
  update(sim: Sim, dt: number, time: number) {
    const seen = new Set<number>(); let n = 0, bi = 0; const beatPulse = Math.pow(1 - (sim.world % 1), 3);
    for (const e of sim.entities) {
      if (e.state === 'dead') continue; const rel = e.d - sim.dist; if (rel > 118) continue;
      if (e.kind === 'orb') {
        if (n >= 160) continue; const ph = time * 3.2 + e.beat * 0.9; this.q.setFromEuler(this.e.set(0, ph, 0));
        const sc = 1.18 + beatPulse * 0.14; this.m.compose(this.p.set(e.x, e.y + Math.sin(time * 4 + e.beat * 2) * 0.05, -e.d), this.q, this.s.setScalar(sc)); for (const i of this.orbs) i.setMatrixAt(n, this.m);
        this.m.makeTranslation(e.x, 0.03, -e.d); this.orbGlow.setMatrixAt(n, this.m); n++; continue;
      }
      if (e.kind === 'shot' && !e.fired) continue;
      seen.add(e.id); const v = this.get(e), o = v.o, P = v.parts; o.position.set(e.x, e.y, -e.d);
      if (e.kind === 'beetle' || e.kind === 'spitter') {
        const ph = time * 11 + e.beat * 2, hop = Math.abs(Math.sin(sim.world * Math.PI + (e.kind === 'spitter' ? 1 : 0)));
        if (e.state === 'fly') { o.rotation.set(-e.t * 19, Math.sin(e.id) * e.t * 6, e.t * 5); o.scale.setScalar(Math.max(0.9, 1.35 - e.t * 2)); if (P.wingL) P.wingL.rotation.y = -0.9; if (P.wingR) P.wingR.rotation.y = 0.9; o.position.y += 0.4; }
        else if (e.kind === 'beetle') {
          const near = rel < 16 && e.lane === sim.lane ? 1 : 0;
          o.position.y = hop * 0.16; o.scale.set(1 + (1 - hop) * 0.07, 1 - (1 - hop) * 0.09, 1); o.rotation.y = Math.sin(ph * 0.3) * 0.08; if (P.head) P.head.rotation.x = near * -0.18; if (P.body) P.body.rotation.z = Math.sin(sim.world * Math.PI) * 0.07;
          if (P.wingL) P.wingL.rotation.z = near * (0.35 + Math.sin(time * 45) * 0.12); if (P.wingR) P.wingR.rotation.z = -near * (0.35 + Math.sin(time * 45) * 0.12);
        } else {
          const until = e.beat - 2.6 - sim.world, charge = until > 0 && until < 1.2 ? 1 - until / 1.2 : 0, kick = until < 0 && until > -0.4 ? 1 + until / 0.4 : 0;
          o.position.y = 1.35 + Math.sin(time * 3 + e.id) * 0.14; o.scale.setScalar(1.1); o.rotation.x = kick * -0.5; if (P.snout) P.snout.scale.setScalar(1 + charge * 0.4 + kick * 0.3);
          const f = Math.sin(time * 60) * 0.5; if (P.wingL) P.wingL.rotation.z = 0.3 + f; if (P.wingR) P.wingR.rotation.z = -0.3 - f;
          if (sim.world > e.beat + 1.2) o.position.y += (sim.world - e.beat - 1.2) * 6;
        }
      } else if (e.kind === 'brute') {
        const step = Math.sin(sim.world * Math.PI), near = rel < 26 ? 1 : 0, b = Math.min(1, e.burn / T.ultraBurn);
        o.position.y = Math.abs(step) * 0.12; o.position.x += b ? Math.sin(time * 90) * 0.12 : 0; o.scale.setScalar(1.12 * (1 + b * 0.12)); if (P.body) P.body.rotation.z = step * 0.05;
        if (P.armL) P.armL.rotation.set(-near * 0.5 + step * 0.12, 0, 0); if (P.armR) P.armR.rotation.set(-near * 0.5 - step * 0.12, 0, 0); if (P.legL) P.legL.rotation.x = step * 0.3; if (P.legR) P.legR.rotation.x = -step * 0.3;
      } else if (e.kind === 'shot') {
        const r = P.ring!; r.rotation.set(Math.sin(time * 7) * 0.5, time * 9, 0); o.rotation.y = e.state === 'reflect' ? Math.PI : 0;
        if (e.state === 'idle' && bi < this.beams.length) { const b = this.beams[bi++], eta = (e.beat - sim.world) / 2.6; b.visible = true; b.position.set(e.lane * LANE_W, 0.05, 1); b.scale.set(1, 1, Math.max(2, rel + 1)); b.material.opacity = (0.3 + 0.3 * (1 - eta)) * (0.75 + 0.25 * Math.sin(time * 26)); }
      } else if (e.kind === 'battery') { o.rotation.y = time * 2.4; o.position.y += Math.sin(time * 4) * 0.12; P.ring!.rotation.x = time * 2; o.scale.setScalar(1.15 + beatPulse * 0.15); }
    }
    for (; bi < this.beams.length; bi++) this.beams[bi].visible = false;
    for (const i of [...this.orbs, this.orbGlow]) { i.count = n; i.instanceMatrix.needsUpdate = true; }
    for (const [id, v] of this.live) if (!seen.has(id)) { v.o.visible = false; (this.pool[v.kind] ??= []).push(v); this.live.delete(id); }

    // timing ring: closes on the next thing you can punch or parry, white-hot exactly when to act
    const t = sim.phase === 'run' ? sim.threat(sim.lane, 34) : null; const brute = t?.e.kind === 'brute' && sim.ultraReady; const ok = !!t && !sim.ultraOn && (brute || t.e.kind === 'beetle' || t.e.kind === 'shot' || t.e.kind === 'spitter');
    this.target.visible = ok && t.rel > 1.4;
    if (ok) {
      const goal = (brute ? 9 : t.e.kind === 'shot' ? 2.2 : T.strikeReach) + sim.assist * sim.speed, // body control: call the move earlier
         f = THREE.MathUtils.clamp((t.rel - goal) / (24 - goal), 0, 1), hot = f <= 0.02;
      this.target.position.set(t.e.x, t.e.kind === 'beetle' ? 0.85 : brute ? 1.45 : t.e.kind === 'shot' ? t.e.y : 1.4, -(t.e.d - sim.dist) + (brute ? 1.5 : 0.95)); this.target.scale.setScalar((brute ? 1.35 : 1.0) + f * 2.1 + (hot ? 0.12 : 0));
      this.target.material.color.set(brute ? '#ffd23f' : t.e.kind === 'shot' ? '#46dcff' : '#ff5fb0').lerp(new THREE.Color('#ffffff'), hot ? 1 : 0).multiplyScalar(hot ? 1.7 : 1.1); this.target.material.opacity = (1 - f) * 0.9;
    }
    // the queen
    const b = sim.boss; this.queen.visible = !!b && !(b.state === 'dying' && b.t > 1.7);
    if (b && this.queen.visible) {
      const h = Math.max(0, 1 - b.hitT / 0.35), d = b.state === 'dying' ? b.t : 0, Q = this.qp;
      this.queen.position.set(b.x + (h ? Math.sin(time * 70) * 0.35 * h : 0), 4.7 + Math.sin(time * 2.2) * 0.35 + d * d * 1.5 - h * 0.5, -b.rel - h * 2.4);
      this.queen.rotation.set(-0.05 - h * 0.35 + d * 0.6, d * 5, -b.x * 0.05 + Math.sin(time * 1.6) * 0.04 + d * 1.4); this.queen.scale.setScalar(Math.max(0.01, 1.3 * (1 + h * 0.06 - Math.max(0, d - 1) * 1.3)));
      const f = Math.sin(time * 26); if (Q.wingL) Q.wingL.rotation.z = 0.12 + f * 0.24; if (Q.wingR) Q.wingR.rotation.z = -0.12 - f * 0.24;
      const next = sim.entities.find(e => e.kind === 'shot' && e.src === 'boss' && !e.fired), u = next ? next.beat - 2.6 - sim.world : 9, ch = u < 1.4 ? 1 - Math.max(0, u) / 1.4 : 0;
      if (Q.jaw) Q.jaw.rotation.x = 0.08 + ch * 0.55 + (b.state === 'in' ? 0.6 : 0) + h * 0.5; if (Q.head) Q.head.rotation.x = -ch * 0.2 + h * -0.3;
      if (Q.clawL) Q.clawL.rotation.x = Math.sin(time * 2.4) * 0.18 - ch * 0.5; if (Q.clawR) Q.clawR.rotation.x = Math.cos(time * 2.4) * 0.18 - ch * 0.5; if (Q.abdomen) Q.abdomen.rotation.x = Math.sin(time * 2) * 0.1;
      const flash = b.hitT < 0.14; for (const m of this.qMats) { if (flash) { m.emissive.set('#ffffff'); m.emissiveIntensity = 0.8; } else { m.emissive.copy(m.userData.c); m.emissiveIntensity = m.userData.e; } }
      Q.muzzle?.getWorldPosition(this.muzzle);
    }
  }
}
