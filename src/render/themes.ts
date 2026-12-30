import { MathUtils } from 'three';
import type { ThemeId } from '../game/level.ts';

/** Module names dealt along a bank: while it stands, once it has fallen, and from the end of the level on. */
interface Decks { alive: string[]; lost: string[]; hive: string[] }
/** Something seen once or twice: it keeps its own space in the near row. `side` 1 = right. */
export interface Landmark { name: string; f: number; side: -1 | 1; x: number; y: number; turn: number }
/** One long thing built from equal pieces that meet end to end beside the road; `cap` closes both ends. */
export interface Run { deck: string[]; cap?: string; from: number; to: number; side: -1 | 1; x: number; y: number; step: number }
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
  gate(i: number, f: number): string | null;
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
  /** Room between buildings, 1 = as in the city. */
  air?: number;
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

/** Sky Harbor: ships are landmarks, so the near row is mostly low or slender. */
const PORT_NEAR: Decks = {
  alive: ['crane_load', 'quay', 'dock_tower', 'control_house', 'port_crane', 'quay', 'dock_tower', 'control_house'],
  lost: ['dock_tower_x', 'quay_x', 'port_crane', 'control_house_x', 'quay_x', 'dock_tower_x', 'control_house_x'],
  hive: ['dock_tower_x', 'quay_x', 'control_house_x', 'quay_x', 'control_house_x'],
};
const PORT_FAR: Decks = { alive: ['airship', 'port_crane', 'airship', 'dock_tower', 'control_house'], lost: ['airship_x', 'dock_tower_x', 'airship_x', 'control_house_x'], hive: ['airship_x', 'dock_tower_x', 'airship_x'] };
const ship = (f: number, side: -1 | 1, name = f < 0.45 ? 'whale' : 'whale_x'): Landmark => ({ name, f, side, x: 15, y: 0, turn: 0.95 });

/** The Foundry, level by level: each fifth of the chapter deals its own buildings. */
const works = (deck: string[]): Decks => ({ alive: deck, lost: deck, hive: ['stack', 'mold_rack', 'ladle', 'gas_dome'] });
const YARDS = works(['stack', 'gas_dome', 'mold_rack', 'stack', 'ladle', 'gas_dome']), MOLDS = works(['mold_rack', 'ladle', 'stack', 'mold_rack', 'gas_dome', 'ladle']), DEEP_WORKS = works(['stack', 'ladle', 'gas_dome', 'stack', 'mold_rack']),
  HEART = works(['ladle', 'stack', 'ladle', 'gas_dome']), SMITHY = works(['gas_dome', 'mold_rack', 'stack', 'mold_rack', 'ladle']), FOUNDRY_FAR = works(['stack', 'ladle', 'stack']);
/** Casting halls: from, to, side. The last ones stand beside the fight. */
const HALLS: [number, number, 1 | -1][] = [[0.105, 0.13, 1], [0.16, 0.185, -1], [0.225, 0.25, -1], [0.28, 0.315, 1], [0.345, 0.375, -1], [0.415, 0.55, 1], [0.45, 0.575, -1], [0.655, 0.68, 1], [0.735, 0.76, -1],
  [1.06, 1.08, 1], [1.13, 1.155, -1], [1.2, 1.225, 1], [1.275, 1.3, -1], [1.4, 1.425, 1]];
/** The one roofed stretch. Never over a fan: in flight the camera climbs to 10 m, and the truss hangs at 7.35 m. */
const roofed = (f: number) => f > 0.46 && f < 0.54;
/** Furnaces, on alternating sides: a few at first, crowded in the hot heart, then every now and then beside the last road. */
const FURNACES = [0.04, 0.085, 0.145, 0.205, 0.26, 0.33, 0.385, 0.405, ...Array.from({ length: 9 }, (_, i) => 0.595 + i * 0.024), 0.85, 0.91, ...Array.from({ length: 16 }, (_, i) => 0.965 + i * 0.054)];

/** The Hive, level by level: the last of the broken city, the cells, the ribs, the wells of light, and the open court before the Great Turbine. */
const comb = (deck: string[]): Decks => ({ alive: deck, lost: deck, hive: ['resin_column', 'comb_tiers', 'sac_tree', 'comb_tower', 'comb_tiers'] });
const THRESHOLD = comb(['hive_house', 'sac_tree', 'hive_turbine', 'resin_column', 'comb_tiers', 'hive_house', 'comb_tower']), CELLS = comb(['comb_tower', 'comb_tiers', 'hive_house', 'comb_tower', 'sac_tree']), RIBS = comb(['resin_column', 'comb_tower', 'sac_tree', 'comb_tiers', 'hive_turbine']),
  WELLS = comb(['comb_tiers', 'sac_tree', 'comb_tower', 'resin_column']), COURT = comb(['comb_tiers', 'resin_column', 'hive_turbine', 'comb_tower', 'sac_tree']);
/** Long walls of cells: from, to, side. Both banks in the second level; the last ones stand beside the fight. */
const COMBS: [number, number, 1 | -1][] = [[0.115, 0.14, -1], [0.165, 0.185, 1], [0.21, 0.255, 1], [0.225, 0.27, -1], [0.285, 0.325, 1], [0.30, 0.345, -1], [0.355, 0.39, 1], [0.415, 0.45, -1], [0.455, 0.545, 1], [0.455, 0.478, -1], [0.522, 0.545, -1], [0.565, 0.59, 1], [0.83, 0.85, 1],
  [1.10, 1.125, 1], [1.17, 1.195, -1], [1.27, 1.295, 1], [1.4, 1.425, -1]];
/** The one covered stretch, in the third level. Never over a fan: in flight the camera climbs to 10 m, and the ribs close at 7.6 m. */
const ribbed = (f: number) => f > 0.46 && f < 0.54;
/** Wells of light: a rare find at first, then on both sides all through the fourth level. */
const WELL_AT = [0.055, 0.195, 0.405, ...Array.from({ length: 24 }, (_, i) => 0.606 + i * 0.0078), 0.88, 0.94, ...Array.from({ length: 14 }, (_, i) => 0.99 + i * 0.062)];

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
   * Moonlit ruins deepen across the chapter. The aqueduct lines the third stage,
   * the canopy covers the fourth, and the final stage opens back up for the Weaver.
   */
  ruins: {
    road: { slab: 'road_slab_r', other: 'road_slab_r2', edge: 'road_edge_r' },
    marks: i => i % 12 === 0 ? ['beacon'] : [],
    near: f => f < 0.3 ? OPEN : f < 0.8 ? DENSE : DEEP,
    far: f => f < 0.8 ? RUINS_FAR : LAIR_FAR,
    skyline: ['ruin_skyline_a', 'ruin_skyline_b'], spire: null,
    gate: () => 'silk_arch',
    bossGate: { every: 13, name: () => null }, // nothing over the road there: she hangs above it and must stay in plain sight
    lost: f => 0.12 + 0.88 * smoothstep(f, 0.1, 0.8),
    growth: { name: 'silk_edge', most: 0.8, flip: true },
    landmarks: [
      { name: 'giant', f: 0.13, side: -1, x: 12.4, y: -0.2, turn: 0 }, { name: 'giant_hand', f: 0.47, side: -1, x: 11.5, y: -0.6, turn: 0.35 },
      { name: 'giant', f: 0.88, side: -1, x: 12.4, y: -0.2, turn: 0.12 }, { name: 'giant_hand', f: 1.12, side: 1, x: 11.5, y: -0.6, turn: 0.35 },
      { name: 'giant', f: 1.75, side: -1, x: 12.4, y: -0.2, turn: 0 },
    ],
    runs: [
      { deck: WALL, from: 0.41, to: 0.6, side: 1, x: 13.5, y: -0.4, step: 14 },
      { deck: WALL, from: 1.2, to: 1.45, side: -1, x: 13.5, y: -0.4, step: 14 }, { deck: WALL, from: 1.9, to: 2.3, side: 1, x: 13.5, y: -0.4, step: 14 },
    ],
    roof: { name: 'silk_canopy', at: f => f > 0.607 && f < 0.79 },
    drapes: { name: 'silk_span', chance: f => f > 0.607 && f < 0.79 ? 0 : 0.15 + 0.7 * smoothstep(f, 0.2, 0.8) },
  },
  /** Sky Harbor: open sky and moored ships (to 0.45), then the Swarm takes them one by one. */
  port: {
    road: { slab: 'road_slab_p', other: 'road_slab_p2', edge: 'road_edge_p' },
    marks: () => [],
    near: () => PORT_NEAR,
    far: () => PORT_FAR,
    skyline: ['port_skyline', 'isles'], spire: null,
    gate: () => 'port_arch',
    bossGate: { every: 13, name: () => null }, // he flies there and the Hornet hangs above the road
    lost: (f, side) => smoothstep(f, side > 0 ? 0.42 : 0.5, side > 0 ? 0.85 : 0.97),
    growth: { name: 'port_creep', most: 0.45, flip: true },
    // A moored ship about every 28 beats, on alternating sides, through the chapter and past its end.
    landmarks: Array.from({ length: 28 }, (_, i) => ship(0.015 + i * 0.054, i % 2 ? -1 : 1)),
    air: 1.5,
  },
  /** The Foundry: from the open gate and the yards (level 1) through the moulds (2) and the halls (3) to the hot heart (4), and out over the lake to the Smith (5). */
  foundry: {
    road: { slab: 'road_slab_f', other: 'road_slab_f2', edge: 'road_edge_f' },
    marks: i => { const k = ((i % 8) + 8) % 8; return k === 0 ? ['brazier'] : k === 4 ? ['gauge_post'] : []; },
    near: f => f < 0.2 ? YARDS : f < 0.4 ? MOLDS : f < 0.6 ? DEEP_WORKS : f < 0.8 ? HEART : SMITHY,
    far: f => roofed(f) ? works(['']) : FOUNDRY_FAR, // nobody sees it from under the roof
    skyline: ['foundry_skyline', 'foundry_skyline'], spire: null,
    gate: (_, f) => roofed(f - 0.01) || roofed(f + 0.01) ? null : 'press_gate',
    bossGate: { every: 13, name: () => null }, // he hangs there
    lost: f => smoothstep(f, 0.3, 0.75),
    growth: { name: 'creep', most: 0.4, flip: false },
    landmarks: [{ name: 'press_gate', f: 0.022, side: 1, x: 0, y: 0, turn: 0 }, ...FURNACES.map((f, i): Landmark => ({ name: f < 0.45 ? 'furnace' : 'furnace_x', f, side: i % 2 ? 1 : -1, x: 15.5, y: 0, turn: 0.75 }))],
    runs: HALLS.map(([from, to, side]) => ({ deck: ['forge_hall'], cap: 'forge_cap', from, to, side, x: 13.6, y: 0, step: 14 })),
    roof: { name: 'forge_roof', at: roofed },
    air: 1.2,
  },
  /** The Hive: the comb where the Swarm keeps the light it stole, with the captured Great Turbine at its heart. */
  hive: {
    road: { slab: 'road_slab_h', other: 'road_slab_h2', edge: 'road_edge_h' },
    marks: i => { const k = ((i % 8) + 8) % 8; return k === 0 ? ['cell_lamp'] : k === 4 ? ['taken_post'] : []; },
    near: f => f < 0.2 ? THRESHOLD : f < 0.4 ? CELLS : f < 0.6 ? RIBS : f < 0.8 ? WELLS : COURT,
    far: f => ribbed(f) ? comb(['']) : f < 0.2 ? comb(['hive_turbine', 'great_rib_lo', 'comb_tower', 'hive_house']) : f < 0.6 ? comb(['comb_tower', 'great_rib_lo', 'comb_bridge_lo', 'resin_column']) : comb(['great_rib_lo', 'comb_tower', 'comb_bridge_lo']), // nobody sees it from inside the ribs
    skyline: ['hive_skyline', 'hive_skyline'], spire: null,
    gate: (_, f) => ribbed(f - 0.01) || ribbed(f + 0.01) ? null : 'rib_gate',
    bossGate: { every: 13, name: () => null }, // the Queen is there
    lost: f => 0.35 + 0.65 * smoothstep(f, 0, 0.5),
    growth: { name: 'hive_creep', most: 0.42, flip: false },
    landmarks: [{ name: 'rib_gate', f: 0.022, side: 1, x: 0, y: 0, turn: 0 }, ...WELL_AT.map((f, i): Landmark => ({ name: 'light_well', f, side: i % 2 ? 1 : -1, x: 13, y: -0.4, turn: 0.35 }))],
    runs: COMBS.map(([from, to, side]) => ({ deck: ['comb_wall'], cap: 'comb_cap', from, to, side, x: 13.2, y: 0, step: 14 })),
    roof: { name: 'rib_roof', at: ribbed },
    air: 1.15,
  },
};
