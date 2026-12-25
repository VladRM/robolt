/** Webcam + pose worker. Emits timestamped landmarks; knows nothing about gestures. */
import loaderUrl from '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm?url';
import { absNow, type Delegate, type FromWorker, type PoseMsg, type ToWorker } from './protocol';

export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export interface SourceOptions {
  delegate?: Delegate;
  probe?: boolean;
  stockSmoothing?: boolean;
  /** Force the requestVideoFrameCallback path. */
  noProcessor?: boolean;
}
export interface SourceInfo {
  delegate: Delegate; renderer: string; path: 'processor' | 'rvfc';
  width: number; height: number; cameraFps: number;
}

/** An error whose message can be shown to the player as is. */
export class BodyError extends Error { override name = 'BodyError'; }

function cameraError(e: unknown): BodyError {
  const n = (e as DOMException)?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError')
    return new BodyError('Nu am voie să folosesc camera. Permite accesul la cameră în browser și încearcă din nou.');
  if (n === 'NotFoundError' || n === 'OverconstrainedError')
    return new BodyError('Nu găsesc nicio cameră. Conectează una sau joacă din taste.');
  if (n === 'NotReadableError' || n === 'AbortError')
    return new BodyError('Camera e folosită de alt program. Închide-l și încearcă din nou.');
  return new BodyError('Camera nu a pornit. Încearcă din nou sau joacă din taste.');
}

type ProcessorCtor = new (o: { track: MediaStreamTrack; maxBufferSize?: number }) => { readable: ReadableStream<VideoFrame> };

export class PoseSource {
  readonly video = document.createElement('video');
  info: SourceInfo | null = null;
  onPose: (m: PoseMsg) => void = () => {};
  onProgress: (frac: number) => void = () => {};
  /** Camera unplugged or worker died after a successful start. */
  onLost: (message: string) => void = () => {};

  private worker: Worker | null = null;
  private stream: MediaStream | null = null;
  private dead = false;
  private inFlight = false;
  private abort: (e: Error) => void = () => {};

  constructor(private readonly opts: SourceOptions = {}) {
    this.video.muted = true; this.video.playsInline = true; this.video.autoplay = true;
  }

  async start(): Promise<void> {
    const aborted = new Promise<never>((_, rej) => { this.abort = rej; });
    aborted.catch(() => undefined);
    // Both at once: the model downloads while the player answers the permission prompt.
    const model = this.startWorker();
    model.catch(() => undefined);
    await Promise.race([this.openCamera(), aborted]);
    const ready = await Promise.race([model, aborted]);
    if (this.dead) throw new BodyError('Camera a fost oprită.');
    const track = this.stream!.getVideoTracks()[0];
    const st = track.getSettings();
    const path = this.feed(track);
    this.info = {
      delegate: ready.delegate, renderer: ready.renderer, path,
      width: st.width ?? 0, height: st.height ?? 0, cameraFps: st.frameRate ?? 0,
    };
  }

  private startWorker(): Promise<{ delegate: Delegate; renderer: string }> {
    const w = this.worker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module', name: 'pose' });
    return new Promise((resolve, reject) => {
      let up = false, runErrors = 0;
      const fail = (msg: string) => { if (up) this.onLost(msg); else reject(new BodyError(msg)); };
      w.onerror = (e) => { console.error('[body] worker', e.message); fail('Detectorul de mișcare nu a pornit. Încearcă din nou sau joacă din taste.'); };
      w.onmessage = (ev: MessageEvent<FromWorker>) => {
        if (this.dead) return;
        const m = ev.data;
        if (m.type === 'pose') { runErrors = 0; this.inFlight = false; this.dateFrame(m); this.onPose(m); this.pull?.(); }
        else if (m.type === 'progress') this.onProgress(m.frac);
        else if (m.type === 'ready') { up = true; resolve(m); }
        else {
          console.error('[body]', m.stage, m.message);
          if (m.stage === 'run') { this.inFlight = false; if (++runErrors < 10) return; }
          fail(m.stage === 'model'
            ? 'Nu am putut descărca detectorul de mișcare. Verifică internetul și încearcă din nou.'
            : 'Detectorul de mișcare nu merge în acest browser. Încearcă în Chrome sau joacă din taste.');
        }
      };
      this.send({
        type: 'init', loaderUrl: new URL(loaderUrl, location.href).href, wasmUrl: new URL(wasmUrl, location.href).href,
        modelUrl: MODEL_URL, delegate: this.opts.delegate, probe: this.opts.probe, stockSmoothing: this.opts.stockSmoothing,
      });
    });
  }

  private async openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) throw new BodyError('Browserul nu dă acces la cameră aici. Deschide jocul în Chrome.');
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, facingMode: 'user',
          // 'none' = a native sensor mode, no scaling step in the browser.
          ...({ resizeMode: { ideal: 'none' } } as object),
        },
      });
    } catch (e) { throw cameraError(e); }
    if (this.dead) { s.getTracks().forEach((t) => t.stop()); throw new BodyError('Camera a fost oprită.'); }
    this.stream = s;
    const track = s.getVideoTracks()[0];
    track.contentHint = 'motion';
    track.onended = () => { if (!this.dead) this.onLost('Camera s-a deconectat.'); };
    // Anything the driver adds on top (blur, face framing) costs milliseconds and moves the picture under us.
    const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
    const off: Record<string, unknown> = {};
    for (const k of ['backgroundBlur', 'faceFraming', 'eyeGazeCorrection'])
      if (Array.isArray(caps[k]) && (caps[k] as unknown[]).includes(false)) off[k] = false;
    if (Object.keys(off).length) await track.applyConstraints({ ...track.getConstraints(), ...off } as MediaTrackConstraints).catch(() => undefined);
    this.video.srcObject = s;
    await this.video.play().catch(() => undefined);
  }

  private feed(track: MediaStreamTrack): SourceInfo['path'] {
    const Proc = (globalThis as unknown as { MediaStreamTrackProcessor?: ProcessorCtor }).MediaStreamTrackProcessor;
    if (Proc && !this.opts.noProcessor) {
      try {
        // Frames go camera -> worker directly; the main thread never sees them.
        const readable = new Proc({ track, maxBufferSize: 1 }).readable;
        this.send({ type: 'stream', readable }, [readable as unknown as Transferable]);
        return 'processor';
      } catch (e) { console.warn('[body] MediaStreamTrackProcessor', e); }
    }
    this.feedByCallback();
    return 'rvfc';
  }

  /**
   * Frames read straight from the track carry only a media timestamp. The preview <video> shows the same frames with
   * the capture time, but counts media time from its own zero. Real timestamps jitter by microseconds, so the zero is
   * found by sliding one series over the other until they coincide.
   */
  private clock = NaN;
  private medias: number[] = [];
  private learnClock() {
    const v = this.video;
    if (typeof v.requestVideoFrameCallback !== 'function') return;
    const tries = this.clockTries++;
    const seen: { ts: number; cap: number }[] = [];
    const tick = (_: number, md: { captureTime?: number; mediaTime: number }) => {
      if (this.dead || md.captureTime === undefined) return;
      try {
        const f = new VideoFrame(v); // mediaTime is the same value, rounded
        seen.push({ ts: f.timestamp / 1000, cap: performance.timeOrigin + md.captureTime });
        f.close();
      } catch { return; }
      if (seen.length < 40) { v.requestVideoFrameCallback(tick); return; }
      const probe = seen[20];
      let best = Infinity;
      for (const m of this.medias) {
        const zero = m - probe.ts;
        // The lower quartile tolerates frames the worker never saw.
        const err = seen.map((q) => Math.min(...this.medias.map((x) => Math.abs(x - q.ts - zero)))).sort((a, b) => a - b)[seen.length >> 2];
        if (err < best - 0.02) { best = err; this.clock = probe.cap - m; }
      }
      if (best > 0.5) this.clock = NaN;
      this.medias = []; // a failed match starts over with the next pose
      this.clockDone = best <= 0.5 || tries >= 6;
    };
    v.requestVideoFrameCallback(tick);
  }
  private clockDone = false;
  private clockTries = 0;
  private dateFrame(m: PoseMsg) {
    if (m.captureKnown) return;
    if (!this.clockDone && m.media > 0) {
      if (!this.medias.length) this.learnClock();
      this.medias.push(m.media);
      if (this.medias.length > 90) this.medias.shift();
    }
    const age = m.arrival - m.media - this.clock;
    if (age > -2 && age < 400) { m.capture = m.arrival - Math.max(0, age); m.captureKnown = true; }
  }

  private pull: (() => void) | null = null;
  private feedByCallback() {
    const v = this.video;
    let capture = 0, arrival = 0, fresh = false;
    const grab = async () => {
      if (!fresh || this.inFlight || this.dead) return;
      fresh = false; this.inFlight = true;
      const c = capture, a = arrival;
      try {
        const frame = typeof VideoFrame === 'function' ? new VideoFrame(v) : await createImageBitmap(v);
        if (this.dead) { frame.close(); return; }
        this.send({ type: 'frame', frame, capture: c, arrival: a }, [frame]);
      } catch { this.inFlight = false; }
    };
    this.pull = () => void grab();
    const onFrame = (_: number, md?: { captureTime?: number }) => {
      if (this.dead) return;
      arrival = absNow();
      const t = md?.captureTime === undefined ? arrival : performance.timeOrigin + md.captureTime;
      capture = arrival - t >= 0 && arrival - t < 400 ? t : arrival;
      fresh = true;
      void grab();
      arm();
    };
    let seen = -1;
    const arm = () => {
      if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(onFrame);
      else requestAnimationFrame((n) => { if (v.currentTime !== seen) { seen = v.currentTime; onFrame(n); } else if (!this.dead) arm(); });
    };
    arm();
  }

  private send(m: ToWorker, transfer: Transferable[] = []) { this.worker?.postMessage(m, transfer); }

  stop() {
    if (this.dead) return;
    this.dead = true;
    this.abort(new BodyError('Camera a fost oprită.'));
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    this.video.srcObject = null; this.video.remove();
    const w = this.worker; this.worker = null;
    if (w) { w.postMessage({ type: 'stop' } satisfies ToWorker); setTimeout(() => w.terminate(), 500); }
  }
}
