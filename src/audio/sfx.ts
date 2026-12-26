/** One-shot effects. Pitched ones stay in D major; noisy ones get a little random variation. */
import type { Sfx, Song } from '../contracts.ts';
import type { Graph } from './graph.ts';
import { hz, noise, tone, type NoiseOpts, type Out, type ToneOpts } from './synth.ts';

interface Spec {
  /** Seconds the effect is allowed to last. */
  len: number;
  /** Simultaneous voices. */
  max: number;
  /** Level trim. */
  gain: number;
  /** How far the music dips (1 = not at all). */
  duck: number;
  verb: number;
}

const spec = (len: number, gain = 1, max = 3, duck = 1, verb = 0.12): Spec => ({ len, gain, max, duck, verb });

export const SFX: Record<Sfx, Spec> = {
  orb: spec(0.18, 0.49, 3, 1, 0.1),
  jump: spec(0.22, 1.87),
  land: spec(0.18, 0.59),
  lane: spec(0.12, 0.78),
  slide: spec(0.36, 0.98),
  slam: spec(0.42, 1, 2, 0.75),
  strike: spec(0.22, 1.71),
  smash: spec(0.48, 1.21, 3, 0.65),
  chain: spec(0.65, 1.8, 4, 0.7, 0.2),
  stomp: spec(0.4, 0.81, 3, 0.75),
  shield: spec(0.42, 1.41),
  parry: spec(0.65, 0.83, 2, 0.7, 0.3),
  perfect: spec(0.8, 1, 2, 0.8, 0.35),
  shot: spec(0.26, 1.2),
  nearmiss: spec(0.3, 1.26),
  hurt: spec(0.5, 1.11, 2, 0.5),
  die: spec(1.2, 0.69, 1, 0.35),
  ultraReady: spec(0.55, 1, 1, 0.8, 0.25),
  ultra: spec(1.9, 1, 1, 0.35, 0.15),
  clang: spec(0.35, 0.6, 3, 0.75, 0.15),
  bruteDie: spec(1.1, 0.83, 2, 0.55, 0.25),
  revive: spec(1.6, 0.58, 1, 0.6, 0.25),
  multUp: spec(0.2, 1.14, 1, 1, 0.15),
  bossRoar: spec(1.45, 1, 1, 0.45, 0.3),
  bossHit: spec(0.5, 0.69, 3, 0.6),
  bossDie: spec(2.9, 1, 1, 0.3, 0.3),
  win: spec(2.2, 1, 1, 0.35, 0.3),
  ui: spec(0.1, 0.65),
  hop: spec(0.2, 1.3),
  rescue: spec(0.8, 0.64, 2, 0.75, 0.3),
  lunge: spec(1.45, 1, 1, 0.75, 0.2),
  rage: spec(1.8, 0.85, 1, 0.45, 0.3),
  wave: spec(1, 1, 2, 0.65, 0.2),
  sweep: spec(1.45, 0.78, 1, 0.75, 0.2),
  rayAim: spec(1.4, 1.2, 2, 1, 0.15),
  ray: spec(0.8, 0.72, 2, 0.7, 0.15),
  lift: spec(0.85, 0.56, 2, 1, 0.25),
  cargo: spec(0.75, 0.45, 2, 1, 0.15),
  count: spec(0.22, 0.76, 2, 0.8),
  checkpoint: spec(0.85, 1.2, 1, 0.75, 0.35),
};

/** The Weaver arrives 2.4 beats after `lunge` starts; a punch reaches her from half a beat before that. */
const LUNGE_PEAK = 1.85;
/** Beats from the start of `sweep` until the legs pass over his head. */
const SWEEP_PEAK = 2.4;
/** Beats she takes to aim before `ray`. */
const RAY_AIM = 3;

const PENTA = [0, 2, 4, 7, 9];
/** D5 E5 F#5 A5 B5: the orb never goes higher. */
const ORB_RISE = [74, 76, 78, 81, 83];
const ORB_LOOP = [81, 78, 76, 78, 81, 83, 81, 78];
/** Degree `i` of D major pentatonic above midi `base` (a D). */
const penta = (base: number, i: number): number => base + PENTA[i % 5] + 12 * Math.floor(i / 5);
/** Long streaks keep shimmering at the top instead of climbing out of hearing. */
const capStep = (step: number, top: number): number => (step <= top ? step : top - 2 + ((step - top) % 3));

/** Builds effect `name` into `out`, starting at t. `spb` = seconds per beat of the music. */
export function playSfx(g: Graph, out: Out, name: Sfx, t: number, step: number, spb: number, song: Song): void {
  // ±3% on pitch/filter for the unpitched layers
  const v = 0.97 + Math.random() * 0.06;
  const T = (o: Omit<ToneOpts, 't'>, at = 0): void => tone(g, out, { ...o, t: t + at });
  const N = (o: Omit<NoiseOpts, 't'>, at = 0): void => noise(g, out, { ...o, t: t + at });
  const bell = (midi: number, dur: number, gain: number, at = 0): void => {
    T({ type: 'triangle', freq: hz(midi), dur, gain }, at);
    T({ freq: hz(midi) * 2.76, dur: dur * 0.45, gain: gain * 0.25 }, at);
  };
  const sweep = (from: number, to: number, dur: number, gain: number, q = 1.5, attack = 0.01, at = 0): void =>
    N({ dur, gain, attack, filter: { type: 'bandpass', freq: from * v, to: to * v, q } }, at);
  const thump = (from: number, to: number, dur: number, gain: number, at = 0): void =>
    T({ freq: from * v, to: to * v, glide: dur * 0.6, dur, gain, attack: 0.002 }, at);
  const crunch = (freq: number, dur: number, gain: number, at = 0): void =>
    N({ dur, gain, attack: 0.001, rate: 0.5 * v, filter: { type: 'lowpass', freq: freq * v, to: freq * 0.25 } }, at);

  switch (name) {
    case 'orb': {
      // climbs for five pickups, then circles gently inside D5..B5; eases about 4 dB over a streak
      const m = step < ORB_RISE.length ? ORB_RISE[step] : ORB_LOOP[(step - ORB_RISE.length) % ORB_LOOP.length];
      const g = Math.pow(10, (-4 * Math.min(step, 16)) / 16 / 20);
      T({ freq: hz(m), dur: 0.15, gain: 0.42 * g, attack: 0.008 });
      T({ type: 'triangle', freq: hz(m), dur: 0.11, gain: 0.12 * g, attack: 0.008, filter: { type: 'lowpass', freq: 2200 } });
      T({ freq: hz(m) * 2, dur: 0.07, gain: 0.04 * g, attack: 0.006 });
      break;
    }
    case 'jump':
      T({ type: 'square', freq: 260 * v, to: 620 * v, dur: 0.16, gain: 0.16, filter: { type: 'lowpass', freq: 2500 } });
      sweep(700, 2600, 0.18, 0.3);
      break;
    case 'land':
      thump(150, 55, 0.14, 0.6);
      crunch(1400, 0.1, 0.35);
      break;
    case 'lane':
      sweep(1200, 3600, 0.1, 0.55, 2, 0.02);
      break;
    case 'slide':
      sweep(2600, 500, 0.33, 0.6, 1.2, 0.03);
      N({ dur: 0.3, gain: 0.1, filter: { type: 'highpass', freq: 5000 * v } });
      break;
    case 'slam':
      sweep(3500, 300, 0.14, 0.45);
      thump(190, 38, 0.3, 0.8, 0.08);
      crunch(2200, 0.3, 0.55, 0.08);
      break;
    case 'strike':
      sweep(450, 3800, 0.19, 0.75, 2.2, 0.07);
      T({ type: 'sawtooth', freq: 110 * v, to: 260 * v, dur: 0.15, gain: 0.14, attack: 0.05, filter: { type: 'lowpass', freq: 1200 } });
      break;
    case 'smash':
      thump(210, 42, 0.3, 0.8);
      crunch(3800, 0.22, 0.75);
      T({ type: 'square', freq: 130 * v, to: 60, dur: 0.12, gain: 0.25 });
      bell(86 + PENTA[step % 5], 0.4, 0.28, 0.02);
      break;
    case 'chain': {
      thump(170, 50, 0.22, 0.6);
      // pins: a quick clatter of woody clicks
      for (let i = 0; i < 6; i++) {
        N({ dur: 0.05, gain: 0.5 - i * 0.05, attack: 0.001, filter: { type: 'bandpass', freq: (900 + Math.random() * 1800) * v, q: 5 } }, 0.02 + i * 0.033);
      }
      const k = capStep(step, 9);
      bell(penta(74, k), 0.4, 0.3, 0.04);
      bell(penta(74, k + 2), 0.45, 0.28, 0.11);
      break;
    }
    case 'stomp':
      thump(120, 34, 0.36, 0.85);
      crunch(1100, 0.3, 0.6);
      T({ type: 'square', freq: 300 * v, to: 90, dur: 0.09, gain: 0.2 });
      break;
    case 'shield':
      for (const [i, m] of [69, 74, 78, 81].entries()) {
        T({ type: 'triangle', freq: hz(m), to: hz(m + 12), glide: 0.12, dur: 0.3, gain: 0.17, attack: 0.02, vib: { rate: 18, depth: 30 } }, i * 0.025);
      }
      sweep(1500, 7000, 0.3, 0.2, 3, 0.1);
      break;
    case 'parry':
      // inharmonic partials = metal
      for (const [i, f] of [587, 1480, 2217, 3395].entries()) {
        T({ type: i < 2 ? 'square' : 'sine', freq: f * v, dur: 0.45 - i * 0.07, gain: 0.2 - i * 0.02 });
      }
      crunch(8000, 0.05, 0.5);
      for (let i = 0; i < 4; i++) T({ freq: hz(98 - i * 5 + (i === 2 ? 1 : 0)), dur: 0.14, gain: 0.14, attack: 0.09 }, 0.14 + i * 0.07);
      break;
    case 'perfect':
      for (const [i, m] of [74, 78, 81, 86, 90].entries()) bell(m, 0.6, 0.24, i * 0.035);
      N({ dur: 0.45, gain: 0.1, attack: 0.08, filter: { type: 'highpass', freq: 7500 } });
      break;
    case 'shot':
      T({ type: 'sawtooth', freq: 1900 * v, to: 280 * v, dur: 0.2, gain: 0.25, filter: { type: 'lowpass', freq: 5000, to: 1200 } });
      T({ type: 'square', freq: 950 * v, to: 140 * v, dur: 0.22, gain: 0.16 });
      break;
    case 'nearmiss':
      sweep(3200, 800, 0.26, 0.85, 3, 0.11);
      break;
    case 'hurt':
      thump(130, 40, 0.28, 0.85);
      crunch(900, 0.2, 0.6);
      T({ type: 'sawtooth', freq: hz(62) * v, to: hz(50), dur: 0.42, gain: 0.3, filter: { type: 'lowpass', freq: 1800, to: 400 } });
      T({ type: 'sawtooth', freq: hz(63) * v, to: hz(51), dur: 0.42, gain: 0.2, filter: { type: 'lowpass', freq: 1800, to: 400 } });
      break;
    case 'die':
      thump(140, 30, 0.5, 0.8);
      crunch(1500, 0.5, 0.5);
      for (const [i, m] of [69, 66, 62, 59].entries()) {
        T({ type: 'square', freq: hz(m), to: hz(m - (i === 3 ? 12 : 1)), dur: i === 3 ? 0.6 : 0.19, gain: 0.24, filter: { type: 'lowpass', freq: 2400 } }, 0.08 + i * 0.16);
      }
      break;
    case 'ultraReady':
      for (const [i, m] of [69, 74].entries()) {
        const d = i ? 0.38 : 0.16;
        T({ type: 'triangle', freq: hz(m), dur: d, gain: 0.34, attack: 0.02, hold: d * 0.3 }, i * 0.14);
        T({ freq: hz(m - 12), dur: d, gain: 0.2, attack: 0.02 }, i * 0.14);
      }
      break;
    case 'ultra': {
      const on = 0.18;
      // charge-up
      T({ type: 'sawtooth', freq: hz(50), to: hz(74), dur: on + 0.02, gain: 0.2, attack: on * 0.9, filter: { type: 'lowpass', freq: 600, to: 4000 } });
      sweep(500, 4500, on + 0.02, 0.4, 2, on * 0.9);
      // release, then 1.1 s of beam
      thump(180, 36, 0.5, 0.75, on);
      crunch(5000, 0.3, 0.45, on);
      const beam = (o: Omit<ToneOpts, 't' | 'dur' | 'attack' | 'hold'>): void => T({ ...o, dur: 1.5, attack: 0.025, hold: 1.07 }, on);
      beam({ freq: hz(38), gain: 0.42 });
      for (const [m, detune] of [[50, -10], [50, 12], [57, 6], [62, -7]] as const) {
        beam({ type: 'sawtooth', freq: hz(m), detune, gain: 0.11, vib: { rate: 31, depth: 22 }, filter: { type: 'lowpass', freq: 3200, to: 1800, q: 1.5 } });
      }
      N({ dur: 1.5, gain: 0.32, attack: 0.03, hold: 1.05, filter: { type: 'bandpass', freq: 1900 * v, to: 900, q: 0.8 } }, on);
      T({ type: 'triangle', freq: hz(86), to: hz(81), dur: 1.3, gain: 0.06, hold: 0.9, vib: { rate: 13, depth: 45 } }, on);
      // tail
      sweep(2500, 250, 0.6, 0.3, 1, 0.02, on + 1.08);
      break;
    }
    case 'clang':
      // low, damped, inharmonic: heavy plate that does not give
      for (const [i, f] of [196, 311, 523, 837].entries()) {
        T({ type: 'square', freq: f * v, dur: 0.3 - i * 0.05, gain: 0.22 - i * 0.035, attack: 0.001, filter: { type: 'lowpass', freq: 1700, to: 600 } });
      }
      thump(120, 60, 0.12, 0.55);
      crunch(2500, 0.05, 0.45);
      break;
    case 'bruteDie':
      thump(170, 30, 0.55, 0.85);
      crunch(3500, 0.45, 0.7);
      for (const [i, f] of [233, 392, 659, 988, 1480].entries()) {
        T({ type: 'square', freq: f * v, dur: 0.4, gain: 0.11, filter: { type: 'lowpass', freq: 3000, to: 900 } }, i * 0.045);
      }
      // plates raining down
      for (let i = 0; i < 9; i++) {
        N({ dur: 0.09, gain: 0.55 - i * 0.045, attack: 0.001, filter: { type: 'bandpass', freq: (700 + Math.random() * 3000) * v, q: 7 } }, 0.16 + i * 0.075 + Math.random() * 0.03);
      }
      thump(90, 32, 0.45, 0.6, 0.4);
      break;
    case 'revive': {
      // relay, then the big rotor spins up an octave and the district lights come on
      N({ dur: 0.02, gain: 0.5, attack: 0.001, filter: { type: 'bandpass', freq: 2600 * v, q: 2 } });
      thump(320, 110, 0.05, 0.4);
      for (const [type, m, gain] of [['sawtooth', 38, 0.3], ['sine', 50, 0.22]] as const) {
        T({ type, freq: hz(m), to: hz(m + 12), glide: 0.75, dur: 1.15, gain, attack: 0.25, hold: 0.45, filter: { type: 'lowpass', freq: 350, to: 1100, time: 0.75 } }, 0.02);
      }
      sweep(200, 900, 0.8, 0.16, 1.2, 0.55, 0.02);
      // D major, rolled upwards; lands with the "Turbina porneste" popup at 0.65 s
      for (const [i, m] of [62, 69, 78].entries()) {
        const at = 0.64 + i * 0.07;
        const dur = 0.94 - i * 0.07;
        T({ type: 'triangle', freq: hz(m), dur, gain: 0.2, attack: 0.04, hold: 0.25 }, at);
        T({ type: 'sawtooth', freq: hz(m), detune: 7, dur, gain: 0.05, attack: 0.07, hold: 0.2, filter: { type: 'lowpass', freq: 1200, to: 2600, time: 0.3 } }, at);
      }
      break;
    }
    case 'multUp':
      T({ freq: hz(81), dur: 0.1, gain: 0.16, attack: 0.008 });
      T({ freq: hz(86), dur: 0.13, gain: 0.16, attack: 0.008 }, 0.06);
      break;
    case 'bossRoar':
      for (const [m, d] of [[35, 0], [35, 25], [42, -15]] as const) {
        T({ type: 'sawtooth', freq: hz(m) * 1.35 * v, to: hz(m) * v, glide: 0.5, detune: d, dur: 1.35, gain: 0.26, attack: 0.12, hold: 0.7, vib: { rate: 27, depth: 110 }, filter: { type: 'lowpass', freq: 500, to: 1500, time: 0.4, q: 4 } });
      }
      N({ dur: 1.25, gain: 0.45, attack: 0.2, hold: 0.5, rate: 0.35 * v, filter: { type: 'bandpass', freq: 700, to: 350, q: 1 } });
      break;
    case 'bossHit':
      thump(240, 46, 0.34, 0.8);
      crunch(3000, 0.25, 0.6);
      for (const f of [311, 740, 1109]) T({ type: 'square', freq: f * v, dur: 0.3, gain: 0.11 });
      T({ type: 'sawtooth', freq: hz(54), to: hz(42), dur: 0.4, gain: 0.2, vib: { rate: 22, depth: 80 }, filter: { type: 'lowpass', freq: 1400 } }, 0.05);
      break;
    case 'bossDie':
      for (let i = 0; i < 7; i++) {
        const at = i * 0.24 + Math.random() * 0.05;
        thump(220 - i * 20, 40, 0.3, 0.6, at);
        crunch(4000 - i * 400, 0.28, 0.5, at);
      }
      T({ type: 'sawtooth', freq: hz(59), to: hz(23), dur: 1.9, gain: 0.24, attack: 0.05, hold: 1, vib: { rate: 14, depth: 90 }, filter: { type: 'lowpass', freq: 2200, to: 250 } });
      thump(110, 26, 1.1, 0.9, 1.7);
      crunch(2500, 1.15, 0.7, 1.7);
      break;
    case 'win':
      for (const [i, m] of [74, 78, 81].entries()) {
        T({ type: 'square', freq: hz(m), dur: 0.15, gain: 0.2, hold: 0.07, filter: { type: 'lowpass', freq: 5000 } }, i * 0.13);
        bell(m, 0.2, 0.25, i * 0.13);
      }
      for (const m of [62, 69, 74, 78, 86]) {
        T({ type: 'sawtooth', freq: hz(m), dur: 1.7, gain: 0.09, attack: 0.02, hold: 0.8, detune: 6, filter: { type: 'lowpass', freq: 3800, to: 1500 } }, 0.4);
      }
      bell(98, 1.2, 0.2, 0.42);
      thump(150, 45, 0.4, 0.6, 0.4);
      break;
    case 'hop':
      // a leg clicks on the stone, the body springs, another leg follows
      N({ dur: 0.02, gain: 0.5, attack: 0.001, filter: { type: 'bandpass', freq: 2300 * v, q: 3 } });
      T({ type: 'triangle', freq: 330 * v, to: 740 * v, glide: 0.09, dur: 0.16, gain: 0.3, attack: 0.008, vib: { rate: 26, depth: 90, delay: 0.04 } }, 0.012);
      N({ dur: 0.018, gain: 0.3, attack: 0.001, filter: { type: 'bandpass', freq: 3000 * v, q: 3 } }, 0.055);
      break;
    case 'rescue': {
      // silk tears in quick little snaps
      sweep(900, 3200, 0.17, 1.2, 1.2, 0.05);
      for (let i = 0; i < 5; i++) {
        N({ dur: 0.03, gain: 0.9 + i * 0.12, attack: 0.001, filter: { type: 'bandpass', freq: (1500 + i * 350) * v, q: 2.5 } }, 0.01 + i * 0.03);
      }
      // then the robot says thanks, one degree higher each time
      const rise = capStep(step, 7);
      const k = 1 + rise;
      const ease = Math.pow(10, (-3 * rise) / 7 / 20);
      for (const [i, up] of [0, 1, 3].entries()) {
        const m = penta(62, k + up);
        const last = i === 2;
        const at = 0.15 + i * 0.095;
        const dur = last ? 0.5 : 0.13;
        T({ type: 'triangle', freq: hz(m - 3), to: hz(m), glide: 0.035, dur, gain: 0.34 * ease, attack: 0.012, hold: dur * 0.25, vib: last ? { rate: 9, depth: 22, delay: 0.1 } : undefined }, at);
        T({ type: 'square', freq: hz(m - 12), dur: dur * 0.7, gain: 0.07, attack: 0.012, filter: { type: 'lowpass', freq: 1800 } }, at);
      }
      break;
    }
    case 'lunge': {
      // swells until the moment to punch, then falls away at once
      const top = Math.min(1.2, LUNGE_PEAK * spb);
      const dur = top + 0.2;
      N({ dur, gain: 0.6, attack: top, filter: { type: 'bandpass', freq: 260 * v, to: 2600 * v, time: top, q: 1.6 } });
      T({ freq: hz(40), to: hz(59), glide: top, dur, gain: 0.16, attack: top });
      // a bow dragged up a string, rougher and rougher
      for (const detune of [-14, 14]) {
        T({ type: 'sawtooth', freq: hz(52), to: hz(71), glide: top, detune, dur, gain: 0.12, attack: top, vib: { rate: 23, depth: 60 }, filter: { type: 'lowpass', freq: 700, to: 2600, time: top, q: 3 } });
      }
      // legs, faster and faster, the last one on the beat to hit
      for (let i = 0; i < 6; i++) {
        N({ dur: 0.03, gain: 0.25 + i * 0.07, attack: 0.001, filter: { type: 'bandpass', freq: 1900 * v, q: 4 } }, top * (1 - ((5 - i) / 6) ** 1.5));
      }
      break;
    }
    case 'rage': {
      // up from the chest, breaks open, sinks: an octave under the other roar
      thump(120, 30, 0.6, 0.7);
      for (const [m, d] of [[26, -14], [26, 18], [33, 0], [38, 9]] as const) {
        T({ type: 'sawtooth', freq: hz(m) * 0.8 * v, to: hz(m) * 1.3 * v, glide: 0.3, detune: d, dur: 0.6, gain: 0.2, attack: 0.1, hold: 0.25, vib: { rate: 19, depth: 90 }, filter: { type: 'lowpass', freq: 300, to: 1700, time: 0.35, q: 3 } });
        T({ type: 'sawtooth', freq: hz(m) * 1.3 * v, to: hz(m) * 0.72 * v, glide: 1.2, detune: d, dur: 1.45, gain: 0.24, attack: 0.12, hold: 0.95, vib: { rate: 24, depth: 130 }, filter: { type: 'lowpass', freq: 1700, to: 380, time: 1.35, q: 4 } }, 0.33);
      }
      N({ dur: 1.7, gain: 0.5, attack: 0.38, hold: 0.7, rate: 0.3 * v, filter: { type: 'bandpass', freq: 800, to: 260, q: 0.9 } });
      break;
    }
    case 'wave':
      if (song === 'city') {
        // Both claws hit together. Stone and shell crack up front, with grit following the crest.
        thump(134, 32, 0.5, 1.15);
        thump(215, 72, 0.18, 0.46);
        crunch(2400, 0.3, 0.8);
        sweep(3300, 1100, 0.12, 0.45, 2, 0.001);
        const roll = 1.8 * spb;
        N({ dur: roll, gain: 0.65, attack: roll * 0.34, rate: 0.45 * v, filter: { type: 'bandpass', freq: 210, to: 750, q: 0.9 } }, 0.06);
        for (let i = 1; i < 4; i++) thump(100 + i * 7, 45, 0.2, 0.31, spb * i * 0.45);
        break;
      }
      // the blow, then the road itself comes rolling
      thump(150, 30, 0.45, 0.95);
      crunch(1900, 0.32, 0.7);
      T({ type: 'square', freq: 92 * v, to: 41, dur: 0.2, gain: 0.25, filter: { type: 'lowpass', freq: 700 } });
      N({ dur: 0.92, gain: 0.8, attack: 0.42, rate: 0.5 * v, filter: { type: 'bandpass', freq: 260, to: 950, q: 0.8 } }, 0.08);
      for (let i = 0; i < 5; i++) thump(105 + i * 9, 48, 0.17, 0.42 - Math.abs(i - 2) * 0.05, 0.22 + i * 0.13);
      break;
    case 'sweep': {
      // joints creak while the legs draw back, then they come round; loudest over his head
      const top = Math.min(1.9, SWEEP_PEAK * spb);
      for (let i = 0; i < 9; i++) {
        T({ type: 'sawtooth', freq: (88 + i * 7) * v, to: (104 + i * 7) * v, dur: 0.07, gain: 2.2, attack: 0.003, filter: { type: 'bandpass', freq: 620 + i * 45, q: 3 } }, top * 0.55 * (i / 9) ** 1.25);
      }
      N({ dur: top + 0.12, gain: 0.16, attack: top, filter: { type: 'bandpass', freq: 220 * v, to: 800 * v, time: top, q: 1.2 } });
      const rush = top * 0.45;
      N({ dur: rush + 0.3, gain: 0.95, attack: rush, filter: { type: 'bandpass', freq: 300 * v, to: 1900 * v, time: rush, q: 1.1 } }, top - rush);
      T({ freq: 62 * v, to: 135 * v, glide: rush, dur: rush + 0.22, gain: 0.4, attack: rush }, top - rush);
      sweep(1700, 350, 0.38, 0.4, 1, 0.01, top);
      break;
    }
    case 'rayAim': {
      // winds up on A, never shrill, pulses closing in; two at once only thicken
      const top = Math.min(2.2, RAY_AIM * spb);
      const dur = top + 0.06;
      for (const [type, m, gain] of [['sawtooth', 45, 0.13], ['triangle', 57, 0.13]] as const) {
        T({ type, freq: hz(m), to: hz(m + 12), glide: top, detune: (Math.random() - 0.5) * 24, dur, gain, attack: top * 0.93, vib: { rate: 12 + Math.random() * 3, depth: 28 }, filter: { type: 'lowpass', freq: 350, to: 1800, time: top, q: 2 } });
      }
      N({ dur, gain: 0.2, attack: top * 0.93, filter: { type: 'bandpass', freq: 400 * v, to: 1700 * v, time: top, q: 2 } });
      for (let i = 0; i < 8; i++) {
        T({ type: 'triangle', freq: hz(57) * v, to: hz(50) * v, dur: 0.07, gain: 0.08 + i * 0.018, attack: 0.006 }, top * (1 - (1 - i / 8) ** 1.6));
      }
      break;
    }
    case 'ray': {
      thump(170, 40, 0.3, 0.7);
      crunch(3200, 0.12, 0.55);
      const beam = { dur: 0.8, attack: 0.008, hold: 0.55 };
      for (const m of [38, 45, 50]) {
        T({ ...beam, type: 'sawtooth', freq: hz(m) * 1.06, to: hz(m), glide: 0.08, detune: (Math.random() - 0.5) * 26, gain: 0.15, vib: { rate: 29 + Math.random() * 6, depth: 45 }, filter: { type: 'lowpass', freq: 2300, to: 1000, q: 1.5 } });
      }
      T({ ...beam, freq: hz(38), gain: 0.25 });
      N({ ...beam, gain: 0.4, filter: { type: 'bandpass', freq: 1500 * v, to: 800, q: 0.9 } });
      break;
    }
    case 'lift':
      // the column of air: opens quickly, climbs, thins out at the top
      N({ dur: 0.82, gain: 0.6, attack: 0.16, filter: { type: 'bandpass', freq: 280 * v, to: 1700 * v, time: 0.6, q: 0.9 } });
      N({ dur: 0.6, gain: 0.14, attack: 0.3, filter: { type: 'bandpass', freq: 1200 * v, to: 3200 * v, q: 1.2 } }, 0.12);
      T({ freq: hz(50), to: hz(62), glide: 0.35, dur: 0.5, gain: 0.3, attack: 0.05, hold: 0.12 });
      // and a smile in it: A D A, round and soft
      for (const [i, m] of [69, 74, 81].entries()) {
        T({ type: 'triangle', freq: hz(m - 2), to: hz(m), glide: 0.05, dur: i === 2 ? 0.45 : 0.22, gain: 0.13, attack: 0.03, filter: { type: 'lowpass', freq: 1800 } }, 0.1 + i * 0.1);
      }
      break;
    case 'cargo':
      // the brake lets go, the winch pulls, the chain takes the weight
      thump(130, 62, 0.12, 0.5);
      T({ type: 'sawtooth', freq: 58 * v, to: 88 * v, glide: 0.4, dur: 0.66, gain: 0.34, attack: 0.09, hold: 0.32, vib: { rate: 17, depth: 45 }, filter: { type: 'lowpass', freq: 260, to: 480, time: 0.4, q: 1.5 } }, 0.03);
      for (let i = 0; i < 4; i++) {
        const at = 0.09 + i * 0.13 + Math.random() * 0.02;
        N({ dur: 0.05, gain: 0.34 - i * 0.04, attack: 0.002, filter: { type: 'bandpass', freq: (850 + (i % 2) * 260) * v, q: 4 } }, at);
        T({ freq: (610 + (i % 2) * 170) * v, dur: 0.09, gain: 0.09 - i * 0.012, attack: 0.002 }, at);
      }
      break;
    case 'ui':
      T({ type: 'triangle', freq: hz(86), dur: 0.08, gain: 0.45 });
      break;
    case 'count':
      T({ type: 'square', freq: hz(74), dur: 0.18, gain: 0.22, hold: 0.06, filter: { type: 'lowpass', freq: 3500 } });
      T({ freq: hz(62), dur: 0.18, gain: 0.35, hold: 0.06 });
      break;
    case 'checkpoint':
      for (const [i, m] of [69, 74, 78, 81].entries()) bell(m, i === 3 ? 0.55 : 0.3, 0.3, i * 0.085);
      break;
  }
}
