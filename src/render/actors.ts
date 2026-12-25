import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import type { Entity, Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { meshesOf, type Assets } from './assets.ts';
import { build } from '../game/level.ts';
import { acidTime, boil, BUBBLES, makeAcid } from './acid.ts';
import { contactShadow, patch, rim, softBlob } from './materials.ts';

type Parts = Record<string, THREE.Object3D | undefined>;
interface View { o: THREE.Object3D; key: string; parts: Parts; base: Record<string, THREE.Vector3>; shadow: THREE.Object3D | null; stamp: number }
/** Something that has left the simulation but still has a last act to play. */
interface Ghost { v: View; kind: string; by: string; t: number; len: number; x: number; y: number; z: number; side: number; sx: number }
const add = (c: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const PARTS = ['body', 'head', 'snout', 'wingL', 'wingR', 'ring', 'tail', 'legL1', 'legL2', 'legL3', 'legR1', 'legR2', 'legR3', 'legL', 'legR', 'armL', 'armR', 'jaw', 'tendL', 'tendR', ...BUBBLES];
const QUEEN = ['body', 'head', 'jaw', 'wingL', 'wingR', 'clawL', 'clawR', 'abdomen', 'muzzle', 'hornL', 'hornR', 'fingL', 'fingR', 'thumbL', 'thumbR'];
const WHITE = new THREE.Color('#ffffff'), PINK_RIM = '#FF5FC0', TEAL_RIM = '#35E6E0', QUEEN_Y = 7, QUEEN_S = 1.3;
/** contact patch [width, depth, opacity] */
const CLOSED = build().closed;
const CONTACT: Record<string, [number, number, number]> = { maw: [2.8, 1.2, 0.5], pillar: [3.0, 2.6, 0.72], hive_wall: [3.2, 2.2, 0.72], beetle: [2.5, 2.0, 0.7], spitter: [1.5, 1.3, 0.42], brute: [2.9, 2.2, 0.75], shot: [1.3, 1.3, 0.4] };
const DEATH: Record<string, number> = { beetle: 0.6, spitter: 0.65, brute: 0.85 };
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
const materialsOf = (o: THREE.Object3D) => { const r = new Set<THREE.Material>(); o.traverse((m: any) => { if (m.isMesh) for (const x of [m.material].flat()) r.add(x); }); return r; };

/** Draws the simulation's entities. Reads state, never writes it. */
export class Actors {
  private live = new Map<number, View>(); private ghosts: Ghost[] = []; private spare: Ghost[] = []; private frame = 0; private pool: Record<string, View[]> = {}; private src: Record<string, THREE.Object3D> = {}; private patches: Record<string, THREE.Mesh> = {};
  private orbs: THREE.InstancedMesh[] = []; private orbGlow: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private target: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private beams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  queen: THREE.Object3D; private qp: Record<string, THREE.Object3D | undefined> = {}; private qMats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number; horn: boolean; base: THREE.Color }[] = []; private heat = { value: 0.3 }; private fire = 0; private wound = 0; muzzle = new THREE.Vector3();
  constructor(private scene: THREE.Scene, private track: THREE.Object3D, a: Assets) {
    const barrier = a.props.get('hive_wall'); if (barrier) this.src.hive_wall = barrier;
    for (let i = 0; i < 4; i++) this.src['acid' + i] = makeAcid(i);
    for (const k of ['maw', 'pillar']) this.src[k] = a.props.get(k) ?? this.standIn(k);
    this.src.beetle = a.beetle; this.src.spitter = a.spitter; this.src.brute = a.brute; this.src.shot = this.makeShot(); this.src.battery = this.makeBattery();
    // each creature's GLB owns its materials, so the edge light is set once here and shared by every copy
    for (const k of ['beetle', 'spitter', 'brute']) for (const m of materialsOf(this.src[k])) if (!/eye|core|shot|bioGlow|wing|ink/.test(m.name)) rim(m, PINK_RIM, k === 'brute' ? 0.9 : 0.75, 2.5);
    for (const [k, [w, d, o]] of Object.entries(CONTACT)) this.patches[k] = contactShadow(w, d, o);
    const orb = a.props.get('orb'); this.orbs = orb ? meshesOf(orb).map(m => { const i = new THREE.InstancedMesh(m.geometry, m.material, 160); i.frustumCulled = false; i.castShadow = true; track.add(i); return i; }) : [];
    this.orbGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), add('#ffb52e', 0.38), 160); (this.orbGlow.material as THREE.MeshBasicMaterial).map = softBlob(); this.orbGlow.frustumCulled = false; track.add(this.orbGlow);
    this.target = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), add('#ffffff')); this.target.renderOrder = 5; this.target.visible = false; scene.add(this.target);
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: '#16b4f0', transparent: true, depthWrite: false })); b.frustumCulled = false; b.visible = false; scene.add(b); this.beams.push(b); }
    this.queen = a.queen; this.queen.visible = false; scene.add(this.queen);
    for (const k of QUEEN) this.qp[k] = this.queen.getObjectByName(k);
    // the right crown horn gets its own copies, so it alone can go dark
    const horn = new Map<THREE.Material, THREE.Material>(); this.qp.hornR?.traverse((o: any) => { if (o.isMesh) o.material = horn.get(o.material) ?? horn.set(o.material, o.material.clone()).get(o.material); });
    const dark = new Set(horn.values());
    for (const m of materialsOf(this.queen) as Set<THREE.MeshStandardMaterial>) {
      if (m.name === 'hide') patch(m, 'heat', s => { s.uniforms.uHeat = dark.has(m) ? { value: 0 } : this.heat; s.fragmentShader = 'uniform float uHeat;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += vColor.rgb * smoothstep(.32, .95, vColor.r) * uHeat;\n#include <opaque_fragment>'); });
      if (m.name === 'hide' || m.name === 'shell') rim(m, TEAL_RIM, 1.0, 3.1);
      if (m.emissive) this.qMats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity, horn: dark.has(m), base: m.color.clone() });
    }
    for (const k of Object.keys(this.src)) { const v = this.make(k); v.o.visible = false; if (v.shadow) v.shadow.visible = false; (this.pool[k] ??= []).push(v); } // one of each up front: shaders compile before play starts
  }
  /** Rough shape with the right footprint, only seen if a model file lacks this obstacle. */
  private standIn(k: string) {
    const [h, y] = k === 'maw' ? [0.8, 1.6] : [2.4, 1.2]; const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, h, k === 'pillar' ? 1.2 : 0.5).translate(0, y, 0), new THREE.MeshStandardMaterial({ color: '#6B1FA8', emissive: '#FF3DC8', emissiveIntensity: 0.25, roughness: 0.4 })); m.castShadow = true; g.add(m); return g;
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
  private make(key: string): View {
    const o = this.src[key].clone(true), v: View = { o, key, parts: {}, base: {}, shadow: null, stamp: 0 };
    for (const n of PARTS) { const c = o.getObjectByName(n); if (c) { v.parts[n] = c; v.base[n] = c.position.clone(); } }
    this.track.add(o); const p = this.patches[key]; if (p) { v.shadow = p.clone(); this.track.add(v.shadow); } return v;
  }
  private get(e: Entity, sim: Sim): View {
    let v = this.live.get(e.id); if (v) return v;
    const key = e.kind === 'pillar' && this.src.hive_wall && CLOSED.has(e.beat) ? 'hive_wall' : e.kind === 'acid' ? 'acid' + (this.wet(sim, e, -1) + this.wet(sim, e, 1) * 2) : e.kind;
    v = this.pool[key]?.pop() ?? this.make(key);
    v.o.visible = true; v.o.rotation.set(0, 0, 0); v.o.scale.setScalar(1);
    for (const n in v.parts) { const p = v.parts[n]!; p.position.copy(v.base[n]); p.rotation.set(0, 0, 0); p.scale.setScalar(1); }
    if (v.shadow) { v.shadow.visible = true; v.shadow.scale.setScalar(1); }
    this.live.set(e.id, v); return v;
  }
  private wet(sim: Sim, e: Entity, side: number) { return sim.entities.some(o => o.kind === 'acid' && o.beat === e.beat && o.lane === e.lane + side) ? 1 : 0; }
  private retire(v: View) { v.o.visible = false; if (v.shadow) v.shadow.visible = false; (this.pool[v.key] ??= []).push(v); }
  /** Keeps the shadow on the road below a view; it tightens with height. */
  private ground(v: View, x: number, z: number, h: number) { if (!v.shadow) return; v.shadow.position.set(x, 0.02, z); v.shadow.scale.setScalar(Math.max(0.01, 1 - Math.max(0, h) * 0.22)); }
  private die(e: Entity, v: View) {
    const g = this.spare.pop() ?? ({} as Ghost); g.v = v; g.kind = e.kind; g.by = e.deadBy; g.t = 0; g.len = DEATH[e.kind] * (e.deadBy === 'stomp' ? 0.75 : 1);
    g.x = v.o.position.x; g.y = v.o.position.y; g.z = v.o.position.z; g.side = e.id & 1 ? 1 : -1; g.sx = v.o.scale.x; this.ghosts.push(g); this.live.delete(e.id);
  }
  private playGhosts(dt: number, time: number) {
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i]; g.t += dt; const u = g.t / g.len, { o, parts: P, base: B } = g.v;
      if (u >= 1) { this.retire(g.v); this.ghosts.splice(i, 1); this.spare.push(g); continue; }
      const gone = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1; let x = g.x, y = g.y, z = g.z;
      if (g.by === 'beam' && g.kind !== 'brute') { // swept up by the light: stretched, shaken, gone
        const k = Math.min(1, u * 1.8); o.scale.set(g.sx * (1 - k), g.sx * (1 - k), g.sx * (1 + k * 1.6)); x += Math.sin(time * 90) * 0.1; y += k * 0.5; z -= g.t * 26;
      } else if (g.kind === 'beetle') {
        if (g.by === 'stomp') { const k = Math.min(1, g.t / 0.06), wob = Math.exp(-g.t * 9) * Math.sin(g.t * 60) * 0.15; o.scale.set((1 + k * 0.4) * gone, Math.max(0.05, 1 - k * 0.82 + wob) * gone, (1 + k * 0.4) * gone); y = 0; for (let l = 1; l <= 3; l++) { rot(P['legL' + l], 0, 0, 0.7 * k); rot(P['legR' + l], 0, 0, -0.7 * k); } }
        else { // knocked onto its back, shell open, legs paddling
          const k = Math.min(1, g.t / 0.26); y = Math.max(0, Math.sin(Math.min(1, g.t / 0.34) * Math.PI)) * 1.5 + k * 0.75; x += g.side * g.t * 3.4; z -= g.t * 5; o.rotation.set(0, g.t * 7 * g.side, k * Math.PI * g.side); o.scale.setScalar(g.sx * gone);
          rot(P.wingL, 0, 0, 0.7 * k); rot(P.wingR, 0, 0, -0.7 * k); for (let l = 1; l <= 3; l++) { const w = Math.sin(time * 40 + l * 2) * 0.5; rot(P['legL' + l], w, 0, 0.3); rot(P['legR' + l], -w, 0, -0.3); }
        }
      } else if (g.kind === 'spitter') { // lets go of its air and whistles off like a balloon
        const k = 1 - u; x += g.side * Math.sin(g.t * 17) * 1.5 * u; y += g.t * 5 + Math.sin(g.t * 23) * 0.5; z -= g.t * 6; o.rotation.set(-1.2 * u, g.t * 14 * g.side, Math.sin(g.t * 21) * 1.1); o.scale.set(g.sx * k * (1 + Math.sin(g.t * 50) * 0.12), g.sx * k, g.sx * k * (1 + u * 0.7));
        if (P.snout) P.snout.scale.setScalar(1 + u * 1.2); rot(P.wingL, 0, 0, 1); rot(P.wingR, 0, 0, -1);
      } else { // the colossus topples backwards and comes apart at the joints
        const k = u * u, fall = Math.min(1, u * 1.5) ** 2; o.rotation.set(-1.45 * fall, 0, g.side * 0.12 * fall); y += Math.sin(Math.min(1, u * 1.5) * Math.PI) * 0.5; z -= g.t * 3; x += u < 0.25 ? Math.sin(time * 100) * 0.12 : 0; o.scale.setScalar(g.sx * gone);
        const off = (n: string, dx: number, dy: number, r: number) => { const p = P[n]; if (!p) return; p.position.set(B[n].x + dx * k * 3.2, B[n].y + dy * (u - k) * 5, B[n].z + k); p.rotation.set(r * u * 5, 0, r * u * 3); };
        off('armL', 1, 1, 1); off('armR', -1, 1, -1); off('head', g.side * 0.4, 2, 0.6); off('legL', 0.4, 0.2, 0.15); off('legR', -0.4, 0.2, -0.15);
      }
      o.position.set(x, y, z); this.ground(g.v, x, z, y); if (g.v.shadow && gone < 1) g.v.shadow.scale.multiplyScalar(gone);
    }
  }
  update(sim: Sim, dt: number, time: number) {
    acidTime(time); const stamp = ++this.frame; let n = 0, bi = 0, bossShot = 9; const boss = sim.boss, fight = boss?.state === 'fight'; const beatPulse = Math.pow(1 - (sim.world % 1), 3);
    for (const e of sim.entities) {
      if (e.state === 'dead') { const v = this.live.get(e.id); if (v && DEATH[e.kind] && e.deadBy !== 'got') this.die(e, v); continue; } const rel = e.d - sim.dist; if (rel > 118) continue;
      if (e.kind === 'orb') {
        if (n >= 160) continue; const ph = time * 3.2 + e.beat * 0.9; this.q.setFromEuler(this.e.set(0, ph, 0));
        const sc = 1.18 + beatPulse * 0.14; this.m.compose(this.p.set(e.x, e.y + Math.sin(time * 4 + e.beat * 2) * 0.05, -e.d), this.q, this.s.setScalar(sc)); for (const i of this.orbs) i.setMatrixAt(n, this.m);
        this.m.makeTranslation(e.x, 0.03, -e.d); this.orbGlow.setMatrixAt(n, this.m); n++; continue;
      }
      if (e.kind === 'shot' && !e.fired) { if (e.src === 'boss') bossShot = Math.min(bossShot, e.beat - 2.6 - sim.world); continue; }
      if (e.kind === 'shot' && e.src === 'boss' && !this.live.has(e.id)) this.fire = 1;
      const v = this.get(e, sim); v.stamp = stamp; const o = v.o, P = v.parts; o.position.set(e.x, e.y, -e.d);
      if (e.kind === 'acid') boil(P, time, e.beat + e.lane);
      else if (e.kind === 'maw') { // breathes from afar, then gapes and snaps as he comes under
        const ph = time * 2.6 + e.beat + e.lane * 1.7, near = THREE.MathUtils.clamp(1 - (rel - 3) / 16, 0, 1), snap = Math.max(0, Math.sin(time * 13 + e.lane * 2)) ** 3 * near;
        if (P.jaw) { P.jaw.position.y = v.base.jaw.y + 0.06 + near * 0.08 - snap * 0.06; P.jaw.rotation.x = Math.sin(ph) * 0.05 - 0.04 - near * 0.14 + snap * 0.16; }
        rot(P.tendL, Math.sin(ph * 1.7) * 0.2, 0, Math.sin(ph * 1.3) * 0.22); rot(P.tendR, Math.sin(ph * 1.5 + 2) * 0.2, 0, Math.sin(ph * 1.2 + 1) * 0.22);
      }
      if (e.kind === 'beetle' || e.kind === 'spitter') {
        const ph = time * 11 + e.beat * 2, hop = Math.abs(Math.sin(sim.world * Math.PI + (e.kind === 'spitter' ? 1 : 0)));
        if (e.state === 'fly') { o.rotation.set(-e.t * 19, Math.sin(e.id) * e.t * 6, e.t * 5); o.scale.setScalar(Math.max(0.9, 1.35 - e.t * 2)); if (P.wingL) P.wingL.rotation.y = -0.9; if (P.wingR) P.wingR.rotation.y = 0.9; o.position.y += 0.4; }
        else if (e.kind === 'beetle') {
          // scuttle: tripod gait, body rolling over the planted legs, horns down for the charge when he is close
          const near = rel < 16 && e.lane === sim.lane ? 1 : 0, g = time * 21 + e.beat * 2;
          o.position.y = hop * 0.1; o.scale.set(1 + (1 - hop) * 0.06, 1 - (1 - hop) * 0.08, 1); o.rotation.y = Math.sin(ph * 0.3) * 0.08; o.position.x += Math.sin(g * 0.5) * 0.035;
          rot(P.head, -0.16 - near * 0.1 + Math.sin(g) * 0.03, Math.sin(ph * 0.45) * 0.1 * (1 - near), 0); rot(P.body, -near * 0.06, Math.sin(g * 0.5) * 0.05, Math.sin(g * 0.5) * 0.06);
          for (let l = 1; l <= 3; l++) { const w = Math.sin(g + l * Math.PI), lift = Math.max(0, Math.cos(g + l * Math.PI)); rot(P['legL' + l], 0, w * 0.34, lift * 0.3); rot(P['legR' + l], 0, w * 0.34, -Math.max(0, -Math.cos(g + l * Math.PI)) * 0.3); }
          const buzz = near * (0.32 + Math.sin(time * 45) * 0.1); rot(P.wingL, 0, 0, buzz); rot(P.wingR, 0, 0, -buzz);
        } else {
          const until = e.beat - 2.6 - sim.world, charge = until > 0 && until < 1.2 ? 1 - until / 1.2 : 0, kick = until < 0 && until > -0.4 ? 1 + until / 0.4 : 0;
          o.position.y = 1.35 + Math.sin(time * 3 + e.id) * 0.14; o.scale.setScalar(1.1); o.rotation.x = kick * -0.5; if (P.snout) P.snout.scale.setScalar(1 + charge * 0.4 + kick * 0.3);
          const f = Math.sin(time * 60) * 0.5; if (P.wingL) P.wingL.rotation.z = 0.3 + f; if (P.wingR) P.wingR.rotation.z = -0.3 - f;
          if (sim.world > e.beat + 1.2) o.position.y += (sim.world - e.beat - 1.2) * 6;
        }
      } else if (e.kind === 'brute') {
        // one stomp per beat: slow lift, quick drop, then the weight arrives and squashes him
        const ph = sim.world * Math.PI, step = Math.sin(ph), fr = sim.world % 1, near = rel < 26 ? 1 : 0, b = Math.min(1, e.burn / T.ultraBurn), up = Math.sin(Math.min(1, fr * 1.25) * Math.PI) ** 0.8 || 0, thud = Math.exp(-fr * 9);
        o.position.y = up * 0.2; o.position.x += b ? Math.sin(time * 90) * 0.12 : 0; const sc = 1.12 * (1 + b * 0.12); o.scale.set(sc * (1 + thud * 0.06), sc * (1 - thud * 0.09), sc * (1 + thud * 0.06));
        rot(P.body, thud * 0.1 - b * 0.25, -step * 0.09, step * 0.11); rot(P.head, thud * 0.16 - b * 0.3, step * 0.08, -step * 0.09);
        rot(P.armL, -near * 0.5 + step * 0.22 + thud * 0.14, 0, thud * 0.07); rot(P.armR, -near * 0.5 - step * 0.22 + thud * 0.14, 0, -thud * 0.07); rot(P.legL, -Math.max(0, step) * 0.55, 0, 0); rot(P.legR, -Math.max(0, -step) * 0.55, 0, 0);
      } else if (e.kind === 'shot') {
        const r = P.ring!; r.rotation.set(Math.sin(time * 7) * 0.5, time * 9, 0); o.rotation.y = e.state === 'reflect' ? Math.PI : 0;
        // she fires from the mouth, far above where the simulation starts the shot: ease the picture onto the true path well before it matters
        if (e.src === 'boss' && e.state === 'idle' && boss) { const f = THREE.MathUtils.clamp(rel / Math.max(1, boss.rel), 0, 1); o.position.y += Math.max(0, this.muzzle.y - 3.4) * f ** 3; }
        else if (e.state === 'reflect' && fight) o.position.y += (QUEEN_Y - 2.4) * THREE.MathUtils.clamp(rel / boss!.rel, 0, 1) ** 2;
        if (e.state === 'idle' && bi < this.beams.length) { const b = this.beams[bi++], eta = (e.beat - sim.world) / 2.6; b.visible = true; b.position.set(e.lane * LANE_W, 0.05, 1); b.scale.set(1, 1, Math.max(2, rel + 1)); b.material.opacity = (0.3 + 0.3 * (1 - eta)) * (0.75 + 0.25 * Math.sin(time * 26)); }
        this.ground(v, o.position.x, o.position.z, o.position.y - 0.6);
      } else if (e.kind === 'battery') { o.rotation.y = time * 2.4; o.position.y += Math.sin(time * 4) * 0.12; P.ring!.rotation.x = time * 2; o.scale.setScalar(1.15 + beatPulse * 0.15); }
      if (e.state === 'fly' && fight) o.position.y += (QUEEN_Y - 1.2) * THREE.MathUtils.clamp(rel / boss!.rel, 0, 1) ** 2; // a bowled bug climbs to hit her
      if (e.kind !== 'shot') this.ground(v, o.position.x, o.position.z, o.position.y);
    }
    for (; bi < this.beams.length; bi++) this.beams[bi].visible = false;
    for (const i of this.orbs) { i.count = n; i.instanceMatrix.needsUpdate = true; } this.orbGlow.count = n; this.orbGlow.instanceMatrix.needsUpdate = true;
    for (const [id, v] of this.live) if (v.stamp !== stamp) { this.retire(v); this.live.delete(id); }
    this.playGhosts(dt, time);

    // timing ring: closes on the next thing you can punch or parry, white-hot exactly when to act
    const t = sim.phase === 'run' ? sim.threat(sim.lane, 34) : null; const brute = t?.e.kind === 'brute' && sim.ultraReady; const ok = !!t && !sim.ultraOn && (brute || t.e.kind === 'beetle' || t.e.kind === 'shot' || t.e.kind === 'spitter');
    this.target.visible = ok && t.rel > 1.4;
    if (ok) {
      const goal = (brute ? 9 : t.e.kind === 'shot' ? 2.2 : T.strikeReach) + sim.assist * sim.speed, // body control: call the move earlier
         f = THREE.MathUtils.clamp((t.rel - goal) / (24 - goal), 0, 1), hot = f <= 0.02;
      this.target.position.set(t.e.x, t.e.kind === 'beetle' ? 0.85 : brute ? 1.45 : t.e.kind === 'shot' ? t.e.y : 1.4, -(t.e.d - sim.dist) + (brute ? 1.5 : 0.95)); this.target.scale.setScalar((brute ? 1.35 : 1.0) + f * 2.1 + (hot ? 0.12 : 0));
      this.target.material.color.set(brute ? '#ffd23f' : t.e.kind === 'shot' ? '#46dcff' : '#ff5fb0').lerp(WHITE, hot ? 1 : 0).multiplyScalar(hot ? 1.7 : 1.1); this.target.material.opacity = (1 - f) * 0.9;
    }
    this.updateQueen(sim, dt, time, bossShot);
  }
  private updateQueen(sim: Sim, dt: number, time: number, nextShot: number) {
    const b = sim.boss, q = this.queen, Q = this.qp; q.visible = !!b && !(b.state === 'dying' && b.t > 1.7); this.fire = Math.max(0, this.fire - dt / 0.45);
    if (!b || !q.visible) { this.wound = this.fire = 0; return; }
    const ease = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-k * dt)), ramp = (x: number, a: number, c: number) => THREE.MathUtils.smoothstep(x, a, c);
    const dying = b.state === 'dying', d = dying ? b.t : 0, h = Math.max(0, 1 - b.hitT / 0.45), kick = h * h, hurt = !dying && b.hp <= b.max / 2;
    this.wound = ease(this.wound, hurt || dying ? 1 : 0, 3); const w = this.wound;
    // a limp spasm every now and then once she is losing
    const spasm = w * Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 5.1) - 0.45) * 1.8, tw = spasm * Math.sin(time * 47);
    const breath = Math.sin(time * (1.5 + w * 1.3)), entry = b.state === 'in' ? 1 : 0, ch = nextShot < 1.4 && !dying ? 1 - Math.max(0, nextShot) / 1.4 : 0, open = ch * ch * (3 - 2 * ch), snap = this.fire;
    // death: thrown back and convulsing, then the light inside takes over and she collapses into it
    const throe = dying ? ramp(d, 0, 0.18) : 0, burn = ramp(d, 0.35, 1.25), implode = ramp(d, 1.2, 1.68), shake = throe * (1 - implode) * 0.28 + kick * 0.3;
    q.position.set(b.x + Math.sin(time * 70) * shake, QUEEN_Y + breath * 0.22 + Math.sin(time * 0.83) * 0.12 + kick * 0.45 - w * 0.12 * (1 - throe) + throe * 0.9 + burn * 0.8 + Math.cos(time * 83) * shake * 0.6, -b.rel - kick * 2.6 + snap * 0.7 - throe * 1.2);
    q.rotation.set(0.04 - kick * 0.3 - throe * 0.35 + snap * 0.07 + implode * 0.5, tw * 0.06 + implode * 3.5, -b.x * 0.045 + Math.sin(time * 1.1) * 0.025 + tw * 0.05 + w * 0.035 + Math.sin(d * 9) * throe * 0.12);
    q.scale.setScalar(Math.max(0.01, QUEEN_S * (1 + kick * 0.05 + burn * 0.08) * (1 - implode)));
    const bs = 1 + breath * 0.018; Q.body?.scale.set(bs, 1 + breath * 0.012, bs * 1.01);
    // mantle: slow sweep, spread wide on the way in, drawn up while charging, blown open by a hit
    const lift = 0.05 + breath * 0.07 + open * 0.16 - snap * 0.2 + kick * 0.32 + entry * 0.2 + throe * 0.35 - burn * 0.75, sweep = -0.1 + Math.sin(time * 1.5 - 0.8) * 0.05 + snap * 0.22 - kick * 0.3;
    rot(Q.wingL, 0, -sweep, lift - w * 0.16 + tw * 0.2); rot(Q.wingR, 0, sweep, -lift);
    // claws: idle menace, pulled wide with talons spread as the shot builds, then snapped forward
    const cy = open * 0.34 - snap * 0.3 + kick * 0.3 + throe * 0.5 - burn * 0.6, cx = -open * 0.3 - snap * 0.22 - kick * 0.35 - throe * 0.7 + burn * 1.1, i1 = Math.sin(time * 1.3) * 0.08, i2 = Math.sin(time * 1.3 + 1.9) * 0.08;
    rot(Q.clawL, cx + i1 + tw * 0.15, cy + i2 * 0.6, i1 * 0.6); rot(Q.clawR, cx + i2 + w * 0.12, -cy - i1 * 0.6, -i2 * 0.6);
    const spread = open * 0.75 - snap * 0.55 + kick * 0.5 + throe * 0.8 + entry * 0.5, flex = Math.sin(time * 2.1) * 0.09;
    rot(Q.fingL, -spread + flex, 0, 0); rot(Q.fingR, -spread - flex + tw * 0.4, 0, 0); rot(Q.thumbL, spread * 0.8 + flex, 0, 0); rot(Q.thumbR, spread * 0.8 - flex, 0, 0);
    rot(Q.jaw, 0.04 + open * 0.42 + snap * 0.3 + entry * 0.55 + kick * 0.45 + throe * 0.6, 0, 0); rot(Q.head, 0.1 - open * 0.16 + snap * 0.22 - kick * 0.32 - throe * 0.45 + breath * 0.025, Math.sin(time * 0.9) * 0.05 + tw * 0.14, -Math.sin(time * 1.1) * 0.03 + w * 0.07 + tw * 0.08);
    rot(Q.hornR, 0, 0, -w * 0.22 + tw * 0.03); rot(Q.abdomen, Math.sin(time * 1.5 - 1) * 0.07 + kick * 0.25 - throe * 0.3, 0, tw * 0.1);
    // light: white flash on a hit, eyes and talons brighten with the charge, the broken horn gutters out
    const flash = (b.hitT < 0.13 && !dying ? 1 : 0) + (dying ? burn * 1.4 + (d < 0.35 && Math.sin(d * 70) > 0.3 ? 0.8 : 0) : 0); this.heat.value = 0.24 + open * 0.3 + snap * 0.25 + breath * 0.05 + burn * 2;
    const gutter = 1 - w * (0.93 - 0.35 * Math.max(0, Math.sin(time * 31) * Math.sin(time * 7) - 0.5));
    for (const x of this.qMats) {
      if (flash > 0) { x.m.emissive.copy(x.c).lerp(WHITE, dying ? 0.45 : 0.85); x.m.emissiveIntensity = Math.max(x.e * 0.8, 0.42 * flash); }
      else { x.m.emissive.copy(x.c); x.m.emissiveIntensity = x.e * (1 + open * 0.8 + snap * 0.4) * (x.horn ? gutter : 1 - spasm * 0.3); }
      if (x.horn) x.m.color.copy(x.base).multiplyScalar(1 - w * (x.m.name === 'bioGlow' ? 0.88 : 0.66));
    }
    q.updateMatrixWorld(true); Q.muzzle?.getWorldPosition(this.muzzle);
  }
}
