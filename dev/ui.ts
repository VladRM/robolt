/** UI test bench. /dev/ui.html#ready shows one state; add ?shot to hide the switcher. */
import { createUi } from '../src/ui/ui.ts';
import { BodyView } from '../src/input/body/view.ts';
import type { HudState, RunResult } from '../src/contracts.ts';

const log = (...a: unknown[]) => console.log('[ui]', ...a);
const ui = createUi(document.getElementById('ui')!, {
  onPlay: (m) => { log('play', m); go(m === 'camera' ? 'calib' : 'hud'); },
  onResume: () => go('hud'),
  onRestart: () => go('hud'),
  onMenu: () => go('menu'),
  onPause: () => go('pause'),
  onVolume: (v) => log('volume', v),
});

const base: HudState = {
  score: 12480, combo: 17, mult: 3, comboFrac: 0.65, hearts: 2, maxHearts: 3, ultra: { charge: 0.6, ready: false, active: false },
  progress: 0.46, checkpoints: [0.33, 0.66], boss: null,
};
let state: HudState | null = null;
const result: RunResult = {
  won: true, score: 48250, best: 48250, newBest: true, orbs: 112, orbsTotal: 130, smashed: 34,
  enemiesTotal: 40, rescued: 9, rescuedTotal: 14, maxCombo: 57, perfects: 12, hits: 1, deaths: 0, stars: 3, unlockedNext: true,
};

function play(patch: Partial<HudState> = {}) {
  state = { ...base, ...patch };
  ui.showPlay();
  // converge the score counter
  for (let i = 0; i < 80; i++) ui.hud(state);
}
const sampleFx = () => {
  ui.popup('perfect', 'Perfect!', 0.3, 0.45);
  ui.popup('chain', 'Lanț ×3', 0.68, 0.36);
  ui.popup('parry', 'Înapoi la tine!', 0.66, 0.58);
  ui.popup('near', 'Pe lângă!', 0.3, 0.64);
  ui.popup('ultra', 'Raza!', 0.5, 0.24);
  ui.popup('info', 'Punct de control', 0.5, 0.72);
};

const states: Record<string, () => void> = {
  loading: () => ui.showLoading(0.62),
  menu: () => ui.showMenu(48250),
  hud: () => play(),
  locked: () => { play({ ultra: null }); ui.hint({ text: 'Sari peste stâncă!', key: '↑', icon: 'jump' }); },
  charging: () => { play(); ui.hint({ text: 'Sari peste stâncă!', key: '↑', icon: 'jump' }); },
  ready: () => { play(); state = { ...base, mult: 5, ultra: { charge: 1, ready: true, active: false } }; ui.hud(state); ui.hint({ text: 'Trage cu Raza!', key: 'E', icon: 'ultra' }); },
  active: () => { play({ ultra: { charge: 0.7, ready: false, active: true } }); ui.hint(null); },
  'hud-boss': () => { play({ boss: { kind: 'weaver', hp: 7, max: 12, marks: [0.65, 0.3] } }); ui.hint({ text: 'Trimite-i focul înapoi cu scutul', key: 'D', icon: 'shield' }); },
  popups: () => { play(); ui.hint(null); sampleFx(); },
  hurt: () => { play(); ui.hurt(); ui.popup('hurt', 'Au!', 0.5, 0.5); state = { ...base, hearts: 1 }; ui.hud(state); },
  'banner-normal': () => { play(); ui.banner('3'); },
  'banner-start': () => { play(); ui.banner('Pornește!'); },
  'banner-ultra': () => { play({ ultra: { charge: 0.9, ready: false, active: true } }); ui.banner('Raza!', 'ultra'); },
  'banner-boss': () => { play(); ui.banner('Vine Regina!', 'boss'); },
  'banner-win': () => { play(); ui.banner('Ai învins!', 'win'); },
  pause: () => { play(); ui.showPause(); },
  'results-win': () => ui.showResults(result),
  'results-lose': () => ui.showResults({ ...result, won: false, unlockedNext: false, score: 9120, newBest: false, stars: 1, deaths: 2, hits: 6 }),
  cam: () => { play(); fakeCam(false); },
  calib: () => calib('try'),
  'calib-still': () => calib('cal'),
  howto: () => { ui.showMenu(48250); click('.menu .bHow'); },
  'howto-pause': () => { play(); ui.showPause(); click('.pause .bHow'); },
  'howto-first': () => { localStorage.removeItem('robolt.howto.v1'); ui.showMenu(0); click('.menu .bPlay'); },
};

const click = (sel: string) => document.querySelector<HTMLButtonElement>(sel)!.click();
let view: BodyView | null = null;
/** The real calibration panel, without a camera. */
function calib(phase: 'cal' | 'try') {
  ui.showMenu(0);
  ui.showPlay();
  view = new BodyView(ui.cameraSlot, document.createElement('video'));
  view.onCancel = () => go('menu');
  view.onSkip = () => go('hud');
  view.phase(phase);
  if (phase === 'cal') view.say('Stai în mijloc, cu genunchii în cadru', 'Fă un pas în spate, să ți se vadă genunchii.');
  else view.tick('jump');
}

function fakeCam(big: boolean) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 480; c.style.width = '100%';
  const g = c.getContext('2d')!;
  g.fillStyle = '#8a8496'; g.fillRect(0, 0, 640, 480);
  g.fillStyle = '#FFF3DC'; g.font = '800 44px sans-serif'; g.textAlign = 'center';
  g.fillText('cameră', 320, 250);
  ui.cameraSlot.replaceChildren(c);
  ui.cameraSlot.classList.toggle('big', big);
}

function go(name: string) {
  view?.destroy();
  view = null;
  ui.cameraSlot.replaceChildren();
  ui.cameraSlot.classList.remove('big');
  state = null;
  document.body.classList.toggle('menu', name === 'menu');
  (states[name] ?? states.menu)();
}

(function frame() {
  if (state) ui.hud(state);
  requestAnimationFrame(frame);
})();

const bench = document.getElementById('bench')!;
if (!location.search.includes('shot')) {
  for (const n of Object.keys(states)) {
    const b = document.createElement('button');
    b.textContent = n;
    b.onclick = () => { b.blur(); go(n); };
    bench.appendChild(b);
  }
}
document.fonts.ready.then(() => go(location.hash.slice(1) || 'menu'));
addEventListener('hashchange', () => go(location.hash.slice(1)));
