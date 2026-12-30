import type { Section } from './level.ts';

export const RUINS_HOPS: Section[] = [
  // The gold trail makes the first hopper easy to watch, with an open lane on either side.
  { name: 'Luna', music: 'intro', mood: 'moon', bpm: 120, rows: `
    ... ... .o. .o. | .o. .o. .o. ... | .j. ... .o. .o. | .oP .o. Po. .o.
    hHh ... .o. .o. | .j. ... o.. o.. | j.. ... .o. .o. | gGg ... ..o ..o` },
  { name: 'Sărituri', music: 'run', mood: 'moon', bpm: 122, checkpoint: true, rows: `
    ... .o. .o. ... | .jP ... .o. .o. | PoP .o. PsP ... | .o. .o. hHh ...
    .o. ..o ..o ... | Pj. ... .o. .o. | gGg ... o.. o.. | bPP ... o.. .o. | .o. .o. ... ...` },
  { name: 'Pragul', music: 'fight', mood: 'moon', bpm: 124, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | ..j ... ..o .o. | hHh ... .o. .o.
    .jP ... .o. o.. | Ggg ... o.. .o. | .o. PbP .b. ... | .o. .o. PsP ... | .o. .o. ... ...` },
];

export const RUINS_COCOONS: Section[] = [
  // Three reachable captives before the next checkpoint make the heart reward possible here.
  { name: 'Coconi', music: 'intro', mood: 'silk', bpm: 122, rows: `
    ... ... .o. .o. | .c. ... .o. .o. | c.o ... o.. o.. | hHh ... .o. .o.
    .o. PcP ... .o. | .o. PsP ... .o. | o.. c.P ... o.. | gGg ... .o. .o.` },
  // The side pods leave the orb line open. The next clear stretch lets Bolt rejoin it.
  { name: 'Captivii', music: 'fight', mood: 'silk', bpm: 124, checkpoint: true, rows: `
    ... .o. .o. ... | .jP ... .o. .o. | .oc ... ..o ..o | PPs ... ..o .o.
    hHh ... .o. .o. | cPP ... o.. o.. | j.P ... o.. .o. | .o. gGg ... .o. | PsP PoP PcP ...` },
  { name: 'Drumul de mătase', music: 'mix', mood: 'silk', bpm: 126, checkpoint: true, rows: `
    ... .o. ..o ..o | PcP ... .o. .o. | PsP ... .o. .o. | Pj. ... .o. .o.
    hHh ... ... .o. | .bc ... .o. .o. | PsP ... .o. .o. | gGg ... ... sPP
    cPo ... ..o PPs | ... ..c ... .o. | .o. .o. ... ...
    o.. .o. PsP ... | .o. .o. ... ...` },
];

export const RUINS_AQUEDUCT: Section[] = [
  { name: 'Apeductul', music: 'run', mood: 'silk', bpm: 124, rows: `
    ... .o. .o. ... | PsP ... .o. .o. | .jP ... .o. ..o | cPs ... ..o PPo
    ..o hhH ... .o. | PbP .b. ... .o. | gGg ... .o. o.. | oPP ... c.. o.. | sPP ... o.. .o.` },
  // The safe lane changes sides between the volley and the hopper.
  { name: 'Arcadele', music: 'fight', mood: 'silk', bpm: 126, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o PPo | .o. Pj. ... .o. | PsP ... .o. ...
    hHh ... .o. o.. | oPP ... o.. GPP | ... o.. .o. .o. | .jP ... .o. ...
    PsP ... .o. .c. | .o. .o. ... ...` },
  { name: 'Canalul', music: 'mix', mood: 'silk', bpm: 128, checkpoint: true, rows: `
    ... .o. .o. ... | gGg ... ..o ..o | PPs ... ..o PPo | ..j ... ..o .o.
    PsP ... .o. .o. | hHh ... o.. o.. | sPP ... o.. oPP | j.. ... o.. .o.
    .o. hHh ... .o. | .o. .c. ... ...` },
];

export const RUINS_SILK: Section[] = [
  // The opening volley leads to a full charge. The three pods beyond the first seal can share the beam.
  { name: 'Mătasea', music: 'run', mood: 'silk', bpm: 126, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | TTT ... ... ... | PPP ... ccc ... | .o. .jP ... .o.
    .o. hHh ... .o. | PsP ... .o. .o. | gGg ... .o. TTT | ... .o. .o. PBP | ... .c. ... .o.` },
  { name: 'Sigiliile', music: 'fight', mood: 'silk', bpm: 128, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | TTT ... .o. .o. | PBP ... PPP ...
    .o. PcP ... .o. | hHh ... PsP .o. | .jP ... .o. .o. | PsP ... .o. ...
    gGg ... o.. .o. | sPP ... c.. o..` },
  { name: 'Barajul', music: 'mix', mood: 'lair', bpm: 130, checkpoint: true, rows: `
    ... .o. .o. ... | PsP ... .o. .o. | hHh ... ..o ..o | PPs ... ..o TTT
    ... .o. .o. PPP | ... ccc ... .o. | Pj. ... .o. .o. | gGg ... o.. o..
    sPP ... o.. TTT | ... .o. .o. PBP | ... .o. .o. ...
    ... o.. sPP ... | hHh ... ..o PPs | ... ..o .o. ...` },
];

export const RUINS_FINALE: Section[] = [
  { name: 'Rămășițele', music: 'fight', mood: 'silk', bpm: 128, rows: `
    ... o.. o.. o.. | j.P ... o.. .o. | PsP ... .o. .o. | hHh ... ..o ..o
    PPs ... ..o ..o | gGg ... .o. .o. | PcP ... .o. .o. | PPs ... ..o ..o` },
  { name: 'Țesătura', music: 'mix', mood: 'silk', bpm: 130, checkpoint: true, rows: `
    ... .o. .o. ... | TTT ... .o. .o. | PBP ... PPP ... | .o. .jP ... .o.
    .o. hHh ... .o. | PsP ... .o. .o. | .o. .c. ... ... | o.. sPP ... o..` },
  // The Weaver's suspended forelegs show the same downward cue as her sweep in the fight.
  { name: 'Cuibul', music: 'mix', mood: 'silk', bpm: 132, checkpoint: true, rows: `
    ... .o. .o. ... | Pj. ... .o. .o. | hHh ... .o. .o. | PcP ... .o. .o.
    PsP ... .o. .o. | ..o PPs ... ..o | o.. sPP ... o.. | gKg ... .o. .o. | .o. .o. ... ...` },
  { name: 'Țesătoarea', music: 'boss', mood: 'lair', bpm: 132, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ...` },
];
