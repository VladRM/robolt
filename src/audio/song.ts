/** The city's score: chords, melodies and which layers each section plays. D major / B minor. */
import type { MusicSection } from '../contracts.ts';

export interface Chord { root: number; notes: readonly [number, number, number] }

const D: Chord = { root: 38, notes: [62, 66, 69] };
const A: Chord = { root: 33, notes: [61, 64, 69] };
const Bm: Chord = { root: 35, notes: [62, 66, 71] };
const G: Chord = { root: 31, notes: [62, 67, 71] };
const Em: Chord = { root: 40, notes: [64, 67, 71] };
const Fs: Chord = { root: 30, notes: [61, 66, 70] };

export interface Note { midi: number; len: number }
/** One bar as step (0..15) → note. */
export type Bar = ReadonlyMap<number, Note>;

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "D5.2 F#5.2 -.4" : note.lengthInSixteenths, '-' is a rest. */
export function bar(src: string): Bar {
  const out = new Map<number, Note>();
  let step = 0;
  for (const tok of src.split(' ')) {
    const [name, l] = tok.split('.');
    const len = Number(l);
    const m = /^([A-G])(#?)(\d)$/.exec(name);
    if (m) out.set(step, { midi: 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] ? 1 : 0), len });
    step += len;
  }
  return out;
}

const HOOK = [
  'D5.2 F#5.2 A5.4 F#5.2 A5.2 B5.2 A5.2',
  'E5.6 C#5.2 E5.4 -.4',
  'D5.2 F#5.2 B5.4 A5.2 F#5.2 E5.2 D5.2',
  'D5.6 B4.2 D5.4 -.4',
  'D5.2 F#5.2 A5.4 F#5.2 A5.2 B5.2 A5.2',
  'E5.3 E5.3 F#5.2 E5.4 C#5.4',
  'D5.2 B4.2 D5.2 G5.2 F#5.4 E5.4',
  'A4.2 C#5.2 E5.2 F#5.2 E5.8',
].map(bar);

const HOOK_UP = [
  'D5.1 E5.1 F#5.2 A5.3 A5.1 F#5.2 A5.2 D6.2 B5.2',
  'C#6.4 A5.2 E5.2 A5.4 B5.2 C#6.2',
  'D6.3 B5.3 F#5.2 B5.4 A5.2 F#5.2',
  'G5.6 B5.2 A5.4 G5.2 F#5.2',
  'D5.1 E5.1 F#5.2 A5.3 A5.1 F#5.2 A5.2 D6.2 B5.2',
  'C#6.3 B5.3 A5.2 E5.4 A5.4',
  'B5.2 D6.2 B5.2 G5.2 A5.4 B5.4',
  'C#6.2 B5.2 A5.2 E5.2 A5.8',
].map(bar);

/** Short answering calls, leaving room for the punches. */
const CALLS = [
  '-.8 A4.2 D5.2 F#5.4',
  'E5.2 -.2 E5.2 -.10',
  '-.8 B4.2 D5.2 F#5.4',
  'D5.2 -.2 D5.2 -.10',
  '-.8 A4.2 D5.2 A5.4',
  'E5.2 -.2 E5.2 -.10',
  '-.4 G5.2 F#5.2 D5.4 -.4',
  'E5.3 E5.3 E5.2 A5.8',
].map(bar);

const BOSS = [
  'B4.3 B4.3 D5.2 C#5.2 B4.2 F#4.4',
  'G4.3 G4.3 B4.2 D5.6 B4.2',
  'E5.3 E5.3 G5.2 F#5.2 E5.2 B4.4',
  'F#5.6 E5.2 C#5.4 A#4.4',
].map(bar);

const FANFARE = [
  'D5.2 D5.1 D5.1 G5.4 B5.4 G5.4',
  'A5.2 A5.1 A5.1 C#6.4 A5.4 C#6.4',
  'D6.6 A5.2 D6.8',
  'F#6.12 -.4',
].map(bar);

const CALM = [
  'F#5.8 A5.8', 'G5.8 B5.8', 'A5.8 E5.8', 'F#5.12 -.4',
  '-.16', '-.16', '-.16', '-.16',
].map(bar);

export const WIN_CADENCE_BARS = FANFARE.length;
const WIN_CHORDS = [G, A, D, D];
const WIN_LOOP = [D, G, A, D];

const MAIN = [D, A, Bm, G, D, A, G, A];
const BOSS_CHORDS = [Bm, G, Em, Fs];
const MENU_CHORDS = [D, Bm, G, A];

/** `n` = bars since the section started. */
export function chordAt(s: MusicSection, n: number): Chord {
  if (s === 'boss') return BOSS_CHORDS[n % 4];
  if (s === 'menu') return MENU_CHORDS[n % 4];
  if (s === 'win') return n < WIN_CADENCE_BARS ? WIN_CHORDS[n] : WIN_LOOP[(n - WIN_CADENCE_BARS) % 4];
  return MAIN[n % 8];
}

export function melodyAt(s: MusicSection, n: number): Bar | null {
  switch (s) {
    case 'run': return HOOK[n % 8];
    case 'mix': return HOOK_UP[n % 8];
    case 'fight': return CALLS[n % 8];
    case 'boss': return BOSS[n % 4];
    case 'win': return n < WIN_CADENCE_BARS ? FANFARE[n] : CALM[(n - WIN_CADENCE_BARS) % 8];
    default: return null;
  }
}
