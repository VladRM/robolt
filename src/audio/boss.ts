/**
 * The Guard's City score, the Hornet's Port score, and the finale: the Queen, for the Hive.
 * In B minor. `st.rage` counts the phases the boss has lost.
 */
import type { Lanes, Step } from './arrange.ts';
import * as I from './instruments.ts';
import { bar } from './song.ts';
import type { Out, Rig } from './synth.ts';

/** A phase has just ended: a low held note and a heartbeat, then `roll` runs back into the music. */
export function hush(rig: Rig, l: Lanes, st: Step, root: number, roll: ((o: Out, k: number) => void) | null): void {
  const { t, d, hush: left } = st;
  if (st.fresh) {
    I.taiko(rig, l.drums, t, 38, 1);
    I.drone(rig, l.pump, t, root, d * left, roll ? 1 : 0.7);
  }
  if (left % 8 === 0 || left % 8 === 5) I.heart(rig, l.drums, t, left % 8 ? 0.65 : 0.9);
  if (!roll || left > 8) return;
  if (left === 8) I.riser(rig, l.drums, t, d * 8, 0.8);
  if (left <= 4 || left % 2 === 0) roll(l.drums, 1 - (left - 1) / 8);
}

interface Chord { root: number; pad: readonly number[]; run: readonly [number, number, number, number] }
/** The pad leaves the A# of the last chord to the tunes: effects keep playing A. */
const CHORDS: readonly Chord[] = [
  { root: 35, pad: [54, 59, 62], run: [59, 62, 66, 71] },
  { root: 31, pad: [55, 59, 62], run: [59, 62, 67, 71] },
  { root: 40, pad: [55, 59, 64], run: [59, 64, 67, 71] },
  { root: 30, pad: [54, 59, 61], run: [61, 66, 71, 73] },
];

// ───────────── the Guard, braced against the road

const GUARD_CHORDS = [CHORDS[0], CHORDS[1], CHORDS[0], CHORDS[3]];
const GUARD_CALL = [
  'B2.4 B2.2 -.2 F#3.4 D3.3 -.1',
  'G2.4 G2.2 -.2 B2.4 D3.3 -.1',
  'B2.6 -.2 D3.4 F#3.3 -.1',
  'F#2.4 F#2.2 -.2 C#3.4 A#2.3 -.1',
].map(bar);

export function playGuard(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d, rage } = st;
  if (st.hush) return hush(rig, l, st, 35, (o, k) => I.taiko(rig, o, t, 38 + k * 5, 0.3 + k * 0.6));
  const ch = GUARD_CHORDS[n % 4];

  if (s === 0 || s === 8 || (rage && (s === 6 || s === 14))) {
    I.kick(rig, l.drums, t, s % 8 ? 0.7 : 1);
    st.pumpKick(t);
  }
  if (s === 0 || (rage && s === 12)) I.taiko(rig, l.drums, t, 38, 0.85);
  if (s === 8) I.plank(rig, l.drums, t, 1.15);
  if (s % 4 === 2) I.hat(rig, l.drums, t, 0.55);
  if (n % 4 === 3 && s >= (rage ? 12 : 14)) I.tom(rig, l.drums, t, 49 - (s - 12) * 3, 0.75);

  if (s === 0) I.pad(rig, l.pump, t, ch.pad, d * 16, 0.65);
  if (s % 8 === 0 || s % 8 === 6) I.rope(rig, l.pump, t, ch.root, d * (s % 8 ? 1.6 : 4), 0.9);
  if (s === 0 || s === 10 || (rage && s === 4)) {
    I.stab(rig, l.keys, t, [ch.root + 12, ch.root + 19], d * (s === 0 ? 2 : 1.4), 0.8);
  }
  const call = GUARD_CALL[n % 4].get(s);
  if (call) {
    I.horn(rig, l.lead, t, call.midi, call.len * d, 0.95);
    if (rage) I.horn(rig, l.lead, t, call.midi + 12, call.len * d * 0.9, 0.55);
  }
}

// ───────────── the Hornet, a fast flyer

/** Leans on a note, slips a semitone up and back, darts off. */
const STING = [
  'B3.3 C4.1 B3.2 -.2 B3.1 C4.1 B3.2 F#3.2 -.2',
  'D4.3 D#4.1 D4.2 -.2 B3.1 C4.1 B3.2 G3.2 -.2',
  'E4.3 F4.1 E4.2 -.2 D4.1 D#4.1 E4.2 B3.2 -.2',
  'C#4.3 D4.1 C#4.2 -.2 F#4.3 E4.1 C#4.2 A#3.2',
].map(bar);
/** Bolt's reply, every second round of hers. */
const REPLY = [
  '-.6 F#5.2 D5.4 B4.4',
  '-.6 D5.2 B4.4 D5.4',
  '-.6 G5.2 E5.4 B4.4',
  '-.6 F#5.2 E5.4 C#5.4',
].map(bar);
const REPLY_UP = [
  'B5.4 A5.2 F#5.6 D5.4',
  'B5.4 A5.2 G5.6 D5.4',
  'B5.4 G5.2 E5.6 G5.4',
  'C#6.4 B5.2 A#5.6 F#5.4',
].map(bar);
/** Tighter answers when she starts tracking Bolt through the air. */
const CHASE = [
  'F#5.2 B5.2 D6.2 C#6.2 B5.4 F#5.4',
  'G5.2 B5.2 D6.2 B5.2 G5.4 D5.4',
  'G5.2 B5.2 E6.2 D6.2 B5.4 G5.4',
  'F#5.2 A#5.2 C#6.2 E6.2 C#6.4 A#5.4',
].map(bar);

export function playHornet(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d, fly, rage } = st;
  if (st.hush) return hush(rig, l, st, 35, (o, k) => { I.snare(rig, o, t, 0.3 + k * 0.6); I.tom(rig, o, t, 40 + k * 8, 0.3 + k * 0.4); });
  const angry = rage > 0;
  const tracking = rage >= 2;
  const ch = CHORDS[n % 4];
  const beat = s % 4 === 0;
  const off = s % 4 === 2;

  // drums: light feet and wings
  if (beat || (angry && (s === 7 || s === 14))) {
    I.kick(rig, l.drums, t, beat ? 1 : 0.7);
    st.pumpKick(t);
  }
  if (s === 4 || s === 12) {
    I.snare(rig, l.drums, t);
    if (angry) I.clap(rig, l.drums, t, 0.6);
  }
  if (s === 7 || s === 15) I.snare(rig, l.drums, t, 0.3);
  if (angry && off) I.hat(rig, l.drums, t, 0.7, true);
  else I.hat(rig, l.drums, t, beat ? 0.5 : off ? 0.95 : 0.65);
  if (tracking && (s === 0 || s === 10)) I.tom(rig, l.drums, t, 40, 0.85);
  if (n % 2 === 1 && s >= 13) I.tom(rig, l.drums, t, 52 - (s - 13) * 4, angry ? 0.9 : 0.6);
  if (s === 0 && n % 8 === 0) I.crash(rig, l.drums, t, 0.9);
  if (n % 8 === 7) {
    if (s === 0) I.riser(rig, l.drums, t, d * 16);
    if (s >= 12) I.snare(rig, l.drums, t, 0.35 + (s - 12) * 0.18);
  }

  if (angry || s % 4 !== 1) I.bass(rig, l.pump, t, ch.root + (s % 4 === 3 ? 12 : 0), d * 0.9, beat ? 1 : 0.75);
  if (s === 0) I.pad(rig, l.pump, t, ch.pad, d * 16, angry ? 0.9 : 0.7);

  // she darts away: the band snaps at her heels
  if (s === 6 || (s === 14 && n % 4 !== 3)) I.stab(rig, l.keys, t, ch.run.slice(1), d * 1.2, 1);
  if (angry) I.pluck(rig, l.keys, t, ch.run[[0, 1, 2, 3, 2, 1, 2, 3][s % 8]] + 12, beat ? 0.75 : 0.5);

  const sting = STING[n % 4].get(s);
  if (sting) {
    I.buzz(rig, l.lead, t, sting.midi, sting.len * d * 0.95, 0.9);
    if (angry) I.buzz(rig, l.lead, t, sting.midi + 12, sting.len * d * 0.9, 0.3);
  }
  const answer = tracking ? CHASE : angry || fly ? REPLY_UP : n % 8 >= 4 ? REPLY : null;
  const note = answer?.[n % 4].get(s);
  if (note) {
    const len = note.len * d * 0.92;
    if (fly) I.whistle(rig, l.lead, t, note.midi, len, 0.9);
    else I.lead(rig, l.lead, t, note.midi, len, angry ? 0.8 : 0.75);
  }
}

// ───────────── the Queen, the finale

const THEME = [
  'B4.3 B4.3 D5.2 C#5.2 B4.2 F#4.4',
  'G4.3 G4.3 B4.2 D5.6 B4.2',
  'E5.3 E5.3 G5.2 F#5.2 E5.2 B4.4',
  'F#5.6 E5.2 C#5.4 A#4.4',
].map(bar);
/** Up at her height: the tune of the harbour over her chords. */
const DUEL = [
  'F#5.4 B5.4 D6.6 C#6.2',
  'B5.6 A5.2 G5.4 D5.4',
  'G5.4 B5.4 E6.6 D6.2',
  'C#6.6 B5.2 A#5.4 F#5.4',
].map(bar);
/** Down on the road he answers her with the hook of the city, bent to fit her chords. */
const HOPE = [
  'D5.2 F#5.2 B5.4 A5.2 F#5.2 E5.2 D5.2',
  'D5.2 B4.2 D5.2 G5.2 F#5.4 E5.4',
  'E5.3 E5.3 G5.2 B5.4 G5.4',
  'F#5.3 F#5.3 A#5.2 C#6.8',
].map(bar);
const MARCH = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1];

/** One punch left: her theme gets no further than its first bar, over chords that never settle. */
const HELD = [[54, 59, 64], [54, 59, 64], [54, 61, 66], [54, 61, 66]];
const SIGH = ['B4.3 B4.3 D5.2 C#5.8', '-.16', 'F#4.3 F#4.3 B4.2 C#5.8', '-.16'].map(bar);
/** In her pauses the stolen light answers from her open heart: the first notes of the hook. */
const HEART = ['-.16', '-.8 D5.2 F#5.2 A5.4', '-.16', '-.4 D5.2 F#5.2 A5.4 B5.4'].map(bar);
const LEAP = ['F#5.8 B5.8', 'C#6.16'].map(bar);

function lastBreath(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d, fly } = st;
  if (s % 8 === 0 || s % 8 === 3) I.heart(rig, l.drums, t, s % 8 ? 0.8 : 1.15);
  if (s % 4 === 2) I.breeze(rig, l.drums, t, 0.6);
  if (s === 0) {
    I.choir(rig, l.keys, t, HELD[n % 4], d * 16, 1.1);
    I.rope(rig, l.pump, t, 30, d * 15, 0.7);
    if (n % 2 === 0) I.glass(rig, l.lead, t, 78, d * 30, 0.5);
    if (n % 4 === 3) I.riser(rig, l.drums, t, d * 16, 0.5);
  }
  if (s % 2 === 0) I.lute(rig, l.keys, t, 54, d * 1.5, s % 8 ? 0.6 : 0.85);
  const light = fly ? undefined : HEART[n % 4].get(s);
  if (light) I.glint(rig, l.lead, t, light.midi, light.len * d * 1.2, 1.1);
  const note = (fly ? LEAP[n % 2] : SIGH[n % 4]).get(s);
  if (!note) return;
  if (fly) I.whistle(rig, l.lead, t, note.midi, note.len * d, 0.9);
  else I.horn(rig, l.lead, t, note.midi - 12, note.len * d * 0.95, 0.7);
}

export function playQueen(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d, fly, rage } = st;
  if (st.hush) return hush(rig, l, st, 35, rage < 3 ? (o, k) => I.taiko(rig, o, t, 43 + k * 7, 0.35 + k * 0.5) : null);
  if (rage >= 3) return lastBreath(rig, l, st);
  const fury = rage === 2;
  const ch = CHORDS[n % 4];
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;

  // ── drums: a war march
  if (beat || s === 7 || s === 14 || (fury && s === 10)) {
    I.kick(rig, l.drums, t, beat ? 1 : 0.7);
    st.pumpKick(t);
  }
  if (s === 0 || s === 3 || s === 6 || (s === 11 && rage > 0)) I.taiko(rig, l.drums, t, s === 6 ? 45 : 40, s === 0 ? 1 : 0.7);
  if (n % 2 === 1 && s >= (fury ? 12 : 13)) I.taiko(rig, l.drums, t, 52 - (s - 12) * 3, 0.75);
  if (s === 4 || s === 12) {
    I.plank(rig, l.drums, t, 1.1);
    if (rage > 0) I.snare(rig, l.drums, t, 0.8);
  }
  if (fury && (s === 7 || s === 15)) I.snare(rig, l.drums, t, 0.4);
  if (eighth) I.breeze(rig, l.drums, t, s % 4 === 2 ? 1 : rage > 0 ? 0.6 : 0);
  if (s === 0 && n % (fury ? 4 : 8) === 0) I.crash(rig, l.drums, t, 0.8);
  if (n % 8 === 7 && s === 0) I.riser(rig, l.drums, t, d * 16, 0.8);

  // ── bass: a gallop, then no rest at all
  if (rage > 0 || s % 4 !== 1) I.rope(rig, l.pump, t, ch.root + (fury && s % 4 === 3 ? 12 : 0), d * (beat && !rage ? 1.6 : 0.9), beat ? 1 : 0.75);

  // ── choir, and the marching strings of her theme
  if (s === 0) I.choir(rig, l.keys, t, fury ? [ch.pad[0], ch.pad[2], ch.pad[1] + 12] : ch.pad, d * 16, 0.9 + rage * 0.1);
  if (MARCH[s]) I.stab(rig, l.keys, t, [ch.root + 24, ch.root + 31], d * 1.1, (beat ? 1 : 0.75) * (0.75 + rage * 0.12));
  if (fury && !MARCH[s]) I.lute(rig, l.keys, t, ch.run[s % 4] + 12, 0.18, 0.55);
  if (rage > 0 && n % 4 === 3 && (s === 8 || s === 11 || s === 14)) I.brass(rig, l.keys, t, ch.pad, d * 1.6, 0.8);

  // ── her theme in the low brass and, an octave up, in the city's; from the second phase on every other round is his answer
  const answers = !fly && rage > 0 && n % 8 >= 4;
  const note = THEME[n % 4].get(s);
  if (note) {
    const len = note.len * d * 0.94;
    I.horn(rig, l.lead, t, note.midi - 12, len, fly ? 0.8 : 1);
    if (fury) I.rope(rig, l.lead, t, note.midi - 24, len, 0.7);
    if (!fly && !answers && (rage > 0 || n % 8 >= 4)) I.lead(rig, l.lead, t, note.midi, len, rage > 0 ? 0.85 : 0.5);
  }
  const hope = answers ? HOPE[n % 4].get(s) : undefined;
  if (hope) {
    I.lead(rig, l.lead, t, hope.midi, hope.len * d * 0.94, 0.85);
    I.glint(rig, l.lead, t, hope.midi, hope.len * d * 0.94, 0.6);
  }
  const duel = fly ? DUEL[n % 4].get(s) : undefined;
  if (duel) {
    const len = duel.len * d * 0.95;
    I.whistle(rig, l.lead, t, duel.midi, len);
    let under = duel.midi - 3;
    while (!ch.run.some((x) => (x - under) % 12 === 0)) under--;
    I.reed(rig, l.lead, t, under, len);
  }
}
