import { BEAT_LEN, type Lane, type MusicSection } from '../contracts.ts';
import { T } from './tuning.ts';

export type Kind = 'orb' | 'battery' | 'acid' | 'maw' | 'pillar' | 'beetle' | 'spitter' | 'shot' | 'brute';
export interface Spawn { kind: Kind; lane: Lane; beat: number; y?: number }
export interface Section { name: string; music: MusicSection; bpm: number; checkpoint?: boolean; rows: string }

/**
 * One row = one beat, three characters = left / middle / right lane.
 *  .  nothing        o  two orbs            P  pillar (go around)
 *  h  acid pool (jump)  H  the same + orb arc   g  maw (slide under)  G  the same + low orbs
 *  b  beetle (punch) s  spitter whose shot ARRIVES on this beat   T  energy cell: Raza ready at once
 *  B  Colossus: only the Raza breaks it. A row with no other way out needs a TTT at most 7 beats before.
 */
export const DEMO: Section[] = [
  { name: 'Pornirea', music: 'intro', bpm: 118, rows: `
    ... ... ... ... | .o. .o. .o. .o. | o.. o.. o.. o.. | .o. .o. ..o ..o
    ..o .P. oPo o.o | o.. P.. Po. .o. | .PP oPP o.. o.. | PoP PoP .o. ...` },
  { name: 'Drumul', music: 'run', bpm: 122, checkpoint: true, rows: `
    ... ... .o. .o. | hHh ... .o. .o. | hHh ... o.. o.. | HPP ... o.. .o.
    ... gGg ... .o. | ..o gPG ..o ... | hHh ... gGg ... | Pg. ..o PHP ...
    hHh ... ..o PPG | ..o ... hhH ... ` },
  { name: 'Roiul', music: 'fight', bpm: 124, checkpoint: true, rows: `
    ... ... .o. .o. | PbP ... .o. .o. | PbP ... ..o ..o | PPb ..b ..b ...
    .o. o.. PbP ... | b.P b.. bo. .o. | hbh .b. .h. ... | .o. PPb ..b ..h
    ..b ... hHh ... | gbg .b. .b. .b. | o.. o.. bhh ... | PbP ... .o. ...` },
  { name: 'Scutul', music: 'fight', bpm: 126, checkpoint: true, rows: `
    ... ... .o. .o. | PsP ... .o. .o. | .o. PsP .o. .o. | o.. o.. sPP ...
    o.. .o. PPs ... | ..o .o. .s. .s. | .o. hHh ... ... | s.s ... .s. ...` },
  { name: 'Raza', music: 'mix', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | TTT ... ... ... | ... PBP ... ... | .o. hHh ... .o. | .o. PbP ... .o. | TTT ... ... ...
    PPP ... .o. .o. | TTT ... ... ... | PBP ... .o. .o. | .o. ... ... ... ` },
  // Every kind of trouble in turn, but one at a time: about 4 beats between answers, like the queen's loop.
  { name: 'Furtuna', music: 'mix', bpm: 130, checkpoint: true, rows: `
    ... ... .o. .o. | hHh ... ... .o. | PbP ... .o. .o. | .o. gGg ... ... | .o. PsP ... .o. | .o. HPP ... ...
    o.. bPP ... .o. | .o. PbP ... ... | .o. hHh ... ..o | ..o PB. ... ..o | .o. .s. ... .o. | .o. gGg ... ...
    .o. .o. ... ... ` },
  { name: 'Regina', music: 'boss', bpm: 132, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ... ` },
];

/**
 * The queen's loop, repeated until she falls. The robot stays fast; the breathing room comes from
 * leaving about 4 beats (1.8 s) between things that need an answer.
 */
export const BOSS_LOOP: string[] = [
  `... .s. ... ... | .o. .o. PbP ... | ... .o. hHh ... | .o. ... .s. ...`,
  `... .o. gGg ... | .o. ... PsP ... | ... .o. .b. ... | .o. hHh ... ...`,
  `... .s. ... ... | TTT ... ... ... | ... PBP ... .o. | .o. ... .b. ...`,
];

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
  spawns: Spawn[]; bossBeat: number; /** Beats where walls close all three lanes: the Swarm's barrier, only the laser opens it. */ closed: Set<number>;
  sections: { name: string; music: MusicSection; bpm: number; beat: number; checkpoint: boolean }[];
}
export function build(sections = DEMO): Built {
  const spawns: Spawn[] = [], meta: Built['sections'] = [];
  let beat = 0, bossBeat = Infinity;
  for (const s of sections) {
    const rows = parseRows(s.rows);
    if (rows.length % 4) throw new Error(`Section ${s.name} has ${rows.length} beats, not whole bars`);
    meta.push({ name: s.name, music: s.music, bpm: s.bpm, beat, checkpoint: !!s.checkpoint });
    expand(rows, beat, spawns);
    if (s.music === 'boss') bossBeat = beat;
    beat += rows.length;
  }
  spawns.sort((a, b) => a.beat - b.beat);
  const walls = spawns.filter(s => s.kind === 'pillar'), closed = new Set(walls.filter(s => walls.filter(o => o.beat === s.beat).length === 3).map(s => s.beat));
  return { spawns, closed, bossBeat: bossBeat === Infinity ? beat : beat - parseRows(sections.at(-1)!.rows).length, sections: meta };
}
export const beatToDist = (b: number) => b * BEAT_LEN;
