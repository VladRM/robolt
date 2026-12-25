/** Body control: webcam -> pose worker -> gestures -> InputSink. */
import type { BodyControl, InputSink, Lane } from '../../contracts';
import { t } from '../../i18n';
import { Calibrator, GestureEngine, measure, MoveLearner, type HandPose, type Moves, type CalHint, type Calibration, type GestureContext, type GestureEvent, type PoseFrame } from './gestures';
import { absNow, type PoseMsg } from './protocol';
import { BodyError, PoseSource, type SourceInfo, type SourceOptions } from './source';
import { BodyView, type TryKey } from './view';

/** Extra hooks for the test bench; the game only needs the BodyControl part. */
export interface BodyDebug {
  onPose?(m: PoseMsg, received: number): void;
  onEvents?(ev: GestureEvent[], m: PoseMsg, dispatched: number, engine: GestureEngine): void;
}
/** Where one player's calibration and own moves are kept. */
export interface BodyProfile { load(): { body: Calibration | null; moves: Moves | null }; save(p: { body?: Calibration; moves?: Moves }): void }
export type BodyControlPlus = BodyControl & { readonly info: SourceInfo | null };

export function createBodyControl(sink: InputSink, opts: SourceOptions = {}, debug: BodyDebug = {}, profile: BodyProfile = { load: () => ({ body: null, moves: null }), save: () => {} }): BodyControlPlus {
  let src: PoseSource | null = null;
  let view: BodyView | null = null;
  let active = false, latencyMs = 0, fps = 0;
  let lane: Lane = 0;
  const context: GestureContext = { ultraReady: false, shotIncoming: false };
  let cancel: (() => void) | null = null;

  /** The stored calibration is good enough if the player is standing where it was made; only the position is refreshed. */
  function quick(c: Calibration, f: PoseFrame): Calibration | null {
    const b = measure(f);
    if (!b || Math.abs(b.sw / c.u - 1) > 0.12 || Math.abs(b.x - c.cx) > 0.5 * c.u || Math.abs(b.ys - c.ys) > 0.25 * c.u) return null;
    return { cx: b.x, ys: b.ys, yh: b.yh, u: c.u };
  }
  const save = (body: Calibration) => profile.save({ body });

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
    s.onProgress = (f) => { v.progress(f); if (f < 1) v.say(t('cam.starting'), t('cam.download')); };
    try {
      await s.start();
      if (src !== s) throw new BodyError(t('cam.err.stopped'));
      await calibrate(s, v);
      if (src !== s) throw new BodyError(t('cam.err.stopped'));
      active = true;
      v.phase('play');
      if (lane !== 0) sink.lane(lane);
    } catch (e) {
      if (src === s) stop();
      if (e instanceof BodyError) throw e;
      console.error('[body]', e);
      throw new BodyError(t('cam.err.start'));
    }
  }

  /** Resolves when the player is ready; keeps running afterwards as the frame loop. */
  function calibrate(s: PoseSource, v: BodyView): Promise<void> {
    return new Promise((resolve, reject) => {
      cancel = () => reject(new BodyError(t('cam.err.stopped')));
      // A returning player in the same spot only needs a glance; everybody else holds still for 1.2 s.
      const { body: known, moves } = profile.load();
      let cal: Calibrator | null = new Calibrator(1200);
      let engine: GestureEngine | null = null;
      let finishing = false, lastPose = 0, lastFresh = 0, lastShown = 0;
      const finish = () => { finishing = true; if (engine) { save(engine.calibration); resolve(); } };
      v.phase('cal'); v.progress(0);
      v.say(t('cam.calTitle'), t('cam.hint.nobody'));
      let learner: MoveLearner | null = null, learning: 'shield' | 'ultra' = 'shield', resting = false, shield: HandPose | null = null;
      const teach = (k: 'shield' | 'ultra', other: HandPose | null = null) => { learning = k; learner = new MoveLearner(k, other); resting = !!other; v.phase('learn'); v.learn(k, 'show', 0); };
      const practise = () => { learner = null; v.phase('try'); };
      v.onSkip = () => { if (learner) practise(); else finish(); };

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
          v.say(t('cam.calTitle'), t(`cam.hint.${r.hint}`));
          if (known && r.progress > 0.35 && r.result === null) {
            const q = quick(known, f);
            if (q && moves) { cal = null; engine = new GestureEngine(q, moves); finish(); return; }
          }
          if (r.result) {
            cal = null; engine = new GestureEngine(r.result, moves); save(r.result);
            // Somebody the game already knows goes straight in; a new player first shows the two moves that are easy to mix up.
            if (moves) finish(); else teach('shield');
          }
          return;
        }
        const e = engine!;
        if (learner) {
          e.update(f); v.draw(m); v.latency(latencyMs);
          const r = resting ? null : learner.push(e.hands, Math.max(...e.debug.armSpeed), m.capture);
          if (resting) { if (!e.hands || e.hands.y < -1.25) resting = false; v.learn(learning, 'rest', 0); return; } // hands down between the two
          v.learn(learning, r!.hint, r!.progress);
          if (!r!.result) return;
          v.tick(learning);
          if (learning === 'shield') { shield = r!.result; teach('ultra', shield); }
          else { e.moves = { shield: shield!, ultra: r!.result }; profile.save({ moves: e.moves }); practise(); }
          return;
        }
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
        if (e.lost) v.warn(t('cam.comeBack')); else if (lastFresh === 1) v.flash('');
        lastFresh = e.lost ? 1 : 0;
        if (received - lastShown > 30) { lastShown = received; v.draw(m); v.latency(latencyMs); }
      };

      function show(ev: GestureEvent) {
        let key: TryKey | null = null, text = '';
        if (ev.kind === 'lane') {
          if (ev.lane) { key = ev.lane < 0 ? 'left' : 'right'; text = t(ev.lane < 0 ? 'cam.move.left' : 'cam.move.right'); }
        } else {
          text = ev.action === 'duckEnd' ? '' : t(`cam.move.${ev.action}`);
          if (ev.action !== 'duckEnd') key = ev.action;
        }
        if (text) v.flash(text);
        if (key && !finishing && v.tick(key)) { finishing = true; v.say(t('cam.nice'), t('cam.toMiddle')); setTimeout(finish, 900); }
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
