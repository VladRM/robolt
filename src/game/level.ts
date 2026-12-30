import { BEAT_LEN, type Lane, type MusicSection, type Song } from '../contracts.ts';
import { T } from './tuning.ts';
import { CITY_TUTORIAL, CITY_ROI, CITY_SHIELD, CITY_RAZA, CITY_FINALE } from './city.ts';
import { RUINS_HOPS, RUINS_COCOONS, RUINS_AQUEDUCT, RUINS_SILK, RUINS_FINALE } from './ruins.ts';
import { SMITH } from './smith.ts';
import { PORT_WINDS, PORT_CRANES, PORT_WASPS, PORT_STORM, PORT_FINALE } from './port.ts';
import { FOUNDRY_BLAZE, FOUNDRY_FINALE, FOUNDRY_HUNT, FOUNDRY_MOLDS, FOUNDRY_PRESS } from './foundry.ts';
import { HIVE_EYES, HIVE_FINALE, HIVE_HEART, HIVE_PULSE, HIVE_TENTACLES } from './hive.ts';

export type Kind = 'orb' | 'battery' | 'acid' | 'maw' | 'pillar' | 'beetle' | 'spitter' | 'shot' | 'brute' | 'hopper' | 'cocoon' | 'lunge' | 'lift' | 'cargo' | 'wasp' | 'wave' | 'sweep' | 'ray' | 'press';
export interface Spawn { kind: Kind; lane: Lane; beat: number; y?: number; /** Hopper, cargo: the lane it waits in. */ from?: Lane; /** Up where the hero flies: nothing to him while he runs below. */ air?: boolean; /** Lunge, press: follows the hero's lane until the last moment, a press until T.pressLock beats before. */ seek?: boolean; /** A maw held by the Weaver before her sweep. */ claws?: boolean }
/** Light, sky and particles of a stretch. */
export type Mood = 'city' | 'siege' | 'hive' | 'moon' | 'silk' | 'lair' | 'harbor' | 'storm' | 'eye' | 'forge' | 'furnace' | 'comb' | 'depths' | 'throne';
export interface Section { name: string; music: MusicSection; mood: Mood; bpm: number; checkpoint?: boolean; rows: string }

/**
 * One row = one beat, three characters = left / middle / right lane.
 *  .  nothing        o  two orbs            P  pillar (go around)
 *  h  acid pool (jump)  H  the same + orb arc   g  maw (slide under)  G  the same + low orbs, K adds Weaver claws
 *  b  beetle (punch) s  spitter whose shot ARRIVES on this beat   T  energy cell: Raza ready at once
 *  j  hopper: waits in the next lane and leaps into this one about 2 beats before it arrives (then punch or stomp)
 *  c  cocoon with a robot inside: punch to free it; harmless if you miss it
 *  n  a press: a slab drops on this lane on the beat and lies there for a moment (be elsewhere); N follows the hero's lane, then locks
 *     T.pressLock beats before it falls. At most two lanes in a row, and N always alone: the other lanes are the way out.
 *  u  fan: throws the hero up, he flies for T.flyBeats beats over everything on the road
 *  m  cargo on a crane: hangs in the next lane and slides into this one well before it arrives (go around)
 * The blows of a boss, which the Hive also deals on its own road:
 *  v  shock wave over all lanes, vvv (jump), V includes the teaching arc   x  she sweeps the whole road, xxx (slide)
 *  r  her ray burns down this lane for T.rayTime beats (leave the lane)
 * Only in boss loops:
 *  w  the boss dives down this lane herself (punch her, or get out of the way); W in the air follows the hero's lane
 * After a slash, what is up in the air on the same beat: o orbs, b wasp (punch), w the boss herself (boss loop only).
 * Air rows go 1 to 4 beats after a fan, with no orbs on the road below them; keep the road clear 5 and 6 beats after it.
 *  B  Colossus: only the Raza breaks it. A row with no other way out needs a TTT at most 7 beats before.
 */
/**
 * Boss fights: each phase repeats its loop until its share of health is gone; then the boss rages and the next begins.
 * Finale intensity grows between districts. The robot stays fast; the breathing room comes from leaving about
 * 3 to 4 beats between things that need an answer.
 */
export interface Phase { hp: number; loop: string[]; /** Only a punch counts: the last blow. */ punch?: boolean; /** Only the laser counts. */ beam?: boolean }
/** First reflect her shots, then read the low crest like the City's acid jumps. */
const GUARD: Phase[] = [
  { hp: 3, loop: [
    `... .s. ... ... | .o. .o. PbP ... | ... .o. hHh ... | .o. ... .s. ...`,
    `... .o. gGg ... | .o. ... PsP ... | ... TTT ... ... | ... PBP ... .o.`] },
  { hp: 5, loop: [
    `... .s. ... ... | ... vVv ... ... | .o. PsP ... ... | .o. gGg ... ...`,
    `... TTT ... ... | ... PBP ... ... | .o. PsP ... ... | .o. vvv ... ...`] },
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

/**
 * The Queen, the end of the story, and the sum of everyone before her. Each phase opens with a clean road and one clear demand.
 * A tracking slab stands alone, as in the Smith's fight, and every dive comes three beats after a fan.
 */
export const QUEEN: Phase[] = [
  // The road: her shots and the pulse, then the Guard's Colossus and the Weaver's claws.
  { hp: 6, loop: [
    `... .s. ... ... | .o. vVv ... .o. | ... PbP ... ... | .o. vvv ... ...`,
    `... TTT ... ... | .o. PBP ... .o. | .o. .b. ... ... | .o. gKg ... ...`] },
  // The sky: her eyes drive him to the fans. She dives, sends a wasp to be knocked back into her, then follows his lane like the Hornet.
  { hp: 10, loop: [
    `... ... r.r ... | ... .s. ... .o. | .o. .u. .../.o. .../.o. | .../.w. .../.o. ... ...`,
    `... .rr ... ... | ... vvv ... .o. | uuu .../.o. .../o.. .../b.. | .../o.. ... ... ...`,
    `... .s. ... ... | o.o oro ... ... | uuu .../.o. .../.o. .../.W. | .../.o. ... ... ...`] },
  // Everything: pulse, eyes, a flight and tentacles, the laser, and the Smith's slab that hunts him.
  // The laser's cooldown is in seconds, so it lands on other beats at every speed: this order and health keep Easy from needing more passes.
  { hp: 11, loop: [
    `... vvv ... ... | rr. ... ... .o. | .u. .../.o. .../.o. .../.W. | .../.o. ... ... ...`,
    `... .s. ... ... | r.r ... ... ... | xxx ... ... .s. | ... ... .o. ...`,
    `... TTT ... ... | .o. PPP ... ... | ... ... .N. ... | ... ... .b. ...`] },
  // Her three attacks one last time, each with room around it, then the flight and the last punch.
  // Twenty beats, not twenty-four: on Easy the laser would be ready again at every dive, and it can only waste that one.
  { hp: 1, punch: true, loop: [
    `... ... vvv ... | ... ... r.r ... | ... ... xxx ... | ... ... uuu .../.o. | .../.o. .../.W. .../.o. ...`] },
];

export { SMITH };
export type BossKind = 'guard' | 'queen' | 'weaver' | 'hornet' | 'smith';
/** How a level ends: a fight with a boss, or simply reaching the gate at the end of the road. */
export type Finale = { kind: BossKind; phases: Phase[] } | { kind: 'gate' };
export type ThemeId = 'city' | 'ruins' | 'port' | 'foundry' | 'hive';
/** Everything that makes one level. Its name is the text `level.<id>` in i18n.ts. */
export interface Level { id: string; /** Scenery, see render/themes.ts. */ theme: ThemeId; song: Song; sections: Section[]; finale: Finale; laser?: false }

/** In playing order: finishing one, at any difficulty, opens the next. Ids are used in saved records, so never rename one. */
export const LEVELS = [
  { id: 'city-tutorial', theme: 'city', song: 'city', sections: CITY_TUTORIAL, finale: { kind: 'gate' }, laser: false },
  { id: 'city-roi', theme: 'city', song: 'city', sections: CITY_ROI, finale: { kind: 'gate' }, laser: false },
  { id: 'city-shield', theme: 'city', song: 'city', sections: CITY_SHIELD, finale: { kind: 'gate' }, laser: false },
  { id: 'city-raza', theme: 'city', song: 'city', sections: CITY_RAZA, finale: { kind: 'gate' } },
  { id: 'city', theme: 'city', song: 'city', sections: CITY_FINALE, finale: { kind: 'guard', phases: GUARD } },
  { id: 'ruins-hops', theme: 'ruins', song: 'ruins', sections: RUINS_HOPS, finale: { kind: 'gate' } },
  { id: 'ruins-cocoons', theme: 'ruins', song: 'ruins', sections: RUINS_COCOONS, finale: { kind: 'gate' } },
  { id: 'ruins-aqueduct', theme: 'ruins', song: 'ruins', sections: RUINS_AQUEDUCT, finale: { kind: 'gate' } },
  { id: 'ruins-silk', theme: 'ruins', song: 'ruins', sections: RUINS_SILK, finale: { kind: 'gate' } },
  { id: 'ruins', theme: 'ruins', song: 'ruins', sections: RUINS_FINALE, finale: { kind: 'weaver', phases: WEAVER } },
  { id: 'port-winds', theme: 'port', song: 'port', sections: PORT_WINDS, finale: { kind: 'gate' } },
  { id: 'port-cranes', theme: 'port', song: 'port', sections: PORT_CRANES, finale: { kind: 'gate' } },
  { id: 'port-wasps', theme: 'port', song: 'port', sections: PORT_WASPS, finale: { kind: 'gate' } },
  { id: 'port-storm', theme: 'port', song: 'port', sections: PORT_STORM, finale: { kind: 'gate' } },
  { id: 'port', theme: 'port', song: 'port', sections: PORT_FINALE, finale: { kind: 'hornet', phases: HORNET } },
  { id: 'foundry-press', theme: 'foundry', song: 'foundry', sections: FOUNDRY_PRESS, finale: { kind: 'gate' } },
  { id: 'foundry-molds', theme: 'foundry', song: 'foundry', sections: FOUNDRY_MOLDS, finale: { kind: 'gate' } },
  { id: 'foundry-hunt', theme: 'foundry', song: 'foundry', sections: FOUNDRY_HUNT, finale: { kind: 'gate' } },
  { id: 'foundry-blaze', theme: 'foundry', song: 'foundry', sections: FOUNDRY_BLAZE, finale: { kind: 'gate' } },
  { id: 'foundry', theme: 'foundry', song: 'foundry', sections: FOUNDRY_FINALE, finale: { kind: 'smith', phases: SMITH } },
  { id: 'hive-pulse', theme: 'hive', song: 'hive', sections: HIVE_PULSE, finale: { kind: 'gate' } },
  { id: 'hive-eyes', theme: 'hive', song: 'hive', sections: HIVE_EYES, finale: { kind: 'gate' } },
  { id: 'hive-tentacles', theme: 'hive', song: 'hive', sections: HIVE_TENTACLES, finale: { kind: 'gate' } },
  { id: 'hive-heart', theme: 'hive', song: 'hive', sections: HIVE_HEART, finale: { kind: 'gate' } },
  { id: 'hive', theme: 'hive', song: 'hive', sections: HIVE_FINALE, finale: { kind: 'queen', phases: QUEEN } },
] as const satisfies readonly Level[];
export type LevelId = (typeof LEVELS)[number]['id'];
export const LEVEL_IDS: readonly LevelId[] = LEVELS.map(l => l.id);
const CHAPTERS = {
  city: LEVELS.filter(l => l.theme === 'city').map(l => l.id),
  ruins: LEVELS.filter(l => l.theme === 'ruins').map(l => l.id),
  port: LEVELS.filter(l => l.theme === 'port').map(l => l.id),
  foundry: LEVELS.filter(l => l.theme === 'foundry').map(l => l.id),
  hive: LEVELS.filter(l => l.theme === 'hive').map(l => l.id),
};
/** The chapters, in the order they are played. */
export const CHAPTER_IDS = Object.keys(CHAPTERS) as (keyof typeof CHAPTERS)[];
export const chapterLevelIds = (theme: ThemeId): readonly LevelId[] => CHAPTERS[theme];
/** Position within a chapter, starting at one. */
export function chapterPosition(id: LevelId): { theme: ThemeId; number: number; total: number } {
  const { theme } = levelById(id);
  const ids = chapterLevelIds(theme);
  return { theme, number: ids.indexOf(id) + 1, total: ids.length };
}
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
    if (!/^[.oPhHgGbBsTjcwumvVxKrnN]{3}(\/[.obwW]{3})?$/.test(row)) throw new Error(`Bad level row "${row}" at ${i}`);
    if (/^([nN]{3}|(?=.*N).*[nN].*[nN])/.test(row)) throw new Error(`No way out of the presses in row "${row}" at ${i}`);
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
      else if (c === 'n') add('press');
      else if (c === 'N') out.push({ kind: 'press', lane, beat, seek: true });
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
