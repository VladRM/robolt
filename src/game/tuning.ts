/** Every number that shapes the feel lives here. Seconds, world units, 0..1 meters. */
export const T = {
  // movement
  laneSharpness: 21,          // higher = snappier lane change (~130 ms to arrive)
  jumpHeight: 1.95, jumpTime: 0.6,
  slamSpeed: 34,
  slideMin: 0.46, slideMax: 1.0,
  inputBuffer: 0.16,
  heroHalfDepth: 0.32, hitHalfWidth: 1.02,
  heroHeight: 1.75, slideHeight: 0.85,
  // combat
  strikeActive: 0.27, strikeCooldown: 0.36, strikeReach: 3.7, strikePerfect: 3.7,
  shieldTime: 1.0, shieldCooldown: 1.12, shieldPerfect: 0.17, // the cooldown runs from the press: longer than the shield, or it could be held up forever
  bowlSpeed: 30, bowlTime: 1.15,
  grace: 0.055,               // contact forgiveness: act this late and you still make it
  invuln: 1.3,
  nearMiss: 0.34,
  stompBounce: 0.8,           // fraction of a full jump
  // Raza: the special attack
  ultraCooldown: 14, ultraCharge: 0.18, ultraBeam: 1.1, ultraRange: 62, ultraSpeed: 190, ultraBurn: 0.28, ultraBossDmg: 2,
  // score
  pts: { finish: 100, orb: 10, clear: 25, smash: 100, chain: 150, stomp: 120, parry: 150, perfect: 100, near: 75, beam: 60, brute: 500, rescue: 200, lift: 30, lunge: 600, bossHit: 400, bossDie: 2500 },
  multAt: [0, 6, 14, 26, 42],
  hearts: 3,
  // time warps: [duration s, time scale]
  stop: { smash: [0.05, 0.05], chain: [0.035, 0.05], parry: [0.06, 0.05], perfect: [0.2, 0.22], hurt: [0.1, 0.05], brute: [0.12, 0.06], boss: [0.16, 0.08], rage: [0.45, 0.14], bossDie: [0.7, 0.18] } as Record<string, [number, number]>,
  catchUp: 1.45,
  bossRel: 23,
  // the hopper leaps `hopLead` beats before it arrives and is in the air for `hopTime` beats
  hopLead: 2.2, hopTime: 0.68,
  // the Weaver swoops: she starts `lungeLead` beats ahead; a punch then costs her `lungeDmg`
  lungeLead: 2.4, lungeDmg: 2,
  // a fan throws the hero up to `flyHeight` for `flyBeats` beats: `flyRise` of them going up, `flyFall` coming down
  flyHeight: 4.2, flyBeats: 5.4, flyRise: 0.7, flyFall: 0.8,
  // hanging cargo starts to slide `cargoLead` beats ahead and is in its lane `cargoTime` beats later
  cargoLead: 4.4, cargoTime: 2,
  // boss attacks: beats between the warning and the blow; the ray then burns for `rayTime` beats
  waveLead: 2.4, sweepLead: 2.4, sweepRel: 7.5, rayLead: 3, rayTime: 1.6,
  // the press: its mark shows `pressLead` beats ahead (`pressStill` when it cannot move) and is final from `pressLock` on; the slab reaches `pressHalf` to both sides of a point
  // `pressRel` ahead of the hero, and lies on the road, solid, for `pressHold` beats
  pressLead: 5, pressStill: 4, pressLock: 3, pressHalf: 3, pressRel: 2.1, pressHold: 0.7,
  rescueHeal: 3,              // every so many freed robots give a heart back
};
export const JUMP_G = (8 * T.jumpHeight) / T.jumpTime ** 2;
export const JUMP_V = (4 * T.jumpHeight) / T.jumpTime;
