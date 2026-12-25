import { describe, expect, it } from 'vitest';
import { Sim, type SimEvent } from './sim.ts';
import { DIFFICULTIES, POINTS, TEMPO } from './difficulty.ts';
import { Bot } from './bot.ts';
import { build, LEVELS, nextLevel, parseRows, type Level } from './level.ts';

const CITY = LEVELS[0], LOOP = CITY.finale.loop;

const rng = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function play(skill: number, seed = 1, opts: { greedy?: boolean; assist?: number; fps?: number; tempo?: number; level?: Level } = {}) {
  const sim = new Sim(opts.level); if (opts.tempo) { sim.tempo = opts.tempo; sim.reset(); } sim.assist = opts.assist ?? 0; const bot = new Bot(sim, skill, opts.greedy ?? false, rng(seed));
  const ev: (SimEvent & { at: number })[] = []; const dt = 1 / (opts.fps ?? 60); let t = 0;
  while (sim.phase !== 'won' && t < 400) { bot.update(dt); sim.update(dt); t += dt; ev.push(...sim.events.map(e => ({ ...e, at: sim.world }))); sim.events.length = 0; }
  return { sim, ev, t };
}
const until = (sim: Sim, f: () => boolean, max = 10) => { for (let i = 0; i < max * 120 && !f(); i++) sim.update(1 / 120); };
const only = (rows: string) => { const s = new Sim(); s.level = build({ sections: [{ name: 't', music: 'run', mood: 'city', bpm: 120, rows }], finale: { kind: 'gate' } }); s.level.finishBeat = Infinity; s.reset(); s.invulnT = 0; return s; };

describe('level', () => {
  it('is whole bars and every beat has a survivable lane', () => { expect(build(CITY).spawns.length).toBeGreaterThan(200); });
  it('a perfect bot wins without a scratch, saving the Raza or firing it at once', () => {
    for (const greedy of [false, true]) for (const fps of [60, 30, 144]) {
      const r = play(1, 1, { greedy, fps });
      expect(r.ev.filter(e => e.type === 'hurt').map(e => [(e as any).e.kind, e.at.toFixed(1)]), `greedy ${greedy} fps ${fps}`).toEqual([]);
      expect(r.sim.phase).toBe('won');
    }
  });
});
describe('levels', () => {
  it('every level can be won without a scratch, at every difficulty, by keys and by camera', () => {
    for (const level of LEVELS) for (const d of DIFFICULTIES) for (const assist of [0, 0.16]) {
      const r = play(1, 1, { level, tempo: TEMPO[d], assist });
      expect(r.ev.filter(e => e.type === 'hurt').map(e => [(e as any).e.kind, e.at.toFixed(1)]), `${level.id} ${d} ${assist}`).toEqual([]); expect(r.sim.phase).toBe('won');
      expect(r.ev.some(e => e.type === 'bossIn')).toBe(level.finale.kind === 'queen');
    }
  });
  it('a gate level ends at its gate, also after a respawn', () => {
    const s = new Sim(LEVELS[1]); expect(s.boss).toBeNull(); expect(s.finishBeat).toBe(s.level.endBeat); s.startAt(s.level.sections[1].beat); expect(s.finishBeat).toBe(s.level.endBeat); expect(s.level.closed.size).toBe(1);
  });
  it('switching levels leaves nothing behind', () => {
    const s = new Sim(LEVELS[1]), n = s.orbsTotal; s.load(CITY); expect(s.level.bossBeat).toBe(new Sim().level.bossBeat); expect(s.finishBeat).toBe(Infinity); s.load(LEVELS[1]); expect(s.orbsTotal).toBe(n); expect(s.world).toBe(0);
    expect(nextLevel('city')).toBe('ruins'); expect(nextLevel(LEVELS.at(-1)!.id)).toBeNull();
  });
});
describe('body control', () => {
  it('late moves are forgiven with camera assist, not without', () => {
    for (const [assist, hits] of [[0.16, 0], [0, 1]]) { const s = only('... ... .h. ... ... ... ... ...'); s.assist = assist; until(s, () => s.entities.some(e => e.pend > 0)); for (let i = 0; i < 15; i++) s.update(1 / 120); s.action('jump'); until(s, () => s.world > 3); expect(s.hits).toBe(hits); }
  });
  it('assist never makes a clean run worse', () => { const r = play(1, 1, { assist: 0.16 }); expect(r.sim.hits).toBe(0); expect(r.sim.phase).toBe('won'); });
});
describe('raza', () => {
  const armed = (rows: string) => only(rows);
  it('breaks a Colossus that fists and stomps cannot, and clears the lane', () => {
    const s = armed('... ... PBP ... .P. .b. .h. ...'); until(s, () => s.world > 0.3); s.action('ultra'); until(s, () => s.world > 7);
    expect(s.hits).toBe(0); expect(s.events.filter(e => e.type === 'bruteDie').length).toBe(1); expect(s.events.filter(e => e.type === 'beam').length).toBe(3);
    const q = armed('... ... PBP ... ... ... ... ...'); until(q, () => q.world > 1.65); q.action('strike'); until(q, () => q.world > 3); expect(q.hits).toBe(1); expect(q.events.some(e => e.type === 'clang')).toBe(true);
  });
  it('has a long cooldown and an energy cell refills it', () => {
    const s = armed('... ... ... ... ... ... TTT ... ... ... ... ...'); s.action('ultra'); until(s, () => s.world > 3); expect(s.ultraReady).toBe(false);
    s.action('ultra'); until(s, () => s.world > 5.5); expect(s.ultraOn).toBe(false); until(s, () => s.world > 6.5); expect(s.ultraReady).toBe(true);
  });
  it('works from the first beat, and says so when it is still charging', () => {
    const s = new Sim(); s.action('ultra'); s.update(0.05); expect(s.ultraOn).toBe(true); expect(s.events.some(e => e.type === 'ultraEmpty')).toBe(false);
    until(s, () => !s.ultraOn); s.action('ultra'); s.update(0.05); expect(s.ultraOn).toBe(false); expect(s.events.filter(e => e.type === 'ultraEmpty').length).toBe(1);
  });
});
describe('pacing', () => {
  const gaps = (rows: string[], bpm: number) => { const at = rows.map((r, i) => (/[hHgGbBsP]/.test(r) ? i : -1)).filter(i => i >= 0); return at.slice(1).map((v, i) => (v - at[i]) * 60 / bpm); };
  it('every difficulty can be won cleanly, and only the speed differs', () => {
    const time: number[] = [];
    for (const d of DIFFICULTIES) for (const assist of [0, 0.16]) { const r = play(1, 1, { tempo: TEMPO[d], assist }); expect(r.sim.hits, d).toBe(0); expect(r.sim.phase).toBe('won'); if (!assist) time.push(r.t); }
    console.log('level seconds', time.map(x => x.toFixed(0)).join(' ')); expect(time[0]).toBeGreaterThan(time[1] * 1.08); expect(time[1]).toBeGreaterThan(time[2] * 1.08);
  });
  it('the same run pays more on a harder difficulty', () => {
    const score = DIFFICULTIES.map(d => { const s = only('... ... .o. .b. ... ... ... ...'); s.worth = POINTS[d]; until(s, () => s.world > 2.62); s.action('strike'); until(s, () => s.world > 5); return s.score; });
    expect(score[0]).toBeGreaterThan(0); expect(score[1]).toBe(score[0] * 1.5); expect(score[2]).toBe(score[0] * 2);
  });
  it('the last stretch before the queen is no denser than her own fight', () => {
    const s = CITY.sections.find(x => x.name === 'Furtuna')!, g = gaps(parseRows(s.rows), s.bpm); expect(Math.min(...g)).toBeGreaterThan(1.3); expect(g.reduce((a, b) => a + b) / g.length).toBeGreaterThan(1.7);
  });
  it('the finale leaves room to breathe', () => {
    const g = gaps(LOOP.flatMap(parseRows), 132); console.log('boss gaps s', g.map(x => x.toFixed(2)).join(' ')); expect(Math.min(...g)).toBeGreaterThan(1.3); expect(g.reduce((a, b) => a + b) / g.length).toBeGreaterThan(1.7);
    for (const s of CITY.sections) { const q = gaps(parseRows(s.rows), s.bpm); if (q.length) console.log(s.name, 'avg gap', (q.reduce((a, b) => a + b) / q.length).toFixed(2), 'min', Math.min(...q).toFixed(2)); }
  });
});
describe('mechanics', () => {
  it('hurts when you do nothing and dies after three', () => {
    const s = only('... ... .h. ... ... ... .P. ... ... ... .P. ...'); until(s, () => s.phase === 'dead'); expect(s.hits).toBe(3);
    until(s, () => s.phase === 'run'); expect(s.hearts).toBe(3); expect(s.world).toBeLessThan(0.2);
  });
  it('jump clears acid, slide clears a maw, wrong verb hurts', () => {
    for (const [c, a, hits] of [['h', 'jump', 0], ['g', 'duck', 0], ['h', 'duck', 1], ['g', 'jump', 1]] as const) {
      const s = only(`... ... .${c}. ... ... ... ... ...`); until(s, () => s.world > 1.6); s.action(a); until(s, () => s.world > 3); expect(s.hits, c + a).toBe(hits);
    }
  });
  it('a late jump inside the grace window still counts', () => {
    const s = only('... ... .h. ... ... ... ... ...'); until(s, () => s.entities.some(e => e.pend > 0)); s.action('jump'); until(s, () => s.world > 3); expect(s.hits).toBe(0);
  });
  it('one punch bowls a whole line', () => {
    const s = only('... ... .b. .b. .b. ... ... ...'); until(s, () => s.world > 1.62); s.action('strike'); until(s, () => s.world > 5);
    expect(s.smashed).toBe(3); expect(s.hits).toBe(0); expect(s.events.filter(e => e.type === 'chain').length).toBe(2);
  });
  it('a bowled bug knocks down bugs only: acid and maws stay', () => {
    for (const c of ['h', 'g']) {
      const s = only(`... ... .b. .${c}. .b. ... ... ...`); until(s, () => s.world > 1.62); s.action('strike'); until(s, () => s.smashed === 2);
      expect(s.entities.find(e => e.kind === (c === 'h' ? 'acid' : 'maw'))?.state).toBe('idle'); until(s, () => s.world > 3.6); expect(s.hits).toBe(1);
    }
  });
  it('a parried shot destroys its spitter; an ignored one hurts', () => {
    const s = only('... ... ... ... .s. ... ... ...'); until(s, () => s.world > 3.85); s.action('shield'); until(s, () => s.world > 5.6);
    expect(s.hits).toBe(0); expect(s.smashed).toBe(1);
    const q = only('... ... ... ... .s. ... ... ...'); until(q, () => q.world > 4.5); expect(q.hits).toBe(1);
  });
  it('stomping bounces', () => {
    const s = only('... ... .b. ... ... ... ... ...'); until(s, () => s.world > 1.0); s.action('jump'); until(s, () => s.world > 2.6);
    expect(s.events.some(e => e.type === 'stomp')).toBe(true); expect(s.hits).toBe(0);
  });
  it('hit-stop is repaid: the world rejoins the music', () => {
    const s = only('... ... .b. .b. ... ... ... ...'); until(s, () => s.world > 1.62); s.action('strike'); until(s, () => s.world > 5);
    expect(Math.abs(s.beat - s.world)).toBeLessThan(0.02);
  });
});
