import { describe, expect, it } from 'vitest';
import { chapterLevelIds, LEVEL_IDS } from './game/level.ts';
import { MAX_PLAYERS, Players, record, unlocked, type Best } from './players.ts';
const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const CITY_LEVEL_IDS = chapterLevelIds('city');
const cal = { cx: 0.6, ys: 0.7, yh: 0.4, u: 0.15 }, pose = { rise: 0, gap: 0.2, level: 0.05, y: -0.4 };
const best = (city: Partial<Best['city']>): Best => {
  const scores = Object.fromEntries(LEVEL_IDS.map(id => [id, { easy: 0, normal: 0, hard: 0 }])) as Best;
  Object.assign(scores.city, city);
  return scores;
};
describe('players', () => {
  it('keeps calibration, moves and best score apart, and remembers them', () => {
    const s = mem(), a = new Players(s), one = a.active.id; a.update(one, { best: best({ normal: 500 }), body: cal, difficulty: 'easy' });
    const two = a.add('  Ana  Maria ')!; expect(two.name).toBe('Ana Maria'); expect(a.active.id).toBe(two.id); a.update(two.id, { best: best({ normal: 9 }), difficulty: 'hard', moves: { ultra: pose, shield: { ...pose, gap: -0.4 } } });
    const b = new Players(s); expect(b.active.name).toBe('Ana Maria'); expect(b.active.body).toBeNull(); expect(b.active.moves?.shield.gap).toBe(-0.4);
    b.select(one); expect(b.active.best.city.normal).toBe(500); expect(b.active.difficulty).toBe('easy'); expect(b.active.body).toEqual(cal); expect(b.active.moves).toBeNull();
    b.forgetBody(one); expect(new Players(s).active.body).toBeNull(); expect(new Players(s).active.best.city.normal).toBe(500);
  });
  it('adopts the score and calibration from before players existed', () => { const p = new Players(mem({ 'robolt.best': '1234', 'robolt.body.v1': JSON.stringify(cal) })).active; expect(p.best).toEqual(best({ hard: 1234 })); expect(p.difficulty).toBe('normal'); expect(p.body).toEqual(cal); });
  it('moves records from before there were levels into the first one', () => {
    const p = new Players(mem({ 'robolt.players.v1': JSON.stringify({ active: 'a', list: [{ id: 'a', name: 'A', best: { easy: 5, normal: 70 } }] }) })).active;
    expect(p.best).toEqual(best({ easy: 5, normal: 70 })); expect(p.level).toBe('city-tutorial'); expect(p.best.city.normal).toBe(70); expect(unlocked(p, 'ruins-hops')).toBe(true);
  });
  it('unlocks the campaign in order, and remembers the chosen level', () => {
    const s = mem(), a = new Players(s), id = a.active.id;
    expect(a.active.level).toBe('city-tutorial');
    const order = LEVEL_IDS;
    for (let i = 0; i < order.length - 1; i++) {
      const current = order[i], next = order[i + 1];
      expect(unlocked(a.active, current)).toBe(true);
      expect(unlocked(a.active, next)).toBe(false);
      a.update(id, { best: { ...a.active.best, [current]: { easy: 1, normal: 0, hard: 0 } }, level: next });
      expect(unlocked(a.active, next)).toBe(true);
      expect(new Players(s).active.level).toBe(next);
      expect(record(a.active)).toBe(0);
    }
    const locked = JSON.stringify({ active: 'a', list: [{ id: 'a', name: 'A', level: 'ruins' }] });
    expect(new Players(mem({ 'robolt.players.v1': locked })).active.level).toBe('city-tutorial');
  });
  it('preserves access and real scores for a player who cleared the original City', () => {
    const legacy = { active: 'a', list: [{ id: 'a', name: 'A', level: 'ruins', best: { city: { normal: 900 } } }] };
    const player = new Players(mem({ 'robolt.players.v1': JSON.stringify(legacy) })).active;
    expect(player.level).toBe('ruins-hops');
    expect(unlocked(player, 'ruins')).toBe(false);
    expect(player.best.city.normal).toBe(900);
    for (const id of CITY_LEVEL_IDS) expect(unlocked(player, id)).toBe(true);
    for (const id of CITY_LEVEL_IDS.slice(0, -1)) expect(player.best[id]).toEqual({ easy: 0, normal: 0, hard: 0 });
  });
  it('preserves scores and access to the Port for a player who cleared the original Ruins', () => {
    const legacy = { active: 'a', list: [{ id: 'a', name: 'A', level: 'port', best: { city: { normal: 900 }, ruins: { easy: 600 } } }] };
    const player = new Players(mem({ 'robolt.players.v1': JSON.stringify(legacy) })).active;
    expect(player.level).toBe('port-winds');
    expect(unlocked(player, 'port')).toBe(false);
    expect(player.best.ruins.easy).toBe(600);
    for (const id of chapterLevelIds('ruins')) expect(unlocked(player, id)).toBe(true);
    for (const id of chapterLevelIds('ruins').slice(0, -1)) expect(record({ ...player, level: id })).toBe(0);
  });
  it('keeps the Hornet stage and its score for a player who had already played the single Port', () => {
    const legacy = { active: 'a', list: [{ id: 'a', name: 'A', level: 'port', best: { city: { normal: 900 }, ruins: { easy: 600 }, port: { normal: 700 } } }] };
    const player = new Players(mem({ 'robolt.players.v1': JSON.stringify(legacy) })).active;
    expect(player.level).toBe('port');
    expect(player.best.port.normal).toBe(700);
    expect(record(player)).toBe(700);
    for (const id of chapterLevelIds('port')) expect(unlocked(player, id)).toBe(true);
    for (const id of chapterLevelIds('port').slice(0, -1)) expect(player.best[id]).toEqual({ easy: 0, normal: 0, hard: 0 });
  });
  it('opens the Foundry to a player who has beaten the Hornet, and leaves their chosen level alone', () => {
    const legacy = { active: 'a', list: [{ id: 'a', name: 'A', level: 'port', best: { port: { hard: 700 } } }] };
    const player = new Players(mem({ 'robolt.players.v1': JSON.stringify(legacy) })).active, [first, second] = chapterLevelIds('foundry');
    expect(player.level).toBe('port'); expect(unlocked(player, first)).toBe(true); expect(unlocked(player, second)).toBe(false);
  });
  it('opens the Hive once the Smith has fallen', () => {
    const legacy = { active: 'a', list: [{ id: 'a', name: 'A', level: 'foundry', best: { foundry: { easy: 700 } } }] };
    const player = new Players(mem({ 'robolt.players.v1': JSON.stringify(legacy) })).active, [first, second] = chapterLevelIds('hive');
    expect(player.level).toBe('foundry'); expect(unlocked(player, first)).toBe(true); expect(unlocked(player, second)).toBe(false);
  });
  it('survives damaged data, empty names, a full list and removing the last player', () => {
    for (const bad of ['{', '{"list":[]}', '{"list":[null]}']) expect(new Players(mem({ 'robolt.players.v1': bad })).list.length).toBe(1);
    const p = new Players(mem()); expect(p.add('  ')).toBeNull(); while (!p.full) p.add('x'); expect(p.list.length).toBe(MAX_PLAYERS); expect(p.add('y')).toBeNull();
    expect(new Set(p.list.map(q => q.color)).size).toBe(MAX_PLAYERS); for (const q of [...p.list]) p.remove(q.id); expect(p.list.length).toBe(1); expect(p.active).toBeTruthy();
    const d = new Players(mem({ 'robolt.players.v1': JSON.stringify({ active: 'zz', list: [{ id: 'a', name: 'A', body: { cx: 'x' }, moves: { ultra: {} } }] }) })); expect(d.active.id).toBe('a'); expect(d.active.body).toBeNull(); expect(d.active.moves).toBeNull();
  });
});
