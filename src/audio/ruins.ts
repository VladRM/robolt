/**
 * The score of The Ruins: E dorian, the same seven notes as the city's D major, so every pitched
 * effect (coins above all) fits both. Plucked strings, a music box, a hollow bass, woody clicks.
 */
import type { MusicSection } from '../contracts.ts';
import type { Lanes, Step } from './arrange.ts';
import { hush } from './boss.ts';
import * as I from './instruments.ts';
import { bar, type Bar } from './song.ts';
import type { Rig } from './synth.ts';

/** `pad`: open, mostly without the root (the bass has it). `harp`: four strings, low to high. */
interface Chord { root: number; pad: readonly number[]; harp: readonly [number, number, number, number] }

const Em: Chord = { root: 40, pad: [55, 62, 66], harp: [64, 67, 71, 74] };
const A: Chord = { root: 33, pad: [55, 61, 64], harp: [64, 67, 69, 73] };
const Bm: Chord = { root: 35, pad: [57, 62, 66], harp: [62, 66, 71, 74] };
const G: Chord = { root: 31, pad: [59, 62, 66], harp: [62, 67, 71, 74] };
const D: Chord = { root: 38, pad: [57, 64, 66], harp: [62, 66, 69, 76] };

const MAIN = [Em, A, Em, Bm, G, D, A, Bm];
const TIPTOE = [Em, Em, G, A, Em, Em, Bm, A];
const LAIR = [Em, G, A, Bm];
const MENU = [Em, G, D, A];
const HOME = [G, A, D, D];
const REST = [D, G, Em, A];

/** The hook: a leap of a fifth in 3+3+2, then a careful climb back down. */
const HOOK = [
  'E5.3 B5.3 A5.2 G5.2 F#5.2 E5.4',
  'C#5.3 E5.3 F#5.2 E5.8',
  'E5.3 B5.3 A5.2 B5.2 D6.2 B5.4',
  'A5.3 F#5.3 D5.2 B4.8',
  'D5.3 G5.3 F#5.2 G5.2 A5.2 B5.4',
  'A5.3 F#5.3 E5.2 F#5.8',
  'E5.3 C#5.3 E5.2 G5.2 F#5.2 E5.4',
  'F#5.3 D5.3 B4.2 D5.4 F#5.4',
].map(bar);

const HOOK_UP = [
  'E5.3 B5.3 A5.1 B5.1 D6.2 B5.2 A5.2 B5.2',
  'C#6.3 A5.3 E5.2 A5.4 B5.2 C#6.2',
  'E6.3 B5.3 G5.2 B5.2 A5.2 G5.2 F#5.2',
  'D6.3 B5.3 F#5.2 B5.8',
  'D6.3 B5.3 G5.2 A5.2 B5.2 D6.4',
  'A5.3 F#5.3 D5.2 F#5.2 A5.2 D6.4',
  'C#6.3 E6.3 C#6.2 A5.2 B5.2 C#6.4',
  'B5.3 D6.3 C#6.2 B5.4 F#5.4',
].map(bar);

/** Tiptoe, stop, answer. */
const CALLS = [
  '-.2 B5.1 B5.1 -.2 A5.2 -.2 G5.2 F#5.2 E5.2',
  '-.8 E5.2 G5.2 F#5.4',
  '-.2 D6.1 D6.1 -.2 B5.2 -.2 A5.2 G5.2 D5.2',
  '-.8 C#5.2 E5.2 A5.4',
  '-.2 B5.1 B5.1 -.2 A5.2 -.2 G5.2 F#5.2 E5.2',
  '-.8 B4.2 E5.2 G5.4',
  '-.2 F#5.1 F#5.1 -.2 D5.2 -.2 C#5.2 D5.2 F#5.2',
  'E5.3 E5.3 C#5.2 E5.8',
].map(bar);

/** The Weaver's riff: one string keeps ringing while another creeps down over it. */
const RIFF = [
  'E4.2 B4.1 E4.2 A4.1 E4.2 G4.2 F#4.2 G4.1 A4.1 F#4.2',
  'D4.2 B4.1 D4.2 A4.1 D4.2 G4.2 F#4.2 G4.1 A4.1 B4.2',
  'E4.2 C#5.1 E4.2 B4.1 E4.2 A4.2 G4.2 A4.1 B4.1 G4.2',
  'F#4.2 D5.1 F#4.2 C#5.1 F#4.2 B4.2 A4.2 B4.2 D5.2',
].map(bar);
/** Her voice over every second round of the riff. */
const EERIE = ['B5.10 A5.6', 'B5.8 D6.8', 'C#6.10 B5.6', 'F#5.14 -.2'].map(bar);

const HOMECOMING = [
  'D5.3 G5.3 A5.2 B5.4 G5.4',
  'E5.3 A5.3 B5.2 C#6.4 E6.4',
  'D6.6 A5.2 F#5.8',
  'A5.4 D6.12',
].map(bar);
const CALM = [
  'D5.6 A5.6 G5.4', 'F#5.4 D5.12', 'E5.6 B5.6 A5.4', 'E5.12 -.4',
  '-.16', '-.16', '-.16', '-.16',
].map(bar);
const HOME_BARS = HOMECOMING.length;

function chordAt(s: MusicSection, n: number): Chord {
  if (s === 'boss') return LAIR[n % 4];
  if (s === 'fight') return TIPTOE[n % 8];
  if (s === 'menu') return MENU[n % 4];
  if (s === 'win') return n < HOME_BARS ? HOME[n] : REST[(n - HOME_BARS) % 4];
  return MAIN[n % 8];
}

function melodyAt(s: MusicSection, n: number): Bar | null {
  switch (s) {
    case 'run': return HOOK[n % 8];
    case 'mix': return HOOK_UP[n % 8];
    case 'fight': return CALLS[n % 8];
    case 'boss': return RIFF[n % 4];
    case 'win': return n < HOME_BARS ? HOMECOMING[n] : CALM[(n - HOME_BARS) % 8];
    default: return null;
  }
}

/** Per-section loudness trim, set from offline measurements against the city. */
export const RUINS_TRIM: Record<MusicSection, number> = {
  menu: 1.95, intro: 0.72, run: 0.8, fight: 0.95, mix: 0.98, boss: 0.93, win: 0.78,
};
/** The boss section again, by phases lost. */
export const RUINS_BOSS = [0.93, 0.78];

/** Order in which the harp's four strings are picked, two bars' worth of eighths. */
const WEAVE = [0, 2, 1, 3, 2, 1, 3, 2, 0, 1, 2, 3, 1, 3, 2, 1];
const WOOD: Partial<Record<MusicSection, readonly number[]>> = {
  run: [3, 11, 14], fight: [2, 5, 7, 10, 13], mix: [3, 6, 11, 14], boss: [2, 5, 13],
};
const WOOD_PITCH = [76, 71, 74, 69];
/** Knocks that climb into the next phrase. */
const ROLL = [64, 66, 69, 71];

export function playRuins(rig: Rig, l: Lanes, st: Step): void {
  const { section: sec, bar: n, s, t, d } = st;
  if (st.hush) return hush(rig, l, st, 40, (o, k) => { I.wood(rig, o, t, 64 + Math.round(k * 10), 0.6 + k * 0.5); I.skin(rig, o, t, k * 0.9); });
  const angry = sec === 'boss' && st.rage > 0;
  const ch = chordAt(sec, n);
  const calm = sec === 'win' && n >= HOME_BARS;
  const cadence = sec === 'win' && !calm;
  const phraseEnd = n % 8 === 7;
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;
  const kick = (g = 1): void => {
    I.kick(rig, l.drums, t, g);
    st.pumpKick(t);
  };

  // ── drums: spider legs rather than cymbals
  switch (sec) {
    case 'menu': break;
    case 'intro':
      if (s === 0 || s === 10) kick(0.55);
      if (eighth) I.tick(rig, l.drums, t, s % 4 === 2 ? 0.9 : 0.5);
      break;
    case 'run': // half time
      if (s === 0 || s === 6 || s === 10) kick(s === 0 ? 1 : 0.75);
      if (s === 8) I.skin(rig, l.drums, t);
      if (eighth) I.tick(rig, l.drums, t, s % 4 === 2 ? 1 : 0.6);
      break;
    case 'fight':
      if (s === 0 || s === 3 || s === 8 || s === 11) kick(s % 8 === 0 ? 1 : 0.7);
      if (s === 4 || s === 12) I.skin(rig, l.drums, t);
      I.tick(rig, l.drums, t, s % 4 === 2 ? 1 : 0.45);
      break;
    case 'mix':
      if (beat) kick();
      if (s === 4 || s === 12) { I.skin(rig, l.drums, t); I.clap(rig, l.drums, t, 0.6); }
      if (s % 4 === 2) I.hat(rig, l.drums, t, 0.7, true);
      else I.tick(rig, l.drums, t, 0.6);
      break;
    case 'boss':
      if (beat || s === 3 || s === 11) kick(beat ? 1 : 0.7);
      if (s === 4 || s === 12) I.skin(rig, l.drums, t, 1.15);
      if (s === 6 || s === 14) I.tom(rig, l.drums, t, s === 6 ? 45 : 40, 0.75);
      I.tick(rig, l.drums, t, eighth ? 0.9 : 0.5);
      if (angry) {
        if (s === 0 || s === 10) I.taiko(rig, l.drums, t, s ? 45 : 40, 0.7);
        if (s === 4 || s === 12) I.clap(rig, l.drums, t, 0.5);
        if (n % 2 === 1 && s >= 13) I.tom(rig, l.drums, t, 52 - (s - 13) * 4, 0.8);
      }
      break;
    case 'win':
      if (cadence) {
        if (n < 2) {
          if (beat) kick();
          if (s === 4 || s === 12) I.skin(rig, l.drums, t);
          if (eighth) I.tick(rig, l.drums, t, 0.8);
        } else if (s === 0) { kick(); I.crash(rig, l.drums, t, n === 2 ? 0.9 : 0.4); }
      } else if (s % 4 === 2) I.tick(rig, l.drums, t, 0.5);
      break;
  }
  const wood = WOOD[sec]?.indexOf(s) ?? -1;
  if (wood >= 0) I.wood(rig, l.drums, t, WOOD_PITCH[(wood + n) % 4], 0.9);
  if (sec !== 'menu' && sec !== 'win') {
    // something scuttles past at the end of every other bar
    if (n % 2 === 1 && s === 13) for (let i = 0; i < 5; i++) I.tick(rig, l.drums, t + i * d * 0.5, 0.5 + i * 0.12);
    if (s === 0 && n % 8 === 0) I.crash(rig, l.drums, t, sec === 'intro' ? 0.4 : 0.7);
    if (phraseEnd && s === 0) I.riser(rig, l.drums, t, d * 16, sec === 'intro' ? 0.5 : 0.8);
    if (phraseEnd && sec !== 'intro' && s >= 12) I.wood(rig, l.drums, t, ROLL[s - 12], 0.8 + (s - 12) * 0.15);
  }

  // ── bass
  const root = ch.root;
  const low = (up: number, len: number, g: number): void => I.hollow(rig, l.pump, t, root + up, d * len, g);
  if (sec === 'intro') {
    if (s === 0 || s === 6 || s === 10) low(0, s === 0 ? 5 : 3, 0.8);
  } else if (sec === 'run') {
    if (s === 0) low(0, 5.4, 1);
    if (s === 6) low(0, 1.8, 0.85);
    if (s === 8 || s === 10) low(7, 1.8, 0.8);
    if (s === 14) low(12, 1.7, 0.75);
  } else if (sec === 'fight') {
    if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) low(s % 8 === 6 ? 12 : 0, 1.5, s % 8 === 0 ? 1 : 0.8);
  } else if (sec === 'mix') {
    if (eighth) low(s % 4 === 2 ? 12 : 0, 1.7, s % 4 === 2 ? 0.75 : 0.95);
  } else if (sec === 'boss') {
    if (angry || s % 4 !== 1) low(s === 14 ? 12 : 0, 0.95, beat ? 1 : 0.8);
  } else if (sec === 'win') {
    if (cadence && n < 2) { if (eighth) low(0, 1.7, 0.8); }
    else if (s === 0) low(0, 14, 0.8);
  }

  // ── pad
  if (s === 0) {
    const g = { menu: 0.9, intro: 1.1, run: 1, fight: 0.6, mix: 0.9, boss: 0.7, win: 1.3 }[sec];
    I.mist(rig, l.pump, t, ch.pad, d * 16, g);
  }

  // ── harp and music box
  const string = (i: number): number => ch.harp[WEAVE[i % 16]];
  const at8 = (n % 2) * 8 + (s >> 1);
  if (sec === 'menu') {
    if (eighth && s !== 14) I.box(rig, l.keys, t, string(at8) + 12, s === 0 ? 1.1 : 0.8);
  } else if (sec === 'intro') {
    if (eighth) I.silk(rig, l.keys, t, string(at8), 0.3, 0.8);
    if (s === 0 || s === 6 || s === 12) I.box(rig, l.keys, t, ch.harp[3 - s / 6] + 12, 0.8);
  } else if (sec === 'run') {
    if (eighth) I.silk(rig, l.keys, t, string(at8), 0.28, 0.5);
  } else if (sec === 'fight') {
    // the empty half of each bar is answered from up high
    if (n % 2 === 1 && (s === 0 || s === 3 || s === 6)) I.box(rig, l.keys, t, ch.harp[s / 3] + 12, 0.9);
    if (s === 4 || s === 12) for (const m of ch.harp.slice(1)) I.silk(rig, l.keys, t, m, 0.2, 0.45);
  } else if (sec === 'mix') {
    I.silk(rig, l.keys, t, string(s), 0.22, beat ? 0.65 : 0.45);
    if (s === 0 || s === 6 || s === 12) I.box(rig, l.keys, t, ch.harp[3 - s / 6] + 12, 0.8);
  } else if (angry) {
    I.silk(rig, l.keys, t, string(s) + 12, 0.18, beat ? 0.55 : 0.35);
  } else if (calm) {
    if (eighth) I.box(rig, l.keys, t, string(at8) + 12, 0.7);
  } else if (cadence && n >= 2 && s < 8 && eighth) {
    I.silk(rig, l.keys, t, ch.harp[s >> 1] + (n === 3 ? 12 : 0), 0.8, 0.7);
  }

  // ── lead
  const note = melodyAt(sec, n)?.get(s);
  if (note) {
    const len = note.len * d;
    if (sec === 'boss') {
      I.creep(rig, l.lead, t, note.midi, len);
    } else {
      I.dulcimer(rig, l.lead, t, note.midi, len, calm ? 0.6 : 1);
    }
  }
  if (sec === 'boss' && (angry || n % 8 >= 4)) {
    const cry = EERIE[n % 4].get(s);
    if (cry) {
      I.glass(rig, l.lead, t, cry.midi, cry.len * d);
      if (angry) I.horn(rig, l.lead, t, ch.root + 24, cry.len * d * 0.95, 0.6);
    }
  }
}
