/** Body control: webcam -> pose worker -> gestures -> InputSink. */
import type { BodyControl, InputSink, Lane } from '../../contracts';
import { Calibrator, GestureEngine, measure, type CalHint, type Calibration, type GestureContext, type GestureEvent, type PoseFrame } from './gestures';
import { absNow, type PoseMsg } from './protocol';
import { BodyError, PoseSource, type SourceInfo, type SourceOptions } from './source';
import { BodyView, type TryKey } from './view';

const STORE = 'turbodor.body.v1';
const HINTS: Record<CalHint, string> = {
  nobody: 'Nu te văd încă. Vino în fața camerei.',
  center: 'Vino în mijlocul imaginii.',
  closer: 'Vino puțin mai aproape.',
  back: 'Fă un pas în spate.',
  knees: 'Fă un pas în spate, să ți se vadă genunchii.',
  still: 'Stai nemișcat o clipă.',
  ok: 'Perfect, rămâi așa.',
};
const LABELS = { jump: 'SARI', duck: 'GHEMUIT', duckEnd: '', strike: 'LOVEȘTE', shield: 'SCUT', ultra: 'RAZĂ' } as const;

/** Extra hooks for the test bench; the game only needs the BodyControl part. */
export interface BodyDebug {
  onPose?(m: PoseMsg, received: number): void;
  onEvents?(ev: GestureEvent[], m: PoseMsg, dispatched: number, engine: GestureEngine): void;
}
export type BodyControlPlus = BodyControl & { readonly info: SourceInfo | null };

export function createBodyControl(sink: InputSink, opts: SourceOptions = {}, debug: BodyDebug = {}): BodyControlPlus {
  let src: PoseSource | null = null;
  let view: BodyView | null = null;
  let active = false, latencyMs = 0, fps = 0;
  let lane: Lane = 0;
  const context: GestureContext = { ultraReady: false, shotIncoming: false };
  let cancel: (() => void) | null = null;

  function load(): Calibration | null {
    try {
      const c = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Calibration | null;
      return c && [c.cx, c.ys, c.yh, c.u].every(Number.isFinite) && c.u > 0.05 ? c : null;
    } catch { return null; }
  }
  /** The stored calibration is good enough if the player is standing where it was made; only the position is refreshed. */
  function quick(c: Calibration, f: PoseFrame): Calibration | null {
    const b = measure(f);
    if (!b || Math.abs(b.sw / c.u - 1) > 0.12 || Math.abs(b.x - c.cx) > 0.5 * c.u || Math.abs(b.ys - c.ys) > 0.25 * c.u) return null;
    return { cx: b.x, ys: b.ys, yh: b.yh, u: c.u };
  }
  function save(c: Calibration) { try { localStorage.setItem(STORE, JSON.stringify(c)); } catch { /* private mode */ } }

  function stop() {
    if (active && lane !== 0) sink.lane(0);
    active = false; lane = 0; latencyMs = fps = 0;
    src?.stop(); src = null;
    cancel?.(); cancel = null;
    view?.destroy(); view = null;
  }

  async function start(slot: HTMLElement): Promise<void> {
    stop();
    const s = src = new PoseSource(opts);
    const v = view = new BodyView(slot, s.video);
    v.onCancel = () => { if (src === s) stop(); };
    s.onProgress = (f) => { v.progress(f); if (f < 1) v.say('Pornim camera', 'Se descarcă detectorul de mișcare (o singură dată).'); };
    try {
      await s.start();
      if (src !== s) throw new BodyError('Camera a fost oprită.');
      await calibrate(s, v);
      if (src !== s) throw new BodyError('Camera a fost oprită.');
      active = true;
      v.phase('play');
      if (lane !== 0) sink.lane(lane);
    } catch (e) {
      if (src === s) stop();
      if (e instanceof BodyError) throw e;
      console.error('[body]', e);
      throw new BodyError('Camera nu a pornit. Încearcă din nou sau joacă din taste.');
    }
  }

  /** Resolves when the player is ready; keeps running afterwards as the frame loop. */
  function calibrate(s: PoseSource, v: BodyView): Promise<void> {
    return new Promise((resolve, reject) => {
      cancel = () => reject(new BodyError('Camera a fost oprită.'));
      // A returning player in the same spot only needs a glance; everybody else holds still for 1.2 s.
      const known = load();
      let cal: Calibrator | null = new Calibrator(1200);
      let engine: GestureEngine | null = null;
      let finishing = false, lastPose = 0, lastFresh = 0, lastShown = 0;
      const finish = () => { finishing = true; if (engine) { save(engine.calibration); resolve(); } };
      v.phase('cal'); v.progress(0);
      v.say('Stai în mijloc, cu genunchii în cadru', HINTS.nobody);
      v.onSkip = finish;

      s.onLost = (msg) => {
        if (!active) { reject(new BodyError(msg)); return; }
        active = false;
        sink.action('duckEnd');
        v.warn(msg);
      };
      s.onPose = (m) => {
        const received = absNow();
        if (lastPose) fps += ((1000 / Math.max(1, m.arrival - lastPose)) - fps) * 0.05;
        else fps = 30;
        lastPose = m.arrival;
        latencyMs += (received - m.capture - latencyMs) * (latencyMs ? 0.08 : 1);
        debug.onPose?.(m, received);
        const f: PoseFrame = { t: m.capture, aspect: m.aspect, lm: m.lm, world: m.world };

        if (cal) {
          const r = cal.push(f);
          v.draw(m); v.progress(r.progress);
          v.say('Stai în mijloc, cu genunchii în cadru', HINTS[r.hint]);
          if (known && r.progress > 0.35 && r.result === null) {
            const q = quick(known, f);
            if (q) { cal = null; engine = new GestureEngine(q); finish(); return; }
          }
          if (r.result) { cal = null; engine = new GestureEngine(r.result); save(r.result); v.phase('try'); }
          return;
        }
        const e = engine!;
        // While trying the moves out, everything is allowed.
        e.context = active ? context : { ultraReady: true, shotIncoming: false };
        const events = e.update(f);
        for (const ev of events) {
          const age = Math.max(0, absNow() - m.capture + ev.onsetMs);
          if (ev.kind === 'lane') { lane = ev.lane; if (active) sink.lane(ev.lane, age); }
          else if (active) sink.action(ev.action, age);
        }
        if (events.length) debug.onEvents?.(events, m, absNow(), e);
        // Everything below is cosmetic and runs after the action has been delivered.
        for (const ev of events) show(ev);
        if (e.lost) v.warn('Revino în cadru'); else if (lastFresh === 1) v.flash('');
        lastFresh = e.lost ? 1 : 0;
        if (received - lastShown > 30) { lastShown = received; v.draw(m); v.latency(latencyMs); }
      };

      function show(ev: GestureEvent) {
        let key: TryKey | null = null, text = '';
        if (ev.kind === 'lane') {
          if (ev.lane) { key = ev.lane < 0 ? 'left' : 'right'; text = ev.lane < 0 ? 'STÂNGA' : 'DREAPTA'; }
        } else {
          text = LABELS[ev.action];
          if (ev.action !== 'duckEnd') key = ev.action;
        }
        if (text) v.flash(text);
        if (key && !finishing && v.tick(key)) { finishing = true; v.say('Bravo!', 'Revino în mijloc.'); setTimeout(finish, 900); }
      }
    });
  }

  return {
    start, stop,
    setContext(c) { context.ultraReady = c.ultraReady; context.shotIncoming = c.shotIncoming; },
    get active() { return active; },
    get latencyMs() { return latencyMs; },
    get fps() { return fps; },
    get info() { return src?.info ?? null; },
  };
}
