import { describe, expect, it } from 'vitest';
import { Sim, type SimEvent } from './sim.ts';
import { DIFFICULTIES, POINTS, TEMPO } from './difficulty.ts';
import { Bot } from './bot.ts';
import { build, chapterLevelIds, chapterPosition, expand, LEVELS, levelById, QUEEN, SMITH, nextLevel, parseRows, type Level, type Spawn } from './level.ts';

const CITY_LEVEL_IDS = chapterLevelIds('city'), RUINS_LEVEL_IDS = chapterLevelIds('ruins'), PORT_LEVEL_IDS = chapterLevelIds('port'), FOUNDRY_LEVEL_IDS = chapterLevelIds('foundry'), HIVE_LEVEL_IDS = chapterLevelIds('hive');
const CITY = levelById('city'), RUINS = levelById('ruins'), PORT = levelById('port'), FOUNDRY = levelById('foundry'), HIVE = levelById('hive');
type CampaignLevel = (typeof LEVELS)[number];
const BOSSES = LEVELS.filter((l): l is Exclude<CampaignLevel, { finale: { kind: 'gate' } }> => l.finale.kind !== 'gate');
const loops = (l: Level) => l.finale.kind === 'gate' ? [] : l.finale.phases.flatMap(p => p.loop);
const LOOP = loops(CITY);

const rng = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function play(skill: number, seed = 1, opts: { greedy?: boolean; assist?: number; fps?: number; tempo?: number; level?: Level } = {}) {
  const sim = new Sim(opts.level); if (opts.tempo) { sim.tempo = opts.tempo; sim.reset(); } sim.assist = opts.assist ?? 0; const bot = new Bot(sim, skill, opts.greedy ?? false, rng(seed));
  const ev: (SimEvent & { at: number })[] = []; const dt = 1 / (opts.fps ?? 60); let t = 0;
  while (sim.phase !== 'won' && t < 400) { bot.update(dt); sim.update(dt); t += dt; ev.push(...sim.events.map(e => ({ ...e, at: sim.world }))); sim.events.length = 0; }
  return { sim, ev, t };
}
const until = (sim: Sim, f: () => boolean, max = 10) => { for (let i = 0; i < max * 120 && !f(); i++) sim.update(1 / 120); };
const only = (rows: string) => { const s = new Sim(CITY); s.level = build({ sections: [{ name: 't', music: 'run', mood: 'city', bpm: 120, rows }], finale: { kind: 'gate' } }); s.level.finishBeat = Infinity; s.reset(); s.invulnT = 0; return s; };

describe('level', () => {
  it('is whole bars and every beat has a survivable lane', () => { expect(build(CITY).spawns.length).toBeGreaterThan(80); });
  it('a perfect bot wins without a scratch, saving the Raza or firing it at once', () => {
    for (const greedy of [false, true]) for (const fps of [60, 30, 144]) {
      const r = play(1, 1, { greedy, fps, level: CITY });
      expect(r.ev.filter(e => e.type === 'hurt').map(e => [(e as any).e.kind, e.at.toFixed(1)]), `greedy ${greedy} fps ${fps}`).toEqual([]);
      expect(r.sim.phase).toBe('won');
    }
  });
});
describe('levels', () => {
  it.each([...new Set(LEVELS.map(l => l.theme))])('every level can be won without a scratch, at every difficulty, by keys and by camera: %s', theme => {
    for (const level of LEVELS.filter(l => l.theme === theme)) for (const d of DIFFICULTIES) for (const assist of [0, 0.16]) {
      const r = play(1, 1, { level, tempo: TEMPO[d], assist });
      expect(r.ev.filter(e => e.type === 'hurt').map(e => [(e as any).e.kind, e.at.toFixed(1)]), `${level.id} ${d} ${assist}`).toEqual([]); expect(r.sim.phase).toBe('won');
      expect(r.ev.some(e => e.type === 'bossIn')).toBe(level.finale.kind !== 'gate');
    }
  });
  it('a level can end at a plain gate, also after a respawn', () => {
    const s = new Sim({ ...RUINS, finale: { kind: 'gate' } }); expect(s.boss).toBeNull(); expect(s.finishBeat).toBe(s.level.endBeat); s.startAt(s.level.sections[1].beat); expect(s.finishBeat).toBe(s.level.endBeat);
  });
  it('a hopper never waits inside something else', () => {
    for (const l of LEVELS) for (const rows of [...l.sections.map(x => x.rows), ...loops(l)]) { const out: Spawn[] = []; expand(parseRows(rows), 0, out); for (const h of out.filter(o => o.kind === 'hopper')) expect(out.filter(o => o.beat === h.beat && o.lane === h.from), rows).toEqual([]); }
  });
  it('the Weaver route and boss leave time to answer', () => {
    const all: number[] = [];
    for (const s of [...RUINS.sections, ...loops(RUINS).map(rows => ({ name: 'loop', rows, bpm: 128 }))]) { const at = parseRows(s.rows).map((r, n, q) => ((/[hgsjwbBHGx]/.test(r) && r !== q[n - 1]) || r === 'PPP' ? n : -1)).filter(n => n >= 0), g = at.slice(1).map((n, k) => (n - at[k]) * 60 / s.bpm); if (g.length) expect(Math.min(...g), `${s.name} ${at}`).toBeGreaterThan(s.name === 'loop' ? 1.3 : 0.9); all.push(...g); }
    expect(all.reduce((a, b) => a + b) / all.length).toBeGreaterThan(1.7);
  });
  it('switching levels leaves nothing behind', () => {
    const s = new Sim(RUINS), n = s.orbsTotal; s.load(CITY); expect(s.level.bossBeat).toBe(build(CITY).bossBeat); expect(s.finishBeat).toBe(Infinity); s.load(RUINS); expect(s.orbsTotal).toBe(n); expect(s.world).toBe(0);
    expect(nextLevel('city')).toBe('ruins-hops'); expect(nextLevel(LEVELS.at(-1)!.id)).toBeNull();
  });
});
describe('City chapter', () => {
  it('introduces movement, punches, shield and Raza in order before the Guard', () => {
    const kinds = CITY_LEVEL_IDS.map(id => new Set(build(levelById(id)).spawns.map(s => s.kind)));
    expect(kinds[0]).toEqual(new Set(['orb', 'pillar', 'acid', 'maw']));
    expect(kinds[1].has('beetle')).toBe(true);
    expect(kinds[1].has('spitter')).toBe(false);
    expect(kinds[2].has('spitter')).toBe(true);
    expect(kinds[2].has('brute')).toBe(false);
    expect(kinds[3].has('battery')).toBe(true);
    expect(kinds[3].has('brute')).toBe(true);
    expect(CITY_LEVEL_IDS.map(nextLevel)).toEqual([...CITY_LEVEL_IDS.slice(1), 'ruins-hops']);
  });
  it('activates and resets the laser with the level', () => {
    const sim = new Sim();
    for (const id of CITY_LEVEL_IDS.slice(0, 3)) {
      sim.load(levelById(id));
      sim.action('ultra');
      expect(sim.ultraReady).toBe(false);
      expect(sim.ultraOn).toBe(false);
      expect(sim.events.some(e => e.type === 'ultraEmpty')).toBe(false);
    }
    sim.load(levelById('city-raza'));
    expect(sim.ultraReady).toBe(true);
    sim.action('ultra');
    expect(sim.ultraOn).toBe(true);
    sim.load(levelById('city-tutorial'));
    expect(sim.ultraOn).toBe(false);
  });
  it('awards a result at a gate even with no pickups or counters', () => {
    const sim = new Sim({ ...LEVELS[0], sections: [{ name: 'empty', music: 'intro', mood: 'city', bpm: 120, rows: '... ... ... ...' }] });
    until(sim, () => sim.phase === 'won');
    expect(sim.phase).toBe('won');
    expect(sim.score).toBeGreaterThan(0);
  });
});
describe('Ruins chapter', () => {
  it('introduces hoppers, rescues and silk seals before the Weaver opens the Port', () => {
    const kinds = RUINS_LEVEL_IDS.map(id => new Set(build(levelById(id)).spawns.map(s => s.kind)));
    expect(kinds[0].has('hopper')).toBe(true);
    expect(kinds[0].has('cocoon')).toBe(false);
    expect(kinds[1].has('cocoon')).toBe(true);
    expect(kinds[2].has('spitter')).toBe(true);
    expect(build(levelById('ruins-silk')).closed.size).toBeGreaterThan(0);
    expect(RUINS_LEVEL_IDS.map(nextLevel)).toEqual([...RUINS_LEVEL_IDS.slice(1), 'port-winds']);
    expect(RUINS_LEVEL_IDS.map(id => chapterPosition(id)?.number)).toEqual([1, 2, 3, 4, 5]);
  });
});
describe('Port chapter', () => {
  it('introduces fans, cargo and wasps in order, then the storm, before the Hornet', () => {
    const kinds = PORT_LEVEL_IDS.map(id => new Set(build(levelById(id)).spawns.map(s => s.kind)));
    expect(PORT_LEVEL_IDS).toEqual(['port-winds', 'port-cranes', 'port-wasps', 'port-storm', 'port']);
    expect(kinds[0].has('lift')).toBe(true);
    expect(kinds[0].has('cargo')).toBe(false);
    expect(kinds[0].has('wasp')).toBe(false);
    expect(kinds[1].has('cargo')).toBe(true);
    expect(kinds[1].has('wasp')).toBe(false);
    expect(kinds[2].has('wasp')).toBe(true);
    expect(kinds[3].has('battery')).toBe(true);
    expect(kinds[3].has('brute')).toBe(true);
    expect(build(levelById('port-storm')).closed.size).toBeGreaterThan(0);
    expect(PORT_LEVEL_IDS.map(nextLevel)).toEqual([...PORT_LEVEL_IDS.slice(1), 'foundry-press']);
    expect(PORT_LEVEL_IDS.map(id => chapterPosition(id).number)).toEqual([1, 2, 3, 4, 5]);
  });
});
describe('Foundry chapter', () => {
  const rowsOf = (id: (typeof FOUNDRY_LEVEL_IDS)[number]) => levelById(id).sections.flatMap(s => parseRows(s.rows));
  it('teaches one slab, then two at once, then the one that follows, and ends with the Smith', () => {
    const [press, molds, hunt, blaze] = FOUNDRY_LEVEL_IDS.map(rowsOf), twin = (r: string) => (r.match(/n/g) ?? []).length === 2;
    expect(FOUNDRY_LEVEL_IDS).toEqual(['foundry-press', 'foundry-molds', 'foundry-hunt', 'foundry-blaze', 'foundry']);
    expect(press.some(r => r.includes('n'))).toBe(true); expect(press.some(twin)).toBe(false); expect(press.join()).not.toMatch(/N/);
    expect(molds.some(twin)).toBe(true); expect(molds.join()).not.toMatch(/N/);
    expect(hunt.join()).toMatch(/N/); expect(hunt.join(), 'it runs under a roof, and the camera climbs with a flight').not.toMatch(/u/);
    expect(blaze.join()).toMatch(/n/i); expect(blaze.join()).toMatch(/T/);
    expect(FOUNDRY.finale.kind).toBe('smith');
    expect(FOUNDRY_LEVEL_IDS.map(nextLevel)).toEqual([...FOUNDRY_LEVEL_IDS.slice(1), 'hive-pulse']);
    expect(FOUNDRY_LEVEL_IDS.map(id => chapterPosition(id).number)).toEqual([1, 2, 3, 4, 5]);
  });
  it('a slab on the road leaves room before and after, and none falls on a flight', () => {
    for (const id of FOUNDRY_LEVEL_IDS) { const rows = rowsOf(id); rows.forEach((r, i) => {
      if (!/n/i.test(r)) return;
      for (const k of [-1, 1]) expect((rows[i + k] ?? '...').slice(0, 3), `${id} ${i} ${r}`).not.toMatch(/[PhHgGbBsjmK]/);
      for (let k = 0; k <= 6; k++) expect(rows[i - k] ?? '...', `${id} ${i} ${r} in flight`).not.toMatch(/u/);
    }); }
  });
});
describe('Hive chapter', () => {
  const rowsOf = (id: (typeof HIVE_LEVEL_IDS)[number]) => levelById(id).sections.flatMap(s => parseRows(s.rows));
  it('teaches the wave, then the ray, then the sweep, all three together, and ends the story with the Queen', () => {
    const [pulse, eyes, tentacles, heart] = HIVE_LEVEL_IDS.map(id => rowsOf(id).join());
    expect(HIVE_LEVEL_IDS).toEqual(['hive-pulse', 'hive-eyes', 'hive-tentacles', 'hive-heart', 'hive']);
    expect(pulse).toMatch(/v/i); expect(pulse).not.toMatch(/[rx]/);
    expect(eyes).toMatch(/r/); expect(eyes).not.toMatch(/x/);
    expect(tentacles).toMatch(/x/); expect(tentacles, 'it runs under a roof, and the camera climbs with a flight').not.toMatch(/u/);
    for (const own of [/v/i, /r/, /x/]) expect(heart).toMatch(own);
    expect(HIVE.finale.kind).toBe('queen');
    expect(HIVE_LEVEL_IDS.map(nextLevel)).toEqual([...HIVE_LEVEL_IDS.slice(1), null]);
    expect(HIVE_LEVEL_IDS.map(id => chapterPosition(id).number)).toEqual([1, 2, 3, 4, 5]);
  });
  it('its attacks leave a way out, room around them, and never meet a flight', () => {
    for (const id of HIVE_LEVEL_IDS) { const rows = rowsOf(id); rows.forEach((r, i) => {
      if (!/[vVrx]/.test(r)) return;
      if (/r/.test(r)) expect(r.slice(0, 3), `${id} ${i}: a lane stays free`).toMatch(/[.o]/);
      for (const k of [-1, 1]) expect((rows[i + k] ?? '...').slice(0, 3), `${id} ${i} ${r}`).not.toMatch(/[PhHgGbBsjmKvVrxnN]/);
      for (let k = 0; k <= 6; k++) expect(rows[i - k] ?? '...', `${id} ${i} ${r} in flight`).not.toMatch(/u/);
    }); }
  });
  it('no section starts in the middle of a warning', () => {
    for (const id of HIVE_LEVEL_IDS) for (const s of levelById(id).sections) expect(parseRows(s.rows).slice(0, 5).join(), `${id} ${s.name}`).not.toMatch(/[vVrxnN]/);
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
    const s = new Sim(CITY); s.action('ultra'); s.update(0.05); expect(s.ultraOn).toBe(true); expect(s.events.some(e => e.type === 'ultraEmpty')).toBe(false);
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
  it('the last stretch before the Guard is no denser than her own fight', () => {
    const s = CITY.sections.at(-2)!, g = gaps(parseRows(s.rows), s.bpm); expect(Math.min(...g)).toBeGreaterThan(1.3); expect(g.reduce((a, b) => a + b) / g.length).toBeGreaterThan(1.7);
  });
  it('every boss lasts longer than the one before, in phases that none of her blows can skip', () => {
    const secs = BOSSES.map(level => { const r = play(1, 1, { level }), at = (t: string) => r.ev.filter(e => e.type === t); expect(at('bossRage').length, level.id).toBe(level.finale.phases.length - 1); return (at('bossDie')[0].at - at('bossIn')[0].at) * 60 / 130; });
    console.log('boss seconds', secs.map(x => x.toFixed(0)).join(' ')); expect(secs[1]).toBeGreaterThan(secs[0] * 1.1); expect(secs[2]).toBeGreaterThan(secs[1] * 1.3); for (let i = 1; i < secs.length; i++) expect(secs[i], BOSSES[i].id).toBeGreaterThan(secs[i - 1]);
  });
  it('leaves time for every attack, including across bars and on repeat', () => {
    for (const level of BOSSES) for (const phase of level.finale.phases) {
      const rows = phase.loop.flatMap(parseRows);
      const attacks = rows.flatMap((row, i) => /[hHgsGjwbBxvrWVmK]/.test(row) || row === 'PPP' ? [i] : []);
      const bpm = level.sections.at(-1)!.bpm;
      attacks.forEach((at, i) => {
        const next = attacks[i + 1] ?? attacks[0] + rows.length;
        expect((next - at) * 60 / bpm, `${level.id} after row ${at}`).toBeGreaterThan(1.3);
      });
    }
  });
  it('the finale leaves room to breathe', () => {
    const g = gaps(LOOP.flatMap(parseRows), 132); console.log('boss gaps s', g.map(x => x.toFixed(2)).join(' ')); expect(Math.min(...g)).toBeGreaterThan(1.3); expect(g.reduce((a, b) => a + b) / g.length).toBeGreaterThan(1.7);
    for (const s of CITY.sections) { const q = gaps(parseRows(s.rows), s.bpm); if (q.length) console.log(s.name, 'avg gap', (q.reduce((a, b) => a + b) / q.length).toFixed(2), 'min', Math.min(...q).toFixed(2)); }
  });
});
describe('campaign encounters', () => {
  it('teaches a distinct counter in each district and saves the Queen for last', () => {
    const [city, ruins, port] = BOSSES;
    expect(BOSSES.map(l => l.finale.kind)).toEqual(['guard', 'weaver', 'hornet', 'smith', 'queen']);
    const guard: Spawn[] = [];
    expand(loops(city).flatMap(parseRows), 0, guard);
    const crest = guard.find(o => o.kind === 'wave')!.beat;
    expect(guard.filter(o => o.kind === 'orb' && Math.abs(o.beat - crest) <= 0.5)).toHaveLength(5);
    expect(guard.some(o => o.air || ['lunge', 'ray', 'sweep'].includes(o.kind))).toBe(false);
    const nest = build(ruins).spawns.filter(o => o.kind === 'maw');
    expect(nest.find(o => o.claws)?.beat).toBe(nest.at(-1)!.beat);
    const road = build(port).spawns, lift = road.filter(o => o.kind === 'lift').at(-1)!.beat;
    expect(road.filter(o => o.kind === 'wasp' && o.beat > lift)).toMatchObject([{ lane: 0, beat: lift + 3 }]);
    for (const [i, phase] of port.finale.phases.entries()) {
      const rows = phase.loop.flatMap(parseRows), dives = rows.filter(r => /[wW]/.test(r));
      expect(dives.length).toBeGreaterThan(0);
      rows.forEach((r, n) => {
        if (!/[wW]/.test(r)) return;
        expect(rows[n - 3]).toBe('uuu');
        expect(r.includes('W')).toBe(i === 2);
      });
    }
    expect(QUEEN.at(-1)?.punch).toBe(true);
    expect(play(1, 1, { level: { ...port, finale: { kind: 'queen', phases: QUEEN } } }).sim.phase).toBe('won');
  });
  it('a laser fired at her last dive does not take the final punch away', () => {
    const last = QUEEN.at(-1)!, s = new Sim({ ...levelById('port'), sections: levelById('port').sections.slice(-1), finale: { kind: 'queen', phases: [last] } }), b = new Bot(s, 1), dives = new Set<number>(); let fired = false;
    for (let i = 0; i < 60 * 120 && s.phase !== 'won'; i++) {
      const e = s.entities.find(e => e.kind === 'lunge' && e.state === 'idle'); if (e) dives.add(e.id); s.ultraCd = e && !fired ? 0 : 9; b.update(1 / 60);
      if (e && !fired && s.aloft && e.beat - s.world < 1.5) { fired = true; s.action('ultra'); } if (e && fired && e.d - s.dist < 2.4) s.action('strike'); s.update(1 / 60);
    }
    expect([s.phase, fired, dives.size, s.hits]).toEqual(['won', true, 1, 0]);
  });
  it('restores every boss phase with its full health and a readable first shot', () => {
    for (const level of BOSSES) {
      const s = new Sim(level), bot = new Bot(s);
      s.startAt(s.level.bossBeat);
      const seen = new Set<number>();
      for (let frame = 0; frame < 60 * 180 && s.phase !== 'won'; frame++) {
        bot.update(1 / 60); s.update(1 / 60);
        for (const ev of s.events) {
          if (ev.type === 'shot' && ev.e.src === 'boss') expect(ev.e.beat - s.world).toBeGreaterThan(2.5);
          if (ev.type !== 'bossRage') continue;
          seen.add(ev.phase);
          (s as any).respawn();
          until(s, () => !!s.boss);
          expect(s.boss!.phase).toBe(ev.phase);
          expect(s.boss!.hp).toBe(level.finale.phases.slice(ev.phase).reduce((n, p) => n + p.hp, 0));
          break;
        }
        s.events.length = 0;
      }
      expect(seen.size).toBe(level.finale.phases.length - 1);
      expect(s.phase).toBe('won');
    }
  });
  it('charges only one boss hit when a beam catches an aerial dive', () => {
    const level = PORT, s = new Sim({ ...level, finale: { kind: 'hornet', phases: [
      { hp: 8, loop: ['... uuu .../.o. .../.o. .../.w. ... ... ...'] },
    ] } });
    s.startAt(s.level.bossBeat);
    until(s, () => s.world > s.level.bossBeat + 10.5);
    s.action('ultra');
    until(s, () => s.world > s.level.bossBeat + 13);
    expect(s.hits).toBe(0);
    expect(s.boss!.hp).toBe(6);
    expect(s.events.filter(e => e.type === 'bossHit')).toHaveLength(1);
  });
});

describe('level 2 mechanics', () => {
  it('a hopper waits aside, leaps into its lane, and is punched there', () => {
    const s = only('... ... ... ... j.. ... ... ...'); s.action('left'); until(s, () => s.world > 1.5); const h = s.entities.find(e => e.kind === 'hopper')!; expect(h.x).toBe(0); until(s, () => h.hop > 0.4); expect(h.y).toBeGreaterThan(1);
    until(s, () => s.world > 3.65); expect(h.x).toBeCloseTo(-2.4); expect(h.y).toBe(0); s.action('strike'); until(s, () => s.world > 6); expect(s.smashed).toBe(1); expect(s.hits).toBe(0);
    const q = only('... ... ... ... .j. ... ... ...'); until(q, () => q.world > 6); expect(q.hits).toBe(1);
  });
  it('a punch frees a robot, missing it is harmless, and every third gives a heart back', () => {
    const s = only('... ... .c. ... .c. ... .c. ... .c. ... ... ...'); s.hearts = 1; for (const b of [2, 4, 6]) { until(s, () => s.world > b - 0.35); s.action('strike'); until(s, () => s.world > b + 0.3); } until(s, () => s.world > 10);
    expect(s.rescued).toBe(3); expect(s.hearts).toBe(2); expect(s.hits).toBe(0); expect(s.smashed).toBe(0);
  });
  it('punching the Weaver as she swoops hurts her, standing still hurts you, stepping aside is safe', () => {
    for (const [act, hp, hits] of [['strike', 8, 0], ['', 10, 1], ['left', 10, 0]] as const) {
      const s = new Sim({ ...RUINS, sections: [{ name: 'b', music: 'boss', mood: 'lair', bpm: 120, rows: '... ... ... ... ... ... ... ...' }], finale: { kind: 'weaver', phases: [{ hp: 10, loop: ['... ... ... ... .w. ... ... ... ... ... ... ... ... ... ... ...'] }] } });
      s.invulnT = 0; until(s, () => s.world > (act === 'left' ? 11 : 11.65)); expect(s.boss!.lunge).not.toBeNull(); if (act) s.action(act); until(s, () => s.world > 13); expect([act, s.boss!.hp, s.hits]).toEqual([act, hp, hits]); expect(s.boss!.lunge).toBeNull();
    }
  });
});
describe('level 3 mechanics', () => {
  it('a fan lifts him over a closed wall and sets him down again', () => {
    const s = only('... ... .u. PPP hhh ... ... ... ... ... ... ...'); until(s, () => s.world > 4); expect(s.flying).toBe(true); expect(s.y).toBeCloseTo(4.2); s.action('duck'); s.action('jump'); until(s, () => s.world > 9); expect(s.hits).toBe(0); expect(s.y).toBe(0); expect(s.flying).toBe(false); expect(s.events.filter(e => e.type === 'land').length).toBe(1);
  });
  it('wasps are met only in the air: punch or get hurt; from the road they are harmless', () => {
    for (const [fan, act, hits, smashed] of [['u', 'strike', 0, 1], ['u', '', 1, 0], ['.', '', 0, 0], ['.', 'strike', 0, 0]] as const) {
      const s = only(`... ... .${fan}. .../.o. .../.b. ... ... ... ... ... ... ...`); until(s, () => s.world > 3.65); if (act) s.action(act); until(s, () => s.world > 9); expect([fan, act, s.hits, s.smashed]).toEqual([fan, act, hits, smashed]);
    }
  });
  it('cargo is in its new lane two beats before it arrives, and must be gone round', () => {
    for (const [act, hits] of [['', 1], ['left', 0]] as const) { const s = only('... ... ... ... ... .m. ... ...'); until(s, () => s.world > 0.5); const c = s.entities.find(e => e.kind === 'cargo')!; expect(Math.abs(c.x)).toBe(2.4); until(s, () => s.world > 3); expect(c.x).toBeCloseTo(0); if (act) s.action(act); until(s, () => s.world > 7); expect(s.hits).toBe(hits); }
  });
  it('the Hornet comes to whoever flies: a punch up there hurts her, the road below is safe', () => {
    for (const [fan, act, hp, hits] of [['u', 'strike', 10, 0], ['u', '', 12, 1], ['.', '', 12, 0]] as const) {
      const s = new Sim({ ...PORT, sections: [{ name: 'b', music: 'boss', mood: 'eye', bpm: 120, rows: '... ... ... ... ... ... ... ...' }], finale: { kind: 'hornet', phases: [{ hp: 12, loop: [`... .${fan}. .../.o. .../.o. .../.w. ... ... ... ... ... ... ... ... ... ... ...`] }] } });
      s.invulnT = 0; until(s, () => s.world > 11.65); expect(s.boss!.lunge).not.toBeNull(); if (act) s.action(act); until(s, () => s.world > 14); expect([fan, act, s.boss!.hp, s.hits]).toEqual([fan, act, hp, hits]);
    }
  });
  it('rows are fair: air things only after a fan, a clear landing, no orbs under a flight, cargo with room to wait', () => {
    for (const L of LEVELS.filter(l => ['port', 'foundry', 'hive'].includes(l.theme))) for (const rows of [L.sections.map(s => s.rows).join(' '), ...loops(L)].map(parseRows)) rows.forEach((r, i) => {
      if (r[3]) { const n = [1, 2, 3, 4].find(k => rows[i - k]?.slice(0, 3).includes('u')); expect(n, `${L.id} ${i} ${r}`).toBeDefined(); expect(r.slice(0, 3), `${L.id} ${i} ${r}`).not.toMatch(/[oHG]/); }
      if (r.slice(0, 3).includes('u')) for (const k of [5, 6]) expect(rows[i + k] ?? '...', `${L.id} landing ${i}+${k}`).toMatch(/^[.o]{3}$/);
      if (/m/.test(r)) expect(r[1] === 'm' ? r[0] + r[2] : r[1], `${L.id} ${r}`).toContain('.');
    });
  });
});
describe('boss attacks', () => {
  const duel = (loop: string, o: Partial<{ hp: number; phases: any[] }> = {}) => { const s = new Sim({ ...PORT, sections: [{ name: 'b', music: 'boss', mood: 'eye', bpm: 120, rows: '... ... ... ... ... ... ... ...' }], finale: { kind: 'queen', phases: o.phases ?? [{ hp: 9, loop: [loop] }] } }); s.invulnT = 0; return s; };
  const R = '... ... ... ... ... ... ... ... ... ... ...';
  it('her wave is jumped, her sweep is slid under, her ray is left', () => {
    for (const [row, act, hits] of [['vvv', 'jump', 0], ['vvv', '', 1], ['vvv', 'duck', 1], ['xxx', 'duck', 0], ['xxx', '', 1], ['xxx', 'jump', 1], ['.r.', 'left', 0], ['.r.', '', 1], ['r.r', '', 0]] as const) {
      const s = duel(`... ... ... ... ${row} ${R}`); until(s, () => s.world > (row.includes('r') ? 11 : 11.6)); if (act) s.action(act); until(s, () => s.world > 15); expect([row, act, s.hits]).toEqual([row, act, hits]);
    }
  });
  it('the ray still burns whoever steps into it, once', () => { const s = duel(`... ... ... ... r.. ${R}`); until(s, () => s.world > 12.5); s.action('left'); until(s, () => s.world > 15); expect(s.hits).toBe(1); });
  it('a blow stops at the end of a phase; she rages, he gets a heart, and a fall resumes there', () => {
    const calm = [`... ... ... ... ... ${R}`], s = duel('', { phases: [{ hp: 1, loop: calm }, { hp: 4, loop: calm }, { hp: 1, loop: calm, punch: true }] }); s.hearts = 1; until(s, () => s.boss?.state === 'fight'); s.action('ultra'); until(s, () => s.boss!.state === 'rage');
    expect(s.boss!.hp).toBe(5); expect(s.hearts).toBe(2); until(s, () => s.boss!.state === 'fight', 6); expect(s.boss!.phase).toBe(1); s.hearts = 1; s.invulnT = 0;
    (s as any).respawn(); until(s, () => s.boss?.state === 'fight'); expect(s.boss!.phase).toBe(1); expect(s.boss!.hp).toBe(5); expect(s.boss!.max).toBe(6);
  });
  it('only a punch ends it, and she follows the lane he is in', () => {
    const s = duel('', { phases: [{ hp: 1, punch: true, loop: ['... ... ... uuu .../.o. .../.o. .../.W. ... ... ... ... ... ... ... ... ...'] }] }); until(s, () => s.boss?.state === 'fight'); s.action('ultra'); until(s, () => !s.ultraOn && s.ultraT < 9); expect(s.boss!.hp).toBe(1);
    until(s, () => s.world > 12.5); s.action('left'); until(s, () => s.world > 13.65); expect(s.boss!.lunge!.lane).toBe(-1); s.action('strike'); s.update(0.05); expect(s.boss!.state).toBe('dying');
  });
});
describe('the Smith', () => {
  const road = (rows = '... ... ... ... ... ... ... ...') => [{ name: 'b', music: 'boss' as const, mood: 'eye' as const, bpm: 130, checkpoint: true, rows }];
  const FIGHT: Level = { ...PORT, sections: road(), finale: { kind: 'smith', phases: SMITH } };
  /** Presses fall on beat 14 of the world: the loop starts at 8, row 6. */
  const press = (row: string, o: { tempo?: number; assist?: number; more?: string } = {}) => {
    const s = new Sim({ ...FIGHT, finale: { kind: 'smith', phases: [{ hp: 9, loop: [`... ... ... ... ... ... ${row} ${o.more ?? '...'} ${'... '.repeat(16)}`] }] } });
    s.tempo = o.tempo ?? 1; s.reset(); s.assist = o.assist ?? 0; s.invulnT = 0; return s;
  };
  const slabs = (s: Sim) => s.entities.filter(e => e.kind === 'press' && e.state === 'idle');

  it('can be beaten without a scratch at every difficulty, by keys and by camera, at any frame rate', () => {
    for (const d of DIFFICULTIES) for (const assist of [0, 0.16]) for (const fps of [30, 60, 144]) {
      const r = play(1, 1, { level: FIGHT, tempo: TEMPO[d], assist, fps });
      expect(r.ev.filter(e => e.type === 'hurt').map(e => [(e as any).e.kind, e.at.toFixed(1)]), `${d} ${assist} ${fps}`).toEqual([]); expect(r.sim.phase).toBe('won');
      expect(r.ev.filter(e => e.type === 'bossRage')).toHaveLength(SMITH.length - 1);
    }
  });
  it('a slab hurts whoever stands under it, shield or not, and nobody else', () => {
    for (const d of DIFFICULTIES) for (const assist of [0, 0.16]) for (const [row, act, hits] of [['.n.', '', 1], ['.n.', 'shield', 1], ['.n.', 'jump', 1], ['.n.', 'left', 0], ['n.n', '', 0], ['nn.', 'left', 1], ['nn.', 'right', 0], ['.N.', '', 1], ['.N.', 'right', 0]] as const) {
      const s = press(row, { tempo: TEMPO[d], assist }); until(s, () => s.world > 13.6); if (act) s.action(act); until(s, () => s.world > 16); expect([d, assist, row, act, s.hits]).toEqual([d, assist, row, act, hits]);
    }
  });
  it('lies on the road as a solid block for a moment, then the lane is free', () => {
    for (const [at, hits] of [[14.15, 1], [14.9, 0]] as const) { const s = press('n..'); until(s, () => s.world > at); s.action('left'); until(s, () => s.world > 16); expect([at, s.hits]).toEqual([at, hits]); }
  });
  it('the tracking slab follows him, then locks at least three beats ahead for good', () => {
    const s = press('.N.'); let lock = 0; until(s, () => s.world > 9.5); const e = slabs(s)[0]; expect(e.hop).toBeGreaterThan(0);
    s.action('left'); until(s, () => s.world > 10); expect(e.lane).toBe(-1); s.action('right'); until(s, () => s.world > 10.4); expect(e.lane).toBe(0); s.action('right');
    until(s, () => { if (!lock && s.events.some(v => v.type === 'pressLock')) lock = s.world; return s.world > 11.2; }); expect(e.fired).toBe(true); expect(14 - lock).toBeGreaterThan(2.95); expect(e.lane).toBe(1);
    s.action('left'); until(s, () => s.world > 16); expect(e.lane).toBe(1); expect(e.x).toBeCloseTo(2.4, 1); expect(s.hits).toBe(0); expect(s.events.filter(v => v.type === 'press')).toHaveLength(1);
  });
  it('a warning can always be answered: after the lock no other demand comes before the slab, and one step is enough', () => {
    for (const phase of SMITH) { const rows = phase.loop.flatMap(parseRows); rows.forEach((r, i) => {
      if (!/n/i.test(r)) return; expect(r, r).toMatch(/^[.onN]{3}$/); expect(r, r).toMatch(/[.o]/);
      for (let l = 0; l < 3; l++) if (r[l] === 'n') for (const k of [1, 2]) expect(rows[(i - k + rows.length) % rows.length][l], `orbs lead under the slab of row ${i}`).not.toBe('o');
      for (const k of [1, 2]) for (const near of [rows[(i + k) % rows.length], rows[(i - k + rows.length) % rows.length]]) expect(near, `${r} at ${i}`).toMatch(/^[.oT]{3}$/);
    }); }
    for (const from of ['left', '', 'right'] as const) { const s = press('.N.'); until(s, () => s.world > 9); if (from) s.action(from); until(s, () => s.world > 13); s.action(from === 'left' ? 'right' : 'left'); until(s, () => s.world > 16); expect([from, s.hits]).toEqual([from, 0]); }
  });
  it('never closes all three lanes', () => {
    for (const row of ['nnn', 'NNN', 'N.n', 'nN.', 'NN.']) expect(() => expand([row], 0, []), row).toThrow();
    for (const row of ['nn.', 'n.n', '.nn', 'ono', '.N.']) expect(() => expand([row], 0, []), row).not.toThrow();
  });
  it('only the laser ends it, and a fall resumes in the phase he had reached', () => {
    const calm = [`${'... '.repeat(5)}.s. ${'... '.repeat(10)}`], s = new Sim({ ...FIGHT, finale: { kind: 'smith', phases: [{ hp: 1, beam: true, loop: calm }] } }); s.invulnT = 0;
    until(s, () => s.world > 12.8); s.action('shield'); until(s, () => s.world > 14.5); expect(s.events.some(e => e.type === 'parry')).toBe(true); expect(s.boss!.hp).toBe(1); s.action('ultra'); until(s, () => s.boss!.state === 'dying', 3); expect(s.boss!.hp).toBe(0);
  });
  it('leaves time for every attack, on repeat too', () => {
    for (const phase of SMITH) { const rows = phase.loop.flatMap(parseRows), at = rows.flatMap((r, i) => /[hgsbnNvV]/.test(r) || r === 'PPP' ? [i] : []); at.forEach((a, i) => expect(((at[i + 1] ?? at[0] + rows.length) - a) * 60 / 130, `row ${a}`).toBeGreaterThan(1.3)); }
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
  it('the shield holds for a second, but only a late one is perfect', () => {
    for (const [early, hits, perfect] of [[0.1, 0, true], [0.85, 0, false], [1.25, 1, false]] as const) {
      const s = only('... ... ... ... .s. ... ... ...'); until(s, () => s.world > 4 - early * 2); s.action('shield'); until(s, () => s.world > 5.6);
      expect(s.hits, String(early)).toBe(hits); expect(s.events.some(e => e.type === 'parry' && e.perfect), String(early)).toBe(perfect);
    }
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
