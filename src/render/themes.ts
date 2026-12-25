import { MathUtils } from 'three';
import type { ThemeId } from '../game/level.ts';

/** Module names dealt along a bank: while it stands, once it has fallen, and from the end of the level on. */
interface Decks { alive: string[]; lost: string[]; hive: string[] }
export interface Theme {
  /** The buildings you run past, dealt in order, so neighbours in a deck should differ. */
  near: Decks;
  /** Second row, picked at random. */
  far: Decks;
  /** Distant blocks, taken in turn; hive spires replace them once the bank is mostly lost. */
  skyline: [string, string];
  /** What stands over the road where section `i` begins, `f` of the way through the level. */
  gate(i: number, f: number): string;
  /** 0..1: how lost a bank is (side 1 = right), `f` of the way through the level. */
  lost(f: number, side: number): number;
  /** Creep on the road edge of a fully lost bank, 0..1. */
  creep: number;
}
const { smoothstep } = MathUtils;

export const THEMES: Record<ThemeId, Theme> = {
  /** A living city that falls as you run: the right bank first, the left holds out until the hive. */
  city: {
    near: {
      alive: ['house', 'turbine_tower', 'dome_lab', 'house', 'crane', 'turbine_tower', 'spire'],
      lost: ['house_x', 'turbine_tower_x', 'dome_lab_x', 'ruin', 'house_x', 'turbine_tower_x', 'hive_spire'],
      hive: ['hive_spire', 'ruin', 'turbine_tower_x', 'hive_spire', 'house_x'],
    },
    far: { alive: ['turbine_tower', 'spire', 'dome_lab', 'turbine_tower'], lost: ['hive_spire', 'turbine_tower_x', 'dome_lab_x'], hive: ['hive_spire', 'turbine_tower_x', 'hive_spire'] },
    skyline: ['skyline_b', 'skyline_a'],
    gate: (i, f) => i % 2 === 0 && f < 0.75 ? 'city_gate' : 'arch',
    lost: (f, side) => side > 0 ? smoothstep(f, 0.32, 0.6) : smoothstep(f, 0.66, 0.97),
    creep: 0.4,
  },
  /** Already the Swarm's: nests among wrecks. A few buildings still hold out, mostly on the left and early on. */
  ruins: {
    near: {
      alive: ['turbine_tower', 'house', 'spire', 'house'],
      lost: ['hive_spire', 'house_x', 'eggs', 'ruin', 'turbine_tower_x', 'hive_spire', 'dome_lab_x', 'eggs', 'turbine_tower_x'],
      hive: ['hive_spire', 'eggs', 'ruin', 'hive_spire', 'turbine_tower_x'],
    },
    far: { alive: ['turbine_tower_x', 'spire'], lost: ['hive_spire', 'turbine_tower_x', 'hive_spire', 'dome_lab_x'], hive: ['hive_spire'] },
    skyline: ['skyline_b', 'skyline_a'],
    gate: i => i % 2 ? 'hive_arch' : 'arch',
    lost: (f, side) => side > 0 ? 0.88 : 0.66 + 0.24 * smoothstep(f, 0.25, 0.6),
    creep: 0.85,
  },
};
