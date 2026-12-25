import * as THREE from 'three';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
class Shard { p = new THREE.Vector3(); v = new THREE.Vector3(); r = new THREE.Vector3(); w = new THREE.Vector3(); s = new THREE.Vector3(1, 1, 1); life = 0; fade = 0.3; rad = 0.1 }

/** Solid pieces that tumble and bounce on the road. `sticky` ones (goo) flatten where they land instead. */
export class Shards {
  private mesh: THREE.InstancedMesh; private bits: Shard[] = []; private i = 0; private live = 0; private warm = 4;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, private grav: number, private sticky = false) {
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(m);
    const white = new THREE.Color('#fff'); for (let k = 0; k < n; k++) { this.bits.push(new Shard()); m.setMatrixAt(k, ZERO); m.setColorAt(k, white); }
  }
  spawn(c: THREE.Color, life: number): Shard { const k = this.i; this.i = (k + 1) % this.bits.length; this.mesh.setColorAt(k, c); this.mesh.instanceColor!.needsUpdate = true; const b = this.bits[k]; if (b.life <= 0) this.live++; b.life = life; return b; }
  update(dt: number, scroll: number) {
    const m = this.mesh; if (this.warm > 0) this.warm--; else if (!this.live) { m.count = 0; return; }
    m.count = this.bits.length; const e = Math.exp(-0.7 * dt);
    for (let k = 0; k < this.bits.length; k++) {
      const b = this.bits[k]; if (b.life <= 0) continue; b.life -= dt;
      if (b.life <= 0) { this.live--; m.setMatrixAt(k, ZERO); continue; }
      b.v.y -= this.grav * dt; b.v.multiplyScalar(e); b.p.addScaledVector(b.v, dt); b.p.z += scroll;
      let sq = 1;
      if (b.p.y < b.rad && Math.abs(b.p.x) < 4.3) { // on the road; past the edge pieces simply fall
        b.p.y = b.rad;
        if (this.sticky) { b.v.set(0, 0, 0); b.p.y = 0.05; sq = 0.3; b.r.set(0, b.r.y, 0); b.w.set(0, 0, 0); }
        else if (b.v.y < 0) { b.v.y *= -0.48; b.v.x *= 0.72; b.v.z *= 0.72; b.w.multiplyScalar(0.7); }
      }
      b.r.addScaledVector(b.w, dt); const f = Math.min(1, b.life / b.fade); Q.setFromEuler(E.set(b.r.x, b.r.y, b.r.z));
      if (this.sticky && sq < 1) S.set(b.s.x * 1.7 * f, b.s.y * sq * f, b.s.z * 1.7 * f); else S.copy(b.s).multiplyScalar(f);
      m.setMatrixAt(k, M.compose(P.copy(b.p), Q, S));
    }
    m.instanceMatrix.needsUpdate = true;
  }
}
