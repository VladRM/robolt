import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import type { ThemeId } from '../game/level.ts';
import type { Entity, Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { meshesOf, type Assets } from './assets.ts';
import { acidTime, boil, BUBBLES, makeAcid } from './acid.ts';
import { Hornet } from './hornet.ts';
import { limbs, type Limb } from './limb.ts';
import { AirLane, airborne, airTime, CargoMarks, makeCargo, makeLift } from './port.ts';
import { contactShadow, patch, rim, softBlob } from './materials.ts';

type Parts = Record<string, THREE.Object3D | undefined>;
interface View { o: THREE.Object3D; key: string; parts: Parts; base: Record<string, THREE.Vector3>; shadow: THREE.Object3D | null; stamp: number; legs: Limb[] }
/** Something that has left the simulation but still has a last act to play. */
interface Ghost { v: View; kind: string; by: string; t: number; len: number; x: number; y: number; z: number; side: number; sx: number }
const add = (c: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const PARTS = ['body', 'head', 'snout', 'wingL', 'wingR', 'ring', 'tail', 'legL1', 'legL2', 'legL3', 'legR1', 'legR2', 'legR3', 'legL', 'legR', 'armL', 'armR', 'jaw', 'tendL', 'tendR', 'abd', 'antL', 'antR', 'thighL', 'thighR', 'shinL', 'shinR', 'silk1', 'silk2', 'silk3', 'silk4', 'lining', 'thread', 'bot', 'fan_blades', 'air', 'cable', ...BUBBLES];
const QUEEN = ['body', 'head', 'jaw', 'wingL', 'wingR', 'clawL', 'clawR', 'abdomen', 'muzzle', 'hornL', 'hornR', 'fingL', 'fingR', 'thumbL', 'thumbR'];
const WHITE = new THREE.Color('#ffffff'), FLASH = new THREE.Color('#ffc4ee'), PINK_RIM = '#FF5FC0', TEAL_RIM = '#35E6E0', MOON_RIM = '#B9A6F0', PORT_RIM = '#F0C4B4', /** Keeps plum from turning blue in moonlight. */ WARM = new THREE.Color(1.3, 1.0, 0.74), QUEEN_Y = 7, QUEEN_S = 1.3, WEAVER_Y = 6.3;
/** contact patch [width, depth, opacity] */
const CONTACT: Record<string, [number, number, number]> = { maw: [2.8, 1.2, 0.5], pillar: [3.0, 2.6, 0.72], hive_wall: [3.2, 2.2, 0.72], beetle: [2.5, 2.0, 0.7], spitter: [1.5, 1.3, 0.42], brute: [2.9, 2.2, 0.75], shot: [1.3, 1.3, 0.4], hopper: [2.0, 1.8, 0.6], cocoon: [1.5, 1.3, 0.4], web_pillar: [3.0, 2.6, 0.72], web_wall: [3.2, 2.2, 0.72], crate_stack: [3.0, 2.5, 0.72], cargo: [3.0, 2.5, 0.75], wasp: [1.7, 1.5, 0.6], lift: [2.9, 2.9, 0.6] };
const DEATH: Record<string, number> = { beetle: 0.6, spitter: 0.65, brute: 0.85, hopper: 0.6, cocoon: 1.0, wasp: 0.65, lift: 0.9 };
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
const materialsOf = (o: THREE.Object3D) => { const r = new Set<THREE.Material>(); o.traverse((m: any) => { if (m.isMesh) for (const x of [m.material].flat()) r.add(x); }); return r; };

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), QI = new THREE.Quaternion();

/** Draws the simulation's entities. Reads state, never writes it. */
export class Actors {
  private live = new Map<number, View>(); private ghosts: Ghost[] = []; private spare: Ghost[] = []; private frame = 0; private pool: Record<string, View[]> = {}; private src: Record<string, THREE.Object3D> = {}; private patches: Record<string, THREE.Mesh> = {};
  private orbs: THREE.InstancedMesh[] = []; private orbGlow: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private target: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private beams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  /** Holds whichever boss this level has. */ queen = new THREE.Group(); /** Where the boss's face is drawn right now: effects belong here. */ readonly bossAt = new THREE.Vector3(0, QUEEN_Y, -T.bossRel); private bossY = QUEEN_Y;
  private marks: { o: THREE.Group; ring: THREE.MeshBasicMaterial; fill: THREE.MeshBasicMaterial }[] = []; private mi = 0; private lane!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private laneK = 0;
  private hornet: Hornet; private air: AirLane; private cargoMarks: CargoMarks;
  private theme: ThemeId = 'city'; private life: { m: THREE.MeshStandardMaterial; e: number }[] = [];
  private wv: THREE.Object3D; private wp: Record<string, THREE.Object3D | undefined> = {}; private wb: Record<string, THREE.Vector3> = {}; private wl: Limb[] = []; private wMats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number }[] = [];
  /** The Weaver as drawn: distance, height, sideways speed and how much each of her moods shows. */ private w = { t: 0, on: false, rel: 0, y: 0, x: 0, vx: 0, hit: 0, up: 0, dive: 0 };
  private qm: THREE.Object3D; private qp: Record<string, THREE.Object3D | undefined> = {}; private qMats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number; horn: boolean; base: THREE.Color }[] = []; private heat = { value: 0.3 }; private fire = 0; private wound = 0; muzzle = new THREE.Vector3();
  constructor(private scene: THREE.Scene, private track: THREE.Object3D, a: Assets) {
    for (const k of ['hive_wall', 'web_wall', 'web_pillar', 'crate_stack']) { const o = a.props.get(k); if (o) this.src[k] = o; }
    for (let i = 0; i < 4; i++) this.src['acid' + i] = makeAcid(i);
    for (const k of ['maw', 'pillar']) this.src[k] = a.props.get(k) ?? this.standIn(k);
    this.src.beetle = a.beetle; this.src.spitter = a.spitter; this.src.brute = a.brute; this.src.hopper = a.hopper; this.src.cocoon = a.cocoon; this.src.wasp = a.wasp; this.src.lift = makeLift(a.props.get('fan')); this.src.cargo = makeCargo(a.props.get('cargo') ?? this.standIn('pillar')); this.src.shot = this.makeShot(); this.src.battery = this.makeBattery();
    // each creature's GLB owns its materials, so the edge light is set once here and shared by every copy
    for (const k of ['beetle', 'spitter', 'brute']) for (const m of materialsOf(this.src[k])) if (!/eye|core|shot|bioGlow|wing|ink/.test(m.name)) rim(m, PINK_RIM, k === 'brute' ? 0.9 : 0.75, 2.5);
    for (const m of materialsOf(a.hopper) as Set<THREE.MeshStandardMaterial>) { if (m.name === 'hide') { rim(m, MOON_RIM, 0.8, 2.4); m.color.copy(WARM); } if (m.name === 'eye') m.emissiveIntensity *= 0.8; }
    for (const m of materialsOf(a.wasp) as Set<THREE.MeshStandardMaterial>) { if (m.name === 'hide') rim(m, PORT_RIM, 0.5, 2.6); if (m.name === 'eye') m.emissiveIntensity *= 0.7; airborne(m); }
    a.wasp.traverse(o => { o.castShadow = false; }); // the patch on the road says where it is; a full shadow far below would only cost
    for (const m of materialsOf(a.cocoon) as Set<THREE.MeshStandardMaterial>) { if (m.name === 'silk') { rim(m, MOON_RIM, 0.35, 2.6); m.emissive.set('#8E84B0'); m.emissiveIntensity = 0.3; } /* lifts the shaded side, or it drowns in the night */ if (m.name === 'teal' || m.name === 'lining') this.life.push({ m, e: m.emissiveIntensity }); }
    for (const [k, [w, d, o]] of Object.entries(CONTACT)) this.patches[k] = contactShadow(w, d, o);
    const orb = a.props.get('orb'); this.orbs = orb ? meshesOf(orb).map(m => { const i = new THREE.InstancedMesh(m.geometry, m.material, 160); i.frustumCulled = false; i.castShadow = true; track.add(i); return i; }) : [];
    this.orbGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), add('#ffb52e', 0.38), 160); (this.orbGlow.material as THREE.MeshBasicMaterial).map = softBlob(); this.orbGlow.frustumCulled = false; track.add(this.orbGlow);
    this.target = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), add('#ffffff')); this.target.renderOrder = 5; this.target.visible = false; scene.add(this.target);
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: '#16b4f0', transparent: true, depthWrite: false })); b.frustumCulled = false; b.visible = false; scene.add(b); this.beams.push(b); }
    // where a leap will land: a soft ring on the road; the lunge gets the whole lane
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2), add('#ff4fb8', 0.9)), fill = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), add('#ff3dc8', 0.5));
      (fill.material as THREE.MeshBasicMaterial).map = softBlob(); o.add(ring, fill); o.position.y = 0.04; o.visible = false; ring.renderOrder = fill.renderOrder = 2; scene.add(o); this.marks.push({ o, ring: ring.material as THREE.MeshBasicMaterial, fill: fill.material as THREE.MeshBasicMaterial });
    }
    this.lane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: '#b8388a', transparent: true, depthWrite: false })); this.lane.frustumCulled = false; this.lane.visible = false; scene.add(this.lane);
    this.queen.visible = false; scene.add(this.queen); this.qm = a.queen; this.wv = a.weaver; this.queen.add(this.qm, this.wv); this.hornet = new Hornet(a.hornet); this.queen.add(a.hornet); this.air = new AirLane(scene); this.cargoMarks = new CargoMarks(this.track);
    this.wv.traverse(o => { this.wp[o.name] = o; this.wb[o.name] = o.position.clone(); }); this.wl = limbs(this.wv, ['1', '2', '3', '4'], 'leg');
    for (const m of materialsOf(this.wv) as Set<THREE.MeshStandardMaterial>) { if (m.name === 'hide' || m.name === 'gold') rim(m, MOON_RIM, 0.9, 2.6); if (m.name === 'hide') m.color.copy(WARM); if (m.name === 'eye') m.emissiveIntensity *= 0.62; if (m.emissive) this.wMats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity }); }
    for (const k of QUEEN) this.qp[k] = this.qm.getObjectByName(k);
    // the right crown horn gets its own copies, so it alone can go dark
    const horn = new Map<THREE.Material, THREE.Material>(); this.qp.hornR?.traverse((o: any) => { if (o.isMesh) o.material = horn.get(o.material) ?? horn.set(o.material, o.material.clone()).get(o.material); });
    const dark = new Set(horn.values());
    for (const m of materialsOf(this.qm) as Set<THREE.MeshStandardMaterial>) {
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
    const o = this.src[key].clone(true), v: View = { o, key, parts: {}, base: {}, shadow: null, stamp: 0, legs: key === 'hopper' ? limbs(o, [''], 'thigh') : [] };
    for (const n of PARTS) { const c = o.getObjectByName(n); if (c) { v.parts[n] = c; v.base[n] = c.position.clone(); } }
    this.track.add(o); const p = this.patches[key]; if (p) { v.shadow = p.clone(); this.track.add(v.shadow); } return v;
  }
  /** Obstacle looks that belong to a level's scenery. */
  skin(theme: ThemeId) { this.theme = theme; }
  private wall(closed: boolean) { const k = this.theme === 'ruins' ? (closed ? 'web_wall' : 'web_pillar') : ''; if (this.theme === 'port' && !closed && this.src.crate_stack) return 'crate_stack'; return k && this.src[k] ? k : closed && this.src.hive_wall ? 'hive_wall' : 'pillar'; }
  private get(e: Entity, sim: Sim): View {
    let v = this.live.get(e.id); if (v) return v;
    const key = e.kind === 'pillar' ? this.wall(sim.level.closed.has(e.beat)) : e.kind === 'acid' ? 'acid' + (this.wet(sim, e, -1) + this.wet(sim, e, 1) * 2) : e.kind;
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
  /** The small shadow of something that belongs in the air: never vanishes, or its place over the road would be a guess. */
  private under(v: View, x: number, z: number, h: number) { if (!v.shadow) return; v.shadow.position.set(x, 0.02, z); v.shadow.scale.setScalar(clamp(1 - h * 0.09, 0.4, 1)); }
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
      } else if (g.kind === 'cocoon') { this.free(g, u); continue; }
      else if (g.kind === 'lift') { // stays on the road behind him; the gust that took him swells and dies
        rot(P.fan_blades, 0, time * 26, 0); const k = Math.exp(-g.t * 5); P.air?.scale.set(1 + (1 - k) * 0.35, Math.max(0.01, 1.15 - u * 1.1), 1 + (1 - k) * 0.35); continue;
      } else if (g.kind === 'wasp') { // drops out of the sky, spinning
        const k = Math.min(1, g.t / 0.2); y += g.t * 3 - g.t * g.t * 18; x += g.side * g.t * (g.by === 'hurt' ? 9 : 3.2); z -= g.t * (g.by === 'hurt' ? 13 : 6); o.rotation.set(-g.t * 9, g.t * 5 * g.side, k * 1.6 * g.side); o.scale.setScalar(g.sx * gone); o.position.set(x, y, z); this.spin(o, 0.95); x = o.position.x; y = o.position.y; z = o.position.z;
        rot(P.wingL, 0, 0.9, 0.5); rot(P.wingR, 0, -0.9, -0.5);
      }
      else if (g.kind === 'hopper') {
        if (g.by === 'stomp') { const k = Math.min(1, g.t / 0.07), wob = Math.exp(-g.t * 9) * Math.sin(g.t * 60) * 0.12; y = 0; o.rotation.set(0, 0, 0); o.scale.set((1 + k * 0.35) * gone, Math.max(0.06, 1 - k * 0.8 + wob) * gone, (1 + k * 0.35) * gone); this.crouch(g.v, k * 0.55, 1 + k * 0.5); rot(P.antL, 0, 0, -0.9 * k); rot(P.antR, 0, 0, 0.9 * k); }
        else { // cartwheels away, all legs
          const k = Math.min(1, g.t / 0.26); y += Math.sin(Math.min(1, g.t / 0.4) * Math.PI) * 1.3 - Math.max(0, g.t - 0.4) * 3; x += g.side * g.t * 3.6; z -= g.t * 5; o.rotation.set(-g.t * 11, g.t * 3 * g.side, k * 1.2 * g.side); o.scale.setScalar(g.sx * gone); this.flail(g.v, time); o.position.set(x, y, z); this.spin(o, 1.1); x = o.position.x; y = Math.max(0, o.position.y); z = o.position.z;
        }
      } else if (g.kind === 'spitter') { // lets go of its air and whistles off like a balloon
        const k = 1 - u; x += g.side * Math.sin(g.t * 17) * 1.5 * u; y += g.t * 5 + Math.sin(g.t * 23) * 0.5; z -= g.t * 6; o.rotation.set(-1.2 * u, g.t * 14 * g.side, Math.sin(g.t * 21) * 1.1); o.scale.set(g.sx * k * (1 + Math.sin(g.t * 50) * 0.12), g.sx * k, g.sx * k * (1 + u * 0.7));
        if (P.snout) P.snout.scale.setScalar(1 + u * 1.2); rot(P.wingL, 0, 0, 1); rot(P.wingR, 0, 0, -1);
      } else { // the colossus topples backwards and comes apart at the joints
        const k = u * u, fall = Math.min(1, u * 1.5) ** 2; o.rotation.set(-1.45 * fall, 0, g.side * 0.12 * fall); y += Math.sin(Math.min(1, u * 1.5) * Math.PI) * 0.5; z -= g.t * 3; x += u < 0.25 ? Math.sin(time * 100) * 0.12 : 0; o.scale.setScalar(g.sx * gone);
        const off = (n: string, dx: number, dy: number, r: number) => { const p = P[n]; if (!p) return; p.position.set(B[n].x + dx * k * 3.2, B[n].y + dy * (u - k) * 5, B[n].z + k); p.rotation.set(r * u * 5, 0, r * u * 3); };
        off('armL', 1, 1, 1); off('armR', -1, 1, -1); off('head', g.side * 0.4, 2, 0.6); off('legL', 0.4, 0.2, 0.15); off('legR', -0.4, 0.2, -0.15);
      }
      o.position.set(x, y, z); if (g.kind === 'wasp') this.under(g.v, x, z, y); else this.ground(g.v, x, z, y); if (g.v.shadow && gone < 1) g.v.shadow.scale.multiplyScalar(gone);
    }
  }
  /** Rotates about a point `h` above the feet instead of about the feet. */
  private spin(o: THREE.Object3D, h: number) { A.set(0, h, 0).applyQuaternion(o.quaternion); o.position.x -= A.x; o.position.y += h - A.y; o.position.z -= A.z; }
  /** Hopper: lowers the body by `d` over feet that stay where they are; `wide` spreads them. */
  private crouch(v: View, d: number, wide = 1, tuck = 0) {
    const b = v.parts.body; if (!b) return; b.position.y = v.base.body.y - d;
    v.legs.forEach((l, i) => { A.copy(l.rest); A.x *= wide; A.y += d; if (tuck) A.lerp(D.set(i ? -0.5 : 0.5, -0.75, -1.75), tuck); QI.copy(b.quaternion).invert(); l.reach(A.applyQuaternion(QI)); });
  }
  private flail(v: View, time: number) { v.legs.forEach((l, i) => l.reach(A.set((i ? -1 : 1) * (1 + Math.sin(time * 31 + i * 2) * 0.35), -0.3 + Math.sin(time * 37 + i * 3) * 0.8, -0.7 + Math.cos(time * 33 + i * 2) * 0.7))); rot(v.parts.armL, Math.sin(time * 41) * 0.8, 0, 0.6); rot(v.parts.armR, Math.cos(time * 39) * 0.8, 0, -0.6); }
  private hopper(e: Entity, v: View, sim: Sim, rel: number, time: number) {
    const P = v.parts, o = v.o, ph = time * 2.1 + e.beat * 1.7;
    if (e.state === 'fly') { o.rotation.set(-e.t * 17, Math.sin(e.id) * e.t * 6, e.t * 4); o.scale.setScalar(Math.max(0.9, 1.3 - e.t * 2)); this.flail(v, time); this.spin(o, 1.1); return; }
    const until = e.beat - T.hopLead - sim.world, dir = Math.sign(e.lane - e.from), landed = sim.world - (e.beat - T.hopLead + T.hopTime);
    if (!e.hop) { // sits low and fidgets, then turns to the lane it wants and loads its legs
      const pre = smooth(1 - until / 0.75, 0, 1), load = pre * pre, tick = Math.max(0, Math.sin(ph * 2.7) * Math.sin(ph * 0.9) - 0.55) * 2, shiver = load * Math.sin(time * 55) * 0.02;
      rot(P.body, load * 0.12, 0, 0); this.crouch(v, 0.26 + Math.sin(ph) * 0.03 + load * 0.34, 1 + load * 0.12); o.rotation.y = dir * load * 0.55; o.position.x += shiver - dir * load * 0.14; o.scale.set(1 + load * 0.1, 1 - load * 0.12, 1 + load * 0.1);
      rot(P.head, -0.1 - load * 0.25, tick * 0.35 * (1 - pre) + dir * pre * 0.35, Math.sin(ph * 1.3) * 0.06); rot(P.abd, 0.12 - load * 0.5 + Math.sin(ph * 1.6) * 0.06, 0, 0);
      rot(P.antL, -tick * 0.3 + load * 0.5, 0, Math.sin(ph * 3.1) * 0.12); rot(P.antR, load * 0.5 - tick * 0.2, 0, Math.sin(ph * 2.7 + 1) * 0.12); rot(P.armL, load * 0.35, 0, tick * 0.2); rot(P.armR, load * 0.35, 0, -tick * 0.2);
      if (until < 0.9) this.mark(e.lane * LANE_W, -rel, pre, 1.5 - pre * 0.4);
    } else if (e.hop < 1) { // long and thin in the air, legs trailing
      const k = Math.sin(e.hop * Math.PI), rise = Math.cos(e.hop * Math.PI); o.scale.set(1 - k * 0.1, 1 + k * 0.16, 1 + k * 0.06); o.rotation.set(-0.25 * rise, dir * 0.45 * (1 - e.hop), -dir * 0.42 * rise);
      rot(P.body, -0.2 * rise, 0, 0); this.crouch(v, -0.05, 1, Math.min(1, e.hop * 5) * (1 - smooth(e.hop, 0.72, 1))); rot(P.head, 0.15 * rise, 0, 0); rot(P.abd, 0.35 * rise, 0, 0); rot(P.armL, -1.5 * k, 0, 0.5 * k); rot(P.armR, -1.5 * k, 0, -0.5 * k); rot(P.antL, -0.8 * k, 0, 0); rot(P.antR, -0.8 * k, 0, 0);
      this.mark(e.lane * LANE_W, -rel, 1, 1.1 - e.hop * 0.15);
    } else { // lands like a spring, then rears up with its hooks open
      const sq = Math.exp(-landed * 5) * Math.cos(landed * 11), pose = smooth(landed, 0.2, 0.7), beat = Math.pow(1 - (sim.world % 1), 3), sway = Math.sin(time * 7 + e.beat);
      o.rotation.set(0, 0, 0); o.scale.set(1 + sq * 0.2, 1 - sq * 0.26, 1 + sq * 0.2); rot(P.body, -0.16 * pose, sway * 0.05, 0); this.crouch(v, 0.16 + sq * 0.3 + beat * 0.07 * pose, 1 + sq * 0.2); rot(P.head, 0.06 * pose + sq * 0.3, 0, sway * 0.07); rot(P.abd, sq * 0.6 + 0.25 * pose, 0, 0);
      rot(P.armL, -(1.15 + sway * 0.12) * pose, 0, 0.55 * pose); rot(P.armR, -(1.15 - sway * 0.12) * pose, 0, -0.55 * pose); rot(P.antL, sq * 0.8 - 0.25 * pose, 0, sway * 0.1); rot(P.antR, sq * 0.8 - 0.25 * pose, 0, sway * 0.1);
      if (landed < 0.35) this.mark(e.lane * LANE_W, -rel, 1 - landed / 0.35, 1 + landed * 1.6);
    }
  }
  private cocoon(e: Entity, v: View, sim: Sim, rel: number, time: number) {
    const P = v.parts, o = v.o, ph = time * 1.35 + e.beat * 1.9, near = smooth(20 - rel, 0, 9) * (rel > 0 ? 1 : 0), kick = near * Math.pow(Math.max(0, Math.sin(sim.world * Math.PI * 2)), 2);
    let lean = Math.sin(ph) * 0.06, dx = Math.sin(ph) * 0.1, dy = Math.sin(ph * 2) * 0.03;
    const same = Math.abs(sim.x - e.x) < 1.7, side = sim.x > e.x + 0.05 ? -1 : sim.x < e.x - 0.05 ? 1 : e.lane || (e.id & 1 ? 1 : -1), by = same ? smooth(1.7 - rel, 0, 1.5) : smooth(1 - rel, 0, 2) * 0.3; // he brushes past and it swings out of his way
    lean += side * by * 0.75 + Math.sin(time * 24) * 0.075 * kick; dx += side * by * 1.7; dy += by * 0.65;
    o.position.x += dx; o.position.y += dy; o.rotation.set(-by * 0.2, Math.sin(ph * 0.7) * 0.22 * (1 - near) - side * by * 0.3, lean); if (P.thread) P.thread.rotation.z = -lean * 0.85;
    const q = 1 + kick * 0.045; o.scale.set(q, 2 - q, q);
    if (P.bot) { P.bot.position.x = v.base.bot.x + Math.sin(time * 24 + 1) * 0.02 * kick; P.bot.rotation.y = Math.sin(ph * 0.9) * 0.14 * (1 - near); }
    rot(P.head, near * -0.12, Math.sin(ph * 1.3) * 0.2 * (1 - near), Math.sin(time * 12) * 0.08 * near); const wave = near * (1.9 + Math.sin(time * 19) * 0.3); rot(P.armL, 0, 0, wave * 0.8); rot(P.armR, 0, 0, -Math.sin(ph) * 0.1 - near * 0.5);
  }
  /** The silk bursts, he spins for joy and hops off the road. */
  private free(g: Ghost, u: number) {
    const v = g.v, P = v.parts, B = v.base, t = g.t, side = Math.sign(g.x) || g.side, o = v.o; o.scale.setScalar(1); o.rotation.set(0, 0, 0); o.position.set(g.x, 1.2, g.z - t * 14.5);
    for (let i = 1; i <= 4; i++) { const p = P['silk' + i], b = B['silk' + i]; if (!p) continue; const sx = Math.sign(b.x), f = i < 3 ? 1 : -1, s = Math.max(0.001, 1 - smooth(t, 0.3, 0.62)), w = 1 - Math.exp(-t * 7); p.position.set(b.x + sx * w * 1.9, b.y + w * (i & 1 ? 1.1 : 0.7) - t * t * 5, b.z + f * w * 0.8 + t * 3); p.rotation.set(-f * t * 6, sx * t * 5, -sx * t * 7); p.scale.setScalar(s * (1 + Math.exp(-t * 18) * 0.15)); }
    if (P.lining) P.lining.scale.setScalar(Math.max(0.001, 1 - t / 0.07)); if (P.thread) { P.thread.position.y = B.thread.y + t * 9 + t * t * 40; P.thread.scale.set(1, Math.max(0.2, 1 - t), 1); }
    const bot = P.bot; if (bot) {
      const floor = B.bot.y - 0.68, j1 = clamp(t / 0.46, 0, 1), j2 = clamp((t - 0.5) / 0.44, 0, 1), up = Math.sin(j1 * Math.PI) * 1.5 + Math.sin(j2 * Math.PI) * 1.25, pop = 1 + Math.exp(-t * 9) * 0.3 * Math.sin(Math.min(1, t / 0.05) * Math.PI / 2), land = j1 >= 1 && j2 < 0.25 ? Math.exp(-(t - 0.46) * 14) : 0, gone = 1 - smooth(u, 0.9, 1);
      const sc = 1.3 * pop * gone + 0.001; bot.position.set(side * (j1 * 1.35 + smooth(j2, 0, 1) * (4.4 - Math.abs(g.x))), mix(B.bot.y, floor, smooth(j1, 0.3, 1)) + up - land * 0.08, B.bot.z + 0.15); bot.scale.set(sc * (1 + land * 0.2), sc * (1 - land * 0.28), sc * (1 + land * 0.2));
      bot.rotation.set(0, smooth(j1, 0, 0.95) * Math.PI * 4 + side * j2 * 0.9, -side * Math.sin(j2 * Math.PI * 2) * 0.22); const cheer = Math.sin(t * 34) * 0.28; rot(P.armL, 0, 0, 2.35 + cheer); rot(P.armR, 0, 0, -2.35 + cheer); rot(P.legL, -0.6 * Math.sin(j2 * Math.PI), 0, 0.35 * Math.sin(j1 * Math.PI)); rot(P.legR, 0.6 * Math.sin(j2 * Math.PI), 0, -0.35 * Math.sin(j1 * Math.PI)); rot(P.head, -0.18, 0, Math.sin(t * 17) * 0.12);
      this.ground(v, g.x + bot.position.x, o.position.z, bot.position.y - floor); if (v.shadow) v.shadow.scale.multiplyScalar(gone * 0.7 + 0.001);
    }
  }
  private wasp(e: Entity, v: View, sim: Sim, rel: number, time: number) {
    const P = v.parts, o = v.o, ph = time * 2.3 + e.beat * 1.9, buzz = Math.sin(time * 71 + e.id * 2) * 0.38;
    rot(P.wingL, 0, 0.1 + buzz, 0.08 + buzz * 0.3); rot(P.wingR, 0, -0.1 - buzz, -0.08 - buzz * 0.3);
    if (e.state === 'fly') { o.scale.setScalar(Math.max(1.05, 1.5 - e.t * 2)); o.rotation.set(-e.t * 19, Math.sin(e.id) * e.t * 6, e.t * 5); rot(P.abd, 0.6, 0, 0); rot(P.head, -0.4, 0, 0); this.spin(o, 0.95); return; }
    // hangs in the air like a yo-yo, nodding at him; when he comes up to its height it draws back and shows the sting
    const mad = sim.aloft && e.lane === sim.lane ? smooth(20 - rel, 0, 10) : 0, over = (1 - clamp(sim.y / T.flyHeight, 0, 1)) * smooth(9 - rel, 0, 10), bob = Math.sin(ph) * 0.16 * (1 - mad * 0.6);
    o.position.x += Math.sin(ph * 0.63) * 0.14 * (1 - mad); o.position.y += bob + over * 4.2; o.scale.setScalar(1.18 * (1 + mad * 0.06)); // from the road it climbs out of the camera's way
    o.rotation.set(0.1 + Math.cos(ph) * 0.07 - mad * 0.22 - over * 0.5, Math.sin(ph * 0.41) * 0.28 * (1 - mad), -Math.cos(ph * 0.63) * 0.12); rot(P.head, mad * 0.2 + Math.sin(ph * 1.7) * 0.05, 0, Math.sin(ph * 0.9) * 0.08);
    rot(P.abd, Math.sin(ph - 0.8) * 0.12 - mad * 0.75, 0, Math.sin(ph * 0.8) * 0.1); const arm = 0.25 * Math.sin(ph * 1.4); rot(P.armL, -mad * 0.9 + arm, 0, 0.35 * mad); rot(P.armR, -mad * 0.9 - arm, 0, -0.35 * mad); rot(P.legL, 0.15 + arm * 0.6, 0, 0); rot(P.legR, 0.15 - arm * 0.6, 0, 0);
  }
  /** A container on a long cable: sways, leans back as it is pulled across, swings out and settles on the road. */
  private cargo(e: Entity, v: View, sim: Sim, rel: number, time: number) {
    const o = v.o, dir = Math.sign(e.lane - e.from), h = e.hop, landed = h >= 1 ? sim.world - (e.beat - T.cargoLead + T.cargoTime) : 0, ph = time * 1.25 + e.beat;
    const pull = h > 0 && h < 1 ? Math.sin(h * Math.PI * 2) : 0, after = landed ? Math.exp(-landed * 2.6) * Math.sin(landed * 5.2) : 0, th = Math.sin(ph) * 0.011 * (1 - smooth(landed, 0, 1)) - dir * pull * 0.034 + dir * after * 0.026;
    o.position.y += mix(0.62 + Math.sin(ph * 1.7) * 0.05, 0.02, smooth(landed, 0.1, 0.75)); o.rotation.set(0, Math.sin(ph * 0.6) * 0.07 * (1 - smooth(landed, 0, 0.8)) + pull * dir * 0.1, th); this.spin(o, 12); o.position.y -= 12 * (1 - Math.cos(th));
    if (v.parts.cable) v.parts.cable.visible = !(sim.y > 2 && rel < 5 && Math.abs(sim.x - e.x) < 1.6); // never a wire through the flying hero
    this.cargoMarks.show(e.from, e.lane, -e.d, h, smooth(78 - rel, 0, 14) * (1 - smooth(landed, 0.2, 1.1) * 0.55) * smooth(rel, 0, 3));
  }
  /** One soft ring on the road, `k` 0..1 strong. */
  private mark(x: number, z: number, k: number, size: number) {
    const m = this.marks[this.mi]; if (!m || k <= 0.01) return; this.mi++; m.o.visible = true; m.o.position.set(x, 0.04, z); m.o.scale.set(size, 1, size); m.ring.opacity = 0.75 * k; m.fill.opacity = 0.5 * k;
  }
  update(sim: Sim, dt: number, time: number) {
    this.mi = 0; airTime(time); this.cargoMarks.begin(); { const p = 0.82 + 0.3 * Math.sin(time * 2.6); for (const x of this.life) x.m.emissiveIntensity = x.e * p; }
    acidTime(time); const stamp = ++this.frame; let n = 0, bi = 0, bossShot = 9; const boss = sim.boss, fight = boss?.state === 'fight'; const beatPulse = Math.pow(1 - (sim.world % 1), 3);
    for (const e of sim.entities) {
      if (e.state === 'dead') { const v = this.live.get(e.id); if (v && DEATH[e.kind] && e.deadBy !== 'got') this.die(e, v); continue; } const rel = e.d - sim.dist; if (rel > 118) continue;
      if (e.kind === 'orb') {
        if (n >= 160) continue; const ph = time * 3.2 + e.beat * 0.9; this.q.setFromEuler(this.e.set(0, ph, 0));
        const sc = 1.18 + beatPulse * 0.14; this.m.compose(this.p.set(e.x, e.y + Math.sin(time * 4 + e.beat * 2) * 0.05, -e.d), this.q, this.s.setScalar(sc)); for (const i of this.orbs) i.setMatrixAt(n, this.m);
        this.m.makeTranslation(e.x, 0.03, -e.d); if (e.y > 2.4) this.m.scale(this.s.setScalar(0.5)); this.orbGlow.setMatrixAt(n, this.m); n++; continue;
      }
      if (e.kind === 'lunge') continue; // the Weaver herself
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
      } else if (e.kind === 'hopper') this.hopper(e, v, sim, rel, time);
      else if (e.kind === 'cocoon') this.cocoon(e, v, sim, rel, time);
      else if (e.kind === 'wasp') this.wasp(e, v, sim, rel, time);
      else if (e.kind === 'cargo') this.cargo(e, v, sim, rel, time);
      else if (e.kind === 'lift') { rot(P.fan_blades, 0, time * 15 + e.beat, 0); const br = 1 + Math.sin(time * 3.1 + e.beat) * 0.04; P.air?.scale.set(br, 1, br); }
      else if (e.kind === 'brute') {
        // one stomp per beat: slow lift, quick drop, then the weight arrives and squashes him
        const ph = sim.world * Math.PI, step = Math.sin(ph), fr = sim.world % 1, near = rel < 26 ? 1 : 0, b = Math.min(1, e.burn / T.ultraBurn), up = Math.sin(Math.min(1, fr * 1.25) * Math.PI) ** 0.8 || 0, thud = Math.exp(-fr * 9);
        o.position.y = up * 0.2; o.position.x += b ? Math.sin(time * 90) * 0.12 : 0; const sc = 1.12 * (1 + b * 0.12); o.scale.set(sc * (1 + thud * 0.06), sc * (1 - thud * 0.09), sc * (1 + thud * 0.06));
        rot(P.body, thud * 0.1 - b * 0.25, -step * 0.09, step * 0.11); rot(P.head, thud * 0.16 - b * 0.3, step * 0.08, -step * 0.09);
        rot(P.armL, -near * 0.5 + step * 0.22 + thud * 0.14, 0, thud * 0.07); rot(P.armR, -near * 0.5 - step * 0.22 + thud * 0.14, 0, -thud * 0.07); rot(P.legL, -Math.max(0, step) * 0.55, 0, 0); rot(P.legR, -Math.max(0, -step) * 0.55, 0, 0);
      } else if (e.kind === 'shot') {
        const r = P.ring!; r.rotation.set(Math.sin(time * 7) * 0.5, time * 9, 0); o.rotation.y = e.state === 'reflect' ? Math.PI : 0;
        // she fires from the mouth, far above where the simulation starts the shot: ease the picture onto the true path well before it matters
        if (e.src === 'boss' && e.state === 'idle' && boss) { const f = THREE.MathUtils.clamp(rel / Math.max(1, boss.rel), 0, 1); o.position.y += Math.max(0, this.muzzle.y - 3.4) * f ** 3; }
        else if (e.state === 'reflect' && fight) o.position.y += (this.bossY - 2.4) * THREE.MathUtils.clamp(rel / boss!.rel, 0, 1) ** 2;
        if (e.state === 'idle' && bi < this.beams.length) { const b = this.beams[bi++], eta = (e.beat - sim.world) / 2.6; b.visible = true; b.position.set(e.lane * LANE_W, 0.05, 1); b.scale.set(1, 1, Math.max(2, rel + 1)); b.material.opacity = (0.3 + 0.3 * (1 - eta)) * (0.75 + 0.25 * Math.sin(time * 26)); }
        this.ground(v, o.position.x, o.position.z, o.position.y - 0.6);
      } else if (e.kind === 'battery') { o.rotation.y = time * 2.4; o.position.y += Math.sin(time * 4) * 0.12; P.ring!.rotation.x = time * 2; o.scale.setScalar(1.15 + beatPulse * 0.15); }
      if (e.state === 'fly' && fight) o.position.y += (this.bossY - 1.2 - (e.air ? T.flyHeight : 0)) * THREE.MathUtils.clamp(rel / boss!.rel, 0, 1) ** 2; // a bowled bug climbs to hit her
      if (e.kind === 'wasp') this.under(v, o.position.x, o.position.z, o.position.y); else if (e.kind !== 'shot') this.ground(v, o.position.x, o.position.z, e.kind === 'cocoon' ? o.position.y - 1.2 : o.position.y);
    }
    for (; bi < this.beams.length; bi++) this.beams[bi].visible = false;
    for (const i of this.orbs) { i.count = n; i.instanceMatrix.needsUpdate = true; } this.orbGlow.count = n; this.orbGlow.instanceMatrix.needsUpdate = true;
    for (const [id, v] of this.live) if (v.stamp !== stamp) { this.retire(v); this.live.delete(id); }
    this.cargoMarks.end(); this.playGhosts(dt, time); for (let i = this.mi; i < this.marks.length; i++) this.marks[i].o.visible = false;
    this.queen.visible = !!boss; if (!boss) this.w.on = false; this.qm.visible = boss?.kind === 'queen'; this.wv.visible = boss?.kind === 'weaver'; this.hornet.o.visible = boss?.kind === 'hornet'; if (boss?.kind !== 'hornet') { this.hornet.off(); this.air.set(0, 0, 0, 0); }
    if (boss?.kind === 'hornet') { this.lane.visible = false; this.bossY = this.hornet.HOME; this.fire = Math.max(0, this.fire - dt / 0.45); this.hornet.update(sim, time, bossShot, this.fire); this.muzzle.copy(this.hornet.muzzle); this.bossAt.copy(this.hornet.face); const L = boss.lunge; this.air.set(L ? L.lane * LANE_W : 0, L ? this.hornet.rel : 0, L ? 1 : 0, dt); }
    else if (boss?.kind === 'weaver') this.updateWeaver(sim, dt, time, bossShot); else { this.lane.visible = false; this.updateQueen(sim, dt, time, bossShot); }

    // timing ring: closes on the next thing you can punch or parry, white-hot exactly when to act
    let act = sim.phase === 'run' ? sim.threat(sim.lane, 34) : null;
    // a cocoon is no threat, but the same ring says when to hit it: ivory, never the danger pink
    if (sim.phase === 'run') for (const e of sim.entities) if (e.kind === 'cocoon' && e.state === 'idle' && e.lane === sim.lane) { const rel = e.d - sim.dist; if (rel > 1.4 && rel < 24 && !(act && act.rel <= rel)) act = { e, rel }; }
    const t = act, brute = t?.e.kind === 'brute' && sim.ultraReady, lunge = !!t && t.e.kind === 'lunge' && boss?.lunge === t.e, leap = t?.e.kind === 'hopper' && t.e.hop < 1; const ok = !!t && !sim.ultraOn && !leap && (brute || lunge || t.e.kind === 'beetle' || t.e.kind === 'shot' || t.e.kind === 'spitter' || t.e.kind === 'hopper' || t.e.kind === 'cocoon' || t.e.kind === 'wasp');
    this.target.visible = ok && t.rel > 1.4;
    if (ok) {
      const goal = (brute ? 9 : t.e.kind === 'shot' ? 2.2 : T.strikeReach) + sim.assist * sim.speed, // body control: call the move earlier
         f = THREE.MathUtils.clamp((t.rel - goal) / (24 - goal), 0, 1), hot = f <= 0.02;
      this.target.position.set(t.e.x, t.e.kind === 'beetle' ? 0.85 : t.e.kind === 'hopper' ? 1.15 : t.e.kind === 'cocoon' ? 1.2 : t.e.kind === 'wasp' ? t.e.y + 0.95 : brute ? 1.45 : t.e.kind === 'shot' ? t.e.y : 1.4, -(t.e.d - sim.dist) + (brute ? 1.5 : 0.95)); if (lunge) this.target.position.set(this.bossAt.x, this.bossAt.y, this.bossAt.z + 1.4); this.target.scale.setScalar((brute || lunge ? 1.35 : 1.0) + f * 2.1 + (hot ? 0.12 : 0));
      this.target.material.color.set(brute ? '#ffd23f' : t.e.kind === 'shot' ? '#46dcff' : t.e.kind === 'cocoon' ? '#ffe9c4' : '#ff5fb0').lerp(WHITE, hot ? 1 : 0).multiplyScalar(hot ? 1.7 : 1.1); this.target.material.opacity = (1 - f) * 0.9;
    }
  }
  private updateQueen(sim: Sim, dt: number, time: number, nextShot: number) {
    const b = sim.boss, q = this.qm, Q = this.qp; this.bossY = QUEEN_Y; q.visible = !!b && !(b.state === 'dying' && b.t > 1.7); this.fire = Math.max(0, this.fire - dt / 0.45);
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
    q.updateMatrixWorld(true); Q.muzzle?.getWorldPosition(this.muzzle); this.bossAt.set(q.position.x, q.position.y, q.position.z);
  }
  private updateWeaver(sim: Sim, _dt: number, time: number, nextShot: number) {
    const b = sim.boss!, dt = clamp(sim.time - this.w.t, 0, 0.1); this.w.t = sim.time; // the hit-stop holds her too
    const q = this.wv, W = this.wp, B = this.wb, s = this.w, dying = b.state === 'dying', d = dying ? b.t : 0; this.fire = Math.max(0, this.fire - dt / 0.45); this.bossY = WEAVER_Y;
    if (!s.on) { s.on = true; s.rel = b.rel; s.y = WEAVER_Y + 16; s.x = b.x; s.vx = s.hit = s.up = s.dive = 0; this.wound = this.fire = 0; }
    const to = (a: number, c: number, k: number) => a + (c - a) * (1 - Math.exp(-k * dt)), L = b.lunge, u = L ? 1 - (L.beat - sim.world) / T.lungeLead : 0, road = L ? L.d - sim.dist : 99;
    const entry = b.state === 'in' ? smooth(b.rel, T.bossRel + 2, 80) : 0, h = Math.max(0, 1 - b.hitT / 0.5), kick = dying ? 0 : h * h, w = this.wound = to(this.wound, dying || b.hp <= b.max / 2 ? 1 : 0, 3);
    const near = smooth(14 - s.rel, 0, 9); if (b.hitT < 0.05 && near > 0.2) s.hit = 1; s.hit = to(s.hit, 0, 1.9);
    // lunge: rears up, drops along her thread, meets the lane well before the punch, and rides it in
    const rear = L ? smooth(u, 0, 0.2) * (1 - smooth(u, 0.3, 0.48)) : 0, fall = L ? smooth(u, 0.32, 0.74) : 0;
    if (L) { const k = Math.min(1, u / 0.76); s.rel = to(s.rel, mix(T.bossRel, road, k ** 2.3), 40); } else s.rel = to(s.rel, b.rel, s.rel < b.rel - 0.5 ? (s.hit > 0.2 ? 3.6 : 5.5) : 14);
    const away = !L && !dying && s.rel < 16 ? 1 : 0; s.up = to(s.up, L && road < 0.4 ? 1 : away * (s.hit > 0.2 ? 0.25 : 1), s.hit > 0.2 ? 3 : away || L ? 9 : 3.4); s.dive = L ? fall : to(s.dive, 0, 7);
    const breath = Math.sin(time * (1.4 + w)), ch = nextShot < 1.4 && !dying && !L ? 1 - Math.max(0, nextShot) / 1.4 : 0, open = ch * ch * (3 - 2 * ch), snap = this.fire, S = mix(1.24, 0.92, s.dive);
    const vx = (b.x - s.x) / Math.max(dt, 1e-3); s.x = b.x; s.vx = to(s.vx, clamp(vx, -9, 9), 5);
    // death: thrown back, the thread snaps, she drops, bounces once and rolls over the edge into the mist
    const throe = smooth(d, 0, 0.16), snapT = Math.max(0, d - 0.42), drop = dying ? Math.min(1, snapT / 0.46) : 0, off = smooth(d, 0.9, 1.95), side = s.x < 0 ? -1 : 1, curl = smooth(d, 0.5, 0.95);
    if (!dying) s.y = to(s.y, WEAVER_Y + entry * 15 + rear * 1.5 + s.up * 8 - s.dive * (WEAVER_Y - 2.55) * (1 - s.up * 0.8), L ? 26 : entry ? 9 : 12);
    const shake = (dying ? throe * (1 - drop) * 0.3 : 0) + kick * 0.22, bob = (1 - s.dive) * (breath * 0.2 + Math.sin(time * 0.77) * 0.14), bounce = d > 0.88 ? Math.sin(Math.min(1, (d - 0.88) / 0.42) * Math.PI) * 1.3 : 0;
    q.visible = !(dying && d > 2.1);
    q.position.set(s.x + Math.sin(time * 71) * shake + side * off * 9, (dying ? mix(s.y + throe * 1.1, 1.75, drop * drop) + bounce - off * off * 13 : s.y + bob + kick * 0.5) + Math.cos(time * 83) * shake * 0.6, -s.rel - kick * 1.6 - throe * 1.4 + snap * 0.6);
    q.rotation.set(-0.04 - rear * 0.42 - s.dive * 0.62 - kick * 0.2 - s.hit * (dying ? 0.15 : 0.28) - throe * 0.25 * (1 - drop) + drop * 0.1 + snap * 0.12 + s.up * 0.35 * (1 - s.hit), 0, clamp(-s.vx * 0.035, -0.3, 0.3) + Math.sin(time * 0.95) * 0.045 * (1 - s.dive) + s.hit * Math.sin(b.hitT * 9) * 0.45 - side * off * 3.6 + Math.sin(d * 11) * throe * (1 - drop) * 0.15);
    q.scale.setScalar(S * (1 + kick * 0.05)); const flat = d > 0.88 ? Math.exp(-(d - 0.88) * 9) * 0.25 : 0; W.body?.scale.set(1 + flat, 1 - flat, 1 + flat); q.updateMatrixWorld(true);
    if (W.thread) { W.thread.quaternion.copy(q.quaternion).invert(); W.thread.position.y = B.thread.y + snapT * 10 + snapT * snapT * 60; W.thread.visible = snapT < 0.8; W.thread.rotation.z += Math.sin(time * 40) * snapT * 0.3; }
    rot(W.abdomen, Math.sin(time * 1.4 - 1) * 0.045 + open * 0.14 - snap * 0.2 + kick * 0.2 + s.dive * 0.12 - rear * 0.1, 0, Math.sin(time * 0.95 - 0.7) * 0.05 + tilt(w, time)); const swell = 1 + breath * 0.012 + open * 0.05 - snap * 0.04; W.abdomen?.scale.set(swell, 2 - swell, swell);
    // face: she keeps her eyes on him; the brows do the talking
    const look = clamp(Math.atan2(sim.x - s.x, Math.max(6, s.rel)) * 1.3, -0.5, 0.5), shock = Math.max(kick, s.hit > 0.25 ? 1 : 0, throe * (1 - curl)), blink = Math.pow(Math.max(0, Math.sin(time * 1.15)), 60);
    rot(W.head, 0.04 - open * 0.2 + snap * 0.35 - rear * 0.1 - s.dive * -0.42 - shock * 0.3 + breath * 0.025, look * (1 - shock), Math.sin(time * 1.05) * 0.05 + w * 0.05 * Math.sin(time * 3.1)); rot(W.crown, -shock * 0.12, 0, w * 0.16 + Math.sin(time * 1.05 - 0.6) * 0.03); if (W.crown) W.crown.position.y = B.crown.y + shock * 0.3 + kick * 0.25;
    const brow = 0.1 * Math.max(open, rear, s.dive) - shock * 0.55; for (const [n, g] of [['browL', 1], ['browR', -1]] as const) { rot(W[n], 0, 0, g * (brow + (w * 0.12))); if (W[n]) W[n]!.position.y = B[n].y + shock * 0.3 - blink * 0.32 - Math.max(open, s.dive) * 0.05; }
    const bite = open * 0.42 + snap * 0.25 + rear * 0.5 + s.dive * 0.55 + shock * 0.45 + entry * 0.5 + Math.max(0, Math.sin(time * 2.7)) * 0.07; rot(W.jawL, -bite * 0.3, 0, bite); rot(W.jawR, -bite * 0.3, 0, -bite); if (W.spit) { W.spit.scale.setScalar(Math.max(0.001, open * (1.05 + Math.sin(time * 38) * 0.08) * (1 - snap))); W.spit.position.z = B.spit.z + open * 0.25; }
    // arms: knead the air, open wide as a shot builds, reach for him in the lunge
    const arm = (x: number, y: number, z: number, k: number) => { A.x += (x - A.x) * k; A.y += (y - A.y) * k; A.z += (z - A.z) * k; };
    for (let i = 0; i < this.wl.length; i++) {
      const g = i & 1 ? -1 : 1, n = i >> 1, l = this.wl[i], ph = time * 1.9 + i * 1.7;
      if (!n) {
        A.set(2.65 + Math.sin(ph) * 0.18, -1.0 + Math.sin(ph * 1.3) * 0.3, 2.95 + Math.cos(ph) * 0.25); arm(3.7, 0.9 + Math.sin(time * 30) * 0.05, 2.5, open); arm(1.5, -1.3, 4.0, snap); arm(3.4, 3.2, 1.9, Math.max(rear, entry)); arm(2.45, 0.1, 3.1, s.dive * (1 - s.up)); arm(3.6, 2.3 + Math.sin(time * 26 + i) * 0.4, 0.8, Math.max(kick, s.hit * 0.9, throe)); arm(0.9, -0.9, 1.6, curl);
        A.x *= g; l.reach(A); continue;
      }
      // feet keep hold of the kerbs, one letting go at a time to find a new grip
      const step = Math.pow(Math.max(0, Math.sin(sim.world * Math.PI + i * 2.4)), 6), free = clamp(Math.max(entry * 1.3, s.up, s.hit, throe, kick * 0.35), 0, 1);
      N.set(g * (5.35 + (n === 3 ? 0.5 : 0)), 0.62 + step * 0.9 + rear * (n === 2 ? 1.6 : 0.5), q.position.z + (n === 2 ? 1.5 : n === 3 ? -0.5 : -2.6) + step * 0.5 + s.dive * 0.8); q.worldToLocal(N); A.copy(N);
      const wave = Math.sin(time * (free > 0.6 ? 13 : 2.2) - n * 1.1 + (i & 1)); arm(g * (6.1 + wave * 0.3), mix(-2.4, 0.7, s.hit) + wave * 0.9 - n * 0.4, (n - 3) * -1.8 + wave * 0.4, free); arm(g * 0.75, -2.6 + Math.sin(time * 34 + i) * 0.12, (3 - n) * 0.5, curl); l.reach(A);
    }
    const spread = open * 0.5 - snap * 0.4 + rear * 0.6 + s.dive * 0.55 + shock * 0.5, flex = Math.sin(time * 2.4) * 0.1; for (const g of ['L', 'R']) { rot(W['fing' + g], -spread + flex, 0, 0); rot(W['thumb' + g], spread * 0.9 - flex, 0, 0); }
    const flash = (b.hitT < 0.14 && !dying ? 1 : 0) + (dying && d < 0.42 && Math.sin(d * 70) > 0.2 ? 0.9 : 0), hot = 1 + open * 0.8 + snap * 0.5 + Math.max(rear, s.dive) * 0.25; // eyes and the heart of the diamond say what is coming
    for (const x of this.wMats) if (flash > 0) { x.m.emissive.copy(x.c).lerp(FLASH, 0.75); x.m.emissiveIntensity = x.c.getHex() ? x.e : 0.26 * flash; } else { x.m.emissive.copy(x.c); x.m.emissiveIntensity = x.e * hot * (1 - curl * 0.8); }
    this.laneK = to(this.laneK, L && road > -0.5 ? 1 : 0, L ? 9 : 14); this.lane.visible = this.laneK > 0.02; if (this.lane.visible) { if (L) { this.lane.position.set(L.lane * LANE_W, 0.045, 1); this.lane.scale.z = Math.max(3, s.rel + 1); } this.lane.material.opacity = this.laneK * (0.17 + 0.05 * Math.sin(time * 22) + (L ? 0.08 * u : 0)); }
    q.updateMatrixWorld(true); W.muzzle?.getWorldPosition(this.muzzle); W.head?.getWorldPosition(this.bossAt);
  }
}
/** A shudder now and then once she is losing. */
const tilt = (w: number, time: number) => w * Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 5.1) - 0.45) * Math.sin(time * 47) * 0.18;
