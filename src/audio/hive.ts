/**
 * The score of the Hive: F# phrygian, the seven notes of the city's D major with the weight on the
 * wrong one. A heartbeat for a groove, glass cells of the comb plucked in sixes, a bass clarinet on
 * tiptoe for the swarm. The light it stole keeps shining through as glass: three notes of the city's
 * hook in the intro, two bars in the run, half of the bars in the fight, the whole tune over the
 * city's own chords in the mix. The Queen sits on B minor, a step down the circle; when she falls the
 * weight goes home to D and the city gets its hook back.
 */
import type { MusicSection } from '../contracts.ts';
import type { Lanes, Step } from './arrange.ts';
import { playQueen } from './boss.ts';
import * as I from './instruments.ts';
import { bar, melodyAt as cityMelody, type Bar } from './song.ts';
import type { Rig } from './synth.ts';

/** `turn`: the step beside the root the bass leans on. `run`: four cells of the comb, low to high. */
interface Chord { root: number; turn: number; pad: readonly number[]; run: readonly [number, number, number, number] }

const Fsm: Chord = { root: 30, turn: 1, pad: [57, 61, 66], run: [61, 66, 69, 73] };
const G: Chord = { root: 31, turn: 2, pad: [55, 59, 62], run: [62, 67, 71, 74] };
const Em: Chord = { root: 40, turn: 2, pad: [55, 59, 64], run: [59, 64, 67, 71] };
/** The city's home chord, still standing on the Hive's floor. */
const D_Fs: Chord = { root: 30, turn: 1, pad: [57, 62, 66], run: [62, 66, 69, 74] };
const D: Chord = { ...D_Fs, root: 38, turn: 2 };
const A: Chord = { root: 33, turn: 2, pad: [57, 61, 64], run: [61, 64, 69, 73] };
const Bm: Chord = { root: 35, turn: 2, pad: [54, 59, 62], run: [59, 62, 66, 71] };

const MAIN = [Fsm, G, Fsm, Em, D_Fs, A, Bm, G];
const RAID = [Fsm, D_Fs, G, Bm, Fsm, D_Fs, G, Fsm];
/** The harmony of the city's hook. */
const LIGHT = [D_Fs, A, Bm, G, D_Fs, A, G, A];
const FREE = [D, A, Bm, G, D, A, G, A, D, D];
const GATE = [G, A, D, D];
const REST = [D, G, A, D, Bm, G, A, D];
const MENU = [Fsm, G, D_Fs, Em];

/** The swarm: peeks a semitone up, ducks back, tiptoes on. The empty bars belong to the light. */
const TIPTOE = [
  'F#4.3 G4.1 F#4.2 -.2 A4.2 -.2 C#5.4',
  'B4.3 D5.1 B4.2 -.2 G4.6 -.2',
  'F#4.3 G4.1 F#4.2 -.2 C#5.2 -.2 E5.4',
  'D5.3 C#5.1 B4.4 G4.6 -.2',
  '-.16',
  '-.8 E4.3 F#4.1 E4.2 -.2',
  'F#5.3 E5.1 D5.2 -.2 B4.4 D5.4',
  'B4.3 A4.1 G4.6 -.2 A4.2 G4.2',
].map(bar);
const PROWL = [
  'F#4.2 -.1 F#4.1 G4.2 F#4.2 -.8',
  '-.16',
  'G4.2 -.1 G4.1 A4.2 B4.2 -.8',
  '-.16',
  'F#4.2 -.1 F#4.1 G4.2 A4.2 C#5.2 -.6',
  '-.16',
  'B4.3 A4.1 G4.4 -.8',
  'C#5.3 C#5.3 E5.2 F#5.8',
].map(bar);
/** Under the city's tune: only the peek is left of it. */
const PEEK = [
  'F#4.3 G4.1 F#4.2 -.10', '-.8 E4.3 F#4.1 E4.2 -.2', 'D4.3 E4.1 D4.2 -.10', '-.8 D4.3 E4.1 D4.2 -.2',
  'F#4.3 G4.1 F#4.2 -.10', '-.8 E4.3 F#4.1 E4.2 -.2', 'B3.3 C#4.1 B3.2 -.10', 'C#4.3 D4.1 C#4.2 -.2 E4.8',
].map(bar);

/** Glimpses of the city's hook, by bar of the phrase. */
const GLIMMER: Partial<Record<number, Bar>> = { 3: bar('-.8 B4.2 E5.2 G5.4'), 4: bar('D5.2 F#5.2 A5.4 -.8') };
const SHINE: Partial<Record<number, Bar>> = { 1: bar('-.8 D5.2 F#5.2 A5.4'), 3: bar('-.8 D5.2 F#5.2 B5.4'), 5: bar('-.4 F#5.2 A5.2 B5.2 A5.6'), 6: bar('-.8 G5.2 F#5.2 D5.4') };

/** What the horns sing under the hook when it is free again. */
const HOMEWARD = [
  'F#3.8 A3.8', 'E3.8 C#4.8', 'D4.8 B3.8', 'B3.8 D4.8',
  'F#4.8 D4.8', 'C#4.8 E4.8', 'D4.4 B3.4 G3.8', 'E4.8 C#4.8',
  'F#4.8 A4.8', 'F#4.12 -.4',
].map(bar);
const LANDING = ['D5.2 F#5.2 A5.4 D6.8', 'D6.12 -.4'].map(bar);
/** The hook at half speed; then nothing for a while; then the swarm hums its own tune, in peace at last. */
const CALM = [
  'D5.4 F#5.4 A5.8', 'F#5.4 A5.4 B5.4 A5.4', 'E5.12 C#5.4', 'D5.12 -.4',
  'D5.4 F#5.4 B5.8', 'A5.4 F#5.4 E5.4 D5.4', 'E5.8 C#5.8', 'D5.12 -.4',
].map(bar);
const PEACE = ['F#4.6 G4.2 F#4.4 A4.4', 'B4.6 D5.2 B4.8', 'A4.6 C#5.2 E5.8', 'F#4.6 E4.2 D4.8'].map(bar);
/** What climbs out of her while the drums are silent. */
const RISE = [57, 62, 64, 66, 69, 74, 76, 78, 81, 78, 81, 83, 81, 83, 86, 88];

/** Per-section loudness trim, set from offline measurements against the harbour and the Foundry. */
export const HIVE_TRIM: Record<MusicSection, number> = {
  menu: 1.75, intro: 0.92, run: 1, fight: 1.1, mix: 1, boss: 0.86, win: 0.95,
};
/** The boss section again, by phases lost. */
export const HIVE_BOSS = [0.86, 0.85, 0.74, 1.15];

/** Six walls to a cell: the comb goes round in sixes while everybody else counts to four. */
const CELL = [0, 2, 3, 1, 3, 2];

/** Bass, step → [interval, length]; 'turn' is the chord's own. Lub-dub first. */
type Line = Partial<Record<number, readonly [up: number | 'turn', len: number]>>;
const LOW_INTRO: Line = { 0: [0, 1.6], 3: [0, 4], 8: [0, 1.6], 11: [0, 4] };
const LOW_RUN: Line = { 0: [0, 1.6], 3: [0, 2.8], 8: [0, 1.6], 11: [12, 1.2], 14: ['turn', 1.7] };
const LOW_FIGHT: Line = { 0: [0, 1.6], 3: [0, 1.6], 6: [12, 1.2], 8: [0, 1.6], 11: [0, 0.9], 12: [12, 1.2], 14: ['turn', 1.7] };
const LOW_MIX: Line = { 0: [0, 1.7], 2: [12, 0.9], 3: [0, 0.9], 4: [0, 1.7], 6: [12, 1.6], 8: [0, 1.7], 10: [12, 0.9], 11: [0, 0.9], 12: [0, 1.7], 14: ['turn', 1.7] };

function low(rig: Rig, l: Lanes, st: Step, ch: Chord, from: Line, gain: number): void {
  const hit = from[st.s];
  if (!hit) return;
  I.gulp(rig, l.pump, st.t, ch.root + (hit[0] === 'turn' ? ch.turn : hit[0]), st.d * hit[1], gain * (st.s % 8 === 0 ? 1 : 0.8));
}

export function playHive(rig: Rig, l: Lanes, st: Step): void {
  const { section: sec, bar: n, s, t, d } = st;
  if (sec === 'boss') return playQueen(rig, l, st);
  if (sec === 'win') return st.freed ? playEnding(rig, l, st) : playGate(rig, l, st);
  const p = n % 8;
  const ch = (sec === 'menu' ? MENU : sec === 'fight' ? RAID : sec === 'mix' ? LIGHT : MAIN)[sec === 'menu' ? n % 4 : p];
  const phraseEnd = p === 7;
  const eighth = s % 2 === 0;
  const off = s % 4 === 2;
  const back = s === 4 || s === 12;
  const lub = (g: number): void => {
    I.heart(rig, l.drums, t, g);
    st.pumpKick(t);
  };

  // ── drums: a heart, wing cases, wings
  switch (sec) {
    case 'intro':
      if (s % 8 === 0) lub(0.75);
      if (s % 8 === 3) I.heart(rig, l.drums, t, 0.45);
      if (off) I.wing(rig, l.drums, t, 0.8);
      break;
    case 'run':
      if (s % 8 === 0) lub(1.1);
      if (s % 8 === 3) I.heart(rig, l.drums, t, 0.65);
      if (back) I.husk(rig, l.drums, t, 0.85);
      if (off || s === 15) I.wing(rig, l.drums, t, off ? 1 : 0.6);
      break;
    case 'fight':
      if (s % 8 === 0 || s === 6) lub(s === 6 ? 0.7 : 1.15);
      if (s % 8 === 3) I.heart(rig, l.drums, t, 0.75);
      if (back) I.husk(rig, l.drums, t);
      if (s === 15 && n % 2 === 1) I.husk(rig, l.drums, t, 0.45);
      if (eighth) I.wing(rig, l.drums, t, off ? 1.1 : 0.6);
      break;
    case 'mix':
      if (s % 4 === 0) {
        I.kick(rig, l.drums, t, s % 8 === 0 ? 1 : 0.85);
        st.pumpKick(t);
      }
      if (s % 8 === 3) I.heart(rig, l.drums, t, 0.55);
      if (back) { I.husk(rig, l.drums, t); I.clap(rig, l.drums, t, 0.45); }
      if (eighth) I.wing(rig, l.drums, t, off ? 1.3 : 0.7);
      break;
  }
  if (sec !== 'menu') {
    if (s === 0 && p === 0) I.crash(rig, l.drums, t, sec === 'intro' ? 0.35 : 0.6);
    if (phraseEnd && s === 0) I.riser(rig, l.drums, t, d * 16, sec === 'intro' ? 0.45 : 0.7);
    if (phraseEnd && sec !== 'intro' && s >= 12) I.tom(rig, l.drums, t, 42 + (s - 12) * 3, 0.6 + (s - 12) * 0.1);
  }

  // ── bass and the hum of the swarm
  if (sec === 'intro') low(rig, l, st, ch, LOW_INTRO, 0.85);
  else if (sec === 'run') low(rig, l, st, ch, LOW_RUN, 1);
  else if (sec === 'fight') low(rig, l, st, ch, LOW_FIGHT, 1);
  else if (sec === 'mix') low(rig, l, st, ch, LOW_MIX, 0.95);
  if (s === 0) I.hum(rig, l.pump, t, ch.pad, d * 16, { menu: 1, intro: 1.1, run: 0.95, fight: 0.8, mix: 1 }[sec]);

  // ── the comb
  const cell = ch.run[CELL[(p * 8 + (s >> 1)) % 6]];
  if (sec === 'menu' || sec === 'intro') {
    if (eighth) I.cell(rig, l.keys, t, cell, s === 0 ? 1.2 : 0.95);
  } else if (sec === 'run') {
    if (eighth) I.cell(rig, l.keys, t, cell, off ? 0.85 : 0.65);
  } else if (sec === 'fight') {
    if (p % 2 === 0 && s >= 8 && eighth) I.cell(rig, l.keys, t, cell, 0.9);
  } else if (eighth) I.cell(rig, l.keys, t, cell + (s % 8 === 6 ? 12 : 0), 0.7);
  if (sec === 'fight' && p % 2 === 0 && (s === 0 || s === 3 || s === 6)) I.brass(rig, l.keys, t, ch.pad, d * 1.5, 0.55);

  // ── the swarm
  const creep = sec === 'run' ? TIPTOE[p] : sec === 'fight' ? PROWL[p] : sec === 'mix' ? PEEK[p] : null;
  const step = creep?.get(s);
  if (step) I.sneak(rig, l.lead, t, step.midi, step.len * d * 0.9, sec === 'mix' ? 0.75 : 1);

  // ── and the light it hides
  const light = (note: { midi: number; len: number } | undefined, gain: number, brass: number): void => {
    if (!note) return;
    const len = note.len * d * 0.95;
    I.glint(rig, l.lead, t, note.midi, len, gain);
    if (brass) I.lead(rig, l.lead, t, note.midi, len, brass);
  };
  if (sec === 'menu') { if (p === 2 || p === 6) light(GLIMMER[4]?.get(s), 0.7, 0); }
  else if (sec === 'intro') { if (p >= 3) light(GLIMMER[p]?.get(s), 0.9, 0); }
  else if (sec === 'run') { if (p === 4 || p === 5) light(cityMelody('run', p - 4)?.get(s), 1.15, 0.2); }
  else if (sec === 'fight') light(SHINE[p]?.get(s), 1.2, 0.4);
  else light(cityMelody(n % 16 < 8 ? 'run' : 'mix', p)?.get(s), 1, 0.75);
}

// ───────────── ways out

/** The comb, slow and at peace, and what is sung over it. `n` counts from the start of the calm. */
function rest(rig: Rig, l: Lanes, st: Step, n: number): void {
  const { s, t, d } = st;
  const ch = REST[n % 8];
  if (s % 8 === 0) I.heart(rig, l.drums, t, s ? 0.22 : 0.3);
  if (s === 4 || s === 12) I.wing(rig, l.drums, t, 0.4);
  if (s === 0) {
    I.gulp(rig, l.pump, t, ch.root, d * 14, 0.6);
    I.glow(rig, l.pump, t, ch.pad, d * 16, 1.1);
  }
  if (s % 2 === 0 && s !== 14) I.cell(rig, l.keys, t, ch.run[CELL[((n % 8) * 8 + (s >> 1)) % 6]], s === 0 ? 0.95 : 0.7);
  const k = n % 16;
  const tune = k < 8 ? CALM[k].get(s) : undefined;
  if (tune) I.glint(rig, l.lead, t, tune.midi, tune.len * d * 0.95, 0.75);
  const own = k >= 12 ? PEACE[k - 12].get(s) : undefined;
  if (own) I.sneak(rig, l.lead, t, own.midi, own.len * d * 0.92, 0.5);
}

/** One more hall is behind him: the end of the hook, and out. */
function playGate(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d } = st;
  if (n >= GATE.length) return rest(rig, l, st, n - GATE.length);
  const ch = GATE[n];
  if (n < 2) {
    if (s % 4 === 0) { I.kick(rig, l.drums, t, 0.9); st.pumpKick(t); }
    if (s === 4 || s === 12) I.husk(rig, l.drums, t);
    if (s % 4 === 2) I.wing(rig, l.drums, t);
    low(rig, l, st, ch, LOW_MIX, 0.85);
  } else if (s === 0) {
    I.kick(rig, l.drums, t);
    I.crash(rig, l.drums, t, n === 2 ? 0.8 : 0.35);
    I.gulp(rig, l.pump, t, ch.root, d * 14, 0.8);
  }
  if (s === 0) I.glow(rig, l.pump, t, ch.pad, d * 16, 1.2);
  if (n >= 2 && s < 8 && s % 2 === 0) I.cell(rig, l.keys, t, ch.run[s >> 1] + (n === 3 ? 12 : 0), 1);
  const note = (n < 2 ? cityMelody('run', n + 6) : LANDING[n - 2])?.get(s);
  if (!note) return;
  const len = note.len * d * 0.95;
  I.glint(rig, l.lead, t, note.midi, len, 1);
  I.lead(rig, l.lead, t, note.midi, len, 0.75);
}

/** The end of the game: her light climbs out in the dark, the hook comes home, and then there is time. */
function playEnding(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d, hush: left } = st;
  if (left) {
    const k = Math.max(0, 1 - left / 32);
    if (st.fresh) I.drone(rig, l.pump, t, 33, d * left, 0.55);
    if (left <= 32 && left % 2 === 0) I.cell(rig, l.keys, t, RISE[16 - left / 2], 0.6 + k * 0.7);
    if (left === 16) {
      I.choir(rig, l.keys, t, A.pad, d * 15, 0.9);
      I.riser(rig, l.drums, t, d * 16, 1);
    }
    if (left <= 8) I.snare(rig, l.drums, t, 0.15 + (8 - left) * 0.09);
    return;
  }
  if (n >= FREE.length) return rest(rig, l, st, n - FREE.length);
  const ch = FREE[n];
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;
  if (n < 8) {
    // the city's own band, everybody at once
    if (beat || s === 14) { I.kick(rig, l.drums, t, beat ? 1 : 0.6); st.pumpKick(t); }
    if (s === 4 || s === 12) { I.snare(rig, l.drums, t); I.clap(rig, l.drums, t, 0.6); }
    if (eighth) I.hat(rig, l.drums, t, beat ? 0.55 : 0.9, !beat);
    if (n === 7 && s >= 12) I.snare(rig, l.drums, t, 0.4 + (s - 12) * 0.15);
    if (s % 4 !== 1) I.bass(rig, l.pump, t, ch.root + (s % 4 === 3 ? 12 : 0), d * 0.95, beat ? 0.95 : 0.75);
    if (eighth) I.cell(rig, l.keys, t, ch.run[CELL[(n * 8 + (s >> 1)) % 6]] + 12, 0.75);
  } else if (s === 0) {
    I.kick(rig, l.drums, t);
    st.pumpKick(t);
    I.bass(rig, l.pump, t, ch.root, d * 15, 0.9);
  } else if (s >= 8 && eighth) I.cell(rig, l.keys, t, ch.run[n === 8 ? (s - 8) >> 1 : (14 - s) >> 1] + 12, 0.9);
  if (s === 0) {
    if (n === 0 || n === 4 || n >= 8) I.crash(rig, l.drums, t, n === 0 ? 1.1 : n === 9 ? 0.4 : 0.8);
    I.choir(rig, l.keys, t, ch.pad, d * 16, 1);
    I.pad(rig, l.pump, t, ch.pad, d * 16, 1.1);
  }
  const horn = HOMEWARD[n].get(s);
  if (horn) I.horn(rig, l.lead, t, horn.midi, horn.len * d * 0.95, 0.75);
  const note = (n < 8 ? cityMelody('run', n) : LANDING[n - 8])?.get(s);
  if (!note) return;
  const len = note.len * d * 0.94;
  I.lead(rig, l.lead, t, note.midi, len, 1.2);
  I.glint(rig, l.lead, t, note.midi, len, 0.9);
}
