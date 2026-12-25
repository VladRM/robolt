/**
 * The score of Sky Harbor: D lydian, the city's D with a raised fourth, so it is brighter than home
 * and every pitched effect (D major pentatonic) still fits. A broad whistle tune over a galloping
 * bass; while the hero flies (`st.fly`) the tune climbs to its high form and gains a second voice.
 */
import type { MusicSection } from '../contracts.ts';
import type { Lanes, Step } from './arrange.ts';
import * as I from './instruments.ts';
import { bar, type Bar } from './song.ts';
import type { Rig } from './synth.ts';

/** `pad`: brass, open. `run`: four strings, low to high. */
interface Chord { root: number; pad: readonly number[]; run: readonly [number, number, number, number] }

const D: Chord = { root: 38, pad: [57, 62, 66], run: [62, 66, 69, 74] };
/** E over D: the lydian colour. */
const ED: Chord = { root: 38, pad: [56, 59, 64], run: [64, 68, 71, 76] };
const E: Chord = { root: 40, pad: [56, 59, 64], run: [64, 68, 71, 76] };
const Bm: Chord = { root: 35, pad: [57, 62, 66], run: [62, 66, 71, 74] };
const A: Chord = { root: 33, pad: [57, 61, 64], run: [61, 64, 69, 73] };
const Fsm: Chord = { root: 30, pad: [57, 61, 66], run: [61, 66, 69, 73] };

const MAIN = [D, ED, Bm, A, D, E, Fsm, A];
const MENU = [D, ED, Bm, A];
const EYE = [Bm, E, D, Fsm];
const HOME = [E, A, D, D];
const REST = [D, ED, Bm, A];

/** The tune: up the chord, over the top, and glide down. */
const TUNE = [
  'A4.4 D5.4 F#5.6 E5.2',
  'G#5.6 F#5.2 E5.8',
  'D5.4 F#5.4 B5.6 A5.2',
  'A5.4 F#5.2 E5.10',
  'A4.4 D5.4 F#5.4 A5.4',
  'B5.6 A5.2 G#5.4 E5.4',
  'F#5.4 A5.4 F#5.2 E5.2 C#5.4',
  'E5.12 C#5.2 B4.2',
].map(bar);

const TUNE_UP = [
  'A5.4 D6.4 C#6.2 B5.2 A5.4',
  'B5.6 A5.2 G#5.4 E5.4',
  'F#5.4 B5.4 D6.6 C#6.2',
  'C#6.4 A5.4 E5.4 A5.2 B5.2',
  'D6.6 C#6.2 A5.4 F#5.4',
  'E6.6 D6.2 B5.4 G#5.4',
  'C#6.4 A5.4 F#5.4 A5.4',
  'B5.6 C#6.2 A5.8',
].map(bar);

/** Dock signals: a dotted call, and an answer that leaves room for the punches. */
const CALLS = [
  'D5.3 D5.1 F#5.4 -.2 A5.6',
  '-.8 G#5.2 F#5.2 E5.4',
  'D5.3 D5.1 F#5.4 -.2 B5.6',
  '-.8 A5.2 F#5.2 E5.4',
  'D5.3 D5.1 F#5.4 -.2 A5.6',
  '-.8 B5.2 A5.2 G#5.4',
  'A5.3 F#5.1 C#5.4 -.2 F#5.6',
  'E5.3 F#5.3 E5.2 C#5.8',
].map(bar);

/** The Hornet: leans on a note, slips a semitone up and back, then leaves a gap. */
const STING = [
  'B2.6 C3.2 B2.4 -.4',
  'E3.3 D3.3 B2.2 -.8',
  'D3.6 D#3.2 D3.4 -.4',
  'F#3.3 E3.3 D3.2 C#3.4 -.4',
].map(bar);
/** Bolt's reply, every second round of hers. */
const RALLY = [
  '-.12 F#4.2 B4.2',
  'E5.6 D5.2 B4.4 -.4',
  '-.12 F#4.2 A4.2',
  'C#5.6 B4.2 A4.4 -.4',
].map(bar);
/** Up at her height the tune comes back over her chords. */
const DUEL = [
  'F#5.4 B5.4 D6.6 C#6.2',
  'B5.6 A5.2 G#5.4 E5.4',
  'A5.4 D6.4 C#6.2 B5.2 A5.4',
  'C#6.6 B5.2 A5.4 F#5.4',
].map(bar);

const LANDING = [
  'E5.4 G#5.4 B5.6 A5.2',
  'C#6.6 B5.2 A5.4 E5.4',
  'A5.4 D6.4 F#5.8',
  'A5.4 D6.12',
].map(bar);
const CALM = [
  'A4.4 D5.4 F#5.8', 'G#5.6 F#5.2 E5.8', 'D5.4 F#5.4 A5.8', 'E5.12 -.4',
  '-.16', '-.16', '-.16', '-.16',
].map(bar);
const HOME_BARS = LANDING.length;

function chordAt(s: MusicSection, n: number): Chord {
  if (s === 'boss') return EYE[n % 4];
  if (s === 'menu') return MENU[n % 4];
  if (s === 'win') return n < HOME_BARS ? HOME[n] : REST[(n - HOME_BARS) % 4];
  return MAIN[n % 8];
}

function melodyAt(s: MusicSection, n: number, fly: boolean): Bar | null {
  switch (s) {
    case 'intro': return fly ? TUNE_UP[n % 8] : null;
    case 'run': return (fly ? TUNE_UP : TUNE)[n % 8];
    case 'fight': return (fly ? TUNE_UP : CALLS)[n % 8];
    case 'mix': return TUNE_UP[n % 8];
    case 'boss': return fly ? DUEL[n % 4] : n % 8 >= 4 ? RALLY[n % 4] : null;
    case 'win': return n < HOME_BARS ? LANDING[n] : CALM[(n - HOME_BARS) % 8];
    default: return null;
  }
}

/** The nearest note of the chord at least a third under `midi`. */
function under(midi: number, ch: Chord): number {
  for (let m = midi - 3; ; m--) if (ch.run.some((x) => (x - m) % 12 === 0)) return m;
}

/** Per-section loudness trim, set from offline measurements against the city. */
export const PORT_TRIM: Record<MusicSection, number> = {
  menu: 1.82, intro: 0.76, run: 0.9, fight: 1.02, mix: 0.97, boss: 0.93, win: 0.87,
};

/** Order of the strings, two bars of eighths: a wave that rises and falls. */
const WAVE = [0, 1, 2, 3, 2, 1, 2, 3, 1, 2, 3, 2, 1, 0, 1, 2];

export function playPort(rig: Rig, l: Lanes, st: Step): void {
  const { section: sec, bar: n, s, t, d, fly } = st;
  const ch = chordAt(sec, n);
  const calm = sec === 'win' && n >= HOME_BARS;
  const cadence = sec === 'win' && !calm;
  const phraseEnd = n % 8 === 7;
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;
  const off = s % 4 === 2;
  const kick = (g = 1): void => {
    I.kick(rig, l.drums, t, g);
    st.pumpKick(t);
  };

  // ── drums: boots on the dock, toms and gusts of wind; no cymbal ticks
  switch (sec) {
    case 'menu': break;
    case 'intro':
      if (s === 0 || s === 8 || s === 10) kick(s === 10 ? 0.4 : 0.6);
      if (off) I.breeze(rig, l.drums, t, 0.7);
      break;
    case 'run':
      if (s === 0 || s === 8 || s === 10) kick(s === 10 ? 0.65 : 1);
      if (s === 4 || s === 12) I.plank(rig, l.drums, t, 0.85);
      if (off) I.breeze(rig, l.drums, t, 0.9);
      break;
    case 'fight':
      if (s === 0 || s === 6 || s === 8 || s === 14) kick(s % 8 === 0 ? 1 : 0.7);
      if (s === 4 || s === 12) I.plank(rig, l.drums, t);
      if (n % 2 === 1 && (s === 11 || s === 13)) I.tom(rig, l.drums, t, s === 11 ? 50 : 45, 0.6);
      if (off) I.breeze(rig, l.drums, t);
      break;
    case 'mix':
      if (beat || s === 14) kick(beat ? 1 : 0.6);
      if (s === 4 || s === 12) { I.plank(rig, l.drums, t); I.clap(rig, l.drums, t, 0.45); }
      if (n % 2 === 1 && s >= 13) I.tom(rig, l.drums, t, 52 - (s - 13) * 3, 0.65);
      if (eighth) I.breeze(rig, l.drums, t, off ? 1.1 : 0.55);
      break;
    case 'boss':
      if (beat || s === 11) kick(beat ? 1 : 0.7);
      if (s === 4 || s === 12) I.plank(rig, l.drums, t, 1.1);
      if (s === 2 || s === 3 || s === 10) I.tom(rig, l.drums, t, s === 10 ? 42 : 47, s === 2 ? 0.75 : 0.55);
      if (off) I.breeze(rig, l.drums, t, 0.9);
      break;
    case 'win':
      if (cadence) {
        if (n < 2) {
          if (beat) kick();
          if (s === 4 || s === 12) I.plank(rig, l.drums, t);
          if (off) I.breeze(rig, l.drums, t);
        } else if (s === 0) { kick(); I.crash(rig, l.drums, t, n === 2 ? 0.8 : 0.35); }
      } else if (s === 4 || s === 12) I.breeze(rig, l.drums, t, 0.5);
      break;
  }
  if (sec !== 'menu' && sec !== 'win') {
    if (s === 0 && n % 8 === 0) I.crash(rig, l.drums, t, sec === 'intro' ? 0.35 : 0.6);
    if (phraseEnd && s === 0) I.riser(rig, l.drums, t, d * 16, sec === 'intro' ? 0.45 : 0.7);
    if (phraseEnd && sec !== 'intro' && s >= 12) I.tom(rig, l.drums, t, 45 + (s - 12) * 3, 0.6 + (s - 12) * 0.1);
  }

  // ── bass: long-short-short, a gallop, from the first run on
  const low = (up: number, len: number, g: number): void => I.rope(rig, l.pump, t, ch.root + up, d * len, g);
  if (sec === 'intro') {
    if (s === 0 || s === 8 || s === 14) low(s === 14 ? 12 : 0, s === 14 ? 1.7 : 5, 0.85);
  } else if (sec === 'run') {
    if (s % 4 !== 1) low(s === 14 ? 7 : s === 15 ? 12 : 0, beat ? 1.7 : 0.9, beat ? 0.95 : 0.7);
  } else if (sec === 'fight') {
    if (s % 8 !== 1 && s % 8 !== 4 && s % 8 !== 5) low(s % 8 === 6 ? 12 : s % 8 === 7 ? 7 : 0, s % 8 === 3 ? 2 : 0.95, beat ? 1 : 0.75);
  } else if (sec === 'mix') {
    if (s % 4 !== 1) low(off ? 12 : 0, beat ? 1.6 : 0.9, beat ? 1 : 0.75);
  } else if (sec === 'boss') {
    // straight and restless, but out of the way of her motif
    if (eighth) low(s === 14 ? 7 : 0, 1.4, beat ? 0.95 : 0.75);
  } else if (sec === 'win') {
    if (cadence && n < 2) { if (s % 4 !== 1) low(0, beat ? 1.7 : 0.9, 0.8); }
    else if (s === 0) low(0, 14, 0.8);
  }

  // ── brass
  if (s === 0) {
    const g = { menu: 1, intro: 1.1, run: 0.9, fight: 0.65, mix: 0.9, boss: 0.6, win: 1.2 }[sec];
    I.sail(rig, l.pump, t, ch.pad, d * 16, g);
  }
  if (sec === 'fight' && !fly && n % 2 === 1 && (s === 0 || s === 3 || s === 6)) I.brass(rig, l.keys, t, ch.pad, d * 1.6, 0.9);
  if (sec === 'mix' && (s === 0 || s === 6 || (s === 12 && n % 2 === 1))) I.brass(rig, l.keys, t, ch.pad, d * 1.8, 0.7);
  // she stops for breath: the brass jumps in
  if (sec === 'boss' && (s === 12 || s === 14 || (n % 2 === 1 && s === 9))) I.brass(rig, l.keys, t, ch.pad.map((m) => m + 12), d * 1.1, 1);

  // ── strings
  const string = (i: number): number => ch.run[WAVE[i % 16]];
  const at8 = (n % 2) * 8 + (s >> 1);
  if (sec === 'menu' || calm) {
    if (eighth && s !== 14) I.lute(rig, l.keys, t, string(at8), 0.55, s === 0 ? 1 : 0.75);
    if (s === 0 && n % 4 === 0) I.buoy(rig, l.keys, t, 74, 0.9);
    if (s === 8 && n % 4 === 2) I.buoy(rig, l.keys, t, 69, 0.8);
  } else if (sec === 'intro') {
    if (eighth) I.lute(rig, l.keys, t, string(at8), 0.4, 0.95);
    if (s === 0 && n % 2 === 0) I.buoy(rig, l.keys, t, n % 4 ? 69 : 74, 1);
  } else if (sec === 'run') {
    if (eighth) I.lute(rig, l.keys, t, string(at8), 0.3, off ? 0.75 : 0.55);
  } else if (sec === 'fight') {
    if (n % 2 === 0 && s >= 8 && eighth) I.lute(rig, l.keys, t, string(at8), 0.28, 0.6);
  } else if (sec === 'mix') {
    I.lute(rig, l.keys, t, string(s), 0.2, beat ? 0.7 : 0.45);
  } else if (sec === 'boss') {
    if (s % 4 === 3 || s === 0) I.lute(rig, l.keys, t, ch.run[(s >> 2) % 4], 0.2, 0.7);
  } else if (cadence && n >= 2 && s < 8 && eighth) {
    I.lute(rig, l.keys, t, ch.run[s >> 1] + (n === 3 ? 12 : 0), 0.8, 0.9);
  }

  // ── lead
  if (sec === 'boss') {
    const hum = STING[n % 4].get(s);
    if (hum) I.buzz(rig, l.lead, t, hum.midi, hum.len * d * 0.95, fly ? 0.65 : 1);
  }
  const note = melodyAt(sec, n, !!fly)?.get(s);
  if (note) {
    const len = note.len * d * 0.95;
    I.whistle(rig, l.lead, t, note.midi, len, calm ? 0.6 : 1);
    if (fly || cadence) I.reed(rig, l.lead, t, under(note.midi, ch), len);
  }
}
