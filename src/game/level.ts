import { BEAT_LEN, type Lane, type MusicSection, type Song } from '../contracts.ts';
import { T } from './tuning.ts';

export type Kind = 'orb' | 'battery' | 'acid' | 'maw' | 'pillar' | 'beetle' | 'spitter' | 'shot' | 'brute' | 'hopper' | 'cocoon' | 'lunge' | 'lift' | 'cargo' | 'wasp' | 'wave' | 'sweep' | 'ray';
export interface Spawn { kind: Kind; lane: Lane; beat: number; y?: number; /** Hopper, cargo: the lane it waits in. */ from?: Lane; /** Up where the hero flies: nothing to him while he runs below. */ air?: boolean; /** Lunge: follows the hero's lane until the last moment. */ seek?: boolean; /** A maw held by the Weaver before her sweep. */ claws?: boolean }
/** Light, sky and particles of a stretch. */
export type Mood = 'city' | 'siege' | 'hive' | 'moon' | 'silk' | 'lair' | 'harbor' | 'storm' | 'eye';
export interface Section { name: string; music: MusicSection; mood: Mood; bpm: number; checkpoint?: boolean; rows: string }

/**
 * One row = one beat, three characters = left / middle / right lane.
 *  .  nothing        o  two orbs            P  pillar (go around)
 *  h  acid pool (jump)  H  the same + orb arc   g  maw (slide under)  G  the same + low orbs, K adds Weaver claws
 *  b  beetle (punch) s  spitter whose shot ARRIVES on this beat   T  energy cell: Raza ready at once
 *  j  hopper: waits in the next lane and leaps into this one about 2 beats before it arrives (then punch or stomp)
 *  c  cocoon with a robot inside: punch to free it; harmless if you miss it
 * Only in boss loops:
 *  w  the boss dives down this lane herself (punch her, or get out of the way); W in the air follows the hero's lane
 *  v  shock wave over all lanes, vvv (jump), V includes the teaching arc   x  she sweeps the whole road, xxx (slide)
 *  r  her ray burns down this lane for T.rayTime beats (leave the lane)
 *  u  fan: throws the hero up, he flies for T.flyBeats beats over everything on the road
 *  m  cargo on a crane: hangs in the next lane and slides into this one well before it arrives (go around)
 * After a slash, what is up in the air on the same beat: o orbs, b wasp (punch), w the boss herself (boss loop only).
 * Air rows go 1 to 4 beats after a fan, with no orbs on the road below them; keep the road clear 5 and 6 beats after it.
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
  // Every kind of trouble in turn, but one at a time: about 4 beats between answers, like the Guard's loop.
  { name: 'Furtuna', music: 'mix', mood: 'siege', bpm: 130, checkpoint: true, rows: `
    ... ... .o. .o. | hHh ... ... .o. | PbP ... .o. .o. | .o. gGg ... ... | .o. PsP ... .o. | .o. HPP ... ...
    o.. bPP ... .o. | .o. PbP ... ... | .o. hHh ... ..o | ..o PB. ... ..o | .o. .s. ... .o. | .o. gGg ... ...
    .o. .o. ... ... ` },
  { name: 'Straja', music: 'boss', mood: 'hive', bpm: 132, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ... ` },
];

/**
 * Boss fights: each phase repeats its loop until its share of health is gone; then the boss rages and the next begins.
 * Every level ends bigger than the one before. The robot stays fast; the breathing room comes from leaving about
 * 3 to 4 beats between things that need an answer.
 */
export interface Phase { hp: number; loop: string[]; /** Only a punch counts: the last blow. */ punch?: boolean }
/** First reflect her shots, then read the low crest like the City's acid jumps. */
const GUARD: Phase[] = [
  { hp: 3, loop: [
    `... .s. ... ... | .o. .o. PbP ... | ... .o. hHh ... | .o. ... .s. ...`,
    `... .o. gGg ... | .o. ... PsP ... | ... TTT ... ... | ... PBP ... .o.`] },
  { hp: 5, loop: [
    `... .s. ... ... | ... vVv ... ... | .o. PsP ... ... | .o. gGg ... ...`,
    `... TTT ... ... | ... PBP ... ... | .o. PsP ... ... | .o. vvv ... ...`] },
];

/** The Weaver's nest. New here: hoppers that change lanes, robots to free from cocoons, and a boss who comes down to fight. */
const RUINS: Section[] = [
  { name: 'Luna', music: 'intro', mood: 'moon', bpm: 120, rows: `
    ... ... .o. .o. | .o. .o. ..o ..o | .oP .o. Po. .o. | hHh ... .o. .o. | gGg ... o.. o.. | oP. ... .Po ..o` },
  { name: 'Sărituri', music: 'run', mood: 'moon', bpm: 122, checkpoint: true, rows: `
    ... ... .o. .o. | .j. ... .o. .o. | .j. ... o.. o.. | j.. ... .o. .o. | hHh ... ... .o. | .jP ... ..o ... | gGg ... ..o ...
    Pj. ... .o. ... ` },
  { name: 'Coconi', music: 'fight', mood: 'silk', bpm: 124, checkpoint: true, rows: `
    ... ... .o. .o. | .c. ... .o. .o. | c.P ... ... .o. | .o. .c. ... hHh | ... .o. .bc ... | .o. .o. cPP ...
    o.. .j. ... .o. | PcP ... .o. ... | gGg ... ..c ... ` },
  { name: 'Apeductul', music: 'fight', mood: 'silk', bpm: 126, checkpoint: true, rows: `
    ... ... .o. .o. | PsP ... ... .o. | .o. .jP ... ... | cPs ... ... .o. | .o. hHh ... .b. | .b. .b. ... ...
    .c. ... PPs ... | ... ..o Pj. ... | .o. .o. gGg ... | c.. ... .o. ... ` },
  { name: 'Mătasea', music: 'mix', mood: 'silk', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | TTT ... ... ... | PPP ... ccc ... | .o. .j. ... .o. | .o. hHh ... ... | .c. ... .o. TTT
    ... ... PBP ... | .o. .o. PsP ... | ... c.. ... ... ` },
  { name: 'Cuibul', music: 'mix', mood: 'silk', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | .jP ... ... .o. | .o. PcP ... ... | gKg ... ... .o. | .s. ... ... .j. | ... ... hHh ...
    ..c ... .o. .bP | ... ... PsP ... | .o. .c. ... ... | .o. .o. ... ... ` },
  { name: 'Țesătoarea', music: 'boss', mood: 'lair', bpm: 128, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ... ` },
];
/** The Weaver mostly fights in person: she swoops, which a punch turns against her, and once angry sweeps the road with her legs. */
const WEAVER: Phase[] = [
  { hp: 6, loop: [
    `... .s. ... ... | .o. ... .w. ... | ... ... .o. hHh | ... ... .c. ...`,
    `... .jP ... ... | .o. ... PsP ... | ... .o. w.. ... | ... ... gGg ...`] },
  { hp: 10, loop: [
    `... .s. ... ... | .o. xxx ... ... | .o. ... .w. ... | ... ... .c. ...`,
    `... TTT ... ... | ... PPP ... .o. | .o. ... xxx ... | ... .j. ... ...`,
    `... ..w ... ... | .o. .o. hHh ... | ... xxx ... .o. | .o. PsP ... ...`] },
];

/** The sky harbour. New here: fans that make him fly, cargo that changes lanes, and the Hornet, who has to be fought in the air as well. */
const PORT: Section[] = [
  { name: 'Norii', music: 'intro', mood: 'harbor', bpm: 120, rows: `
    ... ... .o. .o. | .u. .../.o. .../.o. .../o.. | .../o.. ... ... .o. | .oP .o. Po. .o. | hHh ... .o. .o. | .u. .../.o. .../..o .../..o
    .../.o. ... ... .o. ` },
  { name: 'Curenții', music: 'run', mood: 'harbor', bpm: 122, checkpoint: true, rows: `
    ... ... .o. .o. | PuP hhh/.o. .../.o. b.b/o.. | .../o.. ... ... .o. | gGg ... o.. o.. | u.. PbP/o.. .../.o. hhh/..o | .../..o ... ... .o.
    uuu .../.o. PPP/.o. .../..o | .../..o ... ... ... ` },
  { name: 'Macaralele', music: 'fight', mood: 'harbor', bpm: 124, checkpoint: true, rows: `
    ... ... .o. .o. | .m. ... .o. .o. | m.. ... .o. .o. | Pm. ... ..o ..o | hHh ... ... .o. | m.P ... ... .o. | .u. .../.o. m../.o. .../o..
    .../o.. ... ... .o. | PbP ... .o. .mP | ... ... ggg ... | .m. ... ..b ... | .o. .o. ... ... ` },
  { name: 'Viespile', music: 'fight', mood: 'storm', bpm: 126, checkpoint: true, rows: `
    ... ... .o. .o. | .u. .../.o. .../.b. .../.o. | .../.o. ... ... .o. | PsP ... .o. .o. | .u. hhh/.o. .../o.. .../b.. | .../o.. ... ... .o.
    .m. ... .o. .s. | ... ... hHh ... | .o. PbP ... .o. | uuu .../.o. PPP/.b. .../.b. | .../.o. ... ... ... ` },
  { name: 'Fulgerele', music: 'mix', mood: 'storm', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | TTT ... ... ... | PPP ... .o. .o. | .mP ... ... .o. | hHh ... ... .o. | .o. .j. ... .o. | .u. .../o.. P.P/b.. .../o..
    .../.o. ... ... .o. | PsP ... .o. TTT | ... ... PBP ... | .o. .o. ... ... ` },
  { name: 'Ochiul', music: 'mix', mood: 'storm', bpm: 128, checkpoint: true, rows: `
    ... ... .o. .o. | ggg ... ... .m. | ... .o. .o. PbP | ... .o. .s. ... | .o. .u. .../.o. b.b/.b. | hhh/..o .../..o ... ... | .o. Pm. ... ...
    hHh ... .o. .s. | ... ... uuu .../.o. | PPP/.o. .../.b. .../.o. ... | ... .o. .o. ... ` },
  { name: 'Viespea', music: 'boss', mood: 'eye', bpm: 130, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ... ` },
];
/** Follow the orb trail to intercept her, then punch through her tracking dive. */
const HORNET: Phase[] = [
  { hp: 5, loop: [
    `... .s. ... ... | .o. .m. ... ... | .o. uuu .../.o. .../.o. | .../.w. .../.o. ... ...`,
    `... PsP ... ... | .o. hHh ... ... | uuu .../.o. .../o.. .../w.. | .../o.. ... ... ...`] },
  { hp: 7, loop: [
    `... .s. ... ... | .o. uuu .../.o. .../.o. | .../.w. .../.o. ... ... | .m. ... ... ...`,
    `... TTT ... ... | ... PPP ... ... | uuu .../.o. .../..o .../..w | .../..o ... ... ...`] },
  { hp: 8, loop: [
    `... .s. ... ... | .m. ... ... ... | uuu .../.o. .../.o. .../.W. | .../.o. ... ... ...`,
    `... Pm. ... ... | hHh ... ... ... | uuu .../.o. .../.o. .../.W. | .../.o. ... ... ...`] },
];

/** The Queen, the end of the story: the road, then the sky, then everything at once, and one last punch. */
export const QUEEN: Phase[] = [
  { hp: 5, loop: [
    `... .s. ... ... | .o. vvv ... .o. | ... PsP ... ... | .o. vvv ... ...`,
    `... TTT ... ... | ... PBP ... .o. | .o. .s. ... .o. | ... vvv ... ...`] },
  { hp: 7, loop: [
    `... r.r ... ... | ... .s. ... .o. | .o. .u. .../.o. .../.o. | .../.w. .../.o. ... ...`,
    `... .rr ... ... | ... vvv ... .o. | uuu .../.o. .../o.. .../w.. | .../o.. ... ... ...`] },
  { hp: 7, loop: [
    `... xxx ... ... | r.r ... ... ... | .s. ... ... vvv | ... ... TTT ...`,
    `... PPP ... ... | rr. ... ... .o. | ... .u. .../.o. .../.o. | .../.w. ... ... ...`] },
  { hp: 1, punch: true, loop: [`... ... ... uuu | .../.o. .../.o. .../.W. .../.o. | ... ... ... ...`] },
];

export type BossKind = 'guard' | 'queen' | 'weaver' | 'hornet';
/** How a level ends: a fight with a boss, or simply reaching the gate at the end of the road. */
export type Finale = { kind: BossKind; phases: Phase[] } | { kind: 'gate' };
export type ThemeId = 'city' | 'ruins' | 'port';
/** Everything that makes one level. Its name is the text `level.<id>` in i18n.ts. */
export interface Level { id: string; /** Scenery, see render/themes.ts. */ theme: ThemeId; song: Song; sections: Section[]; finale: Finale }

/** In playing order: finishing one, at any difficulty, opens the next. Ids are used in saved records, so never rename one. */
export const LEVELS = [
  { id: 'city', theme: 'city', song: 'city', sections: CITY, finale: { kind: 'guard', phases: GUARD } },
  { id: 'ruins', theme: 'ruins', song: 'ruins', sections: RUINS, finale: { kind: 'weaver', phases: WEAVER } },
  { id: 'port', theme: 'port', song: 'port', sections: PORT, finale: { kind: 'hornet', phases: HORNET } },
] as const satisfies readonly Level[];
export type LevelId = (typeof LEVELS)[number]['id'];
export const LEVEL_IDS: readonly LevelId[] = LEVELS.map(l => l.id);
export const levelById = (id: LevelId): Level => LEVELS.find(l => l.id === id)!;
/** The one after, or null for the last. */
export const nextLevel = (id: LevelId): LevelId | null => LEVEL_IDS[LEVEL_IDS.indexOf(id) + 1] ?? null;

const LANES: Lane[] = [-1, 0, 1];
/** How high the hero is `u` beats after a fan threw him up. */
export const flyY = (u: number) => { const s = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }; return T.flyHeight * s(u / T.flyRise) * s((T.flyBeats - u) / T.flyFall); };
export function parseRows(rows: string): string[] {
  return rows.replace(/\|/g, ' ').trim().split(/\s+/);
}
export function expand(rows: string[], startBeat: number, out: Spawn[]): void {
  rows.forEach((row, i) => {
    if (!/^[.oPhHgGbBsTjcwumvVxKr]{3}(\/[.obwW]{3})?$/.test(row)) throw new Error(`Bad level row "${row}" at ${i}`);
    const beat = startBeat + i;
    LANES.forEach((lane, k) => {
      const c = row[k];
      const add = (kind: Kind, b = beat, y?: number) => out.push({ kind, lane, beat: b, y });
      if (c === 'o') { add('orb', beat, 0.95); add('orb', beat + 0.5, 0.95); }
      else if (c === 'P') add('pillar');
      else if ('hHvV'.includes(c)) {
        add(c === 'v' || c === 'V' ? 'wave' : 'acid');
        if (c === 'H' || c === 'V') for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) add('orb', beat + o, 0.95 + T.jumpHeight * (1 - (o / 0.66) ** 2) * 0.86);
      } else if ('gGK'.includes(c)) {
        out.push({ kind: 'maw', lane, beat, claws: c === 'K' });
        if (c !== 'g') for (const o of [-0.4, 0, 0.4]) add('orb', beat + o, 0.5);
      } else if (c === 'b') add('beetle');
      else if (c === 'B') add('brute');
      else if (c === 's') add('spitter');
      else if (c === 'j') { // waits in an empty lane next to its target; bound for the middle, it changes sides from beat to beat
        const sides = ([0, 2] as const).filter(q => row[q] === '.'), side = sides[beat % sides.length] ?? 0;
        out.push({ kind: 'hopper', lane, beat, from: lane ? 0 : LANES[side] });
      }
      else if (c === 'm') { const sides = ([0, 2] as const).filter(q => row[q] === '.'), side = sides[beat % sides.length] ?? 0; out.push({ kind: 'cargo', lane, beat, from: lane ? 0 : LANES[side] }); }
      else if (c === 'u') { add('lift'); for (const o of [0.15, 0.35, 0.55]) out.push({ kind: 'orb', lane, beat: beat + o, y: 0.95 + flyY(o), air: true }); }
      else if (c === 'c') add('cocoon', beat, 1.2);
      else if (c === 'w') add('lunge');
      else if (c === 'x') add('sweep');
      else if (c === 'r') add('ray');
      else if (c === 'T') add('battery', beat, 1.1);
      const a = row[k + 4], up = (kind: Kind, b: number, y: number) => out.push({ kind, lane, beat: b, y, air: true });
      if (a === 'o') { up('orb', beat, T.flyHeight + 0.95); up('orb', beat + 0.5, T.flyHeight + 0.95); }
      else if (a === 'b') up('wasp', beat, T.flyHeight);
      else if (a === 'w') up('lunge', beat, T.flyHeight);
      else if (a === 'W') out.push({ kind: 'lunge', lane, beat, y: T.flyHeight, air: true, seek: true });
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
    laser ||= /[TB]/.test(rows.map(r => r.slice(0, 3)).join(''));
    meta.push({ name: s.name, music: s.music, mood: s.mood, bpm: s.bpm, beat, checkpoint: !!s.checkpoint, laser });
    expand(rows, beat, spawns);
    beat += rows.length;
  }
  spawns.sort((a, b) => a.beat - b.beat);
  const walls = spawns.filter(s => s.kind === 'pillar'), closed = new Set(walls.filter(s => walls.filter(o => o.beat === s.beat).length === 3).map(s => s.beat));
  const boss = finale.kind !== 'gate', endBeat = boss ? meta.at(-1)!.beat : beat - 2; // a boss arrives with the last section
  return { spawns, closed, endBeat, bossBeat: boss ? endBeat : Infinity, finishBeat: boss ? Infinity : endBeat, sections: meta };
}
export const beatToDist = (b: number) => b * BEAT_LEN;
