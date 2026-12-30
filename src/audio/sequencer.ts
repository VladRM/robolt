/** 16th-note scheduler driven by the game's beat clock. */
import { BEATS_PER_BAR, type MusicSection, type Song } from '../contracts.ts';
import { CITY_BOSS, playStep, SECTION_TRIM, type Lanes, type Step } from './arrange.ts';
import { FOUNDRY_BOSS, FOUNDRY_TRIM, playFoundry } from './foundry.ts';
import type { Graph } from './graph.ts';
import { HIVE_BOSS, HIVE_TRIM, playHive } from './hive.ts';
import { playPort, PORT_BOSS, PORT_TRIM } from './port.ts';
import { playRuins, RUINS_BOSS, RUINS_TRIM } from './ruins.ts';
import type { Out, Rig } from './synth.ts';

/** `boss`: the trim of the boss section after 0, 1, 2... lost phases; its length says how far the music grows. */
interface Score { trim: Record<MusicSection, number>; boss: readonly number[]; play(rig: Rig, l: Lanes, st: Step): void }
const SCORES: Record<Song, Score> = {
  city: { trim: SECTION_TRIM, boss: CITY_BOSS, play: playStep },
  ruins: { trim: RUINS_TRIM, boss: RUINS_BOSS, play: playRuins },
  port: { trim: PORT_TRIM, boss: PORT_BOSS, play: playPort },
  foundry: { trim: FOUNDRY_TRIM, boss: FOUNDRY_BOSS, play: playFoundry },
  hive: { trim: HIVE_TRIM, boss: HIVE_BOSS, play: playHive },
};

const LOOKAHEAD = 0.12;
const STEPS_PER_BEAT = 4;
const STEPS_PER_BAR = STEPS_PER_BEAT * BEATS_PER_BAR;
/** The Queen needs at least this many beats to fall before the music may come back. */
const FALL_BEATS = 6.5;

/** Everything scheduled since the last (re)start, so it can be faded out as one. */
interface Epoch {
  lanes: Lanes;
  pump: GainNode;
  nodes: GainNode[];
}

export class Sequencer {
  private epoch: Epoch | null = null;
  private next = 0;
  private lastBeat = 0;
  private section: MusicSection = 'menu';
  private pending: MusicSection | null = null;
  private startBar = 0;
  private score = SCORES.city;
  /** The next start counts its bars from there: a new song begins at its beginning. */
  private fresh = false;
  /** Beat until which the hero is in the air. */
  private flyEnd = -Infinity;
  /** Phases the boss has lost, and the bar where the music comes back after the last of them. */
  private rages = 0;
  private back = -Infinity;
  /** The last boss fell and the win music knows it. */
  private freed = false;
  /** Nothing has been played since the last (re)start. */
  private first = true;
  private g: Graph;

  constructor(g: Graph) {
    this.g = g;
  }

  /** Takes effect at once: what was playing fades out quickly. */
  setSong(s: Song): void {
    if (this.score === SCORES[s]) return;
    this.score = SCORES[s];
    this.fresh = true;
    this.calm();
    this.stop();
  }

  /** The hero took off: scores that care play their flying form for this long. */
  fly(beats: number): void {
    this.flyEnd = this.lastBeat + beats;
  }

  /** A phase of the boss is over: the music drops at once and returns fuller on the bar line where she attacks again, 4 to 8 beats later (as in the sim). */
  rage(): void {
    if (this.section !== 'boss') return;
    this.rages = Math.min(this.rages + 1, this.score.boss.length - 1);
    this.back = Math.ceil(this.lastBeat / BEATS_PER_BAR) + 1;
    this.stop();
  }

  /** The last boss falls: the fight breaks off at once, and the win begins on the first bar line that leaves her time to go. */
  fall(): void {
    if (this.section !== 'boss') return;
    this.stop();
    this.section = 'win';
    this.pending = null;
    this.rages = 0;
    this.freed = true;
    this.back = Math.ceil((this.lastBeat + FALL_BEATS) / BEATS_PER_BAR);
  }

  private calm(): void {
    this.rages = 0;
    this.freed = false;
    this.back = -Infinity;
  }

  setSection(s: MusicSection): void {
    if (!this.epoch) {
      if (s !== this.section) this.calm();
      this.section = s;
      this.pending = null;
    } else this.pending = s === this.section ? null : s;
  }

  sync(beat: number, bpm: number, running: boolean, bossPhase?: number): void {
    if (!running || !(bpm > 0) || !Number.isFinite(beat)) {
      this.stop();
      return;
    }
    const jumped = beat < this.lastBeat - 0.02 || beat > this.lastBeat + 1;
    if (jumped) {
      this.flyEnd = -Infinity;
      this.calm();
    }
    this.lastBeat = beat;
    if (!this.epoch || jumped) this.restart(beat);
    const now = this.g.ctx.currentTime;
    const spb = 60 / bpm;
    const d = spb / STEPS_PER_BEAT;
    for (;;) {
      const when = now + (this.next / STEPS_PER_BEAT - beat) * spb;
      if (when >= now + LOOKAHEAD) break;
      const step = this.next++;
      // Steps missed by a hitch are dropped rather than played in a burst.
      if (when < now - 0.03) continue;
      this.play(step, Math.max(now, when), d, bossPhase);
    }
  }

  private play(step: number, t: number, d: number, bossPhase?: number): void {
    const epoch = this.epoch!;
    const s = ((step % STEPS_PER_BAR) + STEPS_PER_BAR) % STEPS_PER_BAR;
    const barNo = Math.floor(step / STEPS_PER_BAR);
    if (s === 0 && this.pending) {
      this.section = this.pending;
      this.pending = null;
      this.startBar = barNo;
      this.calm();
    }
    const hush = Math.max(0, this.back * STEPS_PER_BAR - step);
    if (s === 0 && barNo === this.back) this.startBar = barNo;
    const fresh = this.first;
    this.first = false;
    const bar = Math.max(0, barNo - this.startBar);
    // The game restores the encounter phase on a checkpoint retry, including after a beat rewind.
    const rage = this.section === 'boss' ? Math.min(bossPhase ?? this.rages, this.score.boss.length - 1) : 0;
    const trim = this.section === 'boss' ? this.score.boss[rage] : this.score.trim[this.section];
    for (const n of epoch.nodes) n.gain.setValueAtTime(trim, t);
    this.score.play(this.g, epoch.lanes, {
      section: this.section, bar, s, t, d, fly: step / STEPS_PER_BEAT < this.flyEnd, rage, freed: this.freed, hush, fresh,
      pumpKick: (at) => {
        epoch.pump.gain.setTargetAtTime(0.4, at, 0.005);
        epoch.pump.gain.setTargetAtTime(1, at + 0.04, 0.07);
      },
    });
  }

  private restart(beat: number): void {
    this.stop();
    this.next = Math.ceil(beat * STEPS_PER_BEAT - 1e-4);
    const barNo = Math.floor(beat / BEATS_PER_BAR);
    if (this.pending) {
      this.section = this.pending;
      this.pending = null;
      this.startBar = barNo;
      this.calm();
    } else if (this.fresh || barNo < this.startBar) this.startBar = barNo;
    this.fresh = false;
    this.epoch = this.makeEpoch();
    this.first = true;
  }

  /** Fade and release whatever is ringing or queued. */
  stop(): void {
    const e = this.epoch;
    if (!e) return;
    this.epoch = null;
    const now = this.g.ctx.currentTime;
    for (const n of e.nodes) {
      n.gain.cancelScheduledValues(now);
      n.gain.setTargetAtTime(0, now, 0.015);
    }
    const outs: Out[] = [e.lanes.drums, e.lanes.pump, e.lanes.keys, e.lanes.lead];
    let left = 0;
    const release = (): void => {
      if (--left > 0) return;
      for (const n of e.nodes) n.disconnect();
      e.pump.disconnect();
    };
    for (const o of outs) {
      if (o.live.size === 0) continue;
      left++;
      o.onEmpty = release;
      for (const src of o.live) src.stop(now + 0.09);
    }
    if (left === 0) { left = 1; release(); }
  }

  private makeEpoch(): Epoch {
    const { ctx, drums, music, verbSend } = this.g;
    const node = (to: AudioNode): GainNode => {
      const n = ctx.createGain();
      n.connect(to);
      return n;
    };
    const drumOut = node(drums);
    const musicOut = node(music);
    const verbOut = node(verbSend);
    const pump = ctx.createGain();
    pump.connect(musicOut);
    const send = (amount: number): GainNode => {
      const n = ctx.createGain();
      n.connect(musicOut);
      const v = ctx.createGain();
      v.gain.value = amount;
      n.connect(v);
      v.connect(verbOut);
      return n;
    };
    const keys = send(0.3);
    const leadIn = send(0.24);
    const out = (dest: AudioNode): Out => ({ dest, live: new Set() });
    return {
      pump,
      nodes: [drumOut, musicOut, verbOut],
      lanes: { drums: out(drumOut), pump: out(pump), keys: out(keys), lead: out(leadIn) },
    };
  }
}
