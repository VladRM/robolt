/** WebAudio implementation of AudioEngine. Everything is synthesised; no samples. */
import type { AudioEngine, MusicSection, Sfx, Song } from '../contracts.ts';
import { createAmbience, type Ambience } from './ambience.ts';
import { createGraph, type Graph } from './graph.ts';
import { Sequencer } from './sequencer.ts';
import { playSfx, SFX } from './sfx.ts';
import type { Out } from './synth.ts';

interface SfxVoice { out: Out; node: GainNode }

interface Core {
  g: Graph;
  seq: Sequencer;
  amb: Ambience;
  voices: Map<Sfx, SfxVoice[]>;
}

/** How long the music stays up after a `lift`, in beats: he lands at 5.4. */
const FLY_BEATS = 5;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * `make` supplies the context lazily so a real AudioContext is only created
 * from the unlock() gesture. Pass an OfflineAudioContext to render to a buffer.
 */
function engine(make: () => BaseAudioContext, eager: boolean): AudioEngine {
  let core: Core | null = null;
  let section: MusicSection = 'menu';
  let song: Song = 'city';
  /** Seconds per beat, for effects that must land on one. */
  let spb = 0.5;
  let muffle = 0;
  let volume = 1;

  const applyMuffle = (c: Core): void => {
    // exponential sweep 18 kHz → 500 Hz
    c.g.muffle.frequency.setTargetAtTime(18000 * Math.pow(500 / 18000, muffle), c.g.ctx.currentTime, 0.08);
  };
  const applyVolume = (c: Core): void => {
    c.g.master.gain.setTargetAtTime(volume * volume, c.g.ctx.currentTime, 0.02);
  };

  const build = (): Core => {
    const g = createGraph(make());
    const c: Core = { g, seq: new Sequencer(g), amb: createAmbience(g), voices: new Map() };
    c.seq.setSong(song);
    c.seq.setSection(section);
    c.amb.set(song, section);
    applyMuffle(c);
    applyVolume(c);
    return c;
  };
  /** A real context that is not running has a frozen clock: scheduling would pile up. */
  const ready = (): Core | null => {
    if (!core) return null;
    const ctx = core.g.ctx;
    return typeof AudioContext !== 'undefined' && ctx instanceof AudioContext && ctx.state !== 'running' ? null : core;
  };
  if (eager) core = build();

  return {
    async unlock() {
      core ??= build();
      const ctx = core.g.ctx;
      if (typeof AudioContext !== 'undefined' && ctx instanceof AudioContext && ctx.state !== 'running') {
        try {
          await ctx.resume();
        } catch {
          // not inside a user gesture: a later call will succeed
        }
      }
    },
    sync(beat, bpm, running, bossPhase) {
      if (bpm > 0) spb = 60 / bpm;
      const c = ready();
      c?.seq.sync(beat, bpm, running, bossPhase);
      c?.amb.sync(running);
    },
    setSection(s) {
      section = s;
      core?.seq.setSection(s);
      core?.amb.set(song, s);
    },
    setSong(s) {
      song = s;
      core?.seq.setSong(s);
      core?.amb.set(s, section);
    },
    setMuffle(v) {
      const n = clamp(v, 0, 1);
      if (n === muffle) return;
      muffle = n;
      if (core) applyMuffle(core);
    },
    setVolume(v) {
      volume = clamp(v, 0, 1);
      if (core) applyVolume(core);
    },
    sfx(name, opts = {}) {
      const c = ready();
      if (!c) return;
      if (name === 'lift') c.seq.fly(FLY_BEATS);
      else if (name === 'rage' || name === 'smithRage' || name === 'queenRage') c.seq.rage();
      else if (name === 'queenDie') c.seq.fall();
      if (!volume) return;
      const { ctx, sfx, verbSend, duck } = c.g;
      const now = ctx.currentTime;
      const sp = SFX[name];

      let list = c.voices.get(name);
      if (!list) c.voices.set(name, (list = []));
      while (list.length >= sp.max) {
        const old = list.shift()!;
        old.node.gain.setTargetAtTime(0, now, 0.006);
        for (const s of old.out.live) s.stop(now + 0.03);
      }

      const node = ctx.createGain();
      node.gain.value = sp.gain * clamp(opts.gain ?? 1, 0, 2);
      const extra: AudioNode[] = [node];
      let tail: AudioNode = node;
      if (opts.pan) {
        const p = ctx.createStereoPanner();
        p.pan.value = clamp(opts.pan, -1, 1);
        node.connect(p);
        tail = p;
        extra.push(p);
      }
      tail.connect(sfx);
      const send = ctx.createGain();
      send.gain.value = sp.verb;
      tail.connect(send);
      send.connect(verbSend);
      extra.push(send);

      const out: Out = { dest: node, live: new Set() };
      const voice = { out, node };
      const mine = list;
      out.onEmpty = () => {
        for (const n of extra) n.disconnect();
        const i = mine.indexOf(voice);
        if (i >= 0) mine.splice(i, 1);
      };
      mine.push(voice);
      playSfx(c.g, out, name, now, Math.max(0, Math.floor(opts.step ?? 0)), spb, song);

      if (sp.duck < 1) {
        duck.gain.cancelScheduledValues(now);
        duck.gain.setTargetAtTime(sp.duck, now, 0.008);
        duck.gain.setTargetAtTime(1, now + Math.min(sp.len * 0.6, 1.5), 0.15);
      }
    },
  };
}

export function createAudio(): AudioEngine {
  return engine(() => new AudioContext({ latencyHint: 'interactive' }), false);
}

/** For offline rendering and tests: the same engine on a context you provide. */
export function createAudioOn(ctx: BaseAudioContext): AudioEngine {
  return engine(() => ctx, true);
}
