import type { Phase } from './level.ts';

/**
 * The Smith, guardian of the Foundry. He hangs over the road on his press deck: hot ingots go back into his belly,
 * and every blow of the hammer drops a slab on a lane. After each slab he has to work the hammer loose, so about four beats
 * later comes the answer: an ingot to send back, or a beetle to knock into him.
 * Orbs lie in the lanes a fixed slab leaves open, never on the way under it. A tracking one (N) stands alone in its row: nobody knows yet where it falls.
 */
export const SMITH: Phase[] = [
  // One thing at a time: send an ingot back, step out from under a slab.
  { hp: 5, loop: [
    `... .s. ... ... | o.o ono ... ... | ... .s. ... ... | .o. noo ... ...`,
    `... .s. ... ... | o.o ono ... ... | ... .s. ... ... | .o. oon ... ...`] },
  // Two slabs at once, and the first that follows him; between them the low jumps and slides he knows.
  { hp: 9, loop: [
    `... .s. ... ... | .o. non ... ... | ... .b. ... ... | .o. hHh ... ...`,
    `... .s. ... ... | ... ... .N. ... | ... ... .s. ... | .o. ... gGg ...`,
    `... TTT ... ... | .o. PPP ... ... | ..o ... nno ... | ... ... .b. ...`] },
  // The hammer also comes down flat: a shock wave to jump, then the slab that follows.
  { hp: 10, loop: [
    `... .s. ... ... | .o. vVv ... ... | ... ... .N. ... | ... ... .s. ...`,
    `... .b. ... ... | .o. non ... ... | .o. .o. vVv ... | ... ... .s. ...`,
    `... TTT ... ... | .o. PPP ... ... | ... ... .N. ... | ... ... .b. ...`] },
  // His furnace door hangs open: one laser into the fire ends it.
  { hp: 1, beam: true, loop: [`... ... TTT ... | ... ... ... ... | o.o ono ... ... | ... ... ... ...`] },
];
