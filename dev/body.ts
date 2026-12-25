/**
 * Body-control test bench.  /dev/body.html
 *   ?auto=1        start at once and skip the try-out list (scripts)
 *   ?probe=1       read the frame number painted into the synthetic clip
 *   ?delegate=CPU  force a delegate      ?stock=1  MediaPipe's default smoothing
 *   ?rvfc=1        no MediaStreamTrackProcessor
 *   ?context=shot|empty   what the game would report (default: laser ready, no shot)
 *   ?load=1        render a three.js scene at full rate meanwhile, like the game does (load=8: overload the GPU)
 */
import { createBodyControl } from '../src/input/body/index.ts';
import type { PoseMsg } from '../src/input/body/protocol.ts';

const q = new URLSearchParams(location.search);
const $ = (id: string) => document.getElementById(id)!;
const me = $('me');
const poses: (Omit<PoseMsg, 'lm' | 'world' | 'type'> & { received: number; found: boolean; lm?: number[]; world?: number[] })[] = [];
const events: { name: string; onsetMs: number; ageMs: number; probe?: number; capture: number; arrival: number; dispatched: number }[] = [];
const frames: number[] = [];
const bench = { poses, events, frames, ready: false, error: '', info: null as unknown, keepLandmarks: q.has('lm') };
(window as unknown as { __bench: typeof bench }).__bench = bench;

const log: string[] = [];
const say = (s: string) => { log.unshift(s); log.length = Math.min(log.length, 30); $('log').textContent = log.join('\n'); };
let lane = 0, y = 0, squash = 1;
const pose = () => { me.style.transform = `translate(${lane * 130}px, ${-y}px) scaleY(${squash})`; };

const body = createBodyControl(
  {
    action(a, age = 0) {
      say(`${a}  ${age.toFixed(0)} ms`);
      if (a === 'jump') { y = 120; setTimeout(() => { y = 0; pose(); }, 350); }
      if (a === 'duck') squash = 0.5;
      if (a === 'duckEnd') squash = 1;
      if (a === 'strike' || a === 'shield' || a === 'ultra') {
        me.style.background = { strike: '#ff4b3e', shield: '#2fe6c8', ultra: '#ffd23f' }[a];
        setTimeout(() => { me.style.background = ''; }, 250);
      }
      pose();
    },
    lane(l, age = 0) { lane = l; say(`lane ${l}  ${age.toFixed(0)} ms`); pose(); },
  },
  {
    delegate: (q.get('delegate') as 'GPU' | 'CPU' | null) ?? undefined,
    probe: q.has('probe'), stockSmoothing: q.has('stock'), noProcessor: q.has('rvfc'),
  },
  {
    onPose({ lm, world, type: _t, ...m }, received) {
      poses.push({ ...m, received, found: !!lm, ...(bench.keepLandmarks && lm && world ? { lm: [...lm], world: [...world] } : {}) });
      if (poses.length > 20_000) poses.splice(0, 5000);
    },
    onEvents(evs, m, dispatched) {
      for (const e of evs) events.push({
        name: e.kind === 'lane' ? `lane${e.lane}` : e.action, onsetMs: e.onsetMs, ageMs: dispatched - m.capture + e.onsetMs,
        probe: m.probe, capture: m.capture, arrival: m.arrival, dispatched,
      });
    },
  },
);

// ?context=shot: a shot is always incoming; ?context=empty: the laser is never ready
body.setContext({ ultraReady: q.get('context') !== 'empty', shotIncoming: q.get('context') === 'shot' });

async function start() {
  try { await body.start($('slot')); bench.info = body.info; bench.ready = true; say('gata'); }
  catch (e) { bench.error = String((e as Error).message); say(bench.error); }
}
$('start').onclick = () => void start();
$('stop').onclick = () => body.stop();

const median = (a: number[]) => [...a].sort((p, r) => p - r)[a.length >> 1] ?? 0;
setInterval(() => {
  const r = poses.slice(-90);
  $('stats').textContent = `${JSON.stringify(body.info, null, 1)}\nfps ${body.fps.toFixed(1)}  latență ${body.latencyMs.toFixed(1)} ms\n`
    + `inferență ${median(r.map((p) => p.inferMs)).toFixed(1)} ms  pe ${r.at(-1)?.delegate ?? '-'}   captureTime ${r.at(-1)?.captureKnown ?? '-'}\n`;
}, 500);

let last = performance.now();
const tick = (n: number) => { frames.push(n - last); last = n; if (frames.length > 20_000) frames.splice(0, 5000); requestAnimationFrame(tick); };
requestAnimationFrame(tick);

if (q.has('load')) void loadScene();
/** About as heavy as the game: shadows, 300 PBR meshes, full resolution. */
async function loadScene() {
  const T = await import('three');
  const r = new T.WebGLRenderer({ antialias: true });
  r.setPixelRatio(2); r.setSize(1280, 720, false); r.shadowMap.enabled = true;
  $('road').prepend(r.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  cam.position.set(0, 8, 14); cam.lookAt(0, 0, 0);
  const sun = new T.DirectionalLight('#ffe0a3', 3); sun.position.set(5, 10, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, new T.HemisphereLight('#ffffff', '#c99a72', 1));
  const geo = new T.TorusKnotGeometry(0.4, 0.15, 100, 16), mat = new T.MeshStandardMaterial({ color: '#7b3fe4', roughness: 0.4 });
  for (let i = 0, n = 300 * Math.max(1, Number(q.get('load'))); i < n; i++) {
    const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
    m.position.set((i % 20) - 10, Math.floor(i / 100) * 1.5, Math.floor((i % 100) / 20) * 2 - 4); scene.add(m);
  }
  r.setAnimationLoop((t) => { scene.rotation.y = t / 3000; r.render(scene, cam); });
}
if (q.has('auto')) {
  void start();
  const skip = setInterval(() => {
    if (bench.ready || bench.error) clearInterval(skip);
    else document.querySelector<HTMLElement>('.bc[data-phase="try"] .bc-go')?.click();
  }, 200);
}
