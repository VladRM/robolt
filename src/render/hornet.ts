import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { limbs, type Limb } from './limb.ts';
import { rim } from './materials.ts';
import { airborne } from './port.ts';

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), FLASH = new THREE.Color('#ffc4ee');
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
const arm = (x: number, y: number, z: number, k: number) => { A.x += (x - A.x) * k; A.y += (y - A.y) * k; A.z += (z - A.z) * k; };
const TAIL = ['abd1', 'abd2', 'abd3', 'sting'], WINGS = ['wingL1', 'wingR1', 'wingL2', 'wingR2'];
/** How long she takes to fly on over his head, loop round and take her place again, seconds. */
const PASS = 1.45;

/** The Hornet: hangs in the sky, shoots from the sting, and charges down a lane at the height where Bolt flies. */
export class Hornet {
  /** Chest height while she hovers. */ readonly HOME = 6.4;
  /** Where shots leave, and the middle of her face, in the world. */ readonly muzzle = new THREE.Vector3(); readonly face = new THREE.Vector3(0, 7, -T.bossRel);
  /** Distance to the hero as drawn. */ rel = 0;
  private W: Record<string, THREE.Object3D | undefined> = {}; private B: Record<string, THREE.Vector3> = {}; private limbs: Limb[]; private blur: THREE.Mesh[] = [];
  private mats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number }[] = [];
  private s = { on: false, t: 0, y: 0, x: 0, vx: 0, dive: 0, hurt: 0, flip: 9, pass: 9, passRel: 0, passY: 0, had: false, wound: 0 };
  constructor(readonly o: THREE.Object3D) {
    o.traverse(n => { this.W[n.name] = n; this.B[n.name] = n.position.clone(); }); this.limbs = limbs(o, ['1', '2'], 'leg');
    const seen = new Set<THREE.MeshStandardMaterial>(); o.traverse((m: any) => { if (m.isMesh) seen.add(m.material); });
    for (const m of seen) {
      if (m.name === 'hide' || m.name === 'gold') rim(m, '#F0C4B4', 0.5, 2.6); if (m.name === 'eye') m.emissiveIntensity *= 0.72; if (m.name === 'bioGlow') m.emissiveIntensity *= 0.7;
      airborne(m); if (m.emissive) this.mats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity });
    }
    // each wing leaves a paler copy of itself at the other end of its beat: together they look like a soft hum, not a flicker
    for (const n of WINGS) { const w = this.W[n]; let skin: any = null; w?.traverse((m: any) => { if (m.isMesh && m.material.name === 'wing') { skin = m; m.castShadow = false; } }); if (!w || !skin) continue; const mat = this.blur[0]?.material as THREE.MeshStandardMaterial ?? skin.material.clone(); mat.opacity = 0.17; const b = new THREE.Mesh(skin.geometry, mat); b.position.copy(w.position); b.name = n + 'b'; w.parent!.add(b); this.blur.push(b); }
  }
  off() { this.s.on = false; }
  /** `shot` = beats until she fires, `snap` = 1 at the moment of firing, fading to 0. */
  update(sim: Sim, time: number, shot: number, snap: number) {
    const b = sim.boss!, s = this.s, { W, B, o } = this, H = this.HOME, dt = clamp(sim.time - s.t, 0, 0.1); s.t = sim.time; // the hit-stop holds her too
    const dying = b.state === 'dying', d = dying ? b.t : 0, L = b.lunge;
    if (!s.on) { Object.assign(s, { on: true, y: H + 20, x: b.x, vx: 0, dive: 0, hurt: 0, flip: 9, pass: 9, had: false, wound: 0 }); this.rel = b.rel; }
    const to = (a: number, c: number, k: number) => a + (c - a) * (1 - Math.exp(-k * dt)), fresh = b.hitT < 0.05;
    s.flip += dt; s.pass += dt; s.hurt = to(s.hurt, 0, 1.8); s.wound = to(s.wound, dying || b.hp <= b.max / 2 ? 1 : 0, 3);
    if (fresh && this.rel < 16 && s.flip > 0.3) { s.flip = 0; s.hurt = 1; s.pass = 9; }
    if (s.had && !L && !dying && b.hitT > 0.1 && this.rel < 12) { s.pass = 0; s.passRel = this.rel; s.passY = s.y; } s.had = !!L;
    const u = L ? 1 - (L.beat - sim.world) / T.lungeLead : 0, road = L ? L.d - sim.dist : 99, w = s.wound, kick = dying ? 0 : Math.max(0, 1 - b.hitT / 0.5) ** 2;
    const entry = b.state === 'in' || b.rel > 26 ? smooth(b.rel, 24.5, 78) : 0, passing = s.pass < PASS && !L && !dying, ch = shot < 1.4 && !dying && !L && !passing ? 1 - Math.max(0, shot) / 1.4 : 0, open = ch * ch * (3 - 2 * ch);
    // charge: she draws back and up with every wing spread, drops to his height, and comes faster and faster
    const rear = L ? smooth(u, 0, 0.2) * (1 - smooth(u, 0.32, 0.52)) : 0, fall = L ? smooth(u, 0.3, 0.72) : 0; s.dive = L ? fall : passing ? 1 : to(s.dive, 0, 6);
    const low = !L || sim.aloft ? 0 : smooth(9 - road, 0, 8); // nobody up there: she keeps clear of the camera
    if (L) { const k = Math.min(1, u / 0.85); this.rel = to(this.rel, mix(T.bossRel + 1.5 * rear, road + 1.2, k ** 2.2), 40); s.y = to(s.y, H + rear * 1.5 - fall * (H - 5.15) + low * 3.4, 24); }
    else if (passing) {
      const p = s.pass, a = clamp(p / 0.26, 0, 1), c = clamp((p - 0.26) / (PASS - 0.26), 0, 1), e = c * c * (3 - 2 * c);
      this.rel = p < 0.26 ? s.passRel - a * (s.passRel + 9) : mix(-9, T.bossRel, e); s.y = p < 0.26 ? s.passY + a * 8.5 : mix(15.5, H, smooth(c, 0.25, 1));
    } else { this.rel = to(this.rel, b.rel, s.hurt > 0.15 ? 4.2 : 12); if (!dying) s.y = to(s.y, H + entry * 24, entry ? 14 : 5); }
    const breath = Math.sin(time * (1.7 + w * 0.8)), calm = (1 - s.dive) * (1 - entry), bob = calm * (Math.sin(time * 1.55) * 0.26 + Math.sin(time * 0.83) * 0.16);
    const vx = (b.x - s.x) / Math.max(dt, 1e-3); s.x = b.x; s.vx = to(s.vx, clamp(vx, -9, 9), 5);
    // a somersault backwards when his fist meets her, then she shakes it off
    const fk = clamp(s.flip / 0.72, 0, 1), flip = fk < 1 ? 1 - (1 - fk) ** 2.2 : 0, daze = s.hurt * (fk >= 1 ? 1 : 0);
    // death: thrown up, wings fail, then she spins away over the side and down into the clouds
    const throe = smooth(d, 0, 0.18), spin = Math.max(0, d - 0.42), side = s.x > 0.2 ? 1 : -1, shake = (dying ? throe * (1 - smooth(d, 0.4, 0.6)) * 0.3 : 0) + kick * 0.24 + daze * 0.05;
    o.visible = !(dying && d > 2.6);
    const px = s.x + Math.sin(time * 71) * shake + side * (smooth(spin, 0, 0.9) * 9.5 + Math.sin(spin * 9) * 0.9 * Math.min(1, spin * 2)), py = s.y + bob + kick * 0.5 + (s.hurt > 0.01 ? Math.sin(fk * Math.PI) * 2.2 : 0) + throe * 1.1 - spin * spin * 7.2;
    o.position.set(px, py + Math.cos(time * 83) * shake * 0.6, -this.rel - kick * 1.7 - throe * 1.4 + snap * 0.5);
    const back = passing && s.pass > 0.26 ? 1 - smooth(s.pass, PASS * 0.52, PASS * 0.95) : 0, pitch = s.dive * 0.98 * (1 - back * 0.35) - rear * 0.34 + entry * 1.15 - smooth(entry, 0.02, 0.14) * (1 - smooth(entry, 0.14, 0.5)) * 0.55;
    o.rotation.set(0.03 + pitch - open * 0.24 + snap * 0.16 - kick * 0.3 - flip * Math.PI * 2 * (fk < 1 ? 1 : 0) - throe * 0.35 + spin * 0.7, back * Math.PI * side + spin * spin * 5 * side + daze * Math.sin(time * 9) * 0.12, clamp(-s.vx * 0.05, -0.42, 0.42) * (1 - s.dive * 0.4) + Math.sin(time * 1.1) * 0.05 * calm + Math.sin(back * Math.PI) * 0.7 * side + daze * Math.sin(time * 14) * 0.13 + w * Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 5.1) - 0.45) * Math.sin(time * 47) * 0.2 - side * Math.min(1, spin * 1.6) * 0.9, 'YXZ');
    const S = mix(1.24, 0.92, s.dive); o.scale.setScalar(S * (1 + kick * 0.05)); { const q = 1 + breath * 0.014; W.body?.scale.set(q, 1, q); }
    // wings: a quick soft hum; swept back in the charge, thrown wide before it, one of them limp once she is beaten
    const dead = smooth(d, 0.3, 0.6), amp = (0.27 + open * 0.05 + s.dive * 0.04 + daze * 0.15) * (1 - dead * 0.7), sweep = 0.12 + s.dive * 0.62 + entry * 0.5 - rear * 0.25 - open * 0.1 + kick * 0.3 + dead * 0.5, lift = 0.03 * breath + rear * 0.32 + open * 0.14 + kick * 0.35 + s.dive * 0.18 - dead * 0.5, ph = time * 67;
    WINGS.forEach((n, i) => {
      const g = i & 1 ? -1 : 1, rear2 = i > 1 ? 1 : 0, f = Math.sin(ph + rear2 * 2.4), limp = i === 1 ? dead * 0.9 : 0, set = (q: THREE.Object3D | undefined, f: number) => { if (q) q.rotation.set(0, g * (sweep + rear2 * s.dive * 0.12 + f * amp + limp * 0.5), g * (lift * (rear2 ? 0.6 : 1) + f * 0.09 - rear2 * rear * 0.1 - limp)); };
      set(W[n], f); set(this.blur[i], -f * 0.95);
    });
    // tail: hangs and trails, curls right under her to aim, streams out behind in the charge
    const wave = Math.sin(time * 1.55 - 1.1) * 0.07 * calm, curl = open * 0.47 - snap * 0.30 + rear * 0.28 + dead * 0.3; TAIL.forEach((n, i) => rot(W[n], wave * (1 + i * 0.4) - curl - s.dive * (i ? -0.16 : -0.1) + kick * 0.28 + flip * 0.3 * (fk < 1 ? 1 : 0) - 0.03, 0, clamp(s.vx * 0.022, -0.16, 0.16) * (0.5 + i * 0.35) + Math.sin(time * 1.1 - 0.6 - i * 0.5) * 0.035));
    if (W.spit) { W.spit.scale.setScalar(Math.max(0.001, open * (1.0 + Math.sin(time * 38) * 0.09) * (1 - snap))); }
    // face: always turned to him; brows and mandibles do the talking
    const shock = Math.max(kick, s.hurt > 0.3 ? 1 : 0, throe * (1 - dead * 0.5)), look = clamp(Math.atan2(sim.x - s.x, Math.max(6, this.rel)) * 1.2, -0.45, 0.45) * (1 - back);
    rot(W.head, -pitch * 0.86 + 0.04 + open * 0.3 - snap * 0.3 - rear * 0.12 - shock * 0.3 + breath * 0.02, look * (1 - shock), Math.sin(time * 1.1 - 0.5) * 0.05 * calm + daze * Math.sin(time * 14 + 1) * 0.14 + w * 0.04 * Math.sin(time * 3.1));
    const brow = 0.13 * Math.max(open, rear, s.dive) - shock * 0.5, blink = Math.pow(Math.max(0, Math.sin(time * 1.05)), 60); for (const [n, g] of [['browL', 1], ['browR', -1]] as const) { const q = W[n]; if (!q) continue; q.rotation.z = g * brow; q.position.y = B[n].y + shock * 0.2 - blink * 0.26 - Math.max(open, s.dive) * 0.03; }
    const bite = open * 0.3 + rear * 0.65 + s.dive * (0.4 + Math.sin(time * 24) * 0.12) + shock * 0.5 + entry * 0.5 + Math.max(0, Math.sin(time * 2.7)) * 0.08; rot(W.jawL, -bite * 0.3, 0, bite); rot(W.jawR, -bite * 0.3, 0, -bite);
    rot(W.hornL, 0, 0, -shock * 0.07); rot(W.hornR, 0, 0, shock * 0.07 - w * 0.06);
    // claws: folded and restless; wide while she aims; up before the charge, reaching ahead during it
    for (let i = 0; i < this.limbs.length; i++) {
      const g = i & 1 ? -1 : 1, two = i > 1, p = time * 1.9 + i * 1.7; if (two) A.set(1.6 + Math.sin(p) * 0.1, -1.0 + Math.sin(p * 1.2) * 0.14, 1.2 + Math.cos(p) * 0.12); else A.set(2.45 + Math.sin(p) * 0.14, -0.5 + Math.sin(p * 1.2) * 0.2, 1.3 + Math.cos(p) * 0.16);
      arm(two ? 2.2 : 3.0, two ? -0.5 : 0.35 + Math.sin(time * 30) * 0.05, two ? 1.0 : 1.1, open); arm(two ? 1.5 : 2.2, -0.9, two ? 1.6 : 2.0, snap); arm(two ? 2.3 : 2.75, two ? 0.4 : 1.9, two ? 1.2 : 1.0, Math.max(rear, entry * 0.6)); arm(two ? 1.7 : 2.35, two ? 0.35 : 1.15, two ? 1.9 : 2.25, s.dive * (1 - back)); arm(two ? 1.9 : 2.9, (two ? 0.2 : 1.1) + Math.sin(time * 27 + i) * 0.35, 0.8, Math.max(kick, s.hurt * 0.8, throe));
      A.x *= g; this.limbs[i].reach(A); const c = W[`claw${g > 0 ? 'L' : 'R'}${two ? 2 : 1}`]; rot(c, -open * 0.3 - rear * 0.7 - s.dive * 0.75 * (1 - back) + snap * 0.4 + Math.sin(p * 1.3) * 0.08 - shock * 0.4, 0, g * (rear * 0.5 + open * 0.3 + s.dive * 0.25));
    }
    rot(W.legL3, 0.15 * breath + s.dive * 0.5, 0, 0.05 * breath + shock * 0.4); rot(W.legR3, -0.15 * breath + s.dive * 0.5, 0, -0.05 * breath - shock * 0.4);
    const flash = (b.hitT < 0.14 && !dying ? 1 : 0) + (dying && d < 0.42 && Math.sin(d * 70) > 0.2 ? 0.9 : 0), hot = 1 + open * 0.7 + snap * 0.5 + Math.max(rear, s.dive) * 0.25;
    for (const x of this.mats) if (flash > 0) { x.m.emissive.copy(x.c).lerp(FLASH, 0.75); x.m.emissiveIntensity = x.c.getHex() ? x.e : 0.26 * flash; } else { x.m.emissive.copy(x.c); x.m.emissiveIntensity = x.e * hot * (1 - dead * 0.8); }
    o.updateMatrixWorld(true); W.muzzle?.getWorldPosition(this.muzzle); W.head?.getWorldPosition(this.face); // the head's joint; its middle is a little ahead
    if (W.head) this.face.set(0, 0.42, 0.6).applyMatrix4(W.head.matrixWorld);
  }
}
