/**
 * Quiet beds under the music: a turbine hum with stray robot chirps in the city, a hive drone for
 * the boss; night wind, far creaks and a plucked thread in the ruins, with a restless low string for
 * the Weaver. The beds are built once and only crossfaded, so the node count does not grow, and the
 * ones of the song that is not playing are unplugged, so they cost nothing.
 */
import type { MusicSection, Song } from '../contracts.ts';
import type { Graph } from './graph.ts';
import { hz, tone, type Out } from './synth.ts';

/** Bed levels, set from offline measurements (about 18 dB under the music). */
const CITY = 0.29;
const HIVE = 0.245;
const NIGHT = 0.34;
const LAIR = 0.245;
/** Seconds-ish time constant of the city ↔ hive crossfade. */
const FADE = 0.6;

export interface Ambience {
  set(song: Song, s: MusicSection): void;
  /** Called every frame: only the stray sounds need scheduling. */
  sync(running: boolean): void;
}

export function createAmbience(g: Graph): Ambience {
  const { ctx } = g;
  const gain = (v: number, to: AudioNode | AudioParam): GainNode => {
    const n = ctx.createGain();
    n.gain.value = v;
    n.connect(to as AudioNode);
    return n;
  };
  const osc = (type: OscillatorType, freq: number, to: AudioNode | AudioParam): void => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(to as AudioNode);
    o.start();
  };
  const filter = (type: BiquadFilterType, freq: number, q: number, to: AudioNode): BiquadFilterNode => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const noiseLoop = (to: AudioNode): void => {
    const s = ctx.createBufferSource();
    s.buffer = g.noise;
    s.loop = true;
    s.connect(to);
    s.start();
  };

  // behind the muffle filter, so pause and hits dull the beds too; the volume comes later in the chain
  const city = gain(0, g.muffle);
  const hive = gain(0, g.muffle);

  // ── turbine: a D major fifth, slightly detuned so it slowly beats, and air chopped by the blades
  for (const [midi, level] of [[38, 0.5], [45, 0.3], [50, 0.34], [57, 0.12]] as const) {
    const v = gain(level * 0.06, city);
    osc('sine', hz(midi), v);
    osc('sine', hz(midi) * 1.004, v);
  }
  const air = gain(0.025, city);
  noiseLoop(filter('bandpass', 420, 0.9, air));
  osc('sine', 1.3, gain(0.012, air.gain));

  // ── hive: a low B growl that breathes, and wet pulses
  const drone = gain(0.05, hive);
  const throat = filter('lowpass', 260, 5, drone);
  for (const f of [hz(35), hz(35) * 1.012, hz(42) * 0.995]) osc('sawtooth', f, throat);
  osc('sine', 0.13, gain(90, throat.frequency));

  // a sine sharpened into short swells drives both loudness and filter: "blorp ... blorp"
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.pow(Math.max(0, i / 512 - 1), 5);
  shaper.curve = curve;
  osc('sine', 0.55, shaper);
  const pulse = gain(0, hive);
  const wet = filter('bandpass', 170, 7, pulse);
  noiseLoop(wet);
  osc('sine', 82, wet);
  shaper.connect(gain(0.3, pulse.gain));
  shaper.connect(gain(420, wet.frequency));

  // ── chirps come from a little to the left or right
  const side = (pan: number): AudioNode => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(city);
    return p;
  };
  const sides = [side(-0.6), side(0.6)];
  const chirp = (t: number): void => {
    const out: Out = { dest: sides[Math.random() < 0.5 ? 0 : 1], live: new Set() };
    const notes = [86, 88, 90, 93];
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const m = notes[Math.floor(Math.random() * notes.length)];
      tone(g, out, { t: t + i * 0.11, freq: hz(m - 2), to: hz(m), glide: 0.05, dur: 0.09, gain: 0.12, attack: 0.015 });
    }
  };

  /** Built the first time the ruins are played. */
  const buildRuins = (): { night: GainNode; lair: GainNode; stray(t: number): void } => {
    const night = gain(0, g.muffle);
    const lair = gain(0, g.muffle);

    // ── wind that comes and goes, with a thin whistle through the broken shells
    const wind = gain(0.09, night);
    const gust = filter('bandpass', 330, 0.8, wind);
    noiseLoop(gust);
    osc('sine', 0.09, gain(130, gust.frequency));
    osc('sine', 0.13, gain(0.04, wind.gain));
    const whistle = gain(0.03, night);
    const reed = filter('bandpass', 740, 14, whistle);
    noiseLoop(reed);
    osc('sine', 0.07, gain(120, reed.frequency));
    osc('sine', 0.11, gain(0.025, whistle.gain));
    const deep = gain(0.02, night);
    osc('sine', hz(40), deep);
    osc('sine', hz(47) * 1.003, deep);

    // ── the lair: a low string bowed nervously, breathing, over the same kind of wind
    const bow = gain(0.045, lair);
    const body = filter('lowpass', 240, 4, bow);
    for (const f of [hz(40), hz(40) * 1.014, hz(47) * 0.996]) osc('sawtooth', f, body);
    osc('sine', 0.17, gain(90, body.frequency));
    osc('sine', 7.3, gain(0.016, bow.gain));
    const draught = gain(0.06, lair);
    const cold = filter('bandpass', 520, 2, draught);
    noiseLoop(cold);
    osc('sine', 0.21, gain(200, cold.frequency));

    // ── strays, far away: mostly reverb
    const far = [-0.7, 0.7].map((pan) => {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(night);
      p.connect(gain(0.12, g.verbSend));
      return p;
    });
    const stray = (t: number): void => {
      const out: Out = { dest: far[Math.random() < 0.5 ? 0 : 1], live: new Set() };
      if (Math.random() < 0.45) {
        // a hollow creak: something heavy leans a little further
        const f = 82 + Math.random() * 30;
        tone(g, out, {
          t, type: 'sawtooth', freq: f, to: f * 1.3, dur: 0.9, gain: 0.3, attack: 0.3, hold: 0.2,
          vib: { rate: 13 + Math.random() * 6, depth: 130 }, filter: { type: 'bandpass', freq: 420, to: 640, q: 5 },
        });
        return;
      }
      const threads = [64, 66, 71, 74, 76];
      const from = Math.floor(Math.random() * 3);
      for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) {
        const f = hz(threads[from + i]);
        tone(g, out, { t: t + i * 0.16, type: 'triangle', freq: f * 1.012, to: f, glide: 0.03, dur: 0.7, gain: 0.13, attack: 0.004 });
      }
    };
    return { night, lair, stray };
  };

  type Kind = 'city' | 'hive' | 'night' | 'lair';
  const LEVEL: Record<Kind, number> = { city: CITY, hive: HIVE, night: NIGHT, lair: LAIR };
  let ruins: ReturnType<typeof buildRuins> | null = null;
  let kind: Kind | null = null;
  let playing: Song = 'city';
  let nextStray = -1;
  /** When the other song's beds have faded out and can be unplugged. */
  let unplugAt = Infinity;
  const beds = (s: Song): [Kind, GainNode][] => (s === 'city' ? [['city', city], ['hive', hive]] : ruins ? [['night', ruins.night], ['lair', ruins.lair]] : []);

  return {
    set(song, s) {
      const boss = s === 'boss';
      const next: Kind = song === 'city' ? (boss ? 'hive' : 'city') : boss ? 'lair' : 'night';
      if (next === kind) return;
      kind = next;
      const now = ctx.currentTime;
      if (song !== playing) {
        if (song === 'ruins') ruins ??= buildRuins();
        for (const [, bed] of beds(song)) bed.connect(g.muffle);
        playing = song;
        nextStray = -1;
        unplugAt = now + FADE * 6;
      }
      for (const [k, bed] of [...beds('city'), ...beds('ruins')]) bed.gain.setTargetAtTime(k === next ? LEVEL[k] : 0, now, FADE);
    },
    sync(running) {
      const now = ctx.currentTime;
      if (now > unplugAt) {
        unplugAt = Infinity;
        for (const [, bed] of beds(playing === 'city' ? 'ruins' : 'city')) bed.disconnect();
      }
      if (!running || (kind !== 'city' && kind !== 'night')) {
        nextStray = -1;
        return;
      }
      if (nextStray < 0) nextStray = now + 2 + Math.random() * 4;
      if (now < nextStray) return;
      if (kind === 'city') chirp(now + 0.05);
      else ruins!.stray(now + 0.05);
      nextStray = now + 6 + Math.random() * 7;
    },
  };
}
