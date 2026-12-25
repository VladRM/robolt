/**
 * Quiet beds under the music: a turbine hum with stray robot chirps in the city, a hive drone for
 * the boss. The beds are built once and only crossfaded, so the node count does not grow.
 */
import type { MusicSection } from '../contracts.ts';
import type { Graph } from './graph.ts';
import { hz, tone, type Out } from './synth.ts';

/** Bed levels, set from offline measurements (about 18 dB under the music). */
const CITY = 0.29;
const HIVE = 0.245;
/** Seconds-ish time constant of the city ↔ hive crossfade. */
const FADE = 0.6;

export interface Ambience {
  setSection(s: MusicSection): void;
  /** Called every frame: only the chirps need scheduling. */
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
  let nextChirp = -1;
  const chirp = (t: number): void => {
    const out: Out = { dest: sides[Math.random() < 0.5 ? 0 : 1], live: new Set() };
    const notes = [86, 88, 90, 93];
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const m = notes[Math.floor(Math.random() * notes.length)];
      tone(g, out, { t: t + i * 0.11, freq: hz(m - 2), to: hz(m), glide: 0.05, dur: 0.09, gain: 0.12, attack: 0.015 });
    }
  };

  let kind: 'city' | 'hive' | null = null;
  return {
    setSection(s) {
      const next = s === 'boss' ? 'hive' : 'city';
      if (next === kind) return;
      kind = next;
      const now = ctx.currentTime;
      city.gain.setTargetAtTime(next === 'city' ? CITY : 0, now, FADE);
      hive.gain.setTargetAtTime(next === 'hive' ? HIVE : 0, now, FADE);
    },
    sync(running) {
      const now = ctx.currentTime;
      if (!running || kind !== 'city') {
        nextChirp = -1;
        return;
      }
      if (nextChirp < 0) nextChirp = now + 2 + Math.random() * 4;
      if (now < nextChirp) return;
      chirp(now + 0.05);
      nextChirp = now + 6 + Math.random() * 7;
    },
  };
}
