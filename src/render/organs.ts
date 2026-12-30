import * as THREE from 'three';
import { BEAT_LEN, LANE_W } from '../contracts.ts';
import type { Entity, Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import type { BossFx } from './bossfx.ts';
import { patch, rim } from './materials.ts';
import { makeCargo, makeLift } from './port.ts';

/** The organs of the Hive (models: blender/hive_road.py). Each does to the road what the Queen does in her fight, with the same light, at the same beats. */
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, PI = Math.PI;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), MAGENTA = new THREE.Color('#ff2fa8');
type U = Record<string, THREE.IUniform>;
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

// ───────────────────────── the one material of the Hive's flesh: COLOR_0 = square root of the colour, its alpha = 1 - glow
const LIT = /* glsl */`{ vec3 g = vColor.rgb * vColor.rgb; float k = 1. - vColor.a, l = max(g.g, max(g.r, g.b)); outgoingLight += mix(g, vec3(1.15, .10, .60) * (.35 + .75 * l), uHot) * k * uLit; outgoingLight *= 1. + uFlash; }
  #include <opaque_fragment>`;
export function flesh(m: THREE.MeshStandardMaterial, u: U = {}) {
  if (m.userData.flesh) return m; m.userData.flesh = true; m.roughness = 0.3; m.metalness = 0; m.vertexColors = true; m.color.setRGB(1.22, 1, 0.84); /* keeps plum from turning blue in the teal light */
  const all: U = { uHot: { value: 0 }, uLit: { value: 1.0 }, uFlash: { value: 0 }, ...u };
  rim(m, '#b9a4e6', 0.55, 2.6);
  patch(m, 'flesh', s => { Object.assign(s.uniforms, all); s.fragmentShader = 'uniform float uHot, uLit, uFlash;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * vColor.rgb * mix(.25, 1., vColor.a);').replace('#include <opaque_fragment>', LIT); });
  return m;
}
/** What stands on the road of the Hive: name of the look -> model. The cocoon's cell keeps the robot and the names of its parts, so that he is freed the same way. */
export function growths(props: Map<string, THREE.Object3D>, cocoon: THREE.Object3D): Record<string, THREE.Object3D> {
  const out: Record<string, THREE.Object3D> = {}, seen = new Set<THREE.Material>(), take = (n: string) => { const o = props.get(n); o?.traverse((m: any) => { if (m.isMesh) seen.add(m.material); }); return o; };
  const block = take('resin_block'), sac = take('sac'), cell = take('comb_cell'), vent = take('vent'), fan = props.get('fan'); for (const m of seen) flesh(m as THREE.MeshStandardMaterial);
  if (block) out.resin_block = block; if (sac) out.sac = makeCargo(sac);
  if (vent && fan) { const g = new THREE.Group(); g.add(fan.clone(true), vent.clone(true)); out.vent_fan = makeLift(g); }
  if (cell) { const o = cocoon.clone(true), inn = cell.clone(true); for (const n of ['silk1', 'silk2', 'silk3', 'silk4', 'lining', 'thread']) { const was = o.getObjectByName(n), now = inn.getObjectByName(n); if (was && now) { was.parent!.add(now); was.removeFromParent(); } } out.comb_cell = o; }
  return out;
}
/** Moves the vertices the same way for the picture and for the shadow. `fn` gets `p` and `n` and changes them. */
function shape(m: THREE.Material, key: string, pars: string, fn: string, u: U) {
  patch(m, key, (s: Shader) => { Object.assign(s.uniforms, u); s.vertexShader = pars + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n{ vec3 p = position, n = objectNormal; ${fn} objectNormal = n; }`).replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 p = position, n = vec3(normal); ${fn} transformed = p; }`); });
}
const N = 17;
/** A limb modelled straight up from y = 0, laid along the chain uP; uRef is where its front (+Z) should face. What lies 20 m lower is its mound and stays at the root. */
const CHAIN = /* glsl */`uniform vec3 uP[${N}]; uniform vec3 uRef; uniform float uLen;
  void limb(inout vec3 p, inout vec3 n) {
    if (p.y < -10.) { p.y += 20.; p += uP[0]; return; }
    float t = clamp(p.y / uLen, 0., 1.) * ${N - 1}., f = min(floor(t), ${N - 2}.), k = t - f; int i = int(f);
    vec3 b = uP[i], c = uP[i + 1], a = i > 0 ? uP[i - 1] : 2. * b - c, d = i < ${N - 2} ? uP[i + 2] : 2. * c - b;
    vec3 q = .5 * (2. * b + (c - a) * k + (2. * a - 5. * b + 4. * c - d) * k * k + (3. * b - a - 3. * c + d) * k * k * k), g = normalize(.5 * ((c - a) + 2. * (2. * a - 5. * b + 4. * c - d) * k + 3. * (3. * b - a - 3. * c + d) * k * k));
    vec3 z = normalize(uRef - g * dot(uRef, g)), x = cross(g, z); p = q + x * p.x + z * p.z + g * max(0., p.y - uLen); n = normalize(x * n.x + g * n.y + z * n.z); }\n`;
/** Everything over the parapet belongs to the sac: it swells round its middle, and a lump runs up the great vessel. */
const SAC = /* glsl */`uniform vec3 uSwell; void sac(inout vec3 p, inout vec3 n) {
    float s = sign(p.x), w = smoothstep(.55, 1.5, p.y) * (1. - smoothstep(6.1, 7., abs(p.x))); vec3 c = vec3(s * 4.98, 1.95, 0.), d = p - c;
    p = c + d * mix(vec3(1.), vec3(uSwell.x, uSwell.y, uSwell.x), w); float v = smoothstep(5.6, 6.3, abs(p.x)) * smoothstep(-1., 1., p.y); p += n * v * .16 * exp(-pow((abs(p.x) - 5.3 + max(0., 4.2 - p.y) * .8 - uSwell.z) / .5, 2.)); }\n`;
/** Lids turn about X round the ball: the upper one is modelled 20 m higher, the lower one 40 m. */
const LIDS = /* glsl */`uniform vec2 uLid; void lids(inout vec3 p, inout vec3 n) { if (p.y < 10.) return; float a = p.y > 30. ? uLid.y : -uLid.x; p.y -= p.y > 30. ? 40. : 20.; float c = cos(a), s = sin(a); mat2 r = mat2(c, s, -s, c); p.yz = r * p.yz; n.yz = r * n.yz; }\n`;

interface Body { mesh: THREE.Mesh; hot: THREE.IUniform; glow: THREE.IUniform; flash: THREE.IUniform }
function body(src: THREE.Object3D | undefined, key: string, pars: string, call: string, u: U): Body {
  let geo: THREE.BufferGeometry = new THREE.BufferGeometry(); src?.traverse((o: any) => { if (o.isMesh) geo = o.geometry; });
  const hot = { value: 0 }, glow = { value: 1 }, flash = { value: 0 }, m = flesh(new THREE.MeshStandardMaterial(), { uHot: hot, uLit: glow, uFlash: flash }); shape(m, key, pars, call, u);
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); shape(d, key + '-depth', pars, call, u);
  const mesh = new THREE.Mesh(geo, m); mesh.customDepthMaterial = d; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.name = key; return { mesh, hot, glow, flash };
}
/** The ball: a wet, pale globe; the iris burns turquoise while it dreams and magenta once it has seen him. */
function ball(u: U) {
  const m = new THREE.MeshStandardMaterial({ color: '#bfe0da', roughness: 0.12 });
  patch(m, 'eyeball', s => { Object.assign(s.uniforms, u); s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = normalize(position);');
    s.fragmentShader = /* glsl */`varying vec3 vO; uniform float uHot, uPupil, uBurn, uClock;
      float eh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float en(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(eh(i),eh(i+vec2(1,0)),f.x),mix(eh(i+vec2(0,1)),eh(i+vec2(1,1)),f.x),f.y); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `float er = acos(clamp(vO.z, -1., 1.)), ea = atan(vO.y, vO.x), fib = en(vec2(ea * 9., er * 5.)) * .6 + en(vec2(ea * 26., er * 9.)) * .4, iris = smoothstep(.80, .74, er), rimd = smoothstep(.58, .78, er) * iris;
        float pup = smoothstep(.0, .05, length(vec2(vO.x / mix(.42, .13, uPupil), vO.y / mix(.44, .56, uPupil))) - 1.); vec3 tone = mix(vec3(.05, .62, .60), vec3(1., .07, .50), uHot);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(.95, .55, .75), smoothstep(.60, .78, en(vec2(ea * 5., er * 2.6))) * .6), tone * .25, iris);`).replace('#include <opaque_fragment>', `outgoingLight += iris * pup * tone * (.45 + .95 * fib) * (1. - .75 * rimd) * (1. + .9 * uBurn); outgoingLight = mix(outgoingLight, vec3(.03, .0, .03) + vec3(1.5, .95, 1.3) * uBurn, iris * (1. - pup)); outgoingLight += (1. - iris) * vec3(.9, .05, .4) * .22 * uHot;
        #include <opaque_fragment>`); });
  const o = new THREE.Mesh(new THREE.SphereGeometry(0.74, 28, 20), m); o.frustumCulled = false; return o;
}

const chain = () => Array.from({ length: N }, () => new THREE.Vector3());
interface Slot { id: number; beat: number; /** Where it stands on the track, metres. */ d: number; side: number; lane: number; root: THREE.Object3D }
interface Pulse extends Slot { b: Body; swell: THREE.Vector3; rung: boolean }
interface Tentacle extends Slot { b: Body; p: THREE.Vector3[]; ref: THREE.Vector3; mark: number }
interface Eye extends Slot { b: Body; head: THREE.Group; hb: Body; p: THREE.Vector3[]; ref: THREE.Vector3; lid: THREE.Vector2; e: Record<'uHot' | 'uPupil' | 'uBurn' | 'uClock', { value: number }>; aim: number; burn: number }

/** Metres past the place where the blow meets him: so the wave has room to run, the eye keeps looking until its fire is spent, the limb comes from ahead. */
const PULSE_AT = 6.8, EYE_AT = T.rayTime * BEAT_LEN + 7, ROOT_AT = 1.7;
/** How far ahead an organ can be seen. */
const SEE = 104, LEN = 12, STALK = 9;

export class Organs {
  readonly root = new THREE.Group(); private pulses: Pulse[] = []; private limbs: Tentacle[] = []; private eyes: Eye[] = []; private all: Slot[] = []; private high = 0; private lit = false;
  constructor(scene: THREE.Object3D, props: Map<string, THREE.Object3D>, private fx: BossFx) {
    this.root.name = 'organs'; scene.add(this.root); const slot = () => { const root = new THREE.Group(); root.visible = false; this.root.add(root); return { id: 0, beat: 0, d: 0, side: 1, lane: 0, root }; };
    for (let i = 0; i < 4; i++) {
      const swell = new THREE.Vector3(1, 1, 0), p: Pulse = { ...slot(), b: body(props.get('pulse'), 'pulse', SAC, 'sac(p, n);', { uSwell: { value: swell } }), swell, rung: false }; p.b.mesh.visible = true; p.root.add(p.b.mesh); this.pulses.push(p);
      const cp = chain(), ref = new THREE.Vector3(0, 0, 1), t: Tentacle = { ...slot(), b: body(props.get('tentacle'), 'limb', CHAIN, 'limb(p, n);', { uP: { value: cp }, uRef: { value: ref }, uLen: { value: LEN } }), p: cp, ref, mark: 0 }; t.b.mesh.visible = true; t.root.add(t.b.mesh); this.limbs.push(t);
    }
    for (let i = 0; i < 6; i++) {
      const cp = chain(), ref = new THREE.Vector3(0, 0, 1), lid = new THREE.Vector2(), hu = { uHot: { value: 0 }, uPupil: { value: 0 }, uBurn: { value: 0 }, uClock: { value: 0 } }, head = new THREE.Group();
      const e: Eye = { ...slot(), b: body(props.get('stalk'), 'limb', CHAIN, 'limb(p, n);', { uP: { value: cp }, uRef: { value: ref }, uLen: { value: STALK } }), head, hb: body(props.get('eyehead'), 'lids', LIDS, 'lids(p, n);', { uLid: { value: lid } }), p: cp, ref, lid, e: hu, aim: 0, burn: 0 };
      e.b.mesh.visible = e.hb.mesh.visible = true; head.add(e.hb.mesh, ball(hu)); e.root.add(e.b.mesh, head); this.eyes.push(e);
    }
    this.all = [...this.pulses, ...this.limbs, ...this.eyes];
  }
  /** A clear road: another chapter, or a new attempt. */
  off() { for (const s of this.all) { s.id = 0; s.root.visible = false; } this.high = 0; if (this.lit) { this.fx.off(); this.lit = false; } }
  private take<S extends Slot>(pool: S[], e: Entity, at: number, side: number): S | null {
    let s = pool.find(q => q.id === e.id); if (s) return s; s = pool.find(q => !q.id); if (!s) return null;
    s.id = e.id; s.beat = e.beat; s.d = e.beat * BEAT_LEN + at; s.lane = e.lane; s.side = side; return s;
  }
  /** `fight`: the Queen herself is here, and the light belongs to her. */
  update(sim: Sim, time: number, dt: number, fight: boolean) {
    const w = sim.world, { fx } = this;
    for (const e of sim.entities) {
      if (e.state !== 'idle' || e.beat >= sim.level.bossBeat) continue;
      if (e.kind === 'wave' && !e.lane && (e.beat - w) * BEAT_LEN + PULSE_AT < SEE) { const s = this.take(this.pulses, e, PULSE_AT, 1); if (s && !s.root.visible) s.rung = w > e.beat - T.waveLead; }
      else if (e.kind === 'sweep' && !e.lane && (e.beat - w) * BEAT_LEN < SEE) this.take(this.limbs, e, ROOT_AT, sweepSide(e.beat));
      else if (e.kind === 'ray' && (e.beat - w) * BEAT_LEN + EYE_AT < SEE) this.take(this.eyes, e, EYE_AT, e.lane || (sim.entities.some(o => o.kind === 'ray' && o.beat === e.beat && o.lane === 1) ? -1 : sim.entities.some(o => o.kind === 'ray' && o.beat === e.beat && o.lane === -1) ? 1 : e.beat & 4 ? 1 : -1));
    }
    let any = false; for (const s of this.all) if (s.id) { const z = sim.dist - s.d; if (z > 11 || z < -SEE - 40) { s.id = 0; s.root.visible = false; } else { any = true; s.root.visible = true; s.root.position.z = z; } }
    this.high += ((sim.aloft ? 1 : 0) - this.high) * (1 - Math.exp(-dt * 6)); if (!any) { if (this.lit) { fx.off(); this.lit = false; } return; }
    const light = !fight; if (light) { this.lit = true; fx.begin(time, sim.dist); } else this.lit = false;

    // ───────── the pulse: swells for a beat and a half, clenches on the launch, and the wave runs out from between the two
    let crest = false;
    for (const s of this.pulses) if (s.id) {
      const u = w - (s.beat - T.waveLead), fill = smooth(u, -1.7, -0.06) * (u < 0 ? 1 : 0), push = u >= 0 ? Math.exp(-u * 3.2) : 0, ring = u >= 0 ? Math.exp(-u * 2.4) * Math.sin(u * 13) : 0, rest = 1 - Math.max(fill, push), beat = Math.pow(1 - (w % 1), 4) * rest;
      s.swell.set(1 + fill * 0.30 + fill * Math.sin(time * 38) * 0.012 - push * 0.26 + ring * 0.09 + beat * 0.06, 1 + fill * 0.20 - push * 0.10 - ring * 0.07 + beat * 0.03, u < 0 ? mix(4, 0, smooth(u, -1.7, 0)) : (w % 1) * 5);
      s.b.hot.value = Math.max(smooth(u, -1.9, -1.2) * (u < 0 ? 1 : 0), u >= 0 ? 1 - smooth(u, 0.7, 1.8) : 0); s.b.glow.value = 0.75 + beat * 0.5 + fill * 0.75 + push * 1.6; s.b.flash.value = push * 0.5;
      if (!light || u < 0) continue; const left = s.beat - w, from = sim.dist - s.d + 1.3; if (!s.rung) { s.rung = true; fx.ring(A.set(0, 0.8, from), 6.5, 0.45); }
      const k = smooth(u, 0, 0.1) * (1 - smooth(-left, 0.15, 0.6)); if (k > 0 && !crest) { crest = true; fx.wave(mix(from, -T.bossRel * left / T.waveLead, smooth(u, 0, 0.85)), from - 0.4, k); } // it catches up with its true place long before it matters
    }
    if (light && !crest) fx.wave(0, 0, 0);

    // ───────── the tentacle: rears up beside the road, comes down across it at head height, and is over him on the beat
    let bar = 0;
    for (const s of this.limbs) if (s.id) {
      const v = w - s.beat, low = this.high, rear = smooth(v, -2.5, -1.75) * (1 - smooth(v, -0.98, -0.5)), lay = smooth(v, -0.98, -0.5) * (1 - smooth(v, 0.10, 0.62)), q = clamp((v + 0.62) / 0.62, 0, 1.5), rake = mix(0.95, 0, q * q * (3 - 2 * Math.min(1, q))), ph = time * 1.4 + s.beat, over = smooth(v, 0.1, 0.62);
      this.pose(s, (t, o) => { // up/down angle from the road's side, turn down the road
        const idle = 1.62 + t * t * 1.75 + Math.sin(ph - t * 3.4) * 0.16 * t, tense = 2.12 - 1.25 * smooth(t, 0.02, 0.62) - 0.85 * smooth(t, 0.55, 1) + Math.sin(time * 31 - t * 9) * 0.012, flat = 1.42 * (1 - smooth(t, 0.015, 0.30)) - 0.05 + 0.10 * t;
        o.x = mix(mix(idle, tense, rear * (1 - low * 0.6)), flat, lay) + over * (1 - low) * Math.exp(-Math.max(0, v - 0.62) * 2) * 0.5 * (1 - t); o.y = Math.sin(ph * 0.7 - t * 2) * 0.22 * (1 - lay) + lay * (rake * (0.55 + 0.45 * t) - 0.16 * t * smooth(q, 0.7, 1)) + rear * 0.25 * t;
      }, LEN, s.side * 5.75, 0.05);
      s.ref.set(-s.side * 0.2, -0.35, 1).lerp(A.set(0, -1, 0.75), lay).normalize(); const hot = smooth(v, -2.5, -2.0) * (1 - smooth(v, 0.3, 1)); s.b.hot.value = hot; s.b.glow.value = 0.7 + 0.15 * Math.sin(ph) + hot * (0.55 + 0.25 * Math.sin(time * 16)) + lay * 0.4;
      const k = smooth(v, -T.sweepLead + 0.1, -T.sweepLead + 0.8) * smooth(-v, -0.1, 0.12); if (light && k > 0 && !bar) { bar = 1; fx.sweep(v * BEAT_LEN, k, s.side); }
    }
    if (light && !bar) fx.sweep(0, 0, 1);

    // ───────── the eye: wakes and bends over its lane, stares, burns, and is shut before he gets there
    let ri = 0, stare: Eye | null = null;
    for (const s of this.eyes) if (s.id) {
      const v = w - s.beat, wake = smooth(v, -4.6, -T.rayLead + 0.1) * (1 - smooth(v, T.rayTime + 0.05, T.rayTime + 0.95)), out = wake * (1 - this.high), aim = clamp(1 + v / T.rayLead, 0, 1), f = v < 0 ? 0 : smooth(v, 0, 0.1) * smooth(T.rayTime - v, 0, 0.2), open = smooth(v, -3.5, -2.7) * (1 - smooth(v, T.rayTime - 0.1, T.rayTime + 0.3)), x = s.lane * LANE_W, ph = time * 1.1 + s.beat * 1.3 + s.lane;
      const shake = f * 0.05 + aim * (v < 0 ? 0.015 : 0); A.set(mix(s.side * 7.2 + Math.sin(ph) * 0.25, x + Math.sin(time * 67) * shake, out), mix(5.0 + Math.sin(ph * 1.3) * 0.2, 6.75 + Math.cos(time * 73) * shake - aim * 0.25 + f * 0.2, out), mix(0.2, 0.9, out)); // middle of the ball, seen from the root of the stalk
      Q.setFromEuler(E.set(0.75, s.side * -0.5, s.side * -0.3 + Math.sin(ph) * 0.06)); B.set(x, 0.4, 0).sub(C.set(A.x, A.y, A.z + s.root.position.z)); B.y -= 0.6; M.lookAt(B, ZERO, UP); s.head.quaternion.setFromRotationMatrix(M).slerp(Q, 1 - out); s.head.position.copy(A); s.head.scale.setScalar(1.42 * (1 + f * 0.05 + wake * 0.05));
      B.set(0, 0, -1.95).applyQuaternion(s.head.quaternion).add(A); C.set(0, 0, -5).applyQuaternion(s.head.quaternion).add(A); C.y = Math.max(C.y, A.y + 1.2); const x0 = s.side * 5.7; // from the mound up the outside, over, and into the back of the head
      for (let i = 0; i < N; i++) { const t = i / (N - 1), r = 1 - t; s.p[i].set(r * r * r * x0 + 3 * r * r * t * (s.side * 7.6) + 3 * r * t * t * C.x + t * t * t * B.x, r * r * r * 0.05 + 3 * r * r * t * 4.6 + 3 * r * t * t * C.y + t * t * t * B.y, 3 * r * t * t * C.z + t * t * t * B.z); s.p[i].x += Math.sin(ph * 2 - t * 5) * 0.12 * t * r * 4; }
      s.ref.set(0, 0.2, 1).normalize(); const blink = v < -3.6 ? Math.pow(Math.max(0, Math.sin(ph * 0.8)), 30) * 0.5 : 0; s.lid.set(open * mix(1.02, 0.62, aim * (v < 0 ? 1 : 0)) + blink * 0.4 + f * 0.25, open * mix(0.85, 0.5, aim * (v < 0 ? 1 : 0)) + blink * 0.3 + f * 0.25); // narrows as it takes aim, flies open as it fires
      const hot = smooth(v, -3.1, -2.6) * (1 - smooth(v, T.rayTime, T.rayTime + 0.7)); s.e.uHot.value = s.b.hot.value = s.hb.hot.value = hot; s.e.uPupil.value = aim * (1 - f); s.e.uBurn.value = f; s.b.glow.value = 0.7 + hot * 0.5 + f * 0.8; s.hb.glow.value = 0.75 + hot * 0.6 + f * 0.9;
      s.head.updateMatrixWorld(true); if (light && v > -T.rayLead && v < T.rayTime + 0.1 && ri < 3) { A.set(0, 0, 0.70).applyMatrix4(s.head.matrixWorld); fx.ray(ri++, s.lane, -s.root.position.z - 1, aim * (v < 0 ? 1 : 1 - smooth(v, T.rayTime - 0.2, T.rayTime)), f, A); if (!stare || s.beat < stare.beat) stare = s; }
    }
    if (light) { if (stare) { const v = w - stare.beat; A.set(0, 0, 1.1).applyMatrix4(stare.head.matrixWorld); fx.mouth(A, smooth(v, -T.rayLead, -2.2) * (1 - smooth(v, T.rayTime - 0.3, T.rayTime)) * 0.9, 1.7 + smooth(v, -1.5, 0.1) * 1.5, MAGENTA); } else fx.mouth(A, 0, 1, MAGENTA); fx.end(dt); }
  }
  /** Lays the chain out from the root: `f` gives the angle over the road (0 = across it, a quarter turn = up, more = leaning out) and the turn down the road. */
  private pose(s: Tentacle, f: (t: number, o: THREE.Vector2) => void, len: number, x: number, y: number) {
    s.p[0].set(x, y, 0); const step = len / (N - 1);
    for (let i = 1; i < N; i++) { f((i - 0.5) / (N - 1), O); const c = Math.cos(O.x); s.p[i].copy(s.p[i - 1]); s.p[i].x -= s.side * c * Math.cos(O.y) * step; s.p[i].y += Math.sin(O.x) * step; s.p[i].z -= Math.abs(c) * Math.sin(O.y) * step; }
  }
}
const O = new THREE.Vector2(), E = new THREE.Euler(), ZERO = new THREE.Vector3();
/** Sides take turns; the next blow always comes from the other one, whatever the spacing. */
let lastBeat = -1, lastSide = 1; const sides = new Map<number, number>();
function sweepSide(beat: number) { let s = sides.get(beat); if (s === undefined) { s = beat > lastBeat ? -lastSide : beat & 4 ? 1 : -1; sides.set(beat, s); } lastBeat = beat; lastSide = s; return s; }
