import { createAmbience } from '../src/audio/ambience.ts';
import { createAudio, createAudioOn } from '../src/audio/engine.ts';
import { createGraph } from '../src/audio/graph.ts';
import { Sequencer } from '../src/audio/sequencer.ts';
import { SFX } from '../src/audio/sfx.ts';
import type { MusicSection, Sfx, Song } from '../src/contracts.ts';

const audio = createAudio();
const SECTIONS: MusicSection[] = ['menu', 'intro', 'run', 'fight', 'mix', 'boss', 'win'];
const SONGS: Song[] = ['city', 'ruins'];
const NAMES = Object.keys(SFX) as Sfx[];

let running = false;
let beat = 0;
let bpm = 128;
let last = performance.now();
let step = 0;

const $ = (id: string): HTMLElement => document.getElementById(id)!;
function button(row: string, text: string, fn: (b: HTMLButtonElement) => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => void audio.unlock().then(() => fn(b));
  $(row).append(b);
  return b;
}
function slider(label: string, min: number, max: number, value: number, stepSize: number, fn: (v: number) => void): void {
  const l = document.createElement('label');
  const i = document.createElement('input');
  Object.assign(i, { type: 'range', min: String(min), max: String(max), step: String(stepSize), value: String(value) });
  i.oninput = () => fn(Number(i.value));
  l.append(label, i);
  $('ctl').append(l);
}
const toggle = (label: string, fn: (on: boolean) => void): void => {
  let on = false;
  button('ctl', label, (b) => { on = !on; b.classList.toggle('on', on); fn(on); });
};

button('transport', 'Play / pause', (b) => { running = !running; b.classList.toggle('on', running); });
button('transport', 'Restart (beat 0)', () => { beat = 0; });
const songButtons = SONGS.map((s, i) => {
  const b = button('sections', `♪ ${s}`, (x) => { audio.setSong(s); songButtons.forEach((y) => y.classList.toggle('on', y === x)); });
  b.classList.toggle('on', i === 0);
  return b;
});
const sectionButtons = SECTIONS.map((s) => button('sections', s, (b) => {
  audio.setSection(s);
  sectionButtons.forEach((x) => x.classList.toggle('on', x === b));
}));
for (const n of NAMES) button('sfx', n, () => audio.sfx(n, { step }));
slider('volume', 0, 1, 1, 0.05, (v) => audio.setVolume(v));
slider('muffle', 0, 1, 0, 0.01, (v) => audio.setMuffle(v));
slider('tempo', 90, 160, bpm, 1, (v) => { bpm = v; });
slider('sfx step', 0, 16, 0, 1, (v) => { step = v; });

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) beat += (dt * bpm) / 60;
  audio.sync(beat, bpm, running);
  $('info').textContent = `beat ${beat.toFixed(1)} · bar ${Math.floor(beat / 4)} · ${bpm} bpm`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ───────────── offline rendering, used to measure levels
export interface Stats { peak: number; rms: number; nan: number; end: number }

interface RenderOpts {
  song?: Song;
  section?: MusicSection;
  sfx?: Sfx;
  step?: number;
  beats?: number;
  bpm?: number;
  muffle?: number;
  /** Jump the beat clock back to 0 after this many beats. */
  jumpAt?: number;
  startBar?: number;
}

async function render(o: RenderOpts): Promise<Stats> {
  const rate = 44100;
  const tempo = o.bpm ?? 128;
  const secs = o.sfx ? SFX[o.sfx].len + 2.2 : ((o.beats ?? 16) * 60) / tempo;
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * rate), rate);
  const a = createAudioOn(ctx);
  if (o.song) a.setSong(o.song);
  if (o.muffle) a.setMuffle(o.muffle);
  if (o.sfx) {
    // not at t=0: the compressor has not settled there and short effects read far too quiet
    const { sfx, step } = o;
    void ctx.suspend(0.5).then(() => { a.sfx(sfx, { step }); void ctx.resume(); });
  }
  else {
    a.setSection(o.section ?? 'run');
    const offset = (o.startBar ?? 0) * 4;
    const at = (t: number): number => {
      const b = (t * tempo) / 60;
      return o.jumpAt !== undefined && b >= o.jumpAt ? b - o.jumpAt : b + offset;
    };
    // start the section "at bar 0" then jump to the requested bar inside the same phrase
    a.sync(at(0), tempo, true);
    for (let t = 0.02; t < secs; t += 0.02) {
      void ctx.suspend(t).then(() => {
        a.sync(at(ctx.currentTime), tempo, true);
        void ctx.resume();
      });
    }
  }
  const buf = await ctx.startRendering();
  let peak = 0, sum = 0, nan = 0, end = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      const x = d[i];
      if (!Number.isFinite(x)) { nan++; continue; }
      const m = Math.abs(x);
      if (m > peak) peak = m;
      if (m > 0.003 && i > end) end = i;
      sum += x * x;
    }
  }
  return { peak, rms: Math.sqrt(sum / (buf.length * buf.numberOfChannels)), nan, end: end / rate - (o.sfx ? 0.5 : 0) };
}

function measure(buf: AudioBuffer, from = 0): { peak: number; rms: number; loud: number } {
  const win = Math.floor(buf.sampleRate * 0.1);
  const start = Math.floor(from * buf.sampleRate);
  let peak = 0, sum = 0, loud = 0;
  for (let at = start; at < buf.length; at += win) {
    let w = 0;
    const end = Math.min(buf.length, at + win);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = at; i < end; i++) {
        peak = Math.max(peak, Math.abs(d[i]));
        w += d[i] * d[i];
      }
    }
    sum += w;
    loud = Math.max(loud, Math.sqrt(w / ((end - at) * buf.numberOfChannels)));
  }
  return { peak, rms: Math.sqrt(sum / ((buf.length - start) * buf.numberOfChannels)), loud };
}

/** Calls `fn` every `dt` seconds of rendered time. */
function every(ctx: OfflineAudioContext, secs: number, dt: number, fn: (t: number) => void): void {
  for (let k = 1; k * dt < secs; k++) {
    const t = k * dt;
    void ctx.suspend(t).then(() => { fn(t); void ctx.resume(); });
  }
}

/** Effects fired together at 0.5 s; `loud` is the loudest 100 ms. */
async function stack(names: Sfx[], gap = 0): Promise<{ peak: number; rms: number; loud: number }> {
  const ctx = new OfflineAudioContext(2, 44100 * 3, 44100);
  const a = createAudioOn(ctx);
  names.forEach((n, i) => void ctx.suspend(0.5 + i * gap + i * 0.003).then(() => { a.sfx(n); void ctx.resume(); }));
  return measure(await ctx.startRendering(), 0.5);
}

/** Music alone or ambience alone, through the real mix graph. Skips the first 4 s (fade-in). */
async function layer(section: MusicSection, what: 'music' | 'ambience', song: Song = 'city', secs = 34): Promise<{ peak: number; rms: number; loud: number }> {
  const tempo = 128;
  const ctx = new OfflineAudioContext(2, 44100 * secs, 44100);
  const g = createGraph(ctx);
  const part = what === 'music' ? new Sequencer(g) : null;
  const amb = what === 'ambience' ? createAmbience(g) : null;
  part?.setSong(song);
  part?.setSection(section);
  amb?.set(song, section);
  const tick = (t: number): void => { part?.sync((t * tempo) / 60, tempo, true); amb?.sync(true); };
  tick(0);
  every(ctx, secs, 0.02, tick);
  return measure(await ctx.startRendering(), 4);
}

/** 60 s of the whole engine; counts nodes created and not yet disconnected, sampled every 6 s. */
async function nodes(song: Song = 'city'): Promise<number[][]> {
  const secs = 60, rate = 22050, tempo = 128;
  const ctx = new OfflineAudioContext(2, rate * secs + 128, rate);
  const alive = new Set<AudioNode>();
  let made = 0;
  const rec = ctx as unknown as Record<string, (...args: unknown[]) => AudioNode>;
  for (const k of ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter', 'createStereoPanner', 'createWaveShaper', 'createConvolver', 'createDynamicsCompressor']) {
    const make = rec[k].bind(ctx);
    rec[k] = (...args) => {
      const n = make(...args);
      made++;
      alive.add(n);
      const off = n.disconnect.bind(n) as () => void;
      n.disconnect = () => { alive.delete(n); off(); };
      return n;
    };
  }
  const a = createAudioOn(ctx);
  a.setSong(song);
  const samples: number[][] = [];
  let k = 0;
  const run: MusicSection[] = ['run', 'boss'];
  every(ctx, secs, 0.02, (t) => {
    // sections swap every 6 s; the last 5 s are silent, leaving only the permanent nodes
    const on = t < 55;
    a.setSection(run[Math.floor(t / 6) % 2]);
    a.sync((t * tempo) / 60, tempo, on);
    k++;
    if (on && k % 100 === 0) a.sfx(k % 200 ? 'revive' : 'bruteDie');
    if (k === 1 || k % 500 === 0 || k === 2990) samples.push([Math.round(t), alive.size, made]);
  });
  await ctx.startRendering();
  return samples;
}

declare global {
  interface Window { bench: { render: typeof render; stack: typeof stack; layer: typeof layer; nodes: typeof nodes; sections: MusicSection[]; sfx: Sfx[]; lens: Record<string, number> } }
}
window.bench = { render, stack, layer, nodes, sections: SECTIONS, sfx: NAMES, lens: Object.fromEntries(NAMES.map((n) => [n, SFX[n].len])) };
