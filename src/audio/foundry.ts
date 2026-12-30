/**
 * The score of the Foundry: a work song in A mixolydian, the seven notes of the city's D major with
 * the weight on A, so every pitched effect fits. Boots on 1 and 3, a sledge on 2 and 4, a soft tuned
 * anvil between them, a low brass riff, a cornet that calls and a shift that answers "ho!".
 * For the Smith the third falls from C# to C; the win lifts it again and goes home to D.
 */
import type { MusicSection } from '../contracts.ts';
import type { Lanes, Step } from './arrange.ts';
import { hush } from './boss.ts';
import * as I from './instruments.ts';
import { bar, type Bar } from './song.ts';
import type { Rig } from './synth.ts';

/** `turn`: the step above the root on which the riff swings back. `run`: four bars of metal, low to high. */
interface Chord { root: number; turn: number; pad: readonly number[]; run: readonly [number, number, number, number] }

const A: Chord = { root: 33, turn: 10, pad: [57, 61, 64], run: [61, 64, 69, 73] };
const G: Chord = { root: 31, turn: 9, pad: [55, 59, 62], run: [62, 67, 71, 74] };
const D: Chord = { root: 38, turn: 9, pad: [57, 62, 66], run: [62, 66, 69, 74] };
const Em: Chord = { root: 40, turn: 10, pad: [55, 59, 64], run: [64, 67, 71, 76] };
const Am: Chord = { root: 33, turn: 10, pad: [57, 60, 64], run: [60, 64, 69, 72] };
const C: Chord = { root: 36, turn: 9, pad: [55, 60, 64], run: [60, 64, 67, 72] };

const MAIN = [A, G, D, A, A, G, D, Em];
const SHIFT = [A, A, G, D, A, A, G, Em];
const MENU = [A, D, G, D];
const HOME = [A, G, D, D];
const REST = [D, G, D, A];

/** The hook: long-short-long, up like a hammer, down like a hammer. The gaps belong to the shift. */
const HOOK = [
  'A4.3 B4.1 C#5.4 E5.6 -.2',
  'D5.3 C#5.1 B4.4 G4.4 -.4',
  'A4.3 B4.1 D5.4 F#5.4 E5.4',
  'E5.3 C#5.1 A4.4 -.8',
  'A4.3 B4.1 C#5.4 E5.4 A5.4',
  'G5.6 F#5.2 D5.4 B4.4',
  'F#5.3 E5.1 D5.4 A4.4 D5.4',
  'E5.3 D5.1 B4.4 E5.8',
].map(bar);

const HOOK_UP = [
  'A5.3 B5.1 C#6.4 A5.2 E5.2 A5.4',
  'B5.3 A5.1 G5.4 D5.4 G5.4',
  'F#5.3 G5.1 A5.4 D6.6 C#6.2',
  'C#6.3 B5.1 A5.4 E5.4 -.4',
  'A5.3 B5.1 C#6.4 E6.4 C#6.4',
  'D6.6 B5.2 G5.4 B5.4',
  'A5.3 B5.1 D6.4 A5.4 F#5.4',
  'G5.3 F#5.1 E5.4 B5.8',
].map(bar);

/** Half a bar of call, a bar of room for the punches, half a bar of answer. */
const CALLS = [
  'E5.3 E5.1 A5.4 -.8',
  '-.8 G5.2 F#5.2 E5.4',
  'D5.3 D5.1 G5.4 -.8',
  '-.8 F#5.2 E5.2 D5.4',
  'E5.3 E5.1 A5.4 -.8',
  '-.8 C#6.2 B5.2 A5.4',
  'B5.3 A5.1 G5.4 -.8',
  'E5.3 G5.1 F#5.4 E5.8',
].map(bar);

const KNOCK_OFF = [
  'A4.3 B4.1 C#5.4 E5.4 A5.4',
  'B5.6 A5.2 G5.4 D5.4',
  'F#5.3 G5.1 A5.4 D6.8',
  'A5.2 B5.2 D6.12',
].map(bar);
const CALM = [
  'F#5.6 E5.2 D5.8', 'B4.6 D5.2 G5.8', 'F#5.6 E5.2 A4.8', 'E5.12 -.4',
  '-.16', '-.16', '-.16', '-.16',
].map(bar);
const HOME_BARS = KNOCK_OFF.length;

function chordAt(s: MusicSection, n: number): Chord {
  if (s === 'menu') return MENU[n % 4];
  if (s === 'fight') return SHIFT[n % 8];
  if (s === 'win') return n < HOME_BARS ? HOME[n] : REST[(n - HOME_BARS) % 4];
  return MAIN[n % 8];
}

function melodyAt(s: MusicSection, n: number): Bar | null {
  switch (s) {
    case 'run': return HOOK[n % 8];
    case 'fight': return CALLS[n % 8];
    case 'mix': return HOOK_UP[n % 8];
    case 'win': return n < HOME_BARS ? KNOCK_OFF[n] : CALM[(n - HOME_BARS) % 8];
    default: return null;
  }
}

/** The nearest note of the chord at least a third under `midi`. */
function under(midi: number, ch: Chord): number {
  for (let m = midi - 3; ; m--) if (ch.run.some((x) => (x - m) % 12 === 0)) return m;
}

/** Per-section loudness trim, set from offline measurements against the harbour. */
export const FOUNDRY_TRIM: Record<MusicSection, number> = {
  menu: 1.45, intro: 0.81, run: 0.98, fight: 0.93, mix: 0.92, boss: 0.97, win: 0.9,
};
/** The boss section again, by phases lost. */
export const FOUNDRY_BOSS = [0.97, 0.93, 0.86, 1.05];

/** The riff, step → [interval, length]; 'turn' is the chord's own. */
type Riff = Partial<Record<number, readonly [up: number | 'turn', len: number]>>;
const RIFF: Riff = { 0: [0, 2.6], 3: [0, 0.9], 6: [7, 1.7], 8: [0, 2.6], 11: [0, 0.9], 14: ['turn', 1.7] };
const RIFF_FIGHT: Riff = { 0: [0, 1.7], 3: [0, 0.9], 4: [0, 1.7], 6: [7, 1.6], 10: ['turn', 1.6], 12: [7, 1.6], 14: [0, 1.6] };
const RIFF_MIX: Riff = { 0: [0, 1.7], 2: [12, 0.9], 3: [0, 0.9], 4: [0, 1.7], 6: [7, 1.7], 8: [0, 1.7], 10: [12, 0.9], 11: [0, 0.9], 12: [7, 1.7], 14: ['turn', 1.7] };

function riff(rig: Rig, l: Lanes, st: Step, ch: Chord, from: Riff, gain: number): void {
  const hit = from[st.s];
  if (!hit) return;
  const up = hit[0] === 'turn' ? ch.turn : hit[0];
  I.girder(rig, l.pump, st.t, ch.root + up, st.d * hit[1], gain * (st.s % 8 === 0 ? 1 : 0.8));
}

/** Order of the metal bars, two bars of eighths. */
const ROW = [0, 2, 1, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 2, 1];
/** Where the shift answers in the run, by bar of the phrase. */
const HO: Partial<Record<number, readonly number[]>> = { 1: [12], 3: [8, 12] };

export function playFoundry(rig: Rig, l: Lanes, st: Step): void {
  const { section: sec, bar: n, s, t, d } = st;
  if (sec === 'boss') return playSmith(rig, l, st);
  const ch = chordAt(sec, n);
  const calm = sec === 'win' && n >= HOME_BARS;
  const cadence = sec === 'win' && !calm;
  const phraseEnd = n % 8 === 7;
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;
  const off = s % 4 === 2;
  const back = s === 4 || s === 12;
  const step = (g = 1): void => {
    I.tread(rig, l.drums, t, g);
    st.pumpKick(t);
  };
  /** The anvil keeps to the fifth and the root, under the coins. */
  const ting = (g: number): void => I.anvil(rig, l.keys, t, s === 14 ? 69 : 64, g);

  // ── drums: boots, steam, sledge, anvil
  switch (sec) {
    case 'menu': break;
    case 'intro':
      if (s === 0 || s === 8) step(0.65);
      if (s === 2 || s === 10) I.steam(rig, l.drums, t, 0.7);
      if (s === 14) ting(0.9);
      break;
    case 'run':
      if (s === 0 || s === 8) step();
      if (back) I.sledge(rig, l.drums, t, 0.8);
      if (s === 2 || s === 10) I.steam(rig, l.drums, t, 0.9);
      if (s === 6 || s === 14) ting(s === 6 ? 0.8 : 1);
      break;
    case 'fight':
      if (s === 0 || s === 3 || s === 8 || s === 11) step(s % 8 === 0 ? 1 : 0.65);
      if (back) I.sledge(rig, l.drums, t);
      if (off) I.steam(rig, l.drums, t, s === 14 ? 0.6 : 1);
      if (s === 14) ting(0.9);
      break;
    case 'mix':
      if (beat) step(s % 8 === 0 ? 1 : 0.8);
      if (back) { I.sledge(rig, l.drums, t); I.clap(rig, l.drums, t, 0.4); }
      if (off) I.steam(rig, l.drums, t, 1.1);
      if (s === 6 || s === 14) ting(1);
      break;
    case 'win':
      if (cadence) {
        if (n < 2) {
          if (s === 0 || s === 8) step();
          if (back) I.sledge(rig, l.drums, t);
          if (s === 6 || s === 14) ting(1);
        } else if (s === 0) { step(); I.crash(rig, l.drums, t, n === 2 ? 0.8 : 0.35); }
      } else if (back) I.steam(rig, l.drums, t, 0.45);
      break;
  }
  if (sec !== 'menu' && sec !== 'win') {
    if (s === 0 && n % 8 === 0) I.crash(rig, l.drums, t, sec === 'intro' ? 0.35 : 0.6);
    if (phraseEnd && s === 0) I.riser(rig, l.drums, t, d * 16, sec === 'intro' ? 0.45 : 0.7);
    if (phraseEnd && sec !== 'intro' && s >= 12) I.tom(rig, l.drums, t, 40 + (s - 12) * 3, 0.6 + (s - 12) * 0.1);
  }

  // ── the riff; long roots once the work is done
  if (sec === 'intro') riff(rig, l, st, ch, RIFF, 0.8);
  else if (sec === 'run') riff(rig, l, st, ch, RIFF, 0.95);
  else if (sec === 'fight') riff(rig, l, st, ch, RIFF_FIGHT, 1);
  else if (sec === 'mix') riff(rig, l, st, ch, RIFF_MIX, 0.95);
  else if (cadence && n < 2) riff(rig, l, st, ch, RIFF, 0.9);
  else if (sec === 'win' && s === 0) I.girder(rig, l.pump, t, ch.root, d * 14, 0.7);

  if (s === 0) {
    const g = { menu: 1.1, intro: 1.1, run: 0.9, fight: 0.6, mix: 0.9, win: 1.2 }[sec];
    I.glow(rig, l.pump, t, ch.pad, d * 16, g);
  }

  // ── the shift
  if (sec === 'run' && HO[n % 8]?.includes(s)) I.gang(rig, l.keys, t, ch.pad, d * 2, 0.9);
  if (sec === 'fight' && n % 2 === 1 && !phraseEnd && (s === 0 || s === 4)) I.gang(rig, l.keys, t, ch.pad, d * 1.8, 0.95);
  if (sec === 'mix' && n % 2 === 1 && (s === 0 || s === 12)) I.gang(rig, l.keys, t, ch.pad, d * 2, 0.9);
  if (cadence && n >= 2 && s === 0) I.gang(rig, l.keys, t, ch.pad, d * 8, 0.8);

  // ── warm bars
  const metal = (i: number): number => ch.run[ROW[i % 16]];
  const at8 = (n % 2) * 8 + (s >> 1);
  if (sec === 'menu' || calm) {
    if (eighth && s !== 14) I.ingots(rig, l.keys, t, metal(at8), s === 0 ? 1.1 : 0.8);
    if (s === 8 && n % 2 === 1) I.anvil(rig, l.keys, t, n % 4 === 1 ? 69 : 62, 0.5);
  } else if (sec === 'intro') {
    if (eighth) I.ingots(rig, l.keys, t, metal(at8), 0.95);
  } else if (sec === 'run') {
    if (off) I.ingots(rig, l.keys, t, metal(at8), 0.6);
  } else if (sec === 'mix') {
    if (eighth) I.ingots(rig, l.keys, t, metal(at8) + 12, beat ? 0.6 : 0.8);
  } else if (cadence && n >= 2 && s < 8 && eighth) {
    I.ingots(rig, l.keys, t, ch.run[s >> 1] + (n === 3 ? 12 : 0), 1);
  }

  // ── lead
  const note = melodyAt(sec, n)?.get(s);
  if (note) {
    const len = note.len * d * 0.93;
    I.cornet(rig, l.lead, t, note.midi, len, calm ? 0.6 : 1);
    if (cadence || (sec === 'mix' && note.len > 2)) I.reed(rig, l.lead, t, under(note.midi, ch), len, 0.8);
  }
}

// ───────────── the Smith

const SMITHY = [Am, C, D, Em];
/** Two blows, then he walks up to the next chord. */
const BLOWS = [
  'A2.4 A2.4 -.2 C3.2 D3.2 E3.2',
  'C3.4 C3.4 -.2 D3.2 E3.2 G3.2',
  'D3.4 D3.4 -.2 E3.2 F#3.2 A3.2',
  'B3.6 A3.2 G3.4 E3.4',
].map(bar);
/** Bolt's reply, every second round; then the hook in the Smith's minor; then the hook up where he cannot reach. */
const REPLY = [
  '-.8 E5.2 G5.2 A5.4',
  '-.8 G5.2 E5.2 C5.4',
  '-.8 F#5.2 A5.2 D6.4',
  '-.8 B5.2 G5.2 E5.4',
].map(bar);
const DEFY = [
  'A4.3 B4.1 C5.4 E5.6 D5.2',
  'E5.3 D5.1 C5.4 G5.8',
  'F#5.3 E5.1 D5.4 A5.6 F#5.2',
  'G5.3 F#5.1 E5.4 B4.8',
].map(bar);
const DEFY_UP = [
  'A5.3 B5.1 C6.4 E6.4 C6.4',
  'G5.3 A5.1 C6.4 G5.4 E5.4',
  'A5.3 B5.1 D6.4 A5.4 F#5.4',
  'B5.3 A5.1 G5.4 B5.4 E6.4',
].map(bar);

/** The door hangs open: chords that lean on A and never settle. The laser is the D they wait for. */
const OPEN = [[57, 62, 64], [57, 62, 64], [55, 62, 64], [57, 62, 67]];
const NOW = ['A4.3 B4.1 D5.4 E5.8', '-.16', 'A4.3 B4.1 D5.4 G5.8', '-.8 E5.4 A5.4'].map(bar);

function openDoor(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d } = st;
  const swell = 0.7 + (n % 4) * 0.1;
  if (s === 0 || s === 8) {
    I.tread(rig, l.drums, t, 0.9);
    st.pumpKick(t);
  }
  if (s % 8 === 3) I.heart(rig, l.drums, t, 0.7);
  if (s % 4 === 2) I.steam(rig, l.drums, t, swell);
  if (s === 14) I.anvil(rig, l.keys, t, 69, 1);
  if (n % 4 === 3) {
    if (s === 0) I.riser(rig, l.drums, t, d * 16, 0.6);
    if (s >= 12) I.taiko(rig, l.drums, t, 40 + (s - 12) * 3, 0.45 + (s - 12) * 0.1);
  }
  if (s % 2 === 0) I.girder(rig, l.pump, t, 33, d * 1.6, (s % 8 ? 0.75 : 1) * swell);
  if (s === 0) {
    I.choir(rig, l.keys, t, OPEN[n % 4], d * 16, swell);
    I.glow(rig, l.pump, t, OPEN[n % 4], d * 16, 0.9);
  }
  const note = NOW[n % 4].get(s);
  if (note) I.cornet(rig, l.lead, t, note.midi, note.len * d * 0.95, 0.95);
}

function playSmith(rig: Rig, l: Lanes, st: Step): void {
  const { bar: n, s, t, d, rage } = st;
  if (st.hush) return hush(rig, l, st, 33, rage < 3 ? (o, k) => { I.taiko(rig, o, t, 38 + k * 7, 0.3 + k * 0.5); I.sledge(rig, o, t, k * 0.6); } : null);
  if (rage >= 3) return openDoor(rig, l, st);
  const angry = rage > 0;
  const fury = rage === 2;
  const ch = SMITHY[n % 4];
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;
  const off = s % 4 === 2;

  // ── drums: his two blows open every bar, the boots come faster each time
  if (s === 0 || s === 8 || (angry && beat) || (fury && s === 14)) {
    I.tread(rig, l.drums, t, s % 8 === 0 ? 1 : 0.75);
    st.pumpKick(t);
  }
  if (s === 0 || s === 4) I.taiko(rig, l.drums, t, s ? 43 : 38, 0.75);
  if (s === 4 || s === 12) I.sledge(rig, l.drums, t, angry ? 1.1 : 0.95);
  if (fury && (s === 7 || s === 15)) I.sledge(rig, l.drums, t, 0.35);
  if (off) I.steam(rig, l.drums, t, angry ? 1.1 : 0.9);
  if (s === 0) I.anvil(rig, l.keys, t, n % 2 ? 64 : 57, 1.1);
  if (s === 14) I.anvil(rig, l.keys, t, 64, 0.8);
  if (n % 2 === 1 && s >= (fury ? 12 : 14)) I.taiko(rig, l.drums, t, 50 - (s - 12) * 3, 0.6);
  if (s === 0 && n % (fury ? 4 : 8) === 0) I.crash(rig, l.drums, t, 0.7);
  if (n % 8 === 7 && s === 0) I.riser(rig, l.drums, t, d * 16, 0.75);

  riff(rig, l, st, ch, fury ? RIFF_MIX : angry ? RIFF_FIGHT : RIFF, 0.95);
  if (s === 0) I.glow(rig, l.pump, t, ch.pad, d * 16, 0.6 + rage * 0.15);
  if (angry && n % 2 === 1 && (s === 0 || s === 4)) I.gang(rig, l.keys, t, ch.pad, d * 1.8, 0.8);
  if (fury && eighth) I.ingots(rig, l.keys, t, ch.run[ROW[(n % 2) * 8 + (s >> 1)]] + 12, 0.7);

  // ── his theme in the low brass, an octave wider once he is angry
  const blow = BLOWS[n % 4].get(s);
  if (blow) {
    const len = blow.len * d * 0.9;
    I.horn(rig, l.lead, t, blow.midi, len, 0.9);
    if (angry) I.horn(rig, l.lead, t, blow.midi + 12, len, 0.4);
  }
  const answer = fury ? DEFY_UP : angry ? DEFY : n % 8 >= 4 ? REPLY : null;
  const note = answer?.[n % 4].get(s);
  if (note) I.cornet(rig, l.lead, t, note.midi, note.len * d * 0.93, 0.85);
}
