/**
 * Landmarks -> game actions. Pure: no DOM, no clock, everything is driven by the capture time of each frame.
 *
 * Units: `u` = the player's own shoulder width (about 36 cm for an adult), so thresholds do not depend on
 * distance from the camera or on the player's size. x grows to the player's right, y grows upward.
 * Every trigger looks at position AND velocity, so it fires while the movement is starting.
 */
import type { Action, Lane } from '../../contracts';
import { OneEuro } from './filter';

/** Landmark indices of the MediaPipe pose model. */
export const LM = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26 } as const;

export interface PoseFrame {
  /** Capture time, ms. */
  t: number;
  aspect: number;
  /** 33 x (x, y, z, visibility), normalised, not mirrored; null = nobody found. */
  lm: Float32Array | null;
  /** 33 x (x, y, z) in metres. */
  world: Float32Array | null;
}
export interface Calibration {
  /** Torso centre, shoulder height, hip height: mirrored, y up, in image heights. */
  cx: number; ys: number; yh: number;
  /** Shoulder width in image heights. */
  u: number;
}
/** One held two-handed pose, in u: wrists above elbows, distance between hands (negative = crossed), height difference, height. */
export interface HandPose { rise: number; gap: number; level: number; y: number }
/** How one particular player does the two moves that are easiest to mix up. */
export interface Moves { ultra: HandPose; shield: HandPose }
export type GestureEvent =
  | { kind: 'lane'; lane: Lane; onsetMs: number }
  | { kind: 'action'; action: Exclude<Action, 'left' | 'right'>; onsetMs: number };

export const TUNE = {
  laneIn: 0.55, laneOut: 0.30, laneLook: 0.08, laneKickV: 2.4, laneKickX: 0.14,
  jumpV: 2.4, jumpPred: 0.22, jumpLook: 0.10, jumpRefractory: 450,
  duckIn: 0.86, duckMin: 0.33, duckHard: 0.66, duckLanding: 0.78, duckOut: 0.40, duckLook: 0.08,
  strikeV: 5.0, strikeZone: -0.95, zWeight: 0.6,
  shieldLook: 0.05, bent: -0.5,
/** Push at the camera: hands level with the elbows (`rise`), a cue that needs no depth. Guard and folded arms are far above, hanging arms far below. */
  pushRise: 0.27, pushRiseLow: -0.55, pushTrust: 0.03, crossed: -0.28, reachGap: 1.35, reachLevel: 0.42, reachLow: -1.24, reachHigh: 0.5, reachHold: 110, reachSpeed: 7, blind: 160, oneMove: 300, strikeWait: 65,
  /** true = no wait while the laser is empty and no shot is coming: punches ~65 ms faster, but two-handed moves may add a strike. */
  fastStrikeWhenIdle: false,
  lostMs: 300,
};
const METRE = 1 / 0.36;
const VIS = 0.5;

export interface Body { x: number; ys: number; yh: number; sw: number; hips: boolean; knees: boolean; nose: number }
/** Torso measurements in calibration space; null when the shoulders are not reliably visible. */
export function measure(f: PoseFrame): Body | null {
  const l = f.lm;
  if (!l) return null;
  const X = (i: number) => (1 - l[i * 4]) * f.aspect, Y = (i: number) => 1 - l[i * 4 + 1], V = (i: number) => l[i * 4 + 3];
  if (V(LM.lSh) < VIS || V(LM.rSh) < VIS) return null;
  const sx = (X(LM.lSh) + X(LM.rSh)) / 2, ys = (Y(LM.lSh) + Y(LM.rSh)) / 2;
  const sw = Math.hypot(X(LM.lSh) - X(LM.rSh), Y(LM.lSh) - Y(LM.rSh));
  const hips = V(LM.lHip) > VIS && V(LM.rHip) > VIS && Y(LM.lHip) > -0.05 && Y(LM.rHip) > -0.05;
  const hx = (X(LM.lHip) + X(LM.rHip)) / 2, yh = (Y(LM.lHip) + Y(LM.rHip)) / 2;
  const knees = [LM.lKn, LM.rKn].every((i) => V(i) > VIS && Y(i) > 0.01);
  return { x: hips ? (sx + hx) / 2 : sx, ys, yh: hips ? yh : ys, sw, hips, knees, nose: Y(LM.nose) };
}

// ───────────────────────── calibration
export type CalHint = 'nobody' | 'center' | 'closer' | 'back' | 'knees' | 'still' | 'ok';
/** Wants ~1.2 s of standing still in the middle. Knees are preferred, but only waited for a few seconds. */
export class Calibrator {
  private s: { t: number; b: Body }[] = [];
  private kneesSince = NaN;
  constructor(private readonly holdMs = 1200, private readonly kneeWaitMs = 4000) {}

  push(f: PoseFrame): { hint: CalHint; progress: number; result: Calibration | null } {
    const b = measure(f);
    const fail = (hint: CalHint) => { this.s = []; return { hint, progress: 0, result: null }; };
    if (!b) return fail('nobody');
    if (Math.abs(b.x / f.aspect - 0.5) > 0.16) return fail('center');
    if (b.sw < 0.07) return fail('closer');
    if (b.sw > 0.55 || b.nose > 1) return fail('back');
    if (!b.knees) {
      if (Number.isNaN(this.kneesSince)) this.kneesSince = f.t;
      if (f.t - this.kneesSince < this.kneeWaitMs) return fail('knees');
    }
    const a = this.s[0]?.b;
    if (a && (Math.abs(b.x - a.x) > a.sw * 0.2 || Math.abs(b.ys - a.ys) > a.sw * 0.2 || a.hips !== b.hips)) return fail('still');
    this.s.push({ t: f.t, b });
    const progress = Math.min(1, (f.t - this.s[0].t) / this.holdMs);
    if (progress < 1 || this.s.length < 8) return { hint: 'ok', progress, result: null };
    const med = (k: 'x' | 'ys' | 'yh' | 'sw') => this.s.map((q) => q.b[k]).sort((p, q) => p - q)[this.s.length >> 1];
    return { hint: 'ok', progress: 1, result: { cx: med('x'), ys: med('ys'), yh: med('yh'), u: med('sw') } };
  }
}

// ───────────────────────── signals
/** A filtered signal that remembers when its current movement began. */
class Signal {
  private f = new OneEuro();
  private hist: { t: number; v: number }[] = [];
  get x() { return this.f.x; }
  get v() { return this.f.v; }
  push(x: number, t: number) {
    this.f.push(x, t);
    this.hist.push({ t, v: this.f.v });
    if (this.hist.length > 40) this.hist.shift();
  }
  at(look: number) { return this.f.x + this.f.v * look; }
  /** ms since the velocity last rose above 15 % of its present value, i.e. since the movement began. */
  onset(t: number): number {
    const v = this.f.v, h = this.hist;
    let i = h.length - 1;
    while (i > 0 && h[i - 1].v * Math.sign(v) > Math.abs(v) * 0.15) i--;
    return Math.min(300, Math.max(0, t - (h[i]?.t ?? t)));
  }
  reset() { this.f.reset(); this.hist = []; }
}

class Arm {
  /** Wrist relative to the middle of the shoulders, units of u; z = toward the camera. */
  x = new Signal(); y = new Signal(); z = new Signal();
  /** Distance wrist - own shoulder. */
  ext = new Signal();
  /** Arm straight at the camera (> 1.2) or folded (< -0.5); see reachScore. */
  reach = new Signal();
  /** Wrist above elbow in the picture, in u. */
  rise = new Signal(); lastT = -1e9;
  speed = 0; seen = false; elbowBelow = false;
  armed = true; firedAt = -1e9; peakExt = 0; pendingT = -1e9; candT = NaN; candOnset = 0; prev = 0;
  reset() { this.x.reset(); this.y.reset(); this.z.reset(); this.ext.reset(); this.reach.reset(); this.rise.reset(); this.speed = 0; this.seen = false; }
}

/**
 * Is this arm stretched toward the camera? Depth alone does not tell (a fist held at the chest looks almost as near as
 * a punch), but three other cues do, measured on real model output:
 *                 elbow angle   wrist above elbow   wrist - shoulder
 *   both palms out  124..143       -0.38..0.12         1.11..1.33
 *   crossed, guard,  80..108        0.30..0.69         0.79..0.95
 *   hands at chest
 */
export function reachScore(elbowDeg: number, rise: number, ext: number): number {
  const c = (v: number) => Math.max(-3, Math.min(3, v));
  return c((elbowDeg - 116) / 12) + c((0.22 - rise) / 0.15) + c((ext - 1.02) / 0.1);
}

export interface GestureContext { ultraReady: boolean; shotIncoming: boolean }

/** How unlike two hand poses are; about 1 is the spread of one person repeating the same move. */
export const poseDistance = (a: HandPose, b: HandPose) => Math.hypot((a.rise - b.rise) / 0.2, (a.gap - b.gap) / 0.35, (a.y - b.y) / 0.4);

export type LearnHint = 'show' | 'hold' | 'same' | 'done';
/** Watches one held pose until it is steady for a moment, then returns its median. Never learns a resting pose or two moves alike. */
export class MoveLearner {
  private s: HandPose[] = []; private ms = 0; private last = NaN;
  constructor(private readonly kind: keyof Moves, private readonly other: HandPose | null = null, private readonly holdMs = 800) {}
  push(p: HandPose | null, speed: number, t: number): { hint: LearnHint; progress: number; result: HandPose | null } {
    const dt = Math.min(60, t - (Number.isNaN(this.last) ? t : this.last)); this.last = t;
    const up = p && p.y > -1.25 && p.y < 0.6 && p.level < 0.6 && (this.kind === 'ultra' ? p.rise > -0.6 && p.rise < 0.5 && p.gap > -0.5 && p.gap < 1.3 : p.rise > 0 && p.gap < 0.6);
    const mid = this.s.length ? this.median() : null, steady = up && speed < 5.5 && (!mid || poseDistance(p, mid) < 1.4);
    if (!up || !steady) { this.ms -= dt * 0.8; if (this.ms <= 0) { this.ms = 0; this.s = []; } return { hint: up ? 'hold' : 'show', progress: this.ms / this.holdMs, result: null }; }
    if (this.other && poseDistance(p, this.other) < 1.5) { this.ms = 0; this.s = []; return { hint: 'same', progress: 0, result: null }; }
    this.s.push({ ...p }); this.ms += dt;
    const done = this.ms >= this.holdMs && this.s.length >= 8;
    return { hint: done ? 'done' : 'hold', progress: Math.min(1, this.ms / this.holdMs), result: done ? this.median() : null };
  }
  private median(): HandPose { const m = (k: keyof HandPose) => { const a = this.s.map(q => q[k]).sort((x, y) => x - y); return a[a.length >> 1]; }; return { rise: m('rise'), gap: m('gap'), level: m('level'), y: m('y') }; }
}

// ───────────────────────── engine
export class GestureEngine {
  lane: Lane = 0;
  ducking = false;
  lost = false;
  /** Torso offset in lanes-ish units, for UI and debugging. */
  readonly debug = { dx: 0, vx: 0, dy: 0, vy: 0, drop: 0, armSpeed: [0, 0] };

  private readonly c: Calibration;
  private X = new Signal(); private S = new Signal(); private H = new Signal();
  private arms = [new Arm(), new Arm()] as const;
  private lastT = NaN; private lastSeen = NaN; private freshT = NaN;
  private hadHips = false;
  private jumpArmed = true; private jumpT = -1e9; private airborne = false; private landT = -1e9;
  /** Where the torso last rested; a push-off is measured from here. */
  private restX = 0;
  private duckT = 0; private duckArmed = true; private duckEndT = -1e9;
  private shieldArmed = true; private shieldFrames = 0; private shieldSince = 0;
  private ultraArmed = true; private emptyArmed = true; private reachMs = 0; private reachT = -1e9; private ultraT = -1e9;
  private shieldT = -1e9; private strikeT = -1e9;
  private moveT = 0; private calmT = 0;
  /** Set by the game every frame. */
  context: GestureContext = { ultraReady: false, shotIncoming: false };

  /** The two hands right now, for learning a player's own moves; null while either is out of sight. */
  hands: HandPose | null = null;
  constructor(cal: Calibration, public moves: Moves | null = null) { this.c = { ...cal }; }
  get calibration(): Calibration { return { ...this.c }; }

  update(f: PoseFrame): GestureEvent[] {
    const out: GestureEvent[] = [];
    const t = f.t;
    if (!(t > this.lastT) && !Number.isNaN(this.lastT)) return out;
    const b = measure(f);
    if (Number.isNaN(this.lastSeen)) this.lastSeen = this.freshT = t;
    this.lastT = t;
    // A torso cannot move a body width between two frames: the tracker jumped to something else.
    const jumped = b && this.X.x !== 0 && t - this.lastSeen < 120 && Math.abs((b.x - this.c.cx) / this.c.u - this.X.x) > 1.6;
    if (!b || b.sw < this.c.u * 0.25) {
      if (t - this.lastSeen > TUNE.lostMs && !this.lost) {
        this.lost = true;
        if (this.ducking) { this.ducking = false; this.duckEndT = t; out.push({ kind: 'action', action: 'duckEnd', onsetMs: 0 }); }
      }
      return out;
    }
    if (this.lost || jumped || t - this.lastSeen > 200) { this.resetSignals(); this.freshT = t; }
    this.lost = false;
    this.lastSeen = t;
    if (b.hips !== this.hadHips) { this.X.reset(); this.H.reset(); this.hadHips = b.hips; this.freshT = t; }

    const { c } = this;
    this.X.push((b.x - c.cx) / c.u, t);
    this.S.push((b.ys - c.ys) / c.u, t);
    this.H.push(b.hips ? (b.yh - c.yh) / c.u : 0, t);
    this.pushArms(f, b, t);
    const settled = t - this.freshT > 80; // velocities are meaningless right after a reset

    this.stepLane(t, settled, out);
    this.stepVertical(t, b.hips, settled, out);
    if (settled) this.stepArms(t, out);
    this.drift(b, t);

    const d = this.debug;
    d.dx = this.X.x; d.vx = this.X.v; d.dy = this.S.x; d.vy = this.S.v; d.drop = -this.S.x;
    d.armSpeed[0] = this.arms[0].speed; d.armSpeed[1] = this.arms[1].speed;
    return out;
  }

  private stepLane(t: number, settled: boolean, out: GestureEvent[]) {
    const T = TUNE, x = this.X.x, v = settled ? this.X.v : 0, p = x + v * T.laneLook;
    let lane = this.lane;
    if (Math.abs(v) < 0.7) this.restX = x;
    // A decisive push off counts before the distance is covered.
    const push = (s: 1 | -1) => v * s > T.laneKickV && (x - this.restX) * s > T.laneKickX;
    const enter = (s: 1 | -1) => (p * s > T.laneIn && v * s > -1) || (push(s) && x * s > T.laneKickX);
    if (lane === 0) {
      if (enter(1)) lane = 1; else if (enter(-1)) lane = -1;
    } else {
      const side = lane, back = -side as 1 | -1;
      if (enter(back)) lane = back;
      else if (p * side < T.laneOut || (push(back) && (this.restX - x) * side > 0.15 * this.restX * side)) lane = 0;
    }
    if (lane !== this.lane) { this.lane = lane; out.push({ kind: 'lane', lane, onsetMs: this.X.onset(t) }); }
  }

  private stepVertical(t: number, hips: boolean, settled: boolean, out: GestureEvent[]) {
    const T = TUNE;
    // Shoulders and hips must rise together: a shrug or raised arms move only the shoulders.
    const d = hips ? (this.S.x + this.H.x) / 2 : this.S.x;
    const v = !settled ? 0 : hips ? Math.min(this.S.v, this.H.v) : this.S.v;

    if (this.airborne && t - this.jumpT > 150 && (d < 0.05 || t - this.jumpT > 1200)) { this.airborne = false; this.landT = t; }
    if (!this.jumpArmed && t - this.jumpT > T.jumpRefractory && !this.airborne && v < 1.2) this.jumpArmed = true;
    if (this.jumpArmed) {
      // Standing up from a duck is also a fast rise, but it ends at standing height.
      const fromDuck = this.ducking || t - this.duckEndT < 350;
      const go = fromDuck ? d > 0.15 && v > T.jumpV * 0.8 : v > T.jumpV && d > -0.35 && d + v * T.jumpLook > T.jumpPred;
      if (go) {
        this.jumpArmed = false; this.jumpT = t; this.airborne = true;
        if (this.ducking) this.endDuck(t, out);
        out.push({ kind: 'action', action: 'jump', onsetMs: this.S.onset(t) });
      }
    }

    const drop = -this.S.x, vd = settled ? -this.S.v : 0, p = drop + vd * T.duckLook;
    if (!this.ducking) {
      if (drop < T.duckMin) this.duckArmed = true;
      const landing = this.airborne || t - this.landT < 300; // knees give on landing
      const go = this.duckArmed && vd > -0.5 && (landing ? drop > T.duckLanding : drop > T.duckHard || (drop > T.duckMin && p > T.duckIn));
      if (go) {
        this.ducking = true; this.duckArmed = false; this.duckT = t; this.airborne = false;
        out.push({ kind: 'action', action: 'duck', onsetMs: this.S.onset(t) });
      }
    } else if (t - this.duckT > 120 && p < T.duckOut) this.endDuck(t, out);
    else if (t - this.duckT > 4000 && Math.abs(vd) < 0.3) {
      // Nobody squats for 4 s: the player or the camera moved. Take this as the new standing height.
      this.c.ys -= drop * this.c.u; this.c.yh += this.H.x * this.c.u;
      this.S.reset(); this.H.reset(); this.freshT = t;
      this.endDuck(t, out);
    }
  }
  private endDuck(t: number, out: GestureEvent[]) {
    this.ducking = false; this.duckEndT = t;
    out.push({ kind: 'action', action: 'duckEnd', onsetMs: this.S.v > 0 ? this.S.onset(t) : 0 });
  }

  private pushArms(f: PoseFrame, b: Body, t: number) {
    const l = f.lm!, w = f.world, u = this.c.u;
    const mx = (1 - (l[LM.lSh * 4] + l[LM.rSh * 4]) / 2) * f.aspect;
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i], wr = LM.lWr + i, el = LM.lEl + i, sh = LM.lSh + i;
      if (l[wr * 4 + 3] < 0.35) { if (a.seen && t - a.lastT < TUNE.blind) continue; /* a blink of the tracker: keep the last position */ if (a.seen) { const { armed, firedAt } = a; a.reset(); a.armed = armed; a.firedAt = firedAt; } continue; }
      a.seen = true; a.lastT = t;
      const yw = 1 - l[wr * 4 + 1];
      a.x.push(((1 - l[wr * 4]) * f.aspect - mx) / u, t);
      a.y.push((yw - b.ys) / u, t);
      a.rise.push((yw - (1 - l[el * 4 + 1])) / u, t);
      a.elbowBelow = 1 - l[el * 4 + 1] < yw + 0.1 * u;
      if (w) {
        const o = wr * 3, s = sh * 3;
        a.z.push(((w[LM.lSh * 3 + 2] + w[LM.rSh * 3 + 2]) / 2 - w[o + 2]) * METRE, t);
        const e = el * 3, D = (p: number, q: number) => Math.hypot(w[p] - w[q], w[p + 1] - w[q + 1], w[p + 2] - w[q + 2]);
        const up = D(s, e), fore = D(e, o), all = D(s, o);
        const cos = (up * up + fore * fore - all * all) / (2 * up * fore || 1);
        const elbow = Math.acos(Math.max(-1, Math.min(1, cos))) * 57.2958;
        a.ext.push(all * METRE, t);
        a.reach.push(reachScore(elbow, (yw - (1 - l[el * 4 + 1])) / u, all * METRE), t);
      }
      a.prev = a.speed;
      a.speed = Math.hypot(a.x.v, a.y.v, a.z.v * TUNE.zWeight);
    }
  }

  private stepArms(t: number, out: GestureEvent[]) {
    const T = TUNE, [L, R] = this.arms, both = L.seen && R.seen;

    const { ultraReady, shotIncoming } = this.context;
    if (Math.max(L.speed, R.speed) < 1.5) this.calmT = t;
    else if (t - this.calmT < 40) this.moveT = this.calmT;
    const age = () => Math.min(400, t - this.moveT);

    // Two-handed gestures. Folded arms = shield; both arms straight at the camera = ultra.
    let shielding = false, reaching = false, guarding = false;
    this.hands = null;
    if (both) {
      const k = T.shieldLook;
      // R is the player's right hand, on the +x side; negative gap = crossed.
      const gap = R.x.at(k) - L.x.at(k), top = Math.max(L.y.x, R.y.x), low = Math.min(L.y.x, R.y.x);
      const inBox = (a: Arm) => {
        const x = a.x.at(k), y = a.y.at(k);
        return Math.abs(x) < 0.85 && y > -0.95 && y < 0.6 && a.y.at(0.1) < 0.9 && a.elbowBelow;
      };
      const straight = Math.min(L.reach.x, R.reach.x), bent = (L.reach.at(k) + R.reach.at(k)) / 2 < T.bent;
      const rise = Math.max((L.rise.x + R.rise.x) / 2, (L.rise.at(0.07) + R.rise.at(0.07)) / 2), trust = Math.max(-4, Math.min(4, (L.reach.x + R.reach.x) / 2));
      reaching = rise < T.pushRise + T.pushTrust * trust && rise > T.pushRiseLow && gap > T.crossed && gap < T.reachGap - 1.5 * (top - low) // the further apart, the more level they must be: a punch is neither
        && low > T.reachLow && top < T.reachHigh && top - low < T.reachLevel;
      // A player who has shown their own moves is compared with those first; the general rules cover the rest.
      const now = this.hands = { rise: (L.rise.x + R.rise.x) / 2, gap: R.x.x - L.x.x, level: top - low, y: (top + low) / 2 }, own = this.moves;
      const dPush = own ? poseDistance(now, own.ultra) : 9, dCross = own ? poseDistance(now, own.shield) : 9;
      const ownCross = dCross < 1.3 && dCross < dPush * 0.8;
      if (own) reaching = ownCross ? false : reaching || (dPush < 1.5 && dPush < dCross && now.level < own.ultra.level + 0.3);
      // Evidence builds up while the pose holds and drains slower than it came, so one bad frame does not undo it.
      const step = Math.min(50, t - this.reachT); this.reachT = t;
      this.reachMs = reaching && Math.max(L.speed, R.speed) < T.reachSpeed ? Math.min(200, this.reachMs + step) : Math.max(0, this.reachMs - step * 0.7);
      const ultra = reaching && this.reachMs >= T.reachHold;

      // Level hands: in a punch the other fist stays clearly lower.
      const boxed = inBox(L) && inBox(R) && gap < 0.75 && Math.abs(L.y.at(k) - R.y.at(k)) < 0.25;
      // The laser is only possible when charged and when nothing needs blocking; otherwise two hands always mean shield.
      const laser = ultraReady && !shotIncoming;
      // With no shot to block, open hands in front are a push on its way; the shield can wait until there is something to block.
      const crossed = ownCross || (gap < -0.2 && rise > T.pushRise && !(dPush < 1.2 && dPush < dCross));
      shielding = laser ? (boxed || ownCross) && crossed : boxed || ownCross || ultra;
      this.shieldFrames = shielding ? this.shieldFrames + 1 : 0;
      if (!shielding) this.shieldSince = t;
      guarding = boxed;
      const sure = !laser || t - this.shieldSince >= 90; // hands also cross for a moment on their way into a push
      if (this.shieldFrames >= 2 && sure && this.shieldArmed && t - this.strikeT > T.oneMove) {
        this.shieldArmed = false; this.shieldT = t;
        if (!bent) this.ultraArmed = false; // this very push has been spent as a shield
        out.push({ kind: 'action', action: 'shield', onsetMs: Math.max(L.y.onset(t), R.y.onset(t)) });
      } else if ((gap > 1.05 && !reaching) || low < -1.2 || top > 0.9 || (shotIncoming && t - this.ultraT > 500 && t - this.shieldT > 500 && this.ultraT > this.shieldT)) {
        this.shieldArmed = true;
      }

      if (ultra && !ultraReady && !shotIncoming && this.emptyArmed) {
        // Blocked as a shield, but the player asked for the laser: the game answers that it is still charging.
        this.emptyArmed = this.ultraArmed = false;
        out.push({ kind: 'action', action: 'ultra', onsetMs: age() });
      } else if (!reaching && (straight < 0 || low < -1.2)) this.emptyArmed = true;
      if (ultra && laser && this.ultraArmed && !this.airborne && t - this.shieldT > T.oneMove - 50) {
        this.ultraArmed = false; this.ultraT = t;
        this.shieldArmed = false; // pulling the hands back is not a shield
        out.push({ kind: 'action', action: 'ultra', onsetMs: age() });
      } else if (!reaching && t - Math.max(this.strikeT, this.ultraT, this.shieldT) > T.oneMove && (straight < 0 || low < -1.2 || gap > 1.05)) {
        this.ultraArmed = true;
      }
    }

    /** Fire arm `a`. */
    const strike = (a: Arm, onset = -1) => {
      a.armed = false; a.firedAt = t; a.peakExt = a.ext.x; a.pendingT = -1e9; a.candT = NaN;
      this.strikeT = t; // a push that began with one hand may still become the laser
      const fastest = [a.x, a.y, a.z].reduce((p, q) => (Math.abs(q.v) > Math.abs(p.v) ? q : p));
      out.push({ kind: 'action', action: 'strike', onsetMs: onset < 0 ? fastest.onset(t) : onset });
    };
    // Strike: one arm shoots out while the other does something else.
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i], o = this.arms[1 - i];
      if (!a.seen) continue;
      if (!a.armed) {
        a.peakExt = Math.max(a.peakExt, a.ext.x);
        const back = a.ext.x < a.peakExt - 0.35 || a.y.x < T.strikeZone - 0.1, since = t - a.firedAt;
        if (since > 180 && a.speed < 2.5 && (back || since > 700)) a.armed = true;
        continue;
      }
      const blocked = shielding || guarding || reaching || t - Math.max(this.shieldT, this.ultraT) < T.oneMove;
      if (blocked) { a.candT = NaN; a.pendingT = -1e9; continue; }
      // Is the other hand joining in? Then it is a shield, a push or a jump. People never start both at the same instant.
      const along = o.x.v * a.x.v + o.y.v * a.y.v + o.z.v * a.z.v * T.zWeight ** 2;
      const joining = o.seen && o.speed > 1.5 && (o.y.v > 0.4 * o.speed || along > 0.3 * o.speed * a.speed);
      if (joining && !Number.isNaN(a.candT)) { a.candT = NaN; a.pendingT = t; }
      if (t - a.candT >= T.strikeWait) { strike(a, Math.min(300, a.candOnset + t - a.candT)); continue; }
      // Punch with one hand while the other comes up to guard: wait until they settle at different heights.
      if (t - a.pendingT < 250 && a.speed < 3.5 && o.speed < 3.5 && o.speed <= o.prev && !this.airborne
        && a.y.x > -0.35 && a.y.x < 0.8 && o.seen && o.y.x < a.y.x - 0.3 && o.y.x > -0.95) { strike(a); continue; }
      if (a.speed < T.strikeV) continue;
      const v = a.speed;
      const inZone = a.y.at(0.05) > T.strikeZone;
      const outward = a.ext.v > 0.15 * v || a.y.v > 0.4 * v || a.z.v > 0.4 * v;
      const dropping = a.y.v < -0.5 * v && a.z.v < 0.5 * v, pullBack = a.z.v * T.zWeight < -0.4 * v;
      if (!inZone || !outward || dropping || pullBack) continue;
      if (joining) { a.pendingT = t; continue; }
      // Wait for a possible second hand, so that one movement gives one action.
      if (T.fastStrikeWhenIdle && !ultraReady && !shotIncoming) strike(a);
      else if (Number.isNaN(a.candT)) {
        a.candT = t;
        a.candOnset = Math.max(...[a.x, a.y, a.z].filter((q) => Math.abs(q.v) > 0.5 * v).map((q) => q.onset(t)), 0);
      }
    }
  }

  /** People creep forward and sideways while playing: follow slowly, only while they stand quietly. */
  private driftT = NaN;
  private drift(b: Body, t: number) {
    const dt = Math.min(0.1, (t - (this.driftT || t)) / 1000);
    this.driftT = t;
    const { c } = this;
    const quiet = Math.abs(this.X.v) < 0.35 && Math.abs(this.S.v) < 0.35 && !this.ducking && !this.airborne;
    if (!quiet || dt <= 0) return;
    if (Math.abs(this.S.x) < 0.4) {
      const k = dt / 5;
      c.ys += (b.ys - c.ys) * k;
      if (b.hips) c.yh += (b.yh - c.yh) * k;
    }
    if (this.lane === 0 && Math.abs(this.X.x) < 0.3) c.cx += (b.x - c.cx) * (dt / 12);
    if (b.sw > c.u * 0.8 && b.sw < c.u * 1.3) c.u += (b.sw - c.u) * (dt / 12);
  }

  private resetSignals() { this.X.reset(); this.S.reset(); this.H.reset(); this.arms.forEach((a) => a.reset()); this.shieldFrames = 0; }
}
