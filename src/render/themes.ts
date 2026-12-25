import { MathUtils } from 'three';
import type { ThemeId } from '../game/level.ts';

/** Module names dealt along a bank: while it stands, once it has fallen, and from the end of the level on. */
interface Decks { alive: string[]; lost: string[]; hive: string[] }
/** Something seen once or twice: it keeps its own space in the near row. `side` 1 = right. */
export interface Landmark { name: string; f: number; side: -1 | 1; x: number; y: number; turn: number }
/** One long thing built from equal pieces that meet end to end beside the road. */
export interface Run { deck: string[]; from: number; to: number; side: -1 | 1; x: number; y: number; step: number }
/**
 * Scenery of a level. `f` is how far through the level a place is: 0 = start, 1 = the boss or the gate, above 1 = the
 * road that goes on during the boss fight (up to 260 beats). `side` 1 = right.
 */
export interface Theme {
  /** Two looks of the road plate and the parapet. */
  road: { slab: string; other: string; edge: string };
  /** What stands on the parapet at beat `i`, on a bank that is `l` lost. */
  marks(i: number, l: number): string[];
  /** The buildings you run past, dealt in order, so neighbours in a deck should differ. */
  near(f: number, side: number): Decks;
  /** Second row, picked at random. */
  far(f: number): Decks;
  /** Distant blocks, taken in turn; `spire` replaces them once the bank is mostly lost. */
  skyline: [string, string]; spire: string | null;
  /** What stands over the road where section `i` begins, `f` of the way through the level. */
  gate(i: number, f: number): string;
  /** Over the road during a boss fight, `n` counts them, `every` so many beats. */
  bossGate: { every: number; name(n: number): string | null };
  /** 0..1: how lost a bank is, `f` of the way through the level. */
  lost(f: number, side: number): number;
  /** What grows on the parapet, and how much of it on a fully lost bank, 0..1. `flip`: the left bank gets it turned round, not mirrored. */
  growth: { name: string; most: number; flip: boolean };
  landmarks?: Landmark[]; runs?: Run[];
  /** Roof over the road, one piece per beat. */
  roof?: { name: string; at(f: number): boolean };
  /** Sheets hung along the banks between the rows: chance per 24 m. */
  drapes?: { name: string; chance(f: number): number };
}
const { smoothstep } = MathUtils;

const CITY_NEAR: Decks = {
  alive: ['house', 'turbine_tower', 'dome_lab', 'house', 'crane', 'turbine_tower', 'spire'],
  lost: ['house_x', 'turbine_tower_x', 'dome_lab_x', 'ruin', 'house_x', 'turbine_tower_x', 'hive_spire'],
  hive: ['hive_spire', 'ruin', 'turbine_tower_x', 'hive_spire', 'house_x'],
};
const CITY_FAR: Decks = { alive: ['turbine_tower', 'spire', 'dome_lab', 'turbine_tower'], lost: ['hive_spire', 'turbine_tower_x', 'dome_lab_x'], hive: ['hive_spire', 'turbine_tower_x', 'hive_spire'] };

/** The Ruins, stretch by stretch. */
const only = (deck: string[]): Decks => ({ alive: deck, lost: deck, hive: LAIR });
const LAIR = ['silk_spire', 'leaning_tower', 'dome_husk', 'silk_spire', 'turbine_husk'];
const OPEN = only(['leaning_tower', 'rubble_a', 'turbine_husk', 'dome_husk', 'rubble_b']), DENSE = only(['turbine_husk', 'leaning_tower', 'rubble_b', 'dome_husk', 'silk_spire']), DEEP = only(LAIR);
const RUINS_FAR = only(['leaning_tower', 'turbine_husk', 'dome_husk']), LAIR_FAR = only(['silk_spire', 'leaning_tower', 'silk_spire', 'turbine_husk']);
const WALL = ['aqueduct', 'aqueduct', 'aqueduct_x'];

export const THEMES: Record<ThemeId, Theme> = {
  /** A living city that falls as you run: the right bank first, the left holds out until the hive. */
  city: {
    road: { slab: 'road_slab', other: 'road_slab_b', edge: 'road_edge' },
    marks: (i, l) => { const k = ((i % 8) + 8) % 8; return k === 2 ? l < 0.7 ? ['gearpost'] : [] : k === 6 ? ['bollard'] : k % 4 === 0 ? ['beacon'] : []; },
    near: () => CITY_NEAR,
    far: () => CITY_FAR,
    skyline: ['skyline_b', 'skyline_a'], spire: 'hive_spire',
    gate: (i, f) => i % 2 === 0 && f < 0.75 ? 'city_gate' : 'arch',
    lost: (f, side) => side > 0 ? smoothstep(f, 0.32, 0.6) : smoothstep(f, 0.66, 0.97),
    bossGate: { every: 9, name: () => 'hive_arch' },
    growth: { name: 'creep', most: 0.4, flip: false },
  },
  /**
   * The Weaver's nest, deeper and deeper: open moonlit ruins (to 0.25), an aqueduct alongside (to 0.55), a road roofed
   * with silk (to 0.74), then her lair, where everything is wrapped, and which goes on past the end.
   */
  ruins: {
    road: { slab: 'road_slab_r', other: 'road_slab_r2', edge: 'road_edge_r' },
    marks: i => i % 12 === 0 ? ['beacon'] : [],
    near: f => f < 0.25 ? OPEN : f < 0.6 ? DENSE : DEEP,
    far: f => f < 0.6 ? RUINS_FAR : LAIR_FAR,
    skyline: ['ruin_skyline_a', 'ruin_skyline_b'], spire: null,
    gate: () => 'silk_arch',
    bossGate: { every: 13, name: () => null }, // nothing over the road there: she hangs above it and must stay in plain sight
    lost: f => 0.12 + 0.88 * smoothstep(f, 0.1, 0.8),
    growth: { name: 'silk_edge', most: 0.8, flip: true },
    landmarks: [
      { name: 'giant', f: 0.13, side: -1, x: 12.4, y: -0.2, turn: 0 }, { name: 'giant_hand', f: 0.4, side: -1, x: 11.5, y: -0.6, turn: 0.35 },
      { name: 'giant', f: 0.8, side: -1, x: 12.4, y: -0.2, turn: 0.12 }, { name: 'giant_hand', f: 1.12, side: 1, x: 11.5, y: -0.6, turn: 0.35 },
      { name: 'giant', f: 1.75, side: -1, x: 12.4, y: -0.2, turn: 0 },
    ],
    runs: [
      { deck: WALL, from: 0.26, to: 0.57, side: 1, x: 13.5, y: -0.4, step: 14 },
      { deck: WALL, from: 1.2, to: 1.45, side: -1, x: 13.5, y: -0.4, step: 14 }, { deck: WALL, from: 1.9, to: 2.3, side: 1, x: 13.5, y: -0.4, step: 14 },
    ],
    roof: { name: 'silk_canopy', at: f => f > 0.57 && f < 0.73 },
    drapes: { name: 'silk_span', chance: f => f > 0.57 && f < 0.73 ? 0 : 0.15 + 0.7 * smoothstep(f, 0.2, 0.8) },
  },
};
