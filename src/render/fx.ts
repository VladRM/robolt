import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), COL = new THREE.Color();
interface Bit { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; w: THREE.Vector3; life: number; max: number; size: number; drag: number; grav: number; stretch: number }
class Pool {
  mesh: THREE.InstancedMesh; bits: Bit[] = []; i = 0;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false; this.mesh.castShadow = false; parent.add(this.mesh);
    for (let k = 0; k < n; k++) { this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), life: 0, max: 1, size: 0, drag: 0, grav: 0, stretch: 0 }); this.mesh.setColorAt(k, COL.set('#fff')); M.makeScale(0, 0, 0); this.mesh.setMatrixAt(k, M); }
  }
  spawn(c: THREE.ColorRepresentation, glow = 1) { const k = this.i; this.i = (this.i + 1) % this.bits.length; COL.set(c).multiplyScalar(glow); this.mesh.setColorAt(k, COL); this.mesh.instanceColor!.needsUpdate = true; return this.bits[k]; }
  update(dt: number, scroll: number, floor: boolean) {
    this.bits.forEach((b, k) => {
      if (b.life <= 0) return; b.life -= dt;
      if (b.life <= 0) { M.makeScale(0, 0, 0); this.mesh.setMatrixAt(k, M); return; }
      b.v.y -= b.grav * dt; b.v.multiplyScalar(Math.exp(-b.drag * dt)); b.p.addScaledVector(b.v, dt); b.p.z += scroll;
      if (floor && b.p.y < 0.1 && b.v.y < 0 && Math.abs(b.p.x) < 4.2) { b.p.y = 0.1; b.v.y *= -0.45; b.v.x *= 0.7; }
      const f = b.life / b.max, s = b.size * (f < 0.4 ? f / 0.4 : 1);
      if (b.stretch) { Q.setFromUnitVectors(P.set(0, 0, 1), S.copy(b.v).normalize()); S.set(s * 0.5, s * 0.5, s * (1 + b.v.length() * b.stretch)); }
      else { b.r.addScaledVector(b.w, dt); Q.setFromEuler(E.set(b.r.x, b.r.y, b.r.z)); S.set(s, s, s); }
      this.mesh.setMatrixAt(k, M.compose(b.p, Q, S));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const R = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  root = new THREE.Group();
  private chunks: Pool; private sparks: Pool; private puffs: Pool; private lines: Pool;
  private rings: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; d: number; size: number; follow: boolean }[] = [];
  private lineT = 0;
  constructor(scene: THREE.Scene) {
    scene.add(this.root);
    this.chunks = new Pool(this.root, new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.45, flatShading: true }), 220);
    this.sparks = new Pool(this.root, new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ fog: false }), 260);
    this.puffs = new Pool(this.root, new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshStandardMaterial({ roughness: 1 }), 90);
    this.lines = new Pool(this.root, new THREE.BoxGeometry(0.05, 0.05, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 70);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 56), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; this.root.add(m); this.rings.push({ m, t: 9, d: 1, size: 1, follow: false });
    }
  }
  burst(p: THREE.Vector3, colors: string[], n: number, power = 9, size = 0.3, fwd = 0) {
    for (let i = 0; i < n; i++) { const b = this.chunks.spawn(colors[i % colors.length]); b.p.copy(p).add(P.set(R(-.4, .4), R(-.4, .4), R(-.4, .4))); b.v.set(R(-1, 1) * power, R(0.2, 1.2) * power, R(-.7, .7) * power - fwd); b.r.set(R(0, 6), R(0, 6), 0); b.w.set(R(-14, 14), R(-14, 14), R(-9, 9)); b.life = b.max = R(0.5, 1.0); b.size = size * R(0.5, 1.3); b.grav = 26; b.drag = 0.8; b.stretch = 0; }
  }
  spark(p: THREE.Vector3, colors: string[], n: number, power = 14, size = 0.12, glow = 2.2, fwd = 0) {
    for (let i = 0; i < n; i++) { const b = this.sparks.spawn(colors[i % colors.length], glow); b.p.copy(p); b.v.set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(0.35, 1) * power); b.v.z -= fwd; b.life = b.max = R(0.22, 0.5); b.size = size; b.grav = 5; b.drag = 3.5; b.stretch = 0.16; }
  }
  puff(p: THREE.Vector3, n: number, spread = 2.4, size = 0.4, color = '#ffe9d2') {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + R(-.3, .3), b = this.puffs.spawn(color); b.p.copy(p); b.v.set(Math.cos(a) * spread, R(0.4, 1.6), Math.sin(a) * spread); b.r.set(R(0, 6), R(0, 6), 0); b.w.set(1, 1, 0); b.life = b.max = R(0.28, 0.55); b.size = size * R(0.6, 1.2); b.grav = -1; b.drag = 3; b.stretch = 0; }
  }
  ring(p: THREE.Vector3, color: string, size = 3, d = 0.4, flat = false, follow = false) {
    const r = this.rings.reduce((a, b) => (a.t / a.d > b.t / b.d ? a : b)); r.t = 0; r.d = d; r.size = size; r.follow = follow; r.m.visible = true; r.m.position.copy(p); r.m.rotation.x = flat ? -Math.PI / 2 : 0; r.m.material.color.set(color).multiplyScalar(1.15);
  }
  update(dt: number, scroll: number, speedLines: number) {
    this.chunks.update(dt, scroll * 0.75, true); this.sparks.update(dt, scroll * 0.35, false); this.puffs.update(dt, scroll, false);
    this.lineT += dt * speedLines * 90;
    while (this.lineT > 1) { this.lineT--; const b = this.lines.spawn('#fff3d8'), a = R(0, 6.28), r = R(5, 11); b.p.set(Math.cos(a) * r, 2.5 + Math.abs(Math.sin(a)) * r * 0.7 - (Math.sin(a) < 0 ? 4 : 0), -R(40, 80)); b.v.set(0, 0, R(90, 130)); b.life = b.max = 0.7; b.size = R(0.6, 1.4); b.grav = b.drag = 0; b.stretch = 0.05; }
    this.lines.update(dt, 0, false);
    for (const r of this.rings) { if (!r.m.visible) continue; r.t += dt; const f = r.t / r.d; if (f >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(r.size * (0.25 + 0.75 * (1 - (1 - f) ** 3))); r.m.material.opacity = 0.75 * (1 - f) ** 1.6; if (!r.follow) r.m.position.z = Math.min(r.m.position.z + scroll * 0.25, 0.5); }
  }
}
