import * as THREE from 'three';
import { BEAT_LEN } from '../contracts.ts';
import { meshesOf, type Assets } from './assets.ts';

interface Place { d: number; m: THREE.Matrix4 }
/** A prop drawn many times; only the copies near the camera are submitted. */
class Field {
  private inst: THREE.InstancedMesh[];
  constructor(parent: THREE.Object3D, src: THREE.Object3D, private items: Place[], private max: number, shadow = true) {
    this.inst = meshesOf(src).map(m => {
      const i = new THREE.InstancedMesh(m.geometry, m.material, max); i.castShadow = shadow; i.receiveShadow = true; i.frustumCulled = false; parent.add(i); return i;
    });
    items.sort((a, b) => a.d - b.d);
  }
  update(from: number, to: number) {
    let n = 0;
    for (const p of this.items) { if (p.d < from) continue; if (p.d > to || n >= this.max) break; for (const i of this.inst) i.setMatrixAt(n, p.m); n++; }
    for (const i of this.inst) { i.count = n; i.instanceMatrix.needsUpdate = true; }
  }
}
const place = (d: number, x = 0, y = 0, ry = 0, s = 1): Place => ({ d, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, -d), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)) });

export class World {
  /** Everything that scrolls. Children sit at z = -distance. */
  track = new THREE.Group();
  private fields: Field[] = []; private last = NaN; private ships: THREE.Object3D[] = [];
  private finish: THREE.Object3D;
  constructor(scene: THREE.Scene, a: Assets, sectionBeats: number[], bossBeat: number) {
    scene.add(this.track);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const len = bossBeat + 260; const L: Record<string, Place[]> = {}; const put = (n: string, p: Place) => (L[n] ??= []).push(p);
    for (let i = -24; i < len; i++) {
      const d = i * BEAT_LEN; put(((i % 8) + 8) % 8 === 4 ? 'road_slab_b' : 'road_slab', place(d));
      put('road_edge', place(d, -4.15)); put('road_edge', place(d, 4.15));
      if (i % 4 === 2 || i % 4 === -2) { put('lantern', place(d + 4, -4.15, 0.5)); put('lantern', place(d + 4, 4.15, 0.5)); }
      if (i % 6 === 0) { const side = i % 12 === 0 ? 1 : -1; put(rnd() < 0.5 ? 'column' : 'column_broken', place(d + 4, side * (6.4 + rnd() * 1.5), -0.4, rnd() * 6)); put('column_broken', place(d + 20, -side * (7 + rnd() * 3), -1.5 - rnd() * 2, rnd() * 6)); }
      if (i % 5 === 0) { const n = ['isle_a', 'isle_b', 'isle_c'][Math.floor(rnd() * 3)], side = rnd() < 0.5 ? -1 : 1; put(n, place(d, side * (19 + rnd() * 34), -8 + rnd() * 9, rnd() * 6.28, 0.8 + rnd() * 0.9)); }
      if (i % 5 === 3) { const side = rnd() < 0.5 ? -1 : 1; put('isle_b', place(d, side * (15 + rnd() * 10), -9 + rnd() * 4, rnd() * 6.28, 0.6 + rnd() * 0.5)); }
    }
    const arches = new Set<number>(sectionBeats.filter(b => b > 0 && b < bossBeat)); for (let b = 16; b < bossBeat - 8; b += 16) if (![...arches].some(x => Math.abs(x - b) < 10)) arches.add(b);
    for (const b of arches) put('arch', place(b * BEAT_LEN + 4));
    const far = ['isle_a', 'isle_b', 'isle_c'];
    for (const [n, list] of Object.entries(L)) { const src = a.props.get(n); if (src) this.fields.push(new Field(this.track, src, list, n.startsWith('road') ? 80 : 50, !far.includes(n) && n !== 'road_slab' && n !== 'road_slab_b')); }
    const ship = a.props.get('airship');
    if (ship) for (let i = 0; i < 3; i++) { const o = ship.clone(); o.userData = { x: [-38, 44, -60][i], y: [9, 15, 22][i], z: [-90, -150, -190][i], v: [1.4, -1, 0.8][i] }; o.scale.setScalar(1.5); o.traverse(m => { m.castShadow = false; }); scene.add(o); this.ships.push(o); }
    this.finish = a.props.get('finish_gate') ?? new THREE.Group(); this.finish.visible = false; this.track.add(this.finish);
  }
  showFinish(beat: number | null) { this.finish.visible = beat !== null; if (beat !== null) this.finish.position.z = -beat * BEAT_LEN; }
  update(dist: number, time: number, lookBack: boolean) {
    this.track.position.z = dist;
    const k = Math.floor(dist / BEAT_LEN) + (lookBack ? 0.5 : 0);
    if (k !== this.last) { this.last = k; const f = lookBack ? -180 : -24; for (const x of this.fields) x.update(dist + f, dist + (lookBack ? 40 : 225)); }
    for (const o of this.ships) { const u = o.userData; o.position.set(u.x + Math.sin(time * 0.05 * u.v) * 16, u.y + Math.sin(time * 0.5 + u.x) * 0.8, u.z * (lookBack ? -0.7 : 1)); }
  }
}
