import { describe, expect, it } from 'vitest';
import fixture from './poses.fixture.json';
import variants from './variants.fixture.json';
import { OneEuro } from './filter';
import { Calibrator, GestureEngine, measure, type Calibration, type GestureContext, type GestureEvent, type PoseFrame } from './gestures';

// Real output of the pose model for four generated photos; the movement between them is synthesised.
type P = { lm: number[]; world: number[] };
const real = fixture as Record<'stand' | 'punch' | 'shield' | 'turbo', P>;
const ASPECT = 4 / 3;

const ARMS = { L: [13, 15, 17, 19, 21], R: [14, 16, 18, 20, 22] };
const twin = (i: number) => (i === 0 ? 0 : i < 7 ? (i < 4 ? i + 3 : i - 3) : i % 2 ? i + 1 : i - 1);
const mirror = (p: P): P => {
  const o: P = { lm: [...p.lm], world: [...p.world] };
  for (let i = 0; i < 27; i++) {
    const j = twin(i);
    o.lm[i * 4] = 1 - p.lm[j * 4]; for (const k of [1, 2, 3]) o.lm[i * 4 + k] = p.lm[j * 4 + k];
    o.world[i * 3] = -p.world[j * 3]; for (const k of [1, 2]) o.world[i * 3 + k] = p.world[j * 3 + k];
  }
  return o;
};
/** Body of `body`, one arm taken from each of the other poses. */
const compose = (body: P, l: P, r: P): P => {
  const o: P = { lm: [...body.lm], world: [...body.world] };
  for (const [src, idx] of [[l, ARMS.L], [r, ARMS.R]] as const) for (const i of idx) {
    for (let k = 0; k < 4; k++) o.lm[i * 4 + k] = src.lm[i * 4 + k];
    for (let k = 0; k < 3; k++) o.world[i * 3 + k] = src.world[i * 3 + k];
  }
  return o;
};
const { stand, punch, shield, turbo } = real;
const guard = compose(stand, punch, mirror(punch)); // both fists at the chest
const punchR = compose(stand, stand, punch);
const jabFromGuard = compose(stand, punch, punch);

const ease = (s: number) => (s <= 0 ? 0 : s >= 1 ? 1 : s * s * s * (10 - 15 * s + 6 * s * s));
const READY: GestureContext = { ultraReady: true, shotIncoming: false };
const SHOT: GestureContext = { ultraReady: true, shotIncoming: true };
const EMPTY: GestureContext = { ultraReady: false, shotIncoming: false };
interface Key { at: number; pose?: P; x?: number; y?: number; dur?: number }

/** Plays a script. x, y in metres; dur = time the change takes, starting at `at`. Deterministic landmark noise. */
function play(keys: Key[], total: number, o: { fps?: number; noise?: number; gone?: [number, number]; hideLegs?: boolean; base?: P; ctx?: GestureContext; cal?: Calibration } = {}) {
  const fps = o.fps ?? 60, M = 0.4405;
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const frame = (t: number): PoseFrame => {
    let x = 0, y = 0;
    const base = o.base ?? stand;
    let lm = [...base.lm], world = [...base.world];
    for (const k of keys) {
      const e = ease((t - k.at) / (k.dur ?? 0.3));
      if (k.x !== undefined) x += (k.x - x) * e;
      if (k.y !== undefined) y += (k.y - y) * e;
      if (k.pose) { const q = k.pose; lm = lm.map((v, i) => v + (q.lm[i] - v) * e); world = world.map((v, i) => v + (q.world[i] - v) * e); }
    }
    const L = new Float32Array(33 * 4), W = new Float32Array(33 * 3);
    L.set(lm); W.set(world);
    const n = o.noise ?? 0.0015;
    for (let i = 0; i < 27; i++) {
      const leg = i >= 25;
      L[i * 4] += -x * M / ASPECT + rnd() * 2 * n; L[i * 4 + 1] += (leg ? 0 : -y * M) + rnd() * 2 * n;
      W[i * 3 + 2] += rnd() * 0.02;
      if (o.hideLegs && i >= 23) L[i * 4 + 3] = 0.1;
    }
    const gone = o.gone && t >= o.gone[0] && t < o.gone[1];
    return { t: t * 1000, aspect: ASPECT, lm: gone ? null : L, world: gone ? null : W };
  };
  const cal = new Calibrator();
  let c: Calibration | null = o.cal ?? null, engine: GestureEngine | null = null;
  const out: { name: string; t: number; ev: GestureEvent }[] = [];
  for (let i = 0; i < total * fps; i++) {
    const f = frame(i / fps);
    if (!engine) { c ??= cal.push(f).result; if (c) { engine = new GestureEngine(c); engine.context = o.ctx ?? READY; } continue; }
    for (const ev of engine.update(f)) out.push({ name: ev.kind === 'lane' ? `lane${ev.lane}` : ev.action, t: i / fps, ev });
  }
  expect(c, 'calibrated').toBeTruthy();
  const names = out.map((e) => e.name);
  const delay = (name: string, onset: number) => { const e = out.find((q) => q.name === name && q.t >= onset); return e ? Math.round((e.t - onset) * 1000) : NaN; };
  return { names, out, delay, engine: engine! };
}
const jumpKeys = (t: number, h = 0.3): Key[] => [{ at: t, y: -0.12, dur: 0.22 }, { at: t + 0.2, y: h, dur: 0.38 }, { at: t + 0.6, y: 0, dur: 0.34 }];

describe('One-Euro filter', () => {
  it('is steady at rest and follows a fast movement within a few frames', () => {
    const f = new OneEuro();
    let spread = 0;
    for (let i = 0; i < 60; i++) { f.push(i % 2 ? 0.01 : -0.01, i * 16.7); if (i > 20) spread = Math.max(spread, Math.abs(f.x)); }
    expect(spread).toBeLessThan(0.006);
    for (let i = 0; i < 8; i++) f.push(i * 0.1, 1002 + i * 16.7);
    expect(f.x).toBeGreaterThan(0.5);
    expect(f.v).toBeGreaterThan(4);
  });
});

describe('calibration', () => {
  it('takes about 1.2 s of standing still and measures the body', () => {
    const r = play([], 3);
    expect(r.names).toEqual([]);
    expect(r.engine.calibration.u).toBeCloseTo(0.149, 2);
  });
  it('asks for the knees, then accepts the upper body only', () => {
    const c = new Calibrator();
    const lm = new Float32Array(33 * 4), world = new Float32Array(33 * 3);
    lm.set(stand.lm); world.set(stand.world);
    for (const i of [23, 24, 25, 26]) lm[i * 4 + 3] = 0.1;
    const at = (t: number) => c.push({ t, aspect: ASPECT, lm, world });
    expect(at(0).hint).toBe('knees');
    let got = null, t = 0;
    while (!got && t < 8000) got = at(t += 16).result;
    expect(t).toBeGreaterThan(5000); expect(t).toBeLessThan(5500);
  });
  it('rejects an empty picture and hidden shoulders', () => {
    expect(measure({ t: 0, aspect: 1, lm: null, world: null })).toBeNull();
    expect(new Calibrator().push({ t: 0, aspect: 1, lm: new Float32Array(132), world: null }).hint).toBe('nobody');
  });
});

for (const fps of [60, 30]) describe(`movements at ${fps} fps`, () => {
  it('side steps give absolute lanes soon after the push-off', () => {
    const r = play([{ at: 2, x: 0.5, dur: 0.4 }, { at: 3, x: 0, dur: 0.4 }, { at: 4, x: -0.5, dur: 0.4 }, { at: 5, x: 0.5, dur: 0.5 }], 6.5, { fps });
    expect(r.names.filter((n, i) => !(n === 'lane0' && i === 3))).toEqual(['lane1', 'lane0', 'lane-1', 'lane1']);
    for (const [n, t] of [['lane1', 2], ['lane0', 3], ['lane-1', 4]] as const) expect(r.delay(n, t)).toBeLessThanOrEqual(170);
  });
  it('jump fires once, before the top, and never as a duck', () => {
    const r = play([...jumpKeys(2), ...jumpKeys(3.6)], 5.5, { fps });
    expect(r.names).toEqual(['jump', 'jump']);
    expect(r.delay('jump', 2.2)).toBeLessThanOrEqual(200);
  });
  it('duck fires while going down and ends while coming up', () => {
    const r = play([{ at: 2, y: -0.45, dur: 0.35 }, { at: 3, y: 0, dur: 0.4 }], 4.5, { fps });
    expect(r.names).toEqual(['duck', 'duckEnd']);
    expect(r.delay('duck', 2)).toBeLessThanOrEqual(200);
    expect(r.delay('duckEnd', 3)).toBeLessThanOrEqual(270);
  });
  it('punch from hanging arms', () => {
    const r = play([{ at: 2, pose: punchR, dur: 0.25 }, { at: 2.35, pose: stand, dur: 0.3 }, { at: 3, pose: mirror(punchR), dur: 0.25 }, { at: 3.35, pose: stand, dur: 0.3 }], 4.5, { fps });
    expect(r.names).toEqual(['strike', 'strike']);
    expect(r.delay('strike', 2)).toBeLessThanOrEqual(170);
  });
  it('punch while the other hand comes up to guard', () => {
    const r = play([{ at: 2, pose: punch, dur: 0.25 }, { at: 2.7, pose: stand, dur: 0.35 }], 3.5, { fps });
    expect(r.names).toEqual(['strike']);
  });
  it('crossed arms are a shield, not a strike', () => {
    const r = play([{ at: 2, pose: shield, dur: 0.25 }, { at: 2.8, pose: stand, dur: 0.35 }, { at: 3.6, pose: shield, dur: 0.3 }], 4.5, { fps });
    expect(r.names).toEqual(['shield', 'shield']);
    expect(r.delay('shield', 2)).toBeLessThanOrEqual(240);
  });
  it('hands above the head mean nothing', () => {
    expect(play([{ at: 2, pose: compose(stand, turbo, turbo), dur: 0.4 }, { at: 3, pose: stand, dur: 0.4 }], 4, { fps }).names).toEqual([]);
  });
});

describe('robustness', () => {
  it('reports how long ago the movement began', () => {
    const e = play([{ at: 2, x: 0.5, dur: 0.4 }], 3).out[0];
    expect(e.ev.onsetMs).toBeGreaterThan(30);
    expect(e.ev.onsetMs).toBeLessThan((e.t - 2) * 1000 + 1);
  });
  it('ignores swaying, bobbing, a shallow dip and noisy landmarks', () => {
    const keys: Key[] = [];
    for (let i = 0; i < 6; i++) keys.push({ at: 2 + i * 0.6, x: i % 2 ? -0.06 : 0.06, dur: 0.6 }, { at: 2 + i * 0.6, y: i % 2 ? 0 : -0.05, dur: 0.3 });
    keys.push({ at: 6, y: -0.15, dur: 0.3 }, { at: 6.3, y: 0, dur: 0.3 });
    expect(play(keys, 7.5, { noise: 0.004 }).names).toEqual([]);
  });
  it('standing up from a duck is not a jump', () => {
    expect(play([{ at: 2, y: -0.5, dur: 0.3 }, { at: 2.8, y: 0, dur: 0.28 }], 4).names).toEqual(['duck', 'duckEnd']);
  });
  it('duck straight into a jump gives both', () => {
    expect(play([{ at: 2, y: -0.45, dur: 0.35 }, { at: 3, y: 0.3, dur: 0.45 }, { at: 3.5, y: 0, dur: 0.35 }], 4.5).names).toEqual(['duck', 'duckEnd', 'jump']);
  });
  it('raising the guard does nothing; a jab from guard is a strike', () => {
    const r = play([{ at: 2, pose: guard, dur: 0.3 }, { at: 3, pose: jabFromGuard, dur: 0.14 }, { at: 3.2, pose: guard, dur: 0.18 }], 4);
    expect(r.names).toEqual(['strike']);
  });
  it('works with only the upper body in view', () => {
    const r = play([{ at: 7, x: 0.4, dur: 0.4 }, { at: 8, x: 0, dur: 0.4 }, ...jumpKeys(9), { at: 11, y: -0.45, dur: 0.35 }, { at: 12, y: 0, dur: 0.4 }], 13.5, { hideLegs: true });
    expect(r.names).toEqual(['lane1', 'lane0', 'jump', 'duck', 'duckEnd']);
  });
  it('releases a duck when the player leaves, and recovers without ghost actions', () => {
    const r = play([{ at: 2, y: -0.45, dur: 0.35 }, { at: 3, y: 0, dur: 0.3 }, { at: 4.5, x: 0.5, dur: 0.4 }], 6, { gone: [2.6, 3.8] });
    expect(r.names).toEqual(['duck', 'duckEnd', 'lane1']);
  });
  it('follows a player who slowly creeps sideways', () => {
    expect(play([{ at: 2, x: 0.2, dur: 40 }], 45).names).toEqual([]);
  });
});

describe('punch / shield / ultra on real model output (6 sizes, positions and mirrorings each)', () => {
  type Name = 'person' | 'punch' | 'shield' | 'guard' | 'chest' | 'clasp' | 'ultra1' | 'ultra2';
  const V = variants as Record<Name, P[]>;
  /** From rest into the pose at t = 2, hold, back to rest at t = 3. */
  const run = (n: Name, i: number, ctx: GestureContext, fps: number, dur: number) =>
    play([{ at: 2, pose: V[n][i], dur }, { at: 3, pose: V.person[i], dur: 0.35 }], 4, { base: V.person[i], ctx, fps });
  const table: Record<string, Record<string, number>> = {};
  const sweep = (n: Name, ctx: GestureContext) => {
    const got: string[] = [], delays: number[] = [];
    for (let i = 0; i < 6; i++) for (const fps of [60, 30]) for (const dur of [0.18, 0.3, 0.45]) {
      const r = run(n, i, ctx, fps, dur);
      got.push([...r.names].sort().join('+') || '-');
      if (r.out[0]) delays.push((r.out[0].t - 2) * 1000);
    }
    const count: Record<string, number> = {};
    for (const g of got) count[g] = (count[g] ?? 0) + 1;
    const key = `${n}/${ctx === READY ? 'ready' : ctx === SHOT ? 'shot' : 'empty'}`;
    table[key] = { ...count, medianMs: Math.round(delays.sort((a, b) => a - b)[delays.length >> 1] ?? NaN) };
    return got;
  };
  const cases: [Name, string, string, string][] = [
    // pose, laser ready, shot incoming, laser empty
    ['person', '-', '-', '-'], ['clasp', '-', '-', '-'], ['punch', 'strike', 'strike', 'strike'], ['shield', 'shield', 'shield', 'shield'],
    ['guard', '-', 'shield', 'shield'], ['chest', '-', 'shield', 'shield'], // open hands only block when there is something to block
    ['ultra1', 'ultra', 'shield', 'shield+ultra'], ['ultra2', 'ultra', 'shield', 'shield+ultra'],
  ];
  // Palms held out from the chest are close to a push: the laser is a fair reading there, a strike is not.
  const same = (n: Name, got: string, want: string) => got === want || (n === 'chest' && got.replace(/\+?ultra/, '') === want.replace('-', ''));
  for (const [n, ready, shot, empty] of cases) it(n, () => {
    for (const [ctx, want] of [[READY, ready], [SHOT, shot], [EMPTY, empty]] as const) {
      const got = sweep(n, ctx);
      expect.soft(got.filter((g) => !same(n, g, want)), `${n}, wanted ${want}: ${JSON.stringify(table)}`).toEqual([]);
    }
  });
  it('wind-up at the chest, then the push', () => {
    for (let i = 0; i < 6; i++) for (const wait of [0.05, 0.4]) for (const u of ['ultra1', 'ultra2'] as const) {
      const r = play([{ at: 2, pose: V.chest[i], dur: 0.25 }, { at: 2.25 + wait, pose: V[u][i], dur: 0.2 }, { at: 3.6, pose: V.person[i], dur: 0.35 }], 4.6, { base: V.person[i] });
      expect.soft(r.names.at(-1), `${u} ${i} ${wait} ${r.names}`).toBe('ultra');
      expect.soft(r.names.filter((n) => n !== 'shield'), `${u} ${i} ${wait}`).toEqual(['ultra']);
    }
  });
  it('natural pushes: hands at shoulder width, elbows a little bent, aimed low, quick in and out', () => {
    const mix = (a: P, b: P, k: number): P => ({ lm: a.lm.map((v, i) => v + (b.lm[i] - v) * k), world: a.world.map((v, i) => v + (b.world[i] - v) * k) });
    /** Moves both forearms: `out` and `down` in shoulder widths. */
    const shift = (p: P, out: number, down: number): P => {
      const o: P = { lm: [...p.lm], world: [...p.world] }, u = Math.hypot((p.lm[44] - p.lm[48]) * ASPECT, p.lm[45] - p.lm[49]);
      for (const [idx, s] of [[ARMS.L, 1], [ARMS.R, -1]] as const) for (const i of idx) { const w = i < 15 ? 0.5 : 1; o.lm[i * 4] += s * out * w * u / ASPECT; o.lm[i * 4 + 1] += down * w * u; o.world[i * 3] += s * out * w * 0.36; o.world[i * 3 + 1] += down * w * 0.36; }
      return o;
    };
    const kinds: Record<string, (i: number, u: 'ultra1' | 'ultra2') => [P, number]> = {
      plain: (i, u) => [V[u][i], 0.6], wide: (i, u) => [shift(V[u][i], 0.3, 0), 0.6], bent: (i, u) => [mix(V.chest[i], V[u][i], 0.85), 0.6],
      low: (i, u) => [shift(V[u][i], 0, 0.3), 0.6], quick: (i, u) => [V[u][i], 0.28], wideQuick: (i, u) => [shift(V[u][i], 0.25, 0), 0.3],
    };
    const tally: Record<string, string> = {};
    for (const k in kinds) { let ok = 0, n = 0; const bad: string[] = [];
      for (let i = 0; i < 6; i++) for (const u of ['ultra1', 'ultra2'] as const) for (const fps of [30, 60]) {
        const [pose, hold] = kinds[k](i, u), r = play([{ at: 2, pose, dur: 0.22 }, { at: 2 + hold, pose: V.person[i], dur: 0.3 }], 3.6, { base: V.person[i], fps, noise: 0.003 });
        n++; if (r.names.filter(q => q === 'ultra').length === 1) ok++; else bad.push(r.names.join('+') || '-');
      }
      tally[k] = `${ok}/${n} ${bad.join(' ')}`; }
    console.log(tally);
    for (const k in tally) expect.soft(tally[k], k).toMatch(/^24\/24/);
  });
  it('one arm lagging behind the other, with noisy landmarks, still gives a single action', () => {
    const tally: Record<string, number> = {};
    for (const ctx of [READY, SHOT, EMPTY]) for (const n of ['ultra1', 'ultra2', 'shield', 'guard'] as const) {
      const want = n === 'guard' && ctx === READY ? '' : !n.startsWith('ultra') || ctx === SHOT ? 'shield' : ctx === READY ? 'ultra' : 'shield,ultra';
      for (let i = 0; i < 6; i++) for (const lag of [0.05, 0.1]) for (const left of [true, false]) {
        const a = V.person[i], b = V[n][i];
        const r = play([{ at: 2, pose: left ? compose(a, b, a) : compose(a, a, b), dur: 0.25 }, { at: 2 + lag, pose: b, dur: 0.25 }, { at: 3, pose: a, dur: 0.35 }], 4, { base: a, noise: 0.003, ctx });
        const k = `${n} lag ${lag}: ${r.names.join('+') || '-'}${[...r.names].sort().join() === want ? '' : ' WRONG'}`;
        tally[k] = (tally[k] ?? 0) + 1;
      }
    }
    expect(Object.keys(tally).filter((k) => k.includes('WRONG')), JSON.stringify(tally, null, 1)).toEqual([]);
  });
});
