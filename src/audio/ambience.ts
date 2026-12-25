/**
 * Quiet beds under the music, two for each song: one for the way, one for the boss.
 * City: a turbine hum with stray robot chirps; a hive drone. Ruins: night wind, far creaks and a
 * plucked thread; a restless low string for the Weaver. Harbour: soft wind over the clouds, a buoy
 * bell, a ship far off; darker wind and distant thunder for the Hornet. The beds are built once and
 * only crossfaded, so the node count does not grow, and the ones of the songs that are not playing
 * are unplugged, so they cost nothing.
 */
import type { MusicSection, Song } from '../contracts.ts';
import type { Graph } from './graph.ts';
import { hz, noise, tone, type Out } from './synth.ts';

/** Bed levels, set from offline measurements (about 18 dB under the music). */
const CITY = 0.29;
const HIVE = 0.245;
const NIGHT = 0.34;
const LAIR = 0.245;
const SKY = 0.62;
const EYE = 0.3;
/** Seconds-ish time constant of every crossfade between beds. */
const FADE = 0.6;

interface Bed {
  node: GainNode;
  level: number;
  /** A sound that turns up now and then, at least `rest` seconds apart, at most twice that and a bit. */
  stray?: { play(t: number): void; rest: number };
}
interface Beds { way: Bed; boss: Bed }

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

  const buildRuins = (): Beds => {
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
    return { way: { node: night, level: NIGHT, stray: { play: stray, rest: 6 } }, boss: { node: lair, level: LAIR } };
  };

  const buildPort = (): Beds => {
    const sky = gain(0, g.muffle);
    const eye = gain(0, g.muffle);

    // ── wind over the clouds: two broad streams that come and go by turns, never a whistle
    const wind = gain(0.07, sky);
    const stream = filter('bandpass', 420, 0.6, wind);
    noiseLoop(stream);
    osc('sine', 0.08, gain(150, stream.frequency));
    osc('sine', 0.11, gain(0.03, wind.gain));
    const high = gain(0.022, sky);
    const veil = filter('bandpass', 1300, 0.7, high);
    noiseLoop(veil);
    osc('sine', 0.063, gain(350, veil.frequency));
    osc('sine', 0.09, gain(0.014, high.gain));

    // ── the eye of the storm: lower, heavier air that turns, over a deep fifth
    const gale = gain(0.13, eye);
    const turn = filter('bandpass', 210, 0.9, gale);
    noiseLoop(turn);
    osc('sine', 0.19, gain(80, turn.frequency));
    osc('sine', 0.27, gain(0.045, gale.gain));
    const howl = gain(0.03, eye);
    const throat = filter('bandpass', 560, 4, howl);
    noiseLoop(throat);
    osc('sine', 0.12, gain(140, throat.frequency));
    const deep = gain(0.03, eye);
    osc('sine', hz(35), deep);
    osc('sine', hz(42) * 1.003, deep);

    // ── strays, far away: mostly reverb
    const far = (bed: GainNode, wet: number): AudioNode[] => [-0.6, 0.6].map((pan) => {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(bed);
      p.connect(gain(wet, g.verbSend));
      return p;
    });
    const pick = (from: AudioNode[]): Out => ({ dest: from[Math.random() < 0.5 ? 0 : 1], live: new Set() });
    const quay = far(sky, 0.1);
    const clouds = far(eye, 0.1);
    const harbour = (t: number): void => {
      const out = pick(quay);
      if (Math.random() < 0.4) {
        // an airship answers from another dock
        for (const [i, m] of [50, 57].entries()) {
          tone(g, out, { t: t + i * 0.05, type: 'triangle', freq: hz(m) * 0.985, to: hz(m), glide: 0.25, dur: 1.7, gain: 0.05, attack: 0.3, hold: 0.7, filter: { type: 'lowpass', freq: 600 } });
        }
        return;
      }
      const m = [69, 74, 76][Math.floor(Math.random() * 3)];
      for (let i = 0; i < 2; i++) {
        tone(g, out, { t: t + i * 0.55, freq: hz(m), dur: 1.3, gain: 0.04 - i * 0.015, attack: 0.005 });
        tone(g, out, { t: t + i * 0.55, freq: hz(m) * 2.4, dur: 0.4, gain: 0.007, attack: 0.005 });
      }
    };
    /** It rolls, it never cracks. */
    const thunder = (t: number): void => {
      const out = pick(clouds);
      for (const [at, dur, level] of [[0, 2.2, 1], [0.5, 1.6, 0.7], [1.2, 2.4, 0.8]] as const) {
        noise(g, out, { t: t + at + Math.random() * 0.2, dur, gain: 0.8 * level, attack: 0.35, rate: 0.5, filter: { type: 'lowpass', freq: 190 + Math.random() * 60, to: 70, q: 0.6 } });
      }
    };
    return {
      way: { node: sky, level: SKY, stray: { play: harbour, rest: 7 } },
      boss: { node: eye, level: EYE, stray: { play: thunder, rest: 8 } },
    };
  };

  /** The city's beds exist from the start, the others from the first time their song is played. */
  const build: Record<Exclude<Song, 'city'>, () => Beds> = { ruins: buildRuins, port: buildPort };
  const made: Partial<Record<Song, Beds>> = {
    city: { way: { node: city, level: CITY, stray: { play: chirp, rest: 6 } }, boss: { node: hive, level: HIVE } },
  };
  const bedsOf = (s: Song): Beds => (made[s] ??= build[s as Exclude<Song, 'city'>]());
  let bed: Bed | null = null;
  let playing: Song = 'city';
  let nextStray = -1;
  /** When the beds of the songs left behind have faded out and can be unplugged. */
  let unplugAt = Infinity;

  return {
    set(song, s) {
      const beds = bedsOf(song);
      const next = s === 'boss' ? beds.boss : beds.way;
      if (next === bed) return;
      bed = next;
      nextStray = -1;
      const now = ctx.currentTime;
      if (song !== playing) {
        beds.way.node.connect(g.muffle);
        beds.boss.node.connect(g.muffle);
        playing = song;
        unplugAt = now + FADE * 6;
      }
      for (const { way, boss } of Object.values(made)) {
        for (const b of [way, boss]) b.node.gain.setTargetAtTime(b === next ? b.level : 0, now, FADE);
      }
    },
    sync(running) {
      const now = ctx.currentTime;
      if (now > unplugAt) {
        unplugAt = Infinity;
        for (const [song, { way, boss }] of Object.entries(made)) {
          if (song === playing) continue;
          way.node.disconnect();
          boss.node.disconnect();
        }
      }
      const stray = bed?.stray;
      if (!running || !stray) {
        nextStray = -1;
        return;
      }
      if (nextStray < 0) nextStray = now + 2 + Math.random() * 4;
      if (now < nextStray) return;
      stray.play(now + 0.05);
      nextStray = now + stray.rest + Math.random() * (stray.rest + 1);
    },
  };
}
