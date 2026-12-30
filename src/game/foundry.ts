import type { Section } from './level.ts';

export const FOUNDRY_PRESS: Section[] = [
  // The first slab falls on an empty road, with a gold trail stepping out from under it.
  { name: 'Turnătoria', music: 'intro', mood: 'forge', bpm: 126, rows: `
    ... ... .o. .o. | .o. ... o.. o.. | on. o.. .o. .o. | hHh ... .o. .o. | PsP ... ..o ..o
    .no ... ..o .o. | PbP ... .o. .o. | gGg ... o.. o.. | sPP ... .o. .o. | no. ... .o. .o. | PbP ... .o. .o.` },
  // Now the slabs come between moves he knows, never closer than three beats to a shield.
  { name: 'Ciocanele', music: 'run', mood: 'forge', bpm: 126, checkpoint: true, rows: `
    ... .o. hHh ... | .jP ... o.. o.. | on. ... .o. PsP | ... .o. ..o ..o | PPs ... .o. .o.
    .on ... .o. PbP | ... .o. gGg ... | m.. ... .o. PbP | ... .o. .o. ... | hHh ... .o. .o.` },
  { name: 'Cuptoarele', music: 'fight', mood: 'forge', bpm: 128, checkpoint: true, rows: `
    ... .o. .o. ... | PsP ... ..o ..o | .no ... ..o PPb | ... ..o hHh ... | PbP ... o.. o..
    on. ... .o. .o. | .jP ... PsP ... | gGg ... o.. o.. | on. ... .o. PsP | ... .o. .o. ...` },
];

export const FOUNDRY_MOLDS: Section[] = [
  // Two at once on an empty road, then single slabs that walk him along the gold: left, middle, right.
  { name: 'Tiparele', music: 'intro', mood: 'forge', bpm: 126, rows: `
    ... ... .o. .o. | .o. ... ..o ..o | nno ... .o. .o. | PsP ... .o. .o. | PsP ... .o. .o.
    non ... .o. PbP | ... .o. o.. o.. | on. .o. .o. no. | ..o ..o .no ... | .o. .o. PsP ... | gGg ... .o. PbP` },
  // The quick chain drops one slab every two beats, always with two lanes open.
  { name: 'Banda', music: 'run', mood: 'forge', bpm: 128, checkpoint: true, rows: `
    ... .o. hHh ... | PPs ... .o. .o. | non ... .o. PsP | ... .o. o.. o.. | onn ... o.. sPP
    ... .o. .o. ... | .jP ... ..o ..o | .n. .o. ..n o.. | .n. ... .o. PsP | ... .o. PbP ... | PsP ... .o. .o.` },
  // The full mold: three pairs, four beats apart, and the open lane moves right, middle, left.
  { name: 'Matrițele', music: 'fight', mood: 'forge', bpm: 130, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | nno ... .o. .o. | non ... o.. o.. | onn ... o.. sPP
    ... .o. hHh ... | PsP ... .o. .o. | .jP ... .o. PsP | ... .o. ..o ..o | nno ... ..o PPs | ... ..o .o. ...` },
];

/** A tracking slab stands alone, and the gold stops as it locks: nobody knows yet where it falls. No fans here, the road runs under a roof. */
export const FOUNDRY_HUNT: Section[] = [
  // The first one hunts him on an empty road. Before the second, gold on the left lets him choose where it will fall.
  { name: 'Umbra', music: 'run', mood: 'forge', bpm: 128, rows: `
    ... ... .o. .o. | .o. .o. ... ... | ... .N. ... .o. | .o. PsP ... .o. | .o. PbP ... o..
    o.. ... ... ... | .N. ... .o. .o. | PsP ... .o. .o. | gGg ... .o. PbP | ... hHh ... .o. | PPs ... .o. .o.` },
  { name: 'Urmărirea', music: 'fight', mood: 'forge', bpm: 130, checkpoint: true, rows: `
    ... .o. hHh ... | .jP ... .o. ... | ... ... .N. ... | .o. PsP ... .o. | .m. ... o.. sPP
    ... .o. PsP ... | gGg ... .o. ... | ... .N. ... .o. | PbP ... .o. PsP | ... .o. PbP ...` },
  // Two hunts in a row: the second mark appears as the first slab lands.
  { name: 'Vânătoarea', music: 'mix', mood: 'forge', bpm: 132, checkpoint: true, rows: `
    ... .o. gGg ... | PsP ... .o. ... | ... ... .N. o.. | o.. ... ... .N. | ... .o. PsP ...
    .o. PsP ... .o. | .jP ... .o. PsP | ... .o. .o. ... | non ... .o. PsP | ... .o. PsP ... | gGg ... .o. ...` },
];

export const FOUNDRY_BLAZE: Section[] = [
  // The laser opens the first wall; the slabs keep three beats away from every landing.
  { name: 'Jarul', music: 'run', mood: 'forge', bpm: 130, rows: `
    ... ... .o. .o. | PsP ... .o. TTT | ... .o. .o. PPP | ... ..o ..o .no | ... .o. PsP ...
    .u. .../.o. P.P/.o. .../.b. | .../.b. ... ... .o. | PsP ... hHh .o. | .o. non ... .o. | PsP ... .o. PbP | ... .o. PsP ...` },
  { name: 'Focul', music: 'fight', mood: 'furnace', bpm: 132, checkpoint: true, rows: `
    ... .o. hHh ... | PbP ... PsP TTT | ... .o. .o. PBP | ... .o. ... ... | ... .N. ... .o.
    PsP ... .o. PsP | ... .o. PsP ... | m.. ... .o. PsP | ... gGg ... o.. | o.. onn ... .o. | PsP ... .o. PbP` },
  // The last flight comes back to a clear road, and the chapter's pairs close the level.
  { name: 'Vâlvătaia', music: 'mix', mood: 'furnace', bpm: 134, checkpoint: true, rows: `
    ... .o. gGg ..o | PPs ... ..o ..o | .no ... .o. PsP | ... .o. PsP ... | .u. hhh/.o. .../.b. .../..o
    .../..b ... ... .o. | PsP ... .o. PbP | ... .o. PsP ... | ... gGg ..o ..o | nno .o. .o. non | ... .o. PsP ...` },
];

export const FOUNDRY_FINALE: Section[] = [
  // The sections quote the chapter in order: a slab and a pair, then the hunt, then the chain.
  { name: 'Porțile', music: 'fight', mood: 'furnace', bpm: 128, rows: `
    ... ... .o. .o. | PsP ... ..o ..o | .no ... .o. PsP | ... .o. hHh ...
    .jP ... .o. PbP | ... .o. .o. .o. | non ... .o. PsP | ... .o. PbP ...` },
  { name: 'Nicovala', music: 'mix', mood: 'furnace', bpm: 130, checkpoint: true, rows: `
    ... .o. hHh ... | PsP ... .o. ... | ... ... .N. ... | .o. PsP ... TTT
    ... .o. .o. PPP | ... .o. PsP ... | uuu .../.o. PPP/.o. .../.b. | .../.o. ... ... .o.` },
  { name: 'Atelierul', music: 'mix', mood: 'furnace', bpm: 132, checkpoint: true, rows: `
    ... .o. hHh ... | PbP ... o.. o.. | on. .o. .o. no. | ... .o. PsP ...
    gGg ... .o. PsP | ... .o. .o. ...` },
  { name: 'Făurarul', music: 'boss', mood: 'furnace', bpm: 130, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ...` },
];
