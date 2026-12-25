import * as THREE from 'three';
const clamp = THREE.MathUtils.clamp, D = new THREE.Vector3(), N = new THREE.Vector3(), K = new THREE.Vector3(), QI = new THREE.Quaternion();
/** Two bones that put a foot where it is wanted. Read once from the rest pose: hip (upper), knee (lower) and an empty at the toe. */
export class Limb {
  private la: number; private lb: number; private ra: THREE.Vector3; private rb: THREE.Vector3; private pole = new THREE.Vector3(); /** Rest foot, in the space of the upper bone's parent. */ rest: THREE.Vector3;
  constructor(private up: THREE.Object3D, private low: THREE.Object3D, toe: THREE.Object3D) {
    this.la = low.position.length(); this.lb = toe.position.length(); this.ra = low.position.clone().normalize(); this.rb = toe.position.clone().normalize();
    this.rest = up.position.clone().add(low.position).add(toe.position); const d = this.rest.clone().sub(up.position).normalize(); this.pole.copy(low.position).addScaledVector(d, -low.position.dot(d)).normalize();
  }
  reach(foot: THREE.Vector3) {
    D.copy(foot).sub(this.up.position); const L = clamp(D.length(), Math.abs(this.la - this.lb) + 0.02, this.la + this.lb - 0.02); D.normalize();
    const c = clamp((this.la ** 2 + L * L - this.lb ** 2) / (2 * this.la * L), -1, 1); N.copy(this.pole).addScaledVector(D, -this.pole.dot(D)).normalize();
    K.copy(D).multiplyScalar(c).addScaledVector(N, Math.sqrt(1 - c * c)); this.up.quaternion.setFromUnitVectors(this.ra, K);
    D.multiplyScalar(L).addScaledVector(K, -this.la).normalize(); this.low.quaternion.setFromUnitVectors(this.rb, D).premultiply(QI.copy(this.up.quaternion).invert());
  }
}
/** Left then right of each pair, from nodes `up`+side+id, shin.., toe..; empty when the model is missing. */
export function limbs(o: THREE.Object3D, ids: string[], up: string) {
  const r: Limb[] = []; for (const i of ids) for (const s of ['L', 'R']) { const a = o.getObjectByName(up + s + i), b = o.getObjectByName('shin' + s + i), t = o.getObjectByName('toe' + s + i); if (a && b && t) r.push(new Limb(a, b, t)); } return r;
}
