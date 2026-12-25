/**
 * Pose inference, off the render thread.
 * Rule: at most one frame in flight and it is always the newest one; anything older is closed unread.
 */
import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { absNow, type Delegate, type FromWorker, type InitMsg, type ToWorker } from './protocol';

const post = (m: FromWorker, transfer: Transferable[] = []) =>
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

// This is a module worker, where importScripts() throws. MediaPipe then looks for `self.import`, which also keeps the
// bundler from rewriting the URL of its (ES module) wasm loader. The loader publishes itself in a global that MediaPipe
// clears after use, and a module runs only once, so the global has to be put back for every further instance.
Object.assign(self, {
  import: async (u: string) => {
    const m = await import(/* @vite-ignore */ u) as { default: unknown };
    Object.assign(self, { ModuleFactory: m.default });
  },
});

let landmarker: PoseLandmarker | null = null;
let active: Delegate = 'GPU';
let cfg: InitMsg | null = null;
let stopped = false;

interface Slot { frame: VideoFrame | ImageBitmap; capture: number; known: boolean; arrival: number; media: number }
let latest: Slot | null = null;
let skipped = 0;

// setTimeout(0) is clamped; a MessageChannel hop is not, and lets already-delivered frames overwrite `latest`.
const kick = new MessageChannel();
let kicked = false;
kick.port1.onmessage = () => { kicked = false; run(); };

function offer(s: Slot) {
  if (latest) { latest.frame.close(); skipped++; }
  latest = s;
  if (!kicked) { kicked = true; kick.port2.postMessage(0); }
}

async function loadModel(url: string): Promise<Uint8Array> {
  let cache: Cache | null = null;
  try { cache = await caches.open('turbodor-pose-v1'); } catch { /* private mode: just download */ }
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(), 20_000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 5_777_746;
    const parts: Uint8Array[] = [];
    let got = 0;
    for (const rd = res.body.getReader(); ;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value); got += value.length;
      post({ type: 'progress', frac: Math.min(1, got / total) });
      clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 20_000); // stall timeout, not total
    }
    const buf = new Uint8Array(got);
    let o = 0;
    for (const p of parts) { buf.set(p, o); o += p.length; }
    await cache?.put(url, new Response(buf)).catch(() => undefined);
    return buf;
  } finally { clearTimeout(timer); }
}

function rendererName(): string {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
    if (!gl) return 'none';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch { return 'none'; }
}

async function create(m: InitMsg, model: Uint8Array, delegate: Delegate) {
  return PoseLandmarker.createFromOptions(
    { wasmLoaderPath: m.loaderUrl, wasmBinaryPath: m.wasmUrl },
    {
      baseOptions: { modelAssetBuffer: model.slice(), delegate },
      canvas: new OffscreenCanvas(1, 1),
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    },
  );
}

// ── GPU <-> CPU failover. A GPU busy with other work can make inference ten times slower from one second to the
// next, while the CPU path stays near 20 ms. So a spare is kept ready and the faster one is used.
let spare: PoseLandmarker | null = null;
const SLOW_MS = 26;
let recent: number[] = [], before = Infinity, retryAt = 0;
function balance(ms: number) {
  if (!spare) return;
  recent.push(ms);
  const now = performance.now(), n = recent.length;
  const mid = () => [...recent].sort((a, b) => a - b)[n >> 1];
  const trial = before < Infinity;
  if (trial ? n < 6 : n < 12) return;
  const m = mid();
  if (trial) { // just switched: keep the change only if it helped
    const worse = m > before;
    before = Infinity; recent = [];
    if (worse) { swap(); retryAt = now + 30_000; }
  } else if (now > retryAt && (m > SLOW_MS || active === 'CPU')) { // from the CPU, look at the GPU again now and then
    before = m; recent = [];
    retryAt = now + 30_000;
    swap();
  } else recent.shift();
}
function swap() {
  [landmarker, spare] = [spare, landmarker];
  active = active === 'GPU' ? 'CPU' : 'GPU';
}

async function init(m: InitMsg) {
  cfg = m;
  let model: Uint8Array;
  try { model = await loadModel(m.modelUrl); }
  catch (e) { post({ type: 'error', stage: 'model', message: String(e) }); return; }

  const renderer = rendererName();
  const software = renderer === 'none' || /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  const order: Delegate[] = m.delegate ? [m.delegate] : software ? ['CPU'] : ['GPU', 'CPU'];
  let err: unknown;
  for (const delegate of order) {
    try {
      const lm = await create(m, model, delegate);
      if (stopped) { lm.close(); return; }
      landmarker = lm; active = delegate;
      if (delegate === 'GPU' && !m.delegate) {
        spare = await create(m, model, 'CPU').catch(() => null);
        if (stopped) { spare?.close(); return; }
      }
      post({ type: 'ready', delegate, renderer });
      return;
    } catch (e) { err = e; }
  }
  post({ type: 'error', stage: 'wasm', message: String(err) });
}

// ── capture-time bookkeeping for frames that carry no captureTime
function captureOf(f: VideoFrame, arrival: number): { t: number; known: boolean } {
  const md = (f as unknown as { metadata?: () => { captureTime?: number } }).metadata?.();
  const c = md?.captureTime;
  if (typeof c === 'number') {
    const t = performance.timeOrigin + c;
    if (arrival - t >= 0 && arrival - t < 400) return { t, known: true };
  }
  return { t: arrival, known: false };
}

async function pump(readable: ReadableStream<VideoFrame>) {
  const rd = readable.getReader();
  try {
    while (!stopped) {
      const { done, value } = await rd.read();
      if (done || !value) break;
      const arrival = absNow();
      const c = captureOf(value, arrival);
      offer({ frame: value, capture: c.t, known: c.known, arrival, media: value.timestamp / 1000 });
    }
  } catch { /* track ended */ }
  rd.cancel().catch(() => undefined);
}

// ── test bench: 16 black/white cells of 8 px in the top-left corner = frame number
let probeCtx: OffscreenCanvasRenderingContext2D | null = null;
function readProbe(f: VideoFrame | ImageBitmap): number {
  probeCtx ??= new OffscreenCanvas(128, 8).getContext('2d', { willReadFrequently: true })!;
  probeCtx.drawImage(f, 0, 0, 128, 8, 0, 0, 128, 8);
  const d = probeCtx.getImageData(0, 0, 128, 8).data;
  let n = 0;
  for (let i = 0; i < 16; i++) n = n * 2 + (d[(4 * 128 + i * 8 + 4) * 4] > 127 ? 1 : 0);
  return n;
}

let clock = 0;
function run() {
  const s = latest;
  if (!s || !landmarker || stopped) return;
  latest = null;
  const probe = cfg?.probe ? readProbe(s.frame) : undefined;
  const fr = s.frame;
  const [w, h] = 'displayWidth' in fr ? [fr.displayWidth, fr.displayHeight] : [fr.width, fr.height];
  // MediaPipe smooths landmarks with a One-Euro filter whose *derivative* is low-passed at 1 Hz, so at
  // 30-60 fps it reacts late to a movement that has just begun. The timestamp is used only by that filter:
  // telling it that frames are far apart makes it follow at once. Our own filter does the smoothing.
  clock = cfg?.stockSmoothing ? Math.max(clock + 1, Math.round(performance.now())) : clock + 1000;
  const t0 = performance.now();
  try {
    const r = landmarker.detectForVideo(s.frame, clock);
    const inferMs = performance.now() - t0, delegate = active;
    let lm: Float32Array | null = null, world: Float32Array | null = null;
    const p = r.landmarks[0], q = r.worldLandmarks[0];
    if (p && q) {
      lm = new Float32Array(33 * 4); world = new Float32Array(33 * 3);
      for (let i = 0; i < 33; i++) {
        lm[i * 4] = p[i].x; lm[i * 4 + 1] = p[i].y; lm[i * 4 + 2] = p[i].z; lm[i * 4 + 3] = p[i].visibility ?? 1;
        world[i * 3] = q[i].x; world[i * 3 + 1] = q[i].y; world[i * 3 + 2] = q[i].z;
      }
    }
    post({
      type: 'pose', capture: s.capture, captureKnown: s.known, media: s.media, arrival: s.arrival, inferMs, posted: absNow(),
      aspect: w / h, lm, world, skipped, probe, delegate,
    }, lm && world ? [lm.buffer, world.buffer] : []);
    skipped = 0;
    balance(inferMs);
  } catch (e) {
    post({ type: 'error', stage: 'run', message: String(e) });
  } finally { s.frame.close(); }
}

self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  if (m.type === 'init') void init(m);
  else if (m.type === 'stream') void pump(m.readable);
  else if (m.type === 'frame') offer({ frame: m.frame, capture: m.capture, known: true, arrival: m.arrival, media: NaN });
  else if (m.type === 'stop') {
    stopped = true;
    latest?.frame.close(); latest = null;
    landmarker?.close(); landmarker = null;
    spare?.close(); spare = null;
    self.close();
  }
};
