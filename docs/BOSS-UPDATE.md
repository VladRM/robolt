# The first three districts

The Queen remains on the City skyline. Bolt breaks the Guard's hold on the turbines, frees the Weaver's captives and lifts the Hornet's blockade. Clearing the harbour storm leaves the story open for the next districts.

## Encounters

**City · Straja** has 3 + 5 HP. Her blunt brow, closed shell and braced claws echo the Queen. The first phase rewards reflecting shots and bowling beetles into her. In phase two a shoulder cracks, both claws rise and a low wave crosses the road. Follow the gold jump arc used for acid. A familiar overhead maw, battery and Colossus follow. There is no required finishing move.

**Ruins · The Weaver** has 6 + 10 HP. She owns the first close-range boss punch and leg sweep. The last overhead maw in Cuibul hangs between a pair of silk-suspended forelegs. Its downward arrows reappear during the fight. Rescuing robots remains optional.

**Port · Viespea** has 5 + 7 + 8 HP. Her final small scout in Ochiul appears three beats after takeoff, matching the first boss intercept. The fan lifts Bolt across all lanes. Follow the orb trail and punch the centre dive, then the left dive. In phase two her breastplate splits, one rear wing tears and she mixes flights with moving cargo and a battery-backed wall. In phase three the exposed armour and torn forewing signal tracking dives. She locks her lane half a beat before contact. The timing ring calls for a punch. A reflected shot deals 1 damage, a punch against a dive deals 2, and one Raza deals at most 2 even if it overlaps the dive.

The Queen's four phases, compulsory final punch, model, animation and score remain in the project. Her rig loads only when a campaign level uses her. To bring her back, use the exported QUEEN phases and route her reserved score to the future chapter. Keep level IDs stable for saved games.

## Balance checks

Run `node --experimental-transform-types scripts/boss-study.mjs` with Node 24. It plays from the beginning of each level, so the state of Raza on arrival reflects the road before the boss. The checks cover three speeds, both input assist settings and 30, 60 and 144 fps. A perfect bot must win without taking damage in all 54 combinations.

Times below are seconds from boss entrance to defeat at Normal speed and 60 fps, including phase transitions and retries. The last two columns average 40 seeded runs per boss with timing errors at bot skill 0.5. The bot chooses actions with knowledge of the simulation. These figures measure timing pressure, and do not predict how quickly a new player will learn the moves.

| Encounter | Clean seconds | Seconds with timing error | Hits with timing error |
| --- | ---: | ---: | ---: |
| Guard | 22.80 | 24.78 | 0.575 |
| Weaver | 42.88 | 44.46 | 0.875 |
| Hornet | 52.83 | 58.16 | 1.125 |

For comparison, the previous City Hornet took 17.58 seconds and the previous Port Queen took 62.42 in clean Normal runs. The new encounters give the first projectile after a phase change its full warning time.

## Human playtest

Try the three encounters once with keys and once with body controls. Watch for first-wave jumps, recognition of the Weaver's slide cue, aerial punches attempted and landed, hits by attack and phase retries. Check whether a missed counter teaches the next response. If players rely on waiting for Raza in Port, review the intercept cues before increasing health.
