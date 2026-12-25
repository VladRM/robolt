/** Small synthesis primitives. Every node is disconnected when its source ends. */

export const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Where voices go, plus the shared noise buffer and a registry of live sources. */
export interface Rig {
  ctx: BaseAudioContext;
  noise: AudioBuffer;
}

export interface Out {
  dest: AudioNode;
  /** Live sources, so a whole group can be stopped early. */
  live: Set<AudioScheduledSourceNode>;
  /** Called once the last live source has ended. */
  onEmpty?: () => void;
}

export interface Env {
  t: number;
  dur: number;
  gain: number;
  attack?: number;
  /** Time held at full gain after the attack; the rest of `dur` is the release. */
  hold?: number;
}

export interface Filt {
  type: BiquadFilterType;
  freq: number;
  to?: number;
  /** Seconds for freq → to (default: dur). */
  time?: number;
  q?: number;
}

export interface ToneOpts extends Env {
  type?: OscillatorType;
  freq: number;
  to?: number;
  glide?: number;
  detune?: number;
  filter?: Filt;
  /** Vibrato / tremble: rate in Hz, depth in cents. */
  vib?: { rate: number; depth: number; delay?: number };
}

export interface NoiseOpts extends Env {
  filter?: Filt;
  rate?: number;
}

function envelope(rig: Rig, e: Env): GainNode {
  const g = rig.ctx.createGain();
  const a = Math.min(e.attack ?? 0.004, e.dur * 0.9);
  g.gain.value = 0;
  g.gain.setValueAtTime(0, e.t);
  g.gain.linearRampToValueAtTime(e.gain, e.t + a);
  if (e.hold) g.gain.setValueAtTime(e.gain, e.t + Math.min(a + e.hold, e.dur * 0.95));
  g.gain.exponentialRampToValueAtTime(0.0001, e.t + e.dur);
  return g;
}

function filterNode(rig: Rig, f: Filt, t: number, dur: number): BiquadFilterNode {
  const n = rig.ctx.createBiquadFilter();
  n.type = f.type;
  n.Q.value = f.q ?? 0.8;
  n.frequency.value = f.freq;
  n.frequency.setValueAtTime(f.freq, t);
  if (f.to !== undefined) n.frequency.exponentialRampToValueAtTime(Math.max(20, f.to), t + (f.time ?? dur));
  return n;
}

function launch(out: Out, src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  out.live.add(src);
  src.onended = () => {
    src.disconnect();
    for (const n of nodes) n.disconnect();
    out.live.delete(src);
    if (out.live.size === 0) out.onEmpty?.();
  };
}

export function tone(rig: Rig, out: Out, o: ToneOpts): void {
  const { ctx } = rig;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.value = o.freq;
  osc.frequency.setValueAtTime(o.freq, o.t);
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(10, o.to), o.t + (o.glide ?? o.dur));
  if (o.detune) osc.detune.value = o.detune;
  const nodes: AudioNode[] = [];
  let head: AudioNode = osc;
  if (o.filter) {
    const f = filterNode(rig, o.filter, o.t, o.dur);
    head.connect(f);
    head = f;
    nodes.push(f);
  }
  const g = envelope(rig, o);
  head.connect(g);
  g.connect(out.dest);
  nodes.push(g);
  if (o.vib) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = o.vib.rate;
    depth.gain.value = o.vib.depth;
    lfo.connect(depth);
    depth.connect(osc.detune);
    lfo.start(o.t + (o.vib.delay ?? 0));
    lfo.stop(o.t + o.dur + 0.02);
    nodes.push(lfo, depth);
  }
  launch(out, osc, nodes);
  osc.start(o.t);
  osc.stop(o.t + o.dur + 0.02);
}

export function noise(rig: Rig, out: Out, o: NoiseOpts): void {
  const src = rig.ctx.createBufferSource();
  src.buffer = rig.noise;
  src.loop = true;
  if (o.rate) src.playbackRate.value = o.rate;
  const nodes: AudioNode[] = [];
  let head: AudioNode = src;
  if (o.filter) {
    const f = filterNode(rig, o.filter, o.t, o.dur);
    head.connect(f);
    head = f;
    nodes.push(f);
  }
  const g = envelope(rig, o);
  head.connect(g);
  g.connect(out.dest);
  nodes.push(g);
  launch(out, src, nodes);
  src.start(o.t, Math.random() * (rig.noise.duration - 0.1));
  src.stop(o.t + o.dur + 0.02);
}

export function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
