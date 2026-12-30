import type { Section } from './level.ts';

export const HIVE_PULSE: Section[] = [
  // The first wave crosses an empty road, with the gold arc of the City's first jumps.
  { name: 'Fagurele', music: 'intro', mood: 'comb', bpm: 128, rows: `
    ... ... .o. .o. | ... ... VVV ... | ... .o. .o. PbP | ... .o. .o. ... | vVv ... .o. .o. | .jP ... .o. .o.
    gGg ... o.. o.. | sPP ... o.. .o. | ... .o. vVv ... | ... .o. PbP ... | .c. ... .o. PsP` },
  // The pulse falls between moves he knows: punch, jump, shield.
  { name: 'Pulsul', music: 'run', mood: 'comb', bpm: 128, checkpoint: true, rows: `
    ... .o. .o. ... | PsP ... .o. .o. | vVv ... .o. .o. | PbP ... o.. o.. | sPP ... .o. .o. | ... vvv ... .o.
    .o. hHh ... .o. | .jP ... .o. PsP | ... .o. ... vvv | ... .o. .o. gGg | ... .o. PbP ...` },
  // Now it beats like a heart, two waves three beats apart, twice.
  { name: 'Bătăile', music: 'fight', mood: 'comb', bpm: 130, checkpoint: true, rows: `
    ... .o. hHh ... | PsP ... .o. .o. | ... vvv ... ... | vvv ... .o. .o. | PbP ... .o. PsP
    ... .o. .jP ... | gGg ... .o. .o. | vvv ... ... vVv | ... .o. .o. PsP | ... .o. PbP ...` },
];

export const HIVE_EYES: Section[] = [
  // One lane at a time. The gold waits on both sides of the first burning lane, and stays there while it burns.
  { name: 'Privirea', music: 'intro', mood: 'depths', bpm: 128, rows: `
    ... ... .o. ... | o.o o.o oro ... | .o. .o. hHh ... | .o. PbP ... .o. | sPP ... .o. .o. | r.. ... .o. PbP
    ... .o. gGg ... | ... o.o o.o oro | ... ... .jP ... | PsP ... ..o PPb | ... .o. .s. ... | ... ..c ... bPP` },
  // Two eyes at once: the free lane is the middle, the left, the right, and the gold is already there.
  { name: 'Ochii', music: 'run', mood: 'depths', bpm: 130, checkpoint: true, rows: `
    ... .o. .jP ... | .o. .o. ror ... | .o. PsP ... o.. | o.. orr ... o.. | bPP ... .o. .s. | ... .o. gGg ...
    ..o ..o rro ... | ..o PPb ... ..o | PPs ... hHh ... | PbP ... .o. gGg | ... .o. PsP ...` },
  // The gaze walks over the road: first one lane at a time, then with a single lane left open.
  { name: 'Căutarea', music: 'fight', mood: 'depths', bpm: 132, checkpoint: true, rows: `
    ... o.. bPP ... | ... .o. r.. ... | o.. oro o.. o.. | o.r ... o.. bPP | ... .o. .s. ... | ..o PPs ... ..o
    rro ... .o. .o. | .o. ror ... o.. | o.. o.. orr ... | o.. sPP ... PbP | ... ..o PPs ...` },
];

/** No fans here: the road runs under a roof, and the camera climbs with a flight. */
export const HIVE_TENTACLES: Section[] = [
  // The first tentacle sweeps an empty road; the next ones come one by one, far apart.
  { name: 'Adâncul', music: 'run', mood: 'depths', bpm: 130, rows: `
    ... ... .o. .o. | ... ... xxx ... | .o. .o. PbP ... | .o. PsP ... .o. | j.P ... .o. .o. | xxx ... .o. .o.
    PsP ... o.. o.. | bPP ... .o. PsP | ... .o. .o. xxx | ... .o. .c. ... | hHh ... .o. PsP` },
  { name: 'Tentaculele', music: 'fight', mood: 'depths', bpm: 132, checkpoint: true, rows: `
    ... .o. PsP ... | PbP ... .o. ... | xxx ... .o. .o. | Pj. ... .o. PbP | ... .o. gGg ... | .o. PsP ... .o.
    ... xxx ... ... | xxx ... ..o ..o | PPb ... ..o PPs | ... .o. hHh ... | .o. PbP ... .o.` },
  // Over the pulse, under the tentacle: the two answers take turns.
  { name: 'Strânsoarea', music: 'mix', mood: 'depths', bpm: 132, checkpoint: true, rows: `
    ... .o. .jP ... | PsP ... .o. ... | vVv ... ... xxx | ... .o. PsP ... | .o. ror ... ... | ... xxx ... .o.
    PbP ... .o. PsP | ... .o. hHh ... | ... xxx ... ... | vvv ... .o. PsP | ... .o. PbP ...` },
];

export const HIVE_HEART: Section[] = [
  // The veins bring back the fans and the laser. Three robots hang in line around the wall: freeing them all gives a heart back.
  { name: 'Vinele', music: 'run', mood: 'depths', bpm: 132, rows: `
    ... ... .o. .o. | PsP ... ..o PPb | ... .o. vvv ... | .o. PsP ... .o. | .u. .../.o. P.P/.b. .../.o. | .../b.. ... ... .o.
    PsP ... TTT .o. | .o. .c. PPP .c. | .c. ... ... xxx | ... ..o PPs ... | .o. .jP ... PsP` },
  // The Foundry's slabs work for the Hive now: one that stays, one that hunts, then the eyes and a tentacle.
  { name: 'Camerele', music: 'fight', mood: 'depths', bpm: 134, checkpoint: true, rows: `
    ... o.. j.P ... | PPs ... ... o.. | on. ... o.. sPP | ... .o. PbP ... | gGg ... .o. .o. | ... ... .N. ...
    .o. PsP ... o.. | o.. orr ... o.. | bPP ... .o. .b. | ... .o. xxx ... | ... hHh ... PsP` },
  // The heart beats: pulse and tentacle three beats apart, the second wall, then the eyes and one last flight.
  { name: 'Inima', music: 'mix', mood: 'depths', bpm: 136, checkpoint: true, rows: `
    ... .o. gGg ... | bPP ... .o. ... | vVv ... ... xxx | ... ..o PPs TTT | ... .o. .o. PBP | ... ccc ... .o.
    ... xxx ... .o. | .s. ... .o. ... | ror ... .o. PsP | ... ..o PPs ... | .u. hhh/.o. .../.b. .../.o. | .../b.. ... ... ...` },
];

export const HIVE_FINALE: Section[] = [
  // The way to the throne remembers the whole journey: the City's beetles, a hopper and a cocoon, a flight, a slab.
  { name: 'Amintirile', music: 'fight', mood: 'depths', bpm: 130, rows: `
    ... ... .o. .o. | PbP .b. .b. ... | .o. PsP ... .o. | .jP ... .c. ...
    uuu .../.o. PPP/.o. .../.b. | .../.o. ... ... .o. | PsP ... o.. o.. | on. ... ..o P.j` },
  // Then the Hive's own three: the pulse, the eyes, the tentacles.
  { name: 'Străjile', music: 'mix', mood: 'depths', bpm: 132, checkpoint: true, rows: `
    ... o.. bPP ... | PsP ... .o. ... | vvv ... .o. .o. | ... o.. orr ... | .o. PsP ... .o. | ... xxx ... .o.
    .o. PbP ... .o. | .c. ... P.j ...` },
  { name: 'Pragul tronului', music: 'mix', mood: 'depths', bpm: 134, checkpoint: true, rows: `
    ... .o. PsP ... | .o. .o. ror ... | ... .o. vvv ... | .o. gGg ... .o. | ... xxx ... .o. | PsP ... .o. PbP` },
  { name: 'Regina', music: 'boss', mood: 'throne', bpm: 132, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ...` },
];
