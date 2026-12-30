/**
 * Who is playing. Each player keeps their own body calibration, their own way of doing the two-handed moves and their
 * own difficulty, with a best score for each. Everything lives in this browser's localStorage: a few numbers per player, never a picture.
 */
import { DIFFICULTIES, type Difficulty } from './game/difficulty.ts';
import { LEVEL_IDS, type LevelId } from './game/level.ts';
import type { Calibration, Moves } from './input/body/gestures.ts';

export type Best = Record<LevelId, Record<Difficulty, number>>;
export interface Player {
  id: string; name: string; /** Index into COLORS. */ color: number; difficulty: Difficulty; level: LevelId; /** One record per level and difficulty: they are not comparable. */ best: Best;
  /** Standing position and size from the last calibration. */ body: Calibration | null;
  /** How this player pushes and crosses their arms; null until they have shown it. */ moves: Moves | null;
}
export const COLORS = ['#22E3DC', '#FFC52E', '#FF6B5E', '#A77BFF', '#7ED957', '#FF8FD0'] as const;
export const MAX_PLAYERS = 6, MAX_NAME = 12;
const STORE = 'robolt.players.v1', OLD_BEST = 'robolt.best', OLD_BODY = 'robolt.body.v1';
interface Data { active: string; list: Player[] }

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const all = (o: unknown, keys: string[]): boolean => !!o && typeof o === 'object' && keys.every(k => num((o as Record<string, unknown>)[k]));
const okBody = (c: unknown): Calibration | null => all(c, ['cx', 'ys', 'yh', 'u']) && (c as Calibration).u > 0.05 ? c as Calibration : null;
const okMoves = (m: unknown): Moves | null => { const q = m as Moves | null, k = ['rise', 'gap', 'level', 'y']; return q && all(q.ultra, k) && all(q.shield, k) ? q : null; };
/** Older saves: a single number was a hard record (the only speed there was), then came one per difficulty, all in the first level. */
const okBest = (b: unknown): Best => {
  const o = (num(b) ? { hard: b } : b ?? {}) as Record<string, unknown>, old = DIFFICULTIES.some(d => d in o);
  const one = (r: unknown) => { const q = (r ?? {}) as Record<string, unknown>, g = (d: Difficulty) => num(q[d]) ? q[d] : 0; return { easy: g('easy'), normal: g('normal'), hard: g('hard') }; };
  return Object.fromEntries(LEVEL_IDS.map(l => [l, one(old ? (l === 'city' ? o : null) : o[l])])) as Best;
};
const anyWin = (p: Pick<Player, 'best'>, l: LevelId) => DIFFICULTIES.some(d => p.best[l][d] > 0);
/** A clear opens the next level. Prior saves with a later clear also retain access to earlier levels. */
export function unlocked(p: Pick<Player, 'best'>, l: LevelId): boolean {
  const index = LEVEL_IDS.indexOf(l);
  return index === 0 || (index > 0 && LEVEL_IDS.slice(index - 1).some(id => anyWin(p, id)));
}
/** The record for the level and difficulty this player has chosen. */
export const record = (p: Player) => p.best[p.level][p.difficulty];
const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const id = () => Math.random().toString(36).slice(2, 10);

function parse(raw: string | null): Data | null {
  try {
    const d = JSON.parse(raw ?? 'null') as Data | null; if (!d || !Array.isArray(d.list)) return null;
    const list = d.list.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string').slice(0, MAX_PLAYERS)
      .map(p => {
        const best = okBest(p.best);
        let level = LEVEL_IDS[0];
        if (LEVEL_IDS.includes(p.level) && unlocked({ best }, p.level)) level = p.level;
        // The Ruins and the Port were single maps once. Whoever had just reached one starts its chapter at the entrance.
        else if (p.level === 'ruins' && unlocked({ best }, 'ruins-hops')) level = 'ruins-hops';
        else if (p.level === 'port' && unlocked({ best }, 'port-winds')) level = 'port-winds';
        return {
          id: p.id, name: cleanName(p.name) || 'Player', color: num(p.color) ? Math.abs(Math.floor(p.color)) % COLORS.length : 0,
          difficulty: DIFFICULTIES.includes(p.difficulty) ? p.difficulty : 'normal', level, best, body: okBody(p.body), moves: okMoves(p.moves),
        };
      });
    return list.length ? { list, active: list.some(p => p.id === d.active) ? d.active : list[0].id } : null;
  } catch { return null; }
}
export class Players {
  private d: Data; private subs = new Set<() => void>();
  constructor(private store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null, firstName = 'Player 1') {
    const get = (k: string) => { try { return store?.getItem(k) ?? null; } catch { return null; } };
    const known = parse(get(STORE));
    if (known) { this.d = known; return; }
    // Scores and calibration from before there were players go to the first one.
    let body: Calibration | null = null; try { body = okBody(JSON.parse(get(OLD_BODY) ?? 'null')); } catch { /* damaged: start fresh */ }
    const p: Player = { id: id(), name: firstName, color: 0, difficulty: 'normal', level: LEVEL_IDS[0], best: okBest(Number(get(OLD_BEST)) || 0), body, moves: null };
    this.d = { active: p.id, list: [p] };
  }
  get list(): readonly Player[] { return this.d.list; }
  get active(): Player { return this.d.list.find(p => p.id === this.d.active)!; }
  get full() { return this.d.list.length >= MAX_PLAYERS; }
  onChange(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  select(pid: string) { if (pid !== this.d.active && this.d.list.some(p => p.id === pid)) { this.d.active = pid; this.commit(); } }
  /** Adds a player and makes them active. Null when the name is empty or the list is full. */
  add(name: string): Player | null {
    const n = cleanName(name); if (!n || this.full) return null;
    const used = this.d.list.map(p => p.color), color = COLORS.findIndex((_, i) => !used.includes(i));
    const p: Player = { id: id(), name: n, color: Math.max(0, color), difficulty: this.active.difficulty, level: LEVEL_IDS[0], best: okBest(0), body: null, moves: null };
    this.d.list.push(p); this.d.active = p.id; this.commit(); return p;
  }
  rename(pid: string, name: string) { const n = cleanName(name), p = this.d.list.find(q => q.id === pid); if (n && p && p.name !== n) { p.name = n; this.commit(); } }
  /** The last player cannot be removed. */
  remove(pid: string) { if (this.d.list.length < 2 || !this.d.list.some(p => p.id === pid)) return; this.d.list = this.d.list.filter(p => p.id !== pid); if (this.d.active === pid) this.d.active = this.d.list[0].id; this.commit(); }
  /** Forget how this player stands and moves, so the camera learns it again. */
  forgetBody(pid: string) { this.update(pid, { body: null, moves: null }); }
  update(pid: string, patch: Partial<Pick<Player, 'best' | 'difficulty' | 'level' | 'body' | 'moves'>>) { const p = this.d.list.find(q => q.id === pid); if (p) { Object.assign(p, patch); this.commit(); } }
  private commit() { try { this.store?.setItem(STORE, JSON.stringify(this.d)); } catch { /* private mode: kept until the page closes */ } for (const f of this.subs) f(); }
}
const local = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export const players = new Players(local());
