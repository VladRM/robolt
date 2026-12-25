/** Music instruments, built from the primitives in synth.ts. */
import { hz, noise, tone, type Out, type Rig } from './synth.ts';

export function kick(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, freq: 155, to: 46, glide: 0.09, dur: 0.24, gain: 0.8 * gain, attack: 0.002, hold: 0.03 });
  noise(r, o, { t, dur: 0.018, gain: 0.18 * gain, attack: 0.001, filter: { type: 'highpass', freq: 3000 } });
}

export function snare(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 220, to: 160, dur: 0.11, gain: 0.36 * gain });
  noise(r, o, { t, dur: 0.17, gain: 0.34 * gain, filter: { type: 'bandpass', freq: 2300, q: 0.7 } });
}

export function clap(r: Rig, o: Out, t: number, gain = 1): void {
  for (let i = 0; i < 3; i++) {
    noise(r, o, {
      t: t + i * 0.011, dur: i === 2 ? 0.14 : 0.02, gain: 0.3 * gain, attack: 0.001,
      filter: { type: 'bandpass', freq: 1500, q: 1.1 },
    });
  }
}

export function hat(r: Rig, o: Out, t: number, gain = 1, open = false): void {
  noise(r, o, {
    t, dur: open ? 0.19 : 0.045, gain: 0.17 * gain, attack: 0.002,
    filter: { type: 'highpass', freq: open ? 6500 : 8000 },
  });
}

export function tom(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi) * 1.6, to: hz(midi), glide: 0.08, dur: 0.3, gain: 0.55 * gain });
  noise(r, o, { t, dur: 0.06, gain: 0.12 * gain, filter: { type: 'lowpass', freq: 1200 } });
}

export function crash(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 1.3, gain: 0.2 * gain, filter: { type: 'highpass', freq: 4500 } });
}

export function riser(r: Rig, o: Out, t: number, dur: number, gain = 1): void {
  noise(r, o, {
    t, dur, gain: 0.15 * gain, attack: dur * 0.92,
    filter: { type: 'bandpass', freq: 500, to: 7000, q: 1.5 },
  });
}

export function bass(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, type: 'sine', freq: hz(midi), dur, gain: 0.3 * gain, attack: 0.006, hold: dur * 0.6 });
  tone(r, o, {
    t, type: 'sawtooth', freq: hz(midi + 12), dur, gain: 0.14 * gain, hold: dur * 0.3,
    filter: { type: 'lowpass', freq: 1400, to: 260, q: 3 },
  });
}

export function pad(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const detune of [-9, 9]) {
      tone(r, o, {
        t, type: 'sawtooth', freq: hz(n), detune, dur: dur + 0.25, gain: 0.034 * gain,
        attack: Math.min(0.25, dur * 0.3), hold: dur * 0.65,
        filter: { type: 'lowpass', freq: 1900, q: 0.3 },
      });
    }
  }
}

export function pluck(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, {
    t, type: 'square', freq: hz(midi), dur: 0.2, gain: 0.065 * gain,
    filter: { type: 'lowpass', freq: 4500, to: 700, time: 0.12, q: 2 },
  });
  tone(r, o, { t, type: 'triangle', freq: hz(midi), dur: 0.26, gain: 0.08 * gain });
}

/** The hook voice: two detuned saws ("brass") over a thin square ("chip"). */
export function lead(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const vib = dur > 0.3 ? { rate: 5.5, depth: 14, delay: 0.18 } : undefined;
  for (const detune of [-7, 7]) {
    tone(r, o, {
      t, type: 'sawtooth', freq: f, detune, vib, dur: dur + 0.07, gain: 0.082 * gain,
      attack: 0.014, hold: dur * 0.7,
      filter: { type: 'lowpass', freq: 1100, to: 4200, time: 0.05, q: 1.2 },
    });
  }
  tone(r, o, { t, type: 'square', freq: f, vib, dur: dur + 0.04, gain: 0.038 * gain, hold: dur * 0.6 });
}

export function stab(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    tone(r, o, {
      t, type: 'sawtooth', freq: hz(n), dur, gain: 0.065 * gain, attack: 0.012, hold: dur * 0.4,
      filter: { type: 'lowpass', freq: 700, to: 3400, time: 0.04, q: 1.5 },
    });
  }
}

// ───────────── The Ruins

/** One spider leg on stone. */
export function tick(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 0.028, gain: 0.5 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 5200, q: 2.2 } });
}

export function wood(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi) * 1.15, to: hz(midi), glide: 0.012, dur: 0.075, gain: 0.3 * gain, attack: 0.001 });
}

/** A loose drum skin: the snare, without the wires. */
export function skin(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 290, to: 175, glide: 0.05, dur: 0.15, gain: 0.4 * gain, attack: 0.002 });
  noise(r, o, { t, dur: 0.13, gain: 0.36 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 1700, q: 0.7 } });
}

/** Odd harmonics only: a bass blown through a pipe. */
export function hollow(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur, gain: 0.34 * gain, attack: 0.006, hold: dur * 0.55 });
  tone(r, o, {
    t, type: 'square', freq: hz(midi + 12), dur, gain: 0.12 * gain, attack: 0.006, hold: dur * 0.35,
    filter: { type: 'lowpass', freq: 900, to: 240, q: 1.5 },
  });
}

export function mist(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const detune of [-7, 7]) {
      tone(r, o, {
        t, type: 'square', freq: hz(n), detune, dur: dur + 0.25, gain: 0.024 * gain,
        attack: Math.min(0.4, dur * 0.35), hold: dur * 0.6,
        filter: { type: 'lowpass', freq: 700, to: 1100, time: dur * 0.5, q: 0.4 },
      });
    }
  }
}

/** A plucked thread. */
export function silk(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, {
    t, type: 'sawtooth', freq: f * 1.012, to: f, glide: 0.03, dur, gain: 0.1 * gain, attack: 0.002,
    filter: { type: 'lowpass', freq: 3600, to: 500, time: 0.14, q: 1 },
  });
  tone(r, o, { t, type: 'triangle', freq: f, dur, gain: 0.09 * gain, attack: 0.003 });
}

export function box(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur: 0.45, gain: 0.1 * gain, attack: 0.003 });
  tone(r, o, { t, freq: hz(midi + 24), dur: 0.09, gain: 0.018 * gain, attack: 0.002 });
}

/** The melody of The Ruins: two struck strings that keep ringing, and a music box on top. */
export function dulcimer(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const ring = Math.max(0.3, dur * 1.25);
  for (const detune of [-6, 6]) {
    tone(r, o, {
      t, type: 'sawtooth', freq: f, detune, dur: ring, gain: 0.1 * gain, attack: 0.004, hold: dur * 0.3,
      filter: { type: 'lowpass', freq: 4200, to: 1100, time: 0.2, q: 1 },
    });
  }
  tone(r, o, { t, freq: f, dur: ring, gain: 0.07 * gain, attack: 0.004, hold: dur * 0.4 });
}

/** The Weaver's riff: a low string snapped hard, doubled an octave down. */
export function creep(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, {
    t, type: 'sawtooth', freq: f * 1.015, to: f, glide: 0.03, dur: dur + 0.08, gain: 0.17 * gain, attack: 0.003, hold: dur * 0.4,
    filter: { type: 'lowpass', freq: 4200, to: 900, time: 0.12, q: 2.5 },
  });
  tone(r, o, {
    t, type: 'square', freq: f / 2, dur: dur + 0.04, gain: 0.09 * gain, attack: 0.003, hold: dur * 0.4,
    filter: { type: 'lowpass', freq: 1500, to: 500, q: 1 },
  });
}

/** A wet finger on glass. */
export function glass(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, {
    t, type: 'triangle', freq: hz(midi - 1), to: hz(midi), glide: 0.12, dur: dur + 0.1, gain: 0.09 * gain,
    attack: 0.12, hold: dur * 0.6, vib: { rate: 5, depth: 18, delay: 0.25 },
  });
}
