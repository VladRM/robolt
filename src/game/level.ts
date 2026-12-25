import { BEAT_LEN, type Lane, type MusicSection } from '../contracts.ts';
import { T } from './tuning.ts';

export type Kind = 'orb' | 'battery' | 'acid' | 'maw' | 'pillar' | 'beetle' | 'spitter' | 'shot' | 'brute';
export interface Spawn { kind: Kind; lane: Lane; beat: number; y?: number }
/** Light, sky and particles of a stretch. */
export type Mood = 'city' | 'siege' | 'hive';
export interface Section { name: string; music: MusicSection; mood: Mood; bpm: number; checkpoint?: boolean; rows: string }

/**
 * One row = one beat, three characters = left / middle / right lane.
 *  .  nothing        o  two orbs            P  pillar (go around)
 *  h  acid pool (jump)  H  the same + orb arc   g  maw (slide under)  G  the same + low orbs
 *  b  beetle (punch) s  spitter whose shot ARRIVES on this beat   T  energy cell: Raza ready at once
 *  B  Colossus: only the Raza breaks it. A row with no other way out needs a TTT at most 7 beats before.
 */
const CITY: Section[] = [
  { name: 'Pornirea', music: 'intro', mood: 'city', bpm: 118, rows: `
    ... ... ... ... | .o. .o. .o. .o. | o.. o.. o.. o.. | .o. .o. ..o ..o
    ..o .P. oPo o.o | o.. P.. Po. .o. | .PP oPP o.. o.. | PoP PoP .o. ...` },
  { name: 'Drumul', music: 'run', mood: 'city', bpm: 122, checkpoint: true, rows: `
    ... ... .o. .o. | hHh ... .o. .o. | hHh ... o.. o.. | HPP ... o.. .o.
    ... gGg ... .o. | ..o gPG ..o ... | hHh ... gGg ... | Pg. ..o PHP ...
    hHh ... ..o PPG | ..o ... hhH ... ` },
  { name: 'Roiul', music: 'fight', mood: 'city', bpm: 124, checkpoint: true, rows: `
    ... ... .o. .o. | PbP ... .o. .o. | PbP ... ..o ..o | PPb ..b ..b ...
    .o. o.. PbP ... | b.P b.. bo. .o. | hbh .b. .h. ... | .o. PPb ..b ..h
    ..b ... hHh ... | gbg .b. .b. .b. | o.. o.. bhh ... | PbP ... .o. ...` },
  { name: 'Scutul', music: 'fight', mood: 'siege', bpm: 126, checkpoint: true, rows: `
    ... ... .o. .o. | PsP ... .o. .o. | .o. PsP .o. .o. | o.. o.. sPP ...
    o.. .o. PPs ... | ..o .o. .s. .s. | .o. hHh ... ... | s.s ... .s. ...` },
  { name: 'Raza', music: 'mix', mood: 'siege', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | TTT ... ... ... | ... PBP ... ... | .o. hHh ... .o. | .o. PbP ... .o. | TTT ... ... ...
    PPP ... .o. .o. | TTT ... ... ... | PBP ... .o. .o. | .o. ... ... ... ` },
  // Every kind of trouble in turn, but one at a time: about 4 beats between answers, like the queen's loop.
  { name: 'Furtuna', music: 'mix', mood: 'siege', bpm: 130, checkpoint: true, rows: `
    ... ... .o. .o. | hHh ... ... .o. | PbP ... .o. .o. | .o. gGg ... ... | .o. PsP ... .o. | .o. HPP ... ...
    o.. bPP ... .o. | .o. PbP ... ... | .o. hHh ... ..o | ..o PB. ... ..o | .o. .s. ... .o. | .o. gGg ... ...
    .o. .o. ... ... ` },
  { name: 'Regina', music: 'boss', mood: 'hive', bpm: 132, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ... ` },
];

/**
 * The queen's loop, repeated until she falls. The robot stays fast; the breathing room comes from
 * leaving about 4 beats (1.8 s) between things that need an answer.
 */
const QUEEN_LOOP: string[] = [
  `... .s. ... ... | .o. .o. PbP ... | ... .o. hHh ... | .o. ... .s. ...`,
  `... .o. gGg ... | .o. ... PsP ... | ... .o. .b. ... | .o. hHh ... ...`,
  `... .s. ... ... | TTT ... ... ... | ... PBP ... .o. | .o. ... .b. ...`,
];

/** The second level is short on purpose: a trial that proves levels can differ in scenery, light, length and ending. */
const RUINS: Section[] = [
  { name: 'Ruinele', music: 'run', mood: 'siege', bpm: 124, rows: `
    ... ... .o. .o. | .o. .P. o.o ... | hHh ... .o. .o. | gGg ... o.. o.. | PoP ... .b. ... | .o. hHh ... .o.` },
  { name: 'Cuiburi', music: 'fight', mood: 'siege', bpm: 126, checkpoint: true, rows: `
    ... ... .o. .o. | PbP ... .o. ... | .o. PsP ... .o. | .o. gGg ... .b. | ..o PPs ... .o. | .o. hHh ... ...` },
  { name: 'Poarta', music: 'mix', mood: 'hive', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | TTT ... ... ... | PBP ... .o. .o. | hHh ... .o. ... | PsP ... .o. .o. | gGg ... TTT ...
    ... ... PPP ... | .o. .o. ooo ooo | ooo ... ... ...` },
];

/** How a level ends: a fight with the queen, or simply reaching the gate at the end of the road. */
export type Finale = { kind: 'queen'; hp: number; /** Repeated until she falls. */ loop: string[] } | { kind: 'gate' };
export type ThemeId = 'city' | 'ruins';
/** Everything that makes one level. Its name is the text `level.<id>` in i18n.ts. */
export interface Level { id: string; /** Scenery, see render/themes.ts. */ theme: ThemeId; sections: Section[]; finale: Finale }

/** In playing order: finishing one, at any difficulty, opens the next. Ids are used in saved records, so never rename one. */
export const LEVELS = [
  { id: 'city', theme: 'city', sections: CITY, finale: { kind: 'queen', hp: 7, loop: QUEEN_LOOP } },
  { id: 'ruins', theme: 'ruins', sections: RUINS, finale: { kind: 'gate' } },
] as const satisfies readonly Level[];
export type LevelId = (typeof LEVELS)[number]['id'];
export const LEVEL_IDS: readonly LevelId[] = LEVELS.map(l => l.id);
export const levelById = (id: LevelId): Level => LEVELS.find(l => l.id === id)!;
/** The one after, or null for the last. */
export const nextLevel = (id: LevelId): LevelId | null => LEVEL_IDS[LEVEL_IDS.indexOf(id) + 1] ?? null;

const LANES: Lane[] = [-1, 0, 1];
export function parseRows(rows: string): string[] {
  return rows.replace(/\|/g, ' ').trim().split(/\s+/);
}
export function expand(rows: string[], startBeat: number, out: Spawn[]): void {
  rows.forEach((row, i) => {
    if (!/^[.oPhHgGbBsT]{3}$/.test(row)) throw new Error(`Bad level row "${row}" at ${i}`);
    const beat = startBeat + i;
    LANES.forEach((lane, k) => {
      const c = row[k];
      const add = (kind: Kind, b = beat, y?: number) => out.push({ kind, lane, beat: b, y });
      if (c === 'o') { add('orb', beat, 0.95); add('orb', beat + 0.5, 0.95); }
      else if (c === 'P') add('pillar');
      else if (c === 'h' || c === 'H') {
        add('acid');
        if (c === 'H') for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) add('orb', beat + o, 0.95 + T.jumpHeight * (1 - (o / 0.66) ** 2) * 0.86);
      } else if (c === 'g' || c === 'G') {
        add('maw');
        if (c === 'G') for (const o of [-0.4, 0, 0.4]) add('orb', beat + o, 0.5);
      } else if (c === 'b') add('beetle');
      else if (c === 'B') add('brute');
      else if (c === 's') add('spitter');
      else if (c === 'T') add('battery', beat, 1.1);
    });
  });
}

export interface Built {
  spawns: Spawn[]; /** Infinity when nobody waits at the end. */ bossBeat: number; /** Where the gate stands from the start; Infinity when it only appears after the boss. */ finishBeat: number; /** Where the road's story ends: the boss or the gate. Progress and scenery run up to here. */ endBeat: number; /** Beats where walls close all three lanes: the Swarm's barrier, only the laser opens it. */ closed: Set<number>;
  sections: { name: string; music: MusicSection; bpm: number; beat: number; checkpoint: boolean; mood: Mood; /** The laser has been needed by now. */ laser: boolean }[];
}
export function build({ sections, finale }: Pick<Level, 'sections' | 'finale'>): Built {
  const spawns: Spawn[] = [], meta: Built['sections'] = [];
  let beat = 0, laser = false;
  for (const s of sections) {
    const rows = parseRows(s.rows);
    if (rows.length % 4) throw new Error(`Section ${s.name} has ${rows.length} beats, not whole bars`);
    laser ||= /[TB]/.test(rows.join(''));
    meta.push({ name: s.name, music: s.music, mood: s.mood, bpm: s.bpm, beat, checkpoint: !!s.checkpoint, laser });
    expand(rows, beat, spawns);
    beat += rows.length;
  }
  spawns.sort((a, b) => a.beat - b.beat);
  const walls = spawns.filter(s => s.kind === 'pillar'), closed = new Set(walls.filter(s => walls.filter(o => o.beat === s.beat).length === 3).map(s => s.beat));
  const queen = finale.kind === 'queen', endBeat = queen ? meta.at(-1)!.beat : beat - 2; // the queen arrives with the last section
  return { spawns, closed, endBeat, bossBeat: queen ? endBeat : Infinity, finishBeat: queen ? Infinity : endBeat, sections: meta };
}
export const beatToDist = (b: number) => b * BEAT_LEN;
