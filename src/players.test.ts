import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS, Players, record, unlocked, type Best } from './players.ts';
const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const cal = { cx: 0.6, ys: 0.7, yh: 0.4, u: 0.15 }, pose = { rise: 0, gap: 0.2, level: 0.05, y: -0.4 };
const best = (city: Partial<Best['city']>, ruins: Partial<Best['ruins']> = {}): Best => { const z = { easy: 0, normal: 0, hard: 0 }; return { city: { ...z, ...city }, ruins: { ...z, ...ruins }, port: { ...z } }; };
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
    expect(p.best).toEqual(best({ easy: 5, normal: 70 })); expect(p.level).toBe('city'); expect(record(p)).toBe(70); expect(unlocked(p, 'ruins')).toBe(true);
  });
  it('opens a level when the one before is finished, and remembers the choice', () => {
    const s = mem(), a = new Players(s), id = a.active.id; expect(unlocked(a.active, 'city')).toBe(true); expect(unlocked(a.active, 'ruins')).toBe(false);
    a.update(id, { best: best({ easy: 1 }), level: 'ruins' }); expect(unlocked(a.active, 'ruins')).toBe(true); expect(new Players(s).active.level).toBe('ruins'); expect(record(a.active)).toBe(0);
    const locked = JSON.stringify({ active: 'a', list: [{ id: 'a', name: 'A', level: 'ruins' }] }); expect(new Players(mem({ 'robolt.players.v1': locked })).active.level).toBe('city');
  });
  it('survives damaged data, empty names, a full list and removing the last player', () => {
    for (const bad of ['{', '{"list":[]}', '{"list":[null]}']) expect(new Players(mem({ 'robolt.players.v1': bad })).list.length).toBe(1);
    const p = new Players(mem()); expect(p.add('  ')).toBeNull(); while (!p.full) p.add('x'); expect(p.list.length).toBe(MAX_PLAYERS); expect(p.add('y')).toBeNull();
    expect(new Set(p.list.map(q => q.color)).size).toBe(MAX_PLAYERS); for (const q of [...p.list]) p.remove(q.id); expect(p.list.length).toBe(1); expect(p.active).toBeTruthy();
    const d = new Players(mem({ 'robolt.players.v1': JSON.stringify({ active: 'zz', list: [{ id: 'a', name: 'A', body: { cx: 'x' }, moves: { ultra: {} } }] }) })); expect(d.active.id).toBe('a'); expect(d.active.body).toBeNull(); expect(d.active.moves).toBeNull();
  });
});
