/** Static mix graph: drum/music/sfx buses, shared reverb, muffle filter, limiter. */
import { makeNoise, type Rig } from './synth.ts';

export interface Graph extends Rig {
  /** Music-side inputs (per-epoch nodes connect here). */
  drums: GainNode;
  music: GainNode;
  /** Reverb send used by the music. */
  verbSend: GainNode;
  sfx: GainNode;
  /** Ducked under sound effects. */
  duck: GainNode;
  tone: BiquadFilterNode;
  muffle: BiquadFilterNode;
  /** The player's volume, last before the safety curve. */
  master: GainNode;
}

export const MUSIC_TONE = 7500;

function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += 0.45 * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - i / len, 3);
    }
  }
  return buf;
}

/** Linear below the knee, then rounds off so the output can never reach full scale. */
function safetyCurve(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const c = new Float32Array(n);
  const knee = 0.8;
  const top = 0.97;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee));
    c[i] = Math.sign(x) * y;
  }
  return c;
}

export function createGraph(ctx: BaseAudioContext): Graph {
  const gain = (v: number, to?: AudioNode): GainNode => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };

  const safety = ctx.createWaveShaper();
  safety.curve = safetyCurve();
  safety.connect(ctx.destination);
  const master = gain(1, safety);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 4;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  // Chrome's compressor adds its own make-up gain; trim it back.
  const trim = gain(0.72, master);
  limiter.connect(trim);

  const muffle = ctx.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 18000;
  muffle.Q.value = 0.5;
  muffle.connect(limiter);

  const sfx = gain(0.9, limiter);

  const toneF = ctx.createBiquadFilter();
  toneF.type = 'lowpass';
  toneF.frequency.value = MUSIC_TONE;
  toneF.Q.value = 0.4;
  toneF.connect(muffle);
  const duck = gain(1, toneF);
  const music = gain(0.8, duck);
  const drums = gain(0.85, toneF);

  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 1.4);
  verb.connect(gain(0.5, muffle));
  const verbSend = gain(1, verb);

  return { ctx, noise: makeNoise(ctx), drums, music, verbSend, sfx, duck, tone: toneF, muffle, master };
}
