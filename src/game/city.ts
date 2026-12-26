import type { Section } from './level.ts';

export const CITY_TUTORIAL: Section[] = [
  // The gold trail crosses a single pillar before it has to find the only open lane.
  { name: 'Pornirea', music: 'intro', mood: 'city', bpm: 116, rows: `
    ... ... .o. .o. | .o. o.. o.. oP. | o.. .o. .o. Po. | .o. ..o ..o PPo
    ..o .o. PoP .o. | o.. oPP o.. .o. | ..o PPo ..o ..o` },
  // Teach the high arc and the low trail in separate stretches.
  { name: 'Drumul', music: 'run', mood: 'city', bpm: 118, checkpoint: true, rows: `
    ... .o. .o. ... | hHh ... .o. .o. | ... ..o hhH ... | ..o .o. hHh ...
    .o. .o. ... ... | gGg ... .o. .o. | o.. ... Ggg ... | o.. .o. gGg ...` },
  { name: 'Poarta', music: 'run', mood: 'city', bpm: 120, checkpoint: true, rows: `
    ... .o. PoP .o. | o.. HPP ... o.. | .o. ..o PPG ... | ..o .o. hHh ...
    .o. o.. oPP o.. | Ggg ... .o. .o. | PoP .o. hHh ... | gGg ... .o. .o. | .o. .o. ... ...` },
];

export const CITY_ROI: Section[] = [
  // Let the first scout be optional and put the next one in the only open lane.
  { name: 'Cercetasii', music: 'run', mood: 'city', bpm: 120, rows: `
    ... ..o ..o ..o | ..b ... ..o .o. | .o. ... PbP ... | .o. .o. .o. o..
    bPP ... o.. .o. | .o. hHh ... .o. | .o. PbP ... .o. | gGg ... .o. .o.` },
  // Enemies on successive beats let one punch bowl all the way down the row.
  { name: 'Sirurile', music: 'fight', mood: 'city', bpm: 122, checkpoint: true, rows: `
    ... .o. ..o ..o | PPb ..b ..b ... | ..o .o. .o. ... | PbP .b. .b. ...
    .o. o.. HPP ... | o.. bPP b.. b.. | ... o.. .o. .o. | gGg ... .o. .o.` },
  { name: 'Roiul', music: 'mix', mood: 'siege', bpm: 124, checkpoint: true, rows: `
    ... .o. .o. ... | hbh .b. .b. ... | .o. ..o PPG ... | ..o PPb ..b ...
    ..o .o. .o. ... | gbg .b. .b. ... | .o. o.. HPP ... | o.. bPP b.. b..
    ... o.. .o. .o. | PoP .o. ... ...` },
];

export const CITY_SHIELD: Section[] = [
  // First show the shot against an empty road, then require an answer in its lane.
  { name: 'Primul foc', music: 'run', mood: 'siege', bpm: 122, rows: `
    ... ... .o. .o. | .o. .s. ... .o. | .o. .o. PsP ... | .o. .o. ... o..
    o.. sPP ... o.. | o.. .o. .o. ... | hHh ... .o. .o. | .o. PsP ... .o. | .o. ... .o. .o.` },
  { name: 'Salvele', music: 'fight', mood: 'siege', bpm: 124, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | ..o PPb ..b ..b | ... ..o .o. .o.
    PsP ... .o. .o. | .s. ... .o. ... | .o. hHh ... .o. | gGg ... o.. o.. | o.P ... .o. .o.` },
  { name: 'Scutul', music: 'mix', mood: 'siege', bpm: 126, checkpoint: true, rows: `
    ... .o. .o. ... | PsP ... .o. .o. | hHh ... .o. ..o | ..o PPs ... ..o
    ..o PPG ... ..o | .o. PbP .b. ... | .o. ..o sPo ... | ..o .o. .s. ...
    .o. PoP .o. .o. | .o. .o. ... ...` },
];

export const CITY_RAZA: Section[] = [
  // Give Bolt a fresh charge before each obstacle that needs the beam.
  { name: 'Celulele', music: 'run', mood: 'siege', bpm: 124, rows: `
    ... .o. .o. ... | TTT ... .o. .o. | PBP ... ... .o. | .o. .o. .o. ...
    hHh ... bPP o.. | TTT ... o.. .o. | ... PPP ... .o. | .o. .o. PsP ...
    .o. gGg ... .o.` },
  // Keep the Colossus and the wall within reach of one beam.
  { name: 'Colosii', music: 'fight', mood: 'siege', bpm: 126, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | TTT ... .o. .o. | PBP ... PPP ...
    .o. .o. gGg ... | .o. o.. sPP ... | o.. .o. PbP .b. | ... ..o PPs ...
    TTT ... .o. .o. | ... PPP ... PBP | ... .o. .o. .o.` },
  { name: 'Baricada', music: 'mix', mood: 'siege', bpm: 128, checkpoint: true, rows: `
    ... .o. ..o ..o | hhH ... ..o .o. | .o. PsP ... .o. | TTT ... .o. .o.
    ... PBP ... PPP | ... .o. hHh ... | .o. PbP .b. ... | .o. TTT ... .o.
    .o. PPP ... PBP | ... .o. .o. .o. | PsP ... .o. .o. | gGg ... ..o ..o
    PPb .o. ... ...` },
];

export const CITY_FINALE: Section[] = [
  { name: 'Avangarda', music: 'fight', mood: 'siege', bpm: 128, rows: `
    ... o.. o.. o.. | bPP b.. b.. ... | o.. .o. PsP ... | .o. hHh ... ..o
    ..o PPG ... ..o | TTT ... .o. .o. | ... PBP ... .o. | .o. gbg .b. ...` },
  { name: 'Asediul', music: 'mix', mood: 'siege', bpm: 130, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | hhH ... ..o PPo | ..o PPb ..b ...
    ..o .o. gGg ... | .o. TTT ... .o. | .o. PBP ... PPP | ... .o. PsP ...` },
  { name: 'Furtuna', music: 'mix', mood: 'siege', bpm: 132, checkpoint: true, rows: `
    ... .o. .o. ... | PbP ... .o. .o. | hHh ... .o. .o. | PsP ... .o. gGg
    ... ..o TTT ... | .o. .o. PBP ... | .o. .o. hHh ... | .o. PsP .o. ...` },
  { name: 'Straja', music: 'boss', mood: 'hive', bpm: 132, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ...` },
];
