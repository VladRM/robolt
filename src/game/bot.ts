import { BEAT_LEN, type Lane } from '../contracts.ts';
import type { Sim } from './sim.ts';
import { T } from './tuning.ts';

/** Plays the level through the same inputs a person has. `skill` 0..1 adds reaction error. */
export class Bot {
  private cool = 0; private err = 0; private seen = -1; private duckUntil = 0;
  constructor(private sim: Sim, private skill = 1, private greedy = false, private rnd: () => number = Math.random) {}
  update(dt: number) {
    const s = this.sim; if (s.phase !== 'run') return;
    this.cool -= dt;
    if (s.duckHeld && s.time > this.duckUntil) s.action('duckEnd');
    const wall = (r: number) => ([-1, 0, 1] as Lane[]).every(l => ['pillar', 'brute'].includes(s.threat(l, r)?.e.kind ?? ''));
    if (s.ultraReady && (this.greedy || s.threat(s.lane, 34)?.e.kind === 'brute' || wall(30) || s.boss?.state === 'fight')) s.action('ultra');
    const cost = (l: Lane) => {
      const up = s.entities.find(e => e.kind === 'lift' && e.lane === l && e.state === 'idle' && e.d > s.dist && e.d - s.dist < 22);
      let t = s.threat(l, BEAT_LEN * 2.2); if (up && t && t.e.d > up.d) t = null; let c = Math.abs(l - s.lane) * 0.6;
      if (t) c += t.e.kind === 'pillar' || t.e.kind === 'cargo' || t.e.kind === 'ray' || t.e.kind === 'press' ? 50 : t.e.kind === 'brute' ? (s.ultraReady || s.ultraOn ? 3 : 50) : ['beetle', 'shot', 'hopper', 'lunge', 'wasp'].includes(t.e.kind) ? -1 : 1;
      if (up && !s.flying) c -= 2.5;
      for (const e of s.entities) if (e.air === s.aloft && (e.kind === 'orb' || e.kind === 'battery' || e.kind === 'cocoon') && e.state === 'idle' && e.lane === l) { const r = e.d - s.dist; if (r > 0 && r < 18) c -= 0.6; }
      return c;
    };
    if (this.cool <= 0) {
      let best = s.lane, bc = cost(s.lane) - 0.3;
      for (const l of [-1, 0, 1] as Lane[]) { const c = cost(l); if (c < bc) { bc = c; best = l; } }
      if (best !== s.lane) {
        const step = (s.lane + Math.sign(best - s.lane)) as Lane;
        const side = s.threat(step, 4);                     // don't clip something right beside us
        if (!side || side.rel > 3.2) { s.action(best < s.lane ? 'left' : 'right'); this.cool = 0.16; }
      }
    }
    const pod = s.entities.find(e => e.kind === 'cocoon' && e.state === 'idle' && !e.judged && e.lane === s.lane && e.d - s.dist < 3 && e.d > s.dist);
    if (pod && s.strikeT > 0.4 && !s.ultraOn) s.action('strike');
    const t = s.threat(s.lane); if (!t) return;
    if (t.e.id !== this.seen) { this.seen = t.e.id; this.err = (this.rnd() + this.rnd() - 1) * (1 - this.skill) * 0.55; }
    const eta = t.rel / s.speed + this.err;
    if ((t.e.kind === 'acid' || t.e.kind === 'wave') && eta < 0.26 && !s.airborne) s.action('jump');
    else if ((t.e.kind === 'maw' || t.e.kind === 'sweep') && eta < 0.2 && !s.sliding) { s.action('duck'); this.duckUntil = s.time + 0.3; }
    else if ((t.e.kind === 'beetle' || t.e.kind === 'spitter' || t.e.kind === 'hopper' || t.e.kind === 'lunge' || t.e.kind === 'wasp') && eta < 0.2 && s.strikeT > 0.4 && !s.ultraOn) s.action('strike');
    else if (t.e.kind === 'shot' && eta < 0.13 && (s.shieldFree || s.shieldT > T.shieldCooldown)) s.action('shield');
  }
}
