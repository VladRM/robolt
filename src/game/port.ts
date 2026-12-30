import type { Section } from './level.ts';

export const PORT_WINDS: Section[] = [
  // The first flight crosses an empty road, so there is time to look down and learn how he lands.
  { name: 'Norii', music: 'intro', mood: 'harbor', bpm: 120, rows: `
    ... ... .o. .o. | .u. .../.o. .../.o. .../.o. | .../.o. ... ... .o. | .oP .o. Po. .o.
    hHh ... .o. .o. | .u. .../.o. .../..o .../..o | .../..o ... ... ..o | gGg ... PsP ...` },
  // Now the fan is the way through: acid, then a closed wall, pass underneath.
  { name: 'Curenții', music: 'run', mood: 'harbor', bpm: 122, checkpoint: true, rows: `
    ... .o. hHh ... | PuP hhh/.o. .../.o. .../o.. | .../o.. ... ... .o. | .o. PsP ... .o. | hHh ... PsP .o.
    u.. PbP/o.. .../.o. hhh/..o | .../..o ... ... .o. | .jP ... PsP ... | uuu .../.o. PPP/.o. .../.o. | .../.o. ... ... .o.
    gGg ... sPP o..` },
  { name: 'Înălțimi', music: 'fight', mood: 'harbor', bpm: 124, checkpoint: true, rows: `
    ... .o. hHh ..o | ..u .../..o PPP/.o. .../o.. | .../o.. ... ... .o. | PsP ... ..o PPs
    ... ..o gGg ... | .u. ggg/.o. .../o.. PPP/o.. | .../.o. ... ... .o. | PbP .b. ... hHh | .o. PsP ... .o. | .o. .o. ... ...` },
];

export const PORT_CRANES: Section[] = [
  // One container at a time, always with two lanes free.
  { name: 'Cheiul', music: 'intro', mood: 'harbor', bpm: 122, rows: `
    ... ... .o. .o. | .m. ... .o. .o. | m.. ... PbP .o. | hHh ... ..o ..o
    ..m ... hHh .o. | PsP ... .o. .o. | .m. o.. sPP o.. | .o. gGg ... .jP` },
  { name: 'Macaralele', music: 'run', mood: 'harbor', bpm: 124, checkpoint: true, rows: `
    ... .o. PsP ... | Pm. ... PPs ... | ..o hHh ... .o. | m.P ... PsP ...
    .u. .../.o. m../.o. .../o.. | .../o.. ... ... .o. | PbP ... .o. .mP | ... sPP ... .o. | gGg ... PbP ...` },
  { name: 'Dana', music: 'fight', mood: 'harbor', bpm: 126, checkpoint: true, rows: `
    ... .o. hHh ... | .m. ..o PPb ... | .o. .o. PsP ... | Pm. ... ..o PPs
    ... hHh ... .o. | ..m ... PsP ... | uuu .../.o. PPP/.o. .../.o. | .../.o. ... ... .o. | m.P ... .o. ...` },
];

export const PORT_WASPS: Section[] = [
  // The first two scouts wait at the end of an orb trail, one per flight.
  { name: 'Cercetașele', music: 'run', mood: 'harbor', bpm: 124, rows: `
    ... ... .o. .o. | .u. .../.o. .../.o. .../.b. | .../.o. ... ... .o. | PsP ... .o. .o.
    .jP ... hHh ... | .u. .../o.. .../o.. .../b.. | .../o.. ... ... .o. | hHh ... PsP ...` },
  { name: 'Viespile', music: 'fight', mood: 'storm', bpm: 126, checkpoint: true, rows: `
    ... .o. hHh ... | PuP hhh/.o. .../.o. .../.b. | .../.o. ... ... .o. | .m. ... .o. PsP
    ... ... hHh ... | .o. PbP ... .o. | PsP ... .o. ... | uuu .../.o. PPP/.b. .../.b. | .../.o. ... ... .o. | gGg ... PsP ...
    .jP ... .o. .o.` },
  { name: 'Roiul din nori', music: 'mix', mood: 'storm', bpm: 128, checkpoint: true, rows: `
    ... .o. ..o ..o | PPs ... ..o ..o | ..u .../..o .../..b .../.o. | .../.b. ... ... .o. | .jP ... sPP ...
    hHh ... .o. .o. | uuu .../.b. PPP/.o. .../o.. | .../b.. ... ... .o. | PsP ... .jP ... | .o. PsP ... .o. | .o. .o. ... ...` },
];

export const PORT_STORM: Section[] = [
  { name: 'Norii negri', music: 'run', mood: 'storm', bpm: 126, rows: `
    ... ... .o. .o. | TTT ... ... ... | PPP ... .s. ... | .mP ... .o. .o.
    hHh ... gGg .o. | .o. PsP ... .o. | .u. .../o.. P.P/b.. .../.o. | .../.b. ... ... .o. | PsP ... PbP ...` },
  // Two closed walls, two answers: the beam for the Colossus, the fans for the next one.
  { name: 'Fulgerele', music: 'fight', mood: 'storm', bpm: 128, checkpoint: true, rows: `
    ... .o. hHh ... | .jP ... PsP TTT | ... .o. .o. .o. | PBP ... hHh .o.
    uuu .../.o. PPP/.b. .../.b. | .../.o. ... ... .o. | .m. ... .o. PsP | ... ... gGg ... | .o. PsP ... .o.
    .jP ... hHh ... | .o. PsP ... ...` },
  { name: 'Barajul', music: 'mix', mood: 'storm', bpm: 130, checkpoint: true, rows: `
    ... .o. hHh ... | PPs ... ..o TTT | ... .o. .o. PPP | ... .o. .o. hHh | ... PsP ... .m.
    .o. .o. PsP ... | .u. hhh/.o. .../.b. .../..o | .../..b ... ... .o. | PsP ... .o. TTT | ... .o. .o. PBP
    ... gGg ... .o. | .o. PsP ... .o. | .jP ... hHh ... | .o. PsP ... ...` },
];

export const PORT_FINALE: Section[] = [
  { name: 'Fronturile', music: 'fight', mood: 'storm', bpm: 126, rows: `
    ... ... .o. .o. | .mP ... .s. ... | PsP ... .o. .o. | .u. .../.o. .../.b. .../.o.
    .../.o. ... ... .o. | hHh ... .b. ... | .jP ... PsP ... | gGg ... .o. .o.` },
  { name: 'Blocada', music: 'mix', mood: 'storm', bpm: 128, checkpoint: true, rows: `
    ... .o. hHh ... | TTT ... .o. .o. | PBP ... .o. .o. | .s. ... gGg ...
    uuu .../.o. PPP/.o. .../b.. | .../o.. ... ... .o. | Pm. ... ..o PPs | ... hHh ... PsP` },
  // The last scout sits three beats after takeoff, exactly where the Hornet will dive.
  { name: 'Ochiul', music: 'mix', mood: 'storm', bpm: 130, checkpoint: true, rows: `
    ... .o. .o. ... | ggg ... ... .m. | ... .o. .o. PbP | ... .o. .s. ...
    uuu .../.o. PPP/.o. .../.b. | .../.o. ... ... .o. | .o. .o. ... ...` },
  { name: 'Viespea', music: 'boss', mood: 'eye', bpm: 130, checkpoint: true, rows: `
    ... ... ... ... | ... ... ... ...` },
];
