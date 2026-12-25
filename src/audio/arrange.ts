/** The city's arrangement: turns (section, bar, 16th) into instrument calls. */
import type { MusicSection } from '../contracts.ts';
import * as I from './instruments.ts';
import { chordAt, melodyAt, WIN_CADENCE_BARS } from './song.ts';
import type { Out, Rig } from './synth.ts';

export interface Lanes {
  drums: Out;
  /** Sidechained to the kick. */
  pump: Out;
  keys: Out;
  lead: Out;
}

export interface Step {
  section: MusicSection;
  /** Bars since the section started. */
  bar: number;
  /** 16th within the bar. */
  s: number;
  t: number;
  /** Seconds per 16th. */
  d: number;
  /** The hero is up in the air. */
  fly?: boolean;
  /** Dips the sidechain at time t. */
  pumpKick(t: number): void;
}

/** Per-section loudness trim, set from offline measurements. */
export const SECTION_TRIM: Record<MusicSection, number> = {
  menu: 1.6, intro: 0.75, run: 0.73, fight: 0.95, mix: 1, boss: 0.95, win: 0.85,
};

const OSTINATO = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1];

export function playStep(rig: Rig, l: Lanes, st: Step): void {
  const { section: sec, bar, s, t, d } = st;
  const ch = chordAt(sec, bar);
  const calm = sec === 'win' && bar >= WIN_CADENCE_BARS;
  const cadence = sec === 'win' && !calm;
  const phraseEnd = bar % 8 === 7;
  const beat = s % 4 === 0;
  const eighth = s % 2 === 0;
  const kick = (g = 1): void => {
    I.kick(rig, l.drums, t, g);
    st.pumpKick(t);
  };

  // ── drums
  switch (sec) {
    case 'menu': break;
    case 'intro':
      if (s === 0 || s === 8) kick(0.55);
      if (eighth) I.hat(rig, l.drums, t, s % 4 === 2 ? 0.9 : 0.55);
      break;
    case 'run':
      if (beat) kick();
      if (s === 4 || s === 12) I.clap(rig, l.drums, t);
      if (eighth) I.hat(rig, l.drums, t, s % 4 === 2 ? 1 : 0.6);
      break;
    case 'fight':
      if (beat || s === 10) kick(s === 10 ? 0.7 : 1);
      if (s === 4 || s === 12) I.snare(rig, l.drums, t);
      I.hat(rig, l.drums, t, s % 4 === 2 ? 1 : 0.45);
      break;
    case 'mix':
      if (beat || s === 15) kick(s === 15 ? 0.6 : 1);
      if (s === 4 || s === 12) { I.snare(rig, l.drums, t); I.clap(rig, l.drums, t, 0.7); }
      if (s % 4 === 2) I.hat(rig, l.drums, t, 0.9, true);
      else I.hat(rig, l.drums, t, 0.55);
      break;
    case 'boss':
      if (beat || s === 7 || s === 14) kick(beat ? 1 : 0.7);
      if (s === 4 || s === 12) I.snare(rig, l.drums, t, 1.1);
      if (s === 3 || s === 6 || s === 11) I.tom(rig, l.drums, t, s === 11 ? 38 : 43, 0.8);
      if (bar % 2 === 1 && s >= 13) I.tom(rig, l.drums, t, 50 - (s - 13) * 5, 0.9);
      if (eighth) I.hat(rig, l.drums, t, 0.7);
      break;
    case 'win':
      if (cadence) {
        if (bar < 2) {
          if (beat) kick();
          if (s === 4 || s === 12 || (bar === 1 && s > 12)) I.snare(rig, l.drums, t);
          if (eighth) I.hat(rig, l.drums, t, 0.7);
        } else if (s === 0) { kick(); I.crash(rig, l.drums, t, bar === 2 ? 1.2 : 0.6); }
      } else if (s % 4 === 2) I.hat(rig, l.drums, t, 0.35);
      break;
  }

  // ── transitions: crash on each 8-bar phrase, fill + riser into the next one
  const drums = sec !== 'menu' && sec !== 'win';
  if (drums) {
    if (s === 0 && bar % 8 === 0) I.crash(rig, l.drums, t, sec === 'intro' ? 0.5 : 0.9);
    if (phraseEnd && s === 0) I.riser(rig, l.drums, t, d * 16, sec === 'intro' ? 0.6 : 1);
    if (phraseEnd && sec !== 'intro' && s >= 12) I.snare(rig, l.drums, t, 0.35 + (s - 12) * 0.18);
  }

  // ── bass
  const root = ch.root;
  if (sec === 'intro') {
    if (eighth) I.bass(rig, l.pump, t, root, d * 1.7, 0.75);
  } else if (sec === 'run') {
    if (s % 4 === 2) I.bass(rig, l.pump, t, root, d * 1.8);
    if (s === 7 || s === 15) I.bass(rig, l.pump, t, root + 12, d * 0.9, 0.7);
    if (s === 0 || s === 8) I.bass(rig, l.pump, t, root, d * 1.6, 0.8);
  } else if (sec === 'fight' || sec === 'mix') {
    if (s % 4 !== 1) I.bass(rig, l.pump, t, root + (s % 4 === 3 ? 12 : 0), d * 0.95, s % 4 === 3 ? 0.7 : 0.9);
  } else if (sec === 'boss') {
    I.bass(rig, l.pump, t, root + (s % 8 === 6 ? 12 : 0), d * 0.9, beat ? 1 : 0.75);
  } else if (sec === 'win') {
    if (cadence ? (bar < 2 ? eighth : s === 0) : s === 0) {
      I.bass(rig, l.pump, t, root, cadence && bar < 2 ? d * 1.7 : d * 14, 0.8);
    }
  }

  // ── pad
  if (s === 0) {
    const g = { menu: 1.3, intro: 1, run: 0.9, fight: 0.7, mix: 0.95, boss: 0.9, win: 1.2 }[sec];
    I.pad(rig, l.pump, t, ch.notes, d * 16, g);
  }

  // ── arpeggio
  const [a, b, c] = ch.notes;
  const arp = [a, b, c, a + 12, c, b, c, a + 12];
  if (sec === 'menu') {
    if (eighth) I.pluck(rig, l.keys, t, arp[(s / 2) % 8] + 12, s === 0 ? 1.1 : 0.85);
  } else if (sec === 'intro') {
    if (eighth) I.pluck(rig, l.keys, t, arp[(s / 2) % 8] + 12, 1);
  } else if (sec === 'run') {
    if (s % 4 === 2) I.pluck(rig, l.keys, t, arp[(s >> 2) % 8] + 12, 0.8);
  } else if (sec === 'mix') {
    I.pluck(rig, l.keys, t, arp[s % 8] + 12, s % 4 === 0 ? 0.8 : 0.55);
  } else if (calm) {
    if (eighth) I.pluck(rig, l.keys, t, arp[(s / 2) % 8] + 12, 0.7);
  }

  // ── stabs / ostinato
  if (sec === 'fight' && (s === 2 || s === 6 || (bar % 2 === 1 && s === 11))) {
    I.stab(rig, l.keys, t, ch.notes, d * 1.4);
  }
  if (sec === 'mix' && bar % 2 === 0 && (s === 0 || s === 3 || s === 6)) I.stab(rig, l.keys, t, ch.notes, d * 1.4, 0.7);
  if (sec === 'boss' && OSTINATO[s]) {
    I.stab(rig, l.keys, t, [root + 24, root + 31], d * 1.1, beat ? 1.15 : 0.85);
  }

  // ── lead
  const note = melodyAt(sec, bar)?.get(s);
  if (note) I.lead(rig, l.lead, t, note.midi, note.len * d * 0.92, calm ? 0.6 : 1);

}
