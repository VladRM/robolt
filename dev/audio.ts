import { createAudio, createAudioOn } from '../src/audio/engine.ts';
import { SFX } from '../src/audio/sfx.ts';
import type { MusicSection, Sfx } from '../src/contracts.ts';

const audio = createAudio();
const SECTIONS: MusicSection[] = ['menu', 'intro', 'run', 'fight', 'mix', 'boss', 'win'];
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
const sectionButtons = SECTIONS.map((s) => button('sections', s, (b) => {
  audio.setSection(s);
  sectionButtons.forEach((x) => x.classList.toggle('on', x === b));
}));
for (const n of NAMES) button('sfx', n, () => audio.sfx(n, { step }));
toggle('Mute', (on) => audio.setMuted(on));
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

declare global {
  interface Window { bench: { render: typeof render; sections: MusicSection[]; sfx: Sfx[]; lens: Record<string, number> } }
}
window.bench = { render, sections: SECTIONS, sfx: NAMES, lens: Object.fromEntries(NAMES.map((n) => [n, SFX[n].len])) };
