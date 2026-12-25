import { describe, expect, it } from 'vitest';
import variants from './variants.fixture.json';
import { GestureEngine, LM, measure, reachScore, type GestureContext, type PoseFrame } from './gestures';

/**
 * The laser push seen by a bad webcam. An arm pointing at the camera is the hardest thing for the pose model:
 * depth comes out too short, elbows are guessed, wrists jitter and drop out. The clean fixtures hide all of that.
 */
type P = { lm: number[]; world: number[] };
type Name = 'person' | 'punch' | 'shield' | 'guard' | 'chest' | 'clasp' | 'ultra1' | 'ultra2';
const V = variants as Record<Name, P[]>, ASPECT = 4 / 3;
const ease = (s: number) => (s <= 0 ? 0 : s >= 1 ? 1 : s * s * s * (10 - 15 * s + 6 * s * s));
const mix = (a: P, b: P, k: number): P => ({ lm: a.lm.map((v, i) => v + (b.lm[i] - v) * k), world: a.world.map((v, i) => v + (b.world[i] - v) * k) });
interface Cam { depth: number; noise: number; drop: number; fps: number }
export const CAMS: Record<string, Cam> = {
  clean: { depth: 1, noise: 0.0015, drop: 0, fps: 30 }, flat: { depth: 0.6, noise: 0.003, drop: 0, fps: 30 },
  jitter: { depth: 0.8, noise: 0.007, drop: 0, fps: 30 }, drops: { depth: 0.8, noise: 0.004, drop: 0.2, fps: 30 },
  awful: { depth: 0.55, noise: 0.007, drop: 0.12, fps: 24 },
};
function run(i: number, keys: { at: number; pose: P; dur: number }[], cam: Cam, ctx: GestureContext, seed = 1) {
  const base = V.person[i]; let s = seed * 7919 + i + 1;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const at = (t: number): PoseFrame => {
    let p = base; for (const k of keys) p = mix(p, k.pose, ease((t - k.at) / k.dur));
    const lm = new Float32Array(132), world = new Float32Array(99); lm.set(p.lm); world.set(p.world);
    const sz = (world[LM.lSh * 3 + 2] + world[LM.rSh * 3 + 2]) / 2;
    for (let j = 0; j < 27; j++) {
      const arm = j >= 13 && j <= 22, n = cam.noise * (arm ? 2 : 0.7);
      lm[j * 4] += rnd() * n; lm[j * 4 + 1] += rnd() * n;
      world[j * 3] += rnd() * n * 4; world[j * 3 + 1] += rnd() * n * 4;
      world[j * 3 + 2] = sz + (world[j * 3 + 2] - sz) * (arm ? cam.depth : 1) + rnd() * n * 12;
    }
    for (const w of [LM.lWr, LM.rWr]) if (rnd() + 0.5 < cam.drop) lm[w * 4 + 3] = 0.2;
    return { t: t * 1000, aspect: ASPECT, lm, world };
  };
  const b = measure({ t: 0, aspect: ASPECT, lm: new Float32Array(132).map((_, k) => base.lm[k] ?? 0), world: null })!;
  const e = new GestureEngine({ cx: b.x, ys: b.ys, yh: b.yh, u: b.sw }); e.context = ctx; const out: string[] = [];
  for (let k = 0; k < 3.6 * cam.fps; k++) for (const ev of e.update(at(k / cam.fps))) if (ev.kind === 'action') out.push(ev.action);
  return out;
}
const READY = { ultraReady: true, shotIncoming: false };
const rate = (pose: (i: number) => P, cam: Cam, good: (o: string[]) => boolean, hold = 0.6, ctx = READY) => {
  let ok = 0, n = 0; const seen: Record<string, number> = {};
  for (let i = 0; i < 6; i++) for (const seed of [1, 2, 3, 4]) { const o = run(i, [{ at: 1, pose: pose(i), dur: 0.25 }, { at: 1 + hold, pose: V.person[i], dur: 0.35 }], cam, ctx, seed); n++; if (good(o)) ok++; const k = o.join('+') || '-'; seen[k] = (seen[k] ?? 0) + 1; }
  return { r: ok / n, seen };
};
describe('laser push through a bad camera', () => {
  const pushes: [string, (i: number) => P, number][] = [
    ['ultra1', i => V.ultra1[i], 0.6], ['ultra2', i => V.ultra2[i], 0.6], ['quick', i => V.ultra1[i], 0.3],
    ['half bent', i => mix(V.chest[i], V.ultra1[i], 0.6), 0.6], ['bent 2', i => mix(V.chest[i], V.ultra2[i], 0.6), 0.6],
  ];
  it('is recognised', () => {
    const lines: string[] = []; let worst = 1, sum = 0, n = 0;
    for (const c in CAMS) for (const [name, p, h] of pushes) { const { r, seen } = rate(p, CAMS[c], o => o.includes('ultra'), h); worst = Math.min(worst, r); sum += r; n++; lines.push(`${c.padEnd(7)}${name.padEnd(10)}${Math.round(r * 100)}%  ${JSON.stringify(seen)}`); }
    console.log(lines.join('\n') + `\nmean ${(sum / n * 100).toFixed(0)}% worst ${(worst * 100).toFixed(0)}%`);
    expect(sum / n).toBeGreaterThan(0.9);
  });
  it('other moves do not fire it', () => {
    const lines: string[] = []; let bad = 0;
    for (const c in CAMS) for (const n of ['person', 'clasp', 'punch', 'shield', 'guard'] as const) { const { r, seen } = rate(i => V[n][i], CAMS[c], o => !o.includes('ultra')); if (r < 0.95) bad++; lines.push(`${c.padEnd(7)}${n.padEnd(10)}clean ${Math.round(r * 100)}%  ${JSON.stringify(seen)}`); }
    console.log(lines.join('\n')); expect(bad).toBe(0);
  });
  it('features', () => {
    const f = (p: P, d: number) => { const W = (j: number) => [p.world[j * 3], p.world[j * 3 + 1], p.world[j * 3 + 2] * d], L = (j: number) => [(1 - p.lm[j * 4]) * ASPECT, 1 - p.lm[j * 4 + 1]]; const u = Math.abs(L(11)[0] - L(12)[0]), D = (a: number[], b: number[]) => Math.hypot(...a.map((v, q) => v - b[q]));
      const arm = (s: number) => { const S = W(11 + s), E = W(13 + s), H = W(15 + s), a = D(S, E), b = D(E, H), c = D(S, H), el = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - c * c) / (2 * a * b)))) * 57.3; return [el, (L(15 + s)[1] - L(13 + s)[1]) / u, c / 0.36, reachScore(el, (L(15 + s)[1] - L(13 + s)[1]) / u, c / 0.36), (L(15 + s)[1] - (L(11)[1] + L(12)[1]) / 2) / u]; };
      const a = arm(0), b = arm(1); return `elbow ${a[0].toFixed(0)}/${b[0].toFixed(0)} rise ${a[1].toFixed(2)}/${b[1].toFixed(2)} ext ${a[2].toFixed(2)}/${b[2].toFixed(2)} score ${a[3].toFixed(1)}/${b[3].toFixed(1)} y ${a[4].toFixed(2)}/${b[4].toFixed(2)} z ${[15,16].map(q => ((p.world[35] + p.world[38]) / 2 - p.world[q * 3 + 2]) * d / 0.36).map(v => v.toFixed(2)).join('/')} gap ${((L(16)[0] - L(15)[0]) / u).toFixed(2)}`; };
    for (const d of [1, 0.6]) console.log(['ultra1', 'ultra2', 'chest', 'guard', 'shield', 'punch', 'clasp', 'person'].flatMap(n => [0, 1].map(i => `${d} ${n} ${f(V[n as Name][i], d)}`)).join('\n'));
  });
});
